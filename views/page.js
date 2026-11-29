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

module.exports = function page(t, { siteUrl = '', langs = [] } = {}) {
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
<meta property="og:title" content="${esc(t.meta.title)}">
<meta property="og:description" content="${esc(t.meta.description)}">
<meta property="og:type" content="website">
${siteUrl ? `<link rel="canonical" href="${esc(abs(t.path))}">
${langs.map((l) => `<link rel="alternate" hreflang="${l.lang}" href="${esc(abs(l.path))}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${esc(abs('/'))}">` : ''}
<link rel="icon" href="/assets/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,100..900&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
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
    <span class="nav-clock">${esc(t.nav.city)} — <span id="clock">--:--</span></span>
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
      <p class="hero-sub">${rich(t.hero.sub)}</p>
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
      <h2>${rich(t.forms.title)}</h2>
      <span class="mono">${esc(t.forms.label)}</span>
    </header>

    <div class="forms-panels">
${t.forms.panels.map((p, i) => `      <article class="form-panel" data-shape="${esc(p.shape)}">
        <h3><span>${esc(p.title)}</span></h3>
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
        <div><h3 class="proj-name">${esc(p.name)}</h3><span class="proj-role mono">${esc(p.role)}</span></div>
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
  <span>${esc(t.footer.tech)}</span>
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
