// Panel de fotos: elegir, ordenar, sumar y sacar las fotos de cada propiedad desde el celular.
// Solo toca las fotos (braier_property_images). Precio, textos y estado se cambian en el CRM.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm";
import { BUCKET, SUPABASE_KEY, SUPABASE_URL } from "../js/config.js";

const db = createClient(SUPABASE_URL, SUPABASE_KEY), $ = id => document.getElementById(id);
const LADO = 1800, CALIDAD = .8, JUNTAS = 2;
const TABS = [["Disponible", "Disponibles"], ["Reservada", "Reservadas"], ["sin", "Sin fotos"], ["", "Todas"]];
let props = [], drives = {}, tab = "Disponible", cual = null, fotos = [], antes = [], orden = null, abierta = null, guardando = false, reloj, vuelta = 0;

const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = v => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Miniaturas livianas: la pantalla no se traba aunque haya muchas fotos.
const mini = (url, w) => /braierpropiedades\.com$|netlify\.app$/.test(location.hostname) ? "/.netlify/images?url=" + encodeURIComponent(url) + "&w=" + w + "&fm=webp&q=65" : url;
const ordenadas = p => [...(p.braier_property_images || [])].sort((a, b) => a.sort_order - b.sort_order);
const ver = id => { ["entrar", "lista", "editor"].forEach(x => { $(x).hidden = x !== id; }); };
function avisar(t) { $("aviso").textContent = t; $("aviso").hidden = false; clearTimeout(reloj); reloj = setTimeout(() => { $("aviso").hidden = true; }, 3500); }
function estados(p) { const o = Object.values(p.commercial_offers || {}).map(x => x.commercial_status).filter(Boolean); return o.length ? o : [p.commercial_status || "Disponible"]; }
const estado = p => { const e = estados(p); return ["Disponible", "Reservada"].find(x => e.includes(x)) || e[0]; };
const operaciones = p => { const o = Object.keys(p.commercial_offers || {}); return (o.length ? o : [p.operation]).join(" y "); };

// ---------- Entrar ----------
async function esAdmin() {
  const { data } = await db.auth.getSession(), u = data.session?.user;
  if (!u) return false;
  const r = await db.from("braier_admins").select("email").eq("user_id", u.id).maybeSingle();
  if (r.error) throw r.error;
  if (!r.data) { await db.auth.signOut(); return false; }
  return true;
}
function errorEntrar(t) { $("errorEntrar").hidden = !t; $("errorEntrar").textContent = t || ""; }
$("formEntrar").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.currentTarget, b = f.querySelector("button"); errorEntrar(""); b.disabled = true; b.textContent = "Entrando…";
  try {
    const { error } = await db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) errorEntrar(/fetch|network/i.test(error.message) ? "No hay conexión. Probá de nuevo." : "El mail o la contraseña no coinciden.");
    else if (!await esAdmin()) errorEntrar("Esta cuenta no puede administrar las fotos.");
    else { f.password.value = ""; await abrirLista(); }
  } catch { errorEntrar("No hay conexión. Probá de nuevo."); }
  b.disabled = false; b.textContent = "Entrar";
});
$("salir").addEventListener("click", async () => { await db.auth.signOut(); ver("entrar"); });

