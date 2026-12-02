import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("../../src/infrastructure/dynamodb/client.js", () => ({
  documentClient: { send: mocked.send },
  tableName: "user-data"
}));

import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { getUserAttempts } from "../../src/application/attempts/getUserAttempts.js";

const row = (attemptId: string, status?: string) => ({
  PK: `ATTEMPT#${attemptId}`,
  SK: "META",
  GSI1PK: "USER#user-1",
  GSI1SK: `ATTEMPT#2026-12-01#${attemptId}`,
  userId: "user-1",
  attemptId,
  certificationId: "SAA-C03",
  status,
  startedAt: "2026-12-01T00:00:00.000Z",
  questionIds: []
});

describe("visible attempt history pagination", () => {
  beforeEach(() => vi.clearAllMocks());

  it("skips cancelled records across DynamoDB pages without skipping visible attempts", async () => {
    const firstKey = { PK: "ATTEMPT#cancel-1", SK: "META", GSI1PK: "USER#user-1", GSI1SK: "ATTEMPT#1" };
    const secondKey = { PK: "ATTEMPT#cancel-2", SK: "META", GSI1PK: "USER#user-1", GSI1SK: "ATTEMPT#2" };
    mocked.send
      .mockResolvedValueOnce({ Items: [row("cancel-1", "CANCELLED"), row("cancel-2", "CANCELLED")], LastEvaluatedKey: firstKey })
      .mockResolvedValueOnce({ Items: [row("done-1", "COMPLETED"), row("done-2", "COMPLETED")], LastEvaluatedKey: secondKey });

    const page = await getUserAttempts({ userId: "user-1", limit: 2 });
    const secondQuery = mocked.send.mock.calls[1]![0] as QueryCommand;

    expect(page.items.map(attempt => attempt.attemptId)).toEqual(["done-1", "done-2"]);
    expect(page.nextToken).toBe(Buffer.from(JSON.stringify(secondKey)).toString("base64url"));
    expect(secondQuery.input.ExclusiveStartKey).toEqual(firstKey);
    expect(secondQuery.input.Limit).toBe(2);
  });

  it("preserves a legacy attempt that predates the status field", async () => {
    mocked.send.mockResolvedValueOnce({ Items: [row("legacy")] });
    const page = await getUserAttempts({ userId: "user-1" });
    expect(page.items.map(attempt => attempt.attemptId)).toEqual(["legacy"]);
  });
});
