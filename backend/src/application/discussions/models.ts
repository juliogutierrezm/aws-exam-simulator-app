export type DiscussionStatus = 'ACTIVE' | 'DELETED';

export interface DiscussionCounters {
  commentCount: number;
  replyCount: number;
}

export interface DiscussionSummaryItem extends DiscussionCounters {
  questionId: string;
}

export interface DiscussionSummary extends DiscussionCounters {
  attemptId: string;
  catalogVersion: string;
  items: DiscussionSummaryItem[];
}

export interface DiscussionItem {
  id: string;
  parentCommentId: string | null;
  authorAlias: string | null;
  content: string | null;
  helpfulCount: number;
  replyCount: number;
  hasVoted?: boolean;
  isOwner: boolean;
  status: DiscussionStatus;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface DiscussionPage {
  items: DiscussionItem[];
  nextToken: string | null;
}

export interface DiscussionCreateRequest {
  requestId: string;
  content: string;
  commentId?: string;
  replyId?: string;
  parentCommentId?: string;
}

export interface DiscussionRateLimitedError {
  message: string;
  retryAfterSeconds: number;
}

export interface DiscussionEditRequest {
  content: string;
  expectedVersion: number;
}

export interface DiscussionVoteResult {
  helpfulCount: number;
  voted: boolean;
}
