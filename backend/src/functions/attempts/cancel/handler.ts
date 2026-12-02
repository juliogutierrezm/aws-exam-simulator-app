import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2
} from "aws-lambda";

import { cancelAttempt } from "../../../application/attempts/cancelAttempt.js";
import { getAttemptMetadata } from "../../../application/attempts/getAttempt.js";
import { jsonResponse } from "../../../shared/http/jsonResponse.js";

const errorName = (error: unknown): string =>
  error instanceof Error ? error.name : "";

export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer
): Promise<APIGatewayProxyResultV2> => {
  const attemptId = event.pathParameters?.attemptId;
  const userId = event.requestContext.authorizer.jwt.claims.sub;

  if (!attemptId) {
    return jsonResponse(400, { message: "attemptId is required" });
  }
  if (!userId || typeof userId !== "string") {
    return jsonResponse(401, { message: "Unauthorized" });
  }

  try {
    const metadata = await getAttemptMetadata(attemptId);
    if (!metadata) {
      return jsonResponse(404, { message: "Attempt not found" });
    }
    if (metadata.userId !== userId) {
      return jsonResponse(403, { message: "Forbidden" });
    }
    if (metadata.status === "CANCELLED") {
      return jsonResponse(200, {
        attemptId,
        status: "CANCELLED",
        cancelledAt: metadata.cancelledAt
      });
    }
    if (metadata.status !== "IN_PROGRESS") {
      return jsonResponse(409, { message: "Attempt is not in progress" });
    }

    const cancelledAt = new Date().toISOString();
    try {
      const result = await cancelAttempt({ attemptId, userId, cancelledAt });
      return jsonResponse(200, { attemptId, ...result });
    } catch (error) {
      if (![
        "ConditionalCheckFailedException",
        "TransactionConflictException",
        "TransactionCanceledException"
      ].includes(errorName(error))) {
        throw error;
      }

      // Resolve races with a strongly consistent read: repeat cancellation is
      // successful, while completion winning the race remains a conflict.
      const latest = await getAttemptMetadata(attemptId);
      if (latest?.userId === userId && latest.status === "CANCELLED") {
        return jsonResponse(200, {
          attemptId,
          status: "CANCELLED",
          cancelledAt: latest.cancelledAt
        });
      }
      if (latest?.userId === userId && latest.status === "COMPLETED") {
        return jsonResponse(409, { message: "Attempt is already completed" });
      }
      if (!latest) {
        return jsonResponse(404, { message: "Attempt not found" });
      }
      if (latest.userId !== userId) {
        return jsonResponse(403, { message: "Forbidden" });
      }
      return jsonResponse(409, { message: "Attempt changed during cancellation. Please retry." });
    }
  } catch (error) {
    console.error("Error cancelling attempt", error);
    return jsonResponse(500, { message: "Unable to cancel attempt" });
  }
};
