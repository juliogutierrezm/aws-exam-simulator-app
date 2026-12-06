import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { AuthSession } from '@aws-amplify/auth';
import { CognitoAuthClient } from './cognito-auth-client';
import { AuthService } from './auth.service';
import { LocalProgressService } from '../services/local-progress.service';
import { QuizSessionService } from '../services/quiz-session.service';

describe('AuthService', () => {
  let auth: AuthService;
  let cognito: jasmine.SpyObj<CognitoAuthClient>;
  let localProgress: jasmine.SpyObj<LocalProgressService>;
  let quizSession: jasmine.SpyObj<QuizSessionService>;

  beforeEach(() => {
    cognito = jasmine.createSpyObj<CognitoAuthClient>('CognitoAuthClient', [
      'verifyConfiguration', 'fetchSession', 'getCurrentUser', 'signIn', 'signOut',
      'signUp', 'confirmSignUp', 'resendSignUpCode', 'resetPassword', 'confirmResetPassword',
    ]);
    cognito.fetchSession.and.resolveTo({} as AuthSession);
    cognito.signOut.and.resolveTo();
    localProgress = jasmine.createSpyObj<LocalProgressService>(
      'LocalProgressService', ['clearProgressForLogout'],
    );
    quizSession = jasmine.createSpyObj<QuizSessionService>('QuizSessionService', ['clear']);
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigateByUrl: jasmine.createSpy().and.resolveTo(true) } },
        { provide: CognitoAuthClient, useValue: cognito },
        { provide: LocalProgressService, useValue: localProgress },
        { provide: QuizSessionService, useValue: quizSession },
      ],
    });
    auth = TestBed.inject(AuthService);
  });

  it('delegates account management operations without changing session state', async () => {
    cognito.signUp.and.resolveTo({} as never);
    cognito.confirmSignUp.and.resolveTo({} as never);
    cognito.resendSignUpCode.and.resolveTo({} as never);
    cognito.resetPassword.and.resolveTo({} as never);
    cognito.confirmResetPassword.and.resolveTo();

    await auth.signUp('member@example.com', 'Password!123');
    await auth.confirmSignUp('member@example.com', '123456');
    await auth.resendSignUpCode('member@example.com');
    await auth.resetPassword('member@example.com');
    await auth.confirmResetPassword('member@example.com', '654321', 'NewPassword!456');

    expect(cognito.signUp).toHaveBeenCalledOnceWith('member@example.com', 'Password!123');
    expect(cognito.confirmSignUp).toHaveBeenCalledOnceWith('member@example.com', '123456');
    expect(cognito.resendSignUpCode).toHaveBeenCalledOnceWith('member@example.com');
    expect(cognito.resetPassword).toHaveBeenCalledOnceWith('member@example.com');
    expect(cognito.confirmResetPassword).toHaveBeenCalledOnceWith(
      'member@example.com', '654321', 'NewPassword!456',
    );
    expect(auth.isAuthenticated()).toBeFalse();
  });

  it('shares one refresh operation when multiple requests receive 401', async () => {
    let resolveRefresh!: (session: AuthSession) => void;
    const refresh = new Promise<AuthSession>(resolve => { resolveRefresh = resolve; });
    cognito.fetchSession.and.callFake((forceRefresh = false) =>
      forceRefresh ? refresh : Promise.resolve({} as AuthSession),
    );

    await auth.initialize();
    const first = auth.refreshAccessToken();
    const second = auth.refreshAccessToken();
    expect(cognito.fetchSession).toHaveBeenCalledTimes(2); // initialization + one shared refresh
    expect(cognito.fetchSession).toHaveBeenCalledWith(true);

    resolveRefresh({
      tokens: { accessToken: { toString: () => 'fresh-access-token' } },
    } as unknown as AuthSession);
    await expectAsync(Promise.all([first, second])).toBeResolvedTo([
      'fresh-access-token', 'fresh-access-token',
    ]);
    await expectAsync(auth.refreshAccessToken('stale-access-token')).toBeResolvedTo(
      'fresh-access-token',
    );
    expect(cognito.fetchSession).toHaveBeenCalledTimes(2);
  });

  it('restores a signed-in user from the Cognito session', async () => {
    cognito.fetchSession.and.resolveTo({
      tokens: { accessToken: { toString: () => 'access-token' } },
    } as unknown as AuthSession);
    cognito.getCurrentUser.and.resolveTo({ userId: 'user-1', username: 'julio' });

    await auth.initialize();

    expect(auth.isAuthenticated()).toBeTrue();
    expect(auth.user()).toEqual({ userId: 'user-1', username: 'julio' });
  });

  it('clears the legacy local session and progress when logging out', async () => {
    await auth.logout();

    expect(cognito.signOut).toHaveBeenCalledTimes(1);
    expect(quizSession.clear).toHaveBeenCalledTimes(1);
    expect(localProgress.clearProgressForLogout).toHaveBeenCalledTimes(1);
    expect(auth.isAuthenticated()).toBeFalse();
  });

  it('does not let a pending refresh restore auth state after logout', async () => {
    let resolveRefresh!: (session: AuthSession) => void;
    const refresh = new Promise<AuthSession>(resolve => { resolveRefresh = resolve; });
    cognito.fetchSession.and.callFake((forceRefresh = false) =>
      forceRefresh
        ? refresh
        : Promise.resolve({
            tokens: { accessToken: { toString: () => 'before-logout' } },
          } as unknown as AuthSession),
    );
    cognito.getCurrentUser.and.resolveTo({ userId: 'user-1', username: 'julio' });
    await auth.initialize();

    const pendingRefresh = auth.refreshAccessToken('before-logout');
    const logout = auth.logout();
    expect(cognito.signOut).not.toHaveBeenCalled();
    resolveRefresh({
      tokens: { accessToken: { toString: () => 'after-logout' } },
    } as unknown as AuthSession);

    await expectAsync(pendingRefresh).toBeRejected();
    await logout;
    expect(cognito.signOut).toHaveBeenCalledTimes(1);
    expect(auth.isAuthenticated()).toBeFalse();
    expect(auth.user()).toBeNull();
  });
});
