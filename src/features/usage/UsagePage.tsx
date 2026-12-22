import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Select';
import { useHeaderRefresh } from '@/hooks/useHeaderRefresh';
import { useAuthStore } from '@/stores';
import { usageAttributionApi, type UsageGroupBy, type UsageSnapshot } from '@/services/api';
import { GeminiSpendCard } from './GeminiSpendCard';
import styles from './UsagePage.module.scss';

const GROUPS: UsageGroupBy[] = ['user', 'project', 'business', 'computer', 'client', 'provider', 'model'];
const SINCE_DAYS = [7, 30, 90] as const;

function sinceFor(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

export function UsagePage() {
  const { t } = useTranslation();
  const connectionStatus = useAuthStore((state) => state.connectionStatus);
  const [groupBy, setGroupBy] = useState<UsageGroupBy>('user');
  const [days, setDays] = useState(30);
  const [snapshot, setSnapshot] = useState<UsageSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (connectionStatus !== 'connected') {
      setSnapshot(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setSnapshot(await usageAttributionApi.get(groupBy, sinceFor(days)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('usage.load_failed'));
    } finally {
      setLoading(false);
    }
  }, [connectionStatus, days, groupBy, t]);

  useHeaderRefresh(load);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>{t('usage.title')}</h1>
          <p className={styles.subtitle}>{t('usage.subtitle')}</p>
        </div>
        <div className={styles.controls}>
          <Select
            value={groupBy}
            onChange={(value) => setGroupBy(value as UsageGroupBy)}
            options={GROUPS.map((value) => ({ value, label: t(`usage.groups.${value}`) }))}
            ariaLabel={t('usage.group_by')}
          />
          <Select
            value={String(days)}
            onChange={(value) => setDays(Number(value))}
            options={SINCE_DAYS.map((value) => ({ value: String(value), label: t('usage.days', { count: value }) }))}
            ariaLabel={t('usage.period')}
          />
        </div>
      </header>

      <GeminiSpendCard />

      {error ? <div className={styles.error}>{error}</div> : null}
      {loading ? <Card><p>{t('common.loading')}</p></Card> : null}
      {!loading && !error && snapshot?.rows.length === 0 ? (
        <Card><EmptyState title={t('usage.empty')} description={t('usage.empty_hint')} /></Card>
      ) : null}
      {!loading && !error && snapshot ? (
        <Card className={styles.card}>
          <div className={styles.summary}>
            <span>{t('usage.requests', { count: snapshot.total.requests })}</span>
            <span>{t('usage.tokens', { count: formatNumber(snapshot.total.total_tokens) })}</span>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t(`usage.groups.${groupBy}`)}</th>
                  <th>{t('usage.requests_header')}</th>
                  <th>{t('usage.tokens_header')}</th>
                  <th>{t('usage.failures_header')}</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.rows.map((row) => (
                  <tr key={row.key}>
                    <td>{row.key}</td>
                    <td>{formatNumber(row.requests)}</td>
                    <td>{formatNumber(row.total_tokens)}</td>
                    <td>{formatNumber(row.failed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

