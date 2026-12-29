import {hasGeo, showMap} from "./map.js";
import {ambiente, fotoFondo} from "./ambiente.js";
import {pintarDestacadas} from "./destacadas.js";
import {iniciarDuenos, abrirTasacion} from "./duenos.js";
import {fetchListings, TYPE_ORDER, OP_LABEL, ZONA_GRUPOS, esc, norm, offerFor, sortValue, propertyUrl, placeholderHtml, sendContact, loadUsdRate, listingBadges, cardTitle, placeOf, porRealce, thumb} from "./catalog-core.js";

// Link viejo que mandaba el CRM: /?propiedad=ID → /propiedad/ID
const legacyId=new URLSearchParams(location.search).get("propiedad");
if(legacyId) location.replace("/propiedad/"+encodeURIComponent(legacyId));

// ---------- Menú ----------
const menuBtn=document.getElementById("menuBtn"), menuPanel=document.getElementById("menuPanel");
function setMenu(open){menuPanel.classList.toggle("open",open);menuBtn.setAttribute("aria-expanded",open?"true":"false");menuBtn.setAttribute("aria-label",open?"Cerrar menú":"Abrir menú");document.body.classList.toggle("menu-open",open);}
menuBtn.addEventListener("click",()=>setMenu(!menuPanel.classList.contains("open")));
document.getElementById("menuClose").addEventListener("click",()=>setMenu(false));
document.querySelectorAll("[data-close]").forEach(x=>x.addEventListener("click",()=>setMenu(false)));
document.addEventListener("click",e=>{if(menuPanel.classList.contains("open")&&!menuPanel.contains(e.target)&&!menuBtn.contains(e.target))setMenu(false)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){setMenu(false)}});

// ---------- Estado del buscador (se refleja en el link para poder compartirlo) ----------
const OP_SLUG={venta:"Venta",alquiler:"Alquiler",temporario:"Temporal"};
const SLUG_OP={Venta:"venta",Alquiler:"alquiler",Temporal:"temporario"};
const state={op:"Todas",type:"",q:"",zona:"",dorm:0,min:"",max:"",cur:"ARS",sort:"destacadas",view:"list",all:false};
(function readUrl(){
  const p=new URLSearchParams(location.search);
  state.op=OP_SLUG[norm(p.get("op"))]||"Todas";
  const t=TYPE_ORDER.find(x=>norm(x)===norm(p.get("tipo")));state.type=t||"";
  state.q=p.get("q")||""; state.zona=p.get("zona")||""; state.dorm=Number(p.get("dorm"))||0;
  state.max=p.get("max")||""; state.min=p.get("min")||""; state.cur=p.get("moneda")==="USD"?"USD":"ARS"; state.sort=p.get("orden")||"destacadas"; state.view=p.get("vista")==="mapa"?"map":"list";
  // Sin nada elegido se ven las destacadas; "todas" muestra el catálogo completo.
  state.all=norm(p.get("tipo"))==="todas"||location.hash==="#destacadas";
})();
function writeUrl(){
  const p=new URLSearchParams();
  if(state.op!=="Todas")p.set("op",SLUG_OP[state.op]);
  if(state.type)p.set("tipo",norm(state.type));
  if(state.q)p.set("q",state.q);
  if(state.zona)p.set("zona",state.zona);
  if(state.dorm)p.set("dorm",state.dorm);
  if(state.max||state.min){if(state.max)p.set("max",state.max);if(state.min)p.set("min",state.min);p.set("moneda",state.cur);}
  if(state.sort!=="destacadas")p.set("orden",state.sort);
  if(state.view==="map")p.set("vista","mapa");
  if(state.all&&!p.toString())p.set("tipo","todas");
  const qs=p.toString();
  history.replaceState(null,"",location.pathname+(qs?"?"+qs:"")+location.hash);
}

const el=id=>document.getElementById(id);
const typeSelect=el("typeSelect"), qInput=el("searchText"), zonaSelect=el("zonaSelect"), dormChips=el("dormChips"), priceChips=el("priceChips"), priceField=el("priceField"),
      sortSelect=el("sortSelect"), cards=el("cards"),
      resultBar=el("resultBar"), emptyState=el("emptyState"), rentedBox=el("rentedBox"), viewToggle=el("viewToggle"), mapWrap=el("mapWrap");
let listings=[], loaded=false;

