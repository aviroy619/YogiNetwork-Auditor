import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as Tabs from '@radix-ui/react-tabs';
import * as Accordion from '@radix-ui/react-accordion';
import { Activity, Accessibility, ChartNoAxesCombined, CodeXml, Download, MapPin, Radar, Search, ChevronDown } from 'lucide-react';
import type { AuditCategory, AuditReport, Finding, Severity } from '@yoginetwork/contracts';
import { SEVERITIES } from '@yoginetwork/contracts';
import { buildExportFiles } from '../report/export.js';
import { groupFindings, severityTotals } from '../report/group.js';
import { isManualReview } from '../report/classify.js';
import { RUN_AUDIT_MESSAGE, isAuditResponse, sanitizeErrorMessage, type PageDiscovery } from '../shared/messages.js';
import { runPageSpeed, type LighthouseCategory, type LighthouseResult, type Strategy } from './psi.js';
import { Button } from './ui/button.js';

type View = 'local-seo' | 'technical-seo' | 'structured-data' | 'performance' | 'accessibility' | 'analytics';
const views: { id: View; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'local-seo', label: 'Local SEO', icon: MapPin }, { id: 'technical-seo', label: 'SEO', icon: Search },
  { id: 'structured-data', label: 'Schema', icon: CodeXml }, { id: 'performance', label: 'Performance', icon: Activity },
  { id: 'accessibility', label: 'Accessibility', icon: Accessibility }, { id: 'analytics', label: 'Tracking', icon: ChartNoAxesCombined },
];
const categoriesFor = (view: View): AuditCategory[] => [view];

function save(content: string, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function FindingList({ findings }: { findings: Finding[] }): React.JSX.Element {
  const groups = groupFindings(findings);
  if (groups.length === 0) return <p className="empty">No findings in this view.</p>;
  return <Accordion.Root type="multiple" className="finding-list">{groups.map((group) => {
    const key = `${group.ruleId}:${group.severity}:${group.findings[0]!.classification}:${isManualReview(group.findings[0]!)}`;
    return <Accordion.Item key={key} value={key} className="finding"><Accordion.Header><Accordion.Trigger className="finding-trigger"><span className={`severity-dot ${group.severity}`} /><span className="finding-name">{group.title}<small>{group.ruleId} · {group.affectedElements} affected · {group.findings[0]!.classification === 'confirmed' && !isManualReview(group.findings[0]!) ? 'Confirmed' : 'Review'}</small></span><ChevronDown size={16} /></Accordion.Trigger></Accordion.Header><Accordion.Content className="finding-content">{group.findings.map((finding) => <div key={finding.id} className="instance"><p>{finding.description}</p>{finding.location && <p className="muted">Location: {finding.location}</p>}{finding.evidence.map((evidence, index) => <p className="evidence" key={index}>{evidence.label ?? evidence.type}: {[evidence.selector, evidence.value, evidence.detail].filter(Boolean).join(' · ')}</p>)}{finding.recommendation && <p className="recommendation">Recommended: {finding.recommendation}</p>}</div>)}</Accordion.Content></Accordion.Item>;
  })}</Accordion.Root>;
}

const metricLabels: Record<string, string> = { lcpMs: 'LCP', cls: 'CLS', fcpMs: 'FCP', tbtMs: 'TBT', speedIndexMs: 'Speed Index', ttfbMs: 'TTFB' };
export function Score({ label, value }: { label: string; value: number | null }): React.JSX.Element {
  const tone = value === null ? 'unknown' : value >= 90 ? 'good' : value >= 50 ? 'average' : 'poor';
  return <div className={`score ${tone}`}><strong>{value ?? '—'}</strong><span>{label}</span></div>;
}
function LighthouseSection({ result, category }: { result: LighthouseResult; category: LighthouseCategory }): React.JSX.Element {
  const findings = result.findings.filter((finding) => finding.category.includes(category));
  return <section className="lighthouse"><h2>Lighthouse {category === 'best-practices' ? 'Best Practices' : category}</h2><Score label={category} value={result.scores[category]} />
    {category === 'performance' && <><h3>Lab metrics</h3><div className="metrics">{Object.entries(metricLabels).map(([key, label]) => <div key={key}><strong>{label}</strong><span>{result.metrics[key] === null || result.metrics[key] === undefined ? 'Not measured' : key === 'cls' ? result.metrics[key]?.toFixed(3) : `${Math.round(result.metrics[key]!)} ms`}</span></div>)}<div><strong>INP (field)</strong><span>{result.fieldInpMs === null ? 'Not measured' : `${result.fieldInpMs} ms`}</span></div></div></>}
    <h3>{category === 'performance' ? 'Opportunities and diagnostics' : 'Lighthouse findings'}</h3>{findings.length ? findings.map((finding) => <details key={finding.id} className="psi-finding"><summary>{finding.title}{finding.displayValue && <span>{finding.displayValue}</span>}</summary><p>{finding.description.replace(/\[[^\]]+\]\([^)]*\)/g, '')}</p>{finding.savingsMs !== null && <p>Potential savings: {Math.round(finding.savingsMs)} ms</p>}</details>) : <p className="muted">No Lighthouse findings returned for this category.</p>}
  </section>;
}

