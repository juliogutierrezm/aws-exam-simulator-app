import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { getQuestionAvailability, type QueryQuestionsInput } from "../../../application/content/queryQuestions.js";
import { jsonResponse } from "../../../shared/http/jsonResponse.js";

export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer
): Promise<APIGatewayProxyResultV2> => {
  try {
    const params = event.queryStringParameters ?? {};
    const input: Omit<QueryQuestionsInput, "limit" | "nextToken" | "selectCount"> = {};
    for (const key of ["certificationId", "examId", "service", "domain", "concept"] as const) {
      const value = params[key];
      if (value !== undefined) {
        if (!value.trim()) return jsonResponse(400, { message: `Invalid filter: ${key}` });
        input[key] = value.trim();
      }
    }
    return jsonResponse(200, await getQuestionAvailability(input));
  } catch (error) {
    console.error("Error querying question availability", error);
    return jsonResponse(500, { message: "Unable to retrieve question availability" });
  }
};
