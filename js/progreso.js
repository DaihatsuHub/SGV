/* ══════════════════════════════════════════════════════════════════════
   BARRA DE AVANCE de informes y procesos (Ricardo, Dic 2026)
   Para que no parezca que se cuelgan: si una consulta al server tarda más
   de 0,6 s aparece un cartel grande en el centro con una barra. El tiempo
   se ESTIMA con lo que tardó esa misma consulta las veces anteriores
   (se guarda en el navegador); la primera vez muestra los segundos.
   ══════════════════════════════════════════════════════════════════════ */
(function(){
  const LENTO = /^\/(informes|ctacte|ficha|composicion)/;   // qué muestra la barra (el tablero no: se refresca solo)
  const DEMORA = 600;                                                  // sólo si tarda más de 0,6 s
  const T = (()=>{ try{ return JSON.parse(localStorage.getItem('sgvTiempos')||'{}'); }catch(e){ return {}; } })();
  const clave = r => r.split('?')[0].replace(/\/[^/]*\d[^/]*$/,'/:x');
  let ov=null, activos=0, t0=0, est=0, timer=null, mostrar=null;
  function crear(){
    ov=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;z-index:9500;background:rgba(10,20,40,.35);display:none;align-items:center;justify-content:center';
    ov.innerHTML=`<div style="background:var(--s1,#fff);border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.35);padding:22px 26px;width:min(420px,90vw);text-align:center">
      <div style="font-weight:700;font-size:17px;margin-bottom:12px;color:var(--txt,#111)">⏳ Procesando…</div>
      <div style="height:14px;background:var(--s3,#e2eaf5);border-radius:7px;overflow:hidden"><div id="sgvbar" style="height:100%;width:0;background:linear-gradient(90deg,#1a56db,#60c8ff);border-radius:7px;transition:width .25s"></div></div>
      <div id="sgvbar-txt" style="margin-top:10px;font-size:13px;color:var(--t2,#555);font-family:var(--mono,monospace)"></div></div>`;
    document.body.appendChild(ov);
  }
  function tic(){
    const seg=(Date.now()-t0)/1000, bar=document.getElementById('sgvbar'), tx=document.getElementById('sgvbar-txt');
    if(!bar) return;
    if(est>0){
      const e=est/1000, p = seg<=e ? 90*seg/e : 90+9*(1-Math.exp(-(seg-e)/e));   // pasado el estimado, se frena cerca del final
      bar.style.width=p.toFixed(1)+'%';
      tx.textContent = seg<=e ? `≈ ${Math.max(1,Math.ceil(e-seg))} s restantes` : `Tarda más de lo habitual… ${Math.round(seg)} s`;
    } else {
      bar.style.width=(100*(1-Math.exp(-seg/6))).toFixed(1)+'%';
      tx.textContent=`${Math.round(seg)} s`;
    }
  }
  function empezar(r){
    activos++; if(activos>1){ est=Math.max(est,T[clave(r)]||0); return; }
    t0=Date.now(); est=T[clave(r)]||0;
    mostrar=setTimeout(()=>{ if(!ov) crear(); ov.style.display='flex'; tic(); timer=setInterval(tic,200); }, DEMORA);
  }
  function terminar(r, ok){
    const ms=Date.now()-t0;
    if(ok){ const k=clave(r); T[k]=T[k]? Math.round(T[k]*0.6+ms*0.4) : ms; try{ localStorage.setItem('sgvTiempos',JSON.stringify(T)); }catch(e){} }
    if(--activos>0) return;
    clearTimeout(mostrar); clearInterval(timer);
    if(ov && ov.style.display!=='none'){ document.getElementById('sgvbar').style.width='100%'; setTimeout(()=>{ ov.style.display='none'; document.getElementById('sgvbar').style.width='0'; },250); }
  }
  const orig = apiGet;
  apiGet = async function(ruta){
    if(!LENTO.test(ruta)) return orig(ruta);
    empezar(ruta);
    try{ const r=await orig(ruta); terminar(ruta,true); return r; }
    catch(e){ terminar(ruta,false); throw e; }
  };
})();
