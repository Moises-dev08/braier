// Propietarios y tasación: se contesta tocando botones y sale el mensaje armado por WhatsApp.
import {esc, waLink, sendContact, TYPE_ICON} from "./catalog-core.js";
const ACCION=["Vender","Alquilar","Que la administren","Saber cuánto vale"];
const TIPOS=[["Casa","Casas"],["Departamento","Departamentos"],["Local","Locales"],["Terreno","Terrenos"],["Galpón","Galpones"],["Predio","Predios"]];
const FEM={Casa:"una casa",Departamento:"un departamento",Local:"un local",Terreno:"un terreno",Galpón:"un galpón",Predio:"un predio"};
const BARRIOS=["Valle Escondido","Centro","Nueva Córdoba","Cofico","Güemes","General Paz","Alta Córdoba","Cerro de las Rosas","Villa Belgrano","Sierras Chicas","Otro barrio"];
const r={}; let caja=null;

function pasos(){
  const p=["accion","tipo"];
  if(r.accion==="Saber cuánto vale"){p.push("tamano"); if(r.tipo!=="Terreno")p.push("estado");}
  return [...p,"barrio"];
}
const PREG={
  accion:()=>["¿Qué querés hacer con tu propiedad?",ACCION],
  tipo:()=>["¿Qué tenés?",TIPOS.map(t=>t[0])],
  tamano:()=>/Casa|Departamento/.test(r.tipo)?["¿Cuántos dormitorios tiene?",["1","2","3","4 o más"]]:["¿Qué tamaño tiene?",["Hasta 100 m²","100 a 500 m²","500 a 1.000 m²","Más de 1.000 m²"]],
  estado:()=>["¿Cómo está?",["A estrenar","Muy buena","Para actualizar","Para refaccionar"]],
  barrio:()=>["¿Dónde queda?",BARRIOS],
};
function detalle(){
  const d=[]; if(r.tamano)d.push(/m²/.test(r.tamano)?r.tamano.toLowerCase():r.tamano+(r.tamano==="1"?" dormitorio":" dormitorios"));
  if(r.estado)d.push("estado: "+r.estado.toLowerCase()); return d.join(", ");
}
function mensaje(){
  const que={"Vender":"quiero vender","Alquilar":"quiero alquilar","Que la administren":"quiero que me administren","Saber cuánto vale":"quiero saber cuánto vale"}[r.accion];
  const cosa=r.accion==="Saber cuánto vale"?FEM[r.tipo].replace(/^una? /,"mi "):FEM[r.tipo];
  return "Hola, "+que+" "+cosa+(r.barrio&&r.barrio!=="Otro barrio"?" en "+r.barrio:"")+(detalle()?" ("+detalle()+")":"")+". ¿Me ayudan?";
}
function pintar(foco){
  const ps=pasos(), falta=ps.find(p=>!r[p]), hechos=ps.filter(p=>r[p]).length;
  const barra='<div class="ow-av" role="progressbar" aria-valuemin="0" aria-valuemax="'+ps.length+'" aria-valuenow="'+hechos+'"><i style="transform:scaleX('+((hechos+(falta?.35:0))/ps.length).toFixed(3)+')"></i></div>';
  const volver=hechos?'<button type="button" class="ow-atras">‹ Volver</button>':"";
  if(falta){
    const [t,ops]=PREG[falta]();
    caja.innerHTML=barra+'<h3 tabindex="-1">'+t+'</h3><div class="ow-ops ow-'+falta+'">'+ops.map(o=>{const ic=falta==="tipo"&&TYPE_ICON[TIPOS.find(x=>x[0]===o)[1]];
      return '<button type="button" data-ow="'+esc(o)+'">'+(ic?'<img alt="" src="/media/ui/'+ic+'.png">':"")+esc(o)+'</button>';}).join("")+'</div>'+volver;
    caja.dataset.paso=falta;
  }else{
    caja.innerHTML=barra+'<h3 tabindex="-1">Listo, así nos llega</h3><p class="ow-msj">'+esc(mensaje())+'</p>'
      +'<a class="ow-wa" target="_blank" rel="noopener" href="'+waLink(mensaje())+'">Mandar por WhatsApp</a>'
      +'<details class="ow-dejar"><summary>Prefiero que me escriban ustedes</summary><form><input name="nombre" placeholder="Tu nombre" autocomplete="name" aria-label="Tu nombre" required><input name="telefono" type="tel" inputmode="tel" placeholder="Tu WhatsApp" autocomplete="tel" aria-label="Tu WhatsApp" required><button type="submit">Que me escriban</button><p role="status"></p></form></details>'+volver;
    caja.dataset.paso="fin";
    caja.querySelector("form").addEventListener("submit",enviar);
  }
  if(foco) caja.querySelector("h3").focus({preventScroll:true});
}
async function enviar(e){
  e.preventDefault();
  const f=e.currentTarget, nombre=f.nombre.value.trim(), telefono=f.telefono.value.trim(), nota=f.querySelector("p"), b=f.querySelector("button");
  if(nombre.length<2||telefono.replace(/\D/g,"").length<6){nota.textContent="Completá tu nombre y tu WhatsApp.";return;}
  b.disabled=true; nota.textContent="Enviando…";
  const barrio=r.barrio==="Otro barrio"?"":r.barrio, tasa=r.accion==="Saber cuánto vale";
  const ok=await sendContact(tasa?{tipo:"tasacion",nombre,telefono,tipo_propiedad:r.tipo,ubicacion:barrio,mensaje:detalle()}
    :{tipo:"propietario",nombre,telefono,necesita:r.accion==="Que la administren"?"Administrar su propiedad":r.accion,tipo_propiedad:r.tipo,ubicacion:barrio,mensaje:barrio?"Barrio: "+barrio:""});
  if(ok) f.innerHTML='<p role="status">¡Listo! Te escribimos por WhatsApp.</p>'; else {b.disabled=false;nota.textContent="No se pudo enviar. Probá de nuevo o mandalo por WhatsApp.";}
}
export function iniciarDuenos(el){
  caja=el; pintar(false);
  el.addEventListener("click",e=>{
    const b=e.target.closest("[data-ow]");
    if(b){r[el.dataset.paso]=b.dataset.ow;pintar(true);return;}
    if(e.target.closest(".ow-atras")){const h=pasos().filter(p=>r[p]);const u=h[h.length-1];delete r[u];if(u==="accion"||u==="tipo"){delete r.tamano;delete r.estado;}pintar(true);}
  });
}
export function abrirTasacion(){for(const k of Object.keys(r))delete r[k];r.accion="Saber cuánto vale";pintar(false);}
