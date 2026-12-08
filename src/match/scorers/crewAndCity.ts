import type { ExtractedReviewSignals, Job, SignalScore } from '../../types.js';

export function scoreCrewAndCity(
  signals: ExtractedReviewSignals,
  job: Job,
): SignalScore | null {
  let score = 0;
  const parts: string[] = [];

  if (job.normalizedCrew.normalized && signals.mentionedCrew.includes(job.normalizedCrew.normalized)) {
    score += 10;
    parts.push(`crew member "${job.crewMember}" mentioned`);
  }

  if (job.serviceCity && signals.mentionedCities.includes(job.serviceCity.toLowerCase())) {
    score += 5;
    parts.push(`city "${job.serviceCity}" mentioned`);
  }

  if (score === 0) return null;

  return {
    signal: 'crewAndCity',
    score,
    reason: parts.join('; '),
  };
}
