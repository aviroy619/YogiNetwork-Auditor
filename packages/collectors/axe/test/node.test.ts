import { describe, expect, it } from 'vitest';
import type { Page } from 'playwright';
import { runAxeInPage } from '../src/in-page.js';
import { loadAxeSource, runAxeOnPage } from '../src/node.js';

const RAW_RESULT = {
  violations: [{ id: 'image-alt', impact: 'critical', tags: ['wcag2a', 'wcag111'], nodes: [{ target: ['img'] }] }],
  passes: [],
  incomplete: [],
  inapplicable: [],
  testEngine: { name: 'axe-core', version: '4.10.0' },
};

interface FakePageOptions {
  raw?: unknown;
  evaluateError?: Error;
  neverResolve?: boolean;
}

/** Mimics the Playwright surface used by runAxeOnPage: addScriptTag returns a handle to that script only. */
function fakePage(options: FakePageOptions) {
  const injectedContents: string[] = [];
  const removedHandles: string[] = [];
  const disposedHandles: string[] = [];
  const page = {
    async addScriptTag(input: { content?: string }) {
      injectedContents.push(input.content ?? '');
      return {
        async evaluate(fn: (element: { remove(): void }) => void) {
          removedHandles.push('injected-axe-script');
          fn({ remove: () => undefined });
        },
        async dispose() {
          disposedHandles.push('injected-axe-script');
        },
      };
    },
    async evaluate(fn: unknown) {
      if (fn === runAxeInPage) {
        if (options.evaluateError !== undefined) {
          throw options.evaluateError;
        }
        if (options.neverResolve === true) {
          return new Promise(() => undefined);
        }
        return options.raw;
      }
      return undefined;
    },
  };
  return { page: page as unknown as Page, injectedContents, removedHandles, disposedHandles };
}

describe('runAxeOnPage (mocked page)', () => {
  it('loads the installed axe-core source', () => {
    expect(loadAxeSource()).toContain('axe');
  });

  it('injects axe, runs it, normalizes the result and removes only its own script handle', async () => {
    const { page, injectedContents, removedHandles, disposedHandles } = fakePage({ raw: RAW_RESULT });
    const result = await runAxeOnPage(page, { tags: ['wcag2a'] });
    expect(result.status).toBe('completed');
    expect(result.results?.violations?.[0]?.id).toBe('image-alt');
    expect(result.violationWcagTags).toEqual(['wcag111', 'wcag2a']);
    expect(injectedContents).toHaveLength(1);
    expect(injectedContents[0]).toContain('axe');
    expect(removedHandles).toEqual(['injected-axe-script']);
    expect(disposedHandles).toEqual(['injected-axe-script']);
  });

  it('returns a failed result instead of throwing, and still cleans up its script', async () => {
    const { page, removedHandles, disposedHandles } = fakePage({
      evaluateError: new Error('Execution context was destroyed'),
    });
    const result = await runAxeOnPage(page);
    expect(result.status).toBe('failed');
    expect(result.results).toBeNull();
    expect(result.error).toContain('Execution context');
    expect(result.counts.violations).toBe(0);
    expect(removedHandles).toEqual(['injected-axe-script']);
    expect(disposedHandles).toEqual(['injected-axe-script']);
  });

  it('times out a run that never resolves', async () => {
    const { page } = fakePage({ neverResolve: true });
    const result = await runAxeOnPage(page, { timeoutMs: 50 });
    expect(result.status).toBe('failed');
    expect(result.error).toContain('timed out');
  });
});

describe('sites with a strict Content-Security-Policy', () => {
  it('loads axe-core through the browser when inline scripts are blocked', async () => {
    const evaluated: unknown[] = [];
    const page = {
      addScriptTag: async () => { throw new Error('Refused to execute inline script'); },
      evaluate: async (work: unknown) => {
        evaluated.push(work);
        return typeof work === 'string' ? undefined : { violations: [], passes: [], incomplete: [], inapplicable: [] };
      },
    };
    const result = await runAxeOnPage(page as never);
    expect(result.status).toBe('completed');
    expect(typeof evaluated[0]).toBe('string');
  });
});
