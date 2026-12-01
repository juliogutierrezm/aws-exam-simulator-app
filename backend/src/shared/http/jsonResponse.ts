import type {
  APIGatewayProxyStructuredResultV2
} from "aws-lambda";

export const jsonResponse = (
  statusCode: number,
  body: unknown
): APIGatewayProxyStructuredResultV2 => ({
  statusCode,

  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  },

  body: JSON.stringify(body)
});