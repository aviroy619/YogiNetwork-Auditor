# Chrome Web Store Listing

Name: Local Business Auditor by Yogi Network

Summary: Read-only browser audit for local business website accessibility, SEO, performance and structured data.

Description: Audit the page you are viewing for practical website issues across accessibility, local SEO, technical SEO, structured data, performance and analytics. Results are read-only and the extension never changes the website. Run local audits in the browser, review the findings, and export a report. An optional PageSpeed test sends only the page URL to the PageSpeed service when you request it.

Category: Productivity

Single-purpose statement: This extension performs a read-only audit of the active website page and presents the findings in its popup.

Permission reasons:

- activeTab: Read the current tab only after the user opens the extension to audit that page.
- scripting: Collect the page's audit evidence in the active tab after the user starts an audit.
- storage: Store the last audit and a random installation ID on the user's device.
- https://api.yoginetwork.in/* host permission: Send an explicitly requested PageSpeed test and retrieve its quota and result from the Yogi Network API.
