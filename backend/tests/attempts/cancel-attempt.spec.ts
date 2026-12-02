import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("../../src/infrastructure/dynamodb/client.js", () => ({
  documentClient: { send: mocked.send },
  tableName: "user-data"
}));

import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { cancelAttempt } from "../../src/application/attempts/cancelAttempt.js";

describe("cancelAttempt conditional write", () => {
  beforeEach(() => vi.clearAllMocks());

  it("updates only status and cancelledAt with an owner and IN_PROGRESS condition", async () => {
    mocked.send.mockResolvedValue({ Attributes: { cancelledAt: "time" } });
    const result = await cancelAttempt({ attemptId: "a1", userId: "u1", cancelledAt: "time" });
    const command = mocked.send.mock.calls[0]![0] as UpdateCommand;
    expect(command.input.Key).toEqual({ PK: "ATTEMPT#a1", SK: "META" });
    expect(String(command.input.ConditionExpression)).toContain("userId = :userId");
    expect(String(command.input.ConditionExpression)).toContain("#status = :inProgress");
    expect(String(command.input.UpdateExpression)).toContain("#status = :cancelled");
    expect(String(command.input.UpdateExpression)).toContain("cancelledAt = :cancelledAt");
    expect(String(command.input.UpdateExpression)).not.toContain("score");
    expect(result).toEqual({ status: "CANCELLED", cancelledAt: "time" });
  });
});
