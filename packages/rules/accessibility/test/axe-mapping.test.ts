import { describe, expect, it } from 'vitest';
import {
  accessibilityRules,
  buttonWithoutNameRule,
  inaccessibleTableHeadersRule,
  insufficientContrastRule,
  invalidAriaAttributeRule,
  invalidAriaReferenceRule,
  invalidAriaRoleRule,
  invalidDocumentLanguageRule,
  invalidHeadingStructureRule,
  linkWithoutNameRule,
  missingDialogNameRule,
  missingDocumentLanguageRule,
  missingDocumentTitleRule,
  missingFormLabelsRule,
  missingIframeTitleRule,
  missingImageAlternativesRule,
  missingLandmarkStructureRule,
  missingRequiredAriaAttributeRule,
} from '../src/index.js';
import { axeResult, axeResults, findingsFor, pageWithAxe } from './fixtures.js';

interface GroupCase {
  rule: (typeof accessibilityRules)[number];
  axeId: string;
  wcag: string;
  bestPractice?: boolean;
}

const groups: GroupCase[] = [
  { rule: insufficientContrastRule, axeId: 'color-contrast', wcag: '1.4.3' },
  { rule: missingImageAlternativesRule, axeId: 'image-alt', wcag: '1.1.1' },
  { rule: missingFormLabelsRule, axeId: 'label', wcag: '1.3.1' },
  { rule: buttonWithoutNameRule, axeId: 'button-name', wcag: '4.1.2' },
  { rule: linkWithoutNameRule, axeId: 'link-name', wcag: '2.4.4' },
  { rule: missingDocumentLanguageRule, axeId: 'html-has-lang', wcag: '3.1.1' },
  { rule: invalidDocumentLanguageRule, axeId: 'html-lang-valid', wcag: '3.1.1' },
  { rule: missingDocumentTitleRule, axeId: 'document-title', wcag: '2.4.2' },
  { rule: invalidAriaAttributeRule, axeId: 'aria-valid-attr', wcag: '4.1.2' },
  { rule: invalidAriaRoleRule, axeId: 'aria-roles', wcag: '4.1.2' },
  { rule: missingRequiredAriaAttributeRule, axeId: 'aria-required-attr', wcag: '4.1.2' },
  { rule: invalidAriaReferenceRule, axeId: 'aria-valid-attr-value', wcag: '4.1.2' },
  { rule: missingDialogNameRule, axeId: 'aria-dialog-name', wcag: '4.1.2' },
  {
    rule: invalidHeadingStructureRule,
    axeId: 'heading-order',
    wcag: '1.3.1',
    bestPractice: true,
  },
  { rule: missingLandmarkStructureRule, axeId: 'landmark-one-main', wcag: '1.3.1' },
  { rule: inaccessibleTableHeadersRule, axeId: 'th-has-data-cells', wcag: '1.3.1' },
  { rule: missingIframeTitleRule, axeId: 'frame-title', wcag: '2.4.1' },
];

describe('axe-core mapping', () => {
  it.each(groups.map((group) => [group.rule.id, group] as const))(
    '%s maps violations and preserves axe metadata',
    async (_ruleId, group) => {
      const result = axeResult({
        id: group.axeId,
        tags: group.bestPractice
          ? ['best-practice', 'cat.semantics']
          : ['wcag2aa', `wcag${group.wcag.replace(/\./g, '')}`],
      });
      const findings = await findingsFor(group.rule, pageWithAxe(axeResults({ violations: [result] })));

      expect(findings).toHaveLength(1);
      const finding = findings[0]!;
      expect(finding.ruleId).toBe(group.rule.id);
      expect(finding.category).toBe('accessibility');
      expect(finding.metadata?.accessibilityState).toBe('confirmed');
      expect(finding.metadata?.axeRuleId).toBe(group.axeId);
      expect(finding.classification).toBe(group.bestPractice ? 'heuristic' : 'confirmed');
      expect(finding.severity).toBe(group.bestPractice ? 'low' : 'medium');
      expect(finding.evidence.some((item) => item.value === group.axeId)).toBe(true);
      expect(finding.evidence.some((item) => item.value === 'WCAG ' + group.wcag)).toBe(true);
      expect(finding.evidence.some((item) => item.value === '#main > p')).toBe(true);
      expect(finding.evidence.some((item) => item.label === 'axe engine version' && item.value === '4.9.1')).toBe(true);
      expect(finding.recommendation).toContain('does not prove compliance');
      expect(finding.recommendation).toContain('Manual fix only');
    },
  );

  it('maps severity from axe impact and reports every node', async () => {
    const result = axeResult({
      id: 'color-contrast',
      impact: 'critical',
      nodes: [
        { target: ['#a'], html: '<p>a</p>' },
        { target: ['#b'], html: '<p>b</p>' },
      ],
    });
    const findings = await findingsFor(insufficientContrastRule, pageWithAxe(axeResults({ violations: [result] })));

    expect(findings).toHaveLength(2);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[1]?.evidence.some((item) => item.value === '#b')).toBe(true);
  });

  it('deduplicates only the relevant axe rule ids per group', async () => {
    const result = axeResult({ id: 'image-alt' });
    const findings = await findingsFor(insufficientContrastRule, pageWithAxe(axeResults({ violations: [result] })));
    expect(findings).toEqual([]);
  });

  it('keeps overlap metadata for rules also covered upstream', async () => {
    const findings = await findingsFor(
      missingImageAlternativesRule,
      pageWithAxe(axeResults({ violations: [axeResult({ id: 'image-alt' })] })),
    );
    expect(findings[0]?.metadata?.overlapsWith).toContain('technical-seo.missing-image-alt');
  });
});
