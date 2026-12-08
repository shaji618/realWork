import type { Job, Review, SignalScore } from '../../types.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function scoreClickTiming(review: Review, job: Job): SignalScore | null {
  if (!job.reviewLinkClickedAt) {
    return null;
  }

  const deltaMs = review.postedAt.getTime() - job.reviewLinkClickedAt.getTime();

  // Clicked after posting: do not disqualify
  if (deltaMs < 0) {
    return {
      signal: 'clickTiming',
      score: 0,
      reason: 'Review link clicked after review was posted (neutral)',
    };
  }

  const mins = Math.round(deltaMs / (60 * 1000));
  const hours = +(deltaMs / HOUR_MS).toFixed(1);
  const days = +(deltaMs / DAY_MS).toFixed(1);

  if (deltaMs <= HOUR_MS) {
    return {
      signal: 'clickTiming',
      score: 40,
      reason: `Link clicked ${mins}m before review posted`,
    };
  }
  if (deltaMs <= 6 * HOUR_MS) {
    return {
      signal: 'clickTiming',
      score: 34,
      reason: `Link clicked ${hours}h before review posted`,
    };
  }
  if (deltaMs <= 24 * HOUR_MS) {
    return {
      signal: 'clickTiming',
      score: 26,
      reason: `Link clicked ${hours}h before review posted`,
    };
  }
  if (deltaMs <= 3 * DAY_MS) {
    return {
      signal: 'clickTiming',
      score: 18,
      reason: `Link clicked ${days}d before review posted`,
    };
  }
  if (deltaMs <= 14 * DAY_MS) {
    return {
      signal: 'clickTiming',
      score: 8,
      reason: `Link clicked ${days}d before review posted`,
    };
  }

  return {
    signal: 'clickTiming',
    score: 2,
    reason: `Link clicked ${days}d before review posted`,
  };
}
