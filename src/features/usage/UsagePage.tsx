import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Select';
import { useHeaderRefresh } from '@/hooks/useHeaderRefresh';
import { useAuthStore } from '@/stores';
import {
  usageAttributionApi,
  type DiagnosticsSnapshot,
  type RecentEventsSnapshot,
  type TimeseriesSnapshot,
  type UsageFilter,
  type UsageGroupBy,
  type UsageSnapshot,
  type UsageSortBy,
} from '@/services/api/usageAttribution';
import {
  activeFilterChips,
  buildTrendBars,
  drillDownFromRow,
  eventActor,
  formatCompactNumber,
  formatDurationMs,
  formatExactNumber,
  formatPercent,
  formatShortTimestamp,
  formatUSD,
  shortSessionId,
  sinceIsoForPeriod,
  type TrendMetric,
  type UsagePeriodKey,
} from './usageFormatting';
import styles from './UsagePage.module.scss';

const GROUPS: UsageGroupBy[] = [
  'actor',
  'user',
  'project',
  'business',
  'feature',
  'model',
  'provider',
  'account',
  'client',
  'user_agent',
  'reasoning_effort',
  'status_code',
  'endpoint',
  'session',
];

const SORTS: UsageSortBy[] = [
  'estimated_usd',
  'output_tokens',
  'total_tokens',
  'requests',
  'over_200k',
  'cache_creation_tokens',
  'failed',
];

const PERIODS: UsagePeriodKey[] = ['24h', '7d', '30d', '90d'];

type DiagnosticTab = 'breakdown' | 'culprits' | 'sessions' | 'recent';

