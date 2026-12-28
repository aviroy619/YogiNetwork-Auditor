// Browser-safe entry: normalization and the in-page runner. No Node or Playwright runtime.
// For Playwright pages use "@yoginetwork/axe/node".
export { normalizeAxeResults } from './normalize.js';
export { runAxeInPage, type AxeRunOptions } from './in-page.js';
export {
  AXE_DISCLAIMER,
  EMPTY_AXE_COUNTS,
  type AxeCollectionCounts,
  type AxeCollectionOptions,
  type AxeCollectionResult,
} from './types.js';