// Precios para tocar (sin escribir). Alquiler en pesos por mes, venta en dólares. En "Todas" se muestran
// los dos grupos y al tocar uno se elige también la operación. Temporario se cobra por noche: no lleva rangos.
const fmtN=n=>Number(n).toLocaleString("es-AR");
const RANGOS={
  Alquiler:{titulo:"Alquiler por mes",cur:"ARS",cortes:[500000,1000000]},
  Venta:{titulo:"Venta",cur:"USD",cortes:[50000,100000,200000]},
};
const plata=(n,cur)=>cur==="USD"?"USD "+fmtN(n):Number(n)===1000000?"$1\u00a0millón":"$"+fmtN(n);
function rangoTxt(min,max,cur){
  if(min&&max) return "De "+plata(min,cur)+" a "+plata(max,cur).replace("USD ","");
  return max?"Hasta "+plata(max,cur):"Más de "+plata(min,cur);
}
function priceBands(op){
  const {cur,cortes}=RANGOS[op];
  return [...cortes.map((c,i)=>({min:i?String(cortes[i-1]):"",max:String(c)})),{min:String(cortes[cortes.length-1]),max:""}]
    .map(b=>({...b,op,cur,t:rangoTxt(b.min,b.max,cur)}));
}
const mismoRango=b=>b.min===state.min&&b.max===state.max&&b.cur===state.cur&&b.op===state.op;
function priceHtml(){
  const ops=state.op==="Todas"?["Alquiler","Venta"]:[state.op];
  return ops.map(op=>'<div class="pr-grupo"><small>'+RANGOS[op].titulo+'</small><div class="chips">'+priceBands(op).map(b=>{const on=mismoRango(b);
    return '<button type="button" class="chip'+(on?" on":"")+'" aria-pressed="'+on+'" data-p-op="'+b.op+'" data-cur="'+b.cur+'" data-min="'+b.min+'" data-max="'+b.max+'">'+b.t+'</button>';}).join("")+'</div></div>').join("");
}
// Un alquiler en dólares se ubica en los rangos en pesos con la cotización del día.
function montoEn(o,cur){
  if(!o||o.amount==null) return null;
  if(o.currency===cur) return o.amount;
  return cur==="ARS"&&o.op==="Alquiler"?sortValue(o):null;
}
function syncControls(){
  const opsBox=document.querySelector(".hx-ops"); if(opsBox) opsBox.dataset.sel=state.op;
  document.querySelectorAll("[data-op]").forEach(b=>{const on=b.dataset.op===state.op;b.classList.toggle("active",on);b.setAttribute("aria-pressed",on?"true":"false")});
  document.querySelectorAll("[data-set-op]").forEach(b=>{const on=b.dataset.setOp===state.op;b.classList.toggle("active",on);b.setAttribute("aria-pressed",on?"true":"false")});
  const all=state.op==="Todas"&&!state.type&&!state.q&&!state.zona&&!state.dorm&&!state.max&&!state.min;
  document.querySelectorAll("[data-show-all]").forEach(b=>{b.classList.toggle("active",all);b.setAttribute("aria-pressed",all?"true":"false")});
  document.querySelectorAll(".hx-cat").forEach(c=>{const on=c.dataset.type===state.type&&!(c.dataset.type===""&&isHome());c.classList.toggle("active",on);c.setAttribute("aria-pressed",on?"true":"false")});
  typeSelect.value=state.type; qInput.value=state.q;
  sortSelect.value=state.sort;
  dormChips.querySelectorAll(".chip").forEach(c=>{const on=Number(c.dataset.dorm)===(state.dorm||0);c.classList.toggle("on",on);c.setAttribute("aria-pressed",on?"true":"false")});
  priceField.hidden=!RANGOS[state.op]&&state.op!=="Todas"; priceChips.innerHTML=priceField.hidden?"":priceHtml();
  if(zonaSelect.querySelector('option[value="'+CSS.escape(state.zona)+'"]'))zonaSelect.value=state.zona;
  const fx=!!(state.zona||state.dorm||state.max||state.min||state.sort!=="destacadas");
  el("moreFilters").classList.toggle("has-active",fx); el("moreFiltersBtn").classList.toggle("has-active",fx);
}

