// Structured data for every page: the page's own node (enriched with image, author,
// publisher and dates), breadcrumbs, and an FAQ built from the page's added content.

const BASE = 'https://www.sahar-p.co.il';
const LOGO = `${BASE}/assets/wp-content/uploads/2025/04/logo-1.png`;

export const AUTHOR = {
  '@type': 'Person',
  name: 'קובי סהר',
  jobTitle: 'בעלים ומנהל, סהר פרסום ותקשורת',
  url: `${BASE}/${encodeURI('אודות')}/`,
  worksFor: { '@type': 'Organization', name: 'סהר פרסום ותקשורת', url: `${BASE}/` },
};

export const PUBLISHER = {
  '@type': 'Organization',
  name: 'סהר פרסום ותקשורת',
  url: `${BASE}/`,
  logo: { '@type': 'ImageObject', url: LOGO },
};

const ARTICLE_TYPES = new Set(['BlogPosting', 'Article', 'NewsArticle']);

function decodeEntities(s) {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function faqFromExtra(extra = '') {
  const out = [];
  const re = /<details[^>]*class="[^"]*sahar-faq__item[^"]*"[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g;
  let m;
  while ((m = re.exec(extra))) {
    const q = decodeEntities(m[1]);
    const a = decodeEntities(m[2]);
    if (q && a) out.push({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } });
  }
  return out;
}

function pageName(seo) {
  return String(seo.title || '')
    .split(' | ')[0]
    .replace(/\s+[-–]\s+סהר פרסום(?: ותקשורת)?$/, '')
    .trim();
}

export function buildSchema(seo = {}, extra = '', pathname = '/') {
  const nodes = [];
  const image = seo.og && seo.og.image;
  const url = seo.canonical || `${BASE}${encodeURI(pathname === '/' ? '/' : pathname + '/')}`;

  if (seo.schema && typeof seo.schema === 'object' && !Array.isArray(seo.schema)) {
    const node = { ...seo.schema };
    if (!node.url) node.url = url;
    if (image && !node.image) node.image = [image];
    if (ARTICLE_TYPES.has(node['@type'])) {
      node.headline = pageName(seo) || node.headline;
      node.author = AUTHOR;
      node.publisher = PUBLISHER;
      node.mainEntityOfPage = { '@type': 'WebPage', '@id': url };
      if (!node.dateModified && node.datePublished) node.dateModified = node.datePublished;
    }
    nodes.push(node);
  } else if (seo.schema) {
    nodes.push(seo.schema);
  }

  if (pathname !== '/') {
    nodes.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'סהר פרסום ותקשורת', item: `${BASE}/` },
        { '@type': 'ListItem', position: 2, name: pageName(seo) || pathname.replace(/^\/|\/$/g, ''), item: url },
      ],
    });
  }

  const faq = faqFromExtra(extra);
  if (faq.length) {
    nodes.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq });
  }
  return nodes;
}
