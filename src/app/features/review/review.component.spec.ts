import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { AttemptResult } from '../../core/api/api.models';
import { DataService } from '../../core/services/data.service';
import { ReviewComponent } from './review.component';

describe('Review API detail rendering', () => {
  it('renders only failures from the selected server result and reacts to route changes', async () => {
    const params = new BehaviorSubject(convertToParamMap({ attemptId: 'one' }));
    const question = (id: string, isCorrect: boolean) => ({
      questionId: id, examId: 'saa-e03', certificationId: 'SAA-C03', catalogVersion: '1.0.0',
      examDomain: 'secure-architectures', selectCount: 1,
      question: { scenario: `${id} scenario`, options: [{ id: 'A', text: 'A answer' }, { id: 'B', text: 'B answer' }] },
      selectedAnswers: ['B'], correctAnswers: ['A'], isAnswered: true, isCorrect,
      feedback: { summary: `${id} feedback`, incorrectOptions: 'Not correct', keyClue: 'Clue' },
    });
    const result = (id: string): AttemptResult => ({
      attemptId: id, examId: 'saa-e03', certificationId: 'SAA-C03', catalogVersion: '1.0.0',
      mode: 'EXAM', filters: {}, status: 'COMPLETED', correctCount: 1, incorrectCount: 1,
      unansweredCount: 0, totalQuestions: 2, completedAt: '2026-09-13T12:01:00Z', durationSeconds: 30,
      questions: [question('right', true), question(id, false)],
    });
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getUserAttempts', 'getAttemptResult', 'getDiscussionSummary']);
    api.getUserAttempts.and.returnValue(of({ items: [], count: 0, nextToken: null }));
    api.getAttemptResult.and.callFake(id => of(result(id)));
    api.getDiscussionSummary.and.returnValue(of({ attemptId: 'one', catalogVersion: '1.0.0', items: [], commentCount: 0, replyCount: 0 }));
    TestBed.configureTestingModule({ imports: [ReviewComponent], providers: [
      provideRouter([]), { provide: ActivatedRoute, useValue: { queryParamMap: params } },
      { provide: ApiService, useValue: api },
      { provide: DataService, useValue: { getServices: () => of([]) } },
    ] });
    const fixture = TestBed.createComponent(ReviewComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('one scenario');
    expect(fixture.nativeElement.textContent).toContain('30s');
    expect(fixture.nativeElement.textContent).not.toContain('right scenario');
    expect(api.getAttemptResult).toHaveBeenCalledWith('one');
    fixture.componentInstance.updateDiscussionCounts({ comments: 1, replies: 2 });
    expect(fixture.componentInstance.discussionTotal('comments')).toBe(1);
    expect(fixture.componentInstance.discussionTotal('replies')).toBe(2);

    params.next(convertToParamMap({ attemptId: 'two' }));
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('two scenario');
    expect(fixture.nativeElement.textContent).not.toContain('one scenario');
    expect(fixture.componentInstance.discussionTotal('comments')).toBe(0);
  });
});
