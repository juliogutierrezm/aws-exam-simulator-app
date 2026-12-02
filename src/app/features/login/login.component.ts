import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { authDiagnostic, authErrorDiagnostic, sanitizedAuthError } from '../../core/auth/auth-diagnostics';
import { environment } from '../../../environments/environment';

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
  readonly diagnosticMessage = signal('');
  readonly showDiagnostics = !environment.production && environment.deploymentEnvironment === 'dev';
  readonly form = this.formBuilder.nonNullable.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required]],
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

  private describeNextStep(step: string): string {
    if (step === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') {
      return 'Tu cuenta requiere cambiar la contraseña. Contacta al administrador para completar el acceso.';
    }
    return 'La cuenta requiere un paso de autenticación que no está habilitado en este acceso.';
  }
}
