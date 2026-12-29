// Fondo difuminado con los colores de una foto. Cambia de foto con un fundido y se va moviendo al bajar.
// Solo anima opacidad y posición (nunca el desenfoque), para que ande liviano en el celular.
import {thumb} from "./catalog-core.js";
const quieto=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
let caja=null, capas=[], activa=0, actual="", velo=null, pide=false;

function crear(){
  caja=document.createElement("div"); caja.className="amb"; caja.setAttribute("aria-hidden","true");
  caja.innerHTML='<div class="amb-par"><i class="amb-a"></i><i class="amb-b"></i></div><div class="amb-par"><i class="amb-a"></i><i class="amb-b"></i></div><div class="amb-velo"></div><div class="amb-hondo"></div>';
  document.body.prepend(caja); document.body.classList.add("con-amb");
  capas=[...caja.querySelectorAll(".amb-par")]; velo=caja.querySelector(".amb-hondo");
  addEventListener("scroll",pedir,{passive:true}); addEventListener("resize",pedir); mover();
}
function pedir(){if(!pide){pide=true;requestAnimationFrame(mover);}}
// Al bajar, los mismos colores se dan vuelta de lugar (capa b) y vuelven; hacia el final el fondo se pone más hondo.
function mover(){
  pide=false; if(!caja) return;
  const alto=Math.max(1,document.documentElement.scrollHeight-innerHeight), t=Math.min(1,Math.max(0,scrollY/alto));
  const pantallas=quieto?0:scrollY/innerHeight;
  const b=(1-Math.cos(pantallas*Math.PI/1.1))/2;
  capas.forEach(c=>{c.lastElementChild.style.opacity=b.toFixed(3);if(!quieto)c.style.transform="translate3d(0,"+(-6+12*t).toFixed(2)+"%,0)";});
  velo.style.opacity=(t*.75).toFixed(3);
}
export function ambiente(url){
  if(!url||url===actual) return; actual=url;
  if(!caja) crear();
  const src=thumb(url,64), img=new Image();
  img.onload=()=>{
    if(url!==actual) return;
    activa=1-activa; const u='url("'+src.replace(/"/g,"%22")+'")';
    capas[activa].querySelectorAll("i").forEach(i=>{i.style.backgroundImage=u;});
    capas.forEach((c,i)=>c.classList.toggle("on",i===activa)); mover();
  };
  img.src=src;
}
