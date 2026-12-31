// Datos del catálogo: lee Supabase y arma "fichas para el cliente".
// No escribe nada en la base. Lo usan la portada (site.js) y la página de cada propiedad (propiedad.js).
import {SUPABASE_URL, SUPABASE_KEY} from "./config.js";

export const WHATSAPP = "543517191888";
export const PHONE_LABEL = "+54 351 719 1888";
export const TYPE_ORDER = ["Casas","Departamentos","Locales","Terrenos","Galpones","Predios"];
export const OPS = ["Venta","Alquiler","Temporal"];
export const OP_LABEL = {Venta:"Venta", Alquiler:"Alquiler", Temporal:"Temporario"};
export const TYPE_ICON = {Casas:"cat-casas",Departamentos:"cat-departamentos",Locales:"cat-locales",Terrenos:"cat-terrenos",Galpones:"cat-galpones",Predios:"cat-predios"};
const TYPE_SINGULAR = {Casas:"Casa",Departamentos:"Departamento",Locales:"Local comercial",Terrenos:"Terreno",Galpones:"Nave industrial",Predios:"Predio"};
const NOT_AVAILABLE = /alquilad|reservad|vendid/i;
// Estado sin confirmar en el CRM: la web no lo muestra (el CRM manda; lo dudoso no se publica).
const HIDDEN_STATUS = /confirmar/i;
// Barrios que tilda cada botón atajo (los mismos que en el CRM).
export const ZONA_GRUPOS = {
  Noroeste: ["Valle Escondido","Cerro de las Rosas","Urca","Villa Belgrano","Las Palmas"],
  Centro: ["Centro","General Paz","Güemes","Nueva Córdoba","Cofico","Alta Córdoba"],
  Sur: ["Manantiales","Docta","Zona Sur / Quintas de los Nores","O'Higgins"],
};
// Solo para ordenar y para ubicar en los rangos de precio cuando se mezclan pesos y dólares (no se muestra en ningún lado).
// Arranca en un valor de respaldo y se actualiza con la cotización del día (dólar blue, venta).
let usdToArs = 1400;
export async function loadUsdRate(){
  try{
    const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),2500);
    const r=await fetch("https://dolarapi.com/v1/dolares/blue",{signal:ctrl.signal}); clearTimeout(t);
    const v=Number((await r.json()).venta);
    if(Number.isFinite(v)&&v>100){usdToArs=v;return true;}
  }catch{ /* queda el valor de respaldo */ }
  return false;
}

