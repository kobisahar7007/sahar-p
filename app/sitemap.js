import { readFile } from 'fs/promises';
import path from 'path';

export const dynamic = 'force-static';

const BASE = 'https://www.sahar-p.co.il';

export default async function sitemap() {
  const meta = JSON.parse(
    await readFile(path.join(process.cwd(), 'content', 'meta.json'), 'utf8'),
  );
  return Object.entries(meta.pages || {}).map(([p, v]) => {
    const sc = (v.seo && v.seo.schema) || {};
    const last = sc.dateModified || sc.datePublished;
    const img = v.seo && v.seo.og && v.seo.og.image;
    return {
    url: p === '/' ? BASE + '/' : BASE + encodeURI(p) + '/',
    ...(last ? { lastModified: last } : {}),
    ...(img && !/logo-1\.png$/.test(img) ? { images: [img] } : {}),
    changeFrequency: 'weekly',
    priority: p === '/' ? 1.0 : 0.7,
    };
  });
}