export function Discovery({ data, view }: { data: PageDiscovery | null; view: View }): React.JSX.Element | null {
  if (data === null) return null;
  if (view === 'local-seo') {
    const labels: Record<keyof PageDiscovery['business'], string> = { names: 'Business names', addresses: 'Addresses', phones: 'Phone numbers', emails: 'Email addresses', hours: 'Opening hours', maps: 'Maps', social: 'Social profiles' };
    const localEntities = data.schema.entities.filter((entity) => (entity.types ?? []).some((type) => /(?:LocalBusiness|Store|Restaurant)$/i.test(type)));
    const areas = localEntities.flatMap((entity) => entity.properties?.['areaServed'] === undefined ? [] : [JSON.stringify(entity.properties['areaServed'])]);
    return <section className="discovery"><h2>Detected information</h2>{Object.entries(labels).map(([key, label]) => <div key={key}><strong>{label}</strong><span>{data.business[key as keyof PageDiscovery['business']].join(' · ') || 'Not detected on this page'}</span></div>)}<div><strong>Service areas</strong><span>{areas.join(' · ') || 'Not detected on this page'}</span></div><div><strong>LocalBusiness schema</strong><span>{localEntities.length ? localEntities.flatMap((entity) => entity.types ?? []).join(', ') : 'Not detected on this page'}</span></div></section>;
  }
  if (view === 'structured-data') return <section className="discovery"><h2>Detected schema</h2><p>Types: {data.schema.entities.flatMap((entity) => entity.types ?? []).join(', ') || data.schema.types.join(', ') || 'None detected'}</p><p>JSON-LD syntax errors: {data.schema.jsonLdParseErrors} · Microdata scopes: {data.schema.microdataScopes} · RDFa scopes: {data.schema.rdfaScopes}</p>{data.schema.syntaxErrors.map((error, index) => <p key={index}>{error.format}: {error.message}</p>)}<p className="muted">Schema.org checks are distinct from Google rich-result eligibility.</p>{data.schema.entities.map((entity, index) => <details className="schema-entity" key={index}><summary>{entity.types?.join(', ') || `Entity ${index + 1}`} · {entity.format ?? 'unknown format'}</summary><pre>{JSON.stringify(entity.properties ?? {}, null, 2)}</pre></details>)}</section>;
  return null;
}

