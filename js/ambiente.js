// Fondo gris con una foto difuminada atrás. Cambia de foto con un fundido y se va difuminando más al bajar.
// Solo anima opacidad y posición (nunca el desenfoque), para que ande liviano en el celular.
import {thumb} from "./catalog-core.js";
const quieto=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
const VELO=[58,68,74], LUZ_MAX=.17; // con esta luz de fondo el texto blanco se lee bien
let caja=null, capas=[], activa=0, actual="", velo=null, pide=false;

function crear(){
  const par='<div class="amb-par"><i class="amb-a"></i><i class="amb-b"></i></div>';
  caja=document.createElement("div"); caja.className="amb"; caja.setAttribute("aria-hidden","true");
  caja.innerHTML=par+par+'<div class="amb-velo"></div>';
  document.body.prepend(caja); document.body.classList.add("con-amb");
  capas=[...caja.querySelectorAll(".amb-par")]; velo=caja.querySelector(".amb-velo");
  addEventListener("scroll",pedir,{passive:true}); addEventListener("resize",pedir); mover();
}
function pedir(){if(!pide){pide=true;requestAnimationFrame(mover);}}
// Al bajar, la foto pasa de poco a muy difuminada y después sigue cambiando despacio.
function mover(){
  pide=false; if(!caja) return;
  const alto=Math.max(1,document.documentElement.scrollHeight-innerHeight), t=Math.min(1,Math.max(0,scrollY/alto));
  const p=Math.max(0,scrollY/innerHeight), onda=(1-Math.cos(p*Math.PI))/2;
  const b=p<1?.7*onda:.3+.4*onda;
  capas.forEach(c=>{const [a,m]=c.children;m.style.opacity=b.toFixed(3);if(!quieto){a.style.translate=m.style.translate="0 "+(-5+10*t).toFixed(2)+"vh";}});
}
// Ajuste según la foto: las oscuras se aclaran y las muy claras se oscurecen lo justo para que se lea el texto. Devuelve [brillo, velo].
function medir(img){
  try{
    const N=6, c=document.createElement("canvas"); c.width=c.height=N; const x=c.getContext("2d"); x.drawImage(img,0,0,N,N);
    const d=x.getImageData(0,0,N,N).data, lin=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};
    const luz=(i,b,a)=>[.2126,.7152,.0722].reduce((s,k,j)=>s+k*lin(Math.min(255,d[i+j]*b)*(1-a)+VELO[j]*a),0);
    const orden=[...Array(N*N)].map((_,k)=>k*4).sort((p,q)=>luz(p,1,0)-luz(q,1,0)), medio=orden[N*N/2], alto=orden[Math.floor(N*N*.86)];
    let b=1, a=.34; while(b<1.9&&luz(medio,b,0)<.13) b+=.05;
    while(a<.7&&luz(alto,b,a)>LUZ_MAX) a+=.02;
    return [b,a];
  }catch{return [1,.55];}
}
export function ambiente(url){
  if(!url||url===actual) return; actual=url;
  if(!caja) crear();
  const src=thumb(url,160), css=u=>'url("'+u.replace(/"/g,"%22")+'")';
  const poner=([b,a])=>{
    if(url!==actual) return;
    activa=1-activa; const [x,y]=capas[activa].children;
    x.style.backgroundImage=y.style.backgroundImage=css(src);
    capas[activa].style.setProperty("--br",b.toFixed(2)); velo.style.opacity=a.toFixed(2);
    capas.forEach((c,i)=>c.classList.toggle("on",i===activa)); mover();
  };
  const img=new Image(); if(!/^data:/.test(src)) img.crossOrigin="anonymous";
  img.onload=()=>poner(medir(img));
  img.onerror=()=>{const otra=new Image();otra.onload=()=>poner([1,.55]);otra.src=src;};
  img.src=src;
}
// La foto que va de fondo: una de afuera (pileta, frente, terraza…), distinta de la portada, que suele llevar carteles.
const AFUERA=/pileta|piscina|terraza|frente|fachada|vista|patio|jard/i;
export function fotoFondo(l){
  const im=l.images; return (im.slice(1).find(i=>AFUERA.test(i.alt||""))||(AFUERA.test(im[0]?.alt||"")?im[0]:im[1])||im[0])?.url;
}