// ---------- Lista ----------
async function traer() {
  const [p, d] = await Promise.all([
    db.from("braier_properties").select("id,card_title,location,operation,commercial_status,commercial_offers,published,catalog_archived,braier_property_images(id,url,alt,sort_order)").order("sort_order"),
    db.from("crm_offer_details").select("property_id,drive_url"),
  ]);
  if (p.error) throw p.error;
  props = (p.data || []).filter(x => !x.catalog_archived);
  drives = {}; (d.data || []).forEach(x => { if (/^https:\/\/drive\.google\.com\//.test(x.drive_url || "")) drives[x.property_id] = x.drive_url; });
}
async function abrirLista() {
  ver("lista"); $("props").innerHTML = '<p class="vacio">Cargando…</p>';
  try { await traer(); pintarLista(); } catch { $("props").innerHTML = '<p class="vacio">No se pudieron traer las propiedades. <button class="bt" type="button" id="otra">Probar de nuevo</button></p>'; $("otra").onclick = abrirLista; }
}
function pintarLista() {
  $("tabs").innerHTML = TABS.map(([k, t]) => `<button class="bt${tab === k ? " on" : ""}" type="button" data-tab="${k}" aria-pressed="${tab === k}">${t}</button>`).join("");
  const q = norm($("buscar").value.trim());
  const L = props.filter(p => q ? norm(p.card_title + " " + p.location).includes(q) : !tab || (tab === "sin" ? !(p.braier_property_images || []).length : estado(p) === tab));
  $("props").innerHTML = L.map(p => {
    const f = ordenadas(p), n = f.length;
    return `<button class="prop" type="button" data-id="${esc(p.id)}">${n ? `<img alt="" loading="lazy" decoding="async" src="${esc(mini(f[0].url, 240))}"/>` : '<span class="nada">Sin fotos</span>'}<span><strong>${esc(p.card_title)}</strong><small>${esc(operaciones(p))} · ${esc(estado(p))} · ${n} foto${n === 1 ? "" : "s"}${p.published ? "" : " · oculta"}</small></span><i aria-hidden="true">›</i></button>`;
  }).join("") || '<p class="vacio">No hay propiedades para mostrar.</p>';
}
$("buscar").addEventListener("input", pintarLista);
$("tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; $("buscar").value = ""; pintarLista(); } });
$("props").addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (b) { vuelta = scrollY; history.pushState({ foto: 1 }, ""); abrir(props.find(p => p.id === b.dataset.id)); } });

// ---------- Fotos de una propiedad ----------
let sigue = 0;
function cargar(p) { cual = p; antes = ordenadas(p); fotos = antes.map(f => ({ k: ++sigue, id: f.id, url: f.url, alt: f.alt })); orden = null; }
function abrir(p) {
  cargar(p); $("nombre").textContent = p.card_title;
  $("drive").hidden = !drives[p.id]; if (drives[p.id]) $("drive").href = drives[p.id];
  $("verFicha").hidden = !p.published; $("verFicha").href = "/propiedad/" + encodeURIComponent(p.id);
  ver("editor"); scrollTo(0, 0); pintar();
}
const hayCambios = () => fotos.length !== antes.length || fotos.some((f, i) => f.id !== antes[i]?.id);
const subiendo = () => fotos.some(f => f.estado === "subiendo" || f.estado === "espera");
function pintar() {
  $("ordenar").classList.toggle("on", !!orden); $("ordenar").textContent = orden ? "Listo" : "Ordenar tocando"; $("ordenar").disabled = fotos.length < 2 || guardando;
  $("ayuda").textContent = orden ? "Tocá las fotos en el orden que quieras. La primera es la portada. Las que no toques quedan después." : fotos.length ? "Tocá una foto para ponerla de portada, moverla o sacarla." : "Todavía no hay fotos. Tocá Agregar.";
  const g = $("grilla"), viejos = new Map([...g.querySelectorAll(".foto")].map(n => [n.dataset.k, n]));
  // Se reusan los cuadros ya dibujados: al reordenar no se vuelve a bajar ninguna foto.
  g.replaceChildren(...fotos.map((f, i) => {
    let n = viejos.get(String(f.k));
    if (!n) { n = document.createElement("button"); n.type = "button"; n.dataset.k = f.k; n.innerHTML = `<img alt="" loading="lazy" decoding="async" src="${esc(f.previa || mini(f.url, 360))}"/><b></b><em></em>`; }
    const e = orden ? orden.indexOf(f.k) : -1;
    n.className = "foto" + (orden ? (e >= 0 ? " elegida" : " sin") : i === 0 ? " portada" : "") + (f.estado === "mal" ? " mal" : f.estado ? " subiendo" : "");
    n.querySelector("b").textContent = orden ? (e >= 0 ? e + 1 : "·") : i === 0 ? "Portada" : i + 1;
    const em = n.querySelector("em"); em.hidden = !f.estado; em.textContent = f.estado === "mal" ? "No subió. Tocá para reintentar" : "Subiendo…";
    n.setAttribute("aria-label", "Foto " + (i + 1)); return n;
  }), ...(orden ? [] : [mas]));
  $("guardar").hidden = !(orden || hayCambios()); $("btGuardar").disabled = guardando || subiendo(); $("deshacer").disabled = guardando;
  $("btGuardar").textContent = guardando ? "Guardando…" : subiendo() ? "Subiendo fotos…" : "Guardar cambios";
}
const mas = document.createElement("button"); mas.type = "button"; mas.className = "mas"; mas.innerHTML = '<span aria-hidden="true">+</span>Agregar'; mas.onclick = () => { if (!guardando) $("archivos").click(); };
function aplicarOrden() { if (!orden) return; const t = orden.map(k => fotos.find(f => f.k === k)).filter(Boolean); fotos = [...t, ...fotos.filter(f => !orden.includes(f.k))]; orden = null; }
$("ordenar").addEventListener("click", () => { if (orden) aplicarOrden(); else orden = []; pintar(); });
$("grilla").addEventListener("click", e => {
  const n = e.target.closest(".foto"); if (!n || guardando) return; const k = Number(n.dataset.k), f = fotos.find(x => x.k === k);
  if (orden) { const i = orden.indexOf(k); if (i >= 0) orden.splice(i, 1); else orden.push(k); return pintar(); }
  if (f.estado === "mal") { f.estado = "espera"; pintar(); return cola(); }
  abierta = k; pintarHoja(); $("hoja").hidden = false;
});
function pintarHoja() { const i = fotos.findIndex(f => f.k === abierta), f = fotos[i]; if (!f) { $("hoja").hidden = true; return; }
  const src = f.previa || mini(f.url, 900); if ($("hojaFoto").getAttribute("src") !== src) $("hojaFoto").src = src;
  const b = x => $("hoja").querySelector(`[data-h=${x}]`); b("portada").disabled = b("antes").disabled = i === 0; b("portada").textContent = i === 0 ? "Es la portada" : "Poner de portada"; b("despues").disabled = i === fotos.length - 1; }
$("hoja").addEventListener("click", e => {
  if (e.target === $("hoja")) { $("hoja").hidden = true; return; }
  const a = e.target.closest("[data-h]")?.dataset.h; if (!a) return;
  const i = fotos.findIndex(f => f.k === abierta), mover = j => { const [f] = fotos.splice(i, 1); fotos.splice(j, 0, f); };
  if (a === "portada") mover(0); if (a === "antes") mover(i - 1); if (a === "despues") mover(i + 1);
  if (a === "sacar") { const [f] = fotos.splice(i, 1); f.fuera = true; avisar("La sacaste. Se confirma al guardar."); }
  if (a === "antes" || a === "despues") pintarHoja(); else $("hoja").hidden = true;
  pintar();
});

// ---------- Agregar ----------
async function achicar(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const r = Math.min(1, LADO / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(im.naturalWidth * r); c.height = Math.round(im.naturalHeight * r);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(o => c.toBlob(o, "image/jpeg", CALIDAD)); c.width = c.height = 0;
    if (!b) throw new Error("foto"); return b;
  } finally { URL.revokeObjectURL(url); }
}
$("archivos").addEventListener("change", e => {
  const nuevas = [...e.target.files].map(a => ({ k: ++sigue, archivo: a, prop: cual.id, alt: cual.card_title, estado: "espera", previa: "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" }));
  e.target.value = ""; fotos.push(...nuevas); pintar(); cola();
});
// De a dos por vez: el celular no se traba y se ve cómo van entrando.
function cola() {
  while (fotos.filter(f => f.estado === "subiendo").length < JUNTAS) {
    const f = fotos.find(x => x.estado === "espera"); if (!f) return; f.estado = "subiendo"; subir(f);
  }
}
async function subir(f) {
  try {
    if (!f.blob) { f.blob = await achicar(f.archivo); f.previa = URL.createObjectURL(f.blob); const n = $("grilla").querySelector(`[data-k="${f.k}"] img`); if (n) n.src = f.previa; }
    if (f.fuera) return;
    const ruta = f.prop + "/" + crypto.randomUUID() + ".jpg";
    const { error } = await db.storage.from(BUCKET).upload(ruta, f.blob, { contentType: "image/jpeg", upsert: false });
    if (error) throw error;
    f.url = SUPABASE_URL + "/storage/v1/object/public/" + BUCKET + "/" + ruta; f.estado = ""; f.archivo = f.blob = null;
  } catch { f.estado = "mal"; }
  if (cual && cual.id === f.prop) { pintar(); cola(); }
}

// ---------- Guardar ----------
$("btGuardar").addEventListener("click", async () => {
  aplicarOrden();
  if (fotos.some(f => f.estado === "mal")) { pintar(); return avisar("Hay una foto que no subió. Tocala para reintentar o sacala."); }
  if (!hayCambios()) { pintar(); return; }
  if (!fotos.length && !confirm("La propiedad va a quedar sin fotos en la web. ¿Seguimos?")) return;
  guardando = true; pintar();
  const id = cual.id, falla = r => { if (r.error) throw r.error; return r; };
  try {
    // Primero lo nuevo, después el orden y recién al final lo que se saca: si se corta, nunca se pierde una foto.
    for (const [i, f] of fotos.entries()) if (!f.id) f.id = falla(await db.from("braier_property_images").insert({ property_id: id, url: f.url, alt: f.alt || cual.card_title, sort_order: i }).select("id").single()).data.id;
    const movidas = fotos.map((f, i) => [f, i]).filter(([f, i]) => { const v = antes.find(x => x.id === f.id); return v && v.sort_order !== i; });
    (await Promise.all(movidas.map(([f, i]) => db.from("braier_property_images").update({ sort_order: i }).eq("id", f.id).select("id")))).forEach(r => { if (!falla(r).data.length) throw new Error("orden"); });
    const quitadas = antes.filter(a => !fotos.some(f => f.id === a.id));
    if (quitadas.length) {
      // Queda anotado qué se sacó (el archivo no se borra), para poder volver atrás.
      falla(await db.from("crm_changes").insert({ property_id: id, categoria: "Fotos", concepto: "Fotos sacadas de la web", valor_anterior: quitadas.map(q => q.url).join("\n"), valor_nuevo: "Quedan " + fotos.length, created_by: "Panel de fotos" }));
      falla(await db.from("braier_property_images").delete().in("id", quitadas.map(q => q.id)));
    }
    await traer(); cargar(props.find(p => p.id === id)); avisar("Listo. Ya está en la web.");
  } catch (e) {
    console.warn(e); avisar("No se pudo guardar todo. Revisá la conexión y tocá Guardar de nuevo.");
    // Se vuelve a leer lo que quedó, sin perder lo que estaba en pantalla.
    try { await traer(); const p = props.find(x => x.id === id); cual = p; antes = ordenadas(p); } catch { }
  }
  guardando = false; pintar();
});
$("deshacer").addEventListener("click", () => { fotos.forEach(f => { f.fuera = true; }); cargar(cual); pintar(); });
addEventListener("beforeunload", e => { if (!$("editor").hidden && (hayCambios() || guardando)) e.preventDefault(); });
$("atras").addEventListener("click", () => history.back());
addEventListener("popstate", () => {
  if ($("editor").hidden) return;
  if (!$("hoja").hidden) { $("hoja").hidden = true; history.pushState({ foto: 1 }, ""); return; }
  if (guardando || (hayCambios() && !confirm("Hay cambios sin guardar. ¿Salir igual?"))) { history.pushState({ foto: 1 }, ""); return; }
  fotos.forEach(f => { f.fuera = true; }); cual = null; ver("lista"); pintarLista(); scrollTo(0, vuelta);
});

esAdmin().then(ok => ok ? abrirLista() : ver("entrar"), () => { ver("entrar"); errorEntrar("No hay conexión. Probá de nuevo."); });
