import type { ExtractedReviewSignals, Review } from '../types.js';
import { normalizeName, stripDiacritics } from '../normalize/name.js';

interface ServiceRule {
  pattern: RegExp;
  services: string[];
}

const SERVICE_RULES: ServiceRule[] = [
  { pattern: /\b(plumbing|plumber|pipes?|water heater|kitchen sink|sink|drain|faucet|toilet|master bath)\b/i, services: ['plumbing'] },
  { pattern: /\b(leak|leaking|leaky)\b/i, services: ['plumbing', 'hvac'] },
  { pattern: /\b(hvac|a\/?c|air condition\w*|furnace|heat wave|cooling|cool|heating|thermostat)\b/i, services: ['hvac'] },
  { pattern: /\b(electrician|electrical|breaker|panel|wiring|rewiring|outlet|circuit)\b/i, services: ['electrical'] },
  { pattern: /\b(roof|roofing|shingled|re-shingled|shingles)\b/i, services: ['roofing'] },
  { pattern: /\b(bathroom remodel|bathroom turned out|bathroom renovation|bath remodel)\b/i, services: ['bathroom remodel'] },
  { pattern: /\b(kitchen reno\w*|kitchen remodel)\b/i, services: ['kitchen remodel'] },
];

const OUT_OF_DOMAIN_RULES: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(painters?|painting|overspray)\b/i, label: 'painting' },
  { pattern: /\b(landscap\w*|lawn care|mowing)\b/i, label: 'landscaping' },
];

const THIRD_PARTY_PATTERNS: RegExp[] = [
  /\b(?:[Mm]y|[Oo]ur)\s+(?:husband|wife|son|daughter|mom|mother|dad|father|partner|brother|sister|tenant)\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?)/g,
];

const ESTIMATE_HINT_PATTERN = /\b(quote|estimate|went a different direction|no pressure)\b/i;
const canceled_HINT_PATTERN = /\b(couldn'?t fix|never fixed|showed up late.*charged|canceled|canceled)\b/i;
const MULTI_VISIT_PATTERN = /\b(came out twice|two visits|multiple visits|both visits)\b/i;
const TEST_OR_SPAM_PATTERN = /\b(qa test|test review|please ignore)\b/i;

export function extractReviewSignals(
  review: Review,
  knownCrew: Set<string>,
  knownCities: Set<string>,
): ExtractedReviewSignals {
  const text = review.reviewText;
  const asciiText = stripDiacritics(text);
  const lowerText = asciiText.toLowerCase();

  // 1. Inferred services (supporting non-1:1 mappings)
  const serviceSet = new Set<string>();
  for (const rule of SERVICE_RULES) {
    if (rule.pattern.test(asciiText)) {
      for (const svc of rule.services) {
        serviceSet.add(svc);
      }
    }
  }

  // 2. Out-of-domain services (e.g. painters)
  const outOfDomainTerms: string[] = [];
  for (const rule of OUT_OF_DOMAIN_RULES) {
    if (rule.pattern.test(asciiText)) {
      outOfDomainTerms.push(rule.label);
    }
  }

  // 3. Crew member mentions (normalized)
  const mentionedCrew: string[] = [];
  for (const crewNorm of knownCrew) {
    if (!crewNorm) continue;
    const regex = new RegExp(`\\b${crewNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (regex.test(lowerText)) {
      mentionedCrew.push(crewNorm);
    }
  }

  // 4. City mentions
  const mentionedCities: string[] = [];
  for (const city of knownCities) {
    if (!city) continue;
    const regex = new RegExp(`\\b${city.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (regex.test(lowerText)) {
      mentionedCities.push(city.toLowerCase());
    }
  }

  // 5. Third-party mentioned people (e.g. "My husband Carlos", "My son Brian")
  const mentionedPeopleSet = new Set<string>();
  for (const pattern of THIRD_PARTY_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const captured = match[1]?.trim();
      if (captured) {
        mentionedPeopleSet.add(normalizeName(captured).normalized);
      }
    }
  }

  // 6. Status, multi-visit, and spam/test cues
  const statusHints: ('estimate_only' | 'canceled')[] = [];
  if (ESTIMATE_HINT_PATTERN.test(asciiText)) {
    statusHints.push('estimate_only');
  }
  if (canceled_HINT_PATTERN.test(asciiText)) {
    statusHints.push('canceled');
  }

  const isMultiVisit = MULTI_VISIT_PATTERN.test(asciiText);
  const isTestOrSpam =
    TEST_OR_SPAM_PATTERN.test(review.authorName) || TEST_OR_SPAM_PATTERN.test(asciiText);

  return {
    inferredServices: [...serviceSet],
    hasOutOfDomainService: outOfDomainTerms.length > 0 && serviceSet.size === 0,
    outOfDomainTerms,
    mentionedCrew,
    mentionedCities,
    mentionedPeople: [...mentionedPeopleSet],
    statusHints,
    isMultiVisit,
    isTestOrSpam,
  };
}
