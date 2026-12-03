import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from 'aws-lambda';
import {
  createComment,
  createReply,
  deleteComment,
  deleteReply,
  DiscussionError,
  editComment,
  editReply,
  getDiscussionSummary,
  listDiscussionPage,
  setHelpfulVote,
} from '../../application/discussions/discussions.js';
import { jsonResponse } from '../../shared/http/jsonResponse.js';

const readBody = (event: APIGatewayProxyEventV2WithJWTAuthorizer): Record<string, unknown> => {
  if (!event.body) return {};
  try {
    const value: unknown = JSON.parse(
      event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body,
    );
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new DiscussionError(400, 'Invalid JSON body');
  }
};
const required = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || !value.trim())
    throw new DiscussionError(400, `${name} is required`);
  return value.trim();
};
const int = (value: unknown, name: string): number => {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(number) || number < 1)
    throw new DiscussionError(400, `${name} must be a positive integer`);
  return number;
};

export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyResultV2> => {
  try {
    const userId = event.requestContext.authorizer.jwt.claims.sub;
    if (!userId || typeof userId !== 'string')
      return jsonResponse(401, { message: 'Unauthorized' });
    const params = event.pathParameters ?? {};
    const query = event.queryStringParameters ?? {};
    const route = event.routeKey;
    const attemptId = params.attemptId;

    if (route === 'GET /attempts/{attemptId}/discussions/summary') {
      if (!attemptId) throw new DiscussionError(400, 'attemptId is required');
      return jsonResponse(200, await getDiscussionSummary(attemptId, userId));
    }

    const context = {
      attemptId: required(attemptId, 'attemptId'),
      userId,
      questionId: required(params.questionId, 'questionId'),
      catalogVersion: required(query.catalogVersion, 'catalogVersion'),
    };
    const isReplies = route.includes('/replies');
    const token = () => {
      if (query.nextToken === undefined) return undefined;
      if (!query.nextToken.trim() || query.nextToken.length > 4096)
        throw new DiscussionError(400, 'Invalid pagination token');
      return query.nextToken;
    };

    if (route.startsWith('GET ') && route.endsWith('/discussions')) {
      const limit = query.limit === undefined ? undefined : int(query.limit, 'limit');
      const nextToken = token();
      return jsonResponse(
        200,
        await listDiscussionPage({
          ...context,
          direction: 'comments',
          ...(limit ? { limit } : {}),
          ...(nextToken ? { nextToken } : {}),
        }),
      );
    }
    if (route.startsWith('GET ') && route.endsWith('/replies')) {
      const limit = query.limit === undefined ? undefined : int(query.limit, 'limit');
      const nextToken = token();
      return jsonResponse(
        200,
        await listDiscussionPage({
          ...context,
          direction: 'replies',
          parentCommentId: required(params.commentId, 'commentId'),
          parentCreatedAt: required(query.parentCreatedAt, 'parentCreatedAt'),
          ...(limit ? { limit } : {}),
          ...(nextToken ? { nextToken } : {}),
        }),
      );
    }

    const body = readBody(event);
    const requestId = body.requestId as string | undefined;
    const content = body.content as string | undefined;
    const createdAt = (body.createdAt as string | undefined) ?? query.createdAt;
    const expectedVersion =
      body.expectedVersion ??
      (query.expectedVersion === undefined ? undefined : Number(query.expectedVersion));
    const commentId = params.commentId;
    const replyId = params.replyId;
    const parentCommentId =
      commentId ?? (body.parentCommentId as string | undefined) ?? query.parentCommentId;
    const parentCreatedAt = (body.parentCreatedAt as string | undefined) ?? query.parentCreatedAt;
    const write = {
      ...context,
      ...(requestId ? { requestId } : {}),
      ...(content !== undefined ? { content } : {}),
      ...(commentId ? { commentId } : {}),
      ...(replyId ? { replyId } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(parentCommentId ? { parentCommentId } : {}),
      ...(parentCreatedAt ? { parentCreatedAt } : {}),
      ...(expectedVersion !== undefined
        ? { expectedVersion: int(expectedVersion, 'expectedVersion') }
        : {}),
    };

    if (route === 'POST /attempts/{attemptId}/questions/{questionId}/discussions/comments')
      return jsonResponse(
        201,
        await createComment({
          ...write,
          requestId: required(requestId, 'requestId'),
          content: required(content, 'content'),
          commentId: required(body.commentId as string | undefined, 'commentId'),
        }),
      );
    if (
      route ===
      'POST /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies'
    )
      return jsonResponse(
        201,
        await createReply({
          ...write,
          requestId: required(requestId, 'requestId'),
          content: required(content, 'content'),
          replyId: required(body.replyId as string | undefined, 'replyId'),
          parentCommentId: required(commentId, 'commentId'),
          parentCreatedAt: required(parentCreatedAt, 'parentCreatedAt'),
        }),
      );

    const isVote = route.endsWith('/vote');
    const active = event.requestContext.http.method === 'PUT';
    if (
      isVote &&
      (event.requestContext.http.method === 'PUT' || event.requestContext.http.method === 'DELETE')
    ) {
      return jsonResponse(
        200,
        await setHelpfulVote({
          ...context,
          ...(commentId ? { commentId } : {}),
          ...(replyId ? { replyId } : {}),
          ...(createdAt ? { createdAt } : {}),
          ...(parentCommentId ? { parentCommentId } : {}),
          createdAt: required(createdAt, 'createdAt'),
          active,
        }),
      );
    }
    if (event.requestContext.http.method === 'PATCH' && commentId && !isReplies)
      return jsonResponse(
        200,
        await editComment({
          ...write,
          commentId,
          createdAt: required(createdAt, 'createdAt'),
          expectedVersion: int(expectedVersion, 'expectedVersion'),
          content: required(content, 'content'),
        }),
      );
    if (event.requestContext.http.method === 'DELETE' && commentId && !isReplies)
      return jsonResponse(
        200,
        await deleteComment({
          ...write,
          commentId,
          createdAt: required(createdAt, 'createdAt'),
          expectedVersion: int(expectedVersion, 'expectedVersion'),
        }),
      );
    if (event.requestContext.http.method === 'PATCH' && replyId)
      return jsonResponse(
        200,
        await editReply({
          ...write,
          replyId,
          parentCommentId: required(parentCommentId, 'parentCommentId'),
          parentCreatedAt: required(parentCreatedAt, 'parentCreatedAt'),
          createdAt: required(createdAt, 'createdAt'),
          expectedVersion: int(expectedVersion, 'expectedVersion'),
          content: required(content, 'content'),
        }),
      );
    if (event.requestContext.http.method === 'DELETE' && replyId)
      return jsonResponse(
        200,
        await deleteReply({
          ...write,
          replyId,
          parentCommentId: required(parentCommentId, 'parentCommentId'),
          parentCreatedAt: required(parentCreatedAt, 'parentCreatedAt'),
          createdAt: required(createdAt, 'createdAt'),
          expectedVersion: int(expectedVersion, 'expectedVersion'),
        }),
      );
    throw new DiscussionError(404, 'Route not found');
  } catch (error) {
    if (error instanceof DiscussionError) {
      const response = jsonResponse(error.status, {
        message: error.message,
        ...(error.status === 429 && error.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: error.retryAfterSeconds }
          : {}),
      });
      if (error.retryAfterSeconds && response.headers)
        response.headers['Retry-After'] = String(error.retryAfterSeconds);
      return response;
    }
    console.error('Error handling question discussion request', error);
    return jsonResponse(500, { message: 'Unable to process discussion request' });
  }
};
