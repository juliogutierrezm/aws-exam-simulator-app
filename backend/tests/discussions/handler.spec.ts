import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => ({
  createComment: vi.fn(),
  createReply: vi.fn(),
  deleteComment: vi.fn(),
  deleteReply: vi.fn(),
  editComment: vi.fn(),
  editReply: vi.fn(),
  getDiscussionSummary: vi.fn(),
  listDiscussionPage: vi.fn(),
  setHelpfulVote: vi.fn(),
}));

vi.mock('../../src/application/discussions/discussions.js', () => {
  class DiscussionError extends Error {
    constructor(
      readonly status: number,
      message: string,
      readonly retryAfterSeconds?: number,
    ) {
      super(message);
    }
  }

  return { ...mocked, DiscussionError };
});

import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { DiscussionError } from '../../src/application/discussions/discussions.js';
import { handler } from '../../src/functions/discussions/handler.js';

const postCommentEvent = () =>
  ({
    version: '2.0',
    routeKey: 'POST /attempts/{attemptId}/questions/{questionId}/discussions/comments',
    rawPath: '/attempts/a1/questions/q1/discussions/comments',
    rawQueryString: 'catalogVersion=1.0.0',
    headers: { 'content-type': 'application/json' },
    queryStringParameters: { catalogVersion: '1.0.0' },
    pathParameters: { attemptId: 'a1', questionId: 'q1' },
    requestContext: {
      accountId: 'account',
      apiId: 'api',
      domainName: 'localhost',
      domainPrefix: 'localhost',
      http: {
        method: 'POST',
        path: '/attempts/a1/questions/q1/discussions/comments',
        protocol: 'HTTP/1.1',
        sourceIp: '127.0.0.1',
        userAgent: 'vitest',
      },
      requestId: 'request',
      routeKey: 'POST /attempts/{attemptId}/questions/{questionId}/discussions/comments',
      stage: '$default',
      time: '02/Dec/2026:12:00:00 +0000',
      timeEpoch: 0,
      authorizer: { jwt: { claims: { sub: 'test-user' }, scopes: [] } },
    },
    body: JSON.stringify({
      requestId: '123e4567-e89b-42d3-a456-426614174001',
      commentId: '123e4567-e89b-42d3-a456-426614174000',
      content: 'test',
    }),
    isBase64Encoded: false,
  }) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer;

describe('discussion handler error responses', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns retryAfterSeconds in the 429 JSON body and keeps the Retry-After header', async () => {
    mocked.createComment.mockRejectedValueOnce(
      new DiscussionError(429, 'Please wait before publishing again', 4),
    );

    const response = await handler(postCommentEvent());
    expect(typeof response).toBe('object');
    if (typeof response === 'string') throw new Error('Expected a structured response');

    expect(response.statusCode).toBe(429);
    expect(JSON.parse(response.body ?? '{}')).toEqual({
      message: 'Please wait before publishing again',
      retryAfterSeconds: 4,
    });
    expect(response.headers?.['Retry-After']).toBe('4');
  });

  it('preserves the existing message-only format for non-rate-limit errors', async () => {
    mocked.createComment.mockRejectedValueOnce(new DiscussionError(400, 'content is required'));

    const response = await handler(postCommentEvent());
    expect(typeof response).toBe('object');
    if (typeof response === 'string') throw new Error('Expected a structured response');

    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body ?? '{}')).toEqual({ message: 'content is required' });
  });
});
