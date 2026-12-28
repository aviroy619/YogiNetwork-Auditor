import type { CrawlReport } from '@yoginetwork/crawler';
import { crawlPage, crawlReport } from './fixtures.js';

export const HOME_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Acme Plumbing | Trusted Local Plumber</title>
  <meta name="description" content="Emergency plumbing repairs, boiler servicing and bathroom installations in Springfield. Call Acme Plumbing for a fast, guaranteed fix.">
  <link rel="canonical" href="https://acme.test/">
  <meta name="robots" content="index, follow">
  <meta property="og:site_name" content="Acme Plumbing">
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST1234"></script>
  <script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('config', 'G-TEST1234');</script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LocalBusiness",
        "@id": "https://acme.test/#business",
        "name": "Acme Plumbing",
        "telephone": "+1 555 010 0100",
        "address": {
          "@type": "PostalAddress",
          "streetAddress": "12 Main Street",
          "addressLocality": "Springfield",
          "postalCode": "12345",
          "addressCountry": "US"
        },
        "openingHoursSpecification": [
          { "@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday"], "opens": "09:00", "closes": "17:00" }
        ],
        "aggregateRating": { "@type": "AggregateRating", "ratingValue": "4.8", "reviewCount": "120" }
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://acme.test/" }
        ]
      }
    ]
  }
  </script>
  <link rel="stylesheet" href="/styles.css">
  <link rel="preload" as="font" href="/font.woff2" crossorigin>
</head>
<body>
  <header>
    <a href="/" aria-label="Acme Plumbing home">Acme Plumbing</a>
    <nav aria-label="Main">
      <a href="/about">About</a>
      <a href="/services">Services</a>
    </nav>
  </header>
  <main>
    <h1>Emergency plumbing in Springfield</h1>
    <p>Acme Plumbing provides emergency repairs, boiler servicing and bathroom installations across Springfield. Our licensed team answers calls day and night and arrives with the parts needed for a lasting repair.</p>
    <a class="btn btn-primary cta-primary" href="/contact">Book a plumber</a>
    <p>Rated 4.8 from 120 reviews. Every repair is covered by our money-back guarantee and certified workmanship.</p>
    <p>Prices from $99.</p>
    <img src="/logo.png" alt="Acme Plumbing logo" width="120" height="40">
    <img src="/hero.jpg" alt="">
    <img src="/missing-alt.jpg">
    <img src="/divider.png" alt="" role="presentation">
  </main>
  <footer>
    <address>12 Main Street, Springfield, 12345</address>
    <a href="tel:+15550100100">Call us</a>
    <a href="mailto:hello@acme.test">Email</a>
    <a href="https://maps.google.com/?q=Acme+Plumbing">Get directions</a>
    <a href="https://wa.me/15550100100">WhatsApp</a>
    <a href="/privacy">Privacy policy</a>
  </footer>
  <script src="/app.js" defer></script>
  <iframe src="https://www.youtube.com/embed/demo"></iframe>
</body>
</html>`;

export const ABOUT_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>About Acme Plumbing</title>
  <meta name="description" content="Learn who works at Acme Plumbing, how we quote jobs and why Springfield families trust our licensed plumbers.">
</head>
<body>
  <header><a href="/">Acme Plumbing</a></header>
  <main>
    <h1>About Acme Plumbing</h1>
    <p>Acme Plumbing has served Springfield households for fifteen years. We explain every quote before work starts, protect your floors and test each repair before we leave.</p>
    <div itemscope itemtype="https://schema.org/LocalBusiness" itemid="https://acme.test/#about-business">
      <span itemprop="name">Acme Plumbing</span>
      <div itemprop="address" itemscope itemtype="https://schema.org/PostalAddress">
        <span itemprop="streetAddress">99 Other Road</span>
        <span itemprop="addressLocality">Shelbyville</span>
        <span itemprop="postalCode">54321</span>
      </div>
      <a itemprop="telephone" href="tel:+15550100999">+1 555 010 0999</a>
    </div>
    <p vocab="https://schema.org/" typeof="Organization"><span property="name">Acme Plumbing</span></p>
    <a href="/contact" class="secondary-link">Contact the team</a>
  </main>
</body>
</html>`;

const DUPLICATE_MAIN = `<main>
    <h1>Bathroom fitting guide</h1>
    <p>Our bathroom fitting guide explains how long a typical installation takes, which tiles last longest and how we protect neighbouring rooms while the work is completed.</p>
  </main>`;

