import {fetchListings, OP_LABEL, esc, sortValue, propertyUrl, waLink, placeholderHtml, sendContact, listingBadges, petsText, ageText, whereOf, shortTitle, cardTitle, placeOf, thumb, mapQueryOf, expLine} from "./catalog-core.js";
import {ambiente} from "./ambiente.js";

const root=document.getElementById("detail");
function idFromUrl(){
  const m=location.pathname.match(/\/propiedad\/([^/?#]+)/);
  if(m) return decodeURIComponent(m[1]);
  return new URLSearchParams(location.search).get("id")||"";
}
function setMeta(name, content, attr="name"){
  let tag=document.querySelector('meta['+attr+'="'+name+'"]');
  if(!tag){tag=document.createElement("meta");tag.setAttribute(attr,name);document.head.appendChild(tag);}
  tag.setAttribute("content",content);
}
function paragraphs(text){
  return String(text||"").split(/\n{2,}/).map(block=>{
    const lines=block.split("\n").map(x=>x.trim()).filter(Boolean);
    return lines.length?'<p>'+lines.map(esc).join("<br>")+'</p>':"";
  }).join("");
}
// Descripción ordenada: un texto corto arriba y las secciones del CRM (CARACTERÍSTICAS, AMENITIES, CONDICIONES…) como listas plegables.
const IS_HEAD=t=>/^[A-ZÁÉÍÓÚÑÜ0-9 ,.:/()&+-]{5,}$/.test(t)&&/[A-ZÁÉÍÓÚÑ]{3}/.test(t);
const BULLET=/^[•\-–]\s*/;
// Íconos de línea fina, todos del mismo trazo.
const ic=d=>'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
const IC={
  cama:ic('<path d="M3 19v-6.500a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2V19M3 16.500h18M5.500 10.500V7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3.500M9 10.500V9.500a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1"/>'),
  bano:ic('<path d="M3 12.500h18v1.500a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM7 19l-.8 2M17 19l.8 2M6 12.500V6a2.200 2.200 0 0 1 4.300-.700"/>'),
  m2:ic('<path d="M4 9V5.500A1.500 1.500 0 0 1 5.500 4H9M15 4h3.500A1.500 1.500 0 0 1 20 5.500V9M20 15v3.500a1.500 1.500 0 0 1-1.500 1.500H15M9 20H5.500A1.500 1.500 0 0 1 4 18.500V15"/>'),
  auto:ic('<path d="M4 16.500v-3.800a2 2 0 0 1 1.200-1.800L6 10.500l1.500-3.700A2 2 0 0 1 9.400 5.500h5.200a2 2 0 0 1 1.900 1.300l1.500 3.700.8.400a2 2 0 0 1 1.200 1.800v3.800zM6 10.500h12M5.500 16.500v2M18.500 16.500v2M7.500 13.500h1M15.500 13.500h1"/>'),
  mascota:ic('<path d="M12 12.500c-2.500 0-5 2.600-5 4.800 0 1.500 1.200 2.200 2.500 2.200 1 0 1.600-.5 2.500-.5s1.500.5 2.500.5c1.300 0 2.500-.7 2.500-2.200 0-2.200-2.500-4.800-5-4.800z"/><ellipse cx="9" cy="6.500" rx="1.500" ry="2"/><ellipse cx="15" cy="6.500" rx="1.500" ry="2"/><ellipse cx="5" cy="11" rx="1.400" ry="1.800"/><ellipse cx="19" cy="11" rx="1.400" ry="1.800"/>'),
  piso:ic('<path d="M6 20V5.500A1.500 1.500 0 0 1 7.500 4h9A1.500 1.500 0 0 1 18 5.500V20M4 20h16M10 8h.01M14 8h.01M10 12h.01M14 12h.01M10.500 20v-3.500h3V20"/>'),
  orient:ic('<circle cx="12" cy="12" r="8.500"/><path d="M15.200 8.800l-1.900 4.500-4.500 1.900 1.900-4.500z"/>'),
  anos:ic('<rect x="4" y="5.500" width="16" height="14.500" rx="2"/><path d="M4 10h16M8.500 3.500v3.500M15.500 3.500v3.500"/>'),
};
const EMOJI=/^(\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic})*)\s*/u;
const niceHead=t=>{t=t.replace(/:$/,"").trim().toLowerCase();return t.charAt(0).toUpperCase()+t.slice(1);};
// Requisitos, garantías, gastos de ingreso, contrato y ajuste se pasan por WhatsApp: no van en la web aunque estén en el texto del CRM.
const CONDICION=/^(contrato|plazo|ajuste|actualizaci[oó]n (trimestral|semestral|cuatrimestral|anual|por)|requisitos?|garant[ií]as?|garantes?|gastos? (de|para) ingres|honorarios|sellado|dep[oó]sito (de|en) garant|(un )?mes de dep[oó]sito|recibos? de sueldo|para ingresar)/i;
function sinCondiciones(text){
  return String(text||"").split("\n").filter(l=>!CONDICION.test(l.trim().replace(BULLET,"").replace(EMOJI,"")))
    .map(l=>/^\s*(precio y )?condiciones( y requisitos)?( (de|del) [a-záéíóúñ]+)?:?\s*$/i.test(l)?"PRECIO Y GASTOS":l).join("\n");
}
function structured(text, features){
  text=sinCondiciones(text); features=(features||[]).filter(f=>!CONDICION.test(String(f).trim().replace(EMOJI,"")));
  const intro=[], secs=[]; let cur=null;
  const newSec=title=>{cur={title:niceHead(title),parts:[],n:0};secs.push(cur);};
  String(text||"").split(/\n{2,}/).forEach(block=>{
    const lines=block.split("\n").map(x=>x.trim()).filter(Boolean); if(!lines.length) return;
    const bullets=lines.filter(l=>BULLET.test(l));
    if(lines.length===1&&IS_HEAD(lines[0])){newSec(lines[0]);return;}
    if(bullets.length&&bullets.length>=lines.length-1){
      let head=lines.length>bullets.length?lines[0]:"";
      if(head&&IS_HEAD(head)){newSec(head);head="";}
      if(!cur) newSec("Características");
      const items=bullets.map(l=>l.replace(BULLET,""));
      cur.parts.push({sub:head.replace(/:$/,""),items}); cur.n+=items.length; return;
    }
    if(cur) cur.parts.push({p:lines}); else intro.push(lines);
  });
  if(features&&features.length){const items=features.map(String);const sec=secs.find(x=>/caracter/i.test(x.title));
    if(sec){sec.parts.push({sub:"",items});sec.n+=items.length;} else secs.unshift({title:"Características",parts:[{sub:"",items}],n:items.length});}
  const item=t=>{const m=t.match(EMOJI);return '<li><span class="dx-ic" aria-hidden="true">'+('<svg viewBox="0 0 24 24" width="15" height="15"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>')+'</span><span>'+esc(m?t.slice(m[0].length):t)+'</span></li>';};
  const introHtml=intro.map(ls=>'<p>'+ls.map(esc).join("<br>")+'</p>').join("");
  const secsHtml=secs.filter(x=>x.parts.length).map((x,i)=>'<details class="dx-sec"'+(i===0?' open':'')+'><summary><span class="dx-sec-t">'+esc(x.title)+'</span>'+(x.n?'<span class="dx-sec-n">'+x.n+'</span>':'')+'<svg class="dx-chev" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div class="dx-sec-b">'
    +x.parts.map(pt=>pt.items?(pt.sub?'<h3 class="dx-sub">'+esc(pt.sub)+'</h3>':'')+'<ul class="dx-items">'+pt.items.map(item).join("")+'</ul>':'<p>'+pt.p.map(esc).join("<br>")+'</p>').join("")
    +'</div></details>').join("");
  return {introHtml, secsHtml};
}
// Cuenta del mes: solo alquileres en pesos con precio cerrado y expensas que ya figuran en la web. Si falta algo, no se muestra.
export function cuentaMes(l){
  const o=l.offers.find(x=>x.available&&x.op==="Alquiler"); if(!o||o.currency!=="ARS"||!o.amount||/desde|aprox/i.test(o.label)) return null;
  if(o.exp) return o.exp.n?{alquiler:o.amount,expensas:o.exp.n}:null;
  const m=(String(l.note||"")+"\n"+String(l.description||"")).match(/expensas[^$\n]{0,40}\$\s?(\d[\d.]*)(?!\s*(?:y|a|-)\s*\$)/i);
  const e=m?Number(m[1].replace(/\./g,"")):0; return e?{alquiler:o.amount,expensas:e}:null;
}
// Próximos días para pedir una visita (sin domingos). Es un pedido: la fecha la confirman Uriel o Bernardo.
const DIA=["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
function diasVisita(){const h=new Date(),o=[];for(let i=1;o.length<8;i++){const d=new Date(h.getFullYear(),h.getMonth(),h.getDate()+i);if(d.getDay())o.push(d);}return o;}
function similar(all, l){
  const mainOp=(l.offers.find(o=>o.available)||l.offers[0]||{}).op;
  const ref=sortValue((l.offers.find(o=>o.op===mainOp))||null);
  const base=l.id.split("~")[0];
  const pool=all.filter(x=>x.id.split("~")[0]!==base&&x.available&&x.offers.some(o=>o.op===mainOp&&o.available));
  // Primero mismo tipo y mismo barrio, después mismo tipo, después el resto; dentro, el precio más parecido.
  return pool.map(x=>{const v=sortValue(x.offers.find(o=>o.op===mainOp));
      const tier=(x.type===l.type?0:2)+(x.facts.zona&&x.facts.zona===l.facts.zona?0:1);
      return {x,score:tier*1e13+(x.images.length?0:5e12)+(ref!=null&&v!=null?Math.abs(v-ref):1e12)};})
    .sort((a,b)=>a.score-b.score).slice(0,6).map(s=>{
      const x=s.x, v=sortValue(x.offers.find(o=>o.op===mainOp));
      const why=[];
      if(x.facts.zona&&x.facts.zona===l.facts.zona&&x.facts.zona!=="Otra") why.push("Mismo barrio");
      else if(x.type===l.type) why.push("Mismo tipo");
      if(ref&&v&&Math.abs(v-ref)/ref<=0.2) why.push("Precio parecido");
      return {...x,why:why.slice(0,2)};
    });
}
function miniCard(x){
  const offer=x.offers.find(o=>o.available)||x.offers[0];
  const img=x.images[0]?'<img alt="" src="'+esc(thumb(x.images[0].url,720))+'" loading="lazy">':placeholderHtml(x.type,"");
  return '<a class="similar-card" href="'+propertyUrl(x)+'"><div class="similar-media">'+img+((x.why||[]).length?'<span class="similar-why">'+x.why.map(esc).join(" · ")+'</span>':'')+'</div><div class="similar-body"><strong>'+esc(offer?offer.label:"Consultar precio")+'</strong><span>'+esc(cardTitle(x))+'</span><small>'+esc(placeOf(x))+'</small></div></a>';
}

function render(l, all){
  const images=l.images;
  const available=l.offers.filter(o=>o.available);
  const offers=(available.length?available:l.offers);
  document.title=l.title+" | Braier Propiedades";
  const desc=(offers.map(o=>OP_LABEL[o.op]+" "+o.label).join(" · ")+". "+l.location).slice(0,160);
  setMeta("description",desc); setMeta("og:title",l.title,"property"); setMeta("og:description",desc,"property"); setMeta("og:url",location.origin+propertyUrl(l),"property");
  if(images[0]) setMeta("og:image",new URL(images[0].url,location.origin).href,"property");
  let canon=document.querySelector('link[rel="canonical"]');if(!canon){canon=document.createElement("link");canon.rel="canonical";document.head.appendChild(canon);}canon.href=location.origin+propertyUrl(l);

  // Fila de íconos: solo lo que el CRM tiene cargado (lo que falta no se muestra, nunca se inventa).
  // Mascotas y contrato son datos del alquiler: no van en la ficha de una venta.
  const alquila=l.offers.some(o=>o.op!=="Venta");
  const facts=[];
  if(l.facts.dorm&&l.type!=="Locales")facts.push([IC.cama,l.facts.dorm+" dorm."]);
  if(l.facts.banos)facts.push([IC.bano,l.facts.banos+" baño"+(l.facts.banos>1?"s":"")]);
  if(l.facts.m2)facts.push([IC.m2,l.facts.m2+" m²"+(l.facts.tot>l.facts.m2?" cubiertos":"")]);
  if(l.facts.tot>(l.facts.m2||0))facts.push([IC.m2,l.facts.tot+" m² totales"]);
  if(l.facts.cochera)facts.push([IC.auto,l.facts.cocheraTxt||"Cochera"]);
  if(l.facts.piso)facts.push([IC.piso,/^\d+[.º°]*$/.test(l.facts.piso)?"Piso "+parseInt(l.facts.piso,10):l.facts.piso]);
  if(l.facts.orientacion)facts.push([IC.orient,l.facts.orientacion]);
  if(alquila&&petsText(l.facts.mascotas))facts.push([IC.mascota,petsText(l.facts.mascotas)]);
  if(ageText(l.facts.antiguedad))facts.push([IC.anos,ageText(l.facts.antiguedad)]);
  // El barrio ya va en el título y la calle debajo: no se repite acá.
  const flags=listingBadges(l);
  const gallery=images.length
    ?'<div class="detail-gallery"><button class="detail-main" type="button" aria-label="Ver fotos en grande"><img id="mainPhoto" alt="'+esc(images[0].alt||l.title)+'" src="'+esc(thumb(images[0].url,1200))+'"><span class="detail-count">1 / '+images.length+'</span></button>'
      +(images.length>1?'<button class="dm-nav dm-prev" type="button" aria-label="Foto anterior">‹</button><button class="dm-nav dm-next" type="button" aria-label="Foto siguiente">›</button><div class="detail-thumbs">'+images.map((img,i)=>'<button type="button" class="detail-thumb'+(i?'':' active')+'" data-i="'+i+'" aria-label="Foto '+(i+1)+'"><img alt="" src="'+esc(thumb(img.url,240))+'" loading="lazy"></button>').join("")+'</div>':'')+'</div>'
    :'<div class="detail-gallery detail-gallery-empty">'+placeholderHtml(l.type,"Fotos próximamente · pedilas por WhatsApp")+'</div>';
  const waText="Hola Braier Propiedades, quisiera consultar por: "+l.title+" ("+location.origin+propertyUrl(l)+")";
  const hasPt=Number.isFinite(l.facts.lat)&&Number.isFinite(l.facts.lng);
  const mapQuery=hasPt?l.facts.lat+","+l.facts.lng:mapQueryOf(l.location), mapZoom=hasPt&&l.facts.geo!=="barrio"?16:15;
  const stOffer=l.offers.find(o=>!o.available)||l.offers[0]||{}, stTxt=/vendid/i.test(stOffer.status||"")?"vendida":/alquilad/i.test(stOffer.status||"")?"alquilada":"reservada";
  const notAvailable=!l.available?'<div class="detail-alert detail-gone"><span class="gone-stamp gone-'+stTxt+'">'+stTxt.toUpperCase()+'</span><div><strong>Esta propiedad ya está '+stTxt+'.</strong><p>Pero seguro tenemos algo parecido. Mirá las de abajo o contanos qué buscás y te avisamos apenas entre algo así.</p><a class="gone-wa" href="'+waLink("Hola Braier Propiedades, busco algo parecido a: "+l.title)+'" target="_blank" rel="noopener">Pedinos algo parecido</a></div></div>':'';
  const sims=similar(all,l);
  const desc2=structured(l.description,l.features);
  const where=whereOf(l), place=placeOf(l);
  const pin='<svg class="ubi-pin" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';
  const waIcon='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>';
  const shareIcon='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const mapsLink="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(mapQuery);
  const cuenta=cuentaMes(l), plata=n=>"$"+n.toLocaleString("es-AR"), dias=diasVisita();
  root.innerHTML=
    '<nav class="detail-crumbs"><a href="/#destacadas">‹ Todas las propiedades</a><span>'+esc(l.type)+'</span></nav>'
    +notAvailable
    +'<div class="detail-grid">'
      +'<div class="detail-left">'+gallery
        +'<section class="detail-card detail-description"><h2>Descripción</h2>'
          +'<div class="dx-clamp" id="dxDesc">'+(desc2.introHtml||(desc2.secsHtml?'':'<p>Consultanos para recibir más información sobre esta propiedad.</p>'))+'</div>'
          +'<button class="dx-more" type="button" id="dxMore" hidden>Ver más</button>'
          +(desc2.secsHtml?'<div class="dx-secs">'+desc2.secsHtml+'</div>':'')
        +'</section>'
        +(cuenta?'<section class="detail-card dx-cuenta"><h2>Cuánto es por mes</h2><dl><div><dt>Alquiler</dt><dd>'+plata(cuenta.alquiler)+'</dd></div><div><dt>Expensas</dt><dd>aprox. '+plata(cuenta.expensas)+'</dd></div><div class="tot"><dt>Total</dt><dd>aprox. '+plata(cuenta.alquiler+cuenta.expensas)+'</dd></div></dl></section>':'')
        +'<section class="detail-card detail-map"><h2>Ubicación</h2><div class="map-frame"><iframe title="Mapa de la zona" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q='+encodeURIComponent(mapQuery)+'&z='+mapZoom+'&t=h&hl=es&output=embed"></iframe>'
          +(where?'<div class="map-chip">'+pin+'<span>'+(place.startsWith(where)||/^-?\d/.test(mapQuery)&&place?'<strong>'+esc(place)+'</strong>':'<strong>'+esc(where)+'</strong>'+(place?' · '+esc(place):''))+'</span></div>':'')
          +'<a class="map-open" href="'+mapsLink+'" target="_blank" rel="noopener">Abrir en Maps ↗</a></div>'
          +'<small>Ubicación aproximada. Te pasamos la dirección exacta por WhatsApp.</small></section>'
        +(l.available?'<section class="detail-card dx-visita"><h2>¿Cuándo la querés ver?</h2><div class="vi-dias" role="group" aria-label="Día">'+dias.map((d,i)=>'<button type="button" data-dia="'+i+'" aria-pressed="false" aria-label="'+DIA[d.getDay()]+' '+d.getDate()+'"><small>'+DIA[d.getDay()].slice(0,3)+'</small>'+d.getDate()+'</button>').join("")+'</div><div class="vi-hora" role="group" aria-label="Horario"><button type="button" data-hora="a la mañana" aria-pressed="false">Mañana</button><button type="button" data-hora="a la tarde" aria-pressed="false">Tarde</button><button type="button" class="vi-pedir" id="pedirVisita">Pedir visita</button></div><small class="vi-nota">Te confirmamos el horario por WhatsApp.</small></section>':'')
      +'</div>'
      +'<aside class="detail-side"><div class="detail-panel">'
        +'<div class="detail-chips">'+l.offers.map(o=>'<span class="badge'+(o.available?'':' badge-off')+'">'+esc(OP_LABEL[o.op])+(o.available?'':' · '+esc(o.status))+'</span>').join("")+flags.map(b=>'<span class="pc-flag pc-'+b.k+'">'+esc(b.t)+'</span>').join("")+'</div>'
        +'<h1>'+esc(cardTitle(l))+'</h1>'
        +(place?'<p class="detail-location">'+pin+esc(place)+'</p>':'')
        +'<div class="detail-prices'+(offers.length>1?' multi':'')+'">'+offers.map(o=>'<div>'+(offers.length>1?'<small>'+esc(OP_LABEL[o.op])+'</small>':'')+'<strong>'+esc(o.label)+'</strong></div>').join("")+'</div>'
        +(expLine(l)?'<p class="detail-exp">'+esc(expLine(l))+'</p>':'')
        +(l.note?'<p class="detail-note">'+esc(l.note)+'</p>':'')
        +(facts.length?'<ul class="dx-icons">'+facts.map(([i,v])=>'<li><span aria-hidden="true">'+i+'</span>'+esc(v)+'</li>').join("")+'</ul>':'')
        +'<div class="dp-actions"><a class="property-contact" id="consultBtn" href="'+waLink(waText)+'" target="_blank" rel="noopener">'+waIcon+'Consultar por WhatsApp</a>'
        +'<button class="detail-share" type="button" aria-label="Compartir esta propiedad" title="Compartir">'+shareIcon+'</button></div>'
      +'</div></aside>'
    +'</div>'
    +'<div class="dx-bar"><div class="dx-bar-price">'+offers.map(o=>'<small>'+esc(OP_LABEL[o.op])+'</small><strong>'+esc(o.label)+'</strong>').slice(0,1).join("")+'</div><button class="dx-bar-btn" type="button" id="barConsult">Consultar</button></div>'
    +(sims.length?'<section class="detail-similar"><h2>Propiedades parecidas</h2><p class="similar-lede">'+(l.available?'Otras opciones que te pueden gustar.':'Esta ya no está, pero mirá estas que sí están disponibles.')+'</p><div class="similar-grid">'+sims.map(miniCard).join("")+'</div></section>':'');

  // Galería
  let index=0;
  const main=root.querySelector("#mainPhoto"), count=root.querySelector(".detail-count"), thumbs=[...root.querySelectorAll(".detail-thumb")];
  const show=i=>{if(!images.length)return;index=(i+images.length)%images.length;main.src=thumb(images[index].url,1200);count.textContent=(index+1)+" / "+images.length;thumbs.forEach((t,j)=>t.classList.toggle("active",j===index));};
  // Las portadas cuadradas suelen traer un cartel abajo (tipo, barrio y precio): se muestran enteras, sin recorte ni difuminado.
  // Las muy altas se alinean arriba. Las demás fotos se recortan como siempre.
  const medir=()=>{const r=main.naturalWidth/main.naturalHeight; if(!r) return; const b=main.parentNode, cuadrada=r>.9&&r<1.25;
    b.classList.toggle("entera",cuadrada); b.classList.toggle("alta",r<.7);
    if(index===0&&cuadrada){b.parentNode.classList.add("cuadrada");b.style.setProperty("--r",r.toFixed(4));}};
  if(main){main.addEventListener("load",medir);if(main.complete)medir();}
  thumbs.forEach(t=>t.addEventListener("click",()=>show(Number(t.dataset.i))));
  root.querySelector(".dm-prev")?.addEventListener("click",()=>show(index-1));
  root.querySelector(".dm-next")?.addEventListener("click",()=>show(index+1));
  const box=document.getElementById("lightbox"), boxImg=box.querySelector("img"), boxCount=box.querySelector(".lightbox-count");
  const boxShow=i=>{show(i);boxImg.src=thumb(images[index].url,1800);boxCount.textContent=(index+1)+" / "+images.length;};
  root.querySelector(".detail-main")?.addEventListener("click",()=>{box.hidden=false;document.body.classList.add("menu-open");boxShow(index);});
  const closeBox=()=>{box.hidden=true;document.body.classList.remove("menu-open");};
  box.querySelector(".lightbox-close").addEventListener("click",closeBox);
  box.querySelector(".lightbox-prev").addEventListener("click",()=>boxShow(index-1));
  box.querySelector(".lightbox-next").addEventListener("click",()=>boxShow(index+1));
  box.addEventListener("click",e=>{if(e.target===box)closeBox();});
  document.addEventListener("keydown",e=>{if(box.hidden)return;if(e.key==="Escape")closeBox();if(e.key==="ArrowLeft")boxShow(index-1);if(e.key==="ArrowRight")boxShow(index+1);});
  let startX=null;
  [box,root.querySelector(".detail-main")].filter(Boolean).forEach(area=>{
    area.addEventListener("touchstart",e=>{startX=e.touches[0].clientX},{passive:true});
    area.addEventListener("touchend",e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>35){const n=index+(dx<0?1:-1);box.hidden?show(n):boxShow(n);}startX=null;},{passive:true});
  });
  // Texto largo: se ven unas líneas y "Ver más".
  const dx=root.querySelector("#dxDesc"), more=root.querySelector("#dxMore");
  if(dx&&more&&dx.scrollHeight>dx.clientHeight+12){more.hidden=false;more.addEventListener("click",()=>{dx.classList.add("open");more.hidden=true;});}
  else if(dx) dx.classList.add("open");
  document.body.classList.add("has-dx-bar");
  const cb=root.querySelector("#consultBtn");
  if(cb&&"IntersectionObserver" in window){
    new IntersectionObserver(([en])=>document.body.classList.toggle("dx-bar-on",!en.isIntersecting&&en.boundingClientRect.top<0)).observe(cb);
  } else document.body.classList.add("dx-bar-on");
  // Toda la ficha va sobre un mismo fondo, con los colores difuminados de la foto de portada.
  if(images[0]) ambiente(images[0].url); else document.body.classList.add("con-amb");
  // Visita: se elige día y horario tocando, y viaja con la consulta.
  const vis={dia:null,hora:""}, vbox=root.querySelector(".dx-visita");
  vbox?.addEventListener("click",e=>{const b=e.target.closest("[data-dia],[data-hora]");if(!b)return;
    if(b.dataset.dia) vis.dia=dias[Number(b.dataset.dia)]; else vis.hora=b.dataset.hora;
    [...b.parentNode.querySelectorAll("[aria-pressed]")].forEach(x=>x.setAttribute("aria-pressed",x===b?"true":"false"));});
  const visita=()=>["Me gustaría visitarla",vis.dia?"el "+DIA[vis.dia.getDay()]+" "+vis.dia.getDate()+"/"+(vis.dia.getMonth()+1):"",vis.hora].filter(Boolean).join(" ")+".";
  // Consulta: antes de abrir WhatsApp pide nombre y WhatsApp, y la deja anotada en el CRM.
  bindConsult(l, waText, visita);
  // Compartir
  root.querySelector(".detail-share").addEventListener("click",async e=>{
    const url=location.origin+propertyUrl(l);
    try{
      if(navigator.share){await navigator.share({title:l.title,text:l.title+" · Braier Propiedades",url});return;}
      await navigator.clipboard.writeText(url); const b=e.currentTarget||e.target.closest("button"); b.classList.add("done"); b.title="Link copiado ✓"; setTimeout(()=>b.classList.remove("done"),1800);
    }catch{ /* el usuario canceló */ }
  });
}

