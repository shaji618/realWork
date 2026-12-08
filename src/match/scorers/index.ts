import type { CandidateEvaluation, ExtractedReviewSignals, Job, Review, SignalScore } from '../../types.js';
import { scoreClickTiming } from './clickTiming.js';
import { scoreIdentity } from './identity.js';
import { scoreServiceType } from './serviceType.js';
import { scoreTiming } from './timing.js';
import { scoreCrewAndCity } from './crewAndCity.js';
import { scoreStatusContext } from './statusContext.js';

export function scoreCandidate(
  review: Review,
  signals: ExtractedReviewSignals,
  job: Job,
): CandidateEvaluation {
  const results = [
    scoreClickTiming(review, job),
    scoreIdentity(review, signals, job),
    scoreServiceType(signals, job),
    scoreTiming(review, job),
    scoreCrewAndCity(signals, job),
    scoreStatusContext(review, signals, job),
  ];

  const evidence: SignalScore[] = results.filter((r): r is SignalScore => r !== null);
  const rawScore = evidence.reduce((sum, item) => sum + item.score, 0);
  const confidence = Math.max(0, Math.min(100, rawScore));
  const hasContradiction = evidence.some((e) => e.isContradiction);
  const hasOutOfDomainContradiction = signals.hasOutOfDomainService;

  return {
    job,
    rawScore,
    confidence,
    evidence,
    hasContradiction,
    hasOutOfDomainContradiction,
  };
}
