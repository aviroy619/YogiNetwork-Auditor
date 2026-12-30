import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AuditListItem, AuditorApi, AuditSettings, AuditView, Progress } from '../shared/types.js';
import { NewAudit } from './new-audit.js';
import { Results } from './results.js';
import { Running } from './running.js';
import { errorText, shortDate } from './util.js';

declare global {
  interface Window { auditor: AuditorApi }
}

type Screen =
  | { name: 'new'; error: string | null }
  | { name: 'running' }
  | { name: 'results'; view: AuditView };

export const DEFAULT_SETTINGS: AuditSettings = {
  url: '',
  scope: 'site',
  maxPages: 100,
  categories: ['local-seo', 'technical-seo', 'structured-data', 'performance', 'analytics', 'conversion'],
  browser: false,
};

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'new', error: null });
  const [settings, setSettings] = useState<AuditSettings>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<AuditListItem[]>([]);
  const [visited, setVisited] = useState<string[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [active, setActive] = useState(false);
  const [version, setVersion] = useState('');

  const refresh = useCallback(() => {
    window.auditor.list().then(setHistory, () => setHistory([]));
  }, []);
  useEffect(() => {
    refresh();
    window.auditor.version().then(setVersion, () => undefined);
    return window.auditor.onProgress((next) => {
      setProgress(next);
      if (next.phase === 'reading') setVisited((pages) => (pages.includes(next.url) ? pages : [...pages, next.url]));
    });
  }, [refresh]);

  const open = async (id: string): Promise<void> => {
    const view = await window.auditor.open(id).catch(() => null);
    if (view === null) {
      refresh();
      setScreen({ name: 'new', error: 'That saved audit could not be opened. Its file may have been removed.' });
    } else {
      setScreen({ name: 'results', view });
    }
  };

  const start = async (next: AuditSettings): Promise<void> => {
    setSettings(next);
    setVisited([]);
    setProgress(null);
    setActive(true);
    setScreen({ name: 'running' });
    try {
      const result = await window.auditor.start(next);
      if (result.status === 'done') {
        refresh();
        await open(result.id);
      } else {
        setScreen({ name: 'new', error: result.status === 'error' ? result.message : null });
      }
    } catch (error) {
      setScreen({ name: 'new', error: errorText(error) });
    } finally {
      setActive(false);
    }
  };

  const remove = async (id: string): Promise<void> => {
    await window.auditor.remove(id).catch(() => undefined);
    refresh();
    setScreen({ name: 'new', error: null });
  };

  const openId = screen.name === 'results' ? screen.view.audit.id : null;
  return (
    <div className="app">
      <nav className="side" aria-label="Audits">
        <div className="brand"><img src="icon.png" alt="" width={28} height={28} />Yogi Network Auditor</div>
        {active
          ? <button type="button" className="button primary" onClick={() => setScreen({ name: 'running' })}>Audit in progress</button>
          : <button type="button" className="button primary" onClick={() => setScreen({ name: 'new', error: null })}>New audit</button>}
        <h2>Saved audits</h2>
        {history.length === 0
          ? <p className="quiet">Finished audits are kept here, on this computer only.</p>
          : <ul className="saved">{history.map((item) => (
            <li key={item.id}>
              <button type="button" aria-current={item.id === openId ? 'page' : undefined} onClick={() => void open(item.id)}>
                <span className="host">{item.host}</span>
                <span className="when">{shortDate(item.finishedAt)}</span>
                <span className="tally">{item.high === 0 ? 'No high priority issues' : `${item.high} high priority`}</span>
              </button>
            </li>))}
          </ul>}
        <footer>
          <button type="button" className="link" onClick={() => void window.auditor.openLink('https://yoginetwork.in')}>Yogi Network website</button>
          <span>Version {version}</span>
        </footer>
      </nav>
      <main>
        {screen.name === 'new' && <NewAudit key={settings.url} initial={settings} error={screen.error} onStart={(next) => void start(next)} />}
        {screen.name === 'running' && <Running settings={settings} progress={progress} visited={visited} onCancel={() => void window.auditor.cancel()} />}
        {screen.name === 'results' && <Results
          key={screen.view.audit.id}
          view={screen.view}
          busy={active}
          onAgain={() => void start(screen.view.audit.settings)}
          onRemove={() => void remove(screen.view.audit.id)}
        />}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode><App /></StrictMode>);
