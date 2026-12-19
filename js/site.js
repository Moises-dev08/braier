import {fetchListings, TYPE_ORDER, OP_LABEL, ZONA_GRUPOS, esc, norm, offerFor, sortValue, propertyUrl, placeholderHtml, sendContact, loadUsdRate} from "./catalog-core.js";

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
document.addEventListener("keydown",e=>{if(e.key==="Escape"){setMenu(false);closeModal()}});

// ---------- Estado del buscador (se refleja en el link para poder compartirlo) ----------
const OP_SLUG={venta:"Venta",alquiler:"Alquiler",temporario:"Temporal"};
const SLUG_OP={Venta:"venta",Alquiler:"alquiler",Temporal:"temporario"};
const state={op:"Todas",type:"",q:"",zona:"",dorm:0,max:"",cur:"ARS",sort:"destacadas"};
(function readUrl(){
  const p=new URLSearchParams(location.search);
  state.op=OP_SLUG[norm(p.get("op"))]||"Todas";
  const t=TYPE_ORDER.find(x=>norm(x)===norm(p.get("tipo")));state.type=t||"";
  state.q=p.get("q")||""; state.zona=p.get("zona")||""; state.dorm=Number(p.get("dorm"))||0;
  state.max=p.get("max")||""; state.cur=p.get("moneda")==="USD"?"USD":"ARS"; state.sort=p.get("orden")||"destacadas";
})();
function writeUrl(){
  const p=new URLSearchParams();
  if(state.op!=="Todas")p.set("op",SLUG_OP[state.op]);
  if(state.type)p.set("tipo",norm(state.type));
  if(state.q)p.set("q",state.q);
  if(state.zona)p.set("zona",state.zona);
  if(state.dorm)p.set("dorm",state.dorm);
  if(state.max){p.set("max",state.max);p.set("moneda",state.cur);}
  if(state.sort!=="destacadas")p.set("orden",state.sort);
  const qs=p.toString();
  history.replaceState(null,"",location.pathname+(qs?"?"+qs:"")+location.hash);
}

const el=id=>document.getElementById(id);
const typeSelect=el("typeSelect"), qInput=el("searchText"), zonaSelect=el("zonaSelect"), dormSelect=el("dormSelect"),
      maxInput=el("maxPrice"), curSelect=el("currencySelect"), sortSelect=el("sortSelect"), cards=el("cards"),
      resultBar=el("resultBar"), emptyState=el("emptyState"), rentedBox=el("rentedBox");
let listings=[], loaded=false;

function syncControls(){
  document.querySelectorAll("[data-op]").forEach(b=>{const on=b.dataset.op===state.op;b.classList.toggle("active",on);b.setAttribute("aria-pressed",on?"true":"false")});
  document.querySelectorAll("[data-set-op]").forEach(b=>{const on=b.dataset.setOp===state.op;b.classList.toggle("active",on);b.setAttribute("aria-pressed",on?"true":"false")});
  const all=state.op==="Todas"&&!state.type&&!state.q&&!state.zona&&!state.dorm&&!state.max;
  document.querySelectorAll("[data-show-all]").forEach(b=>{b.classList.toggle("active",all);b.setAttribute("aria-pressed",all?"true":"false")});
  document.querySelectorAll(".cat").forEach(c=>{const on=c.dataset.type===state.type;c.classList.toggle("active",on);c.setAttribute("aria-pressed",on?"true":"false")});
  typeSelect.value=state.type; qInput.value=state.q; dormSelect.value=String(state.dorm||"");
  maxInput.value=state.max?Number(state.max).toLocaleString("es-AR"):""; curSelect.value=state.cur; sortSelect.value=state.sort;
  if(zonaSelect.querySelector('option[value="'+CSS.escape(state.zona)+'"]'))zonaSelect.value=state.zona;
  el("moreFilters").classList.toggle("has-active",!!(state.zona||state.dorm||state.max||state.sort!=="destacadas"));
}

