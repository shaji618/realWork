import type { NormalizedName } from '../types.js';

const BUSINESS_SUFFIXES = new Set([
  'inc',
  'llc',
  'ltd',
  'corp',
  'co',
  'company',
  'incorporated',
  'limited',
]);

const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);

const NICKNAME_GROUPS: string[][] = [
  ['robert', 'bob', 'rob', 'bobby', 'robbie'],
  ['michael', 'mike', 'mikey', 'mick'],
  ['william', 'bill', 'will', 'billy', 'liam'],
  ['james', 'jim', 'jimmy', 'jamie'],
  ['jennifer', 'jen', 'jenny', 'jenifer'],
  ['christopher', 'chris'],
  ['thomas', 'tom', 'tommy'],
  ['daniel', 'dan', 'danny'],
  ['david', 'dave', 'davey'],
  ['joseph', 'joe', 'joey'],
  ['patricia', 'pat', 'patty', 'trish'],
  ['elizabeth', 'liz', 'beth', 'lizzy', 'eliza'],
  ['katherine', 'kate', 'katie', 'kathy', 'catherine'],
  ['anthony', 'tony'],
  ['richard', 'rick', 'rich', 'dick'],
  ['gregory', 'greg'],
  ['benjamin', 'ben'],
  ['jonathan', 'jon', 'john'],
  ['stephen', 'steve', 'steven'],
  ['nicholas', 'nick'],
  ['rebecca', 'becky', 'becca'],
  ['sandra', 'sandy'],
  ['samuel', 'sam', 'sammy'],
];

const NICKNAME_MAP = new Map<string, Set<string>>();
for (const group of NICKNAME_GROUPS) {
  const set = new Set(group);
  for (const name of group) {
    NICKNAME_MAP.set(name, set);
  }
}

export function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeName(raw: string): NormalizedName {
  const cleaned = stripDiacritics(raw)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawTokens = cleaned ? cleaned.split(' ') : [];
  const tokens = rawTokens.filter((t) => !BUSINESS_SUFFIXES.has(t));
  const coreTokens = tokens.filter((t) => !NAME_SUFFIXES.has(t));
  const finalTokens = coreTokens.length > 0 ? coreTokens : tokens;

  const first = finalTokens[0] ?? '';
  const last = finalTokens.length > 1 ? (finalTokens[finalTokens.length - 1] ?? '') : '';

  return {
    raw,
    normalized: finalTokens.join(' '),
    tokens: finalTokens,
    first,
    last,
  };
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j] ?? 0;
  }

  return prev[b.length] ?? 0;
}

export function areNicknames(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const group = NICKNAME_MAP.get(a);
  return group ? group.has(b) : false;
}

export type NameMatchType =
  | 'exact'
  | 'reordered_or_subset'
  | 'nickname'
  | 'typo'
  | 'initial'
  | 'first_only'
  | 'last_only'
  | 'none';

export interface NameMatchResult {
  type: NameMatchType;
  score: number;
  reason: string;
}

export function compareNames(reviewName: NormalizedName, jobName: NormalizedName): NameMatchResult {
  if (!reviewName.normalized || !jobName.normalized) {
    return { type: 'none', score: 0, reason: '' };
  }

  // 1. Exact normalized match
  if (reviewName.normalized === jobName.normalized) {
    return {
      type: 'exact',
      score: 35,
      reason: `Exact normalized name match ("${reviewName.raw}" ↔ "${jobName.raw}")`,
    };
  }

  // 2. Order, initial, etc. variants
  const reviewSet = new Set(reviewName.tokens);
  const jobSet = new Set(jobName.tokens);
  const sharedTokens = reviewName.tokens.filter((t) => jobSet.has(t));

  if (
    reviewName.tokens.length >= 2 &&
    jobName.tokens.length >= 2 &&
    sharedTokens.length === Math.min(reviewSet.size, jobSet.size) &&
    sharedTokens.length >= 2
  ) {
    return {
      type: 'reordered_or_subset',
      score: 33,
      reason: `Token-reordered or subset name match ("${reviewName.raw}" ↔ "${jobName.raw}")`,
    };
  }

  // 3. Last name matches (or close typo) and/or first name is nickname, typo, or initial
  if (reviewName.tokens.length >= 2 && jobName.tokens.length >= 2) {
    const lastExact =
      reviewName.last === jobName.last ||
      jobName.tokens.includes(reviewName.last) ||
      reviewName.tokens.includes(jobName.last);
    const lastTypo = !lastExact && reviewName.last.length >= 4 && levenshtein(reviewName.last, jobName.last) <= 1;

    if (lastExact || lastTypo) {
      if (areNicknames(reviewName.first, jobName.first)) {
        return {
          type: 'nickname',
          score: 30,
          reason: `Nickname + last name match ("${reviewName.raw}" ↔ "${jobName.raw}")`,
        };
      }

      if (
        reviewName.first.length === 1 &&
        jobName.first.startsWith(reviewName.first)
      ) {
        return {
          type: 'initial',
          score: 26,
          reason: `First initial + last name match ("${reviewName.raw}" ↔ "${jobName.raw}")`,
        };
      }

      if (
        reviewName.first.length >= 3 &&
        jobName.first.length >= 3 &&
        levenshtein(reviewName.first, jobName.first) <= 1
      ) {
        return {
          type: 'typo',
          score: 30,
          reason: `Minor typo in name ("${reviewName.raw}" ↔ "${jobName.raw}")`,
        };
      }
    }

    // First name matches/last initial
    if (
      (reviewName.first === jobName.first || areNicknames(reviewName.first, jobName.first)) &&
      reviewName.last.length === 1 &&
      jobName.last.startsWith(reviewName.last)
    ) {
      return {
        type: 'initial',
        score: 26,
        reason: `First name + last initial match ("${reviewName.raw}" ↔ "${jobName.raw}")`,
      };
    }
  }

  // 4. Single name
  if (reviewName.tokens.length === 1) {
    const token = reviewName.first;
    if (token === jobName.first || areNicknames(token, jobName.first)) {
      return {
        type: 'first_only',
        score: 22,
        reason: `First name / nickname match ("${reviewName.raw}" ↔ "${jobName.raw}")`,
      };
    }
  }

  return { type: 'none', score: 0, reason: '' };
}

export function matchEmailLocalPart(reviewName: NormalizedName, emailLocalPart: string): {
  matched: boolean;
  score: number;
  reason: string;
} {
  if (!emailLocalPart || reviewName.tokens.length < 2) {
    return { matched: false, score: 0, reason: '' };
  }

  const cleanLocal = emailLocalPart.toLowerCase().replace(/[^a-z]/g, '');
  const firstInitialLast = `${reviewName.first[0] ?? ''}${reviewName.last}`;
  const firstLast = `${reviewName.first}${reviewName.last}`;

  if (cleanLocal === firstInitialLast || cleanLocal === firstLast) {
    return {
      matched: true,
      score: 28,
      reason: `Author name matches customer email local-part ("${reviewName.raw}" ↔ "${emailLocalPart}@...")`,
    };
  }

  return { matched: false, score: 0, reason: '' };
}
