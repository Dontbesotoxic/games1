import { SITE } from '../data/site';

export function GET() {
  const base = SITE.url.replace(/\/+$/, "");
  const nl = String.fromCharCode(10);
  const body = ["User-agent: *", "Allow: /", "", "Sitemap: " + base + "/sitemap.xml", ""].join(nl);
  return new Response(body, { headers: { "Content-Type": "text/plain" } });
}