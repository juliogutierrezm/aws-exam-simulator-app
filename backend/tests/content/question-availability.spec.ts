import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("../../src/infrastructure/dynamodb/content.js", () => ({
  contentDocumentClient: { send: mocked.send },
  contentTableName: "content"
}));

import { getQuestionAvailability } from "../../src/application/content/queryQuestions.js";
import { handler } from "../../src/functions/content/availability/handler.js";

const q = (overrides: Record<string, unknown> = {}) => ({
  questionId: "q1", examId: "saa-e01", certificationId: "SAA-C03", catalogVersion: "v2",
  status: "PUBLISHED", examDomain: "domain-a", selectCount: 1,
  metadata: { primary_services: ["amazon-s3"], mentioned_services: [], concepts: ["storage"] },
  question: { scenario: "private stem" }, correctAnswers: ["secret"], feedback: "private feedback",
  ...overrides
});

// Mirrors the attributes returned by DynamoDB's availability ProjectionExpression.
// In particular, it has no question/correctAnswers/feedback, and includes status
// because matchesFilters validates it after DynamoDB applies its FilterExpression.
const projectedQuestion = (overrides: Record<string, unknown> = {}) => {
  const item = q(overrides);
  return {
    questionId: item.questionId,
    examId: item.examId,
    certificationId: item.certificationId,
    catalogVersion: item.catalogVersion,
    examDomain: item.examDomain,
    selectCount: item.selectCount,
    status: item.status,
    metadata: item.metadata
  };
};

const projectAsDynamoDB = (item: ReturnType<typeof q>, expression: string) => ({
  questionId: item.questionId,
  examId: item.examId,
  certificationId: item.certificationId,
  catalogVersion: item.catalogVersion,
  examDomain: item.examDomain,
  selectCount: item.selectCount,
  ...(expression.includes("#catalogStatus") ? { status: item.status } : {}),
  metadata: {
    ...(expression.includes("#metadata.#primaryServices") ? { primary_services: item.metadata.primary_services } : {}),
    ...(expression.includes("#metadata.#mentionedServices") ? { mentioned_services: item.metadata.mentioned_services } : {}),
    ...(expression.includes("#metadata.#concepts") ? { concepts: item.metadata.concepts } : {})
  }
});

describe("question availability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ACTIVE_CATALOG_VERSION = "v2";
  });

  it("aggregates filtered results across pages, including empty pages with a token", async () => {
    const next = { PK: "q2", SK: "META" };
    mocked.send.mockResolvedValueOnce({ Items: [projectedQuestion()], LastEvaluatedKey: next })
      .mockResolvedValueOnce({ Items: [], LastEvaluatedKey: { PK: "q3", SK: "META" } })
      .mockResolvedValueOnce({ Items: [
        projectedQuestion({ questionId: "q2", selectCount: 2 }),
        projectedQuestion({ questionId: "q3", selectCount: 3, metadata: { primary_services: [], mentioned_services: ["amazon-s3"], concepts: ["storage"] } }),
        projectedQuestion({ questionId: "q4", catalogVersion: "old" }),
        projectedQuestion({ questionId: "q5", status: "DRAFT" }),
        projectedQuestion({ questionId: "q6", examDomain: "other" })
      ] });

    await expect(getQuestionAvailability({ certificationId: "SAA-C03", service: "amazon-s3", domain: "domain-a", concept: "storage" }))
      .resolves.toEqual({ totalAvailable: 3, bySelectCount: { 1: 1, 2: 1, 3: 1 } });
    expect(mocked.send).toHaveBeenCalledTimes(3);
    expect(mocked.send.mock.calls[1]![0].input.ExclusiveStartKey).toEqual(next);
    expect(mocked.send.mock.calls[0]![0].input.ProjectionExpression).not.toContain("question.scenario");
    expect(mocked.send.mock.calls[0]![0].input.ProjectionExpression).toContain("#catalogStatus");
  });

  it("returns zero counts for no matches and filters publication/version", async () => {
    mocked.send.mockResolvedValueOnce({ Items: [projectedQuestion({ status: "DRAFT" }), projectedQuestion({ catalogVersion: "old" })] });
    await expect(getQuestionAvailability({})).resolves.toEqual({ totalAvailable: 0, bySelectCount: { 1: 0, 2: 0, 3: 0 } });
  });

  it("counts a record as returned by DynamoDB's exact projection", async () => {
    mocked.send.mockImplementationOnce(async command => ({
      Items: [projectAsDynamoDB(q(), command.input.ProjectionExpression as string)]
    }));
    await expect(getQuestionAvailability({ certificationId: "SAA-C03" }))
      .resolves.toEqual({ totalAvailable: 1, bySelectCount: { 1: 1, 2: 0, 3: 0 } });
  });

  it("returns only the count DTO without content fields", async () => {
    mocked.send.mockResolvedValueOnce({ Items: [projectedQuestion()] });
    const result = await handler({ queryStringParameters: {}, requestContext: { authorizer: { jwt: { claims: { sub: "user" }, scopes: [] } } } } as never);
    expect((result as { statusCode: number }).statusCode).toBe(200);
    expect(JSON.parse((result as { body: string }).body)).toEqual({ totalAvailable: 1, bySelectCount: { 1: 1, 2: 0, 3: 0 } });
  });
});
