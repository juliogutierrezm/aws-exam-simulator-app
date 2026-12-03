export type AttemptMode = 'EXAM' | 'PRACTICE';
export type AttemptStatus = 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface ApiError {
  message: string;
  retryAfterSeconds?: number;
}

export interface DiscussionItem {
  id: string; parentCommentId: string | null; authorAlias: string | null; content: string | null;
  helpfulCount: number; replyCount: number; hasVoted: boolean; isOwner: boolean; status: 'ACTIVE' | 'DELETED';
  createdAt: string; updatedAt: string; version: number;
}
export interface DiscussionPage extends Page<DiscussionItem> {}
export interface DiscussionSummaryItem { questionId: string; commentCount: number; replyCount: number; }
export interface DiscussionSummary { attemptId: string; catalogVersion: string; items: DiscussionSummaryItem[]; commentCount: number; replyCount: number; }
export interface DiscussionVote { helpfulCount: number; voted: boolean; }

export interface AttemptFilters {
  examId?: string;
  domain?: string;
  service?: string;
  concept?: string;
  selectCount?: number;
}

export interface CatalogQuery extends AttemptFilters {
  certificationId?: string;
  limit?: number;
  nextToken?: string;
}

export interface QuestionAvailabilityQuery {
  certificationId?: string;
  examId?: string;
  service?: string;
  domain?: string;
  concept?: string;
}

export interface QuestionAvailability {
  totalAvailable: number;
  bySelectCount: { 1: number; 2: number; 3: number };
}

export interface ApiQuestionOption {
  id: string;
  text: string;
}

export interface ApiQuestionBody {
  scenario: string;
  options: ApiQuestionOption[];
}

export interface ApiQuestionMetadata {
  primary_services?: string[];
  mentioned_services?: string[];
  concepts?: string[];
  architecture_patterns?: string[];
  difficulty?: string;
  question_style?: string;
}

export interface ApiQuestionBase {
  questionId: string;
  examId: string;
  certificationId: string;
  catalogVersion: string;
  examDomain: string;
  selectCount: number;
  question: ApiQuestionBody;
}

export interface CatalogQuestion extends ApiQuestionBase {
  bankIndex: number;
  metadata: ApiQuestionMetadata;
  references: string[];
}

export type AttemptQuestion = ApiQuestionBase;

export interface Page<T> {
  items: T[];
  nextToken: string | null;
}

export interface CreateAttemptRequest {
  certificationId: string;
  mode?: AttemptMode;
  examId?: string;
  questionCount?: number;
  filters?: AttemptFilters;
}

export interface AttemptCreated {
  attemptId: string;
  certificationId: string;
  catalogVersion: string;
  mode: AttemptMode;
  examId: string | null;
  filters: AttemptFilters;
  status: 'IN_PROGRESS';
  startedAt: string;
  questionCount: number;
  questionIds: string[];
}

export interface AttemptCancelled {
  attemptId: string;
  status: 'CANCELLED';
  cancelledAt: string;
}

export interface AttemptAnswer {
  questionId: string;
  selectedAnswers: string[];
  markedForReview: boolean;
  updatedAt: string | null;
}

export interface AttemptState {
  attemptId: string;
  certificationId: string;
  catalogVersion: string;
  mode: AttemptMode;
  examId: string | null;
  filters: AttemptFilters;
  status: AttemptStatus;
  startedAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  score: number | null;
  correctCount: number | null;
  incorrectCount: number | null;
  totalQuestions: number;
  questionCount: number;
  answeredCount: number;
  unansweredCount: number;
  markedForReviewCount: number;
  questionIds: string[];
  answers: AttemptAnswer[];
}

export interface AttemptQuestions {
  attemptId: string;
  certificationId: string;
  catalogVersion: string;
  mode: AttemptMode;
  examId: string | null;
  filters: AttemptFilters;
  status: AttemptStatus;
  questionCount: number;
  questions: AttemptQuestion[];
}

export interface UpdateAnswerRequest {
  selectedAnswers: string[];
  markedForReview: boolean;
}

export interface AnswerUpdated {
  message: 'Answer updated';
  questionId: string;
  selectedAnswers: string[];
  markedForReview: boolean;
  updatedAt: string;
}

