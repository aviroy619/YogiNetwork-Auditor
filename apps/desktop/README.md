# Yogi Network Auditor for Windows

A desktop app that audits a whole website or one page with the same engine as `@yoginetwork/auditor`.
It only reads public pages, and saves results on the computer it runs on.

Run these from the repository root.

| Task | Command |
| --- | --- |
| Install | `pnpm install` |
| Build the engine | `pnpm --filter "@yoginetwork/desktop^..." build` |
| Open the app | `pnpm --filter @yoginetwork/desktop start` |
| Test | `pnpm --filter @yoginetwork/desktop test` |
| Make the setup and portable files | `pnpm --filter @yoginetwork/desktop package:win` |

The finished files are in `apps/desktop/release`. The setup file can only be made on Windows.

Browser checks (accessibility and loading speed) use the Microsoft Edge or Google Chrome already on the computer.
Saved audits are in `%APPDATA%\Yogi Network Auditor\audits`.
