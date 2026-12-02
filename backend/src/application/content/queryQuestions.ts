import {
  QueryCommand,
  ScanCommand
} from "@aws-sdk/lib-dynamodb";

import {
  contentDocumentClient,
  contentTableName
} from "../../infrastructure/dynamodb/content.js";

export type QueryQuestionsInput = {
  examId?: string;
  certificationId?: string;
  domain?: string;
  selectCount?: number;
  service?: string;
  concept?: string;
  limit?: number;
  nextToken?: string;
};

export type QuestionAvailability = {
  totalAvailable: number;
  bySelectCount: { 1: number; 2: number; 3: number };
};

type PublicQuestion = {
  questionId: string;
  examId: string;
  certificationId: string;
  catalogVersion: string;
  bankIndex: number;
  examDomain: string;
  selectCount: number;

  question: {
    scenario: string;
    options: Array<{
      id: string;
      text: string;
    }>;
  };

  metadata: {
    primary_services?: string[];
    mentioned_services?: string[];
    concepts?: string[];
    difficulty?: string;
    question_style?: string;
    architecture_patterns?: string[];
    [key: string]: unknown;
  };

  references: string[];
};

type QueryQuestionsResult = {
  items: PublicQuestion[];
  nextToken: string | null;
};

const getActiveCatalogVersion = (): string => {
  const version =
    process.env.ACTIVE_CATALOG_VERSION?.trim();

  if (!version) {
    throw new Error(
      "ACTIVE_CATALOG_VERSION environment variable is required"
    );
  }

  return version;
};

const encodeToken = (
  key: Record<string, unknown> | undefined
): string | null => {
  if (!key) {
    return null;
  }

  return Buffer.from(
    JSON.stringify(key)
  ).toString("base64");
};

const decodeToken = (
  token?: string
): Record<string, unknown> | undefined => {
  if (!token) {
    return undefined;
  }

  return JSON.parse(
    Buffer.from(token, "base64").toString("utf8")
  );
};

const toPublicQuestion = (
  item: Record<string, any>
): PublicQuestion => ({
  questionId: item.questionId,
  examId: item.examId,
  certificationId: item.certificationId,
  catalogVersion: item.catalogVersion,

  bankIndex: item.bankIndex,
  examDomain: item.examDomain,
  selectCount: item.selectCount,

  question: {
    scenario: item.question.scenario,

    options: item.question.options.map(
      (option: { id: string; text: string }) => ({
        id: option.id,
        text: option.text
      })
    )
  },

  metadata: item.metadata ?? {},
  references: item.references ?? []
});

const matchesFilters = (
  item: Record<string, any>,
  input: QueryQuestionsInput,
  activeCatalogVersion: string
): boolean => {
  // Only allow published questions.
  if (item.status !== "PUBLISHED") {
    return false;
  }

  // Only allow the active catalog version.
  if (
    item.catalogVersion !== activeCatalogVersion
  ) {
    return false;
  }

  if (
    input.examId &&
    item.examId !== input.examId
  ) {
    return false;
  }

  if (
    input.certificationId &&
    item.certificationId !== input.certificationId
  ) {
    return false;
  }

  if (
    input.domain &&
    item.examDomain !== input.domain
  ) {
    return false;
  }

  if (
    input.selectCount !== undefined &&
    item.selectCount !== input.selectCount
  ) {
    return false;
  }

  if (input.service) {
    const primaryServices =
      item.metadata?.primary_services ?? [];

    const mentionedServices =
      item.metadata?.mentioned_services ?? [];

    const services = new Set([
      ...primaryServices,
      ...mentionedServices
    ]);

    if (!services.has(input.service)) {
      return false;
    }
  }

  if (input.concept) {
    const concepts =
      item.metadata?.concepts ?? [];

    if (!concepts.includes(input.concept)) {
      return false;
    }
  }

  return true;
};

