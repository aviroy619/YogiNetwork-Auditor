import { AuditEngine, type AuditEngineOptions } from '@yoginetwork/core';
import { createSchemaRules, type SchemaRuleOptions } from './rules/index.js';

export * from './rules/index.js';
export * from './types.js';
export * from './input.js';
export * from './profile.js';
export * from './default-profile.js';
export * from './entities.js';
export * from './validation.js';
export * from './evidence.js';

export interface SchemaEngineOptions extends AuditEngineOptions, SchemaRuleOptions {}

/** Creates an audit engine with all structured data rules registered. */
export function createSchemaEngine(options: SchemaEngineOptions = {}): AuditEngine {
  const { profile, profilePatch, ...engineOptions } = options;
  const engine = new AuditEngine(engineOptions);
  engine.registerAll(createSchemaRules({ profile, profilePatch }));
  return engine;
}
