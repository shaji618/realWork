import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { loadJobs, loadReviews } from '../src/util/csv.js';
import { matchAllReviews } from '../src/match/matcher.js';

const jobs = loadJobs(resolve(process.cwd(), 'jobs.csv'));
const reviews = loadReviews(resolve(process.cwd(), 'reviews.csv'));
const results = matchAllReviews(reviews, jobs);
const byId = new Map(results.map((r) => [r.reviewId, r]));

describe('review-to-job matcher regression suite', () => {
  it('matches all 40 reviews', () => {
    expect(results).toHaveLength(40);
  });

  it('resolves name decoys and variations', () => {
    expect(byId.get('R06')?.matchedJobIds).toEqual(['J006']); // Bob Miller -> Robert Miller
    expect(byId.get('R08')?.matchedJobIds).toEqual(['J008']); // Mike -> Michael Chen
    expect(byId.get('R12')?.matchedJobIds).toEqual(['J012']); // Jose Hernandez -> José Hernández (not future J053)
    expect(byId.get('R13')?.matchedJobIds).toEqual(['J013']); // Carlos Mendoza -> Carlos Mendoza Ruiz
    expect(byId.get('R15')?.matchedJobIds).toEqual(['J015']); // Sarah J. -> J015 (not future J001)
    expect(byId.get('R16')?.matchedJobIds).toEqual(['J016']); // Yamamoto Henry -> Henry Yamamoto
    expect(byId.get('R33')?.matchedJobIds).toEqual(['J031']); // ACME Industries Inc -> ACME Industries
  });

  it('handles email-bridged name change and third-party reviewers', () => {
    expect(byId.get('R37')?.matchedJobIds).toEqual(['J035']); // Lisa Stevens -> Lisa O'Connor via lstevens@email.com
    expect(byId.get('R38')?.matchedJobIds).toEqual(['J029']); // Mary Wright -> son Brian Wright
    expect(byId.get('R23')?.outcome).toBe('needs_review'); // Linda Garcia -> husband Carlos (J013 vs J051)
    expect(byId.get('R23')?.matchedJobIds).toEqual(['J013']);
  });

  it('handles non-completed jobs, delayed reviews, and multi-visit reviews', () => {
    expect(byId.get('R35')?.matchedJobIds).toEqual(['J033']); // canceled
    expect(byId.get('R36')?.matchedJobIds).toEqual(['J034']); // estimate_only
    expect(byId.get('R25')?.matchedJobIds).toEqual(['J025']); // delayed
    expect(byId.get('R26')?.matchedJobIds).toEqual(['J027']); // delayed
    expect(byId.get('R21')?.matchedJobIds).toEqual(['J021', 'J022']); // multi-visit
    expect(byId.get('R03')?.matchedJobIds).toEqual(['J003']); // Google
    expect(byId.get('R07')?.matchedJobIds).toEqual(['J003']); // Facebook duplicate
  });

  it('flags ambiguous/conflicting reviews for human review', () => {
    expect(byId.get('R19')?.outcome).toBe('needs_review'); // J039 HVAC click vs J040 plumbing water heater
  });

  it('marks noise, spam, and wrong-business reviews as unmatched', () => {
    expect(byId.get('R28')?.outcome).toBe('unmatched'); // QA Test
    expect(byId.get('R30')?.outcome).toBe('unmatched'); // Tom Anderson painters vs HVAC
    expect(byId.get('R31')?.outcome).toBe('unmatched'); // happycustomer22
    expect(byId.get('R32')?.outcome).toBe('unmatched'); // John Doe
  });
});
