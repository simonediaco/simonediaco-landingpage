'use strict';
// Renders the landing page for one language. Texts live in content/<lang>.json.
// In the JSON, *words between asterisks* become <em> (serif italic accent).

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rich = (s) => esc(s).replace(/\*(.+?)\*/g, '<em>$1</em>');
const chips = (list = []) => (list.length ? `<ul class="chips">${list.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : '');
const SOCIAL = [
  ['LinkedIn', 'https://www.linkedin.com/in/simone-diaco/'],
  ['GitHub', 'https://github.com/simonediaco'],
  ['Instagram', 'https://www.instagram.com/simone_diaco/'],
];
const pad = (n) => String(n).padStart(2, '0');
const OG_LOCALE = { it: 'it_IT', en: 'en_GB' };

// Structured data (schema.org) so search engines understand who this page is about and which topics it covers.
function jsonLd(t, abs, langs, modified) {
  const site = abs('/');
  const person = {
    '@type': 'Person',
    '@id': `${site}#person`,
    name: 'Simone Diaco',
    url: site,
    image: abs('/assets/og-image.png'),
    jobTitle: ['Software Engineer', 'Technical Lead'],
    description: t.meta.description,
    worksFor: { '@type': 'Organization', name: 'Datawizard' },
    alumniOf: { '@type': 'CollegeOrUniversity', name: 'Università degli Studi eCampus' },
    address: { '@type': 'PostalAddress', addressCountry: 'IT' },
    sameAs: SOCIAL.map(([, url]) => url),
    knowsAbout: [
      'OMOP CDM', 'HL7 FHIR', 'HAPI FHIR', 'ETL', 'Healthcare interoperability', 'Clinical data',
      'Digital health', 'Synthetic data', 'Python', 'Django', 'Node.js', 'PostgreSQL', 'MongoDB',
      'Flutter', 'Dart', 'JavaScript', 'React', 'Docker', 'Kubernetes', 'Keycloak', 'DevOps',
      'SNOMED CT', 'LOINC', 'IDMP', 'Federated data architecture', 'European Health Data Space',
      'AI-assisted software development',
    ],
  };
  const graph = [
    person,
    { '@type': 'WebSite', '@id': `${site}#website`, url: site, name: 'Simone Diaco — Fluid Developer',
      inLanguage: langs.map((l) => l.lang), publisher: { '@id': `${site}#person` } },
    { '@type': 'ProfilePage', '@id': `${abs(t.path)}#page`, url: abs(t.path), name: t.meta.title,
      description: t.meta.description, inLanguage: t.lang, isPartOf: { '@id': `${site}#website` },
      ...(modified ? { dateModified: modified } : {}),
      mainEntity: { '@id': `${site}#person` } },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

module.exports = function page(t, { siteUrl = '', langs = [], modified = '', verification = '', noindex = false } = {}) {
  const abs = (p) => (siteUrl ? siteUrl.replace(/\/$/, '') + p : p);
  const total = pad(t.forms.panels.length);
  // data the browser script needs (form messages, shape names); "<" escaped so it can't close the tag
  const clientData = JSON.stringify({
    lang: t.lang,
    panels: t.forms.panels.map((p) => p.title),
    button: t.contact.button,
    msgs: t.contact.msgs,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t.meta.title)}</title>
<meta name="description" content="${esc(t.meta.description)}">
<meta name="author" content="Simone Diaco">
${t.meta.keywords ? `<meta name="keywords" content="${esc(t.meta.keywords)}">` : ''}
<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1'}">
${verification ? `<meta name="google-site-verification" content="${esc(verification)}">` : ''}
<meta name="theme-color" content="#07070b">
${siteUrl ? `<link rel="canonical" href="${esc(abs(t.path))}">
${langs.map((l) => `<link rel="alternate" hreflang="${l.lang}" href="${esc(abs(l.path))}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${esc(abs('/'))}">` : ''}
<meta property="og:type" content="profile">
<meta property="og:site_name" content="Simone Diaco">
<meta property="og:title" content="${esc(t.meta.title)}">
<meta property="og:description" content="${esc(t.meta.description)}">
<meta property="og:url" content="${esc(abs(t.path))}">
<meta property="og:image" content="${esc(abs('/assets/og-image.png'))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Simone Diaco — Fluid Developer">
<meta property="og:locale" content="${OG_LOCALE[t.lang] || t.lang}">
${langs.filter((l) => l.lang !== t.lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l.lang] || l.lang}">`).join('\n')}
<meta property="profile:first_name" content="Simone">
<meta property="profile:last_name" content="Diaco">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(t.meta.title)}">
<meta name="twitter:description" content="${esc(t.meta.description)}">
<meta name="twitter:image" content="${esc(abs('/assets/og-image.png'))}">
<script type="application/ld+json">${jsonLd(t, abs, langs, modified)}</script>
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/assets/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preload" href="/fonts/anybody/anybody-latin-standard-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/fonts.css">
<link rel="stylesheet" href="/vendor/lenis/lenis.css">
<link rel="stylesheet" href="/css/site.css">
</head>
<body>
<canvas id="liquid" aria-hidden="true"></canvas>
<div class="grain" aria-hidden="true"></div>