export const SERVICES_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Acme Plumbing | Trusted Local Plumber</title>
  <meta name="description" content="Emergency plumbing repairs, boiler servicing and bathroom installations in Springfield. Call Acme Plumbing for a fast, guaranteed fix.">
  <link rel="canonical" href="https://acme.test/services-v2">
</head>
<body>
  <header><a href="/">Acme Plumbing</a></header>
  ${DUPLICATE_MAIN}
  <footer><a href="/contact">Request a quote</a><a href="/privacy">Privacy policy</a></footer>
</body>
</html>`;

export const COPY_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Duplicate copy page</title>
  <meta name="description" content="A second page with the same body copy, used to verify exact duplicate main content signatures.">
</head>
<body>
  ${DUPLICATE_MAIN}
</body>
</html>`;

export const CONTACT_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Contact Acme Plumbing</title>
  <meta name="description" content="Call, email or message Acme Plumbing. Tell us what needs fixing and we will confirm a visit window in Springfield.">
  <link rel="canonical" href="https://acme.test/contact">
</head>
<body>
  <main>
    <h1>Contact Acme Plumbing</h1>
    <p>Tell us what needs fixing and we will confirm a visit window. For emergencies, call the number below and we will answer straight away.</p>
    <form action="/contact" method="post" id="contact-form">
      <label for="name">Name *</label>
      <input id="name" name="name" type="text" required>
      <label for="email">Email</label>
      <input id="email" name="email" type="email" aria-required="true">
      <textarea name="message" aria-label="Message"></textarea>
      <input type="text" name="nickname" placeholder="Nickname">
      <button type="submit">Send message</button>
    </form>
    <a href="/privacy">Privacy policy</a>
  </main>
</body>
</html>`;

export const CONFLICT_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Service area</title>
  <meta name="description" content="The Springfield neighbourhoods covered by the Acme Plumbing emergency call-out team.">
  <meta name="robots" content="index, follow">
</head>
<body><main><h1>Service area</h1><p>We cover every Springfield district and the surrounding villages with the same emergency response promise.</p></main></body>
</html>`;

export const TRUNCATED_HTML = `<!doctype html>
<html lang="en">
<head><title>Long checklist</title></head>
<body><main><h1>Long checklist</h1><p>This response was cut off by the crawler byte limit, so only the first part of the checklist is available for static inspection.</p></main></body>
</html>`;

export function acmePages() {
  return [
    crawlPage({
      url: 'https://acme.test/',
      html: HOME_HTML,
      discovery: 'start',
      depth: 0,
      links: {
        internal: [
          { url: 'https://acme.test/about', href: '/about', text: 'About' },
          { url: 'https://acme.test/services', href: '/services', text: 'Services' },
          { url: 'https://acme.test/contact', href: '/contact', text: 'Book a plumber' },
        ],
        external: [{ url: 'https://www.youtube.com/embed/demo', href: 'https://www.youtube.com/embed/demo', text: null }],
      },
    }),
    crawlPage({ url: 'https://acme.test/about', html: ABOUT_HTML, discovery: 'link', depth: 1, referrer: 'https://acme.test/' }),
    crawlPage({ url: 'https://acme.test/contact', html: CONTACT_HTML, discovery: 'link', depth: 1, referrer: 'https://acme.test/' }),
    crawlPage({ url: 'https://acme.test/services', html: SERVICES_HTML, discovery: 'link', depth: 1, referrer: 'https://acme.test/' }),
    crawlPage({ url: 'https://acme.test/copy', html: COPY_HTML, discovery: 'sitemap', depth: 1, referrer: 'https://acme.test/sitemap.xml' }),
    crawlPage({
      url: 'https://acme.test/conflict',
      html: CONFLICT_HTML,
      discovery: 'link',
      depth: 1,
      headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' },
    }),
    crawlPage({ url: 'https://acme.test/truncated', html: TRUNCATED_HTML, truncated: true, discovery: 'sitemap', depth: 1 }),
    crawlPage({
      url: 'https://acme.test/api',
      html: null,
      contentType: 'application/json',
      charset: null,
      ttfbMs: 250,
      discovery: 'sitemap',
      depth: 1,
    }),
  ];
}

export function acmeReport(overrides: Parameters<typeof crawlReport>[1] = {}): CrawlReport {
  return crawlReport(acmePages(), overrides);
}
