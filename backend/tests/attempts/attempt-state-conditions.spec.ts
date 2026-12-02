import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("../../src/infrastructure/dynamodb/client.js", () => ({
  documentClient: { send: mocked.send },
  tableName: "user-data"
}));

import { TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { updateAnswer } from "../../src/application/attempts/updateAnswer.js";
import { completeAttempt } from "../../src/application/attempts/completeAttempt.js";

describe("save, complete, and cancel state conditions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("conditions answer transactions on the META item remaining IN_PROGRESS", async () => {
    mocked.send.mockResolvedValue({});
    await updateAnswer({
      attemptId: "a1", userId: "u1", questionId: "q1",
      selectedAnswers: ["A"], markedForReview: false, updatedAt: "now"
    });
    const command = mocked.send.mock.calls[0]![0] as TransactWriteCommand;
    const metaUpdate = command.input.TransactItems?.[0]?.Update;
    expect(metaUpdate?.Key).toEqual({ PK: "ATTEMPT#a1", SK: "META" });
    expect(metaUpdate?.ConditionExpression).toContain("userId = :userId");
    expect(metaUpdate?.ConditionExpression).toContain("#status = :inProgress");
  });

  it("conditions completion on IN_PROGRESS and the captured answer revision", async () => {
    mocked.send.mockResolvedValue({});
    await completeAttempt({
      attemptId: "a1", userId: "u1", expectedAnswerRevision: 3,
      score: 75, correctCount: 3, incorrectCount: 1, unansweredCount: 0,
      totalQuestions: 4, durationSeconds: 10, completedAt: "now"
    });
    const command = mocked.send.mock.calls[0]![0] as UpdateCommand;
    expect(command.input.ConditionExpression).toContain("#status = :inProgress");
    expect(command.input.ConditionExpression).toContain("answerRevision = :expectedRevision");
  });
});
