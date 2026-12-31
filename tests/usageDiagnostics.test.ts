import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import i18n from '../src/i18n/index';
import { buildUsageQueryParams } from '../src/services/api/usageAttribution';
import {
  activeFilterChips,
  buildTrendBars,
  drillDownFromRow,
  formatCompactNumber,
  formatPercent,
  formatUSD,
  sinceIsoForPeriod,
} from '../src/features/usage/usageFormatting';
import { UsagePage } from '../src/features/usage/UsagePage';

describe('usage diagnostics helpers', () => {
  test('formats compact tokens, USD, and percentages cleanly', () => {
    expect(formatCompactNumber(1_520_000_000)).toBe('1.52B');
    expect(formatCompactNumber(24_500_000)).toBe('24.5M');
    expect(formatCompactNumber(18_400)).toBe('18.4k');
    expect(formatUSD(2540)).toBe('$2,540');
    expect(formatUSD(42.34)).toBe('$42.3');
    expect(formatUSD(1.234)).toBe('$1.23');
    expect(formatPercent(0.846)).toBe('85%');
    expect(formatPercent(0.042)).toBe('4.2%');
  });

  test('serializes attribution query parameters and omits empty filters', () => {
    const qs = buildUsageQueryParams(
      { group_by: 'actor', sort_by: 'estimated_usd', limit: 100 },
      { provider: 'claude', actor: 'staykit', model: '', failed: false }
    );
    expect(qs).toContain('group_by=actor');
    expect(qs).toContain('sort_by=estimated_usd');
    expect(qs).toContain('provider=claude');
    expect(qs).toContain('actor=staykit');
    expect(qs).not.toContain('model=');
    expect(qs).not.toContain('failed=');
  });

  test('drills down from actor to model and builds active filter chips', () => {
    const { filters, nextGroupBy } = drillDownFromRow('actor', 'staykit', { provider: 'claude' });
    expect(filters).toEqual({ provider: 'claude', actor: 'staykit' });
    expect(nextGroupBy).toBe('model');
    expect(activeFilterChips(filters)).toEqual([
      { key: 'provider', value: 'claude' },
      { key: 'actor', value: 'staykit' },
    ]);
  });

  test('computes trend bar heights proportionally', () => {
    const bars = buildTrendBars(
      [
        {
          timestamp: '2026-12-28T00:00:00Z',
          requests: 100,
          failed: 0,
          total_tokens: 1000,
          input_tokens: 100,
          output_tokens: 500,
          cache_read_tokens: 400,
          cache_creation_tokens: 0,
          estimated_usd: 50,
          requests_over_200k: 0,
        },
        {
          timestamp: '2026-12-29T00:00:00Z',
          requests: 200,
          failed: 0,
          total_tokens: 2000,
          input_tokens: 200,
          output_tokens: 1000,
          cache_read_tokens: 800,
          cache_creation_tokens: 0,
          estimated_usd: 100,
          requests_over_200k: 0,
        },
      ],
      'day',
      'estimated_usd'
    );
    expect(bars.length).toBe(2);
    expect(bars[0].heightPct).toBe(50);
    expect(bars[1].heightPct).toBe(100);
  });

  test('computes period lookbacks and renders UsagePage markup cleanly', async () => {
    await i18n.changeLanguage('en');
    const now = Date.parse('2026-12-30T15:00:00Z');
    expect(sinceIsoForPeriod('24h', now)).toBe('2026-12-29T15:00:00.000Z');
    const html = renderToStaticMarkup(createElement(UsagePage));
    expect(html).toContain('Usage attribution &amp; diagnostics');
    expect(html).toContain('24h');
    expect(html).toContain('7d');
    expect(html).toContain('claude');
    expect(html).toContain('codex');
  });
});