// ---------- Filtros ----------
// "Noroeste", "Centro" y "Sur" son atajos: tildan varios barrios. El resto es un barrio puntual.
function inZona(barrio, sel){
  const g=ZONA_GRUPOS[sel];
  return g?g.some(b=>norm(b)===norm(barrio)):norm(barrio)===norm(sel);
}
function matches(l, ignoreAvailability){
  const offer=offerFor(l,state.op);
  if(state.op!=="Todas"&&!offer) return false;
  if(state.type&&l.type!==state.type) return false;
  if(state.zona&&!inZona(l.facts.zona,state.zona)) return false;
  if(state.dorm&&!(l.facts.dorm>=state.dorm)) return false;
  if(state.q){const words=norm(state.q).split(/\s+/).filter(Boolean);if(!words.every(w=>l.search.includes(w))) return false;}
  if(state.max){
    const max=Number(state.max);
    const pool=state.op==="Todas"?l.offers.filter(o=>o.available):[offer];
    if(!pool.some(o=>o&&o.amount!=null&&o.currency===state.cur&&o.amount<=max)) return false;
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
  else out.sort((a,b)=>a.sort-b.sort);
  return out;
}

// ---------- Tarjetas ----------
function priceBlock(l){
  if(state.op!=="Todas"){const o=offerFor(l,state.op);return '<div class="price">'+esc(o?o.label:"Consultar precio")+'</div>';}
  const offers=l.offers.filter(o=>o.available);
  const list=offers.length?offers:l.offers;
  if(list.length===1) return '<div class="price">'+esc(list[0].label)+'</div>';
  return '<div class="price price-multi">'+list.map(o=>'<span><small>'+esc(OP_LABEL[o.op])+'</small>'+esc(o.label)+'</span>').join("")+'</div>';
}
function cardHtml(l, rented=false){
  const imgs=l.images;
  const chips=l.offers.map(o=>'<span class="badge'+(o.available?'':' badge-off')+'">'+esc(OP_LABEL[o.op].toUpperCase())+(o.available?'':' · '+esc(o.status.toUpperCase()))+'</span>').join("")
    +l.badges.map(b=>'<span class="badge badge-light">'+esc(b)+'</span>').join("");
  const slides=imgs.map((img,i)=>'<div class="card-slide"><img alt="'+esc(img.alt||l.title)+'" src="'+esc(img.url)+'"'+(i?' loading="lazy"':'')+'></div>').join("");
  const dots=imgs.map((_,i)=>'<button aria-label="Ir a foto '+(i+1)+'" class="card-dot'+(i===0?' active':'')+'" type="button"></button>').join("");
  const media=imgs.length
    ?'<div class="card-slider'+(imgs.length===1?' single-photo':'')+'"><div class="card-slides">'+slides+'</div><button aria-label="Foto anterior" class="card-nav card-prev" type="button">‹</button><button aria-label="Siguiente foto" class="card-nav card-next" type="button">›</button><div class="card-dots">'+dots+'</div></div><div class="counter">'+imgs.length+' '+(imgs.length===1?'foto':'fotos')+'</div>'
    :placeholderHtml(l.type);
  const facts=[];
  if(l.facts.dorm&&l.type!=="Locales")facts.push(l.facts.dorm+" dorm.");
  if(l.facts.banos)facts.push(l.facts.banos+" baño"+(l.facts.banos>1?"s":""));
  if(l.facts.m2)facts.push(l.facts.m2+" m²");
  if(l.facts.cochera)facts.push("Cochera");
  const meta=(facts.length?facts:l.meta).map(x=>'<span>'+esc(x)+'</span>').join("");
  const note=l.note&&!rented?'<div class="card-note">'+esc(l.note)+'</div>':'';
  return '<article class="card'+(rented?' card-rented':'')+'" data-property-id="'+esc(l.id)+'"><div class="card-media">'+media+'<div class="badges">'+chips+'</div></div><div class="card-body">'+priceBlock(l)+'<h3><a href="'+propertyUrl(l)+'">'+esc(l.title)+'</a></h3><div class="location">'+esc(l.location)+'</div>'+note+'<div class="meta">'+meta+'</div><a class="card-action" href="'+propertyUrl(l)+'">Ver propiedad</a></div></article>';
}
function groupHtml(type, rows){
  const label=rows.length===1?"1 propiedad":rows.length+" propiedades";
  return '<section class="property-type-group" data-property-type="'+esc(type)+'"><div class="property-type-head"><div class="property-type-title"><span class="property-type-kicker">TIPO DE PROPIEDAD</span><h4>'+esc(type)+'</h4></div><span class="property-type-count">'+label+'</span></div><div class="operation-grid property-type-grid">'+rows.map(r=>cardHtml(r)).join("")+'</div></section>';
}
const PANEL_TITLE={Todas:"Propiedades disponibles",Venta:"Propiedades en venta",Alquiler:"Propiedades en alquiler",Temporal:"Alquileres temporarios"};
function render(){
  if(!loaded) return;
  const visible=sortList(listings.filter(l=>matches(l,false)));
  const sorted=state.sort!=="destacadas";
  const body=sorted
    ?'<div class="operation-grid property-type-grid sorted-grid">'+visible.map(r=>cardHtml(r)).join("")+'</div>'
    :TYPE_ORDER.map(t=>[t,visible.filter(l=>l.type===t)]).filter(([,r])=>r.length).map(([t,r])=>groupHtml(t,r)).join("");
  const label=visible.length===1?"1 propiedad":visible.length+" propiedades";
  cards.innerHTML=visible.length?'<section class="operation-panel operation-panel-'+(state.op==="Venta"?"sales":"rentals")+'"><div class="operation-panel-head"><div class="operation-panel-title"><h3>'+esc(PANEL_TITLE[state.op])+'</h3></div><span class="operation-count">'+label+'</span></div>'+body+'</section>':"";
  emptyState.hidden=visible.length!==0;
  const active=[state.type,state.zona,state.dorm?state.dorm+"+ dorm.":"",state.max?"hasta "+(state.cur==="USD"?"USD ":"$")+Number(state.max).toLocaleString("es-AR"):"",state.q?"“"+state.q+"”":""].filter(Boolean);
  resultBar.innerHTML='<span><strong>'+label+'</strong>'+(active.length?' · '+esc(active.join(" · ")):'')+'</span>'+(active.length||state.op!=="Todas"?'<button type="button" data-show-all="bar">Limpiar filtros</button>':'');
  resultBar.querySelector("[data-show-all]")?.addEventListener("click",()=>resetCatalog());
  // No disponibles (alquiladas / reservadas): al final, plegadas.
  const rented=listings.filter(l=>!matches(l,false)&&matches(l,true));
  rentedBox.hidden=!rented.length;
  if(rented.length){
    rentedBox.querySelector("summary span").textContent="Recién alquiladas o reservadas ("+rented.length+")";
    rentedBox.querySelector(".rented-grid").innerHTML=rented.map(r=>cardHtml(r,true)).join("");
  }
  bindSliders(document);
  syncControls(); writeUrl();
}

function bindSliders(root){root.querySelectorAll(".card-slider:not([data-bound])").forEach(slider=>{
  slider.dataset.bound="1";
  const track=slider.querySelector(".card-slides"), slides=[...slider.querySelectorAll(".card-slide")], dots=[...slider.querySelectorAll(".card-dot")];
  let index=0;
  const go=i=>{index=(i+slides.length)%slides.length;track.style.transform="translateX(-"+index*100+"%)";dots.forEach((d,j)=>d.classList.toggle("active",j===index));};
  slider.querySelector(".card-prev").addEventListener("click",e=>{e.preventDefault();go(index-1)});
  slider.querySelector(".card-next").addEventListener("click",e=>{e.preventDefault();go(index+1)});
  dots.forEach((d,i)=>d.addEventListener("click",e=>{e.preventDefault();go(i)}));
  let startX=null;
  slider.addEventListener("touchstart",e=>{startX=e.touches[0].clientX},{passive:true});
  slider.addEventListener("touchend",e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>35)go(index+(dx<0?1:-1));startX=null;},{passive:true});
});}