export function esc(value){return String(value ?? "").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
export function norm(value){return String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();}

// En una constante para que la función de vista previa (netlify/edge-functions) no intente empaquetar esta librería.
const SUPABASE_JS="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm";
let clientPromise=null;
async function client(){
  if(!clientPromise) clientPromise=import(SUPABASE_JS).then(({createClient})=>createClient(SUPABASE_URL,SUPABASE_KEY));
  return clientPromise;
}

// ---------- Precios ----------
export function parsePrice(label){
  const text=String(label ?? "").trim();
  if(!text || /consultar/i.test(text)) return {amount:null,currency:null};
  const currency=/u\$?s|usd|us\$|d[oó]lar/i.test(text)?"USD":"ARS";
  const match=text.match(/\d[\d.,]*/);
  if(!match) return {amount:null,currency:null};
  const amount=Number(match[0].replace(/[.,](?=\d{3}(\D|$))/g,"").replace(",","."));
  return Number.isFinite(amount)&&amount>0?{amount,currency}:{amount:null,currency:null};
}
export function priceLabel(label){
  const text=String(label ?? "").trim();
  if(!text) return "Consultar precio";
  // "740000" o "1.100.000" sin signo → "$740.000"
  if(/^\d[\d.]*$/.test(text)){
    const n=Number(text.replace(/\./g,""));
    return Number.isFinite(n)?"$"+n.toLocaleString("es-AR"):text;
  }
  return text;
}
export function sortValue(offer){
  if(!offer||offer.amount==null) return null;
  return offer.currency==="USD"?offer.amount*usdToArs:offer.amount;
}

// Orden de la web: primero lo más llamativo. Pesa el valor de la propiedad (el alquiler se lleva a un valor de venta aproximado),
// que tenga pileta, terraza, vista o jardín, y cuántas fotos hay. Si no tiene precio publicado, cuenta como una intermedia.
const LUCE=[[/(pileta|piscina) (privada|propia)/i,.7],[/pileta|piscina/i,.8],[/terraza|vista (panor|al lago|a las sierras|abierta|espectacular)|frente al lago/i,1],[/jard[ií]n|patio|parquizad|quincho/i,.5]];
export function realce(l){
  const valor=Math.max(0,...l.offers.filter(o=>o.available&&o.amount!=null).map(o=>(o.currency==="USD"?o.amount:o.amount/usdToArs)*(o.op==="Venta"?1:o.op==="Alquiler"?200:900/(Number(o.label.match(/(\d+) noches/i)?.[1])||1))));
  const texto=[l.rawTitle,l.description,l.meta.join(" ")].join(" ");
  return Math.min(5,(valor||100000)/100000)+LUCE.reduce((s,[re,n])=>s+(re.test(texto)?n:0),0)+Math.min(12,l.images.length)/12;
}
export const porRealce=lista=>lista.map(l=>[realce(l),l]).sort((a,b)=>b[0]-a[0]||a[1].sort-b[1].sort).map(x=>x[1]);

// ---------- Textos para el cliente (sin códigos internos de unidad) ----------
const UNIT_SEGMENT=/^(ph\s?\d+|mini-?loft\s?\d+|\d{1,2}|\d{1,2}[a-z]|\d\.º\s?[a-z]|\d[a-z](\s?\+\s?\d[a-z])+.*|unidad.*)$/i;
export function cleanLocation(location){
  return String(location ?? "")
    .replace(/📍/gu,"")
    .replace(/\((unidad|depto)[^)]*\)/gi,"")
    .split(/\s*[·|]\s*/)
    .map(part=>part.trim())
    .filter(part=>part && !UNIT_SEGMENT.test(part))
    .join(" · ");
}
function dormText(n){return n?(n+" dormitorio"+(n>1?"s":"")):"";}
export function clientTitle(row, facts){
  const raw=String(row.card_title||row.title||"").trim();
  const [head, ...restParts]=raw.split(/\s*·\s*/);
  let place=restParts.join(", ").replace(/,?\s*\d[a-z](\s*\+\s*\d[a-z])+/ig,"").trim();
  const zona=facts.zona||"";
  // ¿El título tiene un código de unidad? (Departamento 7, Mini-loft 12, Dúplex PH4, 3B, 4.º A, Local Cofico 1)
  const CODE="(ph\\s?\\d+|\\d\\.º\\s?[a-z]|\\d{1,2}[a-z]?)";
  const hasCode=!/dormitorio/i.test(head) && (new RegExp("^\\S+\\s+"+CODE+"(\\s|$)","i").test(head) || /\s\d{1,2}$/.test(head));
  let title=head;
  if(hasCode){
    const first=head.split(/\s+/)[0];
    const extra=head.replace(/^\S+\s*/,"").replace(new RegExp("^"+CODE+"(?=\\s|$)","i"),"").replace(/\s\d{1,2}$/,"").replace(/\bcofico\b/ig,"").replace(/\s{2,}/g," ").trim();
    const base=row.property_type==="Locales"?"Local comercial":(/^d[uú]plex$/i.test(first)?"Dúplex":/^mini/i.test(first)?"Mini-loft":TYPE_SINGULAR[row.property_type]||first);
    title=base+(facts.dorm&&row.property_type!=="Locales"?" de "+dormText(facts.dorm):"")+(extra?" "+extra:"");
    if(facts.m2) title+=", "+facts.m2+" m²";
  }
  if(zona && place && !norm(place).includes(norm(zona.split("/")[0].trim())) && !norm(zona).includes(norm(place))) place+=", "+zona.split("/")[0].trim();
  return place?title+" · "+place:title;
}

