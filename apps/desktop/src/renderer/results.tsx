import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { buildIssues, countLevels, LEVEL_LABEL, pageLevels, pathOf, plural, type Issue, type Level } from '../shared/issues.js';
import { CATEGORIES, type AuditCategory, type AuditView, type ConsistencyDetail, type ExportFormat } from '../shared/types.js';
import { errorText, shortDate } from './util.js';

interface Props {
  view: AuditView;
  busy: boolean;
  onAgain: () => void;
  onRemove: () => void;
}

type Tab = 'issues' | 'pages' | 'passed';
const LEVELS: readonly Level[] = ['high', 'medium', 'low'];
const FORMATS: readonly { id: ExportFormat; label: string }[] = [
  { id: 'pdf', label: 'PDF report' },
  { id: 'csv', label: 'Spreadsheet (CSV)' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'json', label: 'JSON data' },
];
const SHOWN = 50;

function ExportMenu({ id, onMessage }: { id: string; onMessage: (text: string) => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [working, setWorking] = useState(false);
  const run = async (format: ExportFormat): Promise<void> => {
    if (menu.current !== null) menu.current.open = false;
    setWorking(true);
    try {
      const saved = await window.auditor.exportAudit(id, format);
      if (saved !== null) onMessage(`Saved to ${saved}`);
    } catch (error) {
      onMessage(errorText(error));
    } finally {
      setWorking(false);
    }
  };
  const close = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && menu.current !== null) {
      menu.current.open = false;
      menu.current.querySelector('summary')?.focus();
    }
  };
  return (
    <details className="menu" ref={menu} onKeyDown={close} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}>
      <summary className="button primary">{working ? 'Exporting' : 'Export report'}</summary>
      <div>{FORMATS.map((format) => <button type="button" key={format.id} disabled={working} onClick={() => void run(format.id)}>{format.label}</button>)}</div>
    </details>
  );
}

function PageLink({ url }: { url: string }) {
  return <button type="button" className="link" title={`Open ${url} in your browser`} onClick={() => void window.auditor.openLink(url)}>{pathOf(url)}</button>;
}

function IssueDetail({ issue, page }: { issue: Issue; page: string | null }) {
  const [all, setAll] = useState(false);
  const area = CATEGORIES.find((category) => category.id === issue.category)?.label;
  const matching = page === null ? issue.items : issue.items.filter((item) => item.page === page);
  const items = all ? matching : matching.slice(0, SHOWN);
  const description = issue.items[0]?.finding.description ?? '';
  return (
    <article className="detail">
      <h2>{issue.title}</h2>
      <p className="meta"><span className={`level ${issue.level}`}>{LEVEL_LABEL[issue.level]} priority</span><span>{area}</span>{issue.needsReview && <span className="review">Check by hand</span>}</p>
      {issue.fix !== '' && <><h3>How to fix it</h3><p>{issue.fix}</p></>}
      <h3>What was found</h3>
      {(issue.items.length === 1 || issue.items.every((item) => item.finding === issue.items[0]?.finding)) && <p>{description}</p>}
      <ul className="found">
        {items.map((item) => (
          <li key={`${item.finding.id}${item.page ?? ''}`}>
            <div>{item.label !== null && <code>{item.label}</code>}{item.page !== null ? <span>{item.label !== null && 'on '}<PageLink url={item.page} /></span> : item.label === null && <span>Whole site</span>}</div>
            {item.finding.evidence.length > 0 && (
              <details><summary>Evidence</summary>
                <dl>{item.finding.evidence.map((entry, index) => (
                  <div key={index}><dt>{entry.label ?? entry.type}</dt><dd>{String(entry.value ?? entry.selector ?? entry.detail ?? '')}</dd></div>
                ))}</dl>
              </details>)}
          </li>
        ))}
      </ul>
      {page === null && issue.unlisted > 0 && <p className="more">And {plural(issue.unlisted, 'more page')}.</p>}
      {!all && matching.length > SHOWN && <button type="button" className="button" onClick={() => setAll(true)}>Show all {matching.length}</button>}
    </article>
  );
}

function consistencyText(detail: ConsistencyDetail): string {
  if (detail.status === 'consistent') return `same on ${plural(detail.pagesCompared, 'page')}`;
  if (detail.status === 'inconsistent') return `differs across ${plural(detail.pagesCompared, 'page')}`;
  return 'too few pages to compare';
}

