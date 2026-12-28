import { AuditEngine, type AuditEngineOptions } from '@yoginetwork/core';
import { localSeoRules } from './rules/index.js';

export * from './rules/index.js';
export * from './types.js';
export * from './input.js';
export * from './normalize.js';
export * from './hours.js';
export * from './links.js';
export * from './structured-data.js';
export * from './pages.js';
export * from './evidence.js';

/** Creates an audit engine with all Local SEO rules registered. */
export function createLocalSeoEngine(options: AuditEngineOptions = {}): AuditEngine {
  const engine = new AuditEngine(options);
  engine.registerAll(localSeoRules);
  return engine;
}
