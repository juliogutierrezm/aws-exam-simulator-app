import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  AttemptCreated,
  AttemptQuestion,
  AttemptState,
  AttemptStatus,
  CreateAttemptRequest,
  UpdateAnswerRequest,
  UserAttempt,
} from './api.models';
import { ApiService } from './api.service';
import { AuthService } from '../auth/auth.service';
import { ExamTimerService } from '../services/exam-timer.service';
import { ExamTimingMode } from '../models/quiz.model';

export type AnswerSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface ApiQuizSession {
  attempt: AttemptState;
  questions: AttemptQuestion[];
  currentIndex: number;
  answers: Record<string, UpdateAnswerRequest>;
  saveStatus: Record<string, AnswerSaveStatus>;
  saveErrors: Record<string, string>;
  timingMode: ExamTimingMode;
  durationMinutes?: number;
}

interface LocalAttemptUiState {
  attemptId: string;
  currentIndex: number;
  timingMode: ExamTimingMode;
  durationMinutes?: number;
  pendingAnswers: Record<string, UpdateAnswerRequest>;
}

interface DesiredAnswer {
  revision: number;
  value: UpdateAnswerRequest;
}

export class ActiveAttemptExistsError extends Error {
  constructor(readonly attempts: UserAttempt[]) {
    super('Ya existe un intento activo. Reanúdalo antes de iniciar otro.');
    this.name = 'ActiveAttemptExistsError';
  }
}

export class AttemptCreationUncertainError extends Error {
  constructor() {
    super('No se pudo confirmar si el intento se creó. Verifica tus intentos activos antes de volver a intentarlo.');
    this.name = 'AttemptCreationUncertainError';
  }
}

export class AttemptCompletionUncertainError extends Error {
  constructor() {
    super('No se pudo confirmar la finalización. Verifica el estado del intento antes de volver a finalizar.');
    this.name = 'AttemptCompletionUncertainError';
  }
}

export class AttemptCancellationUncertainError extends Error {
  constructor() {
    super('No se pudo confirmar si el intento se descartó. El progreso se conserva hasta verificar el estado remoto.');
    this.name = 'AttemptCancellationUncertainError';
  }
}

export class AttemptCancelledError extends Error {
  constructor() {
    super('Este intento fue descartado y no se puede reanudar.');
    this.name = 'AttemptCancelledError';
  }
}