// ---------- Filtros ----------
// "Noroeste", "Centro" y "Sur" son atajos: tildan varios barrios. El resto es un barrio puntual.
function inZona(barrio, sel){
  const g=ZONA_GRUPOS[sel];
  return g?g.some(b=>norm(b)===norm(barrio)):norm(barrio)===norm(sel);
}
// Portada: sin filtros ni "ver todas".
function isHome(){return !state.all&&state.op==="Todas"&&!state.type&&!state.q&&!state.zona&&!state.dorm&&!state.max&&!state.min&&state.sort==="destacadas"&&state.view!=="map";}
function matches(l, ignoreAvailability){
  const offer=offerFor(l,state.op);
  if(state.op!=="Todas"&&!offer) return false;
  if(state.type&&l.type!==state.type) return false;
  if(state.zona&&!inZona(l.facts.zona,state.zona)) return false;
  if(state.dorm&&!(l.facts.dorm>=state.dorm)) return false;
  if(state.q){const words=norm(state.q).split(/\s+/).filter(Boolean);if(!words.every(w=>l.search.includes(w))) return false;}
  if(state.max||state.min){
    const max=state.max?Number(state.max):Infinity, min=state.min?Number(state.min):-1;
    const pool=state.op==="Todas"?l.offers.filter(o=>o.available):[offer];
    if(!pool.some(o=>{const v=montoEn(o,state.cur);return v!=null&&v<=max&&v>min;})) return false;
  }
  if(ignoreAvailability) return true;
  return state.op==="Todas"?l.available:!!(offer&&offer.available);
}
function sortList(list){
  const out=[...list];
  if(state.sort==="menor"||state.sort==="mayor"){
    const dir=state.sort==="menor"?1:-1;
    out.sort((a,b)=>{const va=sortValue(offerFor(a,state.op)),vb=sortValue(offerFor(b,state.op));if(va==null&&vb==null)return a.sort-b.sort;if(va==null)return 1;if(vb==null)return -1;return (va-vb)*dir;});
  }else if(state.sort==="nuevas") out.sort((a,b)=>b.created-a.created||a.sort-b.sort);
  else return porRealce(out);
  return out;
}

