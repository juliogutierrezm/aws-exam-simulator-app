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
  DiscussionPage, DiscussionSummary, DiscussionVote, DiscussionItem,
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

  getDiscussionSummary(attemptId: string): Observable<DiscussionSummary> {
    return this.http.get<DiscussionSummary>(`${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/discussions/summary`);
  }

  getDiscussionComments(attemptId: string, questionId: string, catalogVersion: string, limit = 20, nextToken?: string): Observable<DiscussionPage> {
    return this.http.get<DiscussionPage>(`${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/discussions`, { params: this.toParams({ catalogVersion, limit, nextToken }) });
  }

  getDiscussionReplies(attemptId: string, questionId: string, catalogVersion: string, commentId: string, parentCreatedAt: string, limit = 20, nextToken?: string): Observable<DiscussionPage> {
    return this.http.get<DiscussionPage>(`${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/discussions/comments/${encodeURIComponent(commentId)}/replies`, { params: this.toParams({ catalogVersion, parentCreatedAt, limit, nextToken }) });
  }

  createDiscussionComment(attemptId: string, questionId: string, catalogVersion: string, requestId: string, commentId: string, content: string): Observable<DiscussionItem> {
    return this.http.post<DiscussionItem>(`${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/discussions/comments`, { requestId, commentId, content }, { params: this.toParams({ catalogVersion }) });
  }

  createDiscussionReply(attemptId: string, questionId: string, catalogVersion: string, commentId: string, parentCreatedAt: string, requestId: string, replyId: string, content: string): Observable<DiscussionItem> {
    return this.http.post<DiscussionItem>(`${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/discussions/comments/${encodeURIComponent(commentId)}/replies`, { requestId, replyId, content }, { params: this.toParams({ catalogVersion, parentCreatedAt }) });
  }

  editDiscussionItem(attemptId: string, questionId: string, catalogVersion: string, kind: 'comments' | 'replies', item: DiscussionItem, expectedVersion: number, content: string, parentCreatedAt?: string): Observable<DiscussionItem> {
    return this.http.patch<DiscussionItem>(`${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/discussions/${kind}/${encodeURIComponent(item.id)}`, { expectedVersion, content }, { params: this.toParams({ catalogVersion, createdAt: item.createdAt, parentCommentId: item.parentCommentId ?? undefined, parentCreatedAt }) });
  }

  deleteDiscussionItem(attemptId: string, questionId: string, catalogVersion: string, kind: 'comments' | 'replies', item: DiscussionItem, parentCreatedAt?: string): Observable<unknown> {
    const path = `${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/discussions/${kind}/${encodeURIComponent(item.id)}`;
    const params = this.toParams({ catalogVersion, createdAt: item.createdAt, expectedVersion: item.version, parentCommentId: item.parentCommentId ?? undefined, parentCreatedAt });
    return this.http.delete(path, { params });
  }

  voteDiscussionItem(attemptId: string, questionId: string, catalogVersion: string, kind: 'comments' | 'replies', item: DiscussionItem, voted: boolean): Observable<DiscussionVote> {
    const path = `${this.baseUrl}/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/discussions/${kind}/${encodeURIComponent(item.id)}/vote`;
    return this.http.request<DiscussionVote>(voted ? 'DELETE' : 'PUT', path, { params: this.toParams({ catalogVersion, createdAt: item.createdAt, parentCommentId: item.parentCommentId ?? undefined }) });
  }

  private toParams(query: object): HttpParams {
    return Object.entries(query).reduce((params, [key, value]) => {
      if (value === undefined || value === null || value === '') return params;
      return params.set(key, String(value));
    }, new HttpParams());
  }
}
