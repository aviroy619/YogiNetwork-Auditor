import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AuditCategory, AuditReport } from '@yoginetwork/contracts';
import { DEFAULT_PERFORMANCE_CONFIG } from '@yoginetwork/rules-performance';
import { buildExportFiles } from '../report/export.js';
import {
  CHIPS, TIERS, TIER_FILTERS, TIER_LABELS, TIER_SHORT, affectedTotal, buildIssueGroups, chipIsClean, detailRows,
  filterGroups, fixText, groupPassed, highlightTargets, imageTiles, passedChecks, passedCount, tierCounts,
  type Chip, type IssueGroup, type TierFilter,
} from '../report/issue-groups.js';
import { highlightInPage } from '../audit/highlight.js';
import {
  RUN_AUDIT_MESSAGE, isAuditResponse, isAuditableUrl, sanitizeErrorMessage, type LabLoad, type PageDiscovery,
} from '../shared/messages.js';
import { explainAuditError, UTM_SOURCE } from '../shared/browser.js';
import { runPageSpeed, type LighthouseCategory, type LighthouseResult, type Strategy } from './psi.js';
import { Icon, type IconName } from './icons.js';

export const TOTAL_CHECKS = 146;
const LAST_AUDIT_KEY = 'lastAudit';

type Screen = 'start' | 'auditing' | 'results' | 'pagespeed' | 'blocked';
interface ActiveTab { id: number; url: string; }
interface CompletedAudit {
  report: AuditReport;
  lab: LabLoad | null;
  discovery: PageDiscovery | null;
  cacheHeadersUnavailable: number;
}
interface StoredAudit extends CompletedAudit { url: string; }

export const AREAS: readonly { id: string; label: string; icon: IconName; categories: AuditCategory[] }[] = [
  { id: 'local', label: 'Local SEO & business info', icon: 'map-pin', categories: ['local-seo'] },
  { id: 'technical', label: 'Technical SEO', icon: 'search', categories: ['technical-seo', 'conversion'] },
  { id: 'schema', label: 'Structured data', icon: 'code', categories: ['structured-data'] },
  { id: 'performance', label: 'Performance', icon: 'activity', categories: ['performance'] },
  { id: 'accessibility', label: 'Accessibility', icon: 'accessibility', categories: ['accessibility'] },
  { id: 'analytics', label: 'Analytics & tracking', icon: 'chart-line', categories: ['analytics'] },
];

const HOME_LINK = `https://yoginetwork.in/?utm_source=${UTM_SOURCE}&utm_medium=referral&utm_campaign=local-business-auditor`;

function hostnameOf(url: string | undefined): string {
  if (!url) return '';
  try { return new URL(url).hostname; } catch { return url; }
}

export function formatAuditTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === now.toDateString() ? time : `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${time}`;
}

