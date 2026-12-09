// Vista previa al compartir /propiedad/ID (WhatsApp, Facebook, Instagram, etc.).
// Esos sitios no ejecutan JavaScript: leen solo el HTML. Esta función agrega al HTML
// el título, la descripción y la foto de la propiedad antes de enviarlo.
// Solo lee Supabase con la clave pública (anon), igual que la web. Si algo falla, la página sale igual que siempre.
import {buildListings, OP_LABEL, esc} from "../../js/catalog-core.js";
import {SUPABASE_URL, SUPABASE_KEY} from "../../js/config.js";

const SITE = "https://braierpropiedades.com"; // dominio principal (www redirige acá)
const TIMEOUT_MS = 2500;

function get(path, signal){
  return fetch(SUPABASE_URL + path, {
    signal,
    headers: {apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json"},
    method: path.startsWith("/rest/v1/rpc/") ? "POST" : "GET",
    body: path.startsWith("/rest/v1/rpc/") ? "{}" : undefined,
  }).then(r => r.ok ? r.json() : []);
}

export async function findListing(id){
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const [rows, facets] = await Promise.all([
      get("/rest/v1/braier_properties?select=*,braier_property_images(url,alt,sort_order)&published=eq.true&order=sort_order", ctrl.signal),
      get("/rest/v1/rpc/braier_web_facets", ctrl.signal).catch(() => []),
    ]);
    const listings = buildListings((Array.isArray(rows) ? rows : []).filter(r => r.catalog_archived !== true), Array.isArray(facets) ? facets : []);
    return listings.find(l => l.ids.includes(id)) || null;
  } finally { clearTimeout(timer); }
}

// Foto liviana (1200×630, JPG) con el servicio de imágenes de Netlify: WhatsApp no muestra fotos muy pesadas.
export function shareImage(l){
  const src = l.images[0] && l.images[0].url;
  if(!src) return SITE + "/media/share/og.jpg";
  return SITE + "/.netlify/images?url=" + encodeURIComponent(src) + "&w=1200&h=630&fit=cover&fm=jpg&q=70";
}

export function previewTags(l){
  const available = l.offers.filter(o => o.available);
  const offers = available.length ? available : l.offers;
  const prices = offers.map(o => OP_LABEL[o.op] + ": " + o.label).join(" · ");
  const title = l.title;
  const desc = ((l.available ? prices : "Ya no está disponible") + (l.location ? ". " + l.location : "") + ". Braier Propiedades, Córdoba.").slice(0, 200);
  const url = SITE + "/propiedad/" + encodeURIComponent(l.id);
  const img = shareImage(l);
  return {
    title: title + " | Braier Propiedades",
    tags: [
      '<meta name="description" content="' + esc(desc) + '"/>',
      '<meta property="og:type" content="website"/>',
      '<meta property="og:locale" content="es_AR"/>',
      '<meta property="og:site_name" content="Braier Propiedades"/>',
      '<meta property="og:title" content="' + esc(title) + '"/>',
      '<meta property="og:description" content="' + esc(desc) + '"/>',
      '<meta property="og:url" content="' + esc(url) + '"/>',
      '<meta property="og:image" content="' + esc(img) + '"/>',
      '<meta property="og:image:secure_url" content="' + esc(img) + '"/>',
      '<meta property="og:image:type" content="image/jpeg"/>',
      '<meta property="og:image:width" content="1200"/>',
      '<meta property="og:image:height" content="630"/>',
      '<meta property="og:image:alt" content="' + esc(title) + '"/>',
      '<meta name="twitter:card" content="summary_large_image"/>',
      '<link rel="canonical" href="' + esc(url) + '"/>',
    ].join("\n"),
  };
}

export function injectHead(html, p){
  const cleaned = html
    .replace(/<title>[\s\S]*?<\/title>/i, "<title>" + esc(p.title) + "</title>")
    .replace(/<meta\s+(name="description"|property="og:[^"]*"|name="twitter:[^"]*")[^>]*>\s*/gi, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "");
  return cleaned.replace(/<\/title>/i, "</title>\n" + p.tags);
}

export default async (request, context) => {
  const res = await context.next();
  const m = new URL(request.url).pathname.match(/^\/propiedad\/([^/?#]+)/);
  if(!m || !res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return res;
  try {
    const l = await findListing(decodeURIComponent(m[1]));
    if(!l) return res;
    const html = injectHead(await res.text(), previewTags(l));
    const headers = new Headers(res.headers);
    headers.delete("content-length");
    headers.set("cache-control", "public, max-age=0, must-revalidate");
    return new Response(html, {status: res.status, headers});
  } catch (error) {
    console.log("vista previa:", error && error.message);
    return res;
  }
};

export const config = {path: "/propiedad/*"};