<nav class="nav mono" aria-label="${esc(t.nav.label)}">
  <a href="#top" class="brand"><span class="dot"></span>Simone Diaco</a>
  <ul>
    <li><a href="#forme">${esc(t.nav.forms)}</a></li>
    <li><a href="#percorso">${esc(t.nav.journey)}</a></li>
    <li><a href="#contatti">${esc(t.nav.contact)}</a></li>
  </ul>
  <div class="nav-end">
    <span class="langs">${langs.map((l) => `<a href="${l.path}" hreflang="${l.lang}" lang="${l.lang}"${l.lang === t.lang ? ' aria-current="page"' : ''}>${l.lang.toUpperCase()}</a>`).join('<i>/</i>')}</span>
  </div>
</nav>

<main>
  <section class="hero" id="top" data-scene="hero">
    <span class="anchor" aria-hidden="true"></span>
    <div class="hero-main">
      <p class="eyebrow mono">${t.hero.eyebrow.map((e) => `<span>${esc(e)}</span>`).join('')}</p>
      <h1 class="hero-title" aria-label="Simone Diaco">
        <span class="line" data-pressure>Simone</span>
        <span class="line" data-pressure>Diaco</span>
      </h1>
      <p class="hero-sub">${t.hero.sub.split('\n').map((l, i) => (i ? `<span class="nb">${rich(l)}</span>` : rich(l))).join('<br>')}</p>
    </div>
    <div class="hero-foot mono">
      <span class="scroll-cue"><i></i>${esc(t.hero.scroll)}</span>
      <span class="cursor-hint">${esc(t.hero.cursor)}</span>
    </div>
  </section>

  <section class="manifesto" data-scene="river">
    <div class="wrap">
      <span class="label mono">${esc(t.brief.label)}</span>
      <p class="manifesto-text" id="manifesto">${rich(t.brief.text)}</p>
    </div>
  </section>

  <section class="forms" id="forme" data-scene="forms">
    <header class="forms-head">
      <div class="forms-title">
        <h2>${rich(t.forms.title)}</h2>
        ${t.forms.subtitle ? `<p class="forms-sub">${rich(t.forms.subtitle)}</p>` : ''}
      </div>
      <span class="mono">${esc(t.forms.label)}</span>
    </header>

    <div class="forms-panels">
${t.forms.panels.map((p, i) => `      <article class="form-panel" data-shape="${esc(p.shape)}">
        <h3><span>${p.title.split(' ').map((w) => `<span class="w">${esc(w)}</span>`).join(' ')}</span></h3>
        <p class="tag">${rich(p.tag)}</p>
        <p>${rich(p.text)}</p>
        ${chips(p.chips)}
      </article>`).join('\n')}
    </div>

    <div class="forms-liquid" aria-hidden="true">
      <span class="anchor"></span>
      <span class="shape-label mono"><b id="shapeName">${esc(t.forms.panels[0].title)}</b> · <span id="formCount">01 / ${total}</span></span>
    </div>

    <div class="forms-progress" aria-hidden="true">
      ${t.forms.panels.map(() => '<span><i></i></span>').join('')}
    </div>
  </section>

  <section class="marquee" aria-label="${esc(t.marquee.label)}" data-scene="splash">
