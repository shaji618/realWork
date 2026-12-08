import type { ExtractedReviewSignals, Job, Review, SignalScore } from '../../types.js';

export function scoreStatusContext(
  review: Review,
  signals: ExtractedReviewSignals,
  job: Job,
): SignalScore | null {
  switch (job.jobStatus) {
    case 'completed':
      return {
        signal: 'statusContext',
        score: 3,
        reason: 'Job status is completed',
      };
    case 'estimate_only':
      if (signals.statusHints.includes('estimate_only')) {
        return {
          signal: 'statusContext',
          score: 5,
          reason: 'Job is estimate_only and review mentions quote/estimate',
        };
      }
      return {
        signal: 'statusContext',
        score: -3,
        reason: 'Job is estimate_only without quote/estimate cues in review',
      };
    case 'canceled':
      if (signals.statusHints.includes('canceled') || review.rating <= 2) {
        return {
          signal: 'statusContext',
          score: 5,
          reason: 'Job is canceled and aligns with negative rating / failure cues',
        };
      }
      return {
        signal: 'statusContext',
        score: -5,
        reason: 'Job is canceled but review is positive without cancellation cues',
      };
    case 'in_progress':
      return {
        signal: 'statusContext',
        score: -3,
        reason: 'Job is still in_progress',
      };
    default:
      return null;
  }
}
