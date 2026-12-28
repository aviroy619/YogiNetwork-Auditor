import { AuditEngine, type AuditEngineOptions } from '@yoginetwork/core';
import type { TechnicalSeoConfig } from './config.js';
import { createTechnicalSeoRules } from './rules/index.js';

export * from './rules/index.js';
export * from './types.js';
export * from './input.js';
export * from './config.js';
export * from './helpers.js';
export * from './evidence.js';

export interface TechnicalSeoEngineOptions extends AuditEngineOptions {
  /** Threshold overrides for the configurable rules. */
  config?: Partial<TechnicalSeoConfig>;
}

/** Creates an audit engine with all technical SEO rules registered. */
export function createTechnicalSeoEngine(options: TechnicalSeoEngineOptions = {}): AuditEngine {
  const { config, ...engineOptions } = options;
  const engine = new AuditEngine(engineOptions);
  engine.registerAll(createTechnicalSeoRules(config));
  return engine;
}
