// Fondo con los colores de una foto. Cambia de foto con un fundido y se va difuminando al bajar.
// En la portada se ve además la foto real detrás del buscador, que se pierde en el fondo al deslizar.
// Solo anima opacidad y posición (nunca el desenfoque), para que ande liviano en el celular.
import {thumb} from "./catalog-core.js";
const quieto=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
const VELO=[14,40,52], LUZ_MAX=.17; // con esta luz de fondo el texto blanco se lee bien
let caja=null, capas=[], activa=0, actual="", velo=null, bajo=null, oscuro=.45, pide=false, conReal=false;

function crear(){
  const par='<div class="amb-par"><i class="amb-a"></i><i class="amb-b"></i><i class="amb-f"></i></div>';
  caja=document.createElement("div"); caja.className="amb"; caja.setAttribute("aria-hidden","true");
  caja.innerHTML=par+par+'<div class="amb-velo"></div><div class="amb-velo amb-bajo"></div>';
  document.body.prepend(caja); document.body.classList.add("con-amb");
  capas=[...caja.querySelectorAll(".amb-par")]; [velo,bajo]=caja.querySelectorAll(".amb-velo");
  addEventListener("scroll",pedir,{passive:true}); addEventListener("resize",pedir); mover();
}
function pedir(){if(!pide){pide=true;requestAnimationFrame(mover);}}
// Al bajar: la foto se pierde, después el fondo pasa de poco a muy difuminado y los colores siguen cambiando de lugar.
function mover(){
  pide=false; if(!caja) return;
  const alto=Math.max(1,document.documentElement.scrollHeight-innerHeight), t=Math.min(1,Math.max(0,scrollY/alto));
  const p=Math.max(0,scrollY/innerHeight), onda=(1-Math.cos(p*Math.PI))/2;
  const b=p<1?onda:.45+.55*onda, f=Math.max(0,1-p/.6);
  // Con la foto real a la vista el velo queda abajo; al perderse la foto, cubre parejo.
  const v=conReal?f:0; velo.style.opacity=(oscuro*(1-.72*v)).toFixed(3); bajo.style.opacity=(oscuro*.72*v).toFixed(3);
  capas.forEach(c=>{const [a,m,s]=c.children;m.style.opacity=b.toFixed(3);s.style.opacity=f.toFixed(3);if(!quieto){a.style.translate=m.style.translate="0 "+(-5+10*t).toFixed(2)+"vh";s.style.translate="0 "+(-p*9).toFixed(2)+"vh";}});
}
// Ajuste según la foto: las oscuras se aclaran y las muy claras se oscurecen lo justo para que se lea el texto. Devuelve [brillo, velo].
function medir(img){
  try{
    const N=6, c=document.createElement("canvas"); c.width=c.height=N; const x=c.getContext("2d"); x.drawImage(img,0,0,N,N);
    const d=x.getImageData(0,0,N,N).data, lin=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};
    const luz=(i,b,a)=>[.2126,.7152,.0722].reduce((s,k,j)=>s+k*lin(Math.min(255,d[i+j]*b)*(1-a)+VELO[j]*a),0);
    const orden=[...Array(N*N)].map((_,k)=>k*4).sort((p,q)=>luz(p,1,0)-luz(q,1,0)), medio=orden[N*N/2], alto=orden[Math.floor(N*N*.86)];
    let b=1, a=.1; while(b<1.9&&luz(medio,b,0)<.13) b+=.05;
    while(a<.7&&luz(alto,b,a)>LUZ_MAX) a+=.02;
    return [b,a];
  }catch{return [1,.45];}
}
export function ambiente(url, conFoto){
  if(!url||url===actual) return; actual=url;
  if(!caja) crear();
  const src=thumb(url,64), css=u=>'url("'+u.replace(/"/g,"%22")+'")';
  const poner=([b,a])=>{
    if(url!==actual) return;
    activa=1-activa; const [x,y,f]=capas[activa].children;
    x.style.backgroundImage=y.style.backgroundImage=css(src);
    f.style.backgroundImage=conFoto?css(thumb(url,1000)):"none";
    capas[activa].style.setProperty("--br",b.toFixed(2)); oscuro=a; conReal=!!conFoto;
    capas.forEach((c,i)=>c.classList.toggle("on",i===activa)); mover();
  };
  const img=new Image(); if(!/^data:/.test(src)) img.crossOrigin="anonymous";
  img.onload=()=>poner(medir(img));
  img.onerror=()=>{const otra=new Image();otra.onload=()=>poner([1,.45]);otra.src=src;};
  img.src=src;
}
// La foto que va detrás del buscador: una de afuera (pileta, frente, terraza…), distinta de la portada, que suele llevar carteles.
const AFUERA=/pileta|piscina|terraza|frente|fachada|vista|patio|jard/i;
export function fotoFondo(l){
  const im=l.images; return (im.slice(1).find(i=>AFUERA.test(i.alt||""))||(AFUERA.test(im[0]?.alt||"")?im[0]:im[1])||im[0])?.url;
}
