import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const config = JSON.parse(read("src/lib/seo-pages.json"));
const vercel = JSON.parse(read("vercel.json"));
const files = { "/": "index.html", "/guide": "guide.html" };
const assetPattern = /(?:src|href)="(\/assets\/[^\"]+)"/g;
for (const [path, file] of Object.entries(files)) {
  test(`${path}: public metadata is available before JavaScript`, () => {
    const html = read(`dist/${file}`);
    const page = config.pages[path];
    assert.match(html, /<html lang="ko">/);
    assert.ok(html.includes(`<title>${page.title}</title>`));
    assert.ok(
      html.includes(`name="description" content="${page.description}"`),
    );
    assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1);
    assert.ok(html.includes(`rel="canonical" href="${config.origin}${path}"`));
    assert.ok(
      html.includes(`property="og:url" content="${config.origin}${path}"`),
    );
    assert.ok(
      html.includes(
        `property="og:image" content="${config.origin}${config.imagePath}"`,
      ),
    );
    assert.ok(
      html.includes('name="twitter:card" content="summary_large_image"'),
    );
    assert.doesNotMatch(html, /name="robots"[^>]*noindex/);
  });
}

test("non-public SPA fallback uses noindex without public canonical or social metadata", () => {
  const app = read("dist/app.html");
  assert.match(app, /<meta name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(app, /rel="canonical"|property="og:|name="twitter:/);
  assert.match(app, /<title>RETRIVR<\/title>/);
  assert.match(app, /<div id="root"><\/div>/);
});

test("all HTML variants share the same built JavaScript and styles", () => {
  const assets = (file) =>
    Array.from(read(`dist/${file}`).matchAll(assetPattern), (m) => m[1]);
  const root = assets("index.html");
  assert.ok(root.some((p) => p.endsWith(".js")));
  assert.ok(root.some((p) => p.endsWith(".css")));
  for (const file of ["guide.html", "app.html"])
    assert.deepEqual(assets(file), root);
  for (const asset of root)
    assert.ok(existsSync(new URL(`../dist${asset}`, import.meta.url)));
});

test("sitemap contains only the two canonical marketing routes", () => {
  const sitemap = read("dist/sitemap.xml");
  const urls = Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/g), (m) => m[1]);
  assert.deepEqual(urls, [config.origin + "/", config.origin + "/guide"]);
  assert.match(
    sitemap,
    /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/,
  );
  const robots = read("dist/robots.txt");
  assert.ok(robots.includes(`Sitemap: ${config.origin}/sitemap.xml`));
  assert.ok(robots.includes("Disallow: /api/"));
  // Do not block the crawler from reading the private shell's noindex rule.
  assert.doesNotMatch(robots, /^Disallow: \/\s*$/m);
});

test("Open Graph is a real 1200x630 public PNG", () => {
  const image = readFileSync(
    new URL(`../dist${config.imagePath}`, import.meta.url),
  );
  assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(image.readUInt32BE(16), 1200);
  assert.equal(image.readUInt32BE(20), 630);
});

test("Vercel preserves both API proxies and separates public pages from private fallback", () => {
  assert.deepEqual(vercel.rewrites.slice(0, 2), [
    {
      source: "/api/:path*",
      has: [{ type: "host", value: "retrivr-web.vercel.app" }],
      destination: "https://dev-api.retrivr-server.kr/api/:path*",
    },
    {
      source: "/api/:path*",
      destination: "https://retrivr-server.kr/api/:path*",
    },
  ]);
  assert.deepEqual(vercel.rewrites.slice(2), [
    { source: "/", destination: "/index.html" },
    { source: "/guide", destination: "/guide.html" },
    { source: "/guide/", destination: "/guide.html" },
    { source: "/(.*)", destination: "/app.html" },
  ]);
});

test("Vercel non-production hosts get noindex without blocking production", () => {
  const rule = vercel.headers.find((rule) =>
    rule.headers.some((header) => header.key === "X-Robots-Tag"),
  );
  assert.equal(rule.source, "/(.*)");
  assert.equal(rule.headers[0].value, "noindex, nofollow");
  const allowed = new RegExp(`^(?:${rule.missing[0].value})$`);
  for (const host of ["www.retrivr.kr", "retrivr.kr"])
    assert.ok(allowed.test(host));
  for (const host of [
    "retrivr-web.vercel.app",
    "retrivr-branch.vercel.app",
    "www.retrivrxkr",
    "evil.retrivr.kr",
    "www.retrivr.kr.evil.com",
  ])
    assert.ok(!allowed.test(host));
});

test("public HTML aliases redirect to their canonical paths", () => {
  assert.deepEqual(vercel.redirects, [
    { source: "/guide.html", destination: "/guide", permanent: true },
    { source: "/index.html", destination: "/", permanent: true },
  ]);
});

test("Google Search Console verification is emitted only in the canonical homepage HTML", () => {
  const home = read("dist/index.html");
  assert.match(home, /<head>[\s\S]*<meta name="google-site-verification" content="[A-Za-z0-9_-]+" \/>[\s\S]*<\/head>/);
  assert.equal((home.match(/name="google-site-verification"/g) ?? []).length, 1);
  for (const file of ["guide.html", "app.html"])
    assert.doesNotMatch(read(`dist/${file}`), /name="google-site-verification"/);
});
