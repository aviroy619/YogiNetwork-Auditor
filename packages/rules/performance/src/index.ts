import { AuditEngine, type AuditEngineOptions } from '@yoginetwork/core';
import type { PerformanceConfig } from './config.js';
import { createPerformanceRules } from './rules/index.js';

export * from './rules/index.js';
export * from './types.js';
export * from './input.js';
export * from './config.js';
export * from './resource-helpers.js';
export * from './evidence.js';

export interface PerformanceEngineOptions extends AuditEngineOptions {
  config?: Partial<PerformanceConfig>;
}

/** Creates an audit engine with all performance rules registered. */
export function createPerformanceEngine(options: PerformanceEngineOptions = {}): AuditEngine {
  const { config, ...engineOptions } = options;
  const engine = new AuditEngine(engineOptions);
  engine.registerAll(createPerformanceRules(config));
  return engine;
}