export interface AttemptCompleted {
  attemptId: string;
  certificationId: string;
  catalogVersion: string;
  mode: AttemptMode;
  examId: string | null;
  filters: AttemptFilters;
  status: 'COMPLETED';
  score: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  totalQuestions: number;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
}

export interface ApiFeedback {
  summary?: string;
  incorrectOptions?: string;
  keyClue?: string;
}

export interface ResultQuestion extends ApiQuestionBase {
  selectedAnswers: string[];
  correctAnswers: string[];
  isAnswered: boolean;
  isCorrect: boolean;
  feedback?: ApiFeedback | null;
  metadata?: ApiQuestionMetadata;
}

export interface AttemptResult {
  attemptId: string;
  examId: string | null;
  certificationId: string;
  catalogVersion: string;
  mode: AttemptMode;
  filters: AttemptFilters;
  status: 'COMPLETED';
  score?: number | null;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  totalQuestions: number;
  startedAt?: string | null;
  completedAt: string | null;
  durationSeconds: number | null;
  questions: ResultQuestion[];
}

export interface UserAttemptsQuery extends AttemptFilters {
  certificationId?: string;
  mode?: AttemptMode;
  status?: Exclude<AttemptStatus, 'CANCELLED'>;
  limit?: number;
  nextToken?: string;
}

export interface UserAttempt {
  attemptId: string;
  certificationId: string;
  catalogVersion: string;
  mode: AttemptMode;
  examId: string | null;
  filters: AttemptFilters;
  status: AttemptStatus;
  questionCount: number;
  totalQuestions: number;
  score: number | null;
  correctCount: number | null;
  incorrectCount: number | null;
  unansweredCount: number | null;
  startedAt?: string | null;
  completedAt: string | null;
  durationSeconds: number | null;
}

export interface UserAttemptsPage extends Page<UserAttempt> {
  count: number;
}

export interface StatisticsQuery {
  certificationId?: string;
  mode?: AttemptMode;
}

export interface StatisticsSummary {
  totalAttempts: number;
  completedAttempts: number;
  inProgressAttempts: number;
  completedExams: number;
  completedPractices: number;
  scoredAttempts: number;
  averageScore: number | null;
  bestScore: number | null;
  lowestScore: number | null;
  accuracy: number | null;
  totalQuestions: number;
  correctAnswers: number | null;
  incorrectAnswers: number | null;
  unansweredQuestions: number | null;
  accuracyQuestionCount: number;
  classifiedQuestionCount: number;
  totalDurationSeconds: number;
  averageDurationSeconds: number | null;
  durationAttemptsCount: number;
  [key: string]: unknown;
}

export interface PerformanceBucket {
  id: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  answeredCount: number;
  accuracy: number | null;
  selectCount?: number;
}

export interface PerformanceCoverage {
  totalCompletedAttempts: number;
  selectedAttempts: number;
  analyzedAttempts: number;
  skippedAttempts: number;
  maxAttempts: 20;
  truncated: boolean;
  uniqueQuestions: number;
}

export interface UserStatistics {
  generatedAt: string;
  filters: { certificationId: string | null; mode: AttemptMode | null };
  summary: StatisticsSummary;
  performanceTrend: Array<{
    attemptId: string;
    certificationId: string;
    mode: AttemptMode;
    examId: string | null;
    filters: AttemptFilters;
    score: number;
    questionCount: number;
    completedAt: string | null;
  }>;
  byCertification: Array<StatisticsSummary & { certificationId: string }>;
  byMode: Array<StatisticsSummary & { mode: AttemptMode }>;
  performance: {
    coverage: PerformanceCoverage;
    overall: {
      totalQuestions: number;
      correctCount: number;
      incorrectCount: number;
      unansweredCount: number;
      accuracy: number | null;
    };
    byDomain: PerformanceBucket[];
    byService: PerformanceBucket[];
    byConcept: PerformanceBucket[];
    bySelectCount: PerformanceBucket[];
    byDifficulty: PerformanceBucket[];
    byArchitecturePattern: PerformanceBucket[];
  };
}
