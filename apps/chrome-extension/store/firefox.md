# Firefox Add-ons listing

Name: Local Business Auditor by Yogi Network

Summary: Check any website you open for local SEO, technical SEO, schema, performance, accessibility and tracking problems. Read-only, and it runs in your browser.

Description: Open a website, click the auditor and get a list of problems sorted by priority, with the affected elements and how to fix each one. You can outline the affected elements on the page and export the report as JSON or Markdown. The audit runs in your browser and never changes the website. An optional PageSpeed test sends the page address to api.yoginetwork.in and Google. Firefox asks for your permission first.

Categories: Web Development

Works on: Firefox for desktop 140 or later

Homepage: https://yoginetwork.in

## Notes to reviewer

The code is bundled and minified with esbuild, so the source is attached.

Build steps, with Node.js 22 or later and pnpm 11:

1. `pnpm install --frozen-lockfile`
2. `pnpm --filter "@yoginetwork/chrome-extension^..." build`
3. `pnpm --filter "@yoginetwork/chrome-extension" build:firefox`

The result is in `apps/chrome-extension/dist-firefox`. The same source also builds the Chrome version.

The validator's `eval` and `innerHTML` warnings come from two unmodified libraries: axe-core (`vendor/axe.min.js`) and React DOM (`popup/popup.js`). The extension's own code uses neither, and no remote code is loaded.

To test: open any website, click the toolbar button, then "Audit this page". "Run PageSpeed test" is the only feature that sends data (the page address and a random installation ID).
