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

  it('maps account management calls to the existing public Cognito client', async () => {
    configureAmplifyAuth();
    const client = new CognitoAuthClient();
    const targets: string[] = [];
    const fetchSpy = spyOn(globalThis, 'fetch').and.callFake(async (_input, init) => {
      const target = new Headers(init?.headers).get('x-amz-target') ?? '';
      targets.push(target);
      const body = target.endsWith('.SignUp')
        ? { UserSub: 'test-sub', UserConfirmed: false, CodeDeliveryDetails: { AttributeName: 'email', DeliveryMedium: 'EMAIL', Destination: 'm***@example.com' } }
        : target.endsWith('.ResendConfirmationCode') || target.endsWith('.ForgotPassword')
          ? { CodeDeliveryDetails: { AttributeName: 'email', DeliveryMedium: 'EMAIL', Destination: 'm***@example.com' } }
          : {};
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/x-amz-json-1.1' },
      });
    });

    const username = 'member@example.com';
    await client.signUp(username, 'Password!123');
    await client.confirmSignUp(username, '123456');
    await client.resendSignUpCode(username);
    await client.resetPassword(username);
    await client.confirmResetPassword(username, '654321', 'NewPassword!456');

    expect(targets).toEqual([
      'AWSCognitoIdentityProviderService.SignUp',
      'AWSCognitoIdentityProviderService.ConfirmSignUp',
      'AWSCognitoIdentityProviderService.ResendConfirmationCode',
      'AWSCognitoIdentityProviderService.ForgotPassword',
      'AWSCognitoIdentityProviderService.ConfirmForgotPassword',
    ]);
    const requestBodies = fetchSpy.calls.allArgs().map(([, init]) => JSON.parse(String(init?.body)));
    expect(requestBodies[0]).toEqual(jasmine.objectContaining({
      Username: username,
      UserAttributes: [{ Name: 'email', Value: username }],
    }));
    expect(requestBodies.slice(1).every(body => body.ClientId === environment.cognitoUserPoolClientId)).toBeTrue();
  });
});
