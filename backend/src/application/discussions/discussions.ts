import { createHash, randomBytes } from 'node:crypto';
import {
  BatchGetCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { documentClient, tableName } from '../../infrastructure/dynamodb/client.js';
import { contentDocumentClient, contentTableName } from '../../infrastructure/dynamodb/content.js';
import {
  discussionsDocumentClient,
  discussionsTableName,
} from '../../infrastructure/dynamodb/discussions.js';
import type {
  DiscussionItem,
  DiscussionPage,
  DiscussionSummary,
  DiscussionVoteResult,
} from './models.js';

export const PAGE_DEFAULT = Number(process.env.DISCUSSIONS_PAGE_DEFAULT ?? 20);
export const PAGE_MAX = Number(process.env.DISCUSSIONS_PAGE_MAX ?? 50);
export const CONTENT_MAX = Number(process.env.DISCUSSIONS_CONTENT_MAX ?? 2000);
export const POST_INTERVAL_SECONDS = Number(process.env.DISCUSSIONS_POST_INTERVAL_SECONDS ?? 5);
const MAX_BATCH_RETRIES = 5;

export class DiscussionError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

type AttemptMeta = Record<string, any>;
type Context = { attemptId: string; userId: string; questionId: string; catalogVersion: string };
type PageInput = Context & {
  limit?: number;
  nextToken?: string;
  parentCommentId?: string;
  parentCreatedAt?: string;
  direction: 'comments' | 'replies';
};
type WriteInput = Context & {
  requestId?: string;
  content?: string;
  commentId?: string;
  createdAt?: string;
  replyId?: string;
  parentCommentId?: string;
  parentCreatedAt?: string;
  expectedVersion?: number;
};
type DiscussionRequestKind = 'comment' | 'reply';
type DiscussionRequestFingerprintInput = {
  questionId: string;
  catalogVersion: string;
  kind: DiscussionRequestKind;
  parentCommentId: string | null;
  content: string;
};

const discussionPk = (questionId: string, version: string) =>
  `DISCUSSION#QUESTION#${questionId}#VERSION#${version}`;
const commentSk = (id: string, createdAt: string) => `COMMENT#${createdAt}#${id}`;
const replySk = (parent: string, createdAt: string, id: string) =>
  `REPLY#${parent}#${createdAt}#${id}`;
const parseToken = (
  token: string | undefined,
  context: Record<string, string>,
): Record<string, any> | undefined => {
  if (!token) return undefined;
  try {
    const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (
      JSON.stringify(decoded.context) !== JSON.stringify(context) ||
      !decoded.key ||
      typeof decoded.key.PK !== 'string' ||
      typeof decoded.key.SK !== 'string'
    )
      throw new Error();
    return decoded.key;
  } catch {
    throw new DiscussionError(400, 'Invalid pagination token');
  }
};
const encodeToken = (key: Record<string, any> | undefined, context: Record<string, string>) =>
  key ? Buffer.from(JSON.stringify({ context, key })).toString('base64url') : null;
const contentValue = (value: unknown): string => {
  if (typeof value !== 'string') throw new DiscussionError(400, 'content must be a string');
  const normalized = value.replace(/\r\n?/g, '\n').trim();
  if (!normalized) throw new DiscussionError(400, 'content is required');
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(normalized))
    throw new DiscussionError(400, 'content contains unsupported control characters');
  if (normalized.length > CONTENT_MAX)
    throw new DiscussionError(400, `content must not exceed ${CONTENT_MAX} characters`);
  return normalized;
};
const validId = (value: unknown, name: string): string => {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  )
    throw new DiscussionError(400, `${name} must be a UUID`);
  return value;
};
export const discussionRequestFingerprint = (input: DiscussionRequestFingerprintInput): string =>
  createHash('sha256')
    .update(
      JSON.stringify({
        schemaVersion: 1,
        questionId: input.questionId,
        catalogVersion: input.catalogVersion,
        kind: input.kind,
        parentCommentId: input.kind === 'reply' ? input.parentCommentId : null,
        content: input.content,
      }),
    )
    .digest('hex');

const requestFingerprintForWrite = (input: WriteInput, kind: DiscussionRequestKind) =>
  discussionRequestFingerprint({
    questionId: input.questionId,
    catalogVersion: input.catalogVersion,
    kind,
    parentCommentId: kind === 'reply' ? (input.parentCommentId ?? null) : null,
    content: contentValue(input.content),
  });

