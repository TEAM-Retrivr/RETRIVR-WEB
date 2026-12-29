import { readFileSync, writeFileSync } from "node:fs";

const config = JSON.parse(
  readFileSync(new URL("../src/lib/seo-pages.json", import.meta.url), "utf8"),
);
const output = new URL("../dist/", import.meta.url);
const index = new URL("index.html", output);
const template = readFileSync(index, "utf8");
const titleMarker = "<title>RETRIVR</title>";
if (template.split(titleMarker).length !== 2) {
  throw new Error("SEO HTML template must contain exactly one title marker");
}
const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const renderPage = (pathname, page) => {
  const url = `${config.origin}${pathname}`;
  const image = `${config.origin}${config.imagePath}`;
  const verification = pathname === "/"
    ? '\n    <meta name="google-site-verification" content="jYMObE8bbHk6wgRAtMngxty185Ko1-SqunJjSNDGxlw" />'
    : "";
  return `<title>${escape(page.title)}</title>${verification}
    <meta name="description" content="${escape(page.description)}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="ko_KR" />
    <meta property="og:site_name" content="${escape(config.siteName)}" />
    <meta property="og:title" content="${escape(page.title)}" />
    <meta property="og:description" content="${escape(page.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Retrivr 리트리버 로고" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escape(page.title)}" />
    <meta name="twitter:description" content="${escape(page.description)}" />
    <meta name="twitter:image" content="${image}" />`;
};
writeFileSync(
  index,
  template.replace(titleMarker, renderPage("/", config.pages["/"])),
);
writeFileSync(
  new URL("guide.html", output),
  template.replace(titleMarker, renderPage("/guide", config.pages["/guide"])),
);
// All non-public SPA routes retain the app shell and cannot be indexed.
writeFileSync(
  new URL("app.html", output),
  template.replace(
    titleMarker,
    `${titleMarker}\n    <meta name="robots" content="noindex, nofollow" />`,
  ),
);
// Build sitemap from the same public route allowlist, never from user/transaction URLs.
writeFileSync(
  new URL("sitemap.xml", output),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(
    config.pages,
  )
    .map((p) => `  <url><loc>${config.origin}${p}</loc></url>`)
    .join("\n")}\n</urlset>\n`,
);
