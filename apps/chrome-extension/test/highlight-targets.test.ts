import { expect, it } from 'vitest';
import { highlightTargets, type IssueGroup } from '../src/report/issue-groups.js';

it('finds the element named by an accessibility finding', () => {
  const group = { findings: [{ evidence: [{ type: 'attribute', label: 'Element selector', value: 'img[src$="hero.png"]' }] }] } as unknown as IssueGroup;
  expect(highlightTargets(group).selectors).toEqual(['img[src$="hero.png"]']);
});