// ---------- Tarjetas ----------
function priceBlock(l){
  if(state.op!=="Todas"){const o=offerFor(l,state.op);return '<div class="pc-price">'+esc(o?o.label:"Consultar precio")+'</div>';}
  const offers=l.offers.filter(o=>o.available);
  const list=offers.length?offers:l.offers;
  if(list.length===1) return '<div class="pc-price">'+esc(list[0].label)+'</div>';
  return '<div class="pc-price pc-multi">'+list.map(o=>'<span><small>'+esc(OP_LABEL[o.op])+'</small>'+esc(o.label)+'</span>').join("")+'</div>';
}
// Sello grande para las que ya no están: ALQUILADA / VENDIDA / RESERVADA.
function stampOf(l){
  const o=l.offers.find(x=>!x.available)||l.offers[0]; const st=o?String(o.status):"";
  return /vendid/i.test(st)?{k:"v",t:"VENDIDA"}:/alquilad/i.test(st)?{k:"a",t:"ALQUILADA"}:/reservad/i.test(st)?{k:"r",t:"RESERVADA"}:{k:"r",t:st.toUpperCase()||"NO DISPONIBLE"};
}
function cardHtml(l, rented=false){
  const imgs=l.images, url=propertyUrl(l);
  const ops=l.offers.map(o=>'<span class="pc-op'+(o.available?'':' off')+'">'+esc(OP_LABEL[o.op])+(o.available?'':' · '+esc(o.status))+'</span>').join("");
  const flags=rented?"":listingBadges(l).map(b=>'<span class="pc-flag pc-'+b.k+'">'+esc(b.t)+'</span>').join("");
  const media=imgs.length
    ?'<div class="pc-slider" data-n="'+imgs.length+'"><div class="pc-track">'+imgs.map((img,i)=>'<img alt="'+esc(img.alt||l.title)+'" src="'+esc(thumb(img.url,800))+'"'+(i?' loading="lazy"':'')+'>').join("")+'</div>'
      +(imgs.length>1?'<button class="pc-nav pc-prev" type="button" aria-label="Foto anterior">‹</button><button class="pc-nav pc-next" type="button" aria-label="Foto siguiente">›</button><span class="pc-count">1 / '+imgs.length+'</span>':'')+'</div>'
    :placeholderHtml(l.type);
  const facts=[];
  if(l.facts.dorm&&l.type!=="Locales")facts.push(l.facts.dorm+" dorm.");
  if(l.facts.banos)facts.push(l.facts.banos+" baño"+(l.facts.banos>1?"s":""));
  if(l.facts.m2)facts.push(l.facts.m2+" m²");
  if(l.facts.cochera)facts.push("Cochera");
  const note=l.note&&!rented?'<div class="pc-note">'+esc(l.note)+'</div>':'';
  return '<article class="pc'+(rented?' pc-rented':'')+(imgs.length?'':' pc-nophoto')+'" data-href="'+url+'" data-property-id="'+esc(l.id)+'">'
    +'<div class="pc-media">'+media+(rented?(()=>{const s=stampOf(l);return '<span class="pc-stamp st-'+s.k+'">'+s.t+'</span>';})():'')+'<div class="pc-tags">'+ops+flags+'</div></div>'
    +'<div class="pc-body">'+priceBlock(l)
      +'<h3 class="pc-title"><a href="'+url+'">'+esc(cardTitle(l))+'</a></h3>'
      +(placeOf(l)?'<div class="pc-place"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg><span>'+esc(placeOf(l))+'</span></div>':'')
      +(facts.length?'<div class="pc-facts">'+facts.map(x=>'<span>'+esc(x)+'</span>').join("")+'</div>':'')
      +note
    +'</div></article>';
}
// En "Todas": la misma propiedad en venta y en alquiler va en una sola tarjeta con los dos precios.
function mergeOps(list){
  const byBase=new Map(), out=[];
  list.forEach(l=>{const k=l.id.split("~")[0];if(!byBase.has(k)){byBase.set(k,[]);out.push(k);}byBase.get(k).push(l);});
  return out.map(k=>{const g=byBase.get(k);if(g.length===1)return g[0];
    const main=g.find(x=>x.available)||g[0];
    return {...main,offers:g.flatMap(x=>x.offers),available:g.some(x=>x.available),images:main.images.length?main.images:(g.find(x=>x.images.length)||main).images};});
}
// Dentro de cada grupo, primero las que tienen fotos.
const photosFirst=list=>[...list.filter(l=>l.images.length),...list.filter(l=>!l.images.length)];
function groupHtml(type, rows){
  return '<section class="pc-group" data-property-type="'+esc(type)+'"><h3 class="pc-gtitle">'+esc(type)+'<span class="pc-gn">'+rows.length+'</span></h3><div class="pc-grid">'+rows.map(r=>cardHtml(r)).join("")+'</div></section>';
}
function render(){
  if(!loaded) return;
  // Las Casas "de entrada" se sueltan apenas la persona busca o elige otra cosa: ahí se muestran todos los tipos.
  if(!state.max&&!state.min) state.cur=(state.op==="Venta")?"USD":"ARS";
  let visible=sortList(listings.filter(l=>matches(l,false)));
  if(state.op==="Todas") visible=mergeOps(visible);
  const home=isHome(); el("destacadas").hidden=home; el("vitrina").hidden=!home;
  // El fondo acompaña lo que se está viendo: la destacada del frente o la primera de la lista.
  if(home) el("vitrina").fondo?.(); else {const l=TYPE_ORDER.flatMap(t=>visible.filter(x=>x.type===t&&x.images.length))[0];if(l)ambiente(fotoFondo(l));}
  const sorted=state.sort!=="destacadas";
  const body=sorted
    ?'<div class="pc-grid">'+visible.map(r=>cardHtml(r)).join("")+'</div>'
    :TYPE_ORDER.map(t=>[t,photosFirst(visible.filter(l=>l.type===t))]).filter(([,r])=>r.length).map(([t,r])=>groupHtml(t,r)).join("");
  const label=visible.length===1?"1 propiedad":visible.length+" propiedades";
  cards.innerHTML=visible.length?'<div class="pc-list">'+body+'</div>':"";
  emptyState.hidden=visible.length!==0;
  const active=[state.op!=="Todas"?(state.op==="Venta"?"En venta":state.op==="Alquiler"?"En alquiler":"Temporario"):"",state.type,state.zona,state.dorm?state.dorm+"+ dorm.":"",state.max||state.min?rangoTxt(state.min,state.max,state.cur).replace(/^./,c=>c.toLowerCase()):"",state.q?"“"+state.q+"”":""].filter(Boolean);
  // Sin filtros no hace falta la línea de total: cada grupo muestra su cantidad (ahorra espacio arriba).
  resultBar.innerHTML=(active.length||sorted)?'<span><strong>'+label+'</strong>'+(active.length?' · '+esc(active.join(" · ")):'')+'</span>'+(active.length?'<button type="button" data-show-all="bar">Limpiar filtros</button>':''):'';
  renderAlert(active);
  // No disponibles (alquiladas / reservadas): al final, plegadas.
  const rented=listings.filter(l=>!matches(l,false)&&matches(l,true));
  rentedBox.hidden=!rented.length;
  if(rented.length){
    const cnt={a:0,v:0,r:0}; rented.forEach(l=>cnt[stampOf(l).k]++);
    const parts=[cnt.a&&cnt.a+(cnt.a>1?" alquiladas":" alquilada"),cnt.v&&cnt.v+(cnt.v>1?" vendidas":" vendida"),cnt.r&&cnt.r+(cnt.r>1?" reservadas":" reservada")].filter(Boolean);
    rentedBox.querySelector("summary span").innerHTML='Ya no disponibles<em>'+parts.join(" · ")+'</em>';
    const showAll=rentedBox.dataset.all==="1", LIM=6;
    rentedBox.querySelector(".rented-grid").innerHTML=rented.slice(0,showAll?rented.length:LIM).map(r=>cardHtml(r,true)).join("");
    rentedBox.querySelector(".rented-more")?.remove();
    if(!showAll&&rented.length>LIM){
      const b=document.createElement("button");b.type="button";b.className="rented-more";b.textContent="Ver las "+(rented.length-LIM)+" restantes";
      b.addEventListener("click",()=>{rentedBox.dataset.all="1";render();});
      rentedBox.appendChild(b);
    }
  }
  bindSliders(document);
  // Lista | Mapa: el botón aparece solo si hay propiedades con ubicación confirmada.
  const anyGeo=listings.some(l=>l.available&&hasGeo(l));
  viewToggle.hidden=!anyGeo; if(!anyGeo) state.view="list";
  const mapOn=state.view==="map";
  cards.hidden=mapOn; mapWrap.hidden=!mapOn; if(mapOn) rentedBox.hidden=true;
  viewToggle.querySelectorAll("button").forEach(b=>{const on=(b.dataset.view==="map")===mapOn;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on?"true":"false")});
  if(mapOn) showMap(mapWrap,visible,state.op).catch(()=>{mapWrap.querySelector("#mapNote").textContent="No se pudo cargar el mapa. Probá de nuevo en un rato."});
  syncControls(); writeUrl();
}

