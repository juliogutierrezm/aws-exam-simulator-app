export const environment = {
  production: true,
  // Only DEV infrastructure values are available for this integration.
  // Replace these public identifiers before configuring a production deployment.
  deploymentEnvironment: 'dev',
  apiBaseUrl: 'https://24b6yjuryh.execute-api.us-east-1.amazonaws.com',
  awsRegion: 'us-east-1',
  cognitoUserPoolId: 'us-east-1_qhf8qT1NS',
  cognitoUserPoolClientId: '6dv8n3sr0i7g28ec1lhprskvns',
  features: {
    questionDiscussions: false,
  },
} as const;
