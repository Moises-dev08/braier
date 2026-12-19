import {fetchListings, OP_LABEL, esc, sortValue, propertyUrl, waLink, placeholderHtml, sendContact, listingBadges, petsText, ageText, barrioOf, shortTitle, cardTitle, placeOf} from "./catalog-core.js";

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
    if(!lines.length) return "";
    const bullets=lines.filter(l=>/^[•\-–]\s*/.test(l));
    if(bullets.length&&bullets.length>=lines.length-1){
      const head=lines.length>bullets.length?'<h3 class="detail-subtitle">'+esc(lines[0].replace(/:$/,""))+'</h3>':"";
      return head+'<ul class="detail-list">'+bullets.map(l=>'<li>'+esc(l.replace(/^[•\-–]\s*/,""))+'</li>').join("")+'</ul>';
    }
    if(lines.length===1&&/^[A-ZÁÉÍÓÚÑ0-9 ,.:/()-]{6,}$/.test(lines[0])) return '<h3 class="detail-subtitle">'+esc(lines[0].replace(/:$/,""))+'</h3>';
    return '<p>'+lines.map(esc).join("<br>")+'</p>';
  }).join("");
}
function similar(all, l){
  const mainOp=(l.offers.find(o=>o.available)||l.offers[0]||{}).op;
  const ref=sortValue((l.offers.find(o=>o.op===mainOp))||null);
  const base=l.id.split("~")[0];
  const pool=all.filter(x=>x.id.split("~")[0]!==base&&x.available&&x.offers.some(o=>o.op===mainOp&&o.available));
  // Primero mismo tipo y mismo barrio, después mismo tipo, después el resto; dentro, el precio más parecido.
  return pool.map(x=>{const v=sortValue(x.offers.find(o=>o.op===mainOp));
      const tier=(x.type===l.type?0:2)+(x.facts.zona&&x.facts.zona===l.facts.zona?0:1);
      return {x,score:tier*1e13+(x.images.length?0:5e12)+(ref!=null&&v!=null?Math.abs(v-ref):1e12)};})
    .sort((a,b)=>a.score-b.score).slice(0,4).map(s=>s.x);
}
function miniCard(x){
  const offer=x.offers.find(o=>o.available)||x.offers[0];
  const img=x.images[0]?'<img alt="" src="'+esc(x.images[0].url)+'" loading="lazy">':placeholderHtml(x.type,"");
  return '<a class="similar-card" href="'+propertyUrl(x)+'"><div class="similar-media">'+img+'</div><div class="similar-body"><strong>'+esc(offer?offer.label:"Consultar precio")+'</strong><span>'+esc(cardTitle(x))+'</span><small>'+esc(placeOf(x))+'</small></div></a>';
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
  const facts=[];
  if(l.facts.dorm&&l.type!=="Locales")facts.push(["🛏️",l.facts.dorm+" dorm."]);
  if(l.facts.banos)facts.push(["🛁",l.facts.banos+" baño"+(l.facts.banos>1?"s":"")]);
  if(l.facts.m2)facts.push(["📐",l.facts.m2+" m²"]);
  if(l.facts.cochera)facts.push(["🚗","Cochera"]);
  if(petsText(l.facts.mascotas))facts.push(["🐾",petsText(l.facts.mascotas)]);
  if(ageText(l.facts.antiguedad))facts.push(["🏗️",ageText(l.facts.antiguedad)]);
  if(barrioOf(l))facts.push(["📍",barrioOf(l)]);
  const flags=listingBadges(l);
  const gallery=images.length
    ?'<div class="detail-gallery"><button class="detail-main" type="button" aria-label="Ver fotos en grande"><img id="mainPhoto" alt="'+esc(images[0].alt||l.title)+'" src="'+esc(images[0].url)+'"><span class="detail-count">1 / '+images.length+'</span></button>'
      +(images.length>1?'<div class="detail-thumbs">'+images.map((img,i)=>'<button type="button" class="detail-thumb'+(i?'':' active')+'" data-i="'+i+'" aria-label="Foto '+(i+1)+'"><img alt="" src="'+esc(img.url)+'" loading="lazy"></button>').join("")+'</div>':'')+'</div>'
    :'<div class="detail-gallery detail-gallery-empty">'+placeholderHtml(l.type,"Fotos próximamente · pedilas por WhatsApp")+'</div>';
  const waText="Hola Braier Propiedades, quisiera consultar por: "+l.title+" ("+location.origin+propertyUrl(l)+")";
  const mapQuery=l.location.replace(/\s·\s/g,", ")+(/c[oó]rdoba/i.test(l.location)?"":", Córdoba");
  const notAvailable=!l.available?'<div class="detail-alert">Esta propiedad ya no está disponible. <a href="'+waLink("Hola Braier Propiedades, busco algo parecido a: "+l.title)+'" target="_blank" rel="noopener">Pedinos algo parecido</a>.</div>':'';
  const sims=similar(all,l);
  root.innerHTML=
    '<nav class="detail-crumbs"><a href="/#destacadas">‹ Todas las propiedades</a><span>'+esc(l.type)+'</span></nav>'
    +notAvailable
    +'<div class="detail-grid">'
      +'<div class="detail-left">'+gallery
        +'<section class="detail-card detail-description"><h2>Descripción</h2><div class="dx-clamp" id="dxDesc">'+(paragraphs(l.description)||'<p>Consultanos para recibir más información sobre esta propiedad.</p>')
        +(l.features.length?'<ul class="detail-features">'+l.features.map(f=>'<li>'+esc(f)+'</li>').join("")+'</ul>':'')
        +'</div><button class="dx-more" type="button" id="dxMore" hidden>Ver toda la descripción</button></section>'
        +'<section class="detail-card detail-map"><h2>Ubicación</h2><p>'+esc(l.location)+'</p><div class="map-frame"><iframe title="Mapa de la zona" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q='+encodeURIComponent(mapQuery)+'&z=14&output=embed"></iframe></div><small>Ubicación aproximada. Te pasamos la dirección exacta por WhatsApp.</small></section>'
      +'</div>'
      +'<aside class="detail-side"><div class="detail-panel">'
        +'<div class="detail-chips">'+l.offers.map(o=>'<span class="badge'+(o.available?'':' badge-off')+'">'+esc(OP_LABEL[o.op].toUpperCase())+(o.available?'':' · '+esc(o.status.toUpperCase()))+'</span>').join("")+flags.map(b=>'<span class="pc-flag pc-'+b.k+'">'+esc(b.t)+'</span>').join("")+'</div>'
        +'<h1>'+esc(l.title)+'</h1><p class="detail-location">'+esc(l.location)+'</p>'
        +'<div class="detail-prices">'+offers.map(o=>'<div><small>'+esc(OP_LABEL[o.op])+'</small><strong>'+esc(o.label)+'</strong></div>').join("")+'</div>'
        +(l.note?'<p class="detail-note">'+esc(l.note)+'</p>':'')
        +(facts.length?'<ul class="dx-icons">'+facts.map(([i,v])=>'<li><span aria-hidden="true">'+i+'</span>'+esc(v)+'</li>').join("")+'</ul>':'')
        +(l.contract?'<p class="detail-contract">'+esc(l.contract)+'</p>':'')
        +'<a class="property-contact" id="consultBtn" href="'+waLink(waText)+'" target="_blank" rel="noopener">Consultar por WhatsApp</a>'
        +'<button class="detail-share" type="button">Compartir esta propiedad</button>'
      +'</div></aside>'
    +'</div>'
    +'<div class="dx-bar"><div class="dx-bar-price">'+offers.map(o=>'<small>'+esc(OP_LABEL[o.op])+'</small><strong>'+esc(o.label)+'</strong>').slice(0,1).join("")+'</div><button class="dx-bar-btn" type="button" id="barConsult">Consultar</button></div>'
    +(sims.length?'<section class="detail-similar"><h2>Propiedades similares</h2><div class="similar-grid">'+sims.map(miniCard).join("")+'</div></section>':'');

  // Galería
  let index=0;
  const main=root.querySelector("#mainPhoto"), count=root.querySelector(".detail-count"), thumbs=[...root.querySelectorAll(".detail-thumb")];
  const show=i=>{if(!images.length)return;index=(i+images.length)%images.length;main.src=images[index].url;count.textContent=(index+1)+" / "+images.length;thumbs.forEach((t,j)=>t.classList.toggle("active",j===index));};
  thumbs.forEach(t=>t.addEventListener("click",()=>show(Number(t.dataset.i))));
  const box=document.getElementById("lightbox"), boxImg=box.querySelector("img"), boxCount=box.querySelector(".lightbox-count");
  const boxShow=i=>{show(i);boxImg.src=images[index].url;boxCount.textContent=(index+1)+" / "+images.length;};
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
  // Descripción larga: se ve una parte y "Ver toda la descripción".
  const dx=root.querySelector("#dxDesc"), more=root.querySelector("#dxMore");
  if(dx&&more&&dx.scrollHeight>dx.clientHeight+40){more.hidden=false;more.addEventListener("click",()=>{dx.classList.add("open");more.hidden=true;});}
  else if(dx) dx.classList.add("open");
  document.body.classList.add("has-dx-bar");
  // Fondo "ambiente" tomado de la foto principal (se ve a través del vidrio del recuadro de datos).
  if(images[0]) document.body.style.setProperty("--amb","url('"+String(images[0].url).replace(/'/g,"%27")+"')");
  // Consulta: antes de abrir WhatsApp pide nombre y WhatsApp, y la deja anotada en el CRM.
  bindConsult(l, waText);
  // Compartir
  root.querySelector(".detail-share").addEventListener("click",async e=>{
    const url=location.origin+propertyUrl(l);
    try{
      if(navigator.share){await navigator.share({title:l.title,text:l.title+" · Braier Propiedades",url});return;}
      await navigator.clipboard.writeText(url); e.target.textContent="Link copiado ✓";
    }catch{ /* el usuario canceló */ }
  });
}

// ---------- Consulta (queda en el CRM como lead "Web" vinculado a esta propiedad) ----------
const SAVED="braier-contacto";
function bindConsult(l, waText){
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
  const open=e=>{e.preventDefault();wrap.classList.add("open");document.body.classList.add("menu-open","consult-open");setTimeout(()=>(form.nombre.value?form.querySelector(".consult-go"):form.nombre).focus(),80);};
  // El botón grande y el globito verde de WhatsApp de esta página abren lo mismo.
  btn.addEventListener("click",open);
  document.querySelector("a.whatsapp")?.addEventListener("click",open);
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
    sendContact({tipo:"consulta",nombre,telefono,property_id:offer.rowId||l.id,operation:offer.op||"",link:location.origin+propertyUrl(l)});
    window.open(waLink("Hola Braier Propiedades, soy "+nombre+". Quisiera consultar por: "+l.title+" ("+location.origin+propertyUrl(l)+")"),"_blank","noopener");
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
