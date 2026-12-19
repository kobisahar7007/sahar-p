// Post-processing for the static WordPress/Elementor pages served from content/pages.
// Applied to every page at render time so fixes reach all pages without editing each file.
// Covers: legacy links/scripts cleanup, accessibility (landmarks, headings, link names,
// video), the contact form handler, and footer links to the legal pages.

export const ASSET_VERSION = '9';

export const LEGAL = {
  accessibility: { path: '/הצהרת-נגישות', label: 'הצהרת נגישות' },
  privacy: { path: '/מדיניות-פרטיות', label: 'מדיניות פרטיות' },
};

export const href = (p) => encodeURI(p + '/');

function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function stripTitle(t = '') {
  return t
    .replace(/&#8211;|&ndash;/g, '-')
    .split(' | ')[0]
    .replace(/\s+[–-]\s+סהר פרסום(?: ותקשורת)?$/, '')
    .trim();
}

const HE_MONTHS = ['בינואר', 'בפברואר', 'במרץ', 'באפריל', 'במאי', 'ביוני', 'ביולי', 'באוגוסט', 'בספטמבר', 'באוקטובר', 'בנובמבר', 'בדצמבר'];
function heDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${HE_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// Added content (content/extra/<page>.html) goes before the page's contact form,
// so the reader meets it while still reading about the topic.
function insertExtra(html, extra) {
  const block = `<section class="sahar-more" aria-label="מידע נוסף"><div class="sahar-doc">${extra}</div></section>`;
  const form = html.indexOf('<form');
  const main = html.indexOf('</main><!-- #content -->');
  if (form !== -1 && (main === -1 || form < main)) {
    const head = html.slice(0, form);
    const at = head.lastIndexOf('<div class="elementor-element');
    const parent = head.lastIndexOf('e-parent"');
    if (parent !== -1) {
      const start = head.lastIndexOf('<div', parent);
      if (start !== -1) return html.slice(0, start) + block + html.slice(start);
    }
    if (at !== -1) return html.slice(0, at) + block + html.slice(at);
  }
  if (main !== -1) return html.slice(0, main) + block + html.slice(main);
  return html;
}

export function enhanceHtml(html, { title, extra = '', schema } = {}) {
  // 1. Leftovers from the old WordPress host --------------------------------
  // Cloudflare Web Analytics beacon (posts to /cdn-cgi/rum, which no longer exists).
  html = html.replace(/<script[^>]*static\.cloudflareinsights\.com[^>]*>\s*<\/script>/g, '');
  // Head links to WordPress endpoints that no longer exist (feed, wp-json, xmlrpc, shortlink).
  html = html.replace(/<link\b[^>]*href=['"]https?:\/\/(?:www\.)?sahar-p\.co\.il\/(?:feed\/|wp-json|xmlrpc\.php|\?p=)[^>]*>\s*/g, '');
  // Internal links that point at the bare domain cost every visitor a redirect.
  html = html.replace(/(<a\b[^>]*?\shref=")https?:\/\/(?:www\.)?sahar-p\.co\.il(\/[^"]*)?"/g, (_m, pre, p) => `${pre}${p || '/'}"`);
  html = html.replace(/https:\\\/\\\/sahar-p\.co\.il/g, 'https:\\/\\/www.sahar-p.co.il');
  // The Elementor form posted to WordPress' admin-ajax, which is gone. Our script takes over.
  html = html.replace(/<input type="hidden" name="referer_title" value="[^"]*"\s*\/?>/g, '');

  // 2. Landmarks and headings -----------------------------------------------
  if (/<div\s+id="content" class="site-content">/.test(html) && html.includes('</div><!-- #content -->')) {
    html = html.replace(/<div\s+id="content" class="site-content">/, '<main id="content" class="site-content" tabindex="-1">');
    html = html.replace('</div><!-- #content -->', '</main><!-- #content -->');
  }
  if (!/<h1[\s>]/.test(html)) {
    const h1 = stripTitle(title) || 'סהר פרסום ותקשורת';
    html = html.replace(/(<main id="content"[^>]*>)/, `$1\n<h1 class="sahar-sr-only">${h1}</h1>`);
  }

  // 2b. Byline on articles: who wrote it and when it was last updated ----------
  if (schema && /^(BlogPosting|Article|NewsArticle)$/.test(schema['@type'] || '')) {
    const when = heDate(schema.dateModified || schema.datePublished || '');
    const label = schema.dateModified && schema.dateModified !== schema.datePublished ? 'עודכן' : 'פורסם';
    const byline = `<p class="sahar-byline">כתב: <a href="${href('/אודות')}">קובי סהר</a>${when ? `, ${label} ב־${when}` : ''}</p>`;
    html = html.replace(/(<h1\b[^>]*>[\s\S]*?<\/h1>)(\s*<\/div>)?/, (m) => m + byline);
  }

  // 2c. Added in-depth content ---------------------------------------------
  if (extra && extra.trim()) html = insertExtra(html, extra.trim());

  // 3. Links without an accessible name -------------------------------------
  // Site logo (image with empty alt inside a link to the home page).
  html = html.replace(
    /<a href="\/">(\s*<img[^>]*alt="")/g,
    '<a href="/" aria-label="סהר פרסום ותקשורת - לעמוד הבית">$1',
  );
  // Partner logo carousel: the link wraps a div with role=img.
  html = html.replace(
    /<a href="([^"]+)"( target="_blank")?>(\s*<div class="elementor-carousel-image "[^>]*aria-label="([^"]*)")/g,
    (_m, url, tgt, rest, label) => {
      let host = '';
      try { host = new URL(url, 'https://www.sahar-p.co.il').hostname.replace(/^www\./, ''); } catch {}
      const name = host && host !== 'sahar-p.co.il' ? host : label;
      const extra = tgt ? ' (נפתח בחלון חדש)' : '';
      return `<a href="${url}"${tgt || ''}${tgt ? ' rel="noopener"' : ''} aria-label="${escAttr(name + extra)}">${rest}`;
    },
  );

  // 4. Video ----------------------------------------------------------------
  // Don't download the 8MB clip until the visitor presses play.
  html = html.replace(/(<video class="elementor-video"[^>]*?)preload="metadata"/g, '$1preload="none"');

  // 5. Contact form: honeypot + privacy notice ------------------------------
  html = html.replace(
    /(<div class="elementor-field-group elementor-column elementor-field-type-submit)/g,
    `<div class="sahar-hp" aria-hidden="true"><label>אל תמלאו שדה זה<input type="text" name="sahar_hp" tabindex="-1" autocomplete="off"></label></div>` +
      `<p class="sahar-form-note">הפרטים ישמשו לחזרה אליך בלבד. פרטים נוספים ב<a href="${href(LEGAL.privacy.path)}">מדיניות הפרטיות</a>.</p>` +
      `<div class="sahar-form-status" role="status" aria-live="polite"></div>$1`,
  );
  html = html.replace(/(<input[^>]*name="form_fields\[name\]"[^>]*?)>/g, '$1 autocomplete="name">');
  html = html.replace(/(<input[^>]*name="form_fields\[email\]"[^>]*?)>/g, '$1 autocomplete="email">');
  html = html.replace(/(<input[^>]*type="tel"[^>]*?)>/g, '$1 autocomplete="tel">');

  // 6. Footer links to the legal pages --------------------------------------
  const legal =
    `<nav class="sahar-legal" aria-label="מידע משפטי">` +
    `<a href="${href(LEGAL.accessibility.path)}">${LEGAL.accessibility.label}</a>` +
    `<span aria-hidden="true">|</span>` +
    `<a href="${href(LEGAL.privacy.path)}">${LEGAL.privacy.label}</a>` +
    `</nav>`;
  const lastFooter = html.lastIndexOf('</footer>');
  if (lastFooter !== -1) {
    html = html.slice(0, lastFooter) + legal + html.slice(lastFooter);
  } else {
    html = html.replace('</body>', legal + '\n</body>');
  }

  // 7. Site-wide CSS/JS fixes -----------------------------------------------
  html = html.replace('</head>', `<link rel="stylesheet" href="/site-fixes.css?v=${ASSET_VERSION}">\n</head>`);
  html = html.replace('</body>', `<script src="/site-fixes.js?v=${ASSET_VERSION}" defer></script>\n</body>`);

  return html;
}
