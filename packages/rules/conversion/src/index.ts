import { AuditEngine, type AuditEngineOptions } from '@yoginetwork/core';
import { conversionRules } from './rules/index.js';

export * from './rules/index.js';
export * from './types.js';
export * from './input.js';
export * from './config.js';
export * from './helpers.js';
export * from './evidence.js';

/** Creates an audit engine with all conversion rules registered. */
export function createConversionEngine(options: AuditEngineOptions = {}): AuditEngine {
  const engine = new AuditEngine(options);
  engine.registerAll(conversionRules);
  return engine;
}
