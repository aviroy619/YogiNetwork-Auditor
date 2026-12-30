import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { compareAudits, isComparable } from '../shared/compare.js';
import { buildIssues, countLevels } from '../shared/issues.js';
import type { AuditListItem, AuditView, SavedAudit } from '../shared/types.js';

const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Saves each audit as one JSON file on this computer. */
export class AuditStore {
  private cache: Map<string, AuditListItem> | null = null;

  constructor(private readonly folder: string) {}

  private file(id: string): string {
    if (!ID.test(id)) throw new Error('Unknown audit.');
    return path.join(this.folder, `${id}.json`);
  }

  private async read(id: string): Promise<SavedAudit | null> {
    try {
      const audit = JSON.parse(await readFile(this.file(id), 'utf8')) as SavedAudit;
      return audit.version === 1 && audit.id === id ? audit : null;
    } catch {
      return null;
    }
  }

  private static summary(audit: SavedAudit): AuditListItem {
    return {
      id: audit.id,
      url: audit.settings.url,
      host: new URL(audit.settings.url).hostname.replace(/^www\./, ''),
      finishedAt: audit.finishedAt,
      pages: audit.pages.filter((page) => page.ok).length,
      ...countLevels(buildIssues(audit)),
    };
  }

  private async items(): Promise<Map<string, AuditListItem>> {
    if (this.cache !== null) return this.cache;
    await mkdir(this.folder, { recursive: true });
    const cache = new Map<string, AuditListItem>();
    for (const name of await readdir(this.folder)) {
      const id = name.replace(/\.json$/, '');
      if (!name.endsWith('.json') || !ID.test(id)) continue;
      // One damaged file must not hide the rest of the history.
      const audit = await this.read(id);
      if (audit !== null) cache.set(id, AuditStore.summary(audit));
    }
    this.cache = cache;
    return cache;
  }

  async save(audit: SavedAudit): Promise<void> {
    const items = await this.items();
    const target = this.file(audit.id);
    await writeFile(`${target}.tmp`, JSON.stringify(audit), 'utf8');
    await rename(`${target}.tmp`, target);
    items.set(audit.id, AuditStore.summary(audit));
  }

  async list(): Promise<AuditListItem[]> {
    return [...(await this.items()).values()].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  }

  async get(id: string): Promise<SavedAudit | null> {
    return ID.test(id) ? this.read(id) : null;
  }

  async view(id: string): Promise<AuditView | null> {
    const audit = await this.get(id);
    if (audit === null) return null;
    for (const item of await this.list()) {
      if (item.url !== audit.settings.url || item.finishedAt >= audit.finishedAt) continue;
      const previous = await this.read(item.id);
      if (previous !== null && isComparable(audit, previous)) {
        return { audit, comparison: compareAudits(audit, previous) };
      }
    }
    return { audit, comparison: null };
  }

  async remove(id: string): Promise<void> {
    await rm(this.file(id), { force: true });
    (await this.items()).delete(id);
  }
}