// ---------- Eventos del buscador ----------
function toCatalog(){el("destacadas").scrollIntoView({behavior:"smooth"});}
function setOp(op){state.op=(op&&op!=="Todas"&&state.op===op)?"Todas":(op||"Todas");render();}
document.querySelectorAll("[data-op]").forEach(b=>b.addEventListener("click",()=>setOp(b.dataset.op)));
document.querySelectorAll("[data-set-op]").forEach(b=>b.addEventListener("click",e=>{e.preventDefault();state.op=b.dataset.setOp;render();setMenu(false);toCatalog();}));
document.querySelectorAll(".cat").forEach(c=>c.addEventListener("click",()=>{state.type=state.type===c.dataset.type?"":c.dataset.type;render();toCatalog();}));
typeSelect.addEventListener("change",()=>{state.type=typeSelect.value;render();});
let qTimer=null;
qInput.addEventListener("input",()=>{clearTimeout(qTimer);qTimer=setTimeout(()=>{state.q=qInput.value.trim();render();},180);});
qInput.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();state.q=qInput.value.trim();render();toCatalog();qInput.blur();}});
zonaSelect.addEventListener("change",()=>{state.zona=zonaSelect.value;render();});
dormSelect.addEventListener("change",()=>{state.dorm=Number(dormSelect.value)||0;render();});
maxInput.addEventListener("input",()=>{const digits=maxInput.value.replace(/\D/g,"");maxInput.value=digits?Number(digits).toLocaleString("es-AR"):"";clearTimeout(qTimer);qTimer=setTimeout(()=>{state.max=digits;render();},350);});
curSelect.addEventListener("change",()=>{state.cur=curSelect.value;render();});
sortSelect.addEventListener("change",()=>{state.sort=sortSelect.value;render();});
el("searchBtn").addEventListener("click",()=>{state.q=qInput.value.trim();render();toCatalog();});
el("moreFiltersBtn").addEventListener("click",()=>{const box=el("moreFilters");const open=!box.classList.contains("open");box.classList.toggle("open",open);el("moreFiltersBtn").setAttribute("aria-expanded",open?"true":"false");});
function resetCatalog(){Object.assign(state,{op:"Todas",type:"",q:"",zona:"",dorm:0,max:"",cur:"ARS",sort:"destacadas"});render();}
document.querySelectorAll("[data-show-all]").forEach(b=>b.addEventListener("click",e=>{if(b.tagName==="A")e.preventDefault();resetCatalog();setMenu(false);if(b.dataset.showAll==="menu")toCatalog();}));

