import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { useHeaderRefresh } from '@/hooks/useHeaderRefresh';
import { useAuthStore } from '@/stores';
import { geminiBillingApi, type GeminiBillingSnapshot } from '@/services/api';
import { capUsedFraction, formatMoney, formatPacific, spendLevel } from './geminiSpend';
import styles from './UsagePage.module.scss';

export function GeminiSpendCard() {
  const { t } = useTranslation();
  const connectionStatus = useAuthStore((state) => state.connectionStatus);
  const [snapshot, setSnapshot] = useState<GeminiBillingSnapshot | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (connectionStatus !== 'connected') return;
    setError('');
    try {
      setSnapshot(await geminiBillingApi.get());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('usage.gemini.load_failed'));
    }
  }, [connectionStatus, t]);

  useHeaderRefresh(load);
  useEffect(() => {
    void load();
  }, [load]);

  if (!snapshot && !error) return null;

  return (
    <Card className={styles.card}>
      <div className={styles.summary}>
        <strong className={styles.cardTitle}>{t('usage.gemini.title')}</strong>
        <span>{t('usage.gemini.subtitle')}</span>
      </div>
      {error ? <div className={styles.gemini}><div className={styles.error}>{error}</div></div> : null}
      {snapshot && !snapshot.enabled ? (
        <p className={styles.gemini}>{t('usage.gemini.not_configured')}</p>
      ) : null}
      {snapshot?.enabled ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{t('usage.gemini.project')}</th>
                <th>{t('usage.gemini.spent')}</th>
                <th>{t('usage.gemini.left')}</th>
                <th>{t('usage.gemini.updated')}</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.projects.map((project) => {
                const used = capUsedFraction(project);
                const level = spendLevel(project);
                const currency = project.currency || 'USD';
                const hasFigures = !project.error || project.stale;
                return (
                  <tr key={project.project_id}>
                    <td>
                      <div>{project.label || project.project_id}</div>
                      {project.label ? <div className={styles.muted}>{project.project_id}</div> : null}
                    </td>
                    <td>
                      {hasFigures ? (
                        <>
                          <div>
                            {t('usage.gemini.spent_of_cap', {
                              spent: formatMoney(project.spent, currency),
                              cap: formatMoney(project.cap, currency),
                            })}
                          </div>
                          {used !== null ? (
                            <div
                              className={styles.meter}
                              role="meter"
                              aria-valuemin={0}
                              aria-valuemax={project.cap}
                              aria-valuenow={project.spent}
                              aria-label={t('usage.gemini.meter_label', { project: project.label || project.project_id })}
                            >
                              <div className={`${styles.meterFill} ${styles[`level_${level}`]}`} style={{ width: `${used * 100}%` }} />
                            </div>
                          ) : null}
                          {project.credits > 0 ? (
                            <div className={styles.muted}>
                              {t('usage.gemini.credits', { amount: formatMoney(project.credits, currency) })}
                            </div>
                          ) : null}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={level === 'capped' ? styles.capped : undefined}>
                      {hasFigures && project.left !== undefined
                        ? level === 'capped'
                          ? t('usage.gemini.capped')
                          : formatMoney(project.left, currency)
                        : '—'}
                    </td>
                    <td>
                      <div>{formatPacific(project.data_through) || t('usage.gemini.no_data_yet')}</div>
                      {project.error ? (
                        <div className={styles.errorText}>
                          {project.stale ? t('usage.gemini.stale', { error: project.error }) : project.error}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className={styles.footnote}>
            {t('usage.gemini.footnote', { checked: formatPacific(snapshot.checked_at) })}
          </p>
        </div>
      ) : null}
    </Card>
  );
}
