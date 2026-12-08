import { describe, it, expect } from 'vitest';
import { compareNames, matchEmailLocalPart, normalizeName } from '../src/normalize/name.js';

describe('name normalization & comparison', () => {
  it('normalizes diacritics, hyphens, and business suffixes', () => {
    expect(compareNames(normalizeName('Jose Hernandez'), normalizeName('José Hernández')).type).toBe('exact');
    expect(compareNames(normalizeName('Maria Lopez-Garcia'), normalizeName('Maria Lopez Garcia')).type).toBe('exact');
    expect(compareNames(normalizeName('ACME Industries Inc'), normalizeName('ACME Industries')).type).toBe('exact');
  });

  it('handles reordered tokens and middle initials', () => {
    expect(compareNames(normalizeName('Yamamoto Henry'), normalizeName('Henry Yamamoto')).type).toBe('reordered_or_subset');
    expect(compareNames(normalizeName('Linda Garcia'), normalizeName('Linda M Garcia')).type).toBe('reordered_or_subset');
    expect(compareNames(normalizeName('Carlos Mendoza'), normalizeName('Carlos Mendoza Ruiz')).type).toBe('reordered_or_subset');
  });

  it('handles nicknames, typos, and initials', () => {
    expect(compareNames(normalizeName('Bob Miller'), normalizeName('Robert Miller')).type).toBe('nickname');
    expect(compareNames(normalizeName('Mike'), normalizeName('Michael Chen')).type).toBe('first_only');
    expect(compareNames(normalizeName('J. Anderson'), normalizeName('James Anderson')).type).toBe('initial');
    expect(compareNames(normalizeName('Sarah J.'), normalizeName('Sarah Johnson')).type).toBe('initial');
  });

  it('matches email local-part for name changes', () => {
    const res = matchEmailLocalPart(normalizeName('Lisa Stevens'), 'lstevens');
    expect(res.matched).toBe(true);
    expect(res.score).toBeGreaterThan(0);
  });
});