// ---------- Armado de fichas ----------
// El texto de relleno viejo nunca se muestra: confunde al cliente.
function notaLimpia(t){t=String(t||"").trim(); return /^informaci[oó]n\s+pr[oó]ximamente\.?$/i.test(t)?"":t;}
// Expensas del CRM (monto o "No paga"), por operación. Si la nota vieja también habla de expensas, manda el CRM y de la nota queda solo la aclaración.
function ponerExpensas(o,valor){
  valor=String(valor||"").trim(); if(!valor) return;
  if(/^no paga/i.test(valor)) o.exp={n:0,t:"Sin expensas"};
  else{const n=Number(valor.replace(/\D/g,"")); if(!(n>=1000)) return; o.exp={n,t:"$"+n.toLocaleString("es-AR")+" aprox."};}
  if(/^expensas/i.test(o.note)){
    const m=o.note.match(/^expensas[^$]*\$\s?\d[\d.]*\d(.*)$/is), extra=m?m[1].replace(/aproximadamente/i,"").replace(/^[\s.,]+|[\s.]+$/g,""):"";
    o.note=""; if(o.exp.n&&extra&&!/\$/.test(extra)) o.exp.t+=(extra[0]==="("?" ":", ")+extra;
  }
}
// El renglón de abajo del precio: "Expensas: $120.000 aprox."
export function expLine(l){
  const disp=l.offers.filter(o=>o.available), list=disp.length?disp:l.offers, con=list.filter(o=>o.exp);
  if(!con.length) return "";
  if(con.length===list.length&&con.every(o=>o.exp.t===con[0].exp.t)) return con[0].exp.n?"Expensas: "+con[0].exp.t:con[0].exp.t;
  return "Expensas: "+con.map(o=>OP_LABEL[o.op]+" "+(o.exp.n?o.exp.t:"no paga")).join(" · ");
}
function offersOf(row){
  return allOffersOf(row).filter(o=>!HIDDEN_STATUS.test(o.status));
}
function allOffersOf(row){
  const co=row.commercial_offers&&typeof row.commercial_offers==="object"?row.commercial_offers:null;
  const ops=co&&Object.keys(co).length?Object.keys(co).filter(op=>OPS.includes(op)):String(row.operation||"").split(/\s+/).filter(op=>OPS.includes(op));
  return ops.map(op=>{
    const data=co&&co[op]?co[op]:{};
    const label=priceLabel(data.price_label|| (ops.length===1?row.price_label:"") || "");
    const status=String(data.commercial_status||row.commercial_status||"Disponible");
    const {amount,currency}=parsePrice(label);
    return {op,label,status,available:!NOT_AVAILABLE.test(status),amount,currency,contract:data.contract||"",note:notaLimpia(data.note!=null?data.note:row.note),rowId:row.id,description:data.description||row.description||"",features:Array.isArray(data.features)?data.features:[],meta:Array.isArray(data.meta)?data.meta:[]};
  });
}
function factsOf(row, facetRows){
  const mine=facetRows.filter(f=>f.property_id===row.id);
  const pick=key=>{for(const f of mine){if(f[key]!=null&&String(f[key]).trim()!=="") return String(f[key]).trim();} return "";};
  const meta=(row.meta||[]).join(" ");
  const num=(value,re)=>{const m=String(value||"").match(/\d+/);if(m) return Number(m[0]);const mm=meta.match(re);return mm?Number(mm[1]):null;};
  return {
    zona:pick("zona"),
    dorm:num(pick("dormitorios"),/(\d+)\s*dormitorio/i),
    banos:num(pick("banos"),/(\d+)\s*baño/i),
    m2:num(pick("sup_cubierta"),/(\d+)\s*m²/i),
    cochera:/^(s[ií](?!n)|\d|cochera|cubierta|incluida|opcional|estacionamiento)/i.test(pick("cochera"))||(!pick("cochera")&&/cochera/i.test(meta)),
    cocheraTxt:/^estacionamiento/i.test(pick("cochera"))?"Estacionamiento":/^opcional/i.test(pick("cochera"))?"Cochera opcional":"",
    tot:Number((pick("sup_total").match(/\d+/)||[])[0])||null, piso:pick("piso"), orientacion:pick("orientacion"),
    mascotas:pick("mascotas"),
    antiguedad:pick("antiguedad"),
    // Ubicación para el mapa: solo si está cargada y confirmada. geo = "exacta" (dirección) o "barrio" (aproximada).
    lat:Number(pick("lat"))||null, lng:Number(pick("lng"))||null, geo:pick("geo"),
  };
}
function mergeKey(row){return norm(row.property_type)+"|"+norm(row.card_title).replace(/\s+/g," ");}

