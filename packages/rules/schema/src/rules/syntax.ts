import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getSchemaData } from '../input.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 1: structured data blocks that could not be parsed. */
export const invalidSyntaxRule: AuditRule = {
  id: 'schema.invalid-syntax',
  title: 'Invalid structured data syntax',
  description: 'Structured data blocks must be syntactically valid to be read by search engines.',
  category: 'structured-data',
  defaultSeverity: 'high',
  tags: ['schema', 'json-ld', 'microdata', 'rdfa'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.syntaxErrors === undefined || page.syntaxErrors === null) {
        continue;
      }
      page.syntaxErrors.forEach((error, index) => {
        findings.push({
          title: `Invalid ${error.format} structured data`,
          description: `${page.url} contains a ${error.format} block that could not be parsed: ${error.message}`,
          key: `${page.url}#syntax-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Format', error.format),
            textEvidence('Parser error', error.message),
            ...(error.blockIndex !== undefined && error.blockIndex !== null
              ? [metricEvidence('Block index', String(error.blockIndex))]
              : []),
          ],
          recommendation: `Fix the markup syntax (quotes, commas, braces) so the block parses as valid ${error.format}. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
