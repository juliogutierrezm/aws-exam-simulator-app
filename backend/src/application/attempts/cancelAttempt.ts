import { UpdateCommand } from "@aws-sdk/lib-dynamodb";

import {
  documentClient,
  tableName
} from "../../infrastructure/dynamodb/client.js";

export type CancelAttemptResult = {
  status: "CANCELLED";
  cancelledAt: string;
};

type CancelAttemptInput = {
  attemptId: string;
  userId: string;
  cancelledAt: string;
};

export const cancelAttempt = async (
  input: CancelAttemptInput
): Promise<CancelAttemptResult> => {
  const response = await documentClient.send(
    new UpdateCommand({
      TableName: tableName,
      Key: {
        PK: `ATTEMPT#${input.attemptId}`,
        SK: "META"
      },
      UpdateExpression: "SET #status = :cancelled, cancelledAt = :cancelledAt",
      ConditionExpression: [
        "attribute_exists(PK)",
        "userId = :userId",
        "#status = :inProgress"
      ].join(" AND "),
      ExpressionAttributeNames: {
        "#status": "status"
      },
      ExpressionAttributeValues: {
        ":userId": input.userId,
        ":inProgress": "IN_PROGRESS",
        ":cancelled": "CANCELLED",
        ":cancelledAt": input.cancelledAt
      },
      ReturnValues: "ALL_NEW"
    })
  );

  return {
    status: "CANCELLED",
    cancelledAt: String(response.Attributes?.cancelledAt ?? input.cancelledAt)
  };
};
