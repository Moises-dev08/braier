// Mapa de propiedades (Leaflet + OpenStreetMap). Se carga solo cuando alguien toca "Mapa".
// Solo se marcan las propiedades con ubicación confirmada; las que no, se avisan aparte (nunca se inventa un punto).
import {esc, offerFor, propertyUrl, cardTitle, placeOf, thumb} from "./catalog-core.js";

let leafletReady=null, map=null, layer=null;
function loadLeaflet(){
  if(window.L) return Promise.resolve();
  if(leafletReady) return leafletReady;
  leafletReady=new Promise((ok,fail)=>{
    const css=document.createElement("link");css.rel="stylesheet";css.href="/css/vendor/leaflet.css";document.head.appendChild(css);
    const s=document.createElement("script");s.src="/js/vendor/leaflet.js";s.onload=ok;s.onerror=fail;document.head.appendChild(s);
  });
  return leafletReady;
}
export const hasGeo=l=>l.facts&&Number.isFinite(l.facts.lat)&&Number.isFinite(l.facts.lng);

function priceText(l, op){
  const o=op&&op!=="Todas"?offerFor(l,op):(l.offers.find(x=>x.available)||l.offers[0]);
  if(!o||o.amount==null) return "Consultar";
  const n=o.amount>=1e6?(o.amount/1e6).toLocaleString("es-AR",{maximumFractionDigits:1})+" M":o.amount>=1e4?Math.round(o.amount/1000)+" mil":o.amount.toLocaleString("es-AR");
  return (o.currency==="USD"?"USD ":"$")+n;
}
function popupCard(l, op){
  const img=l.images[0]?'<img alt="" src="'+esc(thumb(l.images[0].url,360))+'">':'<div class="mp-noimg"></div>';
  const o=op&&op!=="Todas"?offerFor(l,op):(l.offers.find(x=>x.available)||l.offers[0]);
  return '<a class="mp-card" href="'+propertyUrl(l)+'">'+img+'<span class="mp-b"><strong>'+esc(o?o.label:"Consultar precio")+'</strong><span>'+esc(cardTitle(l))+'</span>'
    +(l.facts.geo==="barrio"?'<small>Ubicación aproximada (barrio)</small>':(placeOf(l)?'<small>'+esc(placeOf(l))+'</small>':''))+'</span></a>';
}

export async function showMap(box, items, op){
  await loadLeaflet();
  const el=box.querySelector("#mapEl");
  if(!map){
    map=L.map(el,{zoomControl:true,attributionControl:true,scrollWheelZoom:false,tap:true}).setView([-31.4201,-64.1888],12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
    layer=L.layerGroup().addTo(map);
  }
  layer.clearLayers();
  const withGeo=items.filter(hasGeo), without=items.length-withGeo.length;
  // Mismo punto (mismo edificio / complejo / barrio): un solo pin con la cantidad.
  const groups=new Map();
  withGeo.forEach(l=>{const k=l.facts.lat.toFixed(4)+","+l.facts.lng.toFixed(4);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l);});
  const pts=[];
  groups.forEach(g=>{
    const f=g[0].facts, approx=g.every(x=>x.facts.geo==="barrio");
    const label=g.length>1?g.length+" propiedades":priceText(g[0],op);
    const icon=L.divIcon({className:"mp-pin-wrap",html:'<span class="mp-pin'+(approx?' approx':'')+(g.length>1?' multi':'')+'">'+esc(label)+'</span>',iconSize:null,iconAnchor:[0,0]});
    const m=L.marker([f.lat,f.lng],{icon}).addTo(layer);
    m.bindPopup('<div class="mp-pop">'+(approx?'<p class="mp-approx">Ubicación aproximada: barrio</p>':'')+g.map(l=>popupCard(l,op)).join("")+'</div>',{maxWidth:300,minWidth:230,autoPanPaddingTopLeft:[20,120],autoPanPaddingBottomRight:[20,30]});
    pts.push([f.lat,f.lng]);
  });
  setTimeout(()=>{map.invalidateSize();if(pts.length>1)map.fitBounds(pts,{padding:[40,40],maxZoom:15});else if(pts.length===1)map.setView(pts[0],15);},60);
  const note=box.querySelector("#mapNote");
  note.innerHTML=(without?'<strong>'+without+'</strong> '+(without>1?'propiedades no tienen':'propiedad no tiene')+' ubicación en el mapa. <button type="button" data-view="list">Verlas en la lista</button>. ':'')+(withGeo.some(x=>x.facts.geo==="barrio")?'Los pins punteados marcan el barrio, no la dirección exacta.':'');
}
