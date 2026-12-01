import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2
} from "aws-lambda";

import { jsonResponse } from "../../../shared/http/jsonResponse.js";

import { randomUUID } from "node:crypto";

import {
  createAttempt,
  type AttemptMode,
  type AttemptFilters
} from "../../../application/attempts/createAttempt.js";

import {
  selectAttemptQuestions,
  AttemptSelectionError
} from "../../../application/attempts/selectAttemptQuestions.js";

export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer
): Promise<APIGatewayProxyResultV2> => {
  try {
    const userId =
      event.requestContext.authorizer.jwt.claims.sub;

    if (!userId || typeof userId !== "string") {
      return jsonResponse(
        401,
        {
          message: "Unauthorized"

        }
      );
    }

    let body;

    try {
      body = event.body
        ? JSON.parse(event.body)
        : {};
    } catch {
      return jsonResponse(
        400,
        {
          message: "Invalid JSON body"

        }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return jsonResponse(
        400,
        {
          message: "Invalid request body"

        }
      );
    }

    const mode: AttemptMode = body.mode ?? "EXAM";

    if (mode !== "EXAM" && mode !== "PRACTICE") {
      return jsonResponse(
        400,
        {
          message: "mode must be EXAM or PRACTICE"

        }
      );
    }

    const certificationId = body.certificationId;

    if (
      typeof certificationId !== "string" ||
      !certificationId.trim()
    ) {
      return jsonResponse(
        400,
        {
          message: "certificationId is required"

        }
      );
    }

    const filters: AttemptFilters = {};

    let examId: string | null = null;
    let questionCount: number | undefined;

    if (mode === "EXAM") {
      if (
        typeof body.examId !== "string" ||
        !body.examId.trim()
      ) {
        return jsonResponse(
          400,
          {
            message: "examId is required for EXAM mode"

          }
        );
      }

      examId = body.examId.trim();
    }

    if (mode === "PRACTICE") {
      if (
        !Number.isInteger(body.questionCount) ||
        body.questionCount < 1 ||
        body.questionCount > 100
      ) {
        return jsonResponse(
          400,
          {
            message:
              "questionCount must be an integer between 1 and 100"

          }
        );
      }

      questionCount = body.questionCount;

      const rawFilters = body.filters ?? {};

      if (
        typeof rawFilters !== "object" ||
        Array.isArray(rawFilters)
      ) {
        return jsonResponse(
          400,
          {
            message: "filters must be an object"

          }
        );
      }

      const stringFilters = [
        "examId",
        "domain",
        "service",
        "concept"
      ] as const;

      for (const key of stringFilters) {
        const value = rawFilters[key];

        if (value !== undefined) {
          if (
            typeof value !== "string" ||
            !value.trim()
          ) {
            return jsonResponse(
              400,
              {
                message:
                  `Invalid filter: ${key}`

              }
            );
          }

          filters[key] = value.trim();
        }
      }

      if (rawFilters.selectCount !== undefined) {
        if (
          !Number.isInteger(rawFilters.selectCount) ||
          rawFilters.selectCount < 1
        ) {
          return jsonResponse(
            400,
            {
              message:
                "selectCount must be a positive integer"

            }
          );
        }

        filters.selectCount =
          rawFilters.selectCount;
      }

      examId = filters.examId ?? null;
    }

    const selection = await selectAttemptQuestions({
      mode,
      certificationId: certificationId.trim(),
      filters,

      ...(examId !== null
        ? { examId }
        : {}),

      ...(questionCount !== undefined
        ? { questionCount }
        : {})
    });

    const attemptId = randomUUID();
    const startedAt = new Date().toISOString();

    await createAttempt({
      attemptId,
      userId,

      certificationId: certificationId.trim(),
      catalogVersion: selection.catalogVersion,

      mode,
      examId,
      filters,

      questionIds: selection.questionIds,
      startedAt
    });

    return jsonResponse(
      201,
      {
        attemptId,

        certificationId: certificationId.trim(),
        catalogVersion: selection.catalogVersion,

        mode,
        examId,
        filters,

        status: "IN_PROGRESS",
        startedAt,

        questionCount: selection.questionIds.length,
        questionIds: selection.questionIds

      }
    );
  } catch (error) {
    if (error instanceof AttemptSelectionError) {
      return jsonResponse(
        error.statusCode,
        {
            message: error.message

        }
      );
    }

    console.error(
      "Error creating attempt",
      error
    );

    return jsonResponse(
      500,
      {
        message: "Unable to create attempt"

      }
    );
  }
};
