// Propiedades destacadas de la portada: se deslizan al costado, cada foto se funde con la de al lado
// y el fondo toma los colores de la que está al frente.
import {esc, OP_LABEL, cardTitle, whereOf, placeOf, propertyUrl, porRealce, thumb} from "./catalog-core.js";
import {ambiente, fotoFondo} from "./ambiente.js";
const MAX=8, POR_TIPO=3;

// Disponibles y con foto, primero lo más llamativo, sin repetir la misma propiedad: casa, departamento, casa, departamento… y después el resto.
export function elegirDestacadas(lista){
  const con=porRealce(lista.filter(l=>l.available&&l.images.length)), de=t=>con.filter(l=>l.type===t).slice(0,POR_TIPO);
  const casas=de("Casas"), deptos=de("Departamentos"), out=[];
  for(let i=0;i<POR_TIPO;i++) out.push(casas[i],deptos[i]);
  return [...out,...de("Terrenos").slice(0,1),...de("Locales").slice(0,1),...de("Galpones").slice(0,1)].filter(Boolean).slice(0,MAX);
}
const pin='<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.200 7 13 7 13s7-7.800 7-13a7 7 0 0 0-7-7zm0 9.500A2.500 2.500 0 1 1 12 6.500a2.500 2.500 0 0 1 0 5z"/></svg>';
function ficha(l,i){
  const of=l.offers.filter(o=>o.available), donde=placeOf(l)||whereOf(l);
  return '<a class="ds" href="'+propertyUrl(l)+'"><span class="ds-marco"><img class="ds-foto" alt="" src="'+esc(thumb(l.images[0].url,900))+'"'+(i>1?' loading="lazy"':'')+'></span>'
    +'<span class="ds-texto">'
    +'<span class="ds-op">'+of.map(o=>esc(OP_LABEL[o.op])).join(" y ")+'</span>'
    +'<span class="ds-datos"><strong>'+esc(cardTitle(l))+'</strong>'+(donde?'<span class="ds-donde">'+pin+esc(donde)+'</span>':'')
    +'<span class="ds-precio">'+of.map(o=>'<b>'+esc(o.label)+'</b>').join("")+'<span class="ds-abrir">Abrir<i aria-hidden="true">›</i></span></span></span></span></a>';
}
export function pintarDestacadas(sec, lista){
  const L=elegirDestacadas(lista); sec.dataset.vacio=L.length?"":"1"; if(!L.length) return;
  sec.innerHTML='<div class="ds-cab"><h2>Propiedades destacadas</h2></div><div class="ds-caja">'
    +'<div class="ds-tira" tabindex="0" aria-label="Deslizá para ver las destacadas">'+L.map(ficha).join("")+'</div>'
    +'<button type="button" class="ds-fl" aria-label="Anterior" data-ds="-1">‹</button><button type="button" class="ds-fl" aria-label="Siguiente" data-ds="1">›</button></div>'
    +'<div class="ds-pie"><div class="ds-puntos" aria-hidden="true">'+L.map(()=>'<i></i>').join("")+'</div><button type="button" class="ds-todas" data-show-all="vitrina">Ver todas las disponibles</button></div>';
  const tira=sec.querySelector(".ds-tira"), items=[...tira.children], puntos=[...sec.querySelectorAll(".ds-puntos i")];
  let cual=-1, pide=false;
  const centro=()=>{const r=tira.getBoundingClientRect(), m=r.left+r.width/2; let k=0,d=1e9;items.forEach((x,i)=>{const b=x.getBoundingClientRect(),q=Math.abs(b.left+b.width/2-m);if(q<d-1){d=q;k=i;}});return k;};
  // Al deslizar: la foto corre un poco más lento que la pantalla y el texto aparece cuando su foto ya está al frente.
  const quieto=matchMedia("(prefers-reduced-motion:reduce)").matches;
  const fundir=()=>{const r=tira.getBoundingClientRect();
    items.map(x=>{const b=x.getBoundingClientRect();return [x,b,Math.max(0,Math.min(b.right,r.right)-Math.max(b.left,r.left))/b.width];}).forEach(([x,b,v])=>{
      x.style.setProperty("--ver",Math.max(0,Math.min(1,(v-.45)/.45)).toFixed(3));
      if(!quieto&&v>0) x.style.setProperty("--corre",(-(b.left+b.width/2-r.left-r.width/2)/r.width*9).toFixed(2)+"%");});};
  const flechas=sec.querySelectorAll("[data-ds]");
  const mirar=()=>{pide=false; if(!tira.clientWidth) return; fundir();
    // En la compu entran varias: en las puntas manda la primera o la última.
    const fin=tira.scrollWidth-tira.clientWidth, k=tira.scrollLeft<8?0:tira.scrollLeft>fin-8?items.length-1:centro();
    if(k===cual) return; cual=k; puntos.forEach((p,i)=>p.classList.toggle("on",i===k)); flechas[0].hidden=k===0; flechas[1].hidden=k===items.length-1; items.forEach((x,i)=>x.classList.toggle("on",i===k)); ambiente(fotoFondo(L[k]));};
  sec.fondo=()=>{cual=-1;mirar();};
  tira.addEventListener("scroll",()=>{if(!pide){pide=true;requestAnimationFrame(mirar);}},{passive:true});
  addEventListener("resize",()=>{if(!pide){pide=true;requestAnimationFrame(mirar);}},{passive:true});
  flechas.forEach(b=>b.addEventListener("click",()=>{const k=Math.max(0,Math.min(items.length-1,cual+Number(b.dataset.ds)));tira.scrollTo({left:items[k].offsetLeft-(tira.clientWidth-items[k].clientWidth)/2,behavior:"smooth"});}));
  mirar();
}