/** Counts published questions in the active catalog using one paginated DynamoDB traversal. */
export const getQuestionAvailability = async (
  input: Omit<QueryQuestionsInput, "limit" | "nextToken" | "selectCount">
): Promise<QuestionAvailability> => {
  const activeCatalogVersion = getActiveCatalogVersion();
  const result: QuestionAvailability = {
    totalAvailable: 0,
    bySelectCount: { 1: 0, 2: 0, 3: 0 }
  };
  let lastEvaluatedKey: Record<string, unknown> | undefined;
  const filterExpression = "#catalogStatus = :published AND #catalogVersion = :activeVersion";
  const expressionAttributeNames = { "#catalogStatus": "status", "#catalogVersion": "catalogVersion" };
  const expressionAttributeValues = { ":published": "PUBLISHED", ":activeVersion": activeCatalogVersion };

  do {
    const response = input.examId
      ? await contentDocumentClient.send(new QueryCommand({
          TableName: contentTableName,
          IndexName: "GSI1",
          KeyConditionExpression: "GSI1PK = :gsi1pk",
          FilterExpression: filterExpression,
          ProjectionExpression: "questionId, examId, certificationId, catalogVersion, examDomain, selectCount, #catalogStatus, #metadata.#primaryServices, #metadata.#mentionedServices, #metadata.#concepts",
          ExpressionAttributeNames: {
            ...expressionAttributeNames,
            "#metadata": "metadata",
            "#primaryServices": "primary_services",
            "#mentionedServices": "mentioned_services",
            "#concepts": "concepts"
          },
          ExpressionAttributeValues: { ...expressionAttributeValues, ":gsi1pk": `EXAM#${input.examId}` },
          ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {})
        }))
      : await contentDocumentClient.send(new ScanCommand({
          TableName: contentTableName,
          FilterExpression: filterExpression,
          ProjectionExpression: "questionId, examId, certificationId, catalogVersion, examDomain, selectCount, #catalogStatus, #metadata.#primaryServices, #metadata.#mentionedServices, #metadata.#concepts",
          ExpressionAttributeNames: {
            ...expressionAttributeNames,
            "#metadata": "metadata",
            "#primaryServices": "primary_services",
            "#mentionedServices": "mentioned_services",
            "#concepts": "concepts"
          },
          ExpressionAttributeValues: expressionAttributeValues,
          ...(lastEvaluatedKey ? { ExclusiveStartKey: lastEvaluatedKey } : {})
        }));

    for (const item of response.Items ?? []) {
      if (!matchesFilters(item, input, activeCatalogVersion)) continue;
      result.totalAvailable++;
      const selectCount = Number(item.selectCount);
      if (selectCount === 1 || selectCount === 2 || selectCount === 3) {
        result.bySelectCount[selectCount]++;
      }
    }
    lastEvaluatedKey = response.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return result;
};

export const queryQuestions = async (
  input: QueryQuestionsInput
): Promise<QueryQuestionsResult> => {
  const activeCatalogVersion =
    getActiveCatalogVersion();

  const exclusiveStartKey =
    decodeToken(input.nextToken);

  const limit = Math.min(
    Math.max(input.limit ?? 50, 1),
    100
  );

  let items: Record<string, any>[] = [];

  let lastEvaluatedKey:
    | Record<string, unknown>
    | undefined;

  // Catalog visibility rules applied by DynamoDB.
  const filterExpression =
    "#catalogStatus = :published AND #catalogVersion = :activeVersion";

  const expressionAttributeNames = {
    "#catalogStatus": "status",
    "#catalogVersion": "catalogVersion"
  };

  const expressionAttributeValues = {
    ":published": "PUBLISHED",
    ":activeVersion": activeCatalogVersion
  };

  if (input.examId) {
    const response =
      await contentDocumentClient.send(
        new QueryCommand({
          TableName: contentTableName,

          IndexName: "GSI1",

          KeyConditionExpression:
            "GSI1PK = :gsi1pk",

          FilterExpression:
            filterExpression,

          ExpressionAttributeNames:
            expressionAttributeNames,

          ExpressionAttributeValues: {
            ...expressionAttributeValues,

            ":gsi1pk":
              `EXAM#${input.examId}`
          },

          ...(exclusiveStartKey
            ? {
                ExclusiveStartKey:
                  exclusiveStartKey
              }
            : {}),

          Limit: limit
        })
      );

    items = response.Items ?? [];

    lastEvaluatedKey =
      response.LastEvaluatedKey;

  } else {
    const response =
      await contentDocumentClient.send(
        new ScanCommand({
          TableName: contentTableName,

          FilterExpression:
            filterExpression,

          ExpressionAttributeNames:
            expressionAttributeNames,

          ExpressionAttributeValues:
            expressionAttributeValues,

          ...(exclusiveStartKey
            ? {
                ExclusiveStartKey:
                  exclusiveStartKey
              }
            : {}),

          Limit: limit
        })
      );

    items = response.Items ?? [];

    lastEvaluatedKey =
      response.LastEvaluatedKey;
  }

  const filteredItems = items
    .filter((item) =>
      matchesFilters(
        item,
        input,
        activeCatalogVersion
      )
    )
    .map(toPublicQuestion);

  return {
    items: filteredItems,

    nextToken:
      encodeToken(lastEvaluatedKey)
  };
};
