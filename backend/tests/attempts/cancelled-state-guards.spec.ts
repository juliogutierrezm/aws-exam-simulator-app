import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({
  getAttempt: vi.fn(),
  getAttemptMetadata: vi.fn(),
  getQuestionsByIds: vi.fn(),
  getPublicQuestionsByIds: vi.fn(),
  updateAnswer: vi.fn(),
  completeAttempt: vi.fn()
}));

vi.mock("../../src/application/attempts/getAttempt.js", () => ({
  getAttempt: mocked.getAttempt,
  getAttemptMetadata: mocked.getAttemptMetadata
}));
vi.mock("../../src/application/attempts/updateAnswer.js", () => ({ updateAnswer: mocked.updateAnswer }));
vi.mock("../../src/application/attempts/completeAttempt.js", () => ({ completeAttempt: mocked.completeAttempt }));
vi.mock("../../src/application/content/getQuestionsByIds.js", () => ({ getQuestionsByIds: mocked.getQuestionsByIds }));
vi.mock("../../src/application/content/getPublicQuestionsByIds.js", () => ({ getPublicQuestionsByIds: mocked.getPublicQuestionsByIds }));

import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { handler as getQuestionsHandler } from "../../src/functions/attempts/getQuestions/handler.js";
import { handler as updateAnswerHandler } from "../../src/functions/attempts/updateAnswer/handler.js";
import { handler as completeHandler } from "../../src/functions/attempts/complete/handler.js";
import { handler as getResultHandler } from "../../src/functions/attempts/getResult/handler.js";

type JsonResponse = { statusCode: number; body?: string };
const event = (body?: string) => ({
  pathParameters: { attemptId: "attempt-1", questionId: "q1" },
  requestContext: { authorizer: { jwt: { claims: { sub: "user-1" } } } },
  ...(body === undefined ? {} : { body })
}) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer;
const invoke = async (handler: (e: APIGatewayProxyEventV2WithJWTAuthorizer) => Promise<unknown>, body?: string) =>
  await handler(event(body)) as JsonResponse;

describe("cancelled attempt access guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocked.getAttemptMetadata.mockResolvedValue({ userId: "user-1", status: "CANCELLED" });
    mocked.getAttempt.mockResolvedValue([{ SK: "META", userId: "user-1", status: "CANCELLED" }]);
  });

  it("cannot reload assigned questions", async () => {
    const response = await invoke(getQuestionsHandler);
    expect(response.statusCode).toBe(409);
    expect(mocked.getPublicQuestionsByIds).not.toHaveBeenCalled();
  });

  it("cannot update answers", async () => {
    const response = await invoke(updateAnswerHandler, JSON.stringify({ selectedAnswers: ["A"] }));
    expect(response.statusCode).toBe(409);
    expect(mocked.updateAnswer).not.toHaveBeenCalled();
  });

  it("cannot calculate a completed result", async () => {
    const response = await invoke(completeHandler);
    expect(response.statusCode).toBe(409);
    expect(mocked.completeAttempt).not.toHaveBeenCalled();
    expect(mocked.getQuestionsByIds).not.toHaveBeenCalled();
  });

  it("cannot produce a result payload", async () => {
    const response = await invoke(getResultHandler);
    expect(response.statusCode).toBe(409);
    expect(mocked.getQuestionsByIds).not.toHaveBeenCalled();
  });
});
