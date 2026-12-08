export type JobStatus = 'completed' | 'canceled' | 'estimate_only' | 'in_progress';

export interface NormalizedName {
  raw: string;
  normalized: string;
  tokens: string[];
  first: string;
  last: string;
}

export interface Job {
  jobId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceCity: string;
  serviceType: string;
  jobStartedAt: Date;
  reviewRequestedAt: Date | null;
  reviewLinkClickedAt: Date | null;
  photoCount: number;
  jobStatus: JobStatus;
  crewMember: string;
  // Derived fields
  normalizedName: NormalizedName;
  normalizedCrew: NormalizedName;
  emailLocalPart: string;
  householdId: string;
}

export interface Review {
  reviewId: string;
  source: string;
  postedAt: Date;
  authorName: string;
  rating: number;
  reviewText: string;
  // Derived fields
  normalizedAuthor: NormalizedName;
}

export interface ExtractedReviewSignals {
  inferredServices: string[];
  hasOutOfDomainService: boolean;
  outOfDomainTerms: string[];
  mentionedCrew: string[];
  mentionedCities: string[];
  mentionedPeople: string[];
  statusHints: ('estimate_only' | 'canceled')[];
  isMultiVisit: boolean;
  isTestOrSpam: boolean;
}

export interface SignalScore {
  signal: string;
  score: number;
  reason: string;
  isContradiction?: boolean;
}

export interface CandidateEvaluation {
  job: Job;
  rawScore: number;
  confidence: number;
  evidence: SignalScore[];
  hasContradiction: boolean;
  hasOutOfDomainContradiction: boolean;
}

export type MatchOutcome = 'matched' | 'needs_review' | 'unmatched';

export interface OtherCandidateSummary {
  jobId: string;
  confidence: number;
  summary: string;
}

export interface MatchResult {
  reviewId: string;
  authorName: string;
  source: string;
  outcome: MatchOutcome;
  matchedJobIds: string[];
  confidence: number;
  evidence: SignalScore[];
  otherCandidates: OtherCandidateSummary[];
  summary: string;
}
