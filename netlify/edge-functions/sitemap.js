// Lista para Google (sitemap.xml) armada en el momento con las propiedades publicadas.
// Así cada ficha (/propiedad/ID) aparece en Google sin tener que cargarla a mano.
// Solo lee Supabase con la clave pública (anon), igual que la web. Si algo falla, se sirve el sitemap.xml fijo.
import {buildListings} from "../../js/catalog-core.js";
import {SUPABASE_URL, SUPABASE_KEY} from "../../js/config.js";

const TIMEOUT_MS = 2500;

function get(path, signal){
  const rpc = path.startsWith("/rest/v1/rpc/");
  return fetch(SUPABASE_URL + path, {
    signal, method: rpc ? "POST" : "GET", body: rpc ? "{}" : undefined,
    headers: {apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json"},
  }).then(r => r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)));
}

const day = d => new Date(d || Date.now()).toISOString().slice(0, 10);

// Usa el mismo dominio por el que entró Google (con o sin www), así coinciden con los links de cada ficha.
export function sitemapXml(listings, SITE){
  const urls = [{loc: SITE + "/", lastmod: day(), freq: "daily", prio: "1.0"}];
  listings.filter(l => l.available).forEach(l => {
    const last = Math.max(...l.rows.map(r => Date.parse(r.updated_at || r.created_at) || 0));
    urls.push({loc: SITE + "/propiedad/" + encodeURIComponent(l.id), lastmod: day(last || undefined), freq: "weekly", prio: "0.8"});
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + urls.map(u => "  <url><loc>" + u.loc.replace(/&/g, "&amp;") + "</loc><lastmod>" + u.lastmod + "</lastmod><changefreq>" + u.freq + "</changefreq><priority>" + u.prio + "</priority></url>").join("\n")
    + "\n</urlset>\n";
}

export default async (request, context) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const [rows, facets] = await Promise.all([
      get("/rest/v1/braier_properties?select=*,braier_property_images(url,alt,sort_order)&published=eq.true&order=sort_order", ctrl.signal),
      get("/rest/v1/rpc/braier_web_facets", ctrl.signal).catch(() => []),
    ]);
    const listings = buildListings((Array.isArray(rows) ? rows : []).filter(r => r.catalog_archived !== true), Array.isArray(facets) ? facets : []);
    return new Response(sitemapXml(listings, new URL(request.url).origin), {headers: {"content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600"}});
  } catch (error) {
    console.log("sitemap:", error && error.message);
    return context.next();
  } finally { clearTimeout(timer); }
};

export const config = {path: "/sitemap.xml"};