export function UsagePage() {
  const { t } = useTranslation();
  const connectionStatus = useAuthStore((state) => state.connectionStatus);

  const [period, setPeriod] = useState<UsagePeriodKey>('7d');
  const [groupBy, setGroupBy] = useState<UsageGroupBy>('actor');
  const [sortBy, setSortBy] = useState<UsageSortBy>('estimated_usd');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('estimated_usd');
  const [activeTab, setActiveTab] = useState<DiagnosticTab>('breakdown');
  const [filters, setFilters] = useState<UsageFilter>({});

  const [snapshot, setSnapshot] = useState<UsageSnapshot | null>(null);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsSnapshot | null>(null);
  const [timeseries, setTimeseries] = useState<TimeseriesSnapshot | null>(null);
  const [recent, setRecent] = useState<RecentEventsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    if (connectionStatus !== 'connected') {
      setSnapshot(null);
      setDiagnostics(null);
      setTimeseries(null);
      setRecent(null);
      setLoading(false);
      return;
    }
    const seq = ++requestSeq.current;
    setLoading(true);
    setError('');
    const since = sinceIsoForPeriod(period);
    const bucket: 'hour' | 'day' = period === '24h' ? 'hour' : 'day';

    try {
      const [attrRes, diagRes, tsRes, recentRes] = await Promise.all([
        usageAttributionApi.get(groupBy, since, { sortBy, filters, limit: 100 }),
        usageAttributionApi.getDiagnostics(since, filters),
        usageAttributionApi.getTimeseries(since, { bucket, filters }),
        usageAttributionApi.getRecent({ limit: 50, filters }),
      ]);
      if (seq !== requestSeq.current) return;
      setSnapshot(attrRes);
      setDiagnostics(diagRes);
      setTimeseries(tsRes);
      setRecent(recentRes);
    } catch (err: unknown) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : t('usage.load_failed'));
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
      }
    }
  }, [connectionStatus, filters, groupBy, period, sortBy, t]);

  useHeaderRefresh(load);
  useEffect(() => {
    void load();
  }, [load]);

  const providerChoices = useMemo(() => {
    const names = new Set<string>(['claude', 'codex', 'antigravity']);
    for (const p of diagnostics?.providers ?? []) {
      if (p.key) names.add(p.key);
    }
    return Array.from(names);
  }, [diagnostics]);

  const filterChips = useMemo(() => activeFilterChips(filters), [filters]);

  const trendBars = useMemo(
    () => buildTrendBars(timeseries?.points ?? [], timeseries?.bucket ?? 'day', trendMetric),
    [timeseries, trendMetric]
  );

  const removeFilter = useCallback((key: keyof UsageFilter) => {
    setFilters((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const clearAllFilters = useCallback(() => {
    setFilters({});
  }, []);

  const handleRowDrillDown = useCallback(
    (key: string) => {
      if (!key || key === 'unattributed' || key === 'unknown' || key === 'untagged') return;
      const { filters: nextFilters, nextGroupBy } = drillDownFromRow(groupBy, key, filters);
      setFilters(nextFilters);
      setGroupBy(nextGroupBy);
    },
    [filters, groupBy]
  );

  const handleAlertDrillDown = useCallback((target: string, category: string, provider?: string) => {
    if (category === 'unlabeled_key') {
      setFilters({ client: target });
      setGroupBy('model');
      setActiveTab('breakdown');
      return;
    }
    if (category === 'opus_concentration') {
      setFilters({ provider: provider || 'claude' });
      setGroupBy('model');
      setActiveTab('breakdown');
      return;
    }
    setFilters({ actor: target, ...(provider ? { provider } : {}) });
    setGroupBy('model');
    setActiveTab('breakdown');
  }, []);

  const summary = diagnostics?.summary;
  const alerts = diagnostics?.alerts ?? [];
  const culprits = diagnostics?.top_culprits ?? [];
  const sessions = diagnostics?.top_sessions ?? [];
  const unlabeledKeys = diagnostics?.unlabeled_keys ?? [];
  const recentEvents = recent?.events ?? [];

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>{t('usage.title')}</h1>
          <p className={styles.subtitle}>{t('usage.subtitle')}</p>
        </div>
        <div className={styles.controls}>
          <div className={styles.pillGroup} role="group" aria-label={t('usage.period')}>
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                className={period === p ? styles.pillActive : styles.pill}
                onClick={() => setPeriod(p)}
              >
                {t(`usage.periods.${p}`)}
              </button>
            ))}
          </div>
          <div className={styles.pillGroup} role="group" aria-label={t('usage.groups.provider')}>
            <button
              type="button"
              className={!filters.provider ? styles.pillActive : styles.pill}
              onClick={() => removeFilter('provider')}
            >
              {t('usage.all_providers')}
            </button>
            {providerChoices.map((prov) => (
              <button
                key={prov}
                type="button"
                className={filters.provider === prov ? styles.pillActive : styles.pill}
                onClick={() => setFilters((prev) => ({ ...prev, provider: prov }))}
              >
                {prov}
              </button>
            ))}
          </div>
        </div>
      </header>

      {filterChips.length > 0 ? (
        <div className={styles.filterBar}>
          <span className={styles.filterLabel}>{t('usage.active_filters')}</span>
          {filterChips.map((chip) => (
            <button
              key={`${chip.key}-${chip.value}`}
              type="button"
              className={styles.filterChip}
              onClick={() => removeFilter(chip.key)}
            >
              <span>
                {chip.key}: {chip.value}
              </span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" className={styles.clearFilters} onClick={clearAllFilters}>
            {t('usage.clear_filters')}
          </button>
        </div>
      ) : null}

      {error ? <div className={styles.error}>{error}</div> : null}

      {loading && !diagnostics ? (
        <Card>
          <p>{t('common.loading')}</p>
        </Card>
      ) : null}

      {!loading && !error && summary && summary.requests === 0 ? (
        <Card>
          <EmptyState title={t('usage.empty')} description={t('usage.empty_hint')} />
        </Card>
      ) : null}

      {summary && summary.requests > 0 ? (
        <>
          <section className={styles.kpiGrid} aria-label={t('usage.summary_label')}>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiLabel}>{t('usage.kpi.est_usd')}</div>
              <div className={styles.kpiValue}>{formatUSD(summary.estimated_usd)}</div>
              <div className={styles.kpiHint}>
                {summary.opus_share_of_claude > 0
                  ? t('usage.kpi.opus_share', { pct: formatPercent(summary.opus_share_of_claude) })
                  : t('usage.kpi.api_equiv_hint')}
              </div>
            </Card>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiLabel}>{t('usage.kpi.output_tokens')}</div>
              <div className={styles.kpiValue}>{formatCompactNumber(summary.output_tokens)}</div>
              <div className={styles.kpiHint}>
                {t('usage.requests', { count: summary.requests })} ·{' '}
                {formatCompactNumber(summary.total_tokens)} {t('usage.total_short')}
              </div>
            </Card>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiLabel}>{t('usage.kpi.cache_hit')}</div>
              <div className={styles.kpiValue}>
                {summary.has_cache_split ? formatPercent(summary.cache_hit_rate) : '—'}
              </div>
              <div className={styles.kpiHint}>
                {summary.has_cache_split
                  ? `${formatCompactNumber(summary.cache_read_tokens)} R / ${formatCompactNumber(summary.cache_creation_tokens)} W`
                  : t('usage.kpi.cache_pending')}
              </div>
            </Card>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiLabel}>{t('usage.kpi.over_200k')}</div>
              <div className={styles.kpiValue}>{formatPercent(summary.over_200k_share)}</div>
              <div className={styles.kpiHint}>
                {t('usage.kpi.overnight_share', { pct: formatPercent(summary.overnight_share) })}
              </div>
            </Card>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiLabel}>{t('usage.kpi.failure_rate')}</div>
              <div className={styles.kpiValue}>{formatPercent(summary.failure_rate)}</div>
              <div className={styles.kpiHint}>
                {formatExactNumber(summary.failed)} {t('usage.failures_short')}
              </div>
            </Card>
            <Card className={styles.kpiCard}>
              <div className={styles.kpiLabel}>{t('usage.kpi.tracked_sessions')}</div>
              <div className={styles.kpiValue}>{formatExactNumber(summary.tracked_sessions)}</div>
              <div className={styles.kpiHint}>
                {summary.active_actors} {t('usage.actors_short')} · {summary.active_models}{' '}
                {t('usage.models_short')}
              </div>
            </Card>
          </section>

          {alerts.length > 0 ? (
            <Card className={styles.alertsCard}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>{t('usage.alerts_title')}</h2>
                <span className={styles.sectionCount}>{alerts.length}</span>
              </div>
              <div className={styles.alertsList}>
                {alerts.map((alert, idx) => (
                  <div
                    key={`${alert.category}-${alert.target}-${idx}`}
                    className={`${styles.alertItem} ${styles[`severity_${alert.severity}`]}`}
                  >
                    <div className={styles.alertBody}>
                      <div className={styles.alertTitleRow}>
                        <span className={styles.severityBadge}>{alert.severity}</span>
                        <strong>{alert.title}</strong>
                      </div>
                      <p className={styles.alertDetail}>{alert.detail}</p>
                      <p className={styles.alertRec}>{alert.recommendation}</p>
                    </div>
                    <button
                      type="button"
                      className={styles.drillButton}
                      onClick={() =>
                        handleAlertDrillDown(alert.target, alert.category, alert.provider)
                      }
                    >
                      {t('usage.drill_down')}
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {trendBars.length > 0 ? (
            <Card className={styles.chartCard}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>{t('usage.trend_title')}</h2>
                <div className={styles.pillGroup}>
                  {(['estimated_usd', 'output_tokens', 'requests'] as TrendMetric[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={trendMetric === m ? styles.pillActive : styles.pill}
                      onClick={() => setTrendMetric(m)}
                    >
                      {t(`usage.sorts.${m}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.chartBars}>
                {trendBars.map((bar) => (
                  <div
                    key={bar.timestamp}
                    className={styles.chartCol}
                    title={`${bar.label}: ${formatUSD(bar.estimatedUsd)} · ${formatCompactNumber(bar.outputTokens)} out · ${formatExactNumber(bar.requests)} reqs`}
                  >
                    <div className={styles.chartTrack}>
                      <div
                        className={styles.chartFill}
                        style={{ height: `${bar.heightPct}%` }}
                      />
                    </div>
                    <span className={styles.chartLabel}>{bar.label}</span>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <Card className={styles.card}>
            <div className={styles.tabsHeader}>
              <div className={styles.tabGroup} role="tablist">
                {(['breakdown', 'culprits', 'sessions', 'recent'] as DiagnosticTab[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab}
                    className={activeTab === tab ? styles.tabActive : styles.tab}
                    onClick={() => setActiveTab(tab)}
                  >
                    {t(`usage.tabs.${tab}`)}
                  </button>
                ))}
              </div>
              {activeTab === 'breakdown' ? (
                <div className={styles.selectControls}>
                  <Select
                    value={groupBy}
                    onChange={(value) => setGroupBy(value as UsageGroupBy)}
                    options={GROUPS.map((value) => ({
                      value,
                      label: t(`usage.groups.${value}`),
                    }))}
                    ariaLabel={t('usage.group_by')}
                  />
                  <Select
                    value={sortBy}
                    onChange={(value) => setSortBy(value as UsageSortBy)}
                    options={SORTS.map((value) => ({
                      value,
                      label: t(`usage.sorts.${value}`),
                    }))}
                    ariaLabel={t('usage.sort_by')}
                  />
                </div>
              ) : null}
            </div>

            {activeTab === 'breakdown' && snapshot ? (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>{t(`usage.groups.${groupBy}`)}</th>
                      <th className={styles.num}>{t('usage.est_usd_header')}</th>
                      <th className={styles.num}>{t('usage.requests_header')}</th>
                      <th className={styles.num}>{t('usage.output_header')}</th>
                      <th className={styles.num}>{t('usage.tokens_header')}</th>
                      <th className={styles.num}>{t('usage.avg_req_header')}</th>
                      <th className={styles.num}>{t('usage.cache_header')}</th>
                      <th className={styles.num}>{t('usage.over_200k_header')}</th>
                      <th className={styles.num}>{t('usage.failures_header')}</th>
                      <th>{t('usage.last_seen_header')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.rows.map((row) => (
                      <tr
                        key={row.key}
                        className={styles.clickableRow}
                        onClick={() => handleRowDrillDown(row.key)}
                      >
                        <td className={styles.keyCell}>{row.key}</td>
                        <td className={styles.numStrong}>{formatUSD(row.estimated_usd)}</td>
                        <td className={styles.num}>{formatExactNumber(row.requests)}</td>
                        <td className={styles.num}>{formatCompactNumber(row.output_tokens)}</td>
                        <td className={styles.num}>{formatCompactNumber(row.total_tokens)}</td>
                        <td className={styles.num}>
                          {formatCompactNumber(row.avg_tokens_per_request)}
                        </td>
                        <td className={styles.num}>
                          {row.has_cache_split ? formatPercent(row.cache_hit_rate) : '—'}
                        </td>
                        <td className={styles.num}>
                          {row.requests_over_200k > 0
                            ? formatExactNumber(row.requests_over_200k)
                            : '—'}
                        </td>
                        <td className={styles.num}>
                          {row.failed > 0 ? formatExactNumber(row.failed) : '0'}
                        </td>
                        <td className={styles.muted}>{formatShortTimestamp(row.last_seen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {activeTab === 'culprits' ? (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>{t('usage.groups.actor')}</th>
                      <th>{t('usage.groups.provider')}</th>
                      <th>{t('usage.groups.model')}</th>
                      <th className={styles.num}>{t('usage.est_usd_header')}</th>
                      <th className={styles.num}>{t('usage.share_header')}</th>
                      <th className={styles.num}>{t('usage.requests_header')}</th>
                      <th className={styles.num}>{t('usage.output_header')}</th>
                      <th className={styles.num}>{t('usage.avg_req_header')}</th>
                      <th className={styles.num}>{t('usage.over_200k_header')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {culprits.map((c) => (
                      <tr
                        key={`${c.actor}-${c.provider}-${c.model}`}
                        className={styles.clickableRow}
                        onClick={() => {
                          setFilters({ actor: c.actor, provider: c.provider, model: c.model });
                          setActiveTab('sessions');
                        }}
                      >
                        <td className={styles.keyCell}>{c.actor}</td>
                        <td>{c.provider}</td>
                        <td className={styles.mono}>{c.model}</td>
                        <td className={styles.numStrong}>{formatUSD(c.estimated_usd)}</td>
                        <td className={styles.num}>{formatPercent(c.share_of_usd)}</td>
                        <td className={styles.num}>{formatExactNumber(c.requests)}</td>
                        <td className={styles.num}>{formatCompactNumber(c.output_tokens)}</td>
                        <td className={styles.num}>
                          {formatCompactNumber(c.avg_tokens_per_request)}
                        </td>
                        <td className={styles.num}>
                          {c.requests_over_200k > 0 ? formatExactNumber(c.requests_over_200k) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {activeTab === 'sessions' ? (
              sessions.length === 0 ? (
                <div className={styles.tabEmpty}>{t('usage.no_sessions')}</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>{t('usage.groups.session')}</th>
                        <th>{t('usage.groups.actor')}</th>
                        <th>{t('usage.groups.model')}</th>
                        <th>{t('usage.groups.user_agent')}</th>
                        <th className={styles.num}>{t('usage.est_usd_header')}</th>
                        <th className={styles.num}>{t('usage.requests_header')}</th>
                        <th className={styles.num}>{t('usage.output_header')}</th>
                        <th className={styles.num}>{t('usage.max_ctx_header')}</th>
                        <th>{t('usage.last_seen_header')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.map((s) => (
                        <tr
                          key={s.session_id}
                          className={styles.clickableRow}
                          onClick={() => {
                            setFilters((prev) => ({ ...prev, session_id: s.session_id }));
                            setActiveTab('recent');
                          }}
                        >
                          <td className={styles.mono} title={s.session_id}>
                            {shortSessionId(s.session_id)}
                            {s.child_sessions > 0 ? (
                              <span className={styles.subBadge}>+{s.child_sessions}</span>
                            ) : null}
                          </td>
                          <td className={styles.keyCell}>
                            {s.actor}
                            {s.feature && s.feature !== 'untagged' ? ` / ${s.feature}` : ''}
                          </td>
                          <td className={styles.mono}>{s.model}</td>
                          <td className={styles.muted}>{s.user_agent || '—'}</td>
                          <td className={styles.numStrong}>{formatUSD(s.estimated_usd)}</td>
                          <td className={styles.num}>{formatExactNumber(s.requests)}</td>
                          <td className={styles.num}>{formatCompactNumber(s.output_tokens)}</td>
                          <td className={styles.num}>{formatCompactNumber(s.max_tokens)}</td>
                          <td className={styles.muted}>{formatShortTimestamp(s.last_seen)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}

            {activeTab === 'recent' ? (
              recentEvents.length === 0 ? (
                <div className={styles.tabEmpty}>{t('usage.no_recent')}</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>{t('usage.time_header')}</th>
                        <th>{t('usage.groups.actor')}</th>
                        <th>{t('usage.groups.model')}</th>
                        <th>{t('usage.groups.account')}</th>
                        <th>{t('usage.groups.user_agent')}</th>
                        <th className={styles.num}>{t('usage.input_header')}</th>
                        <th className={styles.num}>{t('usage.cache_rw_header')}</th>
                        <th className={styles.num}>{t('usage.output_header')}</th>
                        <th className={styles.num}>{t('usage.latency_header')}</th>
                        <th>{t('usage.groups.status_code')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentEvents.map((ev, i) => (
                        <tr key={`${ev.Timestamp}-${ev.SessionID || i}-${i}`}>
                          <td className={styles.muted}>{formatShortTimestamp(ev.Timestamp)}</td>
                          <td className={styles.keyCell}>
                            {eventActor(ev)}
                            {ev.Feature ? ` / ${ev.Feature}` : ''}
                          </td>
                          <td className={styles.mono}>{ev.Model}</td>
                          <td className={styles.muted}>{ev.Account || '—'}</td>
                          <td className={styles.muted}>{ev.UserAgent || '—'}</td>
                          <td className={styles.num}>{formatCompactNumber(ev.InputTokens)}</td>
                          <td className={styles.num}>
                            {ev.CacheReadTokens || ev.CacheCreationTokens
                              ? `${formatCompactNumber(ev.CacheReadTokens || 0)} / ${formatCompactNumber(ev.CacheCreationTokens || 0)}`
                              : '—'}
                          </td>
                          <td className={styles.num}>{formatCompactNumber(ev.OutputTokens)}</td>
                          <td className={styles.num}>{formatDurationMs(ev.LatencyMs)}</td>
                          <td className={ev.Failed ? styles.failText : styles.muted}>
                            {ev.StatusCode || (ev.Failed ? 'ERR' : 'OK')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}
          </Card>

          {unlabeledKeys.length > 0 ? (
            <Card className={styles.unlabeledCard}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>{t('usage.unlabeled_title')}</h2>
                <span className={styles.sectionCount}>{unlabeledKeys.length}</span>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>{t('usage.groups.client')}</th>
                      <th className={styles.num}>{t('usage.est_usd_header')}</th>
                      <th className={styles.num}>{t('usage.requests_header')}</th>
                      <th className={styles.num}>{t('usage.output_header')}</th>
                      <th>{t('usage.models_header')}</th>
                      <th>{t('usage.last_seen_header')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unlabeledKeys.map((u) => (
                      <tr
                        key={u.client}
                        className={styles.clickableRow}
                        onClick={() => {
                          setFilters({ client: u.client });
                          setGroupBy('model');
                          setActiveTab('breakdown');
                        }}
                      >
                        <td className={styles.mono}>{u.client}</td>
                        <td className={styles.numStrong}>{formatUSD(u.estimated_usd)}</td>
                        <td className={styles.num}>{formatExactNumber(u.requests)}</td>
                        <td className={styles.num}>{formatCompactNumber(u.output_tokens)}</td>
                        <td className={styles.muted}>{u.models.join(', ')}</td>
                        <td className={styles.muted}>{formatShortTimestamp(u.last_seen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