export function buildListings(rows, facetRows=[]){
  // Fuera lo que en el CRM está "A confirmar" (si todas sus operaciones lo están).
  rows=rows.filter(r=>{const all=allOffersOf(r);return !(all.length&&all.every(o=>HIDDEN_STATUS.test(o.status)));});
  const groups=new Map();
  rows.forEach(row=>{
    const key=mergeKey(row);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  });
  const listings=[];
  groups.forEach(group=>{
    // Solo se unen fichas iguales si son de operaciones distintas (ej. misma casa en venta y en alquiler).
    const opsSeen=new Set(); const mergeable=[]; const separate=[];
    group.forEach(row=>{const ops=offersOf(row).map(o=>o.op);if(ops.some(op=>opsSeen.has(op))) separate.push([row]); else {ops.forEach(op=>opsSeen.add(op));mergeable.push(row);}});
    [mergeable,...separate].filter(g=>g.length).forEach(set=>{
      const byPhotos=[...set].sort((a,b)=>(b.braier_property_images||[]).length-(a.braier_property_images||[]).length);
      const main=byPhotos[0];
      const facts=factsOf(main,facetRows);
      set.forEach(r=>{const f=factsOf(r,facetRows);for(const k of Object.keys(facts)) if(!facts[k]&&f[k]) facts[k]=f[k];});
      const seen=new Set(); const images=[];
      byPhotos.forEach(r=>[...(r.braier_property_images||[])].sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)).forEach(img=>{if(img.url&&!seen.has(img.url)){seen.add(img.url);images.push(img);}}));
      const offers=OPS.flatMap(op=>set.flatMap(offersOf).filter(o=>o.op===op).slice(0,1));
      // Cartelitos que vienen del CRM: "Ingreso inmediato" y "Bajó de precio" (por operación).
      offers.forEach(o=>{const f=facetRows.find(x=>x.property_id===o.rowId&&x.operation===o.op)||{};o.inmediato=f.ingreso_inmediato===true;o.bajo=f.bajo_precio===true;ponerExpensas(o,f.expensas);});
      const badges=[...new Set(set.flatMap(r=>r.badges||[]).filter(b=>!/alquilad|reservad|vendid/i.test(b)))];
      const base={
        id:main.id, ids:set.map(r=>r.id), raw:main, rows:set,
        type:main.property_type, title:clientTitle(main,facts), rawTitle:main.card_title||main.title||"",
        location:cleanLocation(main.location), facts, images, offers, badges,
        available:offers.some(o=>o.available),
        note:offers.map(o=>o.note).filter(Boolean)[0]||"", sort:Math.min(...set.map(r=>r.sort_order??999)),
        created:Math.max(...set.map(r=>Date.parse(r.created_at)||0)),
        description:main.description||"", features:main.features||[], meta:main.meta||[],
        contract:set.map(r=>r.contract).filter(Boolean)[0]||"",
      };
      // Una ficha por operación: si la propiedad está en venta y en alquiler, se muestran dos fichas separadas.
      // La primera conserva los ids viejos, así los links que ya se compartieron siguen funcionando.
      if(offers.length>1){
        const claimed=new Set();
        offers.forEach((o,i)=>{
          const id=main.id+"~"+o.op.toLowerCase();
          const mine=[o.rowId].filter(r=>!claimed.has(r)); mine.forEach(r=>claimed.add(r));
          const rest=i===offers.length-1?base.ids.filter(r=>!claimed.has(r)):[];
          listings.push({...base,id,ids:[id,...mine,...rest],offers:[o],note:o.note,available:o.available,
            description:o.description||base.description,features:o.features.length?o.features:base.features,meta:o.meta.length?o.meta:base.meta,
            contract:o.contract||base.contract});
        });
      } else listings.push(base);
    });
  });
  listings.forEach(l=>{l.search=norm([l.title,l.rawTitle,l.location,l.raw.location,l.facts.zona,l.type,TYPE_SINGULAR[l.type],l.meta.join(" "),l.offers.map(o=>OP_LABEL[o.op]).join(" ")].join(" "));});
  return listings.sort((a,b)=>a.sort-b.sort);
}

