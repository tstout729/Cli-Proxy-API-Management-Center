import { apiClient } from './client';

export type UsageGroupBy =
  | 'user'
  | 'project'
  | 'business'
  | 'computer'
  | 'client'
  | 'provider'
  | 'model';

export interface UsageRow {
  key: string;
  requests: number;
  failed: number;
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  last_seen: string;
}

export interface UsageSnapshot {
  group_by: UsageGroupBy;
  since: string;
  generated_at: string;
  total: UsageRow;
  rows: UsageRow[];
}

export const usageAttributionApi = {
  get: (groupBy: UsageGroupBy, since: string) =>
    apiClient.get<UsageSnapshot>(
      `/observability/usage/attribution?group_by=${encodeURIComponent(groupBy)}&since=${encodeURIComponent(since)}`
    ),
};

