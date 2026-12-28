/**
 * Runs inside the audited page after the axe-core script is available as the global `axe`.
 * It is self-contained and only reads the page: no clicks, no typing, no DOM writes.
 * Chrome extensions can call the same function after injecting axe-core themselves.
 */
declare const axe: {
  run(context: Document, options: Record<string, unknown>): Promise<unknown>;
};

export interface AxeRunOptions {
  tags: readonly string[];
}

export async function runAxeInPage(options: AxeRunOptions): Promise<unknown> {
  const runOptions: Record<string, unknown> = {
    resultTypes: ['violations', 'passes', 'incomplete', 'inapplicable'],
  };
  if (options.tags.length > 0) {
    runOptions['runOnly'] = { type: 'tag', values: [...options.tags] };
  }
  return axe.run(document, runOptions);
}
