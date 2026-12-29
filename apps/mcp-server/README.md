# @yoginetwork/auditor-mcp

This MCP server provides read-only Yogi Network website audits for pages and whole sites. It returns evidence-based SEO, accessibility, performance, and local-business findings; learn more at [Yogi Network](https://yoginetwork.in).

Claude Desktop:

```json
{ "mcpServers": { "yogi-auditor": { "command": "npx", "args": ["-y", "@yoginetwork/auditor-mcp"] } } }
```

Claude Code:

```sh
claude mcp add yogi-auditor -- npx -y @yoginetwork/auditor-mcp
```

Codex:

```sh
codex mcp add yogi-auditor -- npx -y @yoginetwork/auditor-mcp
```

Tools: `audit_page`, `audit_site`, and `get_findings`.

Example questions:

- Audit this page for technical SEO issues.
- Audit this site for local-business consistency.
- Show me the remaining high-severity findings from this audit.

Audits are read-only. Page audits cover one page; site audits default to 25 pages and allow 1–100 pages. Accessibility checks require `browser: true`. The server keeps the last 10 audits in memory, and each audit response shows at most 10 findings.
