/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  trailingSlash: true, // preserve WordPress-style trailing slashes (same URLs)
  async redirects() {
    // Pages removed in the cleanup: send visitors and Google to the closest live page.
    const moved = [
      ['/קטלוג-מוצרים', '/מוצרי-קד״מ'],
      ['/מסמכים-להורדה', '/מסמכים-להורדה-2'],
    ];
    return moved.flatMap(([from, to]) =>
      [...new Set([from, encodeURI(from), encodeURI(from).toLowerCase()])].map((source) => ({
        source: `${source}/`,
        destination: encodeURI(`${to}/`),
        permanent: true,
      })),
    );
  },
};
export default nextConfig;
