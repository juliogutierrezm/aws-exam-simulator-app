import { Injectable } from '@angular/core';
import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from '@aws-amplify/auth';
import type {
  AuthSession,
  ConfirmSignUpOutput,
  ResetPasswordOutput,
  ResendSignUpCodeOutput,
  SignInOutput,
  SignUpOutput,
} from '@aws-amplify/auth';
import { Amplify } from 'aws-amplify';
import { environment } from '../../../environments/environment';
import { authDiagnostic, authErrorDiagnostic } from './auth-diagnostics';

export function configureAmplifyAuth(): void {
  authDiagnostic('amplify.configure.started');
  try {
    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId: environment.cognitoUserPoolId,
          userPoolClientId: environment.cognitoUserPoolClientId,
          loginWith: { username: true },
        },
      },
    });
    verifyAmplifyAuthConfiguration();
    authDiagnostic('amplify.configure.verified', { userPoolConfigured: true });
  } catch (error) {
    authErrorDiagnostic('amplify.configure.failed', error);
    throw error;
  }
}

function verifyAmplifyAuthConfiguration(): void {
  const configuredAuth = Amplify.getConfig().Auth?.Cognito;
  if (
    configuredAuth?.userPoolId !== environment.cognitoUserPoolId ||
    configuredAuth?.userPoolClientId !== environment.cognitoUserPoolClientId
  ) {
    throw new Error('Amplify Cognito configuration verification failed.');
  }
}

@Injectable({ providedIn: 'root' })
export class CognitoAuthClient {
  verifyConfiguration(): void {
    verifyAmplifyAuthConfiguration();
  }

  async fetchSession(forceRefresh = false): Promise<AuthSession> {
    this.verifyConfiguration();
    return fetchAuthSession(forceRefresh ? { forceRefresh: true } : undefined);
  }

  async getCurrentUser() {
    this.verifyConfiguration();
    return getCurrentUser();
  }

  async signIn(username: string, password: string): Promise<SignInOutput> {
    authDiagnostic('cognito.signIn.import.started');
    try {
      this.verifyConfiguration();
      authDiagnostic('cognito.signIn.config.verified');
      return await signIn({
        username,
        password,
        options: { authFlowType: 'USER_PASSWORD_AUTH' },
      });
    } catch (error) {
      authErrorDiagnostic('cognito.signIn.failed', error, username);
      throw error;
    }
  }

  async signUp(username: string, password: string): Promise<SignUpOutput> {
    this.verifyConfiguration();
    return signUp({
      username,
      password,
      options: { userAttributes: { email: username } },
    });
  }

  async confirmSignUp(username: string, confirmationCode: string): Promise<ConfirmSignUpOutput> {
    this.verifyConfiguration();
    return confirmSignUp({ username, confirmationCode });
  }

  async resendSignUpCode(username: string): Promise<ResendSignUpCodeOutput> {
    this.verifyConfiguration();
    return resendSignUpCode({ username });
  }

  async resetPassword(username: string): Promise<ResetPasswordOutput> {
    this.verifyConfiguration();
    return resetPassword({ username });
  }

  async confirmResetPassword(
    username: string,
    confirmationCode: string,
    newPassword: string,
  ): Promise<void> {
    this.verifyConfiguration();
    return confirmResetPassword({ username, confirmationCode, newPassword });
  }

  async signOut(): Promise<void> {
    this.verifyConfiguration();
    return signOut();
  }
}
