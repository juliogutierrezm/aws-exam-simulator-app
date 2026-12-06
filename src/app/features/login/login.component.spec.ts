import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LoginComponent } from './login.component';

describe('LoginComponent account management', () => {
  let auth: {
    isSigningIn: jasmine.Spy;
    signIn: jasmine.Spy;
    signUp: jasmine.Spy;
    confirmSignUp: jasmine.Spy;
    resendSignUpCode: jasmine.Spy;
    resetPassword: jasmine.Spy;
    confirmResetPassword: jasmine.Spy;
  };
  let router: jasmine.SpyObj<Router>;
  let component: LoginComponent;

  beforeEach(() => {
    auth = {
      isSigningIn: jasmine.createSpy().and.returnValue(false),
      signIn: jasmine.createSpy().and.resolveTo(null),
      signUp: jasmine.createSpy().and.resolveTo({
        isSignUpComplete: false,
        nextStep: { signUpStep: 'CONFIRM_SIGN_UP' },
      }),
      confirmSignUp: jasmine.createSpy().and.resolveTo({}),
      resendSignUpCode: jasmine.createSpy().and.resolveTo({}),
      resetPassword: jasmine.createSpy().and.resolveTo({
        nextStep: { resetPasswordStep: 'CONFIRM_RESET_PASSWORD_WITH_CODE' },
      }),
      confirmResetPassword: jasmine.createSpy().and.resolveTo(undefined),
    };
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    router.navigateByUrl.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } },
        },
      ],
    });
    component = TestBed.createComponent(LoginComponent).componentInstance;
  });

  it('registers with email as username and moves to confirmation without retaining the password', async () => {
    component.signUpForm.setValue({ email: ' member@example.com ', password: 'Password!123' });

    await component.register();

    expect(auth.signUp).toHaveBeenCalledOnceWith('member@example.com', 'Password!123');
    expect(component.view()).toBe('confirmSignUp');
    expect(component.signUpForm.controls.password.value).toBe('');
  });

  it('confirms the account, returns to login, and pre-fills only the username', async () => {
    component.signUpForm.setValue({ email: 'member@example.com', password: 'Password!123' });
    await component.register();
    component.confirmSignUpForm.controls.confirmationCode.setValue(' 123456 ');

    await component.confirmRegistration();

    expect(auth.confirmSignUp).toHaveBeenCalledOnceWith('member@example.com', '123456');
    expect(component.view()).toBe('signIn');
    expect(component.form.controls.username.value).toBe('member@example.com');
    expect(component.form.controls.password.value).toBe('');
  });

  it('resends a pending confirmation code through Cognito', async () => {
    component.signUpForm.setValue({ email: 'member@example.com', password: 'Password!123' });
    await component.register();

    await component.resendRegistrationCode();

    expect(auth.resendSignUpCode).toHaveBeenCalledOnceWith('member@example.com');
    expect(component.successMessage()).toContain('enviamos un nuevo código');
  });

  it('completes password recovery and returns to login without retaining secrets', async () => {
    component.resetRequestForm.controls.email.setValue('member@example.com');
    await component.requestPasswordReset();
    component.confirmResetForm.setValue({ confirmationCode: '654321', newPassword: 'NewPassword!456' });

    await component.confirmPasswordReset();

    expect(auth.resetPassword).toHaveBeenCalledOnceWith('member@example.com');
    expect(auth.confirmResetPassword).toHaveBeenCalledOnceWith(
      'member@example.com', '654321', 'NewPassword!456',
    );
    expect(component.view()).toBe('signIn');
    expect(component.form.controls.username.value).toBe('member@example.com');
    expect(component.confirmResetForm.value).toEqual({ confirmationCode: '', newPassword: '' });
  });

  it('shows generic recovery errors without exposing Cognito error text', async () => {
    auth.resetPassword.and.rejectWith(new Error('User member@example.com with code 123456 not found'));
    component.resetRequestForm.controls.email.setValue('member@example.com');

    await component.requestPasswordReset();

    expect(component.errorMessage()).not.toContain('member@example.com');
    expect(component.errorMessage()).not.toContain('123456');
    expect(component.errorMessage()).not.toContain('not found');
  });
});
