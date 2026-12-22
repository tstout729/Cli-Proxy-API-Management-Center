import { describe, expect, test } from 'bun:test';
import { capUsedFraction, formatPacific, spendLevel } from '../src/features/usage/geminiSpend';
import type { GeminiProjectSpend } from '../src/services/api/geminiBilling';

const base: GeminiProjectSpend = { project_id: 'p', spent: 0, credits: 0, cap: 95 };

describe('gemini spend', () => {
  test('levels follow the share of the cap used', () => {
    expect(spendLevel({ ...base, spent: 10 })).toBe('ok');
    expect(spendLevel({ ...base, spent: 80 })).toBe('warning');
    expect(spendLevel({ ...base, spent: 95.4 })).toBe('capped');
    expect(capUsedFraction({ ...base, spent: 120 })).toBe(1);
  });

  test('an error without earlier figures is unknown, stale figures still count', () => {
    expect(spendLevel({ ...base, error: 'bigquery HTTP 403' })).toBe('unknown');
    expect(spendLevel({ ...base, spent: 90, error: 'timeout', stale: true })).toBe('warning');
    expect(spendLevel({ ...base, cap: 0, spent: 5 })).toBe('unknown');
  });

  test('timestamps are shown in Pacific time', () => {
    expect(formatPacific('2026-12-23T02:00:00Z')).toContain('Dec 22');
    expect(formatPacific('2026-12-23T02:00:00Z')).toMatch(/PST/);
    expect(formatPacific(undefined)).toBe('');
  });
});
