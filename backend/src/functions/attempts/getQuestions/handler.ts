import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2
} from "aws-lambda";

import { jsonResponse } from "../../../shared/http/jsonResponse.js";

import {
  getAttemptMetadata
} from "../../../application/attempts/getAttempt.js";

import {
  getPublicQuestionsByIds
} from "../../../application/content/getPublicQuestionsByIds.js";

export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer
): Promise<APIGatewayProxyResultV2> => {
  try {
    const attemptId =
      event.pathParameters?.attemptId;

    const userId =
      event.requestContext.authorizer.jwt.claims.sub;

    if (!attemptId) {
      return jsonResponse(
        400,
        {
          message: "attemptId is required"

        }
      );
    }

    if (!userId || typeof userId !== "string") {
      return jsonResponse(
        401,
        {
          message: "Unauthorized"

        }
      );
    }

    const metadata =
      await getAttemptMetadata(attemptId);

    if (!metadata) {
      return jsonResponse(
        404,
        {
          message: "Attempt not found"

        }
      );
    }

    if (metadata.userId !== userId) {
      return jsonResponse(
        403,
        {
          message: "Forbidden"

        }
      );
    }

    if (metadata.status === "CANCELLED") {
      return jsonResponse(409, {
        message: "Cancelled attempts cannot be resumed"
      });
    }

    const questionIds: string[] =
      metadata.questionIds ?? [];

    if (questionIds.length === 0) {
      return jsonResponse(
        400,
        {
          message:
            "Attempt has no assigned questions"

        }
      );
    }

    if (
      new Set(questionIds).size !== questionIds.length
    ) {
      throw new Error(
        "Attempt contains duplicate question IDs"
      );
    }

    const catalogVersion =
      metadata.catalogVersion ?? "1.0.0";

    const questions =
      await getPublicQuestionsByIds({
        questionIds,
        catalogVersion
      });

    return jsonResponse(
      200,
      {
        attemptId,

        certificationId:
          metadata.certificationId,

        catalogVersion,

        mode: metadata.mode ?? "EXAM",
        examId: metadata.examId ?? null,
        filters: metadata.filters ?? {},

        status: metadata.status,

        questionCount: questions.length,
        questions

      }
    );
  } catch (error) {
    console.error(
      "Error retrieving attempt questions",
      error
    );

    return jsonResponse(
      500,
      {
        message:
          "Unable to retrieve attempt questions"

      }
    );
  }
};
