import { readFile } from 'fs/promises';
import path from 'path';
import { getPageSEO, getPageFile, getAllPaths } from '../../lib/cms.js';
import { enhanceHtml } from '../../lib/enhance.js';
import { buildSchema } from '../../lib/schema.js';

const ROOT = process.cwd();
const PAGES_DIR = path.join(ROOT, 'content', 'pages');

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function seoBlock(seo = {}, extra = '', pathname = '/') {
  const out = [];
  if (seo.description) out.push(`<meta name="description" content="${esc(seo.description)}">`);
  if (seo.keywords) out.push(`<meta name="keywords" content="${esc(seo.keywords)}">`);
  if (seo.og) {
    const og = seo.og;
    out.push(`<meta property="og:type" content="${esc(og.type || 'website')}">`);
    out.push(`<meta property="og:locale" content="he_IL">`);
    if (og.site_name) out.push(`<meta property="og:site_name" content="${esc(og.site_name)}">`);
    if (og.title) out.push(`<meta property="og:title" content="${esc(og.title)}">`);
    if (og.description) out.push(`<meta property="og:description" content="${esc(og.description)}">`);
    if (og.url) out.push(`<meta property="og:url" content="${esc(og.url)}">`);
    if (og.image) out.push(`<meta property="og:image" content="${esc(og.image)}">`);
  }
  if (seo.twitter) {
    out.push(`<meta name="twitter:card" content="summary_large_image">`);
    if (seo.twitter.title) out.push(`<meta name="twitter:title" content="${esc(seo.twitter.title)}">`);
    if (seo.twitter.description) out.push(`<meta name="twitter:description" content="${esc(seo.twitter.description)}">`);
    if (seo.twitter.image) out.push(`<meta name="twitter:image" content="${esc(seo.twitter.image)}">`);
  }
  for (const node of buildSchema(seo, extra, pathname)) {
    out.push(`<script type="application/ld+json">${JSON.stringify(node).replace(/</g, '\\u003c')}</script>`);
  }
  return out.join('\n');
}

function analyticsBlock() {
  // Vercel Web Analytics was removed: it is not enabled for the project, so its
  // script returned 404 on every page. GA4 covers analytics.
  const parts = [];
  // Google Analytics (GA4) — env var overrides the hardcoded default
  const gaId = process.env.NEXT_PUBLIC_GA_ID || process.env.GA_ID || 'G-VS8Z7VW605';
  if (gaId && /^G-/.test(gaId)) {
    parts.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script>`);
    parts.push(`<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');</script>`);
  }
  return parts.join('\n');
}

function applySEO(html, seo = {}, extra = '', pathname = '/') {
  html = html.replace(/<meta name="generator"[^>]*>\s*/g, '');
  // Large image previews in Search and Discover.
  const robots = '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">';
  html = /<meta name=['"]robots['"][^>]*>/.test(html)
    ? html.replace(/<meta name=['"]robots['"][^>]*>/, robots)
    : html.replace('</head>', robots + '\n</head>');
  if (seo.title) {
    const t = `<title>${esc(seo.title)}</title>`;
    html = /<title[^>]*>[\s\S]*?<\/title>/.test(html)
      ? html.replace(/<title[^>]*>[\s\S]*?<\/title>/, t)
      : html.replace('</head>', t + '\n</head>');
  }
  if (seo.canonical) {
    const c = `<link rel="canonical" href="${esc(seo.canonical)}">`;
    html = /<link[^>]*rel=["']canonical["'][^>]*>/.test(html)
      ? html.replace(/<link[^>]*rel=["']canonical["'][^>]*>/, c)
      : html.replace('</head>', c + '\n</head>');
  }
  const block = seoBlock(seo, extra, pathname) + '\n' + analyticsBlock();
  if (block.trim()) html = html.replace('</head>', block + '\n</head>');
  return html;
}

export const dynamic = 'force-static';

export async function generateStaticParams() {
  const paths = await getAllPaths();
  return paths.map((p) => ({ slug: p === '/' ? [] : p.split('/').filter(Boolean) }));
}

const GONE_PREFIXES = ['/opticam'];

export async function GET(_request, { params }) {
  const slug = (params.slug || []).map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  const pathname = slug.length === 0 ? '/' : '/' + slug.join('/');
  // Foreign URLs that were never ours (e.g. /opticam/...) answer 410 Gone so Google drops them.
  if (GONE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return notFound(410);
  }
  const file = await getPageFile(pathname);
  if (!file) {
    return notFound();
  }
  const seo = (await getPageSEO(pathname)) || {};
  const html = await readFile(path.join(PAGES_DIR, file), 'utf8');
  let extra = '';
  try {
    extra = await readFile(path.join(ROOT, 'content', 'extra', file), 'utf8');
  } catch {}
  const page = enhanceHtml(html, { title: seo.title, extra, schema: seo.schema });
  // FAQ markup can live in the added content or, for new articles, in the page itself.
  return new Response(applySEO(page, seo, extra || html, pathname), {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=86400',
    },
  });
}

async function notFound(status = 404) {
  try {
    const html = await readFile(path.join(PAGES_DIR, '_404.html'), 'utf8');
    const page = applySEO(enhanceHtml(html, { title: 'הדף לא נמצא' }), { title: 'הדף לא נמצא - סהר פרסום ותקשורת' })
      .replace(/<meta name=['"]robots['"][^>]*>/, '<meta name="robots" content="noindex">');
    return new Response(page, {
      status,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600' },
    });
  } catch {
    return new Response('Not Found', { status });
  }
}
