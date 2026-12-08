# Review-to-Job Matching Design

## Context

Our goal is to match incoming customer reviews to the job to which they most likely refer. Each dataset provides varying levels of relevant information:

* **Review data**: `source`, `posted_at`, `author_name`, `rating`, and free-text `review_text`.
* **Job data**: `job_started_at`, `review_requested_at`, `review_link_clicked_at`, `service_type`, `service_city`, `customer_name`, `customer_phone`, `customer_email`, `job_status`, `photo_count`, and `crew_member`.

Associating a review to a job can be straightforward, but often is not. There is not necessarily a one-to-one relationship between reviews and jobs:

* A customer might associate with multiple jobs (or leave one review covering multiple visits, or multiple reviews across platforms for the same job).
* Customers may use an alias/nickname, change their last name, or a family member may post on behalf of the homeowner who was sent the link.
* A review link may never have been sent, or a customer may never click the link yet still submit an organic review.
* A review may not correspond *at all* to any job (anonymous/generic reviews, test/spam entries, or reviews intended for a different business).

## Goals

For each review, the script should:

* **The most likely `job_id`** (or multiple `job_id`s)
* **A "confidence score"** (`0`–`100`)
* **Supporting evidence** (a breakdown of what contributed to the score)
* **Other potential `job_id` matches** (other "high-scoring" jobs)
* **Outcome**:
  * `matched`: Automatically matched with high confidence, clear separation from the runner-up, and no unresolved signal contradictions.
  * `needs_review` (`ambiguous`): A plausible match exists, but candidates are too close to separate automatically, strong signals contradict each other, or the review spans multiple jobs.
  * `unmatched`: No job meets the minimum evidence threshold, or the review is flagged as test/spam/out-of-domain.

#### Example JSON file output

```json
{
  "reviewId": "R19",
  "outcome": "needs_review",
  "matchedJobIds": ["J039"],
  "confidence": 60,
  "evidence": [
    { "signal": "clickTiming", "score": 40, "reason": "Link clicked 10m before review posted" },
    { "signal": "identity", "score": 35, "reason": "Exact normalized name match (Patricia Nguyen)" },
    { "signal": "serviceType", "score": -20, "reason": "Review mentions 'water heater' (plumbing), but job is HVAC", "isContradiction": true },
    { "signal": "timing", "score": 5, "reason": "Job started 3 days before review" }
  ],
  "otherCandidates": [
    { "jobId": "J040", "confidence": 55, "summary": "Same customer, plumbing service matches 'water heater', clicked 16d prior" }
  ],
  "summary": "Flagged for human review: tight link click on J039 (HVAC) contradicts 'water heater' text pointing to J040 (plumbing)."
}
```

#### Example summary table output (CLI)

| Review | Author | Outcome | Matched Job(s) | Confidence | Other Candidates | Key Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `R01` | Sarah Johnson | `matched` | `J001` | `98` | `J015 (52)` | 12m click, exact name, plumbing ("leak") |
| `R19` | Patricia Nguyen | `needs_review` | `J039` | `60` | `J040 (55)` | 10m click on HVAC contradicts "water heater" |
| `R30` | Tom Anderson | `unmatched` | — | `0` | `J030 (10)` | Out-of-domain service ("painters" vs. HVAC) |

## Confidence model

Determining a `0` – `100` confidence score depends on combining positive evidence, causal constraints, and contradiction penalties across signals.

### Signal "Tiers"

#### Tier 1

* **Identity (`customer_name`, `customer_email`, and names mentioned in `review_text`)**:
  * `customer_name` acts as a primary anchor: names *should* match between a job and a review in most cases, but it cannot be treated as a hard "primary key".
  * Name normalization must handle:
    * Accents, punctuation, and Unicode/special characters, etc. (`José Hernández` vs. `Jose Hernandez`, `Maria Lopez-Garcia` vs. `Maria Lopez Garcia`)
    * Minor typos and misspellings (`Jenifer Walsh` vs. `Jennifer Walsh`)
    * Nicknames, initials, or first-name-only (`Bob` vs. `Robert`, `Mike` vs. `Michael`, `J. Anderson`, `Sarah J.`)
    * Reversed order (`Yamamoto Henry` vs. `Henry Yamamoto`) and suffixes (`ACME Industries Inc` ↔ `ACME Industries`)
  * **`customer_email`**: Bridges name changes (e.g., `Lisa Stevens` `=>` `J035` `Lisa O'Connor` via `lstevens@email.com`).
  * **Third-party mentions**: Family members posting on behalf of the homeowner (e.g., "My husband Carlos...," "My son Brian...," etc.) must be extracted from `review_text` so we don't blindly match the reviewer's own unrelated job.
* **Date- and Timestamps (`review_link_clicked_at`, `job_started_at`, `review_requested_at`)**:
  * `posted_at` should occur on or after `job_started_at`.
  * **`review_link_clicked_at` vs. `posted_at`**
  * **`review_requested_at`**
  * **Recency**: Recent jobs score higher via a "soft decay", with no hard cutoff, so delayed reviews can still match.
* **Review Text (`service_type`, `crew_member`, `service_city`)**:
  * **Service type**: Parse free-text for service mentions, recognizing that phrasing is not always 1:1 (e.g. *"fixing a leak"* can refer to both `plumbing` and `HVAC`).
  * **Contradictions (negative signal)**: If the review clearly describes an incompatible or out-of-domain service (e.g., *exterior painters* against an `HVAC` job), apply a strong penalty rather than `0`. If a service contradiction conflicts with a tight link click, route to `needs_review`.
  * **Crew member & city mentions**: Relatively rare in current data. Crew member names should be normalized with the same pipeline used for customer names.

