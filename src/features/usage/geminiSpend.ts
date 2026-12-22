import type { GeminiProjectSpend } from '@/services/api';

export type SpendLevel = 'ok' | 'warning' | 'capped' | 'unknown';

/** Share of the cap used, 0..1, or null when there is no cap or no figure. */
export function capUsedFraction(project: GeminiProjectSpend): number | null {
  if (project.cap <= 0 || (project.error && !project.stale)) return null;
  return Math.min(Math.max(project.spent / project.cap, 0), 1);
}

export function spendLevel(project: GeminiProjectSpend): SpendLevel {
  const used = capUsedFraction(project);
  if (used === null) return 'unknown';
  if (used >= 1) return 'capped';
  if (used >= 0.8) return 'warning';
  return 'ok';
}

export function formatMoney(value: number, currency = 'USD'): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
}

/** Pacific date and time, the way the team reads every timestamp. */
export function formatPacific(iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}
