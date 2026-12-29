import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { auditSite } from '@yoginetwork/auditor';
import { findAudit, saveAudit } from './store.js';
import { formatAudit, formatFindings } from './format.js';

const categories = ['local-seo', 'technical-seo', 'structured-data', 'performance', 'accessibility', 'analytics', 'conversion'] as const;
const categorySchema = z.array(z.enum(categories)).optional();
const errorText = (message: string) => ({ isError: true, content: [{ type: 'text' as const, text: message }] });
const urlSchema = z.string().url().refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), 'Only http and https URLs are supported.');

export function createServer({ audit = auditSite }: { audit?: typeof auditSite } = {}): McpServer {
  const server = new McpServer({ name: '@yoginetwork/auditor-mcp', version: '0.1.0' });
  const annotations = { readOnlyHint: true, openWorldHint: true };
  server.registerTool('audit_page', { title: 'Audit one page', description: 'Run a read-only audit of one HTTP or HTTPS page. Use browser: true for accessibility checks.', inputSchema: z.object({ url: urlSchema, categories: categorySchema, browser: z.boolean().optional().default(false) }), annotations }, async (args, ctx) => {
    try {
      const result = await audit(args.url, { site: false, categories: args.categories, browser: args.browser, signal: ctx.mcpReq.signal });
      const saved = saveAudit(args.url, result);
      return { content: [{ type: 'text', text: formatAudit(saved.id, args.url, result) }] };
    } catch (error) { return errorText(error instanceof Error ? error.message : String(error)); }
  });
  server.registerTool('audit_site', { title: 'Audit a whole site', description: 'Run a read-only audit across a whole HTTP or HTTPS site. Use browser: true for accessibility checks.', inputSchema: z.object({ url: urlSchema, maxPages: z.number().int().min(1).max(100).optional().default(25), categories: categorySchema, browser: z.boolean().optional() }), annotations }, async (args, ctx) => {
    try {
      const result = await audit(args.url, { site: true, maxPages: args.maxPages, categories: args.categories, browser: args.browser, signal: ctx.mcpReq.signal });
      const saved = saveAudit(args.url, result);
      return { content: [{ type: 'text', text: formatAudit(saved.id, args.url, result) }] };
    } catch (error) { return errorText(error instanceof Error ? error.message : String(error)); }
  });
  server.registerTool('get_findings', { title: 'Get stored findings', description: 'Read more findings from a previous read-only audit. This tool does not access the open web.', inputSchema: z.object({ auditId: z.string(), severity: z.string().optional(), category: z.string().optional(), ruleId: z.string().optional(), offset: z.number().int().min(0).optional().default(0), limit: z.number().int().min(1).max(100).optional().default(20) }), annotations: { readOnlyHint: true, openWorldHint: false } }, async (args) => {
    const stored = findAudit(args.auditId);
    if (!stored) return errorText(`Unknown auditId: ${args.auditId}`);
    const findings = stored.result.report.findings.filter((finding) => (!args.severity || finding.severity === args.severity) && (!args.category || finding.category === args.category) && (!args.ruleId || finding.ruleId === args.ruleId));
    return { content: [{ type: 'text', text: formatFindings(findings, args.offset, args.limit) }] };
  });
  return server;
}