const discussionContextFromPk = (pk: unknown) => {
  if (typeof pk !== 'string' || !pk.startsWith('DISCUSSION#QUESTION#')) return undefined;
  const separator = '#VERSION#';
  const separatorIndex = pk.lastIndexOf(separator);
  const questionId = pk.slice('DISCUSSION#QUESTION#'.length, separatorIndex);
  const catalogVersion = pk.slice(separatorIndex + separator.length);
  if (separatorIndex < 0 || !questionId || !catalogVersion) return undefined;
  return { questionId, catalogVersion };
};

const fingerprintFromLegacyItem = (
  resourcePK: unknown,
  resourceSK: unknown,
  item: Record<string, any> | undefined,
  userId: string,
  requestId: string,
): string | undefined => {
  if (
    !item ||
    item.authorSub !== userId ||
    item.requestId !== requestId ||
    item.status !== 'ACTIVE' ||
    typeof item.createdAt !== 'string'
  )
    return undefined;
  const context = discussionContextFromPk(resourcePK);
  if (!context || typeof resourceSK !== 'string') return undefined;

  let kind: DiscussionRequestKind;
  let parentCommentId: string | null = null;
  if (
    typeof item.commentId === 'string' &&
    resourceSK === commentSk(item.commentId, item.createdAt)
  ) {
    kind = 'comment';
  } else if (
    typeof item.replyId === 'string' &&
    typeof item.parentCommentId === 'string' &&
    resourceSK === replySk(item.parentCommentId, item.createdAt, item.replyId)
  ) {
    kind = 'reply';
    parentCommentId = item.parentCommentId;
  } else {
    return undefined;
  }

  try {
    return discussionRequestFingerprint({
      ...context,
      kind,
      parentCommentId,
      content: contentValue(item.content),
    });
  } catch {
    return undefined;
  }
};

const requestIdConflict = () => new DiscussionError(409, 'requestId has already been used');

const upgradeLegacyRequestFingerprint = async (
  requestKey: { PK: string; SK: string },
  priorRequest: Record<string, any>,
  fingerprint: string,
) => {
  try {
    await discussionsDocumentClient.send(
      new UpdateCommand({
        TableName: discussionsTableName,
        Key: requestKey,
        UpdateExpression: 'SET requestFingerprint = :fingerprint',
        ConditionExpression:
          'attribute_exists(PK) AND attribute_not_exists(requestFingerprint) AND resourcePK = :resourcePK AND resourceSK = :resourceSK',
        ExpressionAttributeValues: {
          ':fingerprint': fingerprint,
          ':resourcePK': priorRequest.resourcePK,
          ':resourceSK': priorRequest.resourceSK,
        },
      }),
    );
    return;
  } catch (error) {
    if ((error as { name?: string })?.name !== 'ConditionalCheckFailedException') throw error;
    const current = await getResource(requestKey.PK, requestKey.SK);
    if (current?.requestFingerprint === fingerprint) return;
    throw requestIdConflict();
  }
};

const resolvePriorRequest = async (
  requestKey: { PK: string; SK: string },
  priorRequest: Record<string, any>,
  fingerprint: string,
  userId: string,
  requestId: string,
) => {
  if (typeof priorRequest.resourcePK !== 'string' || typeof priorRequest.resourceSK !== 'string')
    throw requestIdConflict();
  if (
    typeof priorRequest.requestFingerprint === 'string' &&
    priorRequest.requestFingerprint !== fingerprint
  )
    throw requestIdConflict();
  const priorItem = await getResource(priorRequest.resourcePK, priorRequest.resourceSK);
  if (!priorItem || priorItem.authorSub !== userId) throw requestIdConflict();

  if (typeof priorRequest.requestFingerprint === 'string') {
    return publicItem(priorItem, userId);
  } else {
    const legacyFingerprint = fingerprintFromLegacyItem(
      priorRequest.resourcePK,
      priorRequest.resourceSK,
      priorItem,
      userId,
      requestId,
    );
    if (legacyFingerprint !== fingerprint) throw requestIdConflict();
    await upgradeLegacyRequestFingerprint(requestKey, priorRequest, fingerprint);
  }

  return publicItem(priorItem, userId);
};

