import { GAMES } from '../data/games';
import { SITE } from '../data/site';

export function GET() {
  const base = SITE.url.replace(/\/+$/, "");
  const today = new Date().toISOString().slice(0, 10);
  const nl = String.fromCharCode(10);
  const rows = [
    "<url><loc>" + base + "/</loc><lastmod>" + today + "</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>",
    ...GAMES.map((g) => "<url><loc>" + base + "/play/" + g.slug + "</loc><lastmod>" + today + "</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>"),
  ];
  const xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" + nl + "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">" + nl + rows.join(nl) + nl + "</urlset>" + nl;
  return new Response(xml, { headers: { "Content-Type": "application/xml" } });
}