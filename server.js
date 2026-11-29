'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const nodemailer = require('nodemailer');

const {
  PORT = 3000,
  TRUST_PROXY = 'false',
  EMAIL_HOST,
  EMAIL_PORT = '465',
  EMAIL_USER,
  EMAIL_PASSWORD,
  RECIPIENT_EMAIL,
  SITE_URL = '',          // e.g. https://simonediaco.it — enables canonical/hreflang tags
  NODE_ENV,
} = process.env;

const app = express();
app.disable('x-powered-by');

// Behind a reverse proxy (nginx, Traefik, Caddy…) set TRUST_PROXY=1 so the rate limit sees the real client IP.
// Leave it false when the container is exposed directly, otherwise clients could spoof X-Forwarded-For.
app.set('trust proxy', TRUST_PROXY === 'false' ? false : Number(TRUST_PROXY) || TRUST_PROXY);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
    },
  },
}));

/* ---------- pages: one per language, texts from content/<lang>.json ---------- */
const page = require('./views/page');
const LANGS = ['it', 'en'];
const loadContent = () => Object.fromEntries(LANGS.map((l) =>
  [l, JSON.parse(fs.readFileSync(path.join(__dirname, 'content', `${l}.json`), 'utf8'))]));
const renderAll = () => {
  const content = loadContent();
  const langs = LANGS.map((l) => ({ lang: l, path: content[l].path }));
  return Object.fromEntries(LANGS.map((l) => [l, page(content[l], { siteUrl: SITE_URL, langs })]));
};
// production renders once at startup; in development texts are re-read on every request
const prerendered = NODE_ENV === 'production' ? renderAll() : null;
const sendPage = (res, lang, status = 200) => {
  const html = (prerendered || renderAll())[lang];
  res.status(status).set('Cache-Control', 'no-cache').type('html').send(html);
};
app.get('/', (req, res) => sendPage(res, 'it'));
app.get('/en', (req, res) => (req.path === '/en' ? res.redirect(301, '/en/') : sendPage(res, 'en')));

/* ---------- static ---------- */
const staticOpts = (maxAge) => ({
  maxAge,
  setHeaders: (res, file) => { if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); },
});
app.use('/vendor/gsap', express.static(path.join(__dirname, 'node_modules/gsap/dist'), staticOpts('30d')));
app.use('/vendor/lenis', express.static(path.join(__dirname, 'node_modules/lenis/dist'), staticOpts('30d')));
// no max-age on own files: browsers revalidate with ETag, so a new deploy is visible immediately
app.use(express.static(path.join(__dirname, 'public'), { ...staticOpts(0), index: false }));

app.get('/healthz', (req, res) => res.type('text').send('ok'));

/* ---------- contact form ---------- */
const mailReady = Boolean(EMAIL_HOST && EMAIL_USER && EMAIL_PASSWORD && RECIPIENT_EMAIL);
const transporter = mailReady
  ? nodemailer.createTransport({
      host: EMAIL_HOST,
      port: Number(EMAIL_PORT),
      secure: EMAIL_PORT === '465',
      auth: { user: EMAIL_USER, pass: EMAIL_PASSWORD },
    })
  : null;

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Troppi messaggi in poco tempo. Riprova più tardi.' },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = (s) => s.replace(/[\r\n\t]+/g, ' ').trim();

app.post('/api/contact', contactLimiter, express.json({ limit: '16kb' }), async (req, res) => {
  const body = req.body ?? {};
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const name = oneLine(str(body.name));
  const email = oneLine(str(body.email));
  const message = str(body.message);

  // Honeypot: bots fill every field. Pretend success so they don't retry.
  if (str(body.website)) return res.json({ success: true });

  if (!name || name.length > 100) return res.status(400).json({ success: false, message: 'Inserisci il tuo nome.' });
  if (!EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ success: false, message: "Controlla l'indirizzo email." });
  if (message.length < 10 || message.length > 5000) return res.status(400).json({ success: false, message: 'Il messaggio deve avere tra 10 e 5000 caratteri.' });

  if (!transporter) {
    console.error('contact: email is not configured (EMAIL_* / RECIPIENT_EMAIL missing)');
    return res.status(503).json({ success: false, message: 'Il form non è disponibile al momento.' });
  }

  try {
    await transporter.sendMail({
      from: { name: 'Sito simonediaco', address: EMAIL_USER },
      to: RECIPIENT_EMAIL,
      replyTo: { name, address: email },
      subject: `Nuovo messaggio da ${name}`.slice(0, 150),
      text: `Nome: ${name}\nEmail: ${email}\n\n${message}`,
      html: `<p><strong>Nome:</strong> ${escapeHtml(name)}<br><strong>Email:</strong> ${escapeHtml(email)}</p>`
          + `<p style="white-space:pre-line">${escapeHtml(message)}</p>`,
    });
    res.json({ success: true });
  } catch (err) {
    console.error('contact: send failed:', err.code || err.message);
    res.status(502).json({ success: false, message: 'Invio non riuscito.' });
  }
});

/* ---------- fallbacks ---------- */
app.use((req, res) => sendPage(res, req.path.startsWith('/en/') ? 'en' : 'it', 404));
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large' || err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Richiesta non valida.' });
  }
  console.error(err);
  res.status(500).json({ success: false, message: 'Errore del server.' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`listening on :${PORT}`);
  if (!transporter) console.warn('contact form disabled: set EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD, RECIPIENT_EMAIL');
  else transporter.verify().then(() => console.log('smtp ok')).catch((e) => console.error('smtp check failed:', e.code || e.message));
});

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
