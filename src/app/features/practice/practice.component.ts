import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AttemptSessionService, AttemptCreationUncertainError } from '../../core/api/attempt-session.service';
import { ApiService } from '../../core/api/api.service';
import { QuestionAvailability } from '../../core/api/api.models';
import { DataService } from '../../core/services/data.service';
import { SessionActionsService } from '../../core/services/session-actions.service';
import { ExamTimingMode, SelectCountFilter } from '../../core/models/quiz.model';
import { AwsServiceIconComponent } from '../../shared/components/aws-service-icon/aws-service-icon.component';
import { UserAttempt } from '../../core/api/api.models';

export const PRACTICE_COUNT_LIMIT = 100;
export function getPracticeCountLimit(available: number): number {
  return Math.min(Math.max(available, 0), PRACTICE_COUNT_LIMIT);
}

export interface ExamSourceOption {
  id: string;
  label: string;
  description: string;
}

@Component({
  selector: 'app-practice',
  standalone: true,
  imports: [FormsModule, AwsServiceIconComponent],
  templateUrl: './practice.component.html',
  styleUrl: './practice.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PracticeComponent {
  private readonly attempts = inject(AttemptSessionService);
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly actions = inject(SessionActionsService);
  readonly services = toSignal(this.data.getServices(), { initialValue: [] });
  readonly domains = toSignal(this.data.getDomains(), { initialValue: [] });
  readonly selectedService = computed(() => this.services().find(service => service.id === this.serviceId()) ?? null);
  readonly selectedDomain = computed(() => this.domains().find(domain => domain.id === this.domainId()) ?? null);
  readonly serviceFromUrl = this.route.snapshot.queryParamMap.get('service') ?? '';
  readonly isExam = this.route.snapshot.routeConfig?.path === 'exam';
  readonly count = signal(this.isExam ? 65 : 10);
  readonly examSource = signal('saa-e01');
  readonly examSources: ExamSourceOption[] = Array.from({ length: 8 }, (_, index) => ({
    id: `saa-e0${index + 1}`,
    label: `Exam ${index + 1}`,
    description: '65 preguntas',
  }));
  readonly serviceId = signal(this.serviceFromUrl);
  readonly domainId = signal('');
  readonly selectedSelectCount = signal<SelectCountFilter | null>(null);
  readonly availability = signal<QuestionAvailability | null>(null);
  readonly availabilityLoading = signal(false);
  readonly availabilityError = signal(false);
  readonly availableForSelection = computed(() => {
    const availability = this.availability();
    const type = this.selectedSelectCount();
    return !availability ? 0 : type === null ? availability.totalAvailable : availability.bySelectCount[type];
  });
  readonly maxCount = computed(() => getPracticeCountLimit(this.availableForSelection()));
  readonly rangeCount = computed(() => this.maxCount() > 0 ? this.count() : 1);
  readonly quickCounts = computed(() => [5, 10, 20, 30, 50].filter(value => value <= this.maxCount()));
  readonly practiceSummary = computed(() => {
    const type = this.selectedSelectCount();
    const typeLabel = type === null ? 'Todos los tipos' : this.selectCountOptions.find(option => option.value === type)?.label ?? 'Tipo seleccionado';
    return `${this.count()} preguntas · ${this.selectedService()?.name ?? 'Todos los servicios'} · ${this.selectedDomain()?.name ?? 'Todos los dominios'} · ${typeLabel}`;
  });
  private readonly availabilityCache = new Map<string, QuestionAvailability>();
  private readonly availabilityPending = new Map<string, Promise<QuestionAvailability>>();
  private availabilityRequest = 0;
  readonly selectCountOptions: Array<{ value: SelectCountFilter | null; label: string }> = [
    { value: null, label: 'Todas' },
    { value: 1, label: 'Única' },
    { value: 2, label: 'Múltiple (2)' },
    { value: 3, label: 'Múltiple (3)' },
  ];
  readonly timingMode = signal<ExamTimingMode>('stopwatch');
  readonly starting = signal(false);
  readonly startError = signal<string | null>(null);
  readonly activeAttempts = signal<UserAttempt[]>([]);
  readonly activeAttemptsLoading = signal(true);
  readonly activeAttemptsError = signal<string | null>(null);
  readonly cancelingAttemptId = signal<string | null>(null);
  readonly cancelError = signal<string | null>(null);
  readonly createUncertain = signal(false);
  readonly restoreMessage = signal(typeof window !== 'undefined' ? window.history.state?.message ?? null : null);
  constructor() {
    void this.loadActiveAttempts();
    if (!this.isExam) void this.refreshAvailability();
  }

  setService(value: string): void { this.serviceId.set(value); void this.refreshAvailability(); }
  setDomain(value: string): void { this.domainId.set(value); void this.refreshAvailability(); }
  setSelectCount(value: SelectCountFilter | null): void {
    this.selectedSelectCount.set(value);
    this.clampCount();
  }

  setCount(value: number | string): void {
    const parsed = typeof value === 'number' ? value : Number(value);
    const max = this.maxCount();
    if (max > 0 && Number.isFinite(parsed)) this.count.set(Math.min(max, Math.max(1, Math.floor(parsed))));
  }

  selectMaximum(): void { if (this.maxCount() > 0) this.count.set(this.maxCount()); }

  async refreshAvailability(): Promise<void> {
    const query = {
      certificationId: 'SAA-C03',
      ...(this.serviceId() ? { service: this.serviceId() } : {}),
      ...(this.domainId() ? { domain: this.domainId() } : {}),
    };
    const key = JSON.stringify(query);
    const requestId = ++this.availabilityRequest;
    const cached = this.availabilityCache.get(key);
    if (cached) {
      this.availability.set(cached);
      this.availabilityError.set(false);
      this.availabilityLoading.set(false);
      this.clampCount();
      return;
    }
    this.availability.set(null);
    this.availabilityLoading.set(true);
    this.availabilityError.set(false);
    try {
      let pending = this.availabilityPending.get(key);
      if (!pending) {
        pending = firstValueFrom(this.api.getQuestionAvailability(query));
        this.availabilityPending.set(key, pending);
      }
      const value = await pending;
      if (this.availabilityPending.get(key) === pending) this.availabilityPending.delete(key);
      if (requestId !== this.availabilityRequest) return;
      this.availabilityCache.set(key, value);
      this.availability.set(value);
      this.clampCount();
    } catch {
      const pending = this.availabilityPending.get(key);
      if (pending && !this.availabilityCache.has(key)) this.availabilityPending.delete(key);
      if (requestId === this.availabilityRequest) this.availabilityError.set(true);
    } finally {
      if (requestId === this.availabilityRequest) this.availabilityLoading.set(false);
    }
  }

  private clampCount(): void {
    const selected = this.selectedSelectCount();
    if (selected !== null && this.availability() && this.availability()!.bySelectCount[selected] === 0) {
      this.selectedSelectCount.set(null);
    }
    const max = this.maxCount();
    if (max === 0) this.count.set(0);
    else this.count.set(Math.min(Math.max(this.count(), 1), max));
  }

  async loadActiveAttempts(): Promise<void> {
    this.activeAttemptsLoading.set(true);
    this.activeAttemptsError.set(null);
    try {
      this.activeAttempts.set(await this.attempts.getInProgressAttempts());
    } catch {
      this.activeAttemptsError.set('No pudimos verificar tus intentos activos. Se comprobarán nuevamente antes de iniciar.');
    } finally {
      this.activeAttemptsLoading.set(false);
    }
  }

  async discardAttempt(attempt: UserAttempt): Promise<void> {
    if (this.cancelingAttemptId()) return;
    if (!await this.actions.confirmRemoteDiscard(attempt.mode)) return;
    this.cancelingAttemptId.set(attempt.attemptId);
    this.cancelError.set(null);
    try {
      const status = await this.attempts.cancelAttempt(attempt.attemptId);
      this.activeAttempts.update(items => items.filter(item => item.attemptId !== attempt.attemptId));
      this.startError.set(null);
      if (status === 'COMPLETED') this.cancelError.set('El intento ya se había completado en otra sesión.');
    } catch (error) {
      this.cancelError.set(error instanceof Error ? error.message : 'No se pudo descartar el intento. Puedes reintentarlo.');
      await this.loadActiveAttempts();
    } finally {
      this.cancelingAttemptId.set(null);
    }
  }

  selectCount(count: number): void { this.setCount(count); }

  async start(): Promise<void> {
    if (this.starting()) return;
    this.starting.set(true);
    this.startError.set(null);
    try {
      let inProgress: UserAttempt[];
      try {
        inProgress = await this.attempts.getInProgressAttempts();
      } catch {
        this.startError.set('No fue posible verificar tus intentos activos. No se creó otro intento. Inténtalo más tarde.');
        return;
      }
      this.activeAttempts.set(inProgress);
      if (inProgress.length) {
        this.startError.set('Ya tienes un intento activo. Reanúdalo antes de iniciar otro.');
        return;
      }

      if (this.createUncertain()) {
        this.createUncertain.set(false);
        this.startError.set('No encontramos un intento activo en la última consulta. Presiona de nuevo para crear uno nuevo.');
        return;
      }

      const request = this.isExam
        ? { certificationId: 'SAA-C03', mode: 'EXAM' as const, examId: this.examSource() }
        : {
            certificationId: 'SAA-C03',
            mode: 'PRACTICE' as const,
            questionCount: this.count(),
            filters: {
              ...(this.serviceId() ? { service: this.serviceId() } : {}),
              ...(this.domainId() ? { domain: this.domainId() } : {}),
              ...(this.selectedSelectCount() !== null ? { selectCount: this.selectedSelectCount()! } : {}),
            },
          };
      const created = await this.attempts.createAttempt(request);
      this.attempts.setInitialUiState(created.attemptId, this.isExam ? this.timingMode() : 'untimed', this.isExam && this.timingMode() === 'countdown' ? 130 : undefined);
      await this.router.navigate([this.isExam ? '/exam/session' : '/practice/session'], {
        queryParams: { attemptId: created.attemptId },
      });
    } catch (error) {
      if (error instanceof AttemptCreationUncertainError) {
        this.createUncertain.set(true);
        this.startError.set(`${error.message} El siguiente intento solo verificará el historial; no enviará otro POST.`);
      } else {
        this.startError.set(this.describeError(error));
      }
    } finally {
      this.starting.set(false);
    }
  }

  resume(attempt: UserAttempt): void {
    void this.router.navigate([attempt.mode === 'EXAM' ? '/exam/session' : '/practice/session'], {
      queryParams: { attemptId: attempt.attemptId },
    });
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error && typeof error.error.message === 'string' ? error.error.message : '';
      if (message.startsWith('Only ')) return 'No hay suficientes preguntas para esta combinación. Ajusta los filtros o la cantidad.';
      if (error.status === 0) return 'No se pudo comunicar con el servicio para iniciar la práctica. Revisa tu conexión e inténtalo de nuevo.';
      if (error.status === 401) return 'Tu sesión expiró. Inicia sesión nuevamente.';
      if (error.status === 404) return 'No hay preguntas para esta combinación. Ajusta los filtros.';
      return message || `No se pudo iniciar el intento (HTTP ${error.status}).`;
    }
    return error instanceof Error ? error.message : 'No se pudo iniciar el intento.';
  }
}
