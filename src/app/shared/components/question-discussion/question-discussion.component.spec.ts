import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../../core/api/api.service';
import { DiscussionItem } from '../../../core/api/api.models';
import { QuestionDiscussionComponent } from './question-discussion.component';

describe('QuestionDiscussionComponent', () => {
  it('starts collapsed and fetches comments only when expanded', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getDiscussionComments']);
    api.getDiscussionComments.and.returnValue(of({ items: [], nextToken: null }));
    TestBed.configureTestingModule({ imports: [QuestionDiscussionComponent], providers: [{ provide: ApiService, useValue: api }] });
    const fixture = TestBed.createComponent(QuestionDiscussionComponent);
    fixture.componentRef.setInput('attemptId', 'attempt-1');
    fixture.componentRef.setInput('questionId', 'question-1');
    fixture.componentRef.setInput('catalogVersion', '1.0.0');
    fixture.detectChanges();
    expect(fixture.componentInstance.expanded()).toBeFalse();
    expect(api.getDiscussionComments).not.toHaveBeenCalled();
    await fixture.componentInstance.toggle();
    expect(api.getDiscussionComments).toHaveBeenCalledOnceWith('attempt-1', 'question-1', '1.0.0', 20, undefined);
  });

  it('shows ownership from the server response after loading and hides it for tombstones', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getDiscussionComments']);
    const own: DiscussionItem = { id: 'own', parentCommentId: null, authorAlias: 'Aprendiz-1234567890', content: 'mine', helpfulCount: 0, replyCount: 0, hasVoted: false, isOwner: true, status: 'ACTIVE', createdAt: '2026-12-03T00:00:00.000Z', updatedAt: '2026-12-03T00:00:00.000Z', version: 1 };
    const other: DiscussionItem = { ...own, id: 'other', isOwner: false };
    const deleted: DiscussionItem = { ...own, id: 'deleted', isOwner: false, status: 'DELETED', content: null, authorAlias: null };
    api.getDiscussionComments.and.returnValue(of({ items: [own, other, deleted], nextToken: null }));
    TestBed.configureTestingModule({ imports: [QuestionDiscussionComponent], providers: [{ provide: ApiService, useValue: api }] });
    const fixture = TestBed.createComponent(QuestionDiscussionComponent);
    fixture.componentRef.setInput('attemptId', 'attempt-1');
    fixture.componentRef.setInput('questionId', 'question-1');
    fixture.componentRef.setInput('catalogVersion', '1.0.0');
    fixture.detectChanges();
    await fixture.componentInstance.loadComments(true);
    fixture.componentInstance.expanded.set(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.isOwned(fixture.componentInstance.comments()[0]!)).toBeTrue();
    expect(fixture.componentInstance.isOwned(fixture.componentInstance.comments()[1]!)).toBeFalse();
    expect(fixture.componentInstance.isOwned(fixture.componentInstance.comments()[2]!)).toBeFalse();
    const buttons = fixture.nativeElement.querySelectorAll('.actions button') as NodeListOf<HTMLButtonElement>;
    const actionLabels = Array.from(buttons).map(button => button.textContent?.trim());
    expect(actionLabels.filter(label => label === 'Editar').length).toBe(1);
    expect(actionLabels.filter(label => label === 'Eliminar').length).toBe(1);
  });

  it('emits aggregate count changes after a successful local publication', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['createDiscussionComment']);
    const created: DiscussionItem = { id: 'new', parentCommentId: null, authorAlias: 'Aprendiz-1234567890', content: 'new', helpfulCount: 0, replyCount: 0, hasVoted: false, isOwner: true, status: 'ACTIVE', createdAt: '2026-12-03T00:00:00.000Z', updatedAt: '2026-12-03T00:00:00.000Z', version: 1 };
    api.createDiscussionComment.and.returnValue(of(created));
    TestBed.configureTestingModule({ imports: [QuestionDiscussionComponent], providers: [{ provide: ApiService, useValue: api }] });
    const fixture = TestBed.createComponent(QuestionDiscussionComponent);
    fixture.componentRef.setInput('attemptId', 'attempt-1');
    fixture.componentRef.setInput('questionId', 'question-1');
    fixture.componentRef.setInput('catalogVersion', '1.0.0');
    fixture.detectChanges();
    const deltas: Array<{ comments: number; replies: number }> = [];
    fixture.componentInstance.countDelta.subscribe(delta => deltas.push(delta));
    fixture.componentInstance.draft.set('new');
    await fixture.componentInstance.publish();
    expect(deltas).toEqual([{ comments: 1, replies: 0 }]);
  });
});
