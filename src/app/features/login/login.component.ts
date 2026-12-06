import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { authDiagnostic, authErrorDiagnostic, sanitizedAuthError } from '../../core/auth/auth-diagnostics';
import { environment } from '../../../environments/environment';

type LoginView = 'signIn' | 'signUp' | 'confirmSignUp' | 'requestPasswordReset' | 'confirmPasswordReset';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly diagnosticMessage = signal('');
  readonly view = signal<LoginView>('signIn');
  readonly isSubmitting = signal(false);
  readonly showDiagnostics = !environment.production && environment.deploymentEnvironment === 'dev';
  private pendingUsername = '';
  readonly form = this.formBuilder.nonNullable.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });
  readonly signUpForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });
  readonly confirmSignUpForm = this.formBuilder.nonNullable.group({
    confirmationCode: ['', [Validators.required]],
  });
  readonly resetRequestForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });
  readonly confirmResetForm = this.formBuilder.nonNullable.group({
    confirmationCode: ['', [Validators.required]],
    newPassword: ['', [Validators.required]],
  });

  async submit(): Promise<void> {
    authDiagnostic('login.submit.received');
    if (this.form.invalid || this.auth.isSigningIn()) {
      this.form.markAllAsTouched();
      if (this.showDiagnostics) {
        this.diagnosticMessage.set(this.form.invalid
          ? 'El formulario no pasó la validación; Cognito no fue llamado.'
          : 'Ya hay una operación de inicio de sesión en curso.');
      }
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.diagnosticMessage.set('Enviando credenciales a Cognito…');
    authDiagnostic('login.submit.started');
    let authSucceeded = false;
    try {
      const nextStep = await this.auth.signIn(
        this.form.controls.username.value,
        this.form.controls.password.value,
      );
      if (nextStep) {
        authDiagnostic('login.submit.challenge', { nextStep });
        this.errorMessage.set(this.describeNextStep(nextStep));
        return;
      }
      authSucceeded = true;
    } catch (error) {
      authErrorDiagnostic('login.submit.failed', error, this.form.controls.username.value);
      const details = sanitizedAuthError(error, this.form.controls.username.value);
      this.errorMessage.set('No se pudo iniciar sesión. Revisa tus datos e inténtalo de nuevo.');
      this.diagnosticMessage.set(`Cognito falló (${details.name}): ${details.message}`);
      return;
    }

    if (authSucceeded) {
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      const destination = returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/';
      try {
        await this.router.navigateByUrl(destination);
        authDiagnostic('login.submit.succeeded');
        this.diagnosticMessage.set('Cognito autenticó la cuenta correctamente.');
      } catch (error) {
        authErrorDiagnostic('login.navigation.failed', error);
        const details = sanitizedAuthError(error);
        this.errorMessage.set('La sesión se inició, pero no se pudo abrir la página solicitada.');
        this.diagnosticMessage.set(`La autenticación tuvo éxito; falló la navegación (${details.name}): ${details.message}`);
      }
    }
  }

  showSignUp(): void {
    this.clearSensitiveInputs();
    this.setView('signUp');
  }

  showPasswordReset(): void {
    this.clearSensitiveInputs();
    this.pendingUsername = '';
    this.resetRequestForm.reset();
    this.setView('requestPasswordReset');
  }

  showLogin(): void {
    this.clearSensitiveInputs();
    this.pendingUsername = '';
    this.setView('signIn');
  }

  async register(): Promise<void> {
    this.signUpForm.controls.email.setValue(this.signUpForm.controls.email.value.trim());
    if (!this.startOperation(this.signUpForm)) return;

    const username = this.signUpForm.controls.email.value.trim();
    const password = this.signUpForm.controls.password.value;
    try {
      const result = await this.auth.signUp(username, password);
      this.pendingUsername = username;
      this.signUpForm.controls.password.setValue('');
      if (result.nextStep.signUpStep === 'CONFIRM_SIGN_UP') {
        this.confirmSignUpForm.reset();
        this.view.set('confirmSignUp');
        this.successMessage.set('Enviamos un código si la cuenta puede confirmarse.');
      } else {
        this.form.controls.username.setValue(username);
        this.view.set('signIn');
        this.successMessage.set('El registro se completó. Ya puedes iniciar sesión.');
      }
    } catch {
      this.errorMessage.set('No se pudo completar el registro. Revisa los datos e inténtalo de nuevo.');
    } finally {
      this.signUpForm.controls.password.setValue('');
      this.isSubmitting.set(false);
    }
  }

  async confirmRegistration(): Promise<void> {
    if (!this.startOperation(this.confirmSignUpForm)) return;

    const code = this.confirmSignUpForm.controls.confirmationCode.value.trim();
    try {
      await this.auth.confirmSignUp(this.pendingUsername, code);
      this.form.controls.username.setValue(this.pendingUsername);
      this.form.controls.password.setValue('');
      this.confirmSignUpForm.reset();
      this.view.set('signIn');
      this.successMessage.set('Correo confirmado. Ya puedes iniciar sesión.');
    } catch {
      this.errorMessage.set('No se pudo confirmar la cuenta. Revisa el código e inténtalo de nuevo.');
    } finally {
      this.confirmSignUpForm.controls.confirmationCode.setValue('');
      this.isSubmitting.set(false);
    }
  }

  async resendRegistrationCode(): Promise<void> {
    if (this.isSubmitting() || !this.pendingUsername) return;

    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    try {
      await this.auth.resendSignUpCode(this.pendingUsername);
      this.successMessage.set('Si la cuenta está pendiente, enviamos un nuevo código.');
    } catch {
      this.errorMessage.set('No se pudo reenviar el código. Inténtalo de nuevo más tarde.');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async requestPasswordReset(): Promise<void> {
    this.resetRequestForm.controls.email.setValue(this.resetRequestForm.controls.email.value.trim());
    if (!this.startOperation(this.resetRequestForm)) return;

    this.pendingUsername = this.resetRequestForm.controls.email.value.trim();
    try {
      const result = await this.auth.resetPassword(this.pendingUsername);
      if (result.nextStep.resetPasswordStep === 'CONFIRM_RESET_PASSWORD_WITH_CODE') {
        this.confirmResetForm.reset();
        this.view.set('confirmPasswordReset');
        this.successMessage.set('Si existe una cuenta con ese correo, enviaremos un código.');
      } else {
        this.form.controls.username.setValue(this.pendingUsername);
        this.form.controls.password.setValue('');
        this.view.set('signIn');
        this.successMessage.set('La solicitud se completó. Ya puedes iniciar sesión.');
      }
    } catch {
      this.errorMessage.set('Si existe una cuenta con ese correo, recibirás instrucciones. Inténtalo de nuevo más tarde.');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async confirmPasswordReset(): Promise<void> {
    if (!this.startOperation(this.confirmResetForm)) return;

    const code = this.confirmResetForm.controls.confirmationCode.value.trim();
    const newPassword = this.confirmResetForm.controls.newPassword.value;
    try {
      await this.auth.confirmResetPassword(this.pendingUsername, code, newPassword);
      this.form.controls.username.setValue(this.pendingUsername);
      this.form.controls.password.setValue('');
      this.confirmResetForm.reset();
      this.view.set('signIn');
      this.successMessage.set('Contraseña actualizada. Ya puedes iniciar sesión.');
    } catch {
      this.errorMessage.set('No se pudo actualizar la contraseña. Revisa el código y la contraseña e inténtalo de nuevo.');
    } finally {
      this.confirmResetForm.reset();
      this.isSubmitting.set(false);
    }
  }

  private startOperation(form: typeof this.signUpForm | typeof this.confirmSignUpForm | typeof this.resetRequestForm | typeof this.confirmResetForm): boolean {
    if (form.invalid || this.isSubmitting()) {
      form.markAllAsTouched();
      return false;
    }
    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    return true;
  }

  private setView(view: LoginView): void {
    this.view.set(view);
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  private clearSensitiveInputs(): void {
    this.form.controls.password.setValue('');
    this.signUpForm.controls.password.setValue('');
    this.confirmSignUpForm.controls.confirmationCode.setValue('');
    this.confirmResetForm.reset();
  }

  private describeNextStep(step: string): string {
    if (step === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') {
      return 'Tu cuenta requiere cambiar la contraseña. Contacta al administrador para completar el acceso.';
    }
    return 'La cuenta requiere un paso de autenticación que no está habilitado en este acceso.';
  }
}
