import type {
  CandidateEvaluation,
  Job,
  MatchResult,
  OtherCandidateSummary,
  Review,
} from '../types.js';
import { extractReviewSignals } from '../extract/reviewExtractor.js';
import { generateJobCandidates } from './jobCandidates.js';
import { scoreCandidate } from './scorers/index.js';

const MATCH_THRESHOLD = 45;
const MIN_MARGIN = 10;

function formatCandidateSummary(evalItem: CandidateEvaluation): string {
  const topReasons = evalItem.evidence
    .filter((e) => e.score !== 0)
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score))
    .slice(0, 3)
    .map((e) => e.reason);
  return topReasons.join('; ');
}

export function matchReview(
  review: Review,
  jobs: Job[],
  knownCrew: Set<string>,
  knownCities: Set<string>,
): MatchResult {
  const signals = extractReviewSignals(review, knownCrew, knownCities);

  if (signals.isTestOrSpam) {
    return {
      reviewId: review.reviewId,
      authorName: review.authorName,
      source: review.source,
      outcome: 'unmatched',
      matchedJobIds: [],
      confidence: 0,
      evidence: [
        {
          signal: 'spamFilter',
          score: 0,
          reason: 'Flagged as QA/test or placeholder review',
        },
      ],
      otherCandidates: [],
      summary: 'Unmatched: flagged as test/placeholder review.',
    };
  }

  const jobCandidates = generateJobCandidates(review, signals, jobs);
  if (jobCandidates.length === 0) {
    return {
      reviewId: review.reviewId,
      authorName: review.authorName,
      source: review.source,
      outcome: 'unmatched',
      matchedJobIds: [],
      confidence: 0,
      evidence: [],
      otherCandidates: [],
      summary: 'Unmatched: no candidate jobs met minimum identity or click-timing triggers.',
    };
  }

  const evaluations = jobCandidates
    .map((job) => scoreCandidate(review, signals, job))
    .sort((a, b) => b.confidence - a.confidence || b.rawScore - a.rawScore);

  const top = evaluations[0]!;
  const runnerUp = evaluations[1];
  const otherCandidates: OtherCandidateSummary[] = evaluations
    .slice(1, 4)
    .filter((e) => e.confidence >= 25)
    .map((e) => ({
      jobId: e.job.jobId,
      confidence: e.confidence,
      summary: formatCandidateSummary(e),
    }));

  // Out-of-domain contradiction (e.g. painters vs. HVAC) -> unmatched
  if (top.hasOutOfDomainContradiction || top.confidence < MATCH_THRESHOLD) {
    return {
      reviewId: review.reviewId,
      authorName: review.authorName,
      source: review.source,
      outcome: 'unmatched',
      matchedJobIds: [],
      confidence: top.hasOutOfDomainContradiction ? 0 : top.confidence,
      evidence: top.evidence,
      otherCandidates: [
        {
          jobId: top.job.jobId,
          confidence: top.confidence,
          summary: formatCandidateSummary(top),
        },
        ...otherCandidates,
      ],
      summary: top.hasOutOfDomainContradiction
        ? `Unmatched: review describes out-of-domain service (${signals.outOfDomainTerms.join(', ')}).`
        : `Unmatched: top candidate ${top.job.jobId} scored ${top.confidence} (below threshold ${MATCH_THRESHOLD}).`,
    };
  }

  // Multi-visit review covering multiple jobs in the same household + service type (e.g. R21 -> J021 + J022)
  if (signals.isMultiVisit) {
    const relatedSameHousehold = evaluations.filter(
      (e) =>
        e.job.householdId === top.job.householdId &&
        e.job.serviceType === top.job.serviceType &&
        e.confidence >= MATCH_THRESHOLD &&
        !e.hasContradiction,
    );
    if (relatedSameHousehold.length >= 2) {
      const matchedIds = relatedSameHousehold.map((e) => e.job.jobId);
      const remaining = evaluations
        .filter((e) => !matchedIds.includes(e.job.jobId) && e.confidence >= 25)
        .slice(0, 3)
        .map((e) => ({
          jobId: e.job.jobId,
          confidence: e.confidence,
          summary: formatCandidateSummary(e),
        }));
      return {
        reviewId: review.reviewId,
        authorName: review.authorName,
        source: review.source,
        outcome: 'matched',
        matchedJobIds: matchedIds,
        confidence: top.confidence,
        evidence: top.evidence,
        otherCandidates: remaining,
        summary: `Matched multi-visit review to ${matchedIds.join(' + ')} (same household & ${top.job.serviceType}).`,
      };
    }
  }

  // Signal contradiction on top candidate (e.g. R19 tight click on HVAC vs. "water heater" text)
  if (top.hasContradiction) {
    return {
      reviewId: review.reviewId,
      authorName: review.authorName,
      source: review.source,
      outcome: 'needs_review',
      matchedJobIds: [top.job.jobId],
      confidence: top.confidence,
      evidence: top.evidence,
      otherCandidates,
      summary: `Needs review: top candidate ${top.job.jobId} (${top.confidence}) has a signal contradiction.`,
    };
  }

  // Close runner-up margin -> needs_review (e.g. R18 John Smith J018 vs J019)
  const margin = runnerUp ? top.confidence - runnerUp.confidence : top.confidence;
  if (runnerUp && margin < MIN_MARGIN) {
    return {
      reviewId: review.reviewId,
      authorName: review.authorName,
      source: review.source,
      outcome: 'needs_review',
      matchedJobIds: [top.job.jobId],
      confidence: top.confidence,
      evidence: top.evidence,
      otherCandidates,
      summary: `Needs review: close margin (${margin} pts) between ${top.job.jobId} (${top.confidence}) and ${runnerUp.job.jobId} (${runnerUp.confidence}).`,
    };
  }

  return {
    reviewId: review.reviewId,
    authorName: review.authorName,
    source: review.source,
    outcome: 'matched',
    matchedJobIds: [top.job.jobId],
    confidence: top.confidence,
    evidence: top.evidence,
    otherCandidates,
    summary: `Matched to ${top.job.jobId} (${top.confidence}): ${formatCandidateSummary(top)}.`,
  };
}

export function matchAllReviews(reviews: Review[], jobs: Job[]): MatchResult[] {
  const knownCrew = new Set(jobs.map((j) => j.normalizedCrew.normalized).filter(Boolean));
  const knownCities = new Set(jobs.map((j) => j.serviceCity.toLowerCase()).filter(Boolean));
  return reviews.map((review) => matchReview(review, jobs, knownCrew, knownCities));
}