const publicItem = (item: Record<string, any>, userId: string): DiscussionItem => ({
  id: item.commentId ?? item.replyId,
  parentCommentId: item.parentCommentId ?? null,
  authorAlias: item.status === 'DELETED' ? null : item.authorAlias,
  content: item.status === 'DELETED' ? null : item.content,
  helpfulCount: item.status === 'DELETED' ? 0 : (item.helpfulCount ?? 0),
  isOwner: Boolean(userId && item.authorSub === userId && item.status === 'ACTIVE'),
  replyCount: item.activeReplyCount ?? 0,
  status: item.status,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
  version: item.version ?? 1,
});

const getVotedSortKeys = async (
  items: Record<string, any>[],
  userId: string,
): Promise<Set<string>> => {
  const activeItems = items.filter((item) => item.status === 'ACTIVE');
  const voted = new Set<string>();
  for (let offset = 0; offset < activeItems.length; offset += 100) {
    let keys: Record<string, any>[] = activeItems
      .slice(offset, offset + 100)
      .map((item) => ({ PK: `VOTE#${item.PK}#${item.SK}`, SK: `USER#${userId}` }));
    let retries = 0;
    while (keys.length) {
      const response = await discussionsDocumentClient.send(
        new BatchGetCommand({
          RequestItems: { [discussionsTableName!]: { Keys: keys, ConsistentRead: true } },
        }),
      );
      for (const vote of response.Responses?.[discussionsTableName!] ?? [])
        if (vote.active) voted.add(vote.targetSK);
      keys = response.UnprocessedKeys?.[discussionsTableName!]?.Keys ?? [];
      if (keys.length) {
        retries++;
        if (retries > MAX_BATCH_RETRIES) throw new Error('Unable to retrieve discussion votes');
        await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** (retries - 1)));
      }
    }
  }
  return voted;
};

const getAttempt = async (attemptId: string, userId: string): Promise<AttemptMeta> => {
  const result = await documentClient.send(
    new GetCommand({
      TableName: tableName,
      Key: { PK: `ATTEMPT#${attemptId}`, SK: 'META' },
      ConsistentRead: true,
    }),
  );
  const item = result.Item;
  if (!item) throw new DiscussionError(404, 'Attempt not found');
  if (item.userId !== userId) throw new DiscussionError(403, 'Forbidden');
  if (item.status !== 'COMPLETED') throw new DiscussionError(409, 'Attempt is not completed');
  return item;
};

const authorizeQuestion = async (input: Context) => {
  const attempt = await getAttempt(input.attemptId, input.userId);
  if (
    attempt.catalogVersion !== input.catalogVersion ||
    !Array.isArray(attempt.questionIds) ||
    !attempt.questionIds.includes(input.questionId)
  )
    throw new DiscussionError(403, 'Question is not available in this completed attempt version');
  const result = await contentDocumentClient.send(
    new GetCommand({
      TableName: contentTableName,
      Key: { PK: `QUESTION#${input.questionId}`, SK: `VERSION#${input.catalogVersion}` },
      ConsistentRead: true,
    }),
  );
  if (!result.Item || result.Item.status !== 'PUBLISHED')
    throw new DiscussionError(404, 'Question version not found');
  return attempt;
};

