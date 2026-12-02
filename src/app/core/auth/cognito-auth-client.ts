import { Injectable } from '@angular/core';
import { fetchAuthSession, getCurrentUser, signIn, signOut } from '@aws-amplify/auth';
import type { AuthSession, SignInOutput } from '@aws-amplify/auth';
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

  async signOut(): Promise<void> {
    this.verifyConfiguration();
    return signOut();
  }
}
