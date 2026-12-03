import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => ({ user: vi.fn(), content: vi.fn(), discussion: vi.fn() }));
vi.mock('../../src/infrastructure/dynamodb/client.js', () => ({
  documentClient: { send: mocked.user },
  tableName: 'user-data',
}));
vi.mock('../../src/infrastructure/dynamodb/content.js', () => ({
  contentDocumentClient: { send: mocked.content },
  contentTableName: 'content',
}));
vi.mock('../../src/infrastructure/dynamodb/discussions.js', () => ({
  discussionsDocumentClient: { send: mocked.discussion },
  discussionsTableName: 'discussions',
}));

import {
  BatchGetCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  createComment,
  createReply,
  discussionRequestFingerprint,
  deleteComment,
  DiscussionError,
  getDiscussionSummary,
  listDiscussionPage,
  setHelpfulVote,
} from '../../src/application/discussions/discussions.js';

const attempt = (overrides: Record<string, unknown> = {}) => ({
  PK: 'ATTEMPT#a1',
  SK: 'META',
  attemptId: 'a1',
  userId: 'u1',
  status: 'COMPLETED',
  catalogVersion: '1.0.0',
  questionIds: ['q1', 'q2'],
  ...overrides,
});
const uuid = '123e4567-e89b-42d3-a456-426614174000';

