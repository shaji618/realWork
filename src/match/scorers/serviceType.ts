import type { ExtractedReviewSignals, Job, SignalScore } from '../../types.js';

export function scoreServiceType(
  signals: ExtractedReviewSignals,
  job: Job,
): SignalScore | null {
  if (signals.hasOutOfDomainService) {
    return {
      signal: 'serviceType',
      score: -35,
      reason: `Out-of-domain service mentioned (${signals.outOfDomainTerms.join(', ')}) vs. job "${job.serviceType}"`,
      isContradiction: true,
    };
  }

  if (signals.inferredServices.length === 0) {
    return null;
  }

  const jobService = job.serviceType.toLowerCase();
  if (signals.inferredServices.includes(jobService)) {
    return {
      signal: 'serviceType',
      score: 20,
      reason: `Review service cues match job service_type ("${job.serviceType}")`,
    };
  }

  return {
    signal: 'serviceType',
    score: -25,
    reason: `Review mentions [${signals.inferredServices.join(', ')}], contradicting job service_type "${job.serviceType}"`,
    isContradiction: true,
  };
}