export function Results({ view, busy, onAgain, onRemove }: Props) {
  const { audit, comparison } = view;
  const issues = useMemo(() => buildIssues(audit), [audit]);
  const levels = useMemo(() => pageLevels(issues), [issues]);
  const [tab, setTab] = useState<Tab>('issues');
  const [level, setLevel] = useState<Level | null>(null);
  const [area, setArea] = useState<AuditCategory | ''>('');
  const [page, setPage] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const scoped = issues.filter((issue) => (area === '' || issue.category === area) && (page === null || issue.pages.includes(page)));
  const counts = countLevels(scoped);
  const shown = level === null ? scoped : scoped.filter((issue) => issue.level === level);
  const current = shown.find((issue) => issue.key === selected) ?? shown[0];
  const reached = audit.pages.filter((item) => item.ok);
  const areas = CATEGORIES.filter((category) => issues.some((issue) => issue.category === category.id));
  const host = new URL(audit.settings.url).hostname;

  return (
    <section className="results">
      <header>
        <div>
          <h1>{host}</h1>
          <p>{shortDate(audit.finishedAt)}, {plural(reached.length, 'page')} checked{comparison !== null && `. Since ${shortDate(comparison.previousDate)}: ${comparison.fixed + comparison.added === 0 ? 'no changes' : `${comparison.fixed} fixed, ${comparison.added} new`}`}</p>
        </div>
        <div className="actions">
          {confirming
            ? <><span>Delete this audit?</span><button type="button" className="button" onClick={onRemove}>Delete</button><button type="button" className="button" autoFocus onClick={() => setConfirming(false)}>Keep</button></>
            : <button type="button" className="button" onClick={() => setConfirming(true)}>Delete</button>}
          <button type="button" className="button" disabled={busy} onClick={onAgain}>Audit again</button>
          <ExportMenu id={audit.id} onMessage={setMessage} />
        </div>
      </header>
      {message !== null && <p className="notice" role="status">{message}<button type="button" className="link" onClick={() => setMessage(null)}>Dismiss</button></p>}

      {audit.pages.length > 1 && (
        <div className="overview">
          <p>Each square is a page, coloured by its most serious issue. Choose one to see only its issues.</p>
          <div className="map">
            {audit.pages.map((item) => {
              const found = levels.get(item.url);
              const state = !item.ok ? 'failed' : found?.level ?? 'clear';
              const text = !item.ok ? item.error ?? 'Could not be read' : found === undefined ? 'no issues' : plural(found.issues, 'issue');
              return <button type="button" key={item.url} className={`cell ${state}`} aria-pressed={page === item.url} title={`${pathOf(item.url)}: ${text}`} aria-label={`${pathOf(item.url)}: ${text}`}
                onClick={() => { setPage(page === item.url ? null : item.url); setTab('issues'); }} />;
            })}
          </div>
        </div>)}
      {audit.consistency !== null && (
        <p className="business"><strong>Business details</strong>
          {(['name', 'phone', 'address'] as const).map((key) => <span key={key} className={audit.consistency?.[key].status === 'inconsistent' ? 'differs' : ''}>{key[0]?.toUpperCase()}{key.slice(1)} {consistencyText((audit.consistency as NonNullable<typeof audit.consistency>)[key])}</span>)}
        </p>)}

      <div className="tabs" role="group" aria-label="Show">
        <button type="button" aria-pressed={tab === 'issues'} onClick={() => setTab('issues')}>Issues ({issues.length})</button>
        <button type="button" aria-pressed={tab === 'pages'} onClick={() => setTab('pages')}>Pages ({audit.pages.length})</button>
        <button type="button" aria-pressed={tab === 'passed'} onClick={() => setTab('passed')}>Passed checks ({audit.passed.length})</button>
      </div>

      {tab === 'issues' && (
        <div className="split">
          <div className="list">
            <div className="filters">
              <div role="group" aria-label="Priority">
                {LEVELS.map((item) => <button type="button" key={item} className={`level ${item}`} aria-pressed={level === item} onClick={() => setLevel(level === item ? null : item)}>{LEVEL_LABEL[item]} {counts[item]}</button>)}
              </div>
              <select aria-label="Area" value={area} onChange={(event) => setArea(event.target.value as AuditCategory | '')}>
                <option value="">All areas</option>
                {areas.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
              {page !== null && <p>Only {pathOf(page)} <button type="button" className="link" onClick={() => setPage(null)}>Show all pages</button></p>}
            </div>
            {shown.length === 0
              ? <p className="empty">{issues.length === 0 ? 'No issues were found in the areas checked.' : 'No issues match these filters.'}</p>
              : <ul>{shown.map((issue) => (
                <li key={issue.key}><button type="button" aria-current={issue === current ? 'true' : undefined} className={issue.level} onClick={() => setSelected(issue.key)}>
                  <span>{issue.title}</span><small>{issue.pages.length > 1 ? plural(issue.pages.length + issue.unlisted, 'page') : plural(issue.items.length, 'place')}</small>
                </button></li>))}
              </ul>}
          </div>
          {current !== undefined ? <IssueDetail key={`${current.key}${page ?? ''}`} issue={current} page={page} /> : <div className="detail" />}
        </div>)}

      {tab === 'pages' && (
        <div className="scroll">
          <table>
            <thead><tr><th>Page</th><th>Status</th><th>First response</th><th>Issues</th></tr></thead>
            <tbody>{audit.pages.map((item) => (
              <tr key={item.url}>
                <td><PageLink url={item.url} /></td>
                <td>{item.ok ? item.statusCode ?? 'Read' : `${item.error ?? 'Could not be read'}${item.statusCode === null ? '' : ` (${item.statusCode})`}`}</td>
                <td>{item.ttfbMs === null ? 'Not measured' : `${Math.round(item.ttfbMs)} ms`}</td>
                <td>{levels.get(item.url)?.issues ?? 0}</td>
              </tr>))}
            </tbody>
          </table>
        </div>)}

      {tab === 'passed' && (
        <div className="scroll">
          <p className="intro">We looked for these problems and did not find them.</p>
          {CATEGORIES.map((category) => {
            const checks = audit.passed.filter((item) => item.category === category.id);
            return checks.length === 0 ? null : <div key={category.id} className="passed"><h2>{category.label}</h2><ul>{checks.map((item) => <li key={item.ruleId}>{item.title}</li>)}</ul></div>;
          })}
          {audit.limitations.length > 0 && <div className="passed limits"><h2>What was not checked</h2><ul>{audit.limitations.map((item) => <li key={item}>{item}</li>)}</ul></div>}
        </div>)}
    </section>
  );
}