@Injectable({ providedIn: 'root' })
export class AttemptSessionService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly timer = inject(ExamTimerService);
  private readonly sessionState = signal<ApiQuizSession | null>(null);
  private readonly desired = new Map<string, DesiredAnswer>();
  private readonly savedRevision = new Map<string, number>();
  private readonly saveInFlight = new Map<string, Promise<void>>();
  private readonly uncertainCompletions = new Set<string>();
  private readonly cancelingAttempts = new Set<string>();
  readonly cancelingAttemptId = signal<string | null>(null);
  private boundUserId?: string;

  constructor() {
    effect(() => {
      const userId = this.auth.user()?.userId;
      if (this.boundUserId && userId !== this.boundUserId) this.clearCurrent();
      this.boundUserId = userId ?? undefined;
    });
  }

  readonly session = this.sessionState.asReadonly();
  readonly currentQuestionId = computed(() => {
    const session = this.sessionState();
    return session?.attempt.questionIds[session.currentIndex] ?? null;
  });
  readonly currentQuestion = computed(() => {
    const id = this.currentQuestionId();
    return id ? this.sessionState()?.questions.find(question => question.questionId === id) ?? null : null;
  });
  readonly pendingSaveCount = computed(() => {
    const session = this.sessionState();
    if (!session) return 0;
    return Object.values(session.saveStatus).filter(status => status === 'saving' || status === 'error').length;
  });

  async getInProgressAttempts(): Promise<UserAttempt[]> {
    const attempts: UserAttempt[] = [];
    let nextToken: string | undefined;
    do {
      const page = await firstValueFrom(this.api.getUserAttempts({ status: 'IN_PROGRESS', limit: 100, nextToken }));
      attempts.push(...page.items);
      nextToken = page.nextToken ?? undefined;
    } while (nextToken);
    return attempts;
  }

  async createAttempt(request: CreateAttemptRequest): Promise<AttemptCreated> {
    try {
      return await firstValueFrom(this.api.createAttempt(request));
    } catch (error) {
      if (this.isUncertainPostFailure(error)) throw new AttemptCreationUncertainError();
      throw error;
    }
  }

  setInitialUiState(attemptId: string, timingMode: ExamTimingMode, durationMinutes?: number): void {
    const userId = this.auth.user()?.userId;
    if (!userId) return;
    const value: LocalAttemptUiState = { attemptId, timingMode, durationMinutes, currentIndex: 0, pendingAnswers: {} };
    try { localStorage.setItem(`${this.storagePrefix(userId)}${attemptId}`, JSON.stringify(value)); } catch { /* remote attempt remains authoritative */ }
  }

  async restoreAttempt(attemptId: string): Promise<ApiQuizSession> {
    const attempt = await firstValueFrom(this.api.getAttempt(attemptId));
    if (attempt.status === 'CANCELLED') throw new AttemptCancelledError();
    if (attempt.status !== 'IN_PROGRESS') throw new Error('Este intento ya fue completado. Abre sus resultados.');
    const assigned = await firstValueFrom(this.api.getAttemptQuestions(attemptId));
    const local = this.readLocalState(attemptId);
    const serverAnswers: Record<string, UpdateAnswerRequest> = {};
    const saveStatus: Record<string, AnswerSaveStatus> = {};
    const saveErrors: Record<string, string> = {};
    for (const answer of attempt.answers) {
      serverAnswers[answer.questionId] = {
        selectedAnswers: [...answer.selectedAnswers],
        markedForReview: answer.markedForReview,
      };
      saveStatus[answer.questionId] = 'saved';
    }
    const questions = assigned.questions;
    if (questions.length !== attempt.questionIds.length) {
      throw new Error('La API devolvió una cantidad de preguntas distinta a la del intento.');
    }
    if (assigned.status !== attempt.status) {
      throw new Error('El estado del intento cambió durante la carga. Vuelve a abrirlo desde Inicio.');
    }
    const timingMode = local?.timingMode ?? (attempt.mode === 'EXAM' ? 'stopwatch' : 'untimed');
    const durationMinutes = local?.durationMinutes;
    const session: ApiQuizSession = {
      attempt,
      questions,
      currentIndex: Math.min(Math.max(local?.currentIndex ?? 0, 0), Math.max(attempt.questionIds.length - 1, 0)),
      answers: serverAnswers,
      saveStatus,
      saveErrors,
      timingMode,
      durationMinutes,
    };
    this.desired.clear();
    this.savedRevision.clear();
    this.saveInFlight.clear();
    for (const questionId of attempt.questionIds) this.savedRevision.set(questionId, 0);
    this.sessionState.set(session);
    this.timer.restore(timingMode, attempt.startedAt, timingMode === 'countdown' && durationMinutes
      ? new Date(Date.parse(attempt.startedAt) + durationMinutes * 60_000).toISOString()
      : undefined);
    this.persistLocalState();

    for (const [questionId, answer] of Object.entries(local?.pendingAnswers ?? {})) {
      const server = serverAnswers[questionId];
      if (!server || !this.sameAnswer(server, answer)) this.setAnswer(questionId, answer);
    }
    return this.sessionState()!;
  }

  setCurrentIndex(index: number): void {
    const session = this.sessionState();
    if (!session || !Number.isInteger(index) || index < 0 || index >= session.attempt.questionIds.length) return;
    this.sessionState.set({ ...session, currentIndex: index });
    this.persistLocalState();
  }

  setTiming(mode: ExamTimingMode, durationMinutes?: number): void {
    const session = this.sessionState();
    if (!session) return;
    this.sessionState.set({ ...session, timingMode: mode, durationMinutes });
    this.timer.restore(mode, session.attempt.startedAt, mode === 'countdown' && durationMinutes
      ? new Date(Date.parse(session.attempt.startedAt) + durationMinutes * 60_000).toISOString()
      : undefined);
    this.persistLocalState();
  }

  setAnswer(questionId: string, answer: UpdateAnswerRequest): void {
    const session = this.sessionState();
    if (!session || session.attempt.status !== 'IN_PROGRESS' || this.cancelingAttempts.has(session.attempt.attemptId) || !session.attempt.questionIds.includes(questionId)) return;
    const question = session.questions.find(item => item.questionId === questionId);
    if (!question || answer.selectedAnswers.length > question.selectCount) return;
    const normalized = [...new Set(answer.selectedAnswers)];
    if (normalized.length !== answer.selectedAnswers.length || normalized.some(id => !question.question.options.some(option => option.id === id))) return;
    const value = { selectedAnswers: normalized, markedForReview: answer.markedForReview };
    const revision = (this.desired.get(questionId)?.revision ?? this.savedRevision.get(questionId) ?? 0) + 1;
    this.desired.set(questionId, { revision, value });
    this.sessionState.set({
      ...session,
      answers: { ...session.answers, [questionId]: value },
      saveStatus: { ...session.saveStatus, [questionId]: 'saving' },
      saveErrors: { ...session.saveErrors, [questionId]: '' },
    });
    this.persistLocalState();
    void this.flushAnswer(questionId);
  }

  retryAnswer(questionId: string): void {
    const session = this.sessionState();
    const attemptId = session?.attempt.attemptId;
    if (!session || session.attempt.status !== 'IN_PROGRESS' || (attemptId && this.cancelingAttempts.has(attemptId))) return;
    const desired = this.desired.get(questionId);
    if (!desired) {
      const answer = this.sessionState()?.answers[questionId];
      if (answer) this.setAnswer(questionId, answer);
      return;
    }
    this.sessionState.set({
      ...session,
      saveStatus: { ...session.saveStatus, [questionId]: 'saving' },
      saveErrors: { ...session.saveErrors, [questionId]: '' },
    });
    void this.flushAnswer(questionId);
  }

  setMarked(questionId: string, markedForReview: boolean): void {
    const current = this.sessionState()?.answers[questionId] ?? { selectedAnswers: [], markedForReview: false };
    this.setAnswer(questionId, { ...current, markedForReview });
  }

  async completeAttempt(): Promise<'completed' | 'still-in-progress'> {
    const session = this.sessionState();
    if (!session) throw new Error('No hay un intento activo cargado.');
    if (session.attempt.status !== 'IN_PROGRESS') throw new Error('Este intento ya no está activo y no se puede finalizar.');
    if (this.cancelingAttempts.has(session.attempt.attemptId)) throw new Error('Espera a que termine el descarte del intento.');
    if (this.hasUnresolvedSaves()) throw new Error('Espera a que se guarden todas tus respuestas o resuelve los errores antes de finalizar.');

    if (this.uncertainCompletions.has(session.attempt.attemptId)) {
      const state = await firstValueFrom(this.api.getAttempt(session.attempt.attemptId));
      if (state.status === 'COMPLETED') return 'completed';
      this.uncertainCompletions.delete(session.attempt.attemptId);
      this.updateAttempt(state);
      return 'still-in-progress';
    }

    try {
      await firstValueFrom(this.api.completeAttempt(session.attempt.attemptId));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        const state = await firstValueFrom(this.api.getAttempt(session.attempt.attemptId));
        if (state.status === 'COMPLETED') return 'completed';
        this.updateAttempt(state);
        throw new Error('El estado cambió en el servidor. Se actualizó el intento; revisa y vuelve a finalizar.');
      }
      if (this.isUncertainPostFailure(error)) {
        this.uncertainCompletions.add(session.attempt.attemptId);
        try {
          const state = await firstValueFrom(this.api.getAttempt(session.attempt.attemptId));
          if (state.status === 'COMPLETED') return 'completed';
          this.updateAttempt(state);
        } catch {
          // Keep the uncertainty marker; the next user action only re-reads state.
        }
        throw new AttemptCompletionUncertainError();
      }
      throw error;
    }
    return 'completed';
  }

  async cancelAttempt(attemptId: string): Promise<AttemptStatus> {
    if (this.cancelingAttempts.has(attemptId)) throw new Error('El intento ya se está descartando.');
    const matchesSession = this.sessionState()?.attempt.attemptId === attemptId;
    this.cancelingAttempts.add(attemptId);
    this.cancelingAttemptId.set(attemptId);
    try {
      if (matchesSession) {
        // Freeze new edits first, then let each current request settle. Failed
        // saves remain local errors but never prevent the remote cancellation.
        await Promise.all([...this.saveInFlight.values()]);
        this.markInterruptedSaves(attemptId);
      }

      try {
        await firstValueFrom(this.api.cancelAttempt(attemptId));
        this.clearAfterCancellation(attemptId);
        return 'CANCELLED';
      } catch (error) {
        if (!(error instanceof HttpErrorResponse) || (error.status !== 409 && error.status !== 0 && error.status < 500)) {
          throw error;
        }

        let latest: AttemptState;
        try {
          latest = await firstValueFrom(this.api.getAttempt(attemptId));
        } catch {
          throw new AttemptCancellationUncertainError();
        }
        if (latest.status === 'CANCELLED') {
          this.clearAfterCancellation(attemptId);
          return 'CANCELLED';
        }
        if (this.sessionState()?.attempt.attemptId === attemptId) this.updateAttempt(latest);
        if (latest.status === 'COMPLETED') return 'COMPLETED';
        throw new Error('El intento sigue activo. El progreso se conservó; puedes reintentar el descarte.');
      }
    } finally {
      this.cancelingAttempts.delete(attemptId);
      if (this.cancelingAttemptId() === attemptId) this.cancelingAttemptId.set(null);
    }
  }

  async getResult(attemptId: string) {
    return firstValueFrom(this.api.getAttemptResult(attemptId));
  }

  clearCurrent(): void {
    const id = this.sessionState()?.attempt.attemptId;
    if (id) this.removeLocalState(id);
    this.sessionState.set(null);
    this.desired.clear();
    this.savedRevision.clear();
    this.saveInFlight.clear();
    this.timer.stop();
  }

  clearLocalForUser(userId: string): void {
    try {
      const prefix = this.storagePrefix(userId);
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if (key?.startsWith(prefix)) localStorage.removeItem(key);
      }
    } catch {
      // Remote attempt state remains authoritative if browser storage is unavailable.
    }
    this.clearCurrent();
  }

  private async flushAnswer(questionId: string): Promise<void> {
    const existing = this.saveInFlight.get(questionId);
    if (existing) return existing;
    const session = this.sessionState();
    if (!session) return;
    const attemptId = session.attempt.attemptId;
    const inFlight = (async () => {
      while (true) {
        if (this.cancelingAttempts.has(attemptId)) return;
        const desired = this.desired.get(questionId);
        const savedRevision = this.savedRevision.get(questionId) ?? 0;
        if (!desired || desired.revision <= savedRevision) return;
        try {
          await firstValueFrom(this.api.updateAnswer(attemptId, questionId, desired.value));
          this.savedRevision.set(questionId, desired.revision);
          if (this.desired.get(questionId)?.revision === desired.revision) {
            this.desired.delete(questionId);
            const current = this.sessionState();
            if (current?.attempt.attemptId === attemptId) {
              const status = { ...current.saveStatus, [questionId]: 'saved' as const };
              const errors = { ...current.saveErrors };
              delete errors[questionId];
              this.sessionState.set({ ...current, saveStatus: status, saveErrors: errors });
            }
            this.persistLocalState();
          }
        } catch (error) {
          if (this.desired.get(questionId)?.revision !== desired.revision) continue;
          if (error instanceof HttpErrorResponse && error.status === 409) {
            try {
              const latestState = await firstValueFrom(this.api.getAttempt(attemptId));
              this.updateAttempt(latestState);
            } catch {
              // The save remains failed and blocks completion until the user can reconcile it.
            }
          }
          const current = this.sessionState();
          if (current?.attempt.attemptId === attemptId) {
            this.sessionState.set({
              ...current,
              saveStatus: { ...current.saveStatus, [questionId]: 'error' },
              saveErrors: { ...current.saveErrors, [questionId]: this.safeError(error) },
            });
          }
          return;
        }
      }
    })().finally(() => {
      this.saveInFlight.delete(questionId);
      const current = this.sessionState();
      const desired = this.desired.get(questionId);
      if (current?.attempt.attemptId === attemptId && !this.cancelingAttempts.has(attemptId) && current.saveStatus[questionId] === 'saving' &&
          desired && desired.revision > (this.savedRevision.get(questionId) ?? 0)) {
        queueMicrotask(() => void this.flushAnswer(questionId));
      }
    });
    this.saveInFlight.set(questionId, inFlight);
    return inFlight;
  }

  private markInterruptedSaves(attemptId: string): void {
    const current = this.sessionState();
    if (current?.attempt.attemptId !== attemptId) return;
    const saveStatus = { ...current.saveStatus };
    const saveErrors = { ...current.saveErrors };
    for (const [questionId, status] of Object.entries(saveStatus)) {
      if (status === 'saving') {
        saveStatus[questionId] = 'error';
        saveErrors[questionId] = 'El guardado quedó pendiente mientras se confirmaba el descarte. Puedes reintentarlo si el intento sigue activo.';
      }
    }
    this.sessionState.set({ ...current, saveStatus, saveErrors });
  }

  private hasUnresolvedSaves(): boolean {
    const session = this.sessionState();
    if (!session) return true;
    return Object.values(session.saveStatus).some(status => status === 'saving' || status === 'error') ||
      [...this.desired].some(([questionId, answer]) => answer.revision > (this.savedRevision.get(questionId) ?? 0));
  }

  private updateAttempt(attempt: AttemptState): void {
    const current = this.sessionState();
    if (current?.attempt.attemptId === attempt.attemptId) this.sessionState.set({ ...current, attempt });
  }

  private sameAnswer(left: UpdateAnswerRequest, right: UpdateAnswerRequest): boolean {
    return left.markedForReview === right.markedForReview &&
      left.selectedAnswers.length === right.selectedAnswers.length &&
      left.selectedAnswers.every((value, index) => value === right.selectedAnswers[index]);
  }

  private readLocalState(attemptId: string): LocalAttemptUiState | null {
    const userId = this.auth.user()?.userId;
    if (!userId) return null;
    try {
      const raw = localStorage.getItem(`${this.storagePrefix(userId)}${attemptId}`);
      const value = raw ? JSON.parse(raw) as LocalAttemptUiState : null;
      return value?.attemptId === attemptId ? value : null;
    } catch {
      return null;
    }
  }

  private persistLocalState(): void {
    const session = this.sessionState();
    const userId = this.auth.user()?.userId;
    if (!session || !userId) return;
    const pendingAnswers: Record<string, UpdateAnswerRequest> = {};
    for (const [questionId, answer] of this.desired) pendingAnswers[questionId] = answer.value;
    const value: LocalAttemptUiState = {
      attemptId: session.attempt.attemptId,
      currentIndex: session.currentIndex,
      timingMode: session.timingMode,
      durationMinutes: session.durationMinutes,
      pendingAnswers,
    };
    try {
      localStorage.setItem(`${this.storagePrefix(userId)}${session.attempt.attemptId}`, JSON.stringify(value));
    } catch {
      // API state remains authoritative; local storage only restores UI position.
    }
  }

  private removeLocalState(attemptId: string): void {
    const userId = this.auth.user()?.userId;
    if (!userId) return;
    try { localStorage.removeItem(`${this.storagePrefix(userId)}${attemptId}`); } catch { /* best effort */ }
  }

  private clearAfterCancellation(attemptId: string): void {
    if (this.sessionState()?.attempt.attemptId === attemptId) this.clearCurrent();
    else this.removeLocalState(attemptId);
  }

  private storagePrefix(userId: string): string {
    return `cloudcase-hub:${encodeURIComponent(userId)}:attempt-ui:`;
  }

  private isUncertainPostFailure(error: unknown): boolean {
    return !(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500;
  }

  private safeError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 0) return 'Sin conexión. La respuesta sigue pendiente; vuelve a intentar guardar.';
    if (error instanceof HttpErrorResponse && error.status === 409) return 'El intento cambió en el servidor. Vuelve a cargarlo antes de continuar.';
    if (error instanceof HttpErrorResponse && error.status === 401) return 'La sesión expiró. Inicia sesión y reanuda el intento.';
    return 'No se pudo guardar la respuesta. Reintenta antes de finalizar.';
  }
}