${t.marquee.rows.map((row, r) => `    <div class="mq-row" data-dir="${r % 2 ? -1 : 1}">
      ${row.map((w, i) => `<span${(i + r) % 2 ? ' class="o"' : ''}>${esc(w)}</span>`).join('')}
    </div>`).join('\n')}
  </section>

  <section class="journey" id="percorso" data-scene="stream">
    <span class="anchor" aria-hidden="true"></span>
    <header class="journey-head">
      <span class="mono">${esc(t.journey.label)}</span>
      <h2>${rich(t.journey.title)}</h2>
      <p class="journey-intro">${rich(t.journey.intro)}</p>
    </header>

    <ol class="projects">
${t.journey.projects.map((p) => `      <li class="proj">
        <span class="proj-years mono">${esc(p.years)}</span>
        <div><h3 class="proj-name">${esc(p.name)}</h3>${p.program ? `<span class="proj-role mono">${esc(p.program)}</span>` : ''}</div>
        <div class="proj-body">
          <p class="proj-desc">${rich(p.text)}</p>
          ${chips(p.chips)}
        </div>
      </li>`).join('\n')}
    </ol>

    <div class="studies">
      <header class="studies-head">
        <span class="mono">${esc(t.journey.studiesLabel)}</span>
        <h3>${rich(t.journey.studiesTitle)}</h3>
      </header>
      <ul class="study-grid">
${t.journey.studies.map((s) => `        <li><span class="mono">${esc(s.years)}</span><h4>${esc(s.title)}</h4><p>${esc(s.place)}</p></li>`).join('\n')}
      </ul>
    </div>
  </section>

  <section class="contact" id="contatti" data-scene="merge">
    <span class="mono">${esc(t.contact.label)}</span>
    <h2 class="contact-title" id="contactTitle">${rich(t.contact.title)}</h2>
    <form class="contact-form" id="contactForm" action="/api/contact" method="post" novalidate>
      <div class="fields">
        <label class="field"><span class="mono">${esc(t.contact.fields.name)}</span><input name="name" required maxlength="100" autocomplete="name"></label>
        <label class="field"><span class="mono">${esc(t.contact.fields.email)}</span><input type="email" name="email" required maxlength="254" autocomplete="email"></label>
        <label class="field field-wide"><span class="mono">${esc(t.contact.fields.message)}</span><textarea name="message" rows="3" required minlength="10" maxlength="5000"></textarea></label>
        <label class="hp" aria-hidden="true">${esc(t.contact.fields.honeypot)} <input name="website" tabindex="-1" autocomplete="off"></label>
      </div>
      <button class="drop-btn" id="dropBtn" type="submit"><span>${esc(t.contact.button.idle)}</span></button>
      <p class="form-status mono" id="formStatus" role="status" aria-live="polite"></p>
    </form>
    <div class="contact-meta mono">
      <a href="mailto:simodiaco@gmail.com">simodiaco@gmail.com</a>
      ${SOCIAL.map(([name, url]) => `<a href="${url}" target="_blank" rel="noopener">${name} ↗</a>`).join('\n      ')}
      <span>${esc(t.contact.city)}</span>
    </div>
  </section>
</main>

<footer class="mono">
  <span>© ${new Date().getFullYear()} Simone Diaco</span>
</footer>

<script type="application/json" id="i18n">${clientData}</script>
<script src="/vendor/gsap/gsap.min.js"></script>
<script src="/vendor/gsap/ScrollTrigger.min.js"></script>
<script src="/vendor/gsap/SplitText.min.js"></script>
<script src="/vendor/lenis/lenis.min.js"></script>
<script src="/js/site.js"></script>
</body>
</html>
`;
};
