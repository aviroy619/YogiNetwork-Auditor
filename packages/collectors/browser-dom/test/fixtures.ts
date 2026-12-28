export const BROWSER_FIXTURE = `<!doctype html>
<html lang="en">
<head>
  <title>Acme Plumbing</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "name": "Acme Plumbing",
    "telephone": "+1 555 010 0100",
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "12 Main Street",
      "addressLocality": "Springfield",
      "postalCode": "12345"
    },
    "openingHoursSpecification": [
      { "@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday"], "opens": "09:00", "closes": "17:00" }
    ]
  }
  </script>
</head>
<body>
  <header id="site-header" style="position: fixed" data-rect="0,0,390,60">
    <nav><a href="/about" data-rect="10,10,80,30">About</a></nav>
  </header>
  <main id="main" data-rect="0,60,390,500">
    <h1 data-rect="0,70,300,40">Emergency plumbing in Springfield</h1>
    <p>Acme Plumbing answers emergency calls day and night.</p>
    <button id="book-cta" class="btn btn-primary" data-rect="10,200,140,44">Book a plumber</button>
    <a id="secondary-cta" class="btn" href="/quote" data-rect="10,900,140,44">Get a quote</a>
    <a id="tiny-link" href="/tiny" data-rect="10,400,20,20">Tiny</a>
    <a id="overlap-a" href="/a" data-rect="10,300,40,40">A</a>
    <a id="overlap-b" href="/b" data-rect="20,310,40,40">B</a>
    <footer>
      <address data-rect="0,500,300,40">12 Main Street, Springfield, 12345</address>
      <a href="tel:+15550100100" data-rect="0,540,120,30">Call us</a>
      <a href="mailto:hello@acme.test" data-rect="0,570,120,30">Email</a>
      <a href="https://wa.me/15550100100" data-rect="0,600,120,30">WhatsApp</a>
      <a href="https://maps.google.com/?q=Acme" data-rect="0,630,120,30">Directions</a>
      <a href="/privacy" data-rect="0,660,120,30">Privacy policy</a>
    </footer>
    <form id="contact-form" action="/contact" data-rect="0,700,390,160">
      <label for="email">Email address *</label>
      <input id="email" name="email" type="email" required aria-required="true" data-rect="0,720,250,32">
      <span id="message-label">Message</span>
      <textarea name="message" aria-labelledby="message-label" data-rect="0,760,250,40"></textarea>
      <input name="nickname" type="text" placeholder="Nickname" data-rect="0,810,250,32">
      <button type="submit" data-rect="0,850,120,36">Send message</button>
    </form>
    <img id="logo" src="/logo.png" alt="Acme Plumbing logo" data-rect="0,100,120,40">
    <img id="hero" src="/hero.jpg" alt="" data-rect="0,150,300,100">
    <img id="no-alt" src="/missing.jpg" data-rect="0,260,100,100">
  </main>
  <div id="cookie-banner" class="cookie-banner" style="position: fixed" data-rect="0,700,390,80">
    <p>We use cookies to improve the site.</p>
    <button id="accept-cookies">Accept all</button>
    <button id="reject-cookies">Reject</button>
  </div>
  <div id="promo" class="popup" data-rect="0,60,390,400">
    <button aria-label="Close">×</button>
  </div>
</body>
</html>`;

export const NO_MAIN_BODY_FIXTURE = `<!doctype html>
<html lang="fr"><head><title>Plain page</title><script>var hidden = 1;</script></head>
<body><p>Plain page text without a main element.</p><script>var ignored = 2;</script></body></html>`;

export const EMPTY_CONTENT_FIXTURE = `<!doctype html>
<html lang="en"><head><title>Empty</title></head>
<body><main></main><script>var onlyScript = 3;</script></body></html>`;

export const INVALID_JSON_LD_FIXTURE = `<!doctype html>
<html lang="en"><head><title>Invalid</title>
<script type="application/ld+json">{oops}</script>
</head><body><main><h1>Invalid schema</h1></main></body></html>`;