export async function fetchListings(){
  const supabase=await client();
  const [props,facets]=await Promise.all([
    supabase.from("braier_properties").select("*, braier_property_images(url,alt,sort_order)").eq("published",true).order("sort_order"),
    supabase.rpc("braier_web_facets").then(r=>r,()=>({data:[]})),
  ]);
  if(props.error) throw props.error;
  const rows=(props.data||[]).filter(r=>r.catalog_archived!==true);
  return buildListings(rows, Array.isArray(facets.data)?facets.data:[]);
}

// Foto achicada con el servicio de imágenes de Netlify (solo en la web publicada; en pruebas, la original).
export function thumb(url, w){
  if(typeof location!=="undefined"&&/braierpropiedades\.com$|netlify\.app$/.test(location.hostname))
    return "/.netlify/images?url="+encodeURIComponent(url)+"&w="+w+"&fm=webp&q=70";
  return url;
}

// ---------- Cartelitos y textos cortos para las tarjetas ----------
const NEW_DAYS = 7;
export function listingBadges(l){
  const live=l.offers.filter(o=>o.available);
  const out=[];
  if(l.available&&l.created&&Date.now()-l.created<NEW_DAYS*864e5) out.push({k:"new",t:"Nueva"});
  if(live.some(o=>o.bajo)) out.push({k:"drop",t:"Bajó de precio"});
  if(live.some(o=>o.inmediato)) out.push({k:"now",t:"Ingreso inmediato"});
  return out;
}
// Título sin el lugar: "Departamento de 1 dormitorio con balcón". Va completo, sin abreviar, para que se entienda de una.
export function shortTitle(l){
  let t=String(l.title||"").split(" · ")[0];
  t=t.replace(/\bde tipolog[ií]a\s*/i,"");
  return t.charAt(0).toUpperCase()+t.slice(1);
}
// Barrio claro, tal como está en el CRM. Si no es claro, no se inventa: queda vacío y se usa la calle o el lugar.
//  - "Otra" o vacío → sin barrio.
//  - "Zona Sur / Quintas de los Nores" → Quintas de los Nores solo si la dirección lo dice; "Zona Sur" sola no identifica.
//  - Otros dobles ("Parque Industrial / Monte Cristo") → sin barrio.
const keyOf=s=>norm(s).replace(/[^a-z0-9]+/g," ").trim();
export function barrioOf(l){
  const z=String(l.facts.zona||"").trim();
  if(!z||/^(otra$|av\.|avenida\b)/i.test(z)) return ""; // una avenida no es un barrio
  const parts=z.split("/").map(x=>x.trim()).filter(Boolean);
  if(parts.length>1){
    if(!/^zona\b/i.test(parts[0])) return "";
    const fino=parts.slice(1).find(x=>keyOf(l.location).includes(keyOf(x)));
    return fino||"";
  }
  return /^zona\b/i.test(z)?"":z;
}
// Lo que identifica a la propiedad en el título original: calle, complejo o lugar ("Alvear 53", "Complejo Tamar", "Polo 52").
function idPlace(l){return String(l.title||"").split(" · ").slice(1).join(" ").split(",")[0].trim();}
function locParts(l){return String(l.location||"").replace(/📍/g,"").split(/\s*[·|]\s*/).map(x=>x.trim()).filter(Boolean);}
// Dónde queda, en pocas palabras: el barrio si es claro; si no (o si la calle es más precisa), la calle o el lugar.
export function whereOf(l){
  const b=barrioOf(l), p=idPlace(l);
  if(b && !(p && keyOf(p).includes(keyOf(b)))) return b;
  return p||locParts(l)[0]||"";
}
// Título de tarjeta: tipo corto + dónde ("Depto 1 dorm. en Güemes", "Predio comercial y logístico en Av. O'Higgins").
export function cardTitle(l){
  const t=shortTitle(l).replace(/,\s*[\d.,]+\s*m²\s*$/,""), w=whereOf(l);
  if(!w||keyOf(t).includes(keyOf(w))) return t;
  return t+(/\sen\s/i.test(t)?", ":" en ")+w;
}
// Segunda línea (pin): calle o complejo que no esté ya en el título ("Alvear 53", "Complejo Tamar").
export function placeOf(l){
  const used=keyOf(cardTitle(l));
  for(const c of [idPlace(l),...locParts(l)]){
    const k=keyOf(c);
    if(!k||/^cordoba( capital)?$/.test(k)||used.includes(k)) continue;
    return c.replace(/\.$/,"");
  }
  return "";
}
export function petsText(v){
  const t=String(v||"").trim(); if(!t) return "";
  if(/consultar/i.test(t)) return "Mascotas: consultar";
  if(/^no\b/i.test(t)) return /perro/i.test(t)?"No se admiten perros":"No acepta mascotas";
  if(/acepta|apto/i.test(t)) return /\b(1|una)\b/i.test(t)?"Acepta 1 mascota":"Acepta mascotas";
  return "Mascotas: consultar";
}
export function ageText(v){
  const t=String(v||"").trim(); if(!t) return "";
  if(/estrenar/i.test(t)) return "A estrenar";
  const n=t.match(/\d+/); return n?n[0]+" años":"";
}

