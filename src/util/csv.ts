import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import type { Job, JobStatus, Review } from '../types.js';
import { normalizeName } from '../normalize/name.js';
import { groupHouseholds } from '../normalize/household.js';

function parseDate(raw: string | undefined): Date | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  // Date-only strings like "2026-05-28" are parsed as UTC midnight
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T00:00:00Z` : trimmed;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function loadJobs(filePath: string): Job[] {
  const content = readFileSync(filePath, 'utf-8');
  const rows = parse(content, {
    columns: (headers: string[]) => headers.map((h) => h.trim()),
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  const householdMap = groupHouseholds(
    rows.map((r) => ({
      jobId: r['job_id'] ?? '',
      customerPhone: r['customer_phone'] ?? '',
      customerEmail: r['customer_email'] ?? '',
    })),
  );

  return rows.map((row) => {
    const jobId = row['job_id'] ?? '';
    const customerName = row['customer_name'] ?? '';
    const customerEmail = row['customer_email'] ?? '';
    const crewMember = row['crew_member'] ?? '';
    const jobStartedAt = parseDate(row['job_started_at']);
    if (!jobStartedAt) {
      throw new Error(`Invalid job_started_at for job ${jobId}: "${row['job_started_at']}"`);
    }

    return {
      jobId,
      customerName,
      customerPhone: row['customer_phone'] ?? '',
      customerEmail,
      serviceCity: row['service_city'] ?? '',
      serviceType: (row['service_type'] ?? '').toLowerCase(),
      jobStartedAt,
      reviewRequestedAt: parseDate(row['review_requested_at']),
      reviewLinkClickedAt: parseDate(row['review_link_clicked_at']),
      photoCount: Number.parseInt(row['photo_count'] ?? '0', 10) || 0,
      jobStatus: (row['job_status'] ?? 'completed') as JobStatus,
      crewMember,
      normalizedName: normalizeName(customerName),
      normalizedCrew: normalizeName(crewMember),
      emailLocalPart: customerEmail.includes('@') ? (customerEmail.split('@')[0] ?? '').toLowerCase() : '',
      householdId: householdMap.get(jobId) ?? `HH_${jobId}`,
    };
  });
}

export function loadReviews(filePath: string): Review[] {
  const content = readFileSync(filePath, 'utf-8');
  const rows = parse(content, {
    columns: (headers: string[]) => headers.map((h) => h.trim()),
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  return rows.map((row) => {
    const reviewId = row['review_id'] ?? '';
    const authorName = row['author_name'] ?? '';
    const postedAt = parseDate(row['posted_at']);
    if (!postedAt) {
      throw new Error(`Invalid posted_at for review ${reviewId}: "${row['posted_at']}"`);
    }

    return {
      reviewId,
      source: (row['source'] ?? '').toLowerCase(),
      postedAt,
      authorName,
      rating: Number.parseInt(row['rating'] ?? '0', 10) || 0,
      reviewText: row['review_text'] ?? '',
      normalizedAuthor: normalizeName(authorName),
    };
  });
}
