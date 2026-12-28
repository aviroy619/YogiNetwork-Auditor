import { AuditEngine, type AuditEngineOptions } from '@yoginetwork/core';
import type { TrackingConfig } from './config.js';
import { createTrackingRules } from './rules/index.js';

export * from './rules/index.js';
export * from './types.js';
export * from './input.js';
export * from './config.js';
export * from './tracking-helpers.js';
export * from './redact.js';
export * from './evidence.js';

export interface TrackingEngineOptions extends AuditEngineOptions {
  config?: Partial<TrackingConfig>;
}

/** Creates an audit engine with all tracking rules registered. */
export function createTrackingEngine(options: TrackingEngineOptions = {}): AuditEngine {
  const { config, ...engineOptions } = options;
  const engine = new AuditEngine(engineOptions);
  engine.registerAll(createTrackingRules(config));
  return engine;
}
