import { AuditEngine, type AuditEngineOptions } from '@yoginetwork/core';
import { accessibilityRules } from './rules/index.js';

export * from './rules/index.js';
export * from './types.js';
export * from './input.js';
export * from './config.js';
export * from './states.js';
export * from './axe.js';
export * from './axe-helpers.js';
export * from './evidence.js';

/** Creates an audit engine with all accessibility rules registered. */
export function createAccessibilityEngine(options: AuditEngineOptions = {}): AuditEngine {
  const engine = new AuditEngine(options);
  engine.registerAll(accessibilityRules);
  return engine;
}