// Fotos: se pasan deslizando el dedo (en compu, con las flechitas). Tocar la tarjeta abre la propiedad.
function bindSliders(root){root.querySelectorAll(".pc-slider:not([data-bound])").forEach(slider=>{
  slider.dataset.bound="1";
  const track=slider.querySelector(".pc-track"), count=slider.querySelector(".pc-count"), n=Number(slider.dataset.n)||1;
  const idx=()=>Math.round(track.scrollLeft/track.clientWidth);
  track.addEventListener("scroll",()=>{if(count)count.textContent=(idx()+1)+" / "+n;},{passive:true});
  const go=d=>{let i=idx()+d;if(i<0)i=n-1;if(i>=n)i=0;track.scrollTo({left:i*track.clientWidth,behavior:"smooth"});};
  slider.querySelector(".pc-prev")?.addEventListener("click",e=>{e.stopPropagation();go(-1)});
  slider.querySelector(".pc-next")?.addEventListener("click",e=>{e.stopPropagation();go(1)});
});}
cards.addEventListener("click",e=>{const c=e.target.closest(".pc");if(!c||e.target.closest("a,button"))return;location.href=c.dataset.href;});
rentedBox.addEventListener("click",e=>{const c=e.target.closest(".pc");if(!c||e.target.closest("a,button"))return;location.href=c.dataset.href;});

