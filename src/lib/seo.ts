import seo from "./seo-pages.json";

type PublicPath = keyof typeof seo.pages;

const setElement = (
  selector: string,
  tag: "meta" | "link",
  attributes: Record<string, string> | null,
) => {
  const existing = Array.from(document.head.querySelectorAll(selector));
  if (!attributes) {
    existing.forEach((element) => element.remove());
    return;
  }
  const element = existing.shift() ?? document.createElement(tag);
  existing.forEach((duplicate) => duplicate.remove());
  for (const [key, value] of Object.entries(attributes))
    element.setAttribute(key, value);
  if (!element.parentNode) document.head.appendChild(element);
};
const meta = (key: "name" | "property", name: string, content: string | null) =>
  setElement(
    `meta[${key}="${name}"]`,
    "meta",
    content === null ? null : { [key]: name, content },
  );

// Keep head metadata in sync after React Router navigation. Private and unknown
// routes never inherit the marketing titles, social tags, or canonical URL.
export const updatePageSeo = (pathname: string) => {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const page = Object.hasOwn(seo.pages, normalized)
    ? seo.pages[normalized as PublicPath]
    : null;
  const canonical = page ? `${seo.origin}${normalized}` : null;
  const production =
    window.location.hostname === "www.retrivr.kr" ||
    window.location.hostname === "retrivr.kr";
  const image = page ? `${seo.origin}${seo.imagePath}` : null;
  document.title = page?.title ?? "RETRIVR";
  document.documentElement.lang = "ko";
  meta("name", "description", page?.description ?? null);
  meta("name", "robots", page && production ? null : "noindex, nofollow");
  setElement(
    'link[rel="canonical"]',
    "link",
    canonical ? { rel: "canonical", href: canonical } : null,
  );
  const og: Record<string, string | null> = {
    type: page ? "website" : null,
    locale: page ? "ko_KR" : null,
    site_name: page ? seo.siteName : null,
    title: page?.title ?? null,
    description: page?.description ?? null,
    url: canonical,
    image,
    "image:width": page ? "1200" : null,
    "image:height": page ? "630" : null,
    "image:alt": page ? "Retrivr 리트리버 로고" : null,
  };
  for (const [key, value] of Object.entries(og))
    meta("property", `og:${key}`, value);
  const twitter: Record<string, string | null> = {
    card: page ? "summary_large_image" : null,
    title: page?.title ?? null,
    description: page?.description ?? null,
    image,
  };
  for (const [key, value] of Object.entries(twitter))
    meta("name", `twitter:${key}`, value);
};