export function offerFor(listing, op){
  if(op&&op!=="Todas") return listing.offers.find(o=>o.op===op)||null;
  return listing.offers.find(o=>o.available)||listing.offers[0]||null;
}
export function propertyUrl(listing){return "/propiedad/"+encodeURIComponent(listing.id);}
// Deja la consulta en el CRM (Personas, origen "Web") sin frenar al cliente:
// se manda en segundo plano y, aunque falle, igual se abre WhatsApp.
export function sendContact(data){
  try{
    return fetch(SUPABASE_URL+"/rest/v1/rpc/braier_web_contacto",{method:"POST",keepalive:true,
      headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({p:data})}).then(r=>r.ok,()=>false);
  }catch{return Promise.resolve(false);}
}
export function waLink(text){return "https://wa.me/"+WHATSAPP+"?text="+encodeURIComponent(text);}
export function placeholderHtml(type, label="Fotos próximamente"){
  const icon=TYPE_ICON[type]||"cat-departamentos";
  return '<div class="photo-placeholder"><img alt="" src="/media/ui/'+icon+'.png"/><span>'+esc(label)+'</span></div>';
}

// Texto limpio para el mapa de la ficha: sin piso, depto, "al 4800", emojis ni "Córdoba Capital",
// y siempre con "Córdoba, Argentina" para que el mapa nunca muestre el mundo entero.
// Lugares que Google confunde con el pueblo de al lado: punto fijo en el centro del country (dato público, no la casa).
const MAP_LUGARES=[[/puerto del? [aá]guila/i,"-31.8393,-64.5545"]];
export function mapQueryOf(location){
  const fijo=MAP_LUGARES.find(([re])=>re.test(String(location||"")));
  if(fijo) return fijo[1];
  const parts=String(location||"").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu,"").split(/\s*[·|]\s*/);
  const keep=[];
  for(let seg of parts){
    seg=seg.split(/\s+[–—-]\s+/)[0].split(/\s*\/\s*/)[0].replace(/,\s*entre\b.*$/i,"").replace(/\s+al\s+(\d+)/i," $1").replace(/\.$/,"").replace(/,\s*c[oó]rdoba( capital)?$/i,"").trim();
    if(!seg) continue;
    if(/^\d+\s*[A-Za-z]?$/.test(seg)||/^(PH|Mini-?loft|Piso|Lote|Manzana|Depto|Dpto|Local)\b/i.test(seg)||/piso|contrafrente|unificad|\bfrente\b/i.test(seg)) continue;
    if(/^c[oó]rdoba( capital)?$/i.test(seg)||/^argentina$/i.test(seg)) continue;
    if(!keep.some(k=>k.toLowerCase()===seg.toLowerCase())) keep.push(seg);
  }
  // Con calle y número: "calle número, barrio". Sin número (complejos, housings, countries): solo el barrio o localidad,
  // que Google siempre encuentra; así el mapa muestra la zona y nunca el mundo entero.
  const withNum=keep.length&&/\d/.test(keep[0])&&/^(av\.?|avenida|bv\.?|boulevard|calle|pasaje|[A-ZÁÉÍÓÚÑ])/i.test(keep[0])&&!/^(complejo|housing|country|barrio)/i.test(keep[0]);
  const base=withNum?keep.slice(0,2):(keep.length>1?[keep[keep.length-1]]:keep.slice(0,1));
  return base.concat(["Córdoba","Argentina"]).join(", ");
}
