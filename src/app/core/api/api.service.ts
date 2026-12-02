import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AnswerUpdated,
  AttemptCompleted,
  AttemptCancelled,
  AttemptCreated,
  AttemptQuestions,
  AttemptResult,
  AttemptState,
  CatalogQuery,
  CreateAttemptRequest,
  CatalogQuestion,
  Page,
  StatisticsQuery,
  UpdateAnswerRequest,
  UserAttemptsPage,
  UserAttemptsQuery,
  UserStatistics,
  QuestionAvailability,
  QuestionAvailabilityQuery,
} from './api.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl.replace(/\/$/, '');

  getQuestions(query: CatalogQuery = {}): Observable<Page<CatalogQuestion>> {
    return this.http.get<Page<CatalogQuestion>>(`${this.baseUrl}/questions`, {
      params: this.toParams(query),
    });
  }

  getQuestionAvailability(query: QuestionAvailabilityQuery = {}): Observable<QuestionAvailability> {
    return this.http.get<QuestionAvailability>(`${this.baseUrl}/questions/availability`, {
      params: this.toParams(query),
    });
  }

  createAttempt(request: CreateAttemptRequest): Observable<AttemptCreated> {
    return this.http.post<AttemptCreated>(`${this.baseUrl}/attempts`, request);
  }

  getAttempt(attemptId: string): Observable<AttemptState> {
    return this.http.get<AttemptState>(`${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}`);
  }

  getAttemptQuestions(attemptId: string): Observable<AttemptQuestions> {
    return this.http.get<AttemptQuestions>(
      `${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/questions`,
    );
  }

  updateAnswer(
    attemptId: string,
    questionId: string,
    request: UpdateAnswerRequest,
  ): Observable<AnswerUpdated> {
    return this.http.put<AnswerUpdated>(
      `${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(questionId)}`,
      request,
    );
  }

  completeAttempt(attemptId: string): Observable<AttemptCompleted> {
    return this.http.post<AttemptCompleted>(
      `${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/complete`,
      {},
    );
  }

  cancelAttempt(attemptId: string): Observable<AttemptCancelled> {
    return this.http.post<AttemptCancelled>(
      `${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/cancel`,
      {},
    );
  }

  getAttemptResult(attemptId: string): Observable<AttemptResult> {
    return this.http.get<AttemptResult>(
      `${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/result`,
    );
  }

  getUserAttempts(query: UserAttemptsQuery = {}): Observable<UserAttemptsPage> {
    return this.http.get<UserAttemptsPage>(`${this.baseUrl}/users/me/attempts`, {
      params: this.toParams(query),
    });
  }

  getUserStatistics(query: StatisticsQuery = {}): Observable<UserStatistics> {
    return this.http.get<UserStatistics>(`${this.baseUrl}/users/me/statistics`, {
      params: this.toParams(query),
    });
  }

  private toParams(query: object): HttpParams {
    return Object.entries(query).reduce((params, [key, value]) => {
      if (value === undefined || value === null || value === '') return params;
      return params.set(key, String(value));
    }, new HttpParams());
  }
}
