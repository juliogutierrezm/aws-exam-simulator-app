import { Amplify } from 'aws-amplify';
import { environment } from '../../../environments/environment';
import { CognitoAuthClient, configureAmplifyAuth } from './cognito-auth-client';

describe('CognitoAuthClient configuration', () => {
  it('uses the configured Cognito pool in an actual Auth SDK request', async () => {
    configureAmplifyAuth();
    const client = new CognitoAuthClient();
    const fetchSpy = spyOn(globalThis, 'fetch').and.resolveTo(new Response(
      JSON.stringify({ __type: 'NotAuthorizedException', message: 'Mock rejection' }),
      {
        status: 400,
        headers: { 'content-type': 'application/x-amz-json-1.1' },
      },
    ));

    await expectAsync(client.signIn('mock-user', 'mock-password')).toBeRejected();

    const cognito = Amplify.getConfig().Auth?.Cognito;
    expect(cognito?.userPoolId).toBe(environment.cognitoUserPoolId);
    expect(cognito?.userPoolClientId).toBe(environment.cognitoUserPoolClientId);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.calls.mostRecent().args;
    expect(String(url)).toBe('https://cognito-idp.us-east-1.amazonaws.com/');
    const headers = new Headers(init?.headers);
    expect(headers.get('x-amz-target')).toBe('AWSCognitoIdentityProviderService.InitiateAuth');
    const body = JSON.parse(String(init?.body));
    expect(body.AuthFlow).toBe('USER_PASSWORD_AUTH');
    expect(body.ClientId).toBe(environment.cognitoUserPoolClientId);
  });
});