export const getDiscussionSummary = async (
  attemptId: string,
  userId: string,
): Promise<DiscussionSummary> => {
  const attempt = await getAttempt(attemptId, userId);
  const ids: string[] = [...new Set(Array.isArray(attempt.questionIds) ? attempt.questionIds : [])];
  const version = typeof attempt.catalogVersion === 'string' ? attempt.catalogVersion : '1.0.0';
  const results = new Map<string, { commentCount: number; replyCount: number }>();
  for (let offset = 0; offset < ids.length; offset += 100) {
    let keys: Record<string, any>[] = ids
      .slice(offset, offset + 100)
      .map((questionId) => ({ PK: discussionPk(questionId, version), SK: 'META' }));
    let retries = 0;
    while (keys.length) {
      const response = await discussionsDocumentClient.send(
        new BatchGetCommand({
          RequestItems: { [discussionsTableName!]: { Keys: keys, ConsistentRead: true } },
        }),
      );
      for (const item of response.Responses?.[discussionsTableName!] ?? []) {
        const questionPrefix = 'DISCUSSION#QUESTION#';
        const versionSeparator = '#VERSION#';
        const questionId = item.PK.slice(
          questionPrefix.length,
          item.PK.lastIndexOf(versionSeparator),
        );
        results.set(questionId, {
          commentCount: item.activeCommentCount ?? 0,
          replyCount: item.activeReplyCount ?? 0,
        });
      }
      keys = response.UnprocessedKeys?.[discussionsTableName!]?.Keys ?? [];
      if (keys.length) {
        retries++;
        if (retries > MAX_BATCH_RETRIES) throw new Error('Unable to retrieve discussion summary');
        await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** (retries - 1)));
      }
    }
  }
  const items = ids.map((questionId) => ({
    questionId,
    ...(results.get(questionId) ?? { commentCount: 0, replyCount: 0 }),
  }));
  return {
    attemptId,
    catalogVersion: version,
    items,
    commentCount: items.reduce((sum, item) => sum + item.commentCount, 0),
    replyCount: items.reduce((sum, item) => sum + item.replyCount, 0),
  };
};

export const listDiscussionPage = async (input: PageInput): Promise<DiscussionPage> => {
  await authorizeQuestion(input);
  const limit = input.limit ?? PAGE_DEFAULT;
  if (!Number.isInteger(limit) || limit < 1 || limit > PAGE_MAX)
    throw new DiscussionError(400, `limit must be between 1 and ${PAGE_MAX}`);
  const pk = discussionPk(input.questionId, input.catalogVersion);
  const prefix = input.direction === 'comments' ? 'COMMENT#' : `REPLY#${input.parentCommentId}#`;
  if (input.direction === 'replies') {
    if (!input.parentCommentId) throw new DiscussionError(400, 'parentCommentId is required');
    if (!input.parentCreatedAt) throw new DiscussionError(400, 'parentCreatedAt is required');
    validId(input.parentCommentId, 'parentCommentId');
    const parent = await getResource(pk, commentSk(input.parentCommentId, input.parentCreatedAt));
    if (!parent) throw new DiscussionError(404, 'Comment not found');
  }
  const tokenContext = { pk, prefix, userId: input.userId, direction: input.direction };
  const exclusiveStartKey = parseToken(input.nextToken, tokenContext);
  if (
    exclusiveStartKey &&
    (exclusiveStartKey.PK !== pk || !exclusiveStartKey.SK.startsWith(prefix))
  )
    throw new DiscussionError(400, 'Invalid pagination token');
  const result = await discussionsDocumentClient.send(
    new QueryCommand({
      TableName: discussionsTableName,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: { ':pk': pk, ':prefix': prefix },
      Limit: limit,
      ConsistentRead: true,
      ScanIndexForward: input.direction === 'replies',
      ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
    }),
  );
  const sourceItems = result.Items ?? [];
  const votedSortKeys = await getVotedSortKeys(sourceItems, input.userId);
  const items = sourceItems.map((item) => ({
    ...publicItem(item, input.userId),
    hasVoted: item.status === 'ACTIVE' && votedSortKeys.has(item.SK),
  }));
  return { items, nextToken: encodeToken(result.LastEvaluatedKey, tokenContext) };
};

const getProfile = async (userId: string) =>
  (
    await discussionsDocumentClient.send(
      new GetCommand({
        TableName: discussionsTableName,
        Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
        ConsistentRead: true,
      }),
    )
  ).Item;
const aliasFor = () => `Aprendiz-${randomBytes(5).toString('hex')}`;
const getResource = async (pk: string, sk: string) =>
  (
    await discussionsDocumentClient.send(
      new GetCommand({
        TableName: discussionsTableName,
        Key: { PK: pk, SK: sk },
        ConsistentRead: true,
      }),
    )
  ).Item;