async function loadCatalog(){
  try{
    listings=await fetchListings();
    const zonas=[...new Set(listings.filter(l=>l.available).map(l=>l.facts.zona).filter(z=>z&&z!=="Otra"))].sort((a,b)=>a.localeCompare(b,"es"));
    const atajos=Object.keys(ZONA_GRUPOS).filter(g=>zonas.some(z=>inZona(z,g)));
    zonaSelect.innerHTML='<option value="">Todos los barrios</option>'
      +(atajos.length?'<optgroup label="Atajos">'+atajos.map(g=>'<option value="'+esc(g)+'">'+esc(g)+' (todos)</option>').join("")+'</optgroup>':'')
      +'<optgroup label="Barrios">'+zonas.map(z=>'<option value="'+esc(z)+'">'+esc(z)+'</option>').join("")+'</optgroup>';
    loaded=true; cards.classList.remove("is-loading"); render();
    // Cotización del día para ordenar por precio mezclando pesos y dólares.
    loadUsdRate().then(ok=>{if(ok&&(state.sort==="menor"||state.sort==="mayor"))render();});
    if(location.search&&location.hash!=="#destacadas"&&(state.q||state.type||state.op!=="Todas"))toCatalog();
  }catch(error){
    console.warn("No se pudo cargar el catálogo",error);
    cards.classList.remove("is-loading");
    cards.innerHTML='<div class="empty-state">No pudimos cargar las propiedades en este momento. <a href="https://wa.me/543517191888?text='+encodeURIComponent("Hola Braier Propiedades, quisiera ver las propiedades disponibles.")+'" target="_blank" rel="noopener">Escribinos por WhatsApp</a> y te las mandamos.</div>';
  }
}
syncControls();
loadCatalog();

