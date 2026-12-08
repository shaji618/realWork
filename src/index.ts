import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { loadJobs, loadReviews } from './util/csv.js';
import { matchAllReviews } from './match/matcher.js';

function main(): void {
  const jobsPath = resolve(process.cwd(), 'jobs.csv');
  const reviewsPath = resolve(process.cwd(), 'reviews.csv');
  const targetReviewId = process.argv[2]?.trim().toUpperCase();

  const jobs = loadJobs(jobsPath);
  const reviews = loadReviews(reviewsPath);

  if (targetReviewId) {
    const review = reviews.find((r) => r.reviewId.toUpperCase() === targetReviewId);
    if (!review) {
      console.error(`Review "${targetReviewId}" not found in reviews.csv.`);
      process.exitCode = 1;
      return;
    }

    const [result] = matchAllReviews([review], jobs);
    if (!result) return;

    console.log(`\n=== ${result.reviewId} (${result.source}) ===`);
    console.log(`Author:     ${review.authorName}`);
    console.log(`Posted:     ${review.postedAt.toISOString()}`);
    console.log(`Rating:     ${review.rating}★`);
    console.log(`Text:       "${review.reviewText}"`);
    console.log(`Outcome:    ${result.outcome}`);
    console.log(`Matched:    ${result.matchedJobIds.length > 0 ? result.matchedJobIds.join(', ') : '—'}`);
    console.log(`Confidence: ${result.confidence}/100`);
    console.log(`Summary:    ${result.summary}`);

    if (result.evidence.length > 0) {
      console.log('\nEvidence:');
      for (const e of result.evidence) {
        const sign = e.score >= 0 ? `+${e.score}` : `${e.score}`;
        const flag = e.isContradiction ? ' [CONTRADICTION]' : '';
        console.log(`  [${sign.padStart(3)}] ${e.signal}: ${e.reason}${flag}`);
      }
    }

    if (result.otherCandidates.length > 0) {
      console.log('\nOther Candidates:');
      for (const c of result.otherCandidates) {
        console.log(`  - ${c.jobId} (${c.confidence}/100): ${c.summary}`);
      }
    }
    console.log('');
    return;
  }

  const results = matchAllReviews(reviews, jobs);

  const matchedCount = results.filter((r) => r.outcome === 'matched').length;
  const needsReviewCount = results.filter((r) => r.outcome === 'needs_review').length;
  const unmatchedCount = results.filter((r) => r.outcome === 'unmatched').length;

  console.log(
    `\nProcessed ${results.length} reviews against ${jobs.length} jobs: ` +
      `${matchedCount} matched, ${needsReviewCount} needs_review, ${unmatchedCount} unmatched\n`,
  );

  console.log('| Review | Author | Outcome | Matched Job(s) | Conf | Other Candidates | Summary |');
  console.log('| --- | --- | --- | --- | --- | --- | --- |');
  for (const r of results) {
    const jobsStr = r.matchedJobIds.length > 0 ? r.matchedJobIds.join(', ') : '—';
    const othersStr =
      r.otherCandidates.length > 0
        ? r.otherCandidates.map((c) => `${c.jobId} (${c.confidence})`).join(', ')
        : '—';
    console.log(
      `| ${r.reviewId} | ${r.authorName} | ${r.outcome} | ${jobsStr} | ${r.confidence} | ${othersStr} | ${r.summary} |`,
    );
  }

  const outJsonPath = resolve(process.cwd(), 'results.json');
  writeFileSync(outJsonPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`\nWrote detailed JSON results to ${outJsonPath}`);
}

main();
