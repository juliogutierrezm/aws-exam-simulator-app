import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CognitoAuthClient } from './cognito-auth-client';
import type {
  ConfirmSignUpOutput,
  ResetPasswordOutput,
  ResendSignUpCodeOutput,
  SignUpOutput,
} from '@aws-amplify/auth';
import { LocalProgressService } from '../services/local-progress.service';
import { QuizSessionService } from '../services/quiz-session.service';
import { authDiagnostic, authErrorDiagnostic } from './auth-diagnostics';

export interface AuthenticatedUser {
  userId: string;
  username: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly cognito = inject(CognitoAuthClient);
  private readonly router = inject(Router);
  private readonly localProgress = inject(LocalProgressService);
  private readonly quizSession = inject(QuizSessionService);
  private initialized?: Promise<void>;
  private refreshInFlight?: Promise<string>;
  private expirationInFlight?: Promise<void>;
  private currentAccessToken?: string;
  private sessionGeneration = 0;

  private readonly authenticatedUser = signal<AuthenticatedUser | null>(null);
  readonly user = this.authenticatedUser.asReadonly();
  readonly isAuthenticated = signal(false);
  readonly isSigningIn = signal(false);

  initialize(): Promise<void> {
    this.initialized ??= this.restoreSession();
    return this.initialized;
  }

  async signIn(username: string, password: string): Promise<string | null> {
    this.isSigningIn.set(true);
    authDiagnostic('signin.operation.started');
    try {
      const response = await this.cognito.signIn(username.trim(), password);
      authDiagnostic('signin.operation.completed', {
        isSignedIn: response.isSignedIn,
        nextStep: response.isSignedIn ? 'DONE' : response.nextStep.signInStep,
      });
      if (!response.isSignedIn) return response.nextStep.signInStep;
      await this.updateAuthenticatedUser();
      return null;
    } catch (error) {
      authErrorDiagnostic('signin.operation.failed', error, username.trim());
      throw error;
    } finally {
      this.isSigningIn.set(false);
    }
  }

  signUp(username: string, password: string): Promise<SignUpOutput> {
    return this.cognito.signUp(username, password);
  }

  confirmSignUp(username: string, confirmationCode: string): Promise<ConfirmSignUpOutput> {
    return this.cognito.confirmSignUp(username, confirmationCode);
  }

  resendSignUpCode(username: string): Promise<ResendSignUpCodeOutput> {
    return this.cognito.resendSignUpCode(username);
  }

  resetPassword(username: string): Promise<ResetPasswordOutput> {
    return this.cognito.resetPassword(username);
  }

  confirmResetPassword(
    username: string,
    confirmationCode: string,
    newPassword: string,
  ): Promise<void> {
    return this.cognito.confirmResetPassword(username, confirmationCode, newPassword);
  }

  async getAccessToken(): Promise<string> {
    await this.initialize();
    const session = await this.cognito.fetchSession();
    const token = session.tokens?.accessToken?.toString();
    if (!token) throw new Error('No authenticated access token is available.');
    this.currentAccessToken = token;
    return token;
  }

  refreshAccessToken(rejectedToken?: string): Promise<string> {
    if (rejectedToken && this.currentAccessToken && this.currentAccessToken !== rejectedToken) {
      return Promise.resolve(this.currentAccessToken);
    }
    if (!this.refreshInFlight) {
      const generation = this.sessionGeneration;
      this.refreshInFlight = this.cognito
        .fetchSession(true)
        .then(session => {
          if (generation !== this.sessionGeneration) {
            throw new Error('The session changed while the access token was refreshing.');
          }
          const token = session.tokens?.accessToken?.toString();
          if (!token) throw new Error('The Cognito session could not be refreshed.');
          this.currentAccessToken = token;
          return token;
        })
        .finally(() => {
          this.refreshInFlight = undefined;
        });
    }
    return this.refreshInFlight;
  }

  async logout(): Promise<void> {
    this.sessionGeneration++;
    const userId = this.authenticatedUser()?.userId;
    const pendingRefresh = this.refreshInFlight;
    if (pendingRefresh) await pendingRefresh.catch(() => undefined);
    try {
      await this.cognito.signOut();
    } catch {
      // Clear the local session even if Cognito cannot be reached during logout.
    } finally {
      this.currentAccessToken = undefined;
      if (userId) this.clearUserScopedState(userId);
      this.quizSession.clear();
      this.localProgress.clearProgressForLogout();
      this.setSignedOut();
      await this.router.navigateByUrl('/login');
    }
  }

  expireSession(): Promise<void> {
    if (!this.expirationInFlight) {
      this.expirationInFlight = this.logout()
        .catch(() => undefined)
        .finally(() => {
          this.expirationInFlight = undefined;
        });
    }
    return this.expirationInFlight;
  }

  private async restoreSession(): Promise<void> {
    try {
      authDiagnostic('amplify.initialization.started');
      this.cognito.verifyConfiguration();
      authDiagnostic('amplify.initialization.completed');
      await this.updateAuthenticatedUser();
      authDiagnostic('session.restore.completed', { isAuthenticated: this.isAuthenticated() });
    } catch (error) {
      authErrorDiagnostic('session.restore.failed', error);
      this.setSignedOut();
    }
  }

  private async updateAuthenticatedUser(): Promise<void> {
    const session = await this.cognito.fetchSession();
    const accessToken = session.tokens?.accessToken?.toString();
    if (!accessToken) {
      this.setSignedOut();
      return;
    }
    this.currentAccessToken = accessToken;
    const currentUser = await this.cognito.getCurrentUser();
    this.authenticatedUser.set({ userId: currentUser.userId, username: currentUser.username });
    this.isAuthenticated.set(true);
  }

  private setSignedOut(): void {
    this.authenticatedUser.set(null);
    this.isAuthenticated.set(false);
  }

  private clearUserScopedState(userId: string): void {
    const prefix = `cloudcase-hub:${encodeURIComponent(userId)}:`;
    try {
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if (key?.startsWith(prefix)) localStorage.removeItem(key);
      }
    } catch {
      // The UI remains signed out if browser storage is unavailable.
    }
  }
}