// ---------- "Avisame si aparece algo así" (queda en el CRM con la búsqueda cargada) ----------
const alertBox=el("searchAlert");
function renderAlert(active){
  if(!alertBox) return;
  const sent=alertBox.dataset.sent==="1";
  alertBox.hidden=false;
  const what=active.length?active.map(x=>'<span>'+esc(x)+'</span>').join(""):'<span>Lo que estés buscando</span>';
  if(sent){alertBox.innerHTML='<div class="al-ok"><strong>¡Listo!</strong> Te escribimos por WhatsApp apenas entre algo así.</div>';return;}
  if(alertBox.dataset.open!=="1"){
    alertBox.innerHTML='<div class="al-head"><div><strong>¿No encontrás lo que buscás?</strong><p>Te avisamos por WhatsApp cuando entre algo así.</p></div><button class="al-open" type="button">Avisame</button></div>';
    alertBox.querySelector(".al-open").addEventListener("click",()=>{alertBox.dataset.open="1";renderAlert(active);alertBox.querySelector("input")?.focus();});
    return;
  }
  let saved={};try{saved=JSON.parse(localStorage.getItem("braier-contacto")||"{}");}catch{}
  alertBox.innerHTML='<form class="al-form"><strong>Te avisamos cuando entre algo así</strong><div class="al-what">'+what+'</div>'
    +'<div class="al-fields"><input name="nombre" placeholder="Tu nombre" autocomplete="name" required value="'+esc(saved.nombre||"")+'"><input name="telefono" type="tel" inputmode="tel" placeholder="Tu WhatsApp" autocomplete="tel" required value="'+esc(saved.telefono||"")+'"></div>'
    +'<p class="al-err" hidden></p><button class="al-send" type="submit">Avisame por WhatsApp</button></form>';
  alertBox.querySelector("form").addEventListener("submit",async e=>{
    e.preventDefault();
    const f=e.currentTarget, nombre=f.nombre.value.trim(), telefono=f.telefono.value.trim(), err=f.querySelector(".al-err");
    if(nombre.length<2||telefono.replace(/\D/g,"").length<6){err.hidden=false;err.textContent="Completá tu nombre y tu WhatsApp.";return;}
    try{localStorage.setItem("braier-contacto",JSON.stringify({nombre,telefono}));}catch{}
    const btn=f.querySelector(".al-send"); btn.disabled=true; btn.textContent="Enviando…";
    const barrios=state.zona?(ZONA_GRUPOS[state.zona]||[state.zona]):[];
    const ok=await sendContact({tipo:"busqueda",nombre,telefono,operation:state.op==="Todas"?"":state.op,tipo_web:state.type,barrios,
      dorm:state.dorm||null,max:state.max?Number(state.max):null,min:state.min?Number(state.min):null,moneda:state.cur,texto:state.q,resumen:active.join(" · ")});
    if(ok){alertBox.dataset.sent="1";renderAlert(active);} else {btn.disabled=false;btn.textContent="Avisame por WhatsApp";err.hidden=false;err.textContent="No se pudo enviar. Probá de nuevo.";}
  });
}

// ---------- Eventos del buscador ----------
document.addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(!b)return;state.view=b.dataset.view==="map"?"map":"list";render();if(state.view==="map")viewToggle.scrollIntoView({behavior:"smooth",block:"start"});});
function toCatalog(){el("destacadas").scrollIntoView({behavior:"smooth"});}
// Al cambiar de operación se suelta el precio: los rangos de alquiler y de venta no son los mismos.
function setOp(op,fijo){const nueva=(!fijo&&op!=="Todas"&&state.op===op)?"Todas":(op||"Todas");if(nueva!==state.op){state.min="";state.max="";}state.op=nueva;render();}
document.querySelectorAll("[data-op]").forEach(b=>b.addEventListener("click",()=>setOp(b.dataset.op)));
document.querySelectorAll("[data-set-op]").forEach(b=>b.addEventListener("click",e=>{e.preventDefault();setOp(b.dataset.setOp,true);setMenu(false);toCatalog();}));
document.querySelectorAll(".hx-cat").forEach(c=>c.addEventListener("click",()=>{state.type=c.dataset.type;state.all=!state.type;render();}));
typeSelect.addEventListener("change",()=>{state.type=typeSelect.value;render();});
let qTimer=null;
qInput.addEventListener("input",()=>{clearTimeout(qTimer);qTimer=setTimeout(()=>{state.q=qInput.value.trim();render();},180);});
qInput.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();state.q=qInput.value.trim();render();toCatalog();qInput.blur();}});
zonaSelect.addEventListener("change",()=>{state.zona=zonaSelect.value;render();});
dormChips.addEventListener("click",e=>{const c=e.target.closest(".chip");if(!c)return;const d=Number(c.dataset.dorm)||0;state.dorm=(state.dorm===d)?0:d;render();});
priceChips.addEventListener("click",e=>{const c=e.target.closest(".chip");if(!c)return;const d=c.dataset, same=c.classList.contains("on");
  state.op=d.pOp;state.cur=d.cur;state.min=same?"":d.min;state.max=same?"":d.max;render();});
