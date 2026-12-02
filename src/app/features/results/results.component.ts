import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { AttemptResult, ResultQuestion } from '../../core/api/api.models';
import { ApiService } from '../../core/api/api.service';
import { DataService } from '../../core/services/data.service';
import { AwsServiceIconComponent } from '../../shared/components/aws-service-icon/aws-service-icon.component';

@Component({
  selector: 'app-results',
  standalone: true,
  imports: [CommonModule, RouterLink, AwsServiceIconComponent],
  template: `<main class="results page-shell">
    @if (loading()) { <p role="status">Cargando resultados…</p> }
    @else if (error(); as message) { <h1>No pudimos cargar el resultado</h1><p role="alert">{{ message }}</p><button class="primary" type="button" (click)="load()">Reintentar</button><a class="secondary" routerLink="/review">Ver historial</a> }
    @else if (result(); as current) {
      <p class="eyebrow">SESIÓN COMPLETADA</p><h1>{{ current.correctCount }} / {{ current.totalQuestions }}</h1><p class="score">{{ current.score ?? scorePercent(current) }}%</p>
      <section class="summary" aria-label="Resumen de resultados"><div><strong>{{ current.correctCount }}</strong><span>Correctas</span></div><div><strong>{{ current.incorrectCount }}</strong><span>Incorrectas</span></div><div><strong>{{ current.unansweredCount }}</strong><span>Sin responder</span></div><div><strong>{{ formatDuration(current.durationSeconds) }}</strong><span>Tiempo utilizado</span></div></section>
      @if (serviceStats().length) { <section class="result-services" aria-label="Servicios practicados"><h2>Servicios</h2><div class="service-list">@for (stat of serviceStats(); track stat.service.id) { <span class="service-chip"><app-aws-service-icon [iconKey]="stat.service.icon_key" [alt]="stat.service.name" [size]="28" /><span>{{ stat.service.short_name }}</span><small>{{ stat.correct }}/{{ stat.total }}</small></span> }</div></section> }
      <div class="actions"><a class="primary" routerLink="/review" [queryParams]="{ attemptId: current.attemptId }">Revisar respuestas</a><a class="secondary" routerLink="/practice">Nueva práctica</a></div>
    } @else { <h1>Aún no hay resultados</h1><p>Completa una sesión para ver tu rendimiento.</p><a class="primary" routerLink="/practice">Comenzar práctica</a> }
  </main>`,
  styles: [`:host{display:block}.page-shell{max-width:900px;margin:auto;padding:3.5rem 1.5rem}.eyebrow{color:var(--saa-accent,var(--p-primary-color));font-size:.72rem;font-weight:800;letter-spacing:.1em}.results h1{margin:.5rem 0 0;color:var(--saa-text,var(--p-text-color));font-size:clamp(3.5rem,8vw,5rem);letter-spacing:0}.score{margin:0 0 2rem;color:var(--saa-accent,var(--p-primary-color));font-size:2rem;font-weight:800}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:2rem 0}.summary div{display:grid;gap:.25rem;padding:1rem;background:var(--saa-surface-raised,var(--p-content-background));border:1px solid var(--saa-border,var(--p-surface-border));border-radius:5px}.summary strong{color:var(--saa-text,var(--p-text-color));font-size:1.5rem}.summary span{color:var(--saa-text-secondary,var(--p-text-muted-color));font-size:.85rem}.result-services{margin:2.5rem 0}.result-services h2{font-size:1.15rem}.service-list{display:flex;flex-wrap:wrap;gap:12px}.service-chip{display:flex;align-items:center;gap:.45rem;padding:.55rem .7rem;color:var(--saa-text,var(--p-text-color));background:var(--saa-surface-raised,var(--p-content-background));border:1px solid var(--saa-border,var(--p-surface-border));border-radius:5px;font-weight:700}.service-chip small{color:var(--saa-text-secondary,var(--p-text-muted-color));font-size:.8rem}.actions{display:flex;gap:.75rem;flex-wrap:wrap;margin-top:2.5rem}.primary,.secondary{display:inline-block;padding:.85rem 1rem;text-decoration:none;font-weight:800;border-radius:3px}.primary{color:#fff;background:var(--saa-accent,var(--p-primary-color));border:0}.secondary{color:var(--saa-text,var(--p-text-color));border:1px solid var(--saa-border,var(--p-surface-border))}@media(max-width:600px){.page-shell{padding:2rem 1rem}.summary{grid-template-columns:repeat(2,1fr)}}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultsComponent {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap);
  private readonly data = inject(DataService);
  readonly services = toSignal(this.data.getServices(), { initialValue: [] });
  readonly result = signal<AttemptResult | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly serviceStats = computed(() => {
    const result = this.result();
    if (!result) return [];
    return this.services().flatMap(service => {
      const related = result.questions.filter(question => question.metadata?.primary_services?.includes(service.id));
      return related.length ? [{ service, total: related.length, correct: related.filter(question => question.isCorrect).length }] : [];
    });
  });

  constructor() { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      let attemptId = this.params()?.get('attemptId') ?? '';
      if (!attemptId) {
        const history = await firstValueFrom(this.api.getUserAttempts({ status: 'COMPLETED', limit: 1 }));
        attemptId = history.items[0]?.attemptId ?? '';
      }
      this.result.set(attemptId ? await firstValueFrom(this.api.getAttemptResult(attemptId)) : null);
    } catch (error) {
      this.result.set(null);
      this.error.set(this.describeError(error));
    } finally {
      this.loading.set(false);
    }
  }

  scorePercent(result: AttemptResult): number {
    if (result.score !== null && result.score !== undefined) return Math.round(result.score);
    return result.totalQuestions ? Math.round(result.correctCount / result.totalQuestions * 100) : 0;
  }

  formatDuration(totalSeconds: number | null): string {
    if (totalSeconds === null) return '—';
    const total = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(total / 3_600);
    const minutes = Math.floor((total % 3_600) / 60);
    const seconds = total % 60;
    if (hours) return `${hours}h ${minutes}m ${seconds}s`;
    if (minutes) return `${minutes}m ${seconds}s`;
    return `${seconds}s`;
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 409) return 'El intento todavía no tiene un resultado disponible.';
    if (error instanceof HttpErrorResponse && error.status === 404) return 'No encontramos el resultado de este intento.';
    if (error instanceof HttpErrorResponse && error.status === 401) return 'Tu sesión expiró. Inicia sesión para consultar el resultado.';
    return 'Ocurrió un error al consultar el resultado. Puedes reintentar sin volver a finalizar el intento.';
  }
}
