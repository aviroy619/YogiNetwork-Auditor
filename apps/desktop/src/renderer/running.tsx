import { useState } from 'react';
import { pathOf, plural } from '../shared/issues.js';
import type { AuditSettings, Progress } from '../shared/types.js';

interface Props {
  settings: AuditSettings;
  progress: Progress | null;
  visited: string[];
  onCancel: () => void;
}

function status(progress: Progress | null): string {
  if (progress === null) return 'Reading robots.txt and the sitemap';
  if (progress.phase === 'reading') return `${plural(progress.done, 'page')} read, ${progress.total - progress.done} more found`;
  if (progress.phase === 'browser') return 'Opening pages in the browser. This is the slow part.';
  return 'Checking what was found';
}

export function Running({ settings, progress, visited, onCancel }: Props) {
  const [stopping, setStopping] = useState(false);
  const waiting = progress?.phase === 'reading' ? Math.max(0, progress.total - visited.length) : 0;
  return (
    <section className="running">
      <h1>Checking {new URL(settings.url).hostname}</h1>
      <p className="status" role="status">{stopping ? 'Stopping' : status(progress)}</p>
      <div className="map large" aria-hidden="true">
        {visited.map((url) => <span key={url} className="cell read" title={pathOf(url)} />)}
        {Array.from({ length: Math.min(waiting, 400) }, (_, index) => <span key={index} className="cell waiting" />)}
      </div>
      <p className="current">{progress === null ? '' : pathOf(progress.url)}</p>
      <button type="button" className="button" disabled={stopping} onClick={() => { setStopping(true); onCancel(); }}>Stop audit</button>
    </section>
  );
}