// ---------- Consulta (queda en el CRM como lead "Web" vinculado a esta propiedad) ----------
const SAVED="braier-contacto";
function bindConsult(l, waText, visita){
  const btn=root.querySelector("#consultBtn"); if(!btn) return;
  const offer=l.offers.find(o=>o.available)||l.offers[0]||{};
  const wrap=document.createElement("div");
  wrap.className="modal-backdrop"; wrap.id="consultModal"; wrap.setAttribute("role","dialog"); wrap.setAttribute("aria-modal","true"); wrap.setAttribute("aria-labelledby","consultTitle");
  wrap.innerHTML='<div class="modal consult-modal"><h3 id="consultTitle">Consultá por esta propiedad</h3>'
    +'<p>Dejanos tu nombre y tu WhatsApp así te respondemos más rápido.</p>'
    +'<form id="consultForm"><div class="modal-grid">'
    +'<div class="field"><label for="cName">Nombre</label><input id="cName" name="nombre" autocomplete="name" placeholder="Tu nombre" required></div>'
    +'<div class="field"><label for="cPhone">Tu WhatsApp</label><input id="cPhone" name="telefono" type="tel" inputmode="tel" autocomplete="tel" placeholder="351…" required></div>'
    +'</div><p class="tasacion-error" id="consultError" hidden></p>'
    +'<div class="modal-actions"><button class="secondary" type="button" id="consultClose">Cerrar</button><button class="primary consult-go" type="submit">Abrir WhatsApp</button></div>'
    +'<a class="consult-skip" id="consultSkip" href="'+waLink(waText)+'" target="_blank" rel="noopener">Prefiero escribir directo por WhatsApp</a>'
    +'</form></div>';
  document.body.appendChild(wrap);
  const form=wrap.querySelector("#consultForm"), err=wrap.querySelector("#consultError");
  try{const saved=JSON.parse(localStorage.getItem(SAVED)||"{}");form.nombre.value=saved.nombre||"";form.telefono.value=saved.telefono||"";}catch{}
  const close=()=>{wrap.classList.remove("open");document.body.classList.remove("menu-open","consult-open");};
  let extra="";
  const open=e=>{e.preventDefault();extra=e.currentTarget.id==="pedirVisita"?visita():"";wrap.querySelector("#consultTitle").textContent=extra?"Pedí tu visita":"Consultá por esta propiedad";wrap.querySelector("#consultSkip").href=waLink(waText+(extra?". "+extra:""));wrap.classList.add("open");document.body.classList.add("menu-open","consult-open");setTimeout(()=>(form.nombre.value?form.querySelector(".consult-go"):form.nombre).focus(),80);};
  // El botón grande y el globito verde de WhatsApp de esta página abren lo mismo.
  btn.addEventListener("click",open);
  document.querySelector("a.whatsapp")?.addEventListener("click",open);
  root.querySelector("#pedirVisita")?.addEventListener("click",open);
  root.querySelector("#barConsult")?.addEventListener("click",open);
  wrap.querySelector("#consultClose").addEventListener("click",close);
  wrap.addEventListener("click",e=>{if(e.target===wrap)close();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&wrap.classList.contains("open"))close();});
  wrap.querySelector("#consultSkip").addEventListener("click",close);
  form.addEventListener("submit",e=>{
    e.preventDefault();
    const nombre=form.nombre.value.trim(), telefono=form.telefono.value.trim();
    if(nombre.length<2||telefono.replace(/\D/g,"").length<6){err.hidden=false;err.textContent="Completá tu nombre y tu WhatsApp.";return;}
    try{localStorage.setItem(SAVED,JSON.stringify({nombre,telefono}));}catch{}
    sendContact({tipo:"consulta",nombre,telefono,property_id:offer.rowId||l.id,operation:offer.op||"",mensaje:extra,link:location.origin+propertyUrl(l)});
    window.open(waLink("Hola Braier Propiedades, soy "+nombre+". Quisiera consultar por: "+l.title+" ("+location.origin+propertyUrl(l)+")"+(extra?". "+extra:"")),"_blank","noopener");
    close();
  });
}

async function init(){
  const id=idFromUrl();
  try{
    const all=await fetchListings();
    const l=all.find(x=>x.ids.includes(id));
    if(!l){
      root.innerHTML='<div class="detail-missing"><h1>No encontramos esta propiedad</h1><p>Puede que ya no esté publicada.</p><a class="property-contact" href="/#destacadas">Ver propiedades disponibles</a></div>';
      return;
    }
    if(l.id!==id) history.replaceState(null,"",propertyUrl(l));
    render(l,all);
  }catch(error){
    console.warn(error);
    root.innerHTML='<div class="detail-missing"><h1>No pudimos cargar la propiedad</h1><p>Probá de nuevo en un momento o escribinos.</p><a class="property-contact" href="'+waLink("Hola Braier Propiedades, quisiera consultar por una propiedad.")+'" target="_blank" rel="noopener">Escribir por WhatsApp</a></div>';
  }
}
init();

// "Volver": si venía navegando la web, vuelve adonde estaba, con sus filtros; si entró por un link, va a todas las propiedades.
document.querySelector(".back-btn")?.addEventListener("click",e=>{
  let interno=false; try{interno=new URL(document.referrer).origin===location.origin;}catch{}
  if(interno&&history.length>1){e.preventDefault();history.back();}
});
