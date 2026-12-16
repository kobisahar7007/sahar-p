import { readFileSync } from 'fs';

// Pages removed or merged in the site cleanup (from → closest live page).
const removedPages = JSON.parse(readFileSync(new URL('./content/redirects.json', import.meta.url), 'utf8'));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  trailingSlash: true, // preserve WordPress-style trailing slashes (same URLs)
  async redirects() {
    // Pages removed in the cleanup: send visitors and Google to the closest live page.
    const moved = [
      ['/קטלוג-מוצרים', '/מוצרי-קד״מ'],
      ['/מסמכים-להורדה', '/מסמכים-להורדה-2'],
      ...removedPages.map((r) => [r.from, r.to]),
    ];
    return moved.flatMap(([from, to]) =>
      [...new Set([from, encodeURI(from), encodeURI(from).toLowerCase()])].map((source) => ({
        source: `${source}/`,
        destination: to === '/' ? '/' : encodeURI(`${to}/`),
        permanent: true,
      })),
    );
  },
};
export default nextConfig;