sortSelect.addEventListener("change",()=>{state.sort=sortSelect.value;render();});
el("searchBtn").addEventListener("click",()=>{state.q=qInput.value.trim();render();toCatalog();});
el("moreFiltersBtn").addEventListener("click",()=>{const box=el("moreFilters");const open=!box.classList.contains("open");box.classList.toggle("open",open);el("moreFiltersBtn").setAttribute("aria-expanded",open?"true":"false");el("moreFiltersBtn").classList.toggle("active",open);});
// Redes al costado: aparecen (con vidrio) cuando la fila de redes de arriba ya no se ve.
(()=>{const side=el("sideSocial"), top=document.querySelector(".top-social"); if(!side||!top||!("IntersectionObserver" in window)) return;
  new IntersectionObserver(([en])=>{const on=!en.isIntersecting&&en.boundingClientRect.top<0;side.classList.toggle("on",on);side.querySelectorAll("a").forEach(a=>a.tabIndex=on?0:-1);}).observe(top);})();
function resetCatalog(all){Object.assign(state,{all:!!all,op:"Todas",type:"",q:"",zona:"",dorm:0,min:"",max:"",cur:"ARS",sort:"destacadas",view:"list"});render();}
// "Limpiar filtros" vuelve a la portada con las destacadas; los demás botones muestran todo.
document.addEventListener("click",e=>{const b=e.target.closest("[data-show-all]");if(!b)return;if(b.tagName==="A")e.preventDefault();resetCatalog(b.dataset.showAll!=="bar");setMenu(false);if(b.dataset.showAll!=="bar")toCatalog();});

async function loadCatalog(){
  try{
    listings=await fetchListings();
    const zonas=[...new Set(listings.filter(l=>l.available).map(l=>l.facts.zona).filter(z=>z&&z!=="Otra"))].sort((a,b)=>a.localeCompare(b,"es"));
    const atajos=Object.keys(ZONA_GRUPOS).filter(g=>zonas.some(z=>inZona(z,g)));
    zonaSelect.innerHTML='<option value="">Todos los barrios</option>'
      +(atajos.length?'<optgroup label="Atajos">'+atajos.map(g=>'<option value="'+esc(g)+'">'+esc(g)+' (todos)</option>').join("")+'</optgroup>':'')
      +'<optgroup label="Barrios">'+zonas.map(z=>'<option value="'+esc(z)+'">'+esc(z)+'</option>').join("")+'</optgroup>';
    loaded=true; cards.classList.remove("is-loading"); render();
    const libres=mergeOps(listings.filter(l=>l.available));
    pintarDestacadas(el("vitrina"),libres,libres.length);
    // Fondo del buscador: mosaico con fotos de propiedades disponibles (se actualiza solo).
    const bg=document.querySelector(".hx-bg");
    if(bg){const pics=listings.filter(l=>l.available&&l.images.length).slice(0,8).map(l=>thumb(l.images[0].url,360));
      bg.innerHTML=pics.map(u=>'<img alt="" src="'+esc(u)+'" loading="lazy" decoding="async">').join("");bg.classList.add("on");}
    // Cotización del día para ordenar por precio mezclando pesos y dólares.
    loadUsdRate().then(ok=>{if(ok&&!isHome())render();});
    if(location.search&&location.hash!=="#destacadas"&&(state.q||state.type||state.op!=="Todas"))toCatalog();
    else if(location.hash==="#destacadas")toCatalog();
  }catch(error){
    console.warn("No se pudo cargar el catálogo",error);
    cards.classList.remove("is-loading"); el("vitrina").hidden=true; el("destacadas").hidden=false;
    cards.innerHTML='<div class="empty-state">No pudimos cargar las propiedades en este momento. <a href="https://wa.me/543517191888?text='+encodeURIComponent("Hola Braier Propiedades, quisiera ver las propiedades disponibles.")+'" target="_blank" rel="noopener">Escribinos por WhatsApp</a> y te las mandamos.</div>';
  }
}
syncControls();
loadCatalog();

// ---------- Propietarios y tasación (tocando botones) ----------
iniciarDuenos(el("duenosPasos"));
el("openTasacion").addEventListener("click",()=>{abrirTasacion();setMenu(false);el("captar-propiedad").scrollIntoView({behavior:"smooth"});});
