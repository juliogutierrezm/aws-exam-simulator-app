import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { UserAttempt, UserStatistics } from '../../core/api/api.models';
import { ApiService } from '../../core/api/api.service';
import { AttemptSessionService } from '../../core/api/attempt-session.service';
import { DataService } from '../../core/services/data.service';
import { ThemeService } from '../../core/services/theme.service';
import { SessionActionsService } from '../../core/services/session-actions.service';
import { AwsServiceIconComponent } from '../../shared/components/aws-service-icon/aws-service-icon.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, AwsServiceIconComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly data = inject(DataService);
  private readonly api = inject(ApiService);
  private readonly attemptSession = inject(AttemptSessionService);
  private readonly actions = inject(SessionActionsService);
  readonly theme = inject(ThemeService);
  readonly services = toSignal(this.data.getServices(), { initialValue: [] });
  readonly domains = toSignal(this.data.getDomains(), { initialValue: [] });
  readonly statistics = signal<UserStatistics | null>(null);
  readonly statisticsLoading = signal(true);
  readonly statisticsError = signal<string | null>(null);
  readonly activeAttempts = signal<UserAttempt[] | null>(null);
  readonly activeAttemptsLoading = signal(true);
  readonly activeAttemptsError = signal<string | null>(null);
  readonly cancelingAttemptId = signal<string | null>(null);
  readonly cancelError = signal<string | null>(null);
  readonly popularServices = computed(() => this.services().slice(0, 6));
  readonly summary = computed(() => this.statistics()?.summary ?? null);

  constructor() { void this.refreshDashboard(); }

  async refreshDashboard(): Promise<void> {
    void this.loadStatistics();
    await this.loadActiveAttempts();
  }

  async loadStatistics(): Promise<void> {
    this.statisticsLoading.set(true);
    this.statisticsError.set(null);
    try {
      this.statistics.set(await firstValueFrom(this.api.getUserStatistics()));
    } catch {
      this.statistics.set(null);
      this.statisticsError.set('No pudimos cargar tus estadísticas. Inténtalo de nuevo.');
    } finally {
      this.statisticsLoading.set(false);
    }
  }

  async loadActiveAttempts(): Promise<void> {
    this.activeAttemptsLoading.set(true);
    this.activeAttemptsError.set(null);
    try {
      this.activeAttempts.set(await this.attemptSession.getInProgressAttempts());
    } catch {
      this.activeAttempts.set(null);
      this.activeAttemptsError.set('No pudimos verificar tus intentos activos. No iniciaremos otro hasta confirmar el estado.');
    } finally {
      this.activeAttemptsLoading.set(false);
    }
  }

  retryDashboard(): void { void this.refreshDashboard(); }
  retryStatistics(): void { void this.loadStatistics(); }
  retryActiveAttempts(): void { void this.loadActiveAttempts(); }

  async discardAttempt(attempt: UserAttempt): Promise<void> {
    if (this.cancelingAttemptId()) return;
    if (!await this.actions.confirmRemoteDiscard(attempt.mode)) return;
    this.cancelingAttemptId.set(attempt.attemptId);
    this.cancelError.set(null);
    try {
      const status = await this.attemptSession.cancelAttempt(attempt.attemptId);
      if (status === 'COMPLETED') this.cancelError.set('El intento ya se había completado en otra sesión.');
      await this.refreshDashboard();
    } catch (error) {
      this.cancelError.set(error instanceof Error ? error.message : 'No se pudo descartar el intento. Puedes reintentarlo.');
      await this.refreshDashboard();
    } finally {
      this.cancelingAttemptId.set(null);
    }
  }

  formatPercent(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : `${Math.round(value)}%`;
  }

  formatDuration(totalSeconds: number | null | undefined): string {
    if (totalSeconds === null || totalSeconds === undefined) return '—';
    const total = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(total / 3_600);
    const minutes = Math.floor((total % 3_600) / 60);
    return hours ? `${hours}h ${minutes}m` : `${minutes} min`;
  }

  modeLabel(attempt: UserAttempt): string { return attempt.mode === 'EXAM' ? 'Examen' : 'Práctica'; }
}