function save(content: string, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const plural = (count: number, one: string, many: string): string => `${count.toLocaleString()} ${count === 1 ? one : many}`;

// ---------- PageSpeed state (shared by the Results card and the PageSpeed screen) ----------

interface PageSpeedState {
  strategy: Strategy;
  setStrategy: (strategy: Strategy) => void;
  busy: boolean;
  error: string;
  status: string;
  credits: number | null;
  result: LighthouseResult | null;
  results: Record<Strategy, LighthouseResult | null>;
  errors: Record<Strategy, string>;
  statuses: Record<Strategy, string>;
  run: () => void;
}

export function selectStrategyResult(results: Record<Strategy, LighthouseResult | null>, strategy: Strategy): LighthouseResult | null {
  return results[strategy];
}

function usePageSpeed(url: string | null): PageSpeedState {
  const [strategy, setStrategy] = useState<Strategy>('mobile');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<Strategy, string>>({ mobile: '', desktop: '' });
  const [statuses, setStatuses] = useState<Record<Strategy, string>>({ mobile: 'No test run yet.', desktop: 'No test run yet.' });
  const [credits, setCredits] = useState<number | null>(null);
  const [results, setResults] = useState<Record<Strategy, LighthouseResult | null>>({ mobile: null, desktop: null });
  const forUrl = useRef<string | null>(null);
  useEffect(() => {
    if (url === null) return undefined;
    if (forUrl.current !== url) { forUrl.current = url; setResults({ mobile: null, desktop: null }); setErrors({ mobile: '', desktop: '' }); setStatuses({ mobile: 'No test run yet.', desktop: 'No test run yet.' }); }
    return undefined;
  }, [url]);
  function run(): void {
    if (url === null || busy) return;
    const target = url; const chosen = strategy;
    setBusy(true); setErrors((value) => ({ ...value, [chosen]: '' })); setStatuses((value) => ({ ...value, [chosen]: `Running ${chosen} test…` }));
    runPageSpeed(target, chosen)
      .then((value) => {
        if (forUrl.current !== target) return;
        setResults((current) => ({ ...current, [chosen]: value })); setCredits(value.remaining);
        setStatuses((current) => ({ ...current, [chosen]: `${value.cached ? 'Cached' : 'New'} ${chosen} test complete.` }));
      })
      .catch((caught: unknown) => {
        if (forUrl.current !== target) return;
        const message = sanitizeErrorMessage(caught);
        setErrors((current) => ({ ...current, [chosen]: message })); setStatuses((current) => ({ ...current, [chosen]: message }));
      })
      .finally(() => setBusy(false));
  }
  return { strategy, setStrategy, busy, error: errors[strategy], status: statuses[strategy], credits, result: results[strategy], results, errors, statuses, run };
}

// ---------- Header ----------

function ExportMenu({ report }: { report: AuditReport | null }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: Event): void => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  function download(kind: 'json' | 'markdown'): void {
    if (report === null) return;
    const file = buildExportFiles(report)[kind];
    save(file.content, file.filename, file.mimeType);
    setOpen(false);
  }
  return (
    <div className="menu-wrap" ref={wrapper}>
      <button type="button" className="icon-btn" aria-label="Export report" aria-haspopup="menu" aria-expanded={open}
        disabled={report === null} onClick={() => setOpen((value) => !value)}>
        <Icon name="download" size={16} />
      </button>
      {open && (
        <div className="menu" role="menu" aria-label="Export format">
          <button type="button" role="menuitem" onClick={() => download('json')}>JSON report</button>
          <button type="button" role="menuitem" onClick={() => download('markdown')}>Markdown report</button>
        </div>
      )}
    </div>
  );
}

function Header({ host, time, report, canRerun, onRerun }: { host: string; time: string; report: AuditReport | null; canRerun: boolean; onRerun: () => void }): React.JSX.Element {
  return (
    <header className="header">
      <span className="brand-icon"><Icon name="store" size={20} /></span>
      <div className="brand-text">
        <h1>Local Business Auditor</h1>
        <p>{[host, time].filter(Boolean).join(' · ') || 'Read-only page audit'}</p>
      </div>
      <div className="header-actions">
        <button type="button" className="icon-btn" aria-label="Re-run audit" disabled={!canRerun} onClick={onRerun}>
          <Icon name="refresh-cw" size={16} />
        </button>
        <ExportMenu report={report} />
      </div>
    </header>
  );
}

// ---------- Screen 1: Start ----------

function AreaList({ statuses }: { statuses?: readonly ('done' | 'running' | 'pending')[] }): React.JSX.Element {
  return (
    <ul className="area-list">
      {AREAS.map((area, index) => {
        const status = statuses?.[index];
        return (
          <li key={area.id} className="area-row">
            <Icon name={area.icon} size={16} className="area-icon" />
            <span className="area-label">{area.label}</span>
            {status === 'done' && <span className="area-status done"><Icon name="check" size={16} /><span className="sr-only">Done</span></span>}
            {status === 'running' && <span className="area-status running"><Icon name="loader-circle" size={16} className="spin" /><span className="sr-only">Running</span></span>}
            {status === 'pending' && <span className="area-status pending"><span className="pending-dot" /><span className="sr-only">Pending</span></span>}
          </li>
        );
      })}
    </ul>
  );
}

function StartScreen({ host, error, last, onAudit, onOpenLast }: { host: string; error: string; last: StoredAudit | null; onAudit: () => void; onOpenLast: () => void }): React.JSX.Element {
  const lastGroups = last ? buildIssueGroups(last.report.findings).length : 0;
  return (
    <>
      <section className="card pad">
        <p className="host-line">{host}</p>
        <button type="button" className="btn primary full" onClick={onAudit}>Audit this page</button>
        {error && <p className="error-line" role="alert">{error}</p>}
        {last && (
          <p className="last-audit">
            <span>Last audit {formatAuditTime(last.report.finishedAt)} · {lastGroups} issues · {passedCount(last.report)} passed</span>
            <button type="button" className="link-btn" onClick={onOpenLast}>Open</button>
          </p>
        )}
      </section>
      <section className="card">
        <h2 className="card-title">{TOTAL_CHECKS} checks in {AREAS.length} areas</h2>
        <AreaList />
      </section>
      <p className="footer">Read-only. The auditor never modifies the website. <a href={HOME_LINK} target="_blank" rel="noopener">Free tool by Yogi Network</a> · <a href="https://yoginetwork.in/local-business-auditor/privacy" target="_blank" rel="noopener">Privacy</a></p>
    </>
  );
}

