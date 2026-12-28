import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getSchemaData } from '../input.js';
import { entityTypes, isAbsoluteUrl } from '../entities.js';
import { collectIdRefs, pageEntities } from '../validation.js';
import { MANUAL_NOTE, attributeEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function isLocalReference(id: string): boolean {
  return id.trim().startsWith('#') || !isAbsoluteUrl(id);
}

/** Rule 11: local @id references that do not resolve to a declared entity. */
export const brokenIdReferenceRule: AuditRule = {
  id: 'schema.broken-id-reference',
  title: 'Broken @id reference',
  description: 'Local @id references must resolve to an entity declared on the page.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'references'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.entities === undefined || page.entities === null) {
        continue;
      }
      const entities = pageEntities(page);
      const declared = new Set(
        entities
          .map((entity) => entity.id)
          .filter((id): id is string => typeof id === 'string' && id.trim() !== ''),
      );
      const reported = new Set<string>();
      entities.forEach((entity, index) => {
        const refs: string[] = [];
        for (const value of Object.values(entity.properties ?? {})) {
          collectIdRefs(value, refs);
        }
        const unresolved = [...new Set(refs)].filter(
          (id) => isLocalReference(id) && !declared.has(id) && !reported.has(id),
        );
        if (unresolved.length === 0) {
          return;
        }
        for (const id of unresolved) {
          reported.add(id);
          findings.push({
            title: 'Structured data references a missing @id',
            description: `An entity on ${page.url} references "${id}", but no entity with that @id is declared on the page.`,
            key: `${page.url}#ref-${id}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              attributeEvidence('Referenced @id', id),
              textEvidence('Referenced by', entityTypes(entity).join(', ') || `entity #${index + 1}`),
            ],
            recommendation: `Declare the referenced entity or point the reference at an existing @id. External absolute URLs are ignored by this check. ${MANUAL_NOTE}`,
          });
        }
      });
    }
    return findings;
  },
};
