import type { ExtractedReviewSignals, Job, Review, SignalScore } from '../../types.js';
import { compareNames, matchEmailLocalPart, normalizeName } from '../../normalize/name.js';

export function scoreIdentity(
  review: Review,
  signals: ExtractedReviewSignals,
  job: Job,
): SignalScore | null {
  // 1. Check third-party mentioned people first (e.g. "My husband Carlos", "My son Brian")
  //    When a review explicitly states someone else received the service, matching that person
  //    is stronger evidence than matching the reviewer's own name on an unrelated job.
  for (const person of signals.mentionedPeople) {
    const personNorm = normalizeName(person);
    const match = compareNames(personNorm, job.normalizedName);
    if (match.type !== 'none') {
      const sameLast =
        review.normalizedAuthor.last &&
        job.normalizedName.last &&
        review.normalizedAuthor.last === job.normalizedName.last;
      const bonus = sameLast ? 8 : 0;
      return {
        signal: 'identity',
        score: Math.min(35, match.score + bonus),
        reason: `Third-party mention "${person}" matches customer "${job.customerName}"${sameLast ? ' (shared last name)' : ''}`,
      };
    }
  }

  // 2. Direct author name comparison
  const nameMatch = compareNames(review.normalizedAuthor, job.normalizedName);
  if (nameMatch.type !== 'none') {
    // If review explicitly mentions a third party (e.g. "my husband Carlos") who does NOT match this job,
    // reduce the author-name score so we don't mistakenly prefer the reviewer's own job.
    if (signals.mentionedPeople.length > 0) {
      return {
        signal: 'identity',
        score: Math.round(nameMatch.score * 0.4),
        reason: `${nameMatch.reason}, but review refers to third party (${signals.mentionedPeople.join(', ')})`,
      };
    }
    return {
      signal: 'identity',
      score: nameMatch.score,
      reason: nameMatch.reason,
    };
  }

  // 3. Email local-part match (e.g. Lisa Stevens -> lstevens@email.com for Lisa O'Connor)
  const emailMatch = matchEmailLocalPart(review.normalizedAuthor, job.emailLocalPart);
  if (emailMatch.matched) {
    return {
      signal: 'identity',
      score: emailMatch.score,
      reason: emailMatch.reason,
    };
  }

  // 4. No identity match despite having a full author name to prevent coincidental clicks by unrelated customers
  if (review.normalizedAuthor.tokens.length >= 2) {
    return {
      signal: 'identity',
      score: -15,
      reason: `Author "${review.authorName}" does not match customer "${job.customerName}"`,
    };
  }

  return null;
}
