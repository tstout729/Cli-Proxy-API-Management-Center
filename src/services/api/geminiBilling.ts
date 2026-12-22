import { apiClient } from './client';

export interface GeminiProjectSpend {
  project_id: string;
  label?: string;
  /** Google's cost this month before credits, the figure the cap is set against. */
  spent: number;
  credits: number;
  cap: number;
  left?: number;
  currency?: string;
  /** Newest export time Google has loaded for the project. */
  data_through?: string;
  /** The last refresh failed and these are the previous figures. */
  stale?: boolean;
  error?: string;
}

export interface GeminiBillingSnapshot {
  enabled: boolean;
  month?: string;
  checked_at?: string;
  projects: GeminiProjectSpend[];
}

export const geminiBillingApi = {
  get: () => apiClient.get<GeminiBillingSnapshot>('/observability/usage/gemini-billing'),
};
