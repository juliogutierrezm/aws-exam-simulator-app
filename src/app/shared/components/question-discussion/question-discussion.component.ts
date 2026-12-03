import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../../core/api/api.service';
import { DiscussionItem } from '../../../core/api/api.models';

@Component({
  selector: 'app-question-discussion', standalone: true, imports: [FormsModule, DatePipe],
  templateUrl: './question-discussion.component.html', styleUrl: './question-discussion.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionDiscussionComponent {
  readonly countDelta = output<{ comments: number; replies: number }>();
  readonly attemptId = input.required<string>();
  readonly questionId = input.required<string>();
  readonly catalogVersion = input.required<string>();
  readonly initialCommentCount = input(0);
  readonly initialReplyCount = input(0);
  private readonly api = inject(ApiService);
  readonly expanded = signal(false);
  readonly comments = signal<DiscussionItem[]>([]);
  readonly nextToken = signal<string | null>(null);
  readonly loading = signal(false);
  readonly submitting = signal(false);
  readonly draft = signal('');
  readonly replyTarget = signal<DiscussionItem | null>(null);
  readonly replyDraft = signal('');
  readonly editing = signal<DiscussionItem | null>(null);
  readonly editDraft = signal('');
  readonly error = signal('');
  readonly retrySeconds = signal(0);
  readonly commentDelta = signal(0);
  readonly replyDelta = signal(0);
  readonly commentCount = computed(() => Math.max(0, this.initialCommentCount() + this.commentDelta()));
  readonly replyCount = computed(() => Math.max(0, this.initialReplyCount() + this.replyDelta()));
  readonly postingDisabled = computed(() => this.submitting() || this.retrySeconds() > 0 || !this.draft().trim());
  private replyMap = new Map<string, DiscussionItem[]>();
  private replyTokens = new Map<string, string | null>();
  readonly replies = (id: string) => this.replyMap.get(id) ?? [];

  async toggle(): Promise<void> {
    this.expanded.update(value => !value);
    if (this.expanded() && !this.comments().length) await this.loadComments(true);
  }

  async loadComments(reset: boolean): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const page = await firstValueFrom(this.api.getDiscussionComments(this.attemptId(), this.questionId(), this.catalogVersion(), 20, reset ? undefined : this.nextToken() ?? undefined));
      this.comments.update(items => reset ? page.items : [...items, ...page.items]); this.nextToken.set(page.nextToken);
    } catch { this.error.set('No pudimos cargar la conversación. Inténtalo de nuevo.'); }
    finally { this.loading.set(false); }
  }

  async publish(): Promise<void> {
    const content = this.draft().trim(); if (!content || content.length > 2000) return;
    this.submitting.set(true); this.error.set('');
    try {
      const item = await firstValueFrom(this.api.createDiscussionComment(this.attemptId(), this.questionId(), this.catalogVersion(), crypto.randomUUID(), crypto.randomUUID(), content));
      this.comments.update(items => [item, ...items]); this.draft.set('');
      this.commentDelta.update(value => value + 1);
      this.countDelta.emit({ comments: 1, replies: 0 });
    } catch (error) { this.handleWriteError(error); }
    finally { this.submitting.set(false); }
  }

  async publishReply(parent: DiscussionItem): Promise<void> {
    const content = this.replyDraft().trim(); if (!content || content.length > 2000) return;
    this.submitting.set(true); this.error.set('');
    try {
      const item = await firstValueFrom(this.api.createDiscussionReply(this.attemptId(), this.questionId(), this.catalogVersion(), parent.id, parent.createdAt, crypto.randomUUID(), crypto.randomUUID(), content));
      this.replyMap = new Map(this.replyMap).set(parent.id, [...this.replies(parent.id), item]); this.replyTarget.set(null); this.replyDraft.set('');
      this.replyDelta.update(value => value + 1);
      this.comments.update(items => items.map(value => value.id === parent.id ? { ...value, replyCount: value.replyCount + 1 } : value));
      this.countDelta.emit({ comments: 0, replies: 1 });
    } catch (error) { this.handleWriteError(error); }
    finally { this.submitting.set(false); }
  }

  async loadReplies(parent: DiscussionItem, more = false): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.getDiscussionReplies(this.attemptId(), this.questionId(), this.catalogVersion(), parent.id, parent.createdAt, 20, more ? this.replyTokens.get(parent.id) ?? undefined : undefined));
      this.replyMap = new Map(this.replyMap).set(parent.id, more ? [...this.replies(parent.id), ...page.items] : page.items); this.replyTokens = new Map(this.replyTokens).set(parent.id, page.nextToken);
    } catch { this.error.set('No pudimos cargar las respuestas.'); }
  }

  async vote(item: DiscussionItem, kind: 'comments' | 'replies'): Promise<void> {
    try {
      const result = await firstValueFrom(this.api.voteDiscussionItem(this.attemptId(), this.questionId(), this.catalogVersion(), kind, item, item.hasVoted));
      const update = (value: DiscussionItem) => value.id === item.id ? { ...value, helpfulCount: result.helpfulCount, hasVoted: result.voted } : value;
      this.comments.update(items => items.map(update));
      this.replyMap = new Map([...this.replyMap].map(([key, values]) => [key, values.map(update)]));
    } catch { this.error.set('No pudimos actualizar el voto.'); }
  }

  async remove(item: DiscussionItem, kind: 'comments' | 'replies', parent?: DiscussionItem): Promise<void> {
    if (!this.isOwned(item)) return;
    try {
      await firstValueFrom(this.api.deleteDiscussionItem(this.attemptId(), this.questionId(), this.catalogVersion(), kind, item, parent?.createdAt));
      if (kind === 'comments') this.comments.update(items => items.map(value => value.id === item.id ? { ...value, content: null, authorAlias: '', isOwner: false, status: 'DELETED', version: value.version + 1 } : value));
      if (kind === 'comments') this.commentDelta.update(value => value - 1);
      else if (parent) { this.replyDelta.update(value => value - 1); this.replyMap = new Map(this.replyMap).set(parent.id, this.replies(parent.id).map(value => value.id === item.id ? { ...value, content: null, authorAlias: '', isOwner: false, status: 'DELETED', version: value.version + 1 } : value)); this.comments.update(items => items.map(value => value.id === parent.id ? { ...value, replyCount: Math.max(0, value.replyCount - 1) } : value)); }
      this.countDelta.emit(kind === 'comments' ? { comments: -1, replies: 0 } : { comments: 0, replies: -1 });
    } catch { this.error.set('No pudimos eliminar la participación.'); }
  }

  beginEdit(item: DiscussionItem): void { this.editing.set(item); this.editDraft.set(item.content ?? ''); }
  async saveEdit(item: DiscussionItem, kind: 'comments' | 'replies', parent?: DiscussionItem): Promise<void> {
    const content = this.editDraft().trim(); if (!content || content.length > 2000) return;
    try {
      const updated = await firstValueFrom(this.api.editDiscussionItem(this.attemptId(), this.questionId(), this.catalogVersion(), kind, item, item.version, content, parent?.createdAt));
      if (kind === 'comments') this.comments.update(items => items.map(value => value.id === updated.id ? updated : value));
      else if (parent) this.replyMap = new Map(this.replyMap).set(parent.id, this.replies(parent.id).map(value => value.id === updated.id ? updated : value));
      this.editing.set(null);
    } catch (error) { this.handleWriteError(error); }
  }

  isOwned(item: DiscussionItem): boolean { return item.isOwner && item.status === 'ACTIVE'; }
  private handleWriteError(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 429) { const seconds = Number(error.error?.retryAfterSeconds ?? 1); this.retrySeconds.set(seconds); const timer = window.setInterval(() => { this.retrySeconds.update(value => Math.max(0, value - 1)); if (this.retrySeconds() === 0) window.clearInterval(timer); }, 1000); this.error.set(`Espera ${seconds} s antes de publicar de nuevo.`); }
    else if (error instanceof HttpErrorResponse && error.status === 409) this.error.set('La conversación cambió. Actualiza y vuelve a intentarlo.');
    else this.error.set('No pudimos publicar. Inténtalo de nuevo.');
  }
}