// ---------- Screen 2: Auditing (only while running) ----------

function AuditingScreen({ step, onCancel }: { step: number; onCancel: () => void }): React.JSX.Element {
  const percent = Math.min(95, Math.round((step / AREAS.length) * 100));
  const statuses = AREAS.map((_, index) => (index < step ? 'done' : index === step ? 'running' : 'pending') as 'done' | 'running' | 'pending');
  return (
    <>
      <section className="card pad">
        <div className="progress-head">
          <span>Auditing this page…</span>
          <span className="num">{percent}%</span>
        </div>
        <div className="progress" role="progressbar" aria-label="Audit progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span style={{ width: `${percent}%` }} />
        </div>
      </section>
      <section className="card"><AreaList statuses={statuses} /></section>
      <div className="pad-x">
        <button type="button" className="btn secondary full" onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}

// ---------- Screen 3: Results ----------

function SeverityDot({ tier }: { tier: IssueGroup['tier'] }): React.JSX.Element {
  return <span className={`dot ${tier}`} aria-hidden="true" />;
}

function IssueDetails({ group, onHighlight }: { group: IssueGroup; onHighlight: (group: IssueGroup) => void }): React.JSX.Element {
  const tiles = imageTiles(group);
  const rows = tiles === null ? detailRows(group) : [];
  const fix = fixText(group);
  const [copied, setCopied] = useState(false);
  async function copy(): Promise<void> {
    try { await navigator.clipboard.writeText(fix); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { setCopied(false); }
  }
  return (
    <div className="issue-details">
      <p className="tags">
        <span className={`tag sev ${group.tier}`}>{TIER_LABELS[group.tier]}</span>
        <span className={`tag ${group.status}`}>{group.status === 'confirmed' ? 'Confirmed' : 'Review'}</span>
        <span className="context">{group.ruleIds.join(', ')}</span>
      </p>
      {tiles !== null ? (
        <ul className="thumbs">
          {tiles.map((tile) => (
            <li key={tile.src} className="thumb" title={tile.src}>
              <span className="thumb-img">
                <img src={tile.src} alt="" loading="lazy" referrerPolicy="no-referrer" />
                {tile.count > 1 && <span className="badge">×{tile.count}</span>}
              </span>
              <span className="thumb-name">{tile.filename}</span>
            </li>
          ))}
        </ul>
      ) : rows.length > 0 && (
        <dl className="kv">
          {rows.map((row, index) => (
            <div key={`${row.key}-${index}`} className="kv-row">
              <dt title={row.key}>{row.key}</dt>
              <dd>
                <span className={row.fail ? 'fail' : undefined}>{row.value}</span>
                {row.limit && <span className="limit"> / {row.limit}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {fix && <p className="fix"><strong>Fix:</strong> {fix}</p>}
      <div className="issue-actions">
        <button type="button" className="btn primary sm" onClick={() => onHighlight(group)}>
          <Icon name="crosshair" size={14} />Highlight on page
        </button>
        {fix && (
          <button type="button" className="icon-btn sm bordered" aria-label={copied ? 'Fix copied' : 'Copy fix'} onClick={() => void copy()}>
            <Icon name={copied ? 'check' : 'copy'} size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

function IssueRow({ group, open, onToggle, onHighlight }: { group: IssueGroup; open: boolean; onToggle: () => void; onHighlight: (group: IssueGroup) => void }): React.JSX.Element {
  const panelId = `issue-${group.key.replace(/[^a-z0-9-]/gi, '-')}`;
  return (
    <li className={`issue${open ? ' open' : ''}`}>
      <button type="button" className="issue-row" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <SeverityDot tier={group.tier} />
        <span className={`count-pill ${group.tier}`}>{group.count}</span>
        <span className="issue-title">{group.title}</span>
        <Icon name="chevron-down" size={16} className="chevron" />
      </button>
      {open && <div id={panelId}><IssueDetails group={group} onHighlight={onHighlight} /></div>}
    </li>
  );
}

export const PSI_CATEGORIES: readonly { id: LighthouseCategory; label: string }[] = [
  { id: 'performance', label: 'Performance' }, { id: 'accessibility', label: 'Accessibility' },
  { id: 'seo', label: 'SEO' }, { id: 'best-practices', label: 'Best practices' },
];

export function scoreTone(value: number | null): 'good' | 'average' | 'poor' | 'unknown' {
  if (value === null) return 'unknown';
  return value >= 90 ? 'good' : value >= 50 ? 'average' : 'poor';
}

function StrategyControl({ psi }: { psi: PageSpeedState }): React.JSX.Element {
  return (
    <div className="segmented" role="radiogroup" aria-label="Device">
      {(['mobile', 'desktop'] as const).map((option) => (
        <button key={option} type="button" role="radio" aria-checked={psi.strategy === option} className={psi.strategy === option ? 'on' : undefined}
          onClick={() => psi.setStrategy(option)} disabled={psi.busy}>
          {option === 'mobile' ? 'Mobile' : 'Desktop'}
        </button>
      ))}
    </div>
  );
}

function RunLabel({ busy, idle }: { busy: boolean; idle: string }): React.JSX.Element {
  return busy ? <><Icon name="loader-circle" size={14} className="spin" />Running…</> : <>{idle}</>;
}

function PageSpeedCard({ psi, onDetails }: { psi: PageSpeedState; onDetails: () => void }): React.JSX.Element {
  return (
    <section className="card pad psi-card" aria-labelledby="psi-card-title">
      <div className="psi-card-head">
        <Icon name="gauge" size={16} className="psi-icon" />
        <h2 id="psi-card-title">PageSpeed Insights</h2>
        {psi.credits !== null && <span className="credits">{plural(psi.credits, 'credit', 'credits')} left today</span>}
      </div>
      <StrategyControl psi={psi} />
      <button type="button" className="btn primary full md" disabled={psi.busy} aria-busy={psi.busy} onClick={psi.run}>
        <RunLabel busy={psi.busy} idle="Run PageSpeed test" />
      </button>
      {psi.error && !psi.busy && (
        <div className="psi-error" role="alert">
          <span>{psi.error}</span>
          <button type="button" className="link-btn" onClick={psi.run}>Retry</button>
        </div>
      )}
      {psi.result && !psi.error && (
        <div className="psi-scores">
          <ul className="score-chips" aria-label={`PageSpeed scores, ${psi.result.strategy}`}>
            {PSI_CATEGORIES.map(({ id, label }) => {
              const value = psi.result!.scores[id] ?? null;
              return (
                <li key={id} className={`score-chip ${scoreTone(value)}`}>
                  <span className="score-value">{value ?? '—'}</span><span className="score-label">{label}</span>
                </li>
              );
            })}
          </ul>
          <button type="button" className="link-btn" onClick={onDetails}>Details</button>
        </div>
      )}
    </section>
  );
}

function KeyValues({ rows }: { rows: readonly { key: string; value: string; muted?: boolean }[] }): React.JSX.Element {
  return (
    <dl className="kv">
      {rows.map((row, index) => (
        <div key={`${row.key}-${index}`} className="kv-row wrap">
          <dt title={row.key}>{row.key}</dt>
          <dd className={row.muted ? 'muted' : undefined}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const firstOrNotFound = (values: readonly string[]): { value: string; muted: boolean } =>
  values.length > 0 ? { value: [...new Set(values)].slice(0, 3).join(' · '), muted: false } : { value: 'Not found', muted: true };

function DetectedCard({ discovery }: { discovery: PageDiscovery }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const { business, schema } = discovery;
  const businessRows = ([['Name', business.names], ['Address', business.addresses], ['Phone', business.phones], ['Opening hours', business.hours]] as const)
    .map(([key, values]) => ({ key, ...firstOrNotFound(values) }));
  const schemaRows = schema.entities.map((entity, index) => {
    const properties = Object.keys(entity.properties ?? {}).filter((name) => !name.startsWith('@'));
    return {
      key: (entity.types ?? []).join(', ') || `Item ${index + 1}`,
      value: properties.length > 0 ? `${properties.join(', ')} (${properties.length})` : 'No properties (0)',
    };
  });
  const tracking = discovery.tracking ?? [];
  const trackingRows = tracking.flatMap((provider) => provider.ids.map(({ id, count }) => ({
    key: provider.name,
    value: [id, count > 1 ? `×${count}` : ''].filter(Boolean).join(' ') || 'Installed',
  })));
  return (
    <section className={`card detected${open ? ' open' : ''}`}>
      <button type="button" className="section-row" aria-expanded={open} aria-controls="detected-body" onClick={() => setOpen((value) => !value)}>
        <span className="issue-title">Detected on page</span>
        <Icon name="chevron-down" size={16} className="chevron" />
      </button>
      {open && (
        <div id="detected-body" className="detected-body">
          <h3>Business info</h3>
          <KeyValues rows={businessRows} />
          <h3>Schema</h3>
          {schemaRows.length > 0 ? <KeyValues rows={schemaRows} /> : <p className="muted-line">No schema found.</p>}
          <h3>Analytics &amp; tracking</h3>
          {trackingRows.length > 0 ? <KeyValues rows={trackingRows} /> : <p className="muted-line">No tracking detected.</p>}
        </div>
      )}
    </section>
  );
}

function PassedSection({ report }: { report: AuditReport }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const count = passedCount(report);
  const checks = passedChecks(report);
  const sections = groupPassed(checks, all ? Infinity : 5);
  return (
    <section className={`passed${open ? ' open' : ''}`}>
      <button type="button" className="passed-row" aria-expanded={open} aria-controls="passed-list" onClick={() => setOpen((value) => !value)}>
        <Icon name="check" size={16} />
        <span className="issue-title">{count} checks passed</span>
        <Icon name="chevron-down" size={16} className="chevron" />
      </button>
      {open && (
        <div id="passed-list" className="passed-list">
          {sections.map((section) => (
            <div key={section.id} className="passed-group">
              <h3>{section.label}</h3>
              <ul>
                {section.checks.map((check) => (
                  <li key={check.ruleId}>
                    <Icon name="check" size={12} className="passed-check" />
                    <span className="passed-title">{check.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!all && checks.length > 5 && <button type="button" className="link-btn" onClick={() => setAll(true)}>Show all {checks.length}</button>}
        </div>
      )}
    </section>
  );
}

function ResultsScreen({ audit, psi, onPageSpeed, onHighlight, notice }: { audit: CompletedAudit; psi: PageSpeedState; onPageSpeed: () => void; onHighlight: (group: IssueGroup) => void; notice: string }): React.JSX.Element {
  const { report } = audit;
  const groups = buildIssueGroups(report.findings);
  const counts = tierCounts(groups);
  const [chip, setChip] = useState<Chip>('all');
  const [tier, setTier] = useState<TierFilter>('all');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const visible = filterGroups(groups, chip, tier);
  const showCacheNote = audit.cacheHeadersUnavailable > 0 && (chip === 'all' || chip === 'perf');
  return (
    <>
      <section className="card pad summary">
        <div className="summary-top">
          <span className="issue-total">
            <strong>{groups.length}</strong> issue {groups.length === 1 ? 'group' : 'groups'}
            <span className="affected"> · {plural(affectedTotal(groups), 'affected item', 'affected items')}</span>
          </span>
          <span className="sev-bar" aria-hidden="true">
            {TIERS.map((level) => counts[level] > 0 && <span key={level} className={level} style={{ flexGrow: counts[level] }} />)}
          </span>
          <span className="passed-count"><Icon name="check" size={14} />{passedCount(report)}<span className="sr-only"> checks passed</span></span>
        </div>
        <div className="summary-bottom">
          <span>{TIERS.map((level) => `${counts[level]} ${TIER_SHORT[level]}`).join(' · ')}</span>
        </div>
      </section>
      <PageSpeedCard psi={psi} onDetails={onPageSpeed} />
      <div className="chips" role="group" aria-label="Filter by category">
        {CHIPS.map(({ id, label }) => {
          const count = filterGroups(groups, id, tier).length;
          const clean = id === 'local' && count === 0 && chipIsClean(report, 'local');
          return (
            <button key={id} type="button" className={`chip${chip === id ? ' selected' : ''}${clean ? ' clean' : ''}`} aria-pressed={chip === id} onClick={() => setChip(id)}>
              {label}<span className="chip-count">{count}</span>
              {clean && <><Icon name="check" size={12} className="chip-check" /><span className="sr-only">, no issues</span></>}
            </button>
          );
        })}
      </div>
      <div className="severity-filter" role="radiogroup" aria-label="Filter by severity">
        {TIER_FILTERS.map(({ id, label }) => (
          <button key={id} type="button" role="radio" aria-checked={tier === id} className={tier === id ? 'on' : undefined} onClick={() => setTier(id)}>
            {id !== 'all' && <span className={`dot ${id}`} aria-hidden="true" />}{label}
          </button>
        ))}
      </div>
      {notice && <p className="status-line" role="status">{notice}</p>}
      <section className="card">
        {visible.length === 0
          ? <p className="empty">No issues match these filters.</p>
          : <ul className="issue-list">
              {visible.map((group) => (
                <IssueRow key={group.key} group={group} open={openKey === group.key}
                  onToggle={() => setOpenKey(openKey === group.key ? null : group.key)} onHighlight={onHighlight} />
              ))}
            </ul>}
        {showCacheNote && (
          <p className="info-line">Cache headers not readable for {plural(audit.cacheHeadersUnavailable, 'resource', 'resources')}</p>
        )}
      </section>
      {audit.discovery && <DetectedCard discovery={audit.discovery} />}
      <PassedSection report={report} />
      <p className="footer small">{report.summary.rulesRegistered || TOTAL_CHECKS} checks · read-only, never changes your site · <a href={HOME_LINK} target="_blank" rel="noopener">Free tool by Yogi Network</a> · <a href="https://yoginetwork.in/local-business-auditor/privacy" target="_blank" rel="noopener">Privacy</a></p>
    </>
  );
}

// ---------- Screen 4: PageSpeed ----------

export function ScoreRing({ label, value }: { label: string; value: number | null }): React.JSX.Element {
  const size = 56; const stroke = 5; const radius = (size - stroke) / 2; const circumference = 2 * Math.PI * radius;
  const tone = scoreTone(value);
  const offset = value === null ? circumference : circumference * (1 - Math.max(0, Math.min(100, value)) / 100);
  return (
    <div className={`ring ${tone}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#E5E7EB" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span className="ring-value" aria-hidden="true">{value ?? '—'}</span>
      <span className="ring-label">{label}</span>
      <span className="sr-only">{label} score: {value ?? 'not available'}</span>
    </div>
  );
}

function formatMs(value: number | null): string {
  return value === null ? 'Not measured' : `${Math.round(value).toLocaleString()} ms`;
}

export function formatGoogleMetric(value: number | null, cls = false): string {
  if (value === null || value === undefined) return 'Not available';
  if (cls) return value.toFixed(2);
  return value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${Math.round(value)} ms`;
}

const plainFindingText = (value: string): string => value.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
export function lighthouseMetricRows(result: LighthouseResult | null): readonly [string, number | null, boolean][] {
  return [
    ['LCP', result?.metrics['lcpMs'] ?? null, false], ['CLS', result?.metrics['cls'] ?? null, true],
    ['TBT', result?.metrics['tbtMs'] ?? null, false], ['FCP', result?.metrics['fcpMs'] ?? null, false],
    ['Speed Index', result?.metrics['speedIndexMs'] ?? null, false], ['Server response', result?.metrics['ttfbMs'] ?? null, false],
  ];
}
export function orderFindings(findings: readonly LighthouseResult['findings'][number][]): LighthouseResult['findings'] {
  return [...findings].sort((a, b) => (b.savingsMs ?? 0) - (a.savingsMs ?? 0) || (a.score ?? 101) - (b.score ?? 101));
}

export function FindingsCard({ result }: { result: LighthouseResult | null }): React.JSX.Element {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { setAll(false); setOpen(null); }, [result]);
  if (!result) return <></>;
  const findings = orderFindings(result?.findings ?? []);
  const shown = all ? findings : findings.slice(0, 5);
  return <section className="card"><h2 className="card-title">What Google found</h2>{shown.length === 0 ? <p className="empty">No findings.</p> : <ul className="issue-list">{shown.map((finding) => {
    const expanded = open === finding.id;
    const panelId = `psi-finding-${finding.id}`;
    return <li key={finding.id} className="issue"><button type="button" className="issue-row" aria-expanded={expanded} aria-controls={panelId} onClick={() => setOpen(expanded ? null : finding.id)}><span className="issue-title">{finding.title}</span>{finding.displayValue !== null && <span>{finding.displayValue}</span>}{finding.savingsMs !== null && finding.savingsMs > 0 && <span>saves ~{formatGoogleMetric(finding.savingsMs)}</span>}<Icon name="chevron-down" size={16} className="chevron" /></button>{expanded && <div id={panelId} className="issue-details"><p>{plainFindingText(finding.description)}</p></div>}</li>;
  })}</ul>}{!all && findings.length > 5 && <button type="button" className="link-btn" onClick={() => setAll(true)}>Show all {findings.length}</button>}</section>;
}

function PageSpeedScreen({ lab, psi, onBack }: { lab: LabLoad | null; psi: PageSpeedState; onBack: () => void }): React.JSX.Element {
  const result = psi.result;
  const labRows: { label: string; value: number | null; limit: number }[] = [
    { label: 'TTFB', value: lab?.ttfbMs ?? null, limit: DEFAULT_PERFORMANCE_CONFIG.serverResponseMs },
    { label: 'FCP', value: lab?.fcpMs ?? null, limit: DEFAULT_PERFORMANCE_CONFIG.fcpMs },
    { label: 'LCP', value: lab?.lcpMs ?? null, limit: DEFAULT_PERFORMANCE_CONFIG.lcpMs },
  ];
  return (
    <>
      <div className="subhead">
        <button type="button" className="icon-btn" aria-label="Back to results" onClick={onBack}><Icon name="chevron-left" size={16} /></button>
        <h2>PageSpeed Insights</h2>
        <span className="credits">{psi.credits === null ? '' : `${plural(psi.credits, 'credit', 'credits')} left today`}</span>
      </div>
      <div className="psi-controls pad-x">
        <StrategyControl psi={psi} />
        <button type="button" className="btn primary" disabled={psi.busy} aria-busy={psi.busy} onClick={psi.run}>
          <RunLabel busy={psi.busy} idle="Run test" />
        </button>
      </div>
      <section className="card pad rings">
        {PSI_CATEGORIES.map(({ id, label }) => <ScoreRing key={id} label={label} value={result?.scores[id] ?? null} />)}
      </section>
      <p className={`status-line${psi.error ? ' error' : ''}`} role="status">{psi.status}</p>
      <section className="card">
        <h2 className="card-title">Auditor lab load · desktop, no throttling</h2>
        <dl className="kv lab">
          {labRows.map((row) => (
            <div key={row.label} className="kv-row">
              <dt>{row.label} <span className="limit">limit {formatMs(row.limit)}</span></dt>
              <dd><span className={row.value !== null && row.value > row.limit ? 'fail' : undefined}>{formatMs(row.value)}</span></dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="card">
        <h2 className="card-title">Google Lighthouse metrics · {psi.strategy === 'mobile' ? 'Mobile' : 'Desktop'}</h2>
        <dl className="kv lab">
          {lighthouseMetricRows(result).map(([label, value, cls]) => <div key={label} className="kv-row"><dt>{label}</dt><dd>{formatGoogleMetric(value, cls)}</dd></div>)}
          {result?.fieldInpMs !== null && result?.fieldInpMs !== undefined && <div className="kv-row"><dt>INP · real-user data</dt><dd>{formatGoogleMetric(result.fieldInpMs)}</dd></div>}
        </dl>
      </section>
      <FindingsCard result={result} />
      <p className="footer small">Run test sends this page's URL to Google PageSpeed Insights. Lab measurements are not real-user field data.</p>
    </>
  );
}

// ---------- Screen 5: Can't audit ----------

function BlockedScreen({ onRetry }: { onRetry: () => void }): React.JSX.Element {
  return (
    <section className="blocked">
      <Icon name="shield-alert" size={40} className="blocked-icon" />
      <h2>This page can't be audited</h2>
      <p>Only regular web pages (http or https) can be audited. Open a website in this tab and try again.</p>
      <button type="button" className="btn primary" onClick={onRetry}><Icon name="refresh-cw" size={14} />Try again</button>
    </section>
  );
}

// ---------- App ----------

async function readActiveTab(): Promise<ActiveTab | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id === undefined ? null : { id: tab.id, url: tab.url ?? '' };
}

async function loadLastAudit(url: string): Promise<StoredAudit | null> {
  try {
    const stored = (await chrome.storage.local.get(LAST_AUDIT_KEY))[LAST_AUDIT_KEY] as Partial<StoredAudit> | undefined;
    if (!stored || stored.url !== url || !stored.report) return null;
    return { url, report: stored.report, lab: stored.lab ?? null, discovery: stored.discovery ?? null, cacheHeadersUnavailable: stored.cacheHeadersUnavailable ?? 0 };
  } catch { return null; }
}

function App(): React.JSX.Element {
  const [screen, setScreen] = useState<Screen>('start');
  const [tab, setTab] = useState<ActiveTab | null>(null);
  const [audit, setAudit] = useState<CompletedAudit | null>(null);
  const [last, setLast] = useState<StoredAudit | null>(null);
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState('');
  const runId = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const psi = usePageSpeed(audit?.report.target.url ?? null);

  async function refreshTab(): Promise<ActiveTab | null> {
    const active = await readActiveTab().catch(() => null);
    setTab(active);
    if (active === null || !isAuditableUrl(active.url)) { setScreen('blocked'); return null; }
    setLast(await loadLastAudit(active.url));
    setScreen((current) => (current === 'blocked' ? 'start' : current));
    return active;
  }
  useEffect(() => { void refreshTab(); return () => window.clearInterval(timer.current); }, []);

  function stopTimer(): void { window.clearInterval(timer.current); timer.current = undefined; }

  async function runAudit(): Promise<void> {
    const active = await refreshTab();
    if (active === null) return;
    const id = ++runId.current;
    setError(''); setNotice(''); setStep(0); setScreen('auditing');
    stopTimer();
    // The service worker answers once at the end; the area list advances on a timer meanwhile.
    timer.current = window.setInterval(() => setStep((value) => Math.min(value + 1, AREAS.length - 1)), 700);
    try {
      const response: unknown = await chrome.runtime.sendMessage({ type: RUN_AUDIT_MESSAGE, tabId: active.id });
      if (id !== runId.current) return;
      if (!isAuditResponse(response)) throw new Error('The audit service did not respond.');
      if (!response.ok) throw new Error(response.error);
      const completed: CompletedAudit = {
        report: response.report, lab: response.lab ?? null, discovery: response.discovery ?? null,
        cacheHeadersUnavailable: response.cacheHeadersUnavailable ?? 0,
      };
      setAudit(completed);
      setScreen('results'); // straight to Results: no completion screen
      const stored: StoredAudit = { ...completed, url: active.url };
      setLast(stored);
      chrome.storage.local.set({ [LAST_AUDIT_KEY]: stored }).catch(() => undefined);
    } catch (caught) {
      if (id !== runId.current) return;
      const message = explainAuditError(sanitizeErrorMessage(caught));
      setError(message);
      setScreen(/only http and https/i.test(message) ? 'blocked' : 'start');
    } finally {
      if (id === runId.current) stopTimer();
    }
  }

  function cancel(): void { runId.current += 1; stopTimer(); setScreen('start'); }

  function openLast(): void {
    if (last === null) return;
    setAudit({ report: last.report, lab: last.lab, discovery: last.discovery, cacheHeadersUnavailable: last.cacheHeadersUnavailable });
    setNotice(''); setScreen('results');
  }

  async function highlight(group: IssueGroup): Promise<void> {
    if (tab === null) return;
    const { selectors, imageSources } = highlightTargets(group);
    if (selectors.length === 0 && imageSources.length === 0) { setNotice('This issue has no element on the page to highlight.'); return; }
    try {
      const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: highlightInPage, args: [selectors, imageSources] });
      const count = typeof result?.result === 'number' ? result.result : 0;
      setNotice(count > 0 ? `Outlined ${count} ${count === 1 ? 'element' : 'elements'} on the page.` : 'These elements could not be found on the page now.');
    } catch (caught) { setNotice(explainAuditError(sanitizeErrorMessage(caught))); }
  }

  const report = screen === 'results' || screen === 'pagespeed' ? audit?.report ?? null : null;
  const time = report ? formatAuditTime(report.finishedAt) : '';
  return (
    <main className="app">
      <Header host={hostnameOf(tab?.url)} time={time} report={report} canRerun={screen !== 'auditing' && screen !== 'blocked'} onRerun={() => void runAudit()} />
      <div className="screen">
        {screen === 'start' && <StartScreen host={hostnameOf(tab?.url)} error={error} last={last} onAudit={() => void runAudit()} onOpenLast={openLast} />}
        {screen === 'auditing' && <AuditingScreen step={step} onCancel={cancel} />}
        {screen === 'results' && audit && <ResultsScreen audit={audit} psi={psi} notice={notice} onPageSpeed={() => setScreen('pagespeed')} onHighlight={(group) => void highlight(group)} />}
        {screen === 'pagespeed' && audit && <PageSpeedScreen lab={audit.lab} psi={psi} onBack={() => setScreen('results')} />}
        {screen === 'blocked' && <BlockedScreen onRetry={() => void refreshTab()} />}
      </div>
    </main>
  );
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('root');
  if (root !== null) createRoot(root).render(<App />);
}
