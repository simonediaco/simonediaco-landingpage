# simonediaco — landing page

Landing page personale. Pagina statica (HTML/CSS/JS, nessun framework) con animazioni GSAP, smooth scroll Lenis e un liquido in WebGL2, servita da un piccolo server Express che gestisce anche il form di contatto.

## Struttura

```
server.js            Express: pagine IT (/) ed EN (/en/), file statici, header di sicurezza, POST /api/contact, /healthz
content/it.json      tutti i testi in italiano   ← per cambiare un testo si modifica solo qui
content/en.json      tutti i testi in inglese
views/page.js        template HTML della pagina (genera una pagina per lingua)
public/css/site.css
public/js/site.js    liquido WebGL, animazioni, form
public/assets/
```

Nei file di contenuto, le parole tra `*asterischi*` diventano corsivo colorato.
In produzione le pagine vengono generate una volta all'avvio: dopo aver cambiato un testo serve
`docker compose up -d --build`. In sviluppo (`npm run dev`) i testi vengono riletti a ogni richiesta.

GSAP e Lenis sono dipendenze npm, servite dal server su `/vendor/gsap` e `/vendor/lenis`: niente script da CDN di terze parti.

## Sviluppo

```bash
cp .env.example .env   # compila le credenziali SMTP
npm install
npm run dev            # http://localhost:3000, si riavvia quando cambi server.js
```

Senza credenziali SMTP il sito funziona lo stesso: il form risponde 503.

## Produzione

```bash
docker compose up -d --build
```

- Il file `.env` viene letto da docker compose in fase di avvio e **non** viene copiato nell'immagine (vedi `.dockerignore`).
- Se davanti c'è un reverse proxy che gestisce HTTPS, esponi la porta solo su `127.0.0.1` e imposta `TRUST_PROXY=1`, così il rate limit del form vede l'IP reale del client.
- `SITE_URL=https://simonediaco.com` nel `.env` attiva canonical, hreflang, `sitemap.xml`, il redirect `www` → dominio e gli URL assoluti di Open Graph.
- Opzionale: `GOOGLE_SITE_VERIFICATION=<token>` aggiunge il meta tag di verifica di Google Search Console (in alternativa al record DNS).
- SEO: meta e testi in `content/*.json`, dati strutturati (Person, WebSite, ProfilePage) generati in `views/page.js`, `robots.txt` e `sitemap.xml` generati dal server.
- I font sono self-hosted (pacchetti `@fontsource`, serviti su `/fonts`): nessuna richiesta a Google Fonts.
- Il form accetta 5 invii ogni 15 minuti per IP e ha un campo honeypot anti-bot. Le email arrivano a `RECIPIENT_EMAIL` con reply-to impostato sul mittente.
