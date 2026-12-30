import type {
  TimeseriesPoint,
  UsageEventRecord,
  UsageFilter,
  UsageGroupBy,
} from '@/services/api/usageAttribution';

export type UsagePeriodKey = '24h' | '7d' | '30d' | '90d';
export type TrendMetric = 'estimated_usd' | 'output_tokens' | 'requests';

export const PERIOD_HOURS: Record<UsagePeriodKey, number> = {
  '24h': 24,
  '7d': 24 * 7,
  '30d': 24 * 30,
  '90d': 24 * 90,
};

export function sinceIsoForPeriod(period: UsagePeriodKey, nowMs = Date.now()): string {
  return new Date(nowMs - PERIOD_HOURS[period] * 60 * 60 * 1000).toISOString();
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return new Intl.NumberFormat().format(Math.round(value));
}

export function formatExactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat().format(Math.round(value));
}

export function formatUSD(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  if (value >= 1000) {
    return `$${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value)}`;
  }
  if (value >= 10) {
    return `$${value.toFixed(1)}`;
  }
  return `$${value.toFixed(2)}`;
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '0%';
  const pct = ratio * 100;
  return pct >= 10 ? `${pct.toFixed(0)}%` : `${pct.toFixed(1)}%`;
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms)}ms`;
}

export function formatShortTimestamp(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatBucketLabel(iso: string, bucket: 'hour' | 'day'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (bucket === 'hour') {
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function shortSessionId(id: string): string {
  if (!id) return '—';
  return id.length > 14 ? `${id.slice(0, 12)}…` : id;
}

export function eventActor(ev: UsageEventRecord): string {
  if (ev.User && ev.User !== 'unattributed') return ev.User;
  if (ev.Project && ev.Project !== 'unattributed') return ev.Project;
  return ev.Client || 'unattributed';
}

export interface TrendBar {
  timestamp: string;
  label: string;
  value: number;
  heightPct: number;
  requests: number;
  estimatedUsd: number;
  outputTokens: number;
}

export function buildTrendBars(
  points: TimeseriesPoint[],
  bucket: 'hour' | 'day',
  metric: TrendMetric
): TrendBar[] {
  if (!points.length) return [];
  const maxVal = points.reduce((max, pt) => Math.max(max, pt[metric] || 0), 0);
  return points.map((pt) => {
    const val = pt[metric] || 0;
    const heightPct = maxVal > 0 ? Math.max(4, Math.round((val / maxVal) * 100)) : 0;
    return {
      timestamp: pt.timestamp,
      label: formatBucketLabel(pt.timestamp, bucket),
      value: val,
      heightPct,
      requests: pt.requests,
      estimatedUsd: pt.estimated_usd,
      outputTokens: pt.output_tokens,
    };
  });
}

export function drillDownFromRow(
  groupBy: UsageGroupBy,
  key: string,
  currentFilters: UsageFilter
): { filters: UsageFilter; nextGroupBy: UsageGroupBy } {
  const next: UsageFilter = { ...currentFilters };
  switch (groupBy) {
    case 'actor':
      next.actor = key;
      return { filters: next, nextGroupBy: 'model' };
    case 'user':
      next.user = key;
      return { filters: next, nextGroupBy: 'model' };
    case 'project':
      next.project = key;
      return { filters: next, nextGroupBy: 'model' };
    case 'business':
      next.business = key;
      return { filters: next, nextGroupBy: 'actor' };
    case 'client':
      next.client = key;
      return { filters: next, nextGroupBy: 'model' };
    case 'feature':
      next.feature = key;
      return { filters: next, nextGroupBy: 'model' };
    case 'provider':
      next.provider = key;
      return { filters: next, nextGroupBy: 'actor' };
    case 'model':
      next.model = key;
      return { filters: next, nextGroupBy: 'actor' };
    case 'account':
      next.account = key;
      return { filters: next, nextGroupBy: 'actor' };
    case 'user_agent':
      next.user_agent = key;
      return { filters: next, nextGroupBy: 'actor' };
    case 'reasoning_effort':
      next.reasoning_effort = key;
      return { filters: next, nextGroupBy: 'actor' };
    case 'status_code':
      next.status_code = key;
      return { filters: next, nextGroupBy: 'actor' };
    case 'endpoint':
      next.endpoint = key;
      return { filters: next, nextGroupBy: 'actor' };
    case 'session':
      next.session_id = key;
      return { filters: next, nextGroupBy: 'model' };
    default:
      return { filters: next, nextGroupBy: groupBy };
  }
}

export function activeFilterChips(filters: UsageFilter): Array<{ key: keyof UsageFilter; value: string }> {
  const chips: Array<{ key: keyof UsageFilter; value: string }> = [];
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === '' || v === false) continue;
    chips.push({ key: k as keyof UsageFilter, value: v === true ? 'failed' : String(v) });
  }
  return chips;
}
