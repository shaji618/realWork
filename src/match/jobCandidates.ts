import type { ExtractedReviewSignals, Job, Review } from '../types.js';
import { compareNames, matchEmailLocalPart, normalizeName } from '../normalize/name.js';

const CLICK_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours prior to posted_at
const START_DATE_BUFFER_MS = 0;

export function generateJobCandidates(
  review: Review,
  signals: ExtractedReviewSignals,
  jobs: Job[],
): Job[] {
  const postedMs = review.postedAt.getTime();
  const jobCandidates: Job[] = [];

  for (const job of jobs) {
    // job cannot start after the review was posted
    if (job.jobStartedAt.getTime() > postedMs + START_DATE_BUFFER_MS) {
      continue;
    }

    // 1. Loose author name match
    const nameMatch = compareNames(review.normalizedAuthor, job.normalizedName);
    if (nameMatch.type !== 'none') {
      jobCandidates.push(job);
      continue;
    }

    // 2. Email match
    const emailMatch = matchEmailLocalPart(review.normalizedAuthor, job.emailLocalPart);
    if (emailMatch.matched) {
      jobCandidates.push(job);
      continue;
    }

    // 3. Third-party mentioned person match
    let mentionedHit = false;
    for (const person of signals.mentionedPeople) {
      const personNorm = normalizeName(person);
      if (compareNames(personNorm, job.normalizedName).type !== 'none') {
        mentionedHit = true;
        break;
      }
    }
    if (mentionedHit) {
      jobCandidates.push(job);
      continue;
    }

    // 4. Click window prior to review posting
    if (job.reviewLinkClickedAt) {
      const deltaMs = postedMs - job.reviewLinkClickedAt.getTime();
      if (deltaMs >= 0 && deltaMs <= CLICK_WINDOW_MS) {
        jobCandidates.push(job);
        continue;
      }
    }
  }

  return jobCandidates;
}
