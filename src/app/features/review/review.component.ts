import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { AttemptResult, AttemptMode, ResultQuestion, UserAttempt } from '../../core/api/api.models';
import { DataService } from '../../core/services/data.service';
import { AwsServiceIconComponent } from '../../shared/components/aws-service-icon/aws-service-icon.component';
import { formatDuration } from '../../core/formatters/duration';
import { QuestionDiscussionComponent } from '../../shared/components/question-discussion/question-discussion.component';
import { environment } from '../../../environments/environment';
import { DiscussionSummary } from '../../core/api/api.models';

interface ReviewFilters { mode: 'all' | AttemptMode; examId: string; serviceId: string; }

@Component({
  selector: 'app-review',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe, AwsServiceIconComponent, QuestionDiscussionComponent],
  templateUrl: './review.component.html',
  styleUrl: './review.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewComponent {
  readonly formatDuration = formatDuration;
  private readonly api = inject(ApiService);
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  readonly services = toSignal(this.data.getServices(), { initialValue: [] });
  readonly filters = signal<ReviewFilters>({ mode: 'all', examId: '', serviceId: '' });
  readonly includeUnanswered = signal(true);
  readonly attempts = signal<UserAttempt[]>([]);
  readonly selectedResult = signal<AttemptResult | null>(null);
  readonly nextToken = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly error = signal<string | null>(null);
  readonly detailError = signal<string | null>(null);
  readonly detailLoading = signal(false);
  readonly discussionEnabled = environment.features.questionDiscussions;
  readonly discussionSummary = signal<DiscussionSummary | null>(null);
  readonly discussionCountDelta = signal({ comments: 0, replies: 0 });
  readonly selectedId = computed(() => this.params()?.get('attemptId') ?? '');
  readonly detailItems = computed(() => this.selectedResult()?.questions.filter(question =>
    !question.isCorrect && (this.includeUnanswered() || question.isAnswered)) ?? []);
  readonly examOptions = Array.from({ length: 8 }, (_, index) => ({ id: `saa-e0${index + 1}`, label: `Examen ${index + 1}` }));
  readonly errorCount = computed(() => this.detailItems().length);

  constructor() {
    void this.loadHistory(true);
    effect(() => {
      const attemptId = this.params()?.get('attemptId') ?? '';
      if (attemptId) void this.loadResult(attemptId);
      else this.selectedResult.set(null);
    });
  }

  setFilter<K extends keyof ReviewFilters>(key: K, value: ReviewFilters[K]): void {
    this.filters.update(filters => ({ ...filters, [key]: value }));
    if (this.selectedId()) this.open('');
    void this.loadHistory(true);
  }

  open(attemptId: string): void {
    void this.router.navigate(['/review'], { queryParams: attemptId ? { attemptId } : {} });
  }

  async loadHistory(reset: boolean): Promise<void> {
    if (reset) {
      this.loading.set(true);
      this.error.set(null);
      this.nextToken.set(null);
      this.attempts.set([]);
    } else {
      this.loadingMore.set(true);
    }
    try {
      const filter = this.filters();
      const page = await firstValueFrom(this.api.getUserAttempts({
        status: 'COMPLETED',
        limit: 20,
        mode: filter.mode === 'all' ? undefined : filter.mode,
        examId: filter.examId || undefined,
        service: filter.serviceId || undefined,
        nextToken: reset ? undefined : this.nextToken() ?? undefined,
      }));
      this.attempts.update(current => reset ? page.items : [...current, ...page.items]);
      this.nextToken.set(page.nextToken);
    } catch {
      if (reset) this.attempts.set([]);
      this.error.set('No pudimos cargar tu historial. La lista no está vacía: la consulta falló.');
    } finally {
      this.loading.set(false);
      this.loadingMore.set(false);
    }
  }

  async loadResult(attemptId = this.selectedId()): Promise<void> {
    if (!attemptId) return;
    this.detailLoading.set(true);
    this.detailError.set(null);
    this.selectedResult.set(null);
    try {
      const result = await firstValueFrom(this.api.getAttemptResult(attemptId));
      this.selectedResult.set(result);
      this.discussionSummary.set(null);
      this.discussionCountDelta.set({ comments: 0, replies: 0 });
      if (this.discussionEnabled) {
        try { this.discussionSummary.set(await firstValueFrom(this.api.getDiscussionSummary(attemptId))); }
        catch { this.discussionSummary.set(null); }
      }
    } catch {
      this.detailError.set('No pudimos cargar la revisión. El intento y su resultado se conservan en el servidor.');
    } finally {
      this.detailLoading.set(false);
    }
  }

  label(attempt: UserAttempt): string {
    if (attempt.mode === 'EXAM') return attempt.examId ? `Examen ${attempt.examId.replace('saa-e0', '')}` : 'Examen';
    const filter = attempt.filters;
    return this.services().find(service => service.id === filter.service)?.name ?? filter.service ?? filter.domain ?? filter.concept ?? 'Práctica general';
  }

  resultLabel(result: AttemptResult): string {
    return result.examId ? `Examen ${result.examId.replace('saa-e0', '')}` : result.mode === 'EXAM' ? 'Examen' : 'Práctica';
  }

  reviewServices(question: ResultQuestion) {
    const ids = question.metadata?.primary_services;
    return this.services().filter(service => ids?.includes(service.id));
  }

  answerText(question: ResultQuestion, answerIds: string[]): string {
    return answerIds.map(id => `${id} — ${question.question.options.find(option => option.id === id)?.text ?? id}`).join('; ');
  }

  resultScore(attempt: UserAttempt): string {
    return attempt.score === null ? 'Pendiente' : `${attempt.score}%`;
  }

  discussionCount(questionId: string, kind: 'comments' | 'replies'): number {
    const item = this.discussionSummary()?.items.find(value => value.questionId === questionId);
    return kind === 'comments' ? item?.commentCount ?? 0 : item?.replyCount ?? 0;
  }

  updateDiscussionCounts(delta: { comments: number; replies: number }): void {
    this.discussionCountDelta.update(current => ({
      comments: Math.max(0, current.comments + delta.comments),
      replies: Math.max(0, current.replies + delta.replies),
    }));
  }

  discussionTotal(kind: 'comments' | 'replies'): number {
    const summary = this.discussionSummary();
    const base = kind === 'comments' ? summary?.commentCount ?? 0 : summary?.replyCount ?? 0;
    return Math.max(0, base + this.discussionCountDelta()[kind]);
  }
}
