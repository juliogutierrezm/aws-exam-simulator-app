import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyResultV2
} from "aws-lambda";

import { jsonResponse } from "../../shared/http/jsonResponse.js";

export const handler = async (
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {
  console.log(event);
  return jsonResponse(
    200,
    {
        status: "ok"

    }
  );
};