const writePost = async (input: WriteInput, kind: DiscussionRequestKind) => {
  await authorizeQuestion(input);
  const content = contentValue(input.content);
  const requestId = validId(input.requestId, 'requestId');
  const createdAt = new Date().toISOString();
  const resourceId =
    kind === 'comment' ? validId(input.commentId, 'commentId') : validId(input.replyId, 'replyId');
  if (kind === 'reply' && !input.parentCommentId)
    throw new DiscussionError(400, 'parentCommentId is required');
  if (kind === 'reply' && !input.parentCreatedAt)
    throw new DiscussionError(400, 'parentCreatedAt is required');
  const pk = discussionPk(input.questionId, input.catalogVersion);
  const requestFingerprint = requestFingerprintForWrite(input, kind);
  const sk =
    kind === 'comment'
      ? commentSk(resourceId, createdAt)
      : replySk(input.parentCommentId!, createdAt, resourceId);
  const requestKey = { PK: `USER#${input.userId}`, SK: `REQUEST#${requestId}` };
  const priorRequest = await getResource(requestKey.PK, requestKey.SK);
  if (priorRequest)
    return resolvePriorRequest(
      requestKey,
      priorRequest,
      requestFingerprint,
      input.userId,
      requestId,
    );
  const existing = await getResource(pk, sk);
  if (existing) throw new DiscussionError(409, 'Discussion item already exists');

  let profile = await getProfile(input.userId);
  const alias = profile?.publicAlias ?? aliasFor();
  const item = {
    PK: pk,
    SK: sk,
    ...(kind === 'comment'
      ? { commentId: resourceId }
      : { replyId: resourceId, parentCommentId: input.parentCommentId }),
    authorSub: input.userId,
    authorAlias: alias,
    content,
    status: 'ACTIVE',
    helpfulCount: 0,
    ...(kind === 'comment' ? { activeReplyCount: 0 } : {}),
    createdAt,
    updatedAt: createdAt,
    version: 1,
    requestId,
  };
  const actions: any[] = [
    {
      Put: {
        TableName: discussionsTableName,
        Item: item,
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    },
  ];
  actions.push({
    Update: {
      TableName: discussionsTableName,
      Key: { PK: pk, SK: 'META' },
      UpdateExpression:
        kind === 'comment'
          ? 'SET updatedAt = :now ADD activeCommentCount :one'
          : 'SET updatedAt = :now ADD activeReplyCount :one',
      ExpressionAttributeValues: { ':one': 1, ':now': createdAt },
    },
  });
  if (kind === 'reply')
    actions.push({
      Update: {
        TableName: discussionsTableName,
        Key: { PK: pk, SK: commentSk(input.parentCommentId!, input.parentCreatedAt!) },
        UpdateExpression: 'ADD activeReplyCount :one',
        ConditionExpression: '#status = :active',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':one': 1, ':active': 'ACTIVE' },
      },
    });
  const now = Date.now();
  actions.push({
    Update: {
      TableName: discussionsTableName,
      Key: { PK: `USER#${input.userId}`, SK: 'RATE#POST' },
      UpdateExpression: 'SET lastPostAt = :now, requestId = :requestId',
      ConditionExpression: 'attribute_not_exists(lastPostAt) OR lastPostAt <= :cutoff',
      ExpressionAttributeValues: {
        ':now': now,
        ':cutoff': now - POST_INTERVAL_SECONDS * 1000,
        ':requestId': requestId,
      },
    },
  });
  actions.push({
    Put: {
      TableName: discussionsTableName,
      Item: {
        ...requestKey,
        resourcePK: pk,
        resourceSK: sk,
        requestFingerprint,
        createdAt,
        expiresAt: Math.floor(Date.now() / 1000) + 86400,
      },
      ConditionExpression: 'attribute_not_exists(PK)',
    },
  });
  if (!profile)
    actions.push({
      Put: {
        TableName: discussionsTableName,
        Item: { PK: `USER#${input.userId}`, SK: 'PROFILE', publicAlias: alias, createdAt },
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    });
  try {
    await discussionsDocumentClient.send(new TransactWriteCommand({ TransactItems: actions }));
  } catch {
    const completedRequest = await getResource(requestKey.PK, requestKey.SK);
    if (completedRequest)
      return resolvePriorRequest(
        requestKey,
        completedRequest,
        requestFingerprint,
        input.userId,
        requestId,
      );
    const found = await getResource(pk, sk);
    if (found?.requestId === requestId && found.authorSub === input.userId) {
      const foundFingerprint = fingerprintFromLegacyItem(pk, sk, found, input.userId, requestId);
      if (foundFingerprint === requestFingerprint) return publicItem(found, input.userId);
      throw requestIdConflict();
    }
    const rate = await getResource(`USER#${input.userId}`, 'RATE#POST');
    if (rate && rate.lastPostAt > now - POST_INTERVAL_SECONDS * 1000)
      throw new DiscussionError(
        429,
        'Please wait before publishing again',
        Math.max(1, Math.ceil((rate.lastPostAt + POST_INTERVAL_SECONDS * 1000 - now) / 1000)),
      );
    if (!profile && (await getProfile(input.userId)))
      throw new DiscussionError(409, 'A post was just published; retry with a new requestId');
    throw new DiscussionError(409, 'Discussion changed; retry the operation');
  }
  return publicItem(item, input.userId);
};

export const createComment = (input: WriteInput) => writePost(input, 'comment');
export const createReply = (input: WriteInput) => writePost(input, 'reply');

const changeContent = async (input: WriteInput, kind: 'comment' | 'reply', deleted: boolean) => {
  await authorizeQuestion(input);
  const pk = discussionPk(input.questionId, input.catalogVersion);
  if (!input.createdAt) throw new DiscussionError(400, 'createdAt is required');
  const id =
    kind === 'comment' ? validId(input.commentId, 'commentId') : validId(input.replyId, 'replyId');
  if (kind === 'reply' && !input.parentCommentId)
    throw new DiscussionError(400, 'parentCommentId is required');
  if (kind === 'reply' && !input.parentCreatedAt)
    throw new DiscussionError(400, 'parentCreatedAt is required');
  const sk =
    kind === 'comment'
      ? commentSk(id, input.createdAt)
      : replySk(input.parentCommentId!, input.createdAt, id);
  const expectedVersion = input.expectedVersion;
  if (!Number.isInteger(expectedVersion) || expectedVersion! < 1)
    throw new DiscussionError(400, 'expectedVersion is required');
  const old = await getResource(pk, sk);
  if (!old) throw new DiscussionError(404, 'Discussion item not found');
  if (old.authorSub !== input.userId)
    throw new DiscussionError(403, 'Only the author can change this item');
  if (old.status === 'DELETED') return publicItem(old, input.userId);
  if (old.version !== expectedVersion)
    throw new DiscussionError(409, 'Discussion item changed; reload and retry');
  const now = new Date().toISOString();
  const update = deleted
    ? 'SET #status = :deleted, content = :empty, authorAlias = :empty, updatedAt = :now, version = version + :one'
    : 'SET content = :content, updatedAt = :now, version = version + :one';
  const values: Record<string, any> = {
    ':active': 'ACTIVE',
    ':now': now,
    ':one': 1,
    ':version': expectedVersion,
  };
  if (deleted) ((values[':deleted'] = 'DELETED'), (values[':empty'] = ''));
  else values[':content'] = contentValue(input.content);
  const condition = 'authorSub = :userId AND #status = :active AND version = :version';
  values[':userId'] = input.userId;
  try {
    if (deleted) {
      const counter = kind === 'comment' ? 'activeCommentCount' : 'activeReplyCount';
      const actions: any[] = [
        {
          Update: {
            TableName: discussionsTableName,
            Key: { PK: pk, SK: sk },
            UpdateExpression: update,
            ConditionExpression: condition,
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: values,
          },
        },
        {
          Update: {
            TableName: discussionsTableName,
            Key: { PK: pk, SK: 'META' },
            UpdateExpression: `SET updatedAt = :now ADD ${counter} :minus`,
            ConditionExpression: `${counter} >= :one`,
            ExpressionAttributeValues: { ':minus': -1, ':one': 1, ':now': now },
          },
        },
      ];
      if (kind === 'reply')
        actions.push({
          Update: {
            TableName: discussionsTableName,
            Key: { PK: pk, SK: commentSk(input.parentCommentId!, input.parentCreatedAt!) },
            UpdateExpression: 'ADD activeReplyCount :minus',
            ConditionExpression: 'activeReplyCount >= :one',
            ExpressionAttributeValues: { ':minus': -1, ':one': 1 },
          },
        });
      await discussionsDocumentClient.send(new TransactWriteCommand({ TransactItems: actions }));
    } else {
      await discussionsDocumentClient.send(
        new UpdateCommand({
          TableName: discussionsTableName,
          Key: { PK: pk, SK: sk },
          UpdateExpression: update,
          ConditionExpression: condition,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: values,
          ReturnValues: 'ALL_NEW',
        }),
      );
    }
  } catch {
    if (deleted) {
      const current = await getResource(pk, sk);
      if (current?.authorSub === input.userId && current.status === 'DELETED')
        return publicItem(current, input.userId);
    }
    throw new DiscussionError(409, 'Discussion item changed; reload and retry');
  }
  return publicItem({
    ...old,
    ...(deleted
      ? { status: 'DELETED', content: '', authorAlias: '' }
      : { content: contentValue(input.content) }),
    updatedAt: now,
    version: expectedVersion! + 1,
  }, input.userId);
};
export const editComment = (input: WriteInput) => changeContent(input, 'comment', false);
export const deleteComment = (input: WriteInput) => changeContent(input, 'comment', true);
export const editReply = (input: WriteInput) => changeContent(input, 'reply', false);
export const deleteReply = (input: WriteInput) => changeContent(input, 'reply', true);

export const setHelpfulVote = async (
  input: Context & {
    createdAt: string;
    commentId?: string;
    replyId?: string;
    parentCommentId?: string;
    active: boolean;
  },
): Promise<DiscussionVoteResult> => {
  await authorizeQuestion(input);
  const id = input.commentId ?? input.replyId;
  if (!id || !input.createdAt) throw new DiscussionError(400, 'Resource location is required');
  validId(id, input.commentId ? 'commentId' : 'replyId');
  if (!input.commentId && !input.parentCommentId)
    throw new DiscussionError(400, 'parentCommentId is required for a reply vote');
  if (input.parentCommentId) validId(input.parentCommentId, 'parentCommentId');
  const pk = discussionPk(input.questionId, input.catalogVersion);
  const sk = input.commentId
    ? commentSk(input.commentId, input.createdAt)
    : replySk(input.parentCommentId!, input.createdAt, input.replyId!);
  const target = await getResource(pk, sk);
  if (!target) throw new DiscussionError(404, 'Discussion item not found');
  if (target.status !== 'ACTIVE')
    throw new DiscussionError(409, 'Deleted items cannot receive votes');
  const voteKey = { PK: `VOTE#${pk}#${sk}`, SK: `USER#${input.userId}` };
  const vote = await getResource(voteKey.PK, voteKey.SK);
  if ((input.active && vote?.active) || (!input.active && !vote))
    return { helpfulCount: target.helpfulCount ?? 0, voted: Boolean(vote?.active) };
  const now = new Date().toISOString();
  try {
    await discussionsDocumentClient.send(
      new TransactWriteCommand({
        TransactItems: input.active
          ? [
              {
                Put: {
                  TableName: discussionsTableName,
                  Item: { ...voteKey, active: true, targetSK: sk, createdAt: now },
                  ConditionExpression: 'attribute_not_exists(PK)',
                },
              },
              {
                Update: {
                  TableName: discussionsTableName,
                  Key: { PK: pk, SK: sk },
                  UpdateExpression: 'ADD helpfulCount :one',
                  ConditionExpression: '#status = :active',
                  ExpressionAttributeNames: { '#status': 'status' },
                  ExpressionAttributeValues: { ':one': 1, ':active': 'ACTIVE' },
                },
              },
            ]
          : [
              {
                Delete: {
                  TableName: discussionsTableName,
                  Key: voteKey,
                  ConditionExpression: 'active = :true',
                  ExpressionAttributeValues: { ':true': true },
                },
              },
              {
                Update: {
                  TableName: discussionsTableName,
                  Key: { PK: pk, SK: sk },
                  UpdateExpression: 'ADD helpfulCount :minus',
                  ConditionExpression: '#status = :active AND helpfulCount >= :one',
                  ExpressionAttributeNames: { '#status': 'status' },
                  ExpressionAttributeValues: { ':minus': -1, ':one': 1, ':active': 'ACTIVE' },
                },
              },
            ],
      }),
    );
  } catch {
    const current = await getResource(voteKey.PK, voteKey.SK);
    if (Boolean(current?.active) === input.active)
      return { helpfulCount: (await getResource(pk, sk))?.helpfulCount ?? 0, voted: input.active };
    throw new DiscussionError(409, 'Vote changed concurrently; retry');
  }
  return {
    helpfulCount: (target.helpfulCount ?? 0) + (input.active ? 1 : -1),
    voted: input.active,
  };
};
