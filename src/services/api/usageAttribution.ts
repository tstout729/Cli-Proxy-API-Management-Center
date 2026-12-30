import { apiClient } from './client';

export type UsageGroupBy =
  | 'actor'
  | 'user'
  | 'project'
  | 'business'
  | 'computer'
  | 'client'
  | 'feature'
  | 'provider'
  | 'model'
  | 'account'
  | 'user_agent'
  | 'reasoning_effort'
  | 'status_code'
  | 'endpoint'
  | 'session';

export type UsageSortBy =
  | 'estimated_usd'
  | 'output_tokens'
  | 'total_tokens'
  | 'input_tokens'
  | 'cache_creation_tokens'
  | 'requests'
  | 'failed'
  | 'over_200k';

export interface UsageFilter {
  actor?: string;
  user?: string;
  project?: string;
  business?: string;
  computer?: string;
  client?: string;
  feature?: string;
  provider?: string;
  model?: string;
  account?: string;
  user_agent?: string;
  reasoning_effort?: string;
  status_code?: string;
  endpoint?: string;
  session_id?: string;
  failed?: boolean;
}

export interface UsageRow {
  key: string;
  requests: number;
  failed: number;
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  reasoning_tokens: number;
  estimated_usd: number;
  avg_tokens_per_request: number;
  max_tokens: number;
  requests_over_100k: number;
  requests_over_200k: number;
  overnight_requests: number;
  avg_latency_ms: number;
  cache_hit_rate: number;
  has_cache_split: boolean;
  last_seen: string;
}

export interface UsageSnapshot {
  group_by: UsageGroupBy;
  sort_by: UsageSortBy;
  since: string;
  until: string;
  generated_at: string;
  filters?: UsageFilter;
  total: UsageRow;
  rows: UsageRow[];
}

export interface TimeseriesPoint {
  timestamp: string;
  requests: number;
  failed: number;
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  estimated_usd: number;
  requests_over_200k: number;
}

export interface TimeseriesSeries {
  key: string;
  total: UsageRow;
  points: TimeseriesPoint[];
}

export interface TimeseriesSnapshot {
  bucket: 'hour' | 'day';
  split_by?: UsageGroupBy;
  since: string;
  until: string;
  generated_at: string;
  filters?: UsageFilter;
  points: TimeseriesPoint[];
  series?: TimeseriesSeries[];
}

export interface SessionSummary {
  session_id: string;
  parent_session_id?: string;
  child_sessions: number;
  actor: string;
  user: string;
  project: string;
  feature?: string;
  provider: string;
  model: string;
  account?: string;
  user_agent?: string;
  node_kind?: string;
  requests: number;
  failed: number;
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  reasoning_tokens: number;
  estimated_usd: number;
  max_tokens: number;
  compactions: number;
  forks: number;
  first_seen: string;
  last_seen: string;
}

export interface MatrixCell {
  actor: string;
  provider: string;
  model: string;
  requests: number;
  failed: number;
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  estimated_usd: number;
  share_of_usd: number;
  share_of_output: number;
  avg_tokens_per_request: number;
  requests_over_200k: number;
}

export interface DiagnosticAlert {
  severity: 'critical' | 'warning' | 'info';
  category: string;
  target: string;
  provider?: string;
  model?: string;
  title: string;
  detail: string;
  recommendation: string;
  estimated_usd?: number;
}

export interface UnlabeledKeyInfo {
  client: string;
  requests: number;
  total_tokens: number;
  output_tokens: number;
  estimated_usd: number;
  models: string[];
  last_seen: string;
}

export interface DiagnosticsSummary {
  requests: number;
  failed: number;
  failure_rate: number;
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  reasoning_tokens: number;
  estimated_usd: number;
  cache_hit_rate: number;
  has_cache_split: boolean;
  opus_share_of_claude: number;
  over_200k_share: number;
  overnight_share: number;
  unlabeled_share: number;
  tracked_sessions: number;
  active_actors: number;
  active_models: number;
}

export interface DiagnosticsSnapshot {
  since: string;
  until: string;
  generated_at: string;
  filters?: UsageFilter;
  summary: DiagnosticsSummary;
  alerts: DiagnosticAlert[];
  top_culprits: MatrixCell[];
  top_sessions: SessionSummary[];
  unlabeled_keys: UnlabeledKeyInfo[];
  providers: UsageRow[];
}

export interface UsageEventRecord {
  Timestamp: string;
  User: string;
  Project: string;
  Business: string;
  Computer: string;
  Client: string;
  Feature?: string;
  Provider: string;
  Model: string;
  Account?: string;
  SessionID?: string;
  ParentSessionID?: string;
  NodeKind?: string;
  UserAgent?: string;
  Endpoint?: string;
  ReasoningEffort?: string;
  StatusCode?: number;
  Requests: number;
  TotalTokens: number;
  InputTokens: number;
  OutputTokens: number;
  CacheReadTokens?: number;
  CacheCreationTokens?: number;
  ReasoningTokens?: number;
  LatencyMs: number;
  Failed: boolean;
}

export interface RecentEventsSnapshot {
  generated_at: string;
  filters?: UsageFilter;
  total: number;
  events: UsageEventRecord[];
}

export function buildUsageQueryParams(
  base: Record<string, string | number | undefined>,
  filters?: UsageFilter
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(base)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  if (filters) {
    for (const [key, value] of Object.entries(filters)) {
      if (value === undefined || value === '' || value === false) {
        continue;
      }
      params.set(key, value === true ? 'true' : String(value));
    }
  }
  return params.toString();
}

export const usageAttributionApi = {
  get: (
    groupBy: UsageGroupBy,
    since: string,
    options?: { sortBy?: UsageSortBy; filters?: UsageFilter; limit?: number; until?: string }
  ) => {
    const qs = buildUsageQueryParams(
      {
        group_by: groupBy,
        since,
        sort_by: options?.sortBy,
        limit: options?.limit,
        until: options?.until,
      },
      options?.filters
    );
    return apiClient.get<UsageSnapshot>(`/observability/usage/attribution?${qs}`);
  },

  getTimeseries: (
    since: string,
    options?: {
      bucket?: 'hour' | 'day';
      splitBy?: UsageGroupBy;
      topN?: number;
      filters?: UsageFilter;
      until?: string;
    }
  ) => {
    const qs = buildUsageQueryParams(
      {
        since,
        bucket: options?.bucket,
        split_by: options?.splitBy,
        top_n: options?.topN,
        until: options?.until,
      },
      options?.filters
    );
    return apiClient.get<TimeseriesSnapshot>(`/observability/usage/timeseries?${qs}`);
  },

  getDiagnostics: (since: string, filters?: UsageFilter) => {
    const qs = buildUsageQueryParams({ since }, filters);
    return apiClient.get<DiagnosticsSnapshot>(`/observability/usage/diagnostics?${qs}`);
  },

  getRecent: (options?: { limit?: number; filters?: UsageFilter }) => {
    const qs = buildUsageQueryParams({ limit: options?.limit ?? 50 }, options?.filters);
    return apiClient.get<RecentEventsSnapshot>(`/observability/usage/recent?${qs}`);
  },
};