describe('question discussions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns grouped active counters, treats missing metadata as zero, and retries unprocessed BatchGet keys', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt() });
    mocked.discussion
      .mockResolvedValueOnce({
        Responses: {
          discussions: [
            {
              PK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
              activeCommentCount: 3,
              activeReplyCount: 7,
            },
          ],
        },
        UnprocessedKeys: {
          discussions: { Keys: [{ PK: 'DISCUSSION#QUESTION#q2#VERSION#1.0.0', SK: 'META' }] },
        },
      })
      .mockResolvedValueOnce({ Responses: { discussions: [] } });

    const summary = await getDiscussionSummary('a1', 'u1');

    expect(summary.items).toEqual([
      { questionId: 'q1', commentCount: 3, replyCount: 7 },
      { questionId: 'q2', commentCount: 0, replyCount: 0 },
    ]);
    expect(summary.commentCount).toBe(3);
    expect(summary.replyCount).toBe(7);
    expect(mocked.discussion).toHaveBeenCalledTimes(2);
    expect(mocked.discussion.mock.calls[0]![0]).toBeInstanceOf(BatchGetCommand);
  });

  it('authorizes only completed attempts owned by the JWT subject', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ userId: 'other' }) });
    await expect(
      listDiscussionPage({
        attemptId: 'a1',
        userId: 'u1',
        questionId: 'q1',
        catalogVersion: '1.0.0',
        direction: 'comments',
      }),
    ).rejects.toMatchObject<Partial<DiscussionError>>({ status: 403 });
    expect(mocked.content).not.toHaveBeenCalled();
    expect(mocked.discussion).not.toHaveBeenCalled();
  });

  it.each(['IN_PROGRESS', 'CANCELLED'])('rejects %s attempts for discussion access', async (status) => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ status }) });

    await expect(getDiscussionSummary('a1', 'u1')).rejects.toMatchObject({ status: 409 });

    expect(mocked.content).not.toHaveBeenCalled();
    expect(mocked.discussion).not.toHaveBeenCalled();
  });

  it('requires the exact question and catalog version in the completed attempt', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ catalogVersion: '2.0.0' }) });
    await expect(
      listDiscussionPage({
        attemptId: 'a1',
        userId: 'u1',
        questionId: 'q1',
        catalogVersion: '1.0.0',
        direction: 'comments',
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(mocked.content).not.toHaveBeenCalled();
  });

  it('queries comments newest first and rejects pages above the configured maximum', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt() });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion.mockResolvedValueOnce({
      Items: [
        {
          PK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          SK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
          commentId: uuid,
          status: 'ACTIVE',
          content: 'hello',
          authorAlias: 'Aprendiz-abc',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    });
    mocked.discussion.mockResolvedValueOnce({ Responses: { discussions: [] } });

    const result = await listDiscussionPage({
      attemptId: 'a1',
      userId: 'u1',
      questionId: 'q1',
      catalogVersion: '1.0.0',
      direction: 'comments',
      limit: 20,
    });
    const query = mocked.discussion.mock.calls[0]![0] as QueryCommand;
    expect(query.input.ScanIndexForward).toBe(false);
    expect(query.input.Limit).toBe(20);
    expect(result.items[0]?.authorAlias).toBe('Aprendiz-abc');

    mocked.user.mockResolvedValueOnce({ Item: attempt() });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    await expect(
      listDiscussionPage({
        attemptId: 'a1',
        userId: 'u1',
        questionId: 'q1',
        catalogVersion: '1.0.0',
        direction: 'comments',
        limit: 51,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it.each(['comments', 'replies'] as const)(
    'projects authenticated ownership privately for %s and never grants it on tombstones',
    async (direction) => {
      const parent = {
        PK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
        SK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
        commentId: uuid,
        status: 'ACTIVE',
        createdAt: '2026-12-01T00:00:00.000Z',
      };
      const records = [
        { ...parent, SK: `${direction === 'comments' ? 'COMMENT' : 'REPLY'}#2026-12-01T00:01:00.000Z#${uuid}`, commentId: uuid, replyId: uuid, authorSub: 'u1', authorAlias: 'Aprendiz-own', content: 'mine', status: 'ACTIVE' },
        { ...parent, SK: `${direction === 'comments' ? 'COMMENT' : 'REPLY'}#2026-12-01T00:02:00.000Z#${uuid}2`, commentId: `${uuid}2`, replyId: `${uuid}2`, authorSub: 'u2', authorAlias: 'Aprendiz-other', content: 'theirs', status: 'ACTIVE' },
        { ...parent, SK: `${direction === 'comments' ? 'COMMENT' : 'REPLY'}#2026-12-01T00:03:00.000Z#${uuid}3`, commentId: `${uuid}3`, replyId: `${uuid}3`, authorSub: 'u1', authorAlias: 'Aprendiz-deleted', content: null, status: 'DELETED' },
      ];
      mocked.user.mockResolvedValueOnce({ Item: attempt() });
      mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
      if (direction === 'replies') mocked.discussion.mockResolvedValueOnce({ Item: parent });
      mocked.discussion.mockResolvedValueOnce({ Items: records }).mockResolvedValueOnce({ Responses: { discussions: [] } });

      const page = await listDiscussionPage({
        attemptId: 'a1', userId: 'u1', questionId: 'q1', catalogVersion: '1.0.0', direction,
        ...(direction === 'replies' ? { parentCommentId: uuid, parentCreatedAt: parent.createdAt } : {}),
      });

      expect(page.items.map((item) => item.isOwner)).toEqual([true, false, false]);
      const payload = JSON.stringify(page);
      expect(payload).not.toContain('authorSub');
      expect(payload).not.toContain('"u1"');
      expect(page.items[2]).toMatchObject({ status: 'DELETED', isOwner: false, content: null, authorAlias: null });
    },
  );

  it('creates first-publication alias, post, idempotency record, rate gate and counters atomically', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion.mockResolvedValue({});

    const result = await createComment({
      attemptId: 'a1',
      userId: 'u1',
      questionId: 'q1',
      catalogVersion: '1.0.0',
      commentId: uuid,
      requestId: '123e4567-e89b-42d3-a456-426614174001',
      content: '  reasoned answer  ',
    });

    expect(result.authorAlias).toMatch(/^Aprendiz-[0-9a-f]{10}$/);
    expect(result.content).toBe('reasoned answer');
    const transaction = mocked.discussion.mock.calls.at(-1)![0] as TransactWriteCommand;
    expect(transaction.input.TransactItems).toHaveLength(5);
    expect(
      transaction.input.TransactItems?.some((action) => action.Put?.Item?.SK === 'PROFILE'),
    ).toBe(true);
    expect(
      transaction.input.TransactItems?.some((action) =>
        action.Put?.Item?.SK?.startsWith('REQUEST#'),
      ),
    ).toBe(true);
    const request = transaction.input.TransactItems?.find((action) =>
      action.Put?.Item?.SK?.startsWith('REQUEST#'),
    )?.Put?.Item;
    expect(request?.requestFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(
      transaction.input.TransactItems?.some((action) =>
        action.Update?.UpdateExpression?.includes('activeCommentCount'),
      ),
    ).toBe(true);
    expect(
      transaction.input.TransactItems?.some((action) =>
        action.Update?.ConditionExpression?.includes('lastPostAt'),
      ),
    ).toBe(true);
  });

  it('rejects overlong content before attempting discussion writes', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    await expect(
      createComment({
        attemptId: 'a1',
        userId: 'u1',
        questionId: 'q1',
        catalogVersion: '1.0.0',
        commentId: uuid,
        requestId: '123e4567-e89b-42d3-a456-426614174001',
        content: 'x'.repeat(2001),
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(mocked.discussion).not.toHaveBeenCalled();
  });

  it('returns the original resource for a retried request id without writing twice', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion
      .mockResolvedValueOnce({
        Item: {
          resourcePK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          resourceSK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
        },
      })
      .mockResolvedValueOnce({
        Item: {
          PK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          SK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
          commentId: uuid,
          requestId: '123e4567-e89b-42d3-a456-426614174001',
          authorSub: 'u1',
          authorAlias: 'Aprendiz-0123456789',
          content: 'original',
          status: 'ACTIVE',
          helpfulCount: 0,
          activeReplyCount: 0,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          version: 1,
        },
      });

    const result = await createComment({
      attemptId: 'a1',
      userId: 'u1',
      questionId: 'q1',
      catalogVersion: '1.0.0',
      commentId: uuid,
      requestId: '123e4567-e89b-42d3-a456-426614174001',
      content: 'original',
    });

    expect(result.content).toBe('original');
    expect(mocked.discussion).toHaveBeenCalledTimes(3);
    const upgrade = mocked.discussion.mock.calls[2]![0] as UpdateCommand;
    expect(upgrade).toBeInstanceOf(UpdateCommand);
    expect(upgrade.input.ConditionExpression).toContain('attribute_not_exists(requestFingerprint)');
    expect(upgrade.input.ExpressionAttributeValues?.[':fingerprint']).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects a requestId reused with a different payload or discussion context', async () => {
    const originalCommentFingerprint = discussionRequestFingerprint({
      questionId: 'q1',
      catalogVersion: '1.0.0',
      kind: 'comment',
      parentCommentId: null,
      content: 'original',
    });
    const originalReplyFingerprint = discussionRequestFingerprint({
      questionId: 'q1',
      catalogVersion: '1.0.0',
      kind: 'reply',
      parentCommentId: '123e4567-e89b-42d3-a456-426614174010',
      content: 'original',
    });
    const scenarios = [
      {
        name: 'different normalized content',
        fingerprint: originalCommentFingerprint,
        attemptOverrides: { questionIds: ['q1'] },
        kind: 'comment' as const,
        input: { questionId: 'q1', catalogVersion: '1.0.0', content: 'changed' },
      },
      {
        name: 'different question',
        fingerprint: originalCommentFingerprint,
        attemptOverrides: { questionIds: ['q2'] },
        kind: 'comment' as const,
        input: { questionId: 'q2', catalogVersion: '1.0.0', content: 'original' },
      },
      {
        name: 'different catalog version',
        fingerprint: originalCommentFingerprint,
        attemptOverrides: { catalogVersion: '2.0.0', questionIds: ['q1'] },
        kind: 'comment' as const,
        input: { questionId: 'q1', catalogVersion: '2.0.0', content: 'original' },
      },
      {
        name: 'different participation type',
        fingerprint: originalCommentFingerprint,
        attemptOverrides: { questionIds: ['q1'] },
        kind: 'reply' as const,
        input: {
          questionId: 'q1',
          catalogVersion: '1.0.0',
          content: 'original',
          parentCommentId: '123e4567-e89b-42d3-a456-426614174010',
          parentCreatedAt: '2026-12-01T00:00:00.000Z',
        },
      },
      {
        name: 'different reply parent',
        fingerprint: originalReplyFingerprint,
        attemptOverrides: { questionIds: ['q1'] },
        kind: 'reply' as const,
        input: {
          questionId: 'q1',
          catalogVersion: '1.0.0',
          content: 'original',
          parentCommentId: '123e4567-e89b-42d3-a456-426614174011',
          parentCreatedAt: '2026-12-01T00:00:00.000Z',
        },
      },
    ];

    for (const scenario of scenarios) {
      vi.clearAllMocks();
      mocked.user.mockResolvedValueOnce({ Item: attempt(scenario.attemptOverrides) });
      mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
      mocked.discussion.mockResolvedValueOnce({
        Item: {
          requestFingerprint: scenario.fingerprint,
          resourcePK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          resourceSK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
        },
      });
      const writeInput = {
        attemptId: 'a1',
        userId: 'u1',
        commentId: uuid,
        replyId: uuid,
        requestId: '123e4567-e89b-42d3-a456-426614174001',
        ...scenario.input,
      };
      const operation =
        scenario.kind === 'reply' ? createReply(writeInput) : createComment(writeInput);

      await expect(operation).rejects.toMatchObject({ status: 409 });
      expect(mocked.discussion).toHaveBeenCalledTimes(1);
    }
  });

  it('normalizes content before hashing and lazily upgrades only matching legacy records', async () => {
    const normalizedFingerprint = discussionRequestFingerprint({
      questionId: 'q1',
      catalogVersion: '1.0.0',
      kind: 'comment',
      parentCommentId: null,
      content: 'line one\nline two',
    });
    const alternateFingerprint = discussionRequestFingerprint({
      questionId: 'q1',
      catalogVersion: '1.0.0',
      kind: 'comment',
      parentCommentId: null,
      content: 'line one\nline two!',
    });
    expect(normalizedFingerprint).not.toBe(alternateFingerprint);

    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion
      .mockResolvedValueOnce({
        Item: {
          resourcePK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          resourceSK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
        },
      })
      .mockResolvedValueOnce({
        Item: {
          PK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          SK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
          commentId: uuid,
          requestId: '123e4567-e89b-42d3-a456-426614174001',
          authorSub: 'u1',
          authorAlias: 'Aprendiz-0123456789',
          content: 'line one\nline two',
          status: 'ACTIVE',
          helpfulCount: 0,
          activeReplyCount: 0,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          version: 1,
        },
      })
      .mockResolvedValueOnce({});

    const result = await createComment({
      attemptId: 'a1',
      userId: 'u1',
      questionId: 'q1',
      catalogVersion: '1.0.0',
      commentId: uuid,
      requestId: '123e4567-e89b-42d3-a456-426614174001',
      content: '  line one\r\nline two  ',
    });

    expect(result.content).toBe('line one\nline two');
    expect(mocked.discussion.mock.calls[2]![0]).toBeInstanceOf(UpdateCommand);
  });

  it('rejects legacy retries when the original payload cannot be proven to match', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion
      .mockResolvedValueOnce({
        Item: {
          resourcePK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          resourceSK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
        },
      })
      .mockResolvedValueOnce({
        Item: {
          PK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          SK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
          commentId: uuid,
          requestId: '123e4567-e89b-42d3-a456-426614174001',
          authorSub: 'u1',
          authorAlias: 'Aprendiz-0123456789',
          content: 'original',
          status: 'ACTIVE',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      });

    await expect(
      createComment({
        attemptId: 'a1',
        userId: 'u1',
        questionId: 'q1',
        catalogVersion: '1.0.0',
        commentId: uuid,
        requestId: '123e4567-e89b-42d3-a456-426614174001',
        content: 'different content',
      }),
    ).rejects.toMatchObject({ status: 409 });

    expect(mocked.discussion).toHaveBeenCalledTimes(2);
    expect(mocked.discussion.mock.calls.some(([command]) => command instanceof UpdateCommand)).toBe(
      false,
    );
  });

  it('returns the original item after a concurrent transaction wins with the same fingerprint', async () => {
    const createdAt = '2026-12-01T00:00:00.000Z';
    const resourcePK = 'DISCUSSION#QUESTION#q1#VERSION#1.0.0';
    const resourceSK = `COMMENT#${createdAt}#${uuid}`;
    const requestFingerprint = discussionRequestFingerprint({
      questionId: 'q1',
      catalogVersion: '1.0.0',
      kind: 'comment',
      parentCommentId: null,
      content: 'same request',
    });
    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('transaction cancelled'))
      .mockResolvedValueOnce({
        Item: { resourcePK, resourceSK, requestFingerprint },
      })
      .mockResolvedValueOnce({
        Item: {
          PK: resourcePK,
          SK: resourceSK,
          commentId: uuid,
          requestId: '123e4567-e89b-42d3-a456-426614174001',
          authorSub: 'u1',
          authorAlias: 'Aprendiz-0123456789',
          content: 'same request',
          status: 'ACTIVE',
          helpfulCount: 0,
          activeReplyCount: 0,
          createdAt,
          updatedAt: createdAt,
          version: 1,
        },
      });

    const result = await createComment({
      attemptId: 'a1',
      userId: 'u1',
      questionId: 'q1',
      catalogVersion: '1.0.0',
      commentId: uuid,
      requestId: '123e4567-e89b-42d3-a456-426614174001',
      content: 'same request',
    });

    expect(result.content).toBe('same request');
    expect(mocked.discussion.mock.calls[3]![0]).toBeInstanceOf(TransactWriteCommand);
    expect(mocked.discussion).toHaveBeenCalledTimes(6);
  });

  it('enforces the configured publication interval with a retry delay', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ Item: { publicAlias: 'Aprendiz-0123456789' } })
      .mockRejectedValueOnce(new Error('transaction cancelled'))
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ Item: { lastPostAt: Date.now() } });

    await expect(
      createComment({
        attemptId: 'a1',
        userId: 'u1',
        questionId: 'q1',
        catalogVersion: '1.0.0',
        commentId: uuid,
        requestId: '123e4567-e89b-42d3-a456-426614174001',
        content: 'wait',
      }),
    ).rejects.toMatchObject({ status: 429, retryAfterSeconds: expect.any(Number) });
  });

  it('records a unique helpful vote and updates the target counter in one transaction', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion
      .mockResolvedValueOnce({
        Item: {
          PK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          SK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
          status: 'ACTIVE',
          helpfulCount: 5,
        },
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    const result = await setHelpfulVote({
      attemptId: 'a1',
      userId: 'u1',
      questionId: 'q1',
      catalogVersion: '1.0.0',
      commentId: uuid,
      createdAt: '2026-12-01T00:00:00.000Z',
      active: true,
    });

    expect(result).toEqual({ helpfulCount: 6, voted: true });
    const transaction = mocked.discussion.mock.calls[2]![0] as TransactWriteCommand;
    expect(transaction.input.TransactItems?.[0]?.Put?.ConditionExpression).toContain(
      'attribute_not_exists',
    );
    expect(transaction.input.TransactItems?.[1]?.Update?.ConditionExpression).toContain(
      '#status = :active',
    );
  });

  it('soft-deletes an owned comment and decrements its active counter transactionally', async () => {
    mocked.user.mockResolvedValueOnce({ Item: attempt({ questionIds: ['q1'] }) });
    mocked.content.mockResolvedValueOnce({ Item: { status: 'PUBLISHED' } });
    mocked.discussion
      .mockResolvedValueOnce({
        Item: {
          PK: 'DISCUSSION#QUESTION#q1#VERSION#1.0.0',
          SK: `COMMENT#2026-12-01T00:00:00.000Z#${uuid}`,
          commentId: uuid,
          authorSub: 'u1',
          authorAlias: 'Aprendiz-0123456789',
          content: 'saved',
          status: 'ACTIVE',
          helpfulCount: 2,
          activeReplyCount: 1,
          createdAt: '2026-12-01T00:00:00.000Z',
          version: 2,
        },
      })
      .mockResolvedValueOnce({});

    const deleted = await deleteComment({
      attemptId: 'a1',
      userId: 'u1',
      questionId: 'q1',
      catalogVersion: '1.0.0',
      commentId: uuid,
      createdAt: '2026-12-01T00:00:00.000Z',
      expectedVersion: 2,
    });

    expect(deleted.status).toBe('DELETED');
    expect(deleted.content).toBeNull();
    expect(deleted.authorAlias).toBeNull();
    const transaction = mocked.discussion.mock.calls[1]![0] as TransactWriteCommand;
    expect(transaction.input.TransactItems).toHaveLength(2);
    expect(transaction.input.TransactItems?.[0]?.Update?.ConditionExpression).toContain(
      'authorSub = :userId',
    );
    expect(transaction.input.TransactItems?.[1]?.Update?.UpdateExpression).toContain(
      'activeCommentCount',
    );
  });
});