// ---------- Tasación ----------
const modal=el("tasacionModal"), tasacionForm=el("tasacionForm"), sendTasacion=el("sendTasacion"), tasacionError=el("tasacionError");
function resetTasacion(){tasacionForm.reset();sendTasacion.disabled=false;sendTasacion.textContent="Solicitar tasación";tasacionError.hidden=true;tasacionError.textContent=""}
function openModal(){modal.classList.add("open");setMenu(false);setTimeout(()=>modal.querySelector("input").focus(),100)}
function closeModal(){modal.classList.remove("open");resetTasacion()}
el("openTasacion").addEventListener("click",openModal);
el("closeTasacion").addEventListener("click",closeModal);
modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});
tasacionForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const data=new FormData(tasacionForm);
  const fullName=String(data.get("full_name")||"").trim(), phone=String(data.get("phone")||"").trim(), email=String(data.get("email")||"").trim();
  if(fullName.length<2||phone.length<6){tasacionError.hidden=false;tasacionError.textContent="Completá nombre y teléfono.";return}
  sendTasacion.disabled=true; sendTasacion.textContent="Enviando…"; tasacionError.hidden=true;
  try{
    // Queda en el CRM (Personas, origen "Web") y les llega un aviso al celular.
    const ok=await sendContact({tipo:"tasacion",nombre:fullName,telefono:phone,email,
      tipo_propiedad:String(data.get("property_type")||""),ubicacion:String(data.get("location")||"").trim(),mensaje:String(data.get("comment")||"").trim()});
    if(!ok) throw new Error("no se pudo guardar");
    sendTasacion.textContent="Enviado ✓";
  }catch(error){
    console.warn(error); sendTasacion.disabled=false; sendTasacion.textContent="Solicitar tasación";
    tasacionError.hidden=false; tasacionError.textContent="No se pudo enviar. Probá de nuevo.";
  }
});

// ---------- Propietarios ----------
const ownerLeadForm=el("ownerLeadForm");
if(ownerLeadForm)ownerLeadForm.addEventListener("submit",e=>{
  e.preventDefault();
  const form=e.currentTarget, data=new FormData(form);
  // Primero queda anotado en el CRM (en segundo plano), después se abre WhatsApp como siempre.
  sendContact({tipo:"propietario",nombre:String(data.get("ownerName")||"").trim(),telefono:String(data.get("ownerPhone")||"").trim(),
    necesita:String(data.get("ownerOperation")||""),tipo_propiedad:String(data.get("ownerType")||""),mensaje:String(data.get("ownerMessage")||"").trim()});
  const message=["Hola Braier Propiedades, quiero publicar una propiedad.","Nombre: "+data.get("ownerName"),"WhatsApp: "+data.get("ownerPhone"),"Necesito: "+data.get("ownerOperation"),"Tipo de propiedad: "+data.get("ownerType"),"Mensaje: "+(data.get("ownerMessage")||"Sin mensaje adicional")].join("\n");
  window.open("https://wa.me/543517191888?text="+encodeURIComponent(message),"_blank","noopener");
  const submit=form.querySelector('button[type="submit"]');
  if(submit){const original=submit.innerHTML;submit.textContent="Consulta preparada ✓";setTimeout(()=>{submit.innerHTML=original},2200)}
});