function App(): React.JSX.Element {
  const [report, setReport] = useState<AuditReport | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>('local-seo');
  const [severity, setSeverity] = useState<Severity | 'all'>('all');
  const [psi, setPsi] = useState<LighthouseResult | null>(null);
  const [psiBusy, setPsiBusy] = useState(false);
  const [strategy, setStrategy] = useState<Strategy>('mobile');
  const [psiStatus, setPsiStatus] = useState('');
  const [discovery, setDiscovery] = useState<PageDiscovery | null>(null);
  async function run(): Promise<void> {
    setBusy(true); setReport(null); setStatus('Auditing this page…');
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id === undefined) throw new Error('No active tab was found.');
      const response: unknown = await chrome.runtime.sendMessage({ type: RUN_AUDIT_MESSAGE, tabId: tab.id });
      if (!isAuditResponse(response)) throw new Error('The audit service did not respond.');
      if (!response.ok) throw new Error(response.error);
      setReport(response.report); setDiscovery(response.discovery ?? null); setPsi(null); setStatus('Audit complete.');
    } catch (error) { setStatus(sanitizeErrorMessage(error)); } finally { setBusy(false); }
  }
  async function runPsi(): Promise<void> {
    if (report === null) return;
    setPsiBusy(true); setPsiStatus('Running PageSpeed test…');
    try {
      const result = await runPageSpeed(report.target.url, strategy);
      setPsi(result); setPsiStatus(`${result.cached ? 'Cached' : 'New'} ${strategy} test complete · ${result.remaining} daily credits remaining.`);
    } catch (error) { setPsiStatus(sanitizeErrorMessage(error)); } finally { setPsiBusy(false); }
  }
  const totals = report === null ? null : severityTotals(report.findings);
  const filtered = report?.findings.filter((finding) => categoriesFor(view).includes(finding.category) && (severity === 'all' || finding.severity === severity)) ?? [];
  const files = report === null ? null : buildExportFiles(report);
  return <main className={`app${report ? ' has-results' : ''}`}><header className="brand"><img src="../icons/local-business.svg" alt="" width="32" height="32" /><h1>Local Business Auditor <span>by Yogi Network</span></h1></header>
    <div className="toolbar"><Button className="primary" disabled={busy} onClick={() => void run()}><Radar size={16} />{busy ? 'Auditing…' : 'Audit this page'}</Button>{files && <div className="exports"><Button variant="outline" size="sm" aria-label="Download JSON report" onClick={() => save(files.json.content, files.json.filename, files.json.mimeType)}><Download size={16} /> JSON</Button><Button variant="outline" size="sm" aria-label="Download Markdown report" onClick={() => save(files.markdown.content, files.markdown.filename, files.markdown.mimeType)}><Download size={16} /> MD</Button></div>}</div>
    {status && <p className="status" role="status">{status}</p>}
    {report && <section className="results-scroll" aria-label="Audit results"><div className="totals"><strong>{report.findings.filter((item) => !isManualReview(item) && item.classification === 'confirmed').length} confirmed issues</strong>{SEVERITIES.map((level) => <span key={level} className={`total ${level}`}>{totals?.[level] ?? 0} {level}</span>)}</div>
      <section className="psi-controls"><div><select aria-label="PageSpeed device" value={strategy} onChange={(event) => setStrategy(event.target.value as Strategy)}><option value="mobile">Mobile</option><option value="desktop">Desktop</option></select><button disabled={psiBusy} onClick={() => void runPsi()}>{psiBusy ? 'Testing…' : 'Run PageSpeed Test'}</button></div><p>Optional: sends this page URL to Google PageSpeed Insights.</p><p role="status">{psiStatus}</p></section>
      {psi && <div className="score-row">{(['performance', 'accessibility', 'seo', 'best-practices'] as const).map((category) => <Score key={category} label={category === 'best-practices' ? 'Best Practices' : category} value={psi.scores[category]} />)}</div>}
      <Tabs.Root value={view} onValueChange={(value) => setView(value as View)}><Tabs.List className="nav" aria-label="Audit categories">{views.map(({ id, label, icon: Icon }) => <Tabs.Trigger key={id} value={id}><Icon size={16} />{label}</Tabs.Trigger>)}</Tabs.List>
        <div className="filter"><label htmlFor="severity">Severity</label><select id="severity" value={severity} onChange={(event) => setSeverity(event.target.value as Severity | 'all')}><option value="all">All</option>{SEVERITIES.map((level) => <option key={level} value={level}>{level}</option>)}</select></div>
        {views.map(({ id }) => <Tabs.Content key={id} value={id} className="content"><Discovery data={discovery} view={id} />{psi && id === 'performance' && <LighthouseSection result={psi} category="performance" />}{psi && id === 'accessibility' && <LighthouseSection result={psi} category="accessibility" />}{psi && id === 'technical-seo' && <><LighthouseSection result={psi} category="seo" /><LighthouseSection result={psi} category="best-practices" /></>}<FindingList findings={id === view ? filtered : []} /></Tabs.Content>)}</Tabs.Root></section>}
  </main>;
}
if (typeof document !== 'undefined') {
  const root = document.getElementById('root');
  if (root !== null) createRoot(root).render(<App />);
}
