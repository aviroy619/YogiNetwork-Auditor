# Development Rules

- Follow BLUEPRINT.md and the latest explicitly approved user requirements.
- Work only on the assigned task.
- Avoid repeated file reading and unnecessary exploration.
- Implement working code rather than lengthy plans.
- Run focused tests and fix regressions.
- Stop after three unsuccessful attempts at resolving the same problem.
- Avoid unnecessary dependencies.
- Never implement automatic website fixes.
- Preserve shared audit rules and compatibility across products.
- Do not advance to the next phase without approval, except for explicitly authorized supporting functionality.

## Execution Permissions

- Read project files and relevant local attachments.
- Execute local development terminal commands.
- Install dependencies required for the approved task.
- Compile code, run tests, type checks and linting.
- Inspect Git status and changes.
- Run local development services.
- Never claim successful verification without actual results.

## Restrictions

- Do not commit or push to Git without approval.
- Do not deploy to production without approval.
- Do not modify production servers or databases without approval.
- Do not execute destructive commands without approval.
- Never expose API keys or secrets.
- Do not modify unrelated project functionality.

## Approved Chrome Extension Changes

- Redesign Local Business Auditor using React, shadcn/ui, Tailwind CSS and Lucide icons.
- Retain single-page auditing.
- Correct local SEO rule applicability.
- Improve schema, performance, accessibility and SEO reporting.
- Implement optional Google PageSpeed Insights integration.
- Implement the supporting hosted API and Redis-based quota management as an explicitly approved exception to the development phase order.
- Maintain unlimited local audits without requiring a backend or login.