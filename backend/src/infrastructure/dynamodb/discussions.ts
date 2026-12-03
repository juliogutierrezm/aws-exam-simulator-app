import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({});
export const discussionsDocumentClient = DynamoDBDocumentClient.from(client);
export const discussionsTableName = process.env.DISCUSSIONS_TABLE_NAME;

if (!discussionsTableName) {
  throw new Error('DISCUSSIONS_TABLE_NAME environment variable is required');
}
