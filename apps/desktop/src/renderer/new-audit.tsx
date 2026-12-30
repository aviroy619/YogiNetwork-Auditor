import { useState, type FormEvent } from 'react';
import { MAX_PAGES, parseSettings } from '../shared/settings.js';
import { CATEGORIES, type AuditCategory, type AuditSettings } from '../shared/types.js';

interface Props {
  initial: AuditSettings;
  error: string | null;
  onStart: (settings: AuditSettings) => void;
}

export function NewAudit({ initial, error, onStart }: Props) {
  const [url, setUrl] = useState(initial.url);
  const [scope, setScope] = useState(initial.scope);
  const [maxPages, setMaxPages] = useState(String(initial.maxPages));
  const [categories, setCategories] = useState<AuditCategory[]>(initial.categories);
  const [browser, setBrowser] = useState(initial.browser);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    try {
      const pages = scope === 'page' ? initial.maxPages : Number(maxPages);
      onStart(parseSettings({ url, scope, maxPages: pages, categories, browser }));
    } catch (reason) {
      setProblem((reason as Error).message);
    }
  };
  const toggle = (id: AuditCategory): void =>
    setCategories((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const toggleBrowser = (on: boolean): void => {
    setBrowser(on);
    // Accessibility can only run in a browser, so the two follow each other.
    setCategories((current) => {
      const rest = current.filter((item) => item !== 'accessibility');
      return on ? [...rest, 'accessibility'] : rest;
    });
  };
  const message = problem ?? error;

  return (
    <form className="new" onSubmit={submit} noValidate>
      <h1>Which website should we check?</h1>
      {message !== null && <p className="alert" role="alert">{message}</p>}
      <div className="address">
        <label htmlFor="url">Website address</label>
        <div>
          <input id="url" type="text" inputMode="url" autoFocus spellCheck={false} autoComplete="off" placeholder="example.com" value={url} onChange={(event) => setUrl(event.target.value)} />
          <button type="submit" className="button primary">Start audit</button>
        </div>
      </div>
      <fieldset>
        <legend>How much of it</legend>
        <label className="choice"><input type="radio" name="scope" checked={scope === 'site'} onChange={() => setScope('site')} />Whole website</label>
        <label className="choice"><input type="radio" name="scope" checked={scope === 'page'} onChange={() => setScope('page')} />This page only</label>
        {scope === 'site' && <label className="limit">Stop after<input type="number" min={1} max={MAX_PAGES} value={maxPages} onChange={(event) => setMaxPages(event.target.value)} />pages</label>}
      </fieldset>
      <fieldset>
        <legend>What to check</legend>
        <div className="areas">
          {CATEGORIES.filter((category) => category.id !== 'accessibility').map((category) => (
            <label className="choice" key={category.id}><input type="checkbox" checked={categories.includes(category.id)} onChange={() => toggle(category.id)} />{category.label}</label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Browser checks</legend>
        <label className="choice"><input type="checkbox" checked={browser} onChange={(event) => toggleBrowser(event.target.checked)} />Also open pages in Microsoft Edge or Chrome</label>
        <p className="hint">Adds accessibility and real loading speed for up to 5 important pages. Takes a few minutes longer.</p>
      </fieldset>
      <p className="hint">The audit only reads public pages. It never changes the website, and results stay on this computer.</p>
    </form>
  );
}