#### Tier 2

* **`job_status`**: canceled jobs (`canceled`) and quote-only visits (`estimate_only`) receive legitimate reviews (e.g., 1-star *"couldn't fix the issue"* or 5-star *"honest pricing on a quote"*). Treat status as a soft contextual signal aligned with rating and text cues.
* **`customer_phone` & shared `customer_email`**: Never appear in reviews, but cluster jobs into households (helping resolve repeat-visit reviews and same-household name variations).
* **`rating` & `source`**: `rating` contextualizes `canceled` jobs; `source` explains legitimate cross-platform duplicates (e.g., Google + Facebook reviews for the same job).

### Scoring (`0` – `100`)

| Component | Range | Notes |
| --- | --- | --- |
| Link click proximity | `0` to `+40` | Strongest boost for clicks ≤ 1h before `posted_at`; decreases over days |
| Identity match (name / email / mentioned person) | `0` to `+35` | Exact normalized > reordered/hyphen > nickname/typo > initial/first-only; email local-part bonus |
| Service type alignment | `-35` to `+20` | Supports "multi-trade" keywords (e.g., *"leak"* → `plumbing`, `HVAC`); heavy penalty + contradiction flag on mismatch |
| Job recency & request timing | `0` to `+15` | Soft recency decay from `job_started_at`, plus fallback boost from `review_requested_at` |
| Crew member & city mentions | `0` to `+15` | Normalized crew name match (`+10`) + city match (`+5`) |
| Status context | `-5` to `+5` | Small boost for `completed`, or for `canceled`/`estimate_only` when text/rating aligns |

## Methodology & Matching Pipeline

1. **Read & Normalize**: Parse CSVs (trimming padded whitespace), parse dates, normalize customer/crew names, extract email local-parts, and cluster jobs by household (`customer_phone` / `customer_email`).
2. **Extract Review Signals**: Parse `review_text` and `author_name` for candidate services, out-of-domain services, crew/city mentions, third-party people, status cues, multi-visit cues, and test/spam indicators.
3. **Job Candidate Generation**: Filter out jobs started strictly after `posted_at`, then take the union of jobs matching *any* loose trigger: name similarity, email local-part similarity, mentioned-person match, or a recent link click (within 48h prior to `posted_at`).
4. **Score & Classify**: Run every candidate through all scorers, rank by score, compute `margin = topScore - secondScore`, and classify:
   * `unmatched` if flagged as test/spam, below `MATCH_THRESHOLD` (e.g., `45`), or blocked by an out-of-domain service contradiction.
   * `needs_review` if above threshold, but `margin < MIN_MARGIN` (e.g., `< 10`), a strong signal contradiction exists, or multiple same-household jobs fit a multi-visit review.
   * `matched` otherwise.

### Parsing `review_text`: Keyword/Regex vs. LLM

Extracting structured signals from `review_text` (service type, crew/city mentions, third-party names, status cues) can be implemented in two ways:

* **Keyword & regex extraction**: Deterministic, fast, zero API cost/latency, and straightforward to unit-test. Because home-service reviews use a fairly compact vocabulary (`"water heater"`, `"breaker panel"`, `"re-shingled"`, `"AC"`, `"my husband <Name>"`), rule-based extraction handles the vast majority of cases cleanly.
* **LLM-based extraction**: Stronger on indirect phrasing, sarcasm, or complex multi-person narratives, at the cost of latency, API spend, and non-determinism.

By isolating all text parsing inside `extractReviewSignals()` behind a typed interface (`ExtractedReviewSignals`), we can start with deterministic keyword/regex rules and optionally swap in an LLM later without touching the scoring or classification logic.

## 5. TypeScript / Node.js Implementation Summary

### Important Functions

* **`loadJobs` & `loadReviews`**
  * Reads and parses `jobs.csv` and `reviews.csv`, trims space-padded headers/values, parses dates/timestamps safely, and enriches jobs with normalized names and household IDs.
* **`normalizeName`**
  * Strips special character, lowercases, removes punctuation and suffixes (`Inc`, `LLC`, etc.), and splits into normalized tokens. Used for both `customer_name` and `crew_member`.
* **`compareNames`**
  * Evaluates exact match, token-order-invariant match, nickname equivalence (`Bob`/`Robert`, `Mike`/`Michael`), initial matching (`J. Anderson`, `Sarah J.`), and typos (`Jenifer`/`Jennifer`).
* **`groupHouseholds`**
  * Groups jobs sharing `customer_phone` or `customer_email` into a `householdId` so "multi-visit" reviews and same-household reviewers can be linked.
* **`extractReviewSignals`**
  * Extracts candidate `service_type`s, flags out-of-domain services (e.g., `"painters"`), finds normalized crew/city mentions, extracts third-party names (e.g., *"my husband Carlos"*), and detects status/multi-visit/spam cues.
* **`generateJobCandidates`**
  * Applies the timing filter (`job_started_at <= posted_at`) and returns jobs triggered by name similarity, email similarity, mentioned-person match, or a recent link click.
* **`scoreCandidate`**
  * Runs all matching functions (`scoreClickTiming`, `scoreIdentity`, `scoreServiceType`, `scoreTiming`, `scoreCrewAndCity`, `scoreStatusContext`), scoring the total to `[0, 100]`, and returns the score breakdown and any contradiction flags.
* **`matchReview`**
  * Coordinates extraction, job candidate generation, scoring, margin/contradiction checks, and final classification into `matched`, `needs_review`, or `unmatched`, returning the top job ID(s), confidence score, evidence breakdown, and runner-up candidates.
