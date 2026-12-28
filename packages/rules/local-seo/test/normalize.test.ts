import { describe, expect, it } from 'vitest';
import {
  describeOpeningHours,
  normalizeAddress,
  normalizeOpeningHours,
  normalizePhone,
  normalizeTime,
  phoneKey,
  stripLegalSuffix,
} from '../src/index.js';

describe('phone normalization', () => {
  it('extracts comparable digits and handles formatting variants', () => {
    const formatted = normalizePhone('+1 (415) 555-0100');
    const plain = normalizePhone('+14155550100');

    expect(formatted?.significant).toBe(plain?.significant);
    expect(formatted?.e164).toBe('+14155550100');
    expect(phoneKey('00 1 415 555 0100')).toBe(phoneKey('4155550100'));
  });

  it('rejects unusable numbers', () => {
    expect(normalizePhone('')).toBeUndefined();
    expect(normalizePhone('12345')).toBeUndefined();
    expect(normalizePhone('+1234567890123456')).toBeUndefined();
    expect(normalizePhone('call us')).toBeUndefined();
  });
});

describe('address normalization', () => {
  it('treats abbreviations, punctuation and case as equal', () => {
    expect(normalizeAddress('123 Main St., Springfield, IL 62701')).toBe(
      normalizeAddress('123 main street springfield il 62701'),
    );
    expect(normalizeAddress({ streetAddress: '123 Main St', addressLocality: 'Springfield' })).toBe(
      '123 main street springfield',
    );
  });

  it('returns an empty key for empty addresses', () => {
    expect(normalizeAddress(null)).toBe('');
    expect(normalizeAddress({})).toBe('');
    expect(normalizeAddress('   ')).toBe('');
  });
});

describe('hours normalization', () => {
  it('normalizes day and time formats into a stable signature', () => {
    const signature = normalizeOpeningHours([
      { day: 'tuesday', opens: '9:00', closes: '5:00 pm' },
      { day: 'monday', opens: '09:00', closes: '17:00' },
    ]);

    expect(signature).toBe('monday=09:00-17:00;tuesday=09:00-17:00');
    expect(normalizeTime('12am')).toBe('00:00');
    expect(normalizeTime('12pm')).toBe('12:00');
    expect(normalizeTime('25:00')).toBeUndefined();
  });

  it('produces readable evidence', () => {
    expect(describeOpeningHours([{ day: 'monday', opens: '09:00', closes: '17:00' }]))
      .toBe('monday 09:00-17:00');
    expect(describeOpeningHours([])).toBe('(none)');
  });
});

describe('business name normalization', () => {
  it('strips legal suffixes and punctuation', () => {
    expect(stripLegalSuffix('Acme Plumbing, Inc.')).toBe('acme plumbing');
    expect(stripLegalSuffix('ACME PLUMBING')).toBe('acme plumbing');
    expect(stripLegalSuffix('Acme')).toBe('acme');
  });
});
