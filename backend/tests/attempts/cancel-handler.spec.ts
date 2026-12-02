import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({
  cancelAttempt: vi.fn(),
  getAttemptMetadata: vi.fn()
}));

vi.mock("../../src/application/attempts/cancelAttempt.js", () => ({
  cancelAttempt: mocked.cancelAttempt
}));
vi.mock("../../src/application/attempts/getAttempt.js", () => ({
  getAttemptMetadata: mocked.getAttemptMetadata
}));

import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { handler } from "../../src/functions/attempts/cancel/handler.js";

type JsonResponse = { statusCode: number; body?: string };
const event = (attemptId = "attempt-1", userId = "user-1") => ({
  pathParameters: { attemptId },
  requestContext: { authorizer: { jwt: { claims: { sub: userId } } } }
}) as unknown as APIGatewayProxyEventV2WithJWTAuthorizer;

const bodyOf = (response: { body?: string }) => JSON.parse(response.body ?? "{}");
const invoke = async (value = event()): Promise<JsonResponse> =>
  await handler(value) as unknown as JsonResponse;

describe("POST /attempts/{attemptId}/cancel", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["EXAM", "PRACTICE"] as const)("cancels an in-progress %s attempt", async mode => {
    mocked.getAttemptMetadata.mockResolvedValue({ userId: "user-1", status: "IN_PROGRESS", mode });
    mocked.cancelAttempt.mockResolvedValue({ status: "CANCELLED", cancelledAt: "2026-12-01T12:00:00.000Z" });

    const response = await invoke();

    expect(response.statusCode).toBe(200);
    expect(bodyOf(response)).toEqual({ attemptId: "attempt-1", status: "CANCELLED", cancelledAt: "2026-12-01T12:00:00.000Z" });
    expect(mocked.cancelAttempt).toHaveBeenCalledWith(expect.objectContaining({ attemptId: "attempt-1", userId: "user-1" }));
  });

  it("is idempotent for an already cancelled attempt", async () => {
    mocked.getAttemptMetadata.mockResolvedValue({ userId: "user-1", status: "CANCELLED", cancelledAt: "original-time" });
    const response = await invoke();
    expect(response.statusCode).toBe(200);
    expect(bodyOf(response).cancelledAt).toBe("original-time");
    expect(mocked.cancelAttempt).not.toHaveBeenCalled();
  });

  it("does not reveal another user's attempt or write it", async () => {
    mocked.getAttemptMetadata.mockResolvedValue({ userId: "other-user", status: "IN_PROGRESS" });
    const response = await invoke();
    expect(response.statusCode).toBe(403);
    expect(mocked.cancelAttempt).not.toHaveBeenCalled();
  });

  it("rejects completed attempts", async () => {
    mocked.getAttemptMetadata.mockResolvedValue({ userId: "user-1", status: "COMPLETED" });
    const response = await invoke();
    expect(response.statusCode).toBe(409);
    expect(mocked.cancelAttempt).not.toHaveBeenCalled();
  });

  it("resolves a concurrent cancellation as idempotent and completion as conflict", async () => {
    const conditional = Object.assign(new Error("conditional"), { name: "ConditionalCheckFailedException" });
    mocked.getAttemptMetadata
      .mockResolvedValueOnce({ userId: "user-1", status: "IN_PROGRESS" })
      .mockResolvedValueOnce({ userId: "user-1", status: "CANCELLED", cancelledAt: "winner-time" });
    mocked.cancelAttempt.mockRejectedValueOnce(conditional);
    const cancelled = await invoke();
    expect(cancelled.statusCode).toBe(200);
    expect(bodyOf(cancelled).cancelledAt).toBe("winner-time");

    mocked.getAttemptMetadata
      .mockResolvedValueOnce({ userId: "user-1", status: "IN_PROGRESS" })
      .mockResolvedValueOnce({ userId: "user-1", status: "COMPLETED" });
    mocked.cancelAttempt.mockRejectedValueOnce(conditional);
    const completed = await invoke();
    expect(completed.statusCode).toBe(409);
  });
});
