import type { Job, Review, SignalScore } from '../../types.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function scoreTiming(review: Review, job: Job): SignalScore | null {
  const postedMs = review.postedAt.getTime();
  const startDeltaDays = (postedMs - job.jobStartedAt.getTime()) / DAY_MS;

  let score = 0;
  const reasons: string[] = [];

  if (startDeltaDays <= 14) {
    score += 10;
    reasons.push(`Job started ${Math.max(0, Math.round(startDeltaDays))}d before review`);
  } else if (startDeltaDays <= 45) {
    score += 7;
    reasons.push(`Job started ${Math.round(startDeltaDays)}d before review`);
  } else if (startDeltaDays <= 120) {
    score += 4;
    reasons.push(`Job started ${Math.round(startDeltaDays)}d before review`);
  } else {
    score += 2;
    reasons.push(`Delayed review (${Math.round(startDeltaDays)}d after job start)`);
  }

  // Fallback request timing when click timestamp is absent
  if (!job.reviewLinkClickedAt && job.reviewRequestedAt) {
    const reqDeltaDays = (postedMs - job.reviewRequestedAt.getTime()) / DAY_MS;
    if (reqDeltaDays >= 0 && reqDeltaDays <= 7) {
      score += 8;
      reasons.push(`review requested ${Math.round(reqDeltaDays)}d prior`);
    } else if (reqDeltaDays > 7 && reqDeltaDays <= 30) {
      score += 4;
      reasons.push(`review requested ${Math.round(reqDeltaDays)}d prior`);
    }
  }

  return {
    signal: 'timing',
    score: Math.min(15, score),
    reason: reasons.join('; '),
  };
}
