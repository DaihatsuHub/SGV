// ═══════════════════════════════════════════════════════════
// ÓRDENES DE COMPRA  (ABM master-detail)
// Tablas: ordenes_compra (encabezado) · oc_items (renglones)
// ═══════════════════════════════════════════════════════════

let OCS = [];
let OCITEMS = [];
let OCPAGOS = [];
let ocSelIdx = null;
let _ocPagoPed = null;
let _ocPagarOpen = false;
let _ocPagarSel = new Set();
let _ocPagarRows = [];
let _ocEditNum = null;        // pedido en edición (null = alta)
let _ocEditItems = [];        // items en edición

// ── formato ───────────────────────────────────────────────
function ocFmt(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function ocFmt3(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:3,maximumFractionDigits:3}); }
function ocNum(v){
  if(v===''||v==null) return null;
  if(!String(v).trim()) return null;
  return sgvParseNum(v);
}
function ocInt(n){ return (Number(n)||0).toLocaleString('es-AR'); }
function ocFecFmt(d){ return d ? String(d).substring(0,10).split('-').reverse().join('/') : ''; }
function ocFecCorta(d){ const p=String(d||'').substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0].slice(-2)}`:''; }   // dd/mm/aa
// Buscador por fecha: se posiciona en la orden de esa fecha (o la más cercana)
// y blanquea el campo, como el de Facturación (Ricardo, Nov 2026)
function ocBuscarFecha(val){
  const inp=document.getElementById('oc-fecha');
  if(!val) return;
  const list=getOCRows();
  if(!list.length){ if(inp) inp.value=''; return; }
  const dia=s=>{ const t=Date.parse(String(s||'').substring(0,10)); return isNaN(t)?null:t; };
  const v=dia(val); let best=-1, dif=Infinity;
  list.forEach((o,i)=>{ const t=dia(o.fecha); if(t===null) return; const d=Math.abs(t-v); if(d<dif){ dif=d; best=i; } });
  if(inp) inp.value='';
  if(best<0){ toast('No hay órdenes con fecha','err'); return; }
  ocSelIdx=best; renderOC();
  document.getElementById('oc-body')?.querySelector(`[data-idx="${best}"]`)?.scrollIntoView({block:'center'});
  if(dif>0) toast(`No hay órdenes del ${ocFecCorta(val)}: fui a la más cercana (${ocFecCorta(list[best].fecha)})`);
}
function ocFecISO(d){ return d ? String(d).substring(0,10) : ''; }
function ocPend(o){ return (Number(o.saldo_ant)||0)+(Number(o.saldo_sal)||0)+(Number(o.saldo_der)||0); }
function ocEmpLabel(r){ const x=(r||'').trim().toUpperCase(); return x==='H'?'Hatsu':(x==='T'?'Tressa':(r||'')); }
function ocAmLabel(a){ const x=(a||'').trim().toUpperCase(); return x==='A'?'Aéreo':(x==='M'?'Marítimo':(a||'')); }

// ── carga ─────────────────────────────────────────────────
async function sbLoadOC(){
  try{ OCS = await sbGetAll('ordenes_compra','pedido'); OCS.sort((a,b)=>(Number(a.pedido)||0)-(Number(b.pedido)||0)); }
  catch(e){ console.error('sbLoadOC:', e); OCS=[]; }
}
async function sbLoadOCItems(){
  try{ OCITEMS = await sbGetAll('oc_items','pedido'); }
  catch(e){ console.error('sbLoadOCItems:', e); OCITEMS=[]; }
}
async function sbLoadOCPagos(){
  try{ OCPAGOS = await sbGetAll('oc_pagos','pedido'); }
  catch(e){ console.error('sbLoadOCPagos:', e); OCPAGOS=[]; }
}
function ocPagosDe(pedido){ return (OCPAGOS||[]).filter(p=>Number(p.pedido)===Number(pedido)); }
function ocItemsDe(pedido){ return (OCITEMS||[]).filter(it=>Number(it.pedido)===Number(pedido)); }
function ocTotalItems(pedido){ return ocItemsDe(pedido).reduce((s,it)=>s+(Number(it.total)||0),0); }
function ocProxNumero(){ const m=(OCS||[]).reduce((x,o)=>Math.max(x,Number(o.pedido)||0),0); return m+1; }
// Cruce del código interno con el maestro de artículos (Ricardo, Oct 2026).
// Si el usuario no sabe el código puede escribir una LEYENDA en su lugar: se
// guarda aparte (oc_items.leyenda) y se muestra marcada.
function ocArt(cod){ const c=String(cod||'').trim().toUpperCase(); return c ? (ARTS||[]).find(a=>(a.ART_COD||'').trim().toUpperCase()===c) : null; }
function ocItemDesc(it){
  const a=ocArt(it.codint);
  if(a) return `<span class="mono" style="color:var(--txt);font-weight:700">${esc((a.ART_COD||'').trim())}</span> <span style="color:var(--t2)">${esc(a.ART_DES||'')}</span>`;
  const ley=(it.leyenda||it.codint||'').trim();
  return ley ? `<span style="color:#b45309;font-style:italic" title="No es un artículo del maestro: leyenda">✎ ${esc(ley)}</span>` : '';
}

function ocFillArtList(){
  const dl=document.getElementById('oce-art-list'); if(!dl || dl.childElementCount) return;
  dl.innerHTML=(ARTS||[]).map(a=>`<option value="${esc((a.ART_COD||'').trim())}">${esc((a.ART_DES||'').trim())}</option>`).join('');
}

// ── filas (búsqueda + orden) ──────────────────────────────
function getOCRows(){
  const q=(document.getElementById('oc-q')?.value||'').toLowerCase().trim();
  let list=(OCS||[]).slice();
  if(q) list=list.filter(o=>
    String(o.pedido||'').includes(q) ||
    (o.proveedor||'').toLowerCase().includes(q) ||
    (o.orden||'').toLowerCase().includes(q)
  );
  // Filtros por renglón (Ricardo, Nov 2026): sólo las OC que tienen algún
  // renglón con ese código de proveedor / código interno (o leyenda)
  const qp=(document.getElementById('oc-qprov')?.value||'').toUpperCase().trim();
  const qi=(document.getElementById('oc-qint')?.value||'').toUpperCase().trim();
  if(qp || qi){
    const ok=new Set();
    (OCITEMS||[]).forEach(it=>{
      if(qp && !String(it.codprov||'').toUpperCase().includes(qp)) return;
      if(qi && !(String(it.codint||'').toUpperCase().includes(qi) || String(it.leyenda||'').toUpperCase().includes(qi))) return;
      ok.add(Number(it.pedido));
    });
    list=list.filter(o=>ok.has(Number(o.pedido)));
  }
  // orden inicial por PEDIDO asc (ya viene ordenado de sbLoadOC)
  return list;
}

// ── render lista izquierda + detalle derecha ──────────────
function renderOC(){
  const body=document.getElementById('oc-body'); if(!body) return;
  // ── Carga diferida: la 1ra vez que se abre OC, traer sus datos (no se cargan al login) ──
  if(!window._ocLoaded){
    if(!window._ocLoading){
      window._ocLoading=true;
      body.innerHTML='<div class="empty">⏳ Cargando órdenes de compra…</div>';
      (async()=>{
        try{
          if(typeof sbLoadOC==='function')      await sbLoadOC();
          if(typeof sbLoadOCItems==='function') await sbLoadOCItems();
          if(typeof sbLoadOCPagos==='function') await sbLoadOCPagos();
          if(typeof ensureArts==='function')    await ensureArts();
        }catch(e){ console.error('carga OC:',e); }
        window._ocLoaded=true; window._ocLoading=false; renderOC();
      })();
    }
    return;
  }
  const list=getOCRows();

  const totP=list.reduce((s,o)=>s+ocPend(o),0);
  const cEl=document.getElementById('oc-count'); if(cEl) cEl.textContent=list.length;
  const pEl=document.getElementById('oc-pend');  if(pEl) pEl.textContent=ocFmt(totP);

  if(!list.length){ body.innerHTML='<div class="empty">🔍 Sin órdenes</div>'; renderOCDetail(null); ocInstallNav(); return; }

  const dmd=s=>{ s=Number(s)||0; if(Math.abs(s)<=0.005) return ''; return `<span style="color:${s>0?'var(--red)':'var(--grn)'}">◆</span>`; };

  body.innerHTML=list.map((o,i)=>{
    const sel=ocSelIdx===i?'sel':'';
    const ind=[ Number(o.saldo_ant)||0, Number(o.saldo_sal)||0, Number(o.saldo_der)||0 ];
    return `<div class="tr-art ${sel}" data-idx="${i}" style="grid-template-columns:54px 62px 1fr 60px;gap:6px;padding:8px 12px" onclick="selOC(${i})" ondblclick="ocModif()">`
      + `<span class="col-cod" style="font-family:var(--mono)">${esc(String(o.pedido||''))}</span>`
      + `<span style="font-family:var(--mono);font-size:11px;color:var(--t2)">${ocFecCorta(o.fecha)}</span>`
      + `<span class="col-des">${esc(o.proveedor||'')}</span>`
      + `<span style="display:grid;grid-template-columns:repeat(3,1fr);text-align:center">`
      +   `<span>${dmd(ind[0])}</span><span>${dmd(ind[1])}</span><span>${dmd(ind[2])}</span>`
      + `</span>`
      + `</div>`;
  }).join('');

  if(ocSelIdx===null || ocSelIdx>=list.length) ocSelIdx=0;
  body.querySelector('.tr-art.sel')?.scrollIntoView({block:'nearest'});
  if(!_ocPagarOpen) renderOCDetail(list[ocSelIdx]);
  ocInstallNav();
}

function selOC(i){ ocSelIdx=i; renderOC(); }

async function ocSetFecha(pedido, key, val){
  const map={ant:'fecha_ant', sal:'fecha_sal', der:'fecha_der', env:'envio'};
  const field=map[key]; if(!field) return;
  const o=OCS.find(x=>Number(x.pedido)===Number(pedido)); if(!o) return;
  const prev=o[field]; o[field]=val||null;
  try{
    await apiPost('/oc/fecha', {pedido:Number(pedido), field, valor:(val||null)});
    toast('Fecha actualizada','scs');
  }catch(e){ o[field]=prev; console.error('ocSetFecha:', e); toast('Error: '+e.message,'err'); }
}

function renderOCDetail(o){
  const wrap=document.getElementById('oc-detalle'); if(!wrap) return;
  if(!o){ wrap.style.display='none'; return; }
  wrap.style.display='block';

  document.getElementById('ocd-prov').textContent=o.proveedor||'—';
  document.getElementById('ocd-ped').textContent=o.pedido||'';

  const empPill=e=>{ const b=e==='Hatsu'; return `<span style="font-size:10px;padding:1px 8px;border-radius:10px;background:${b?'#16314e':'#3a2c12'};color:${b?'#7cc0ff':'#e7a13b'}">${e}</span>`; };
  const glb=(l,v)=>`<div class="oc-glb"><div class="oc-glb-l">${l}</div><div class="oc-glb-v">${v}</div></div>`;
  const canEdit=(typeof puedeh==='function') && puedeh('oc','modif');
  // 3) Envío a la IZQUIERDA de Vía (editable si tiene permiso)
  const totItems=ocTotalItems(o.pedido);
  const envVal = canEdit
    ? `<input type="date" value="${ocFecISO(o.envio)}" onchange="ocSetFecha(${o.pedido},'env',this.value)" style="background:var(--s1);border:1px solid var(--b1);border-radius:5px;color:var(--txt);font-size:12px;padding:0 4px;max-width:122px">`
    : (ocFecFmt(o.envio)||'—');
  document.getElementById('ocd-globos').innerHTML=
    glb('Fecha', ocFecFmt(o.fecha)||'—') +
    glb('Empresa', empPill(ocEmpLabel(o.rubro))) +
    glb('Orden prov.', `<span style="font-family:var(--mono)">${esc(o.orden||'—')}</span>`) +
    glb('Envío', envVal) +
    glb('Vía', (o.am||'').trim()?ocAmLabel(o.am):'—') +
    `<div class="oc-glb" style="background:#10233a;border-color:#2b5780"><div class="oc-glb-l">Total OC</div><div class="oc-glb-v" style="font-size:15px;font-weight:600;color:#9cc8ff;font-family:var(--mono)">${ocFmt(totItems)}</div></div>`;

  const payc=(t,key,imp,fec,pago,saldo)=>{ const has=(Number(imp)||0)>0;
    const fecCell = canEdit
      ? `<input type="date" value="${ocFecISO(fec)}" onchange="ocSetFecha(${o.pedido},'${key}',this.value)" style="background:var(--s1);border:1px solid var(--b1);border-radius:5px;color:var(--txt);font-size:11px;padding:1px 4px;max-width:118px">`
      : (ocFecFmt(fec)||'—');
    return `<div class="oc-payc">
      <div style="font-size:12px;font-weight:600;color:var(--txt);margin-bottom:4px">${t}</div>
      <div class="oc-pr"><span>Importe</span><span class="mono" style="color:var(--txt)">${has?ocFmt(imp):'—'}</span></div>
      <div class="oc-pr" style="align-items:center"><span>Fecha</span><span>${fecCell}</span></div>
      <div class="oc-pr"><span>Pago</span><span class="mono">${has?ocFmt(pago):'—'}</span></div>
      <div class="oc-pr" style="border-top:1px solid var(--b1);margin-top:3px;padding-top:3px"><span>Saldo</span><span class="mono" style="color:${has&&(Number(saldo)||0)>0.005?'var(--red)':'var(--grn)'};font-weight:600">${has?ocFmt(saldo):'—'}</span></div>
    </div>`; };
  document.getElementById('ocd-pagos').innerHTML=
    payc('Anticipo','ant', o.anticipo, o.fecha_ant, o.pago_ant, o.saldo_ant) +
    payc('Saldo',   'sal', o.saldo,    o.fecha_sal, o.pago_sal, o.saldo_sal) +
    payc('Derecho', 'der', o.derecho,  o.fecha_der, o.pago_der, o.saldo_der);

  const its=ocItemsDe(o.pedido);
  const puedeOcCodint = typeof puedeh==='function' ? puedeh('oc','modif') : false;   // editar el código en la grilla
  const tb=document.getElementById('ocd-items');
  tb.innerHTML = its.length ? its.map(it=>{
      const ped=Number(it.cantped)||0, ent=Number(it.cantent)||0, sld=ped-ent;
      return `<div class="oc-itrow">`
        + `<span class="mono">${esc(it.codprov||'')}</span>`
        + (puedeOcCodint
            ? `<span style="display:flex;align-items:center;gap:6px;min-width:0">`
              + `<input class="finp mono" list="oce-art-list" value="${esc((ocArt(it.codint)?.ART_COD||it.codint||it.leyenda||'').trim())}" title="Código interno: cambialo y Enter" `
              + `style="width:120px;padding:2px 6px;font-size:12px;font-weight:700" onfocus="ocFillArtList();this.select()" `
              + `onkeydown="if(event.key==='Enter')this.blur()" onchange="ocCodintGrilla(${Number(it.id)},this.value)">`
              + `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--t2);font-size:12px">${ocArt(it.codint)?esc(ocArt(it.codint).ART_DES||''):(it.leyenda?'<i style="color:#b45309">leyenda</i>':'')}</span></span>`
            : `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0">${ocItemDesc(it)}</span>`)
        + `<span style="text-align:right">${ocInt(ped)}</span>`
        + `<span style="text-align:right;color:${sld>0?'var(--txt)':'var(--t3)'}">${ocInt(sld)}</span>`
        + `<span style="text-align:right" class="mono">${ocFmt3(it.costo)}</span>`
        + `<span class="mono" style="text-align:right;color:var(--txt)">${ocFmt3(it.total)}</span>`
        + `</div>`; }).join('')
    : '<div class="empty" style="padding:12px">Sin renglones</div>';

  // botones de pagos
  const actEl=document.getElementById('ocd-actions');
  if(actEl){
    const pend=ocPend(o), pagos=ocPagosDe(o.pedido);
    let h='';
    if(canEdit && pend>0.005) h+=`<button class="btn pri" onclick="ocPagoOpen(${o.pedido})">＋ Pagos</button>`;
    if(pagos.length) h+=`<button class="btn" onclick="ocPagosVer(${o.pedido})">👁️ Ver Pagos (${pagos.length})</button>`;
    actEl.innerHTML=h;
  }
}

// ═══════════════════════════════════════════════════════════
// EDITOR (alta / modificación)
// ═══════════════════════════════════════════════════════════
function ocAlta(){
  _ocEditNum=null; _ocEditItems=[];
  _ocFill({ pedido:ocProxNumero(), fecha:new Date().toISOString().substring(0,10), rubro:'H', am:'M' });
  document.getElementById('oce-mtit').textContent='Nueva Orden de Compra';
  document.getElementById('oce-mtag').textContent='ALTA';
  ocFillArtList();
  ocEditRenderItems(); ocEditCalc();
  document.getElementById('ov-oce').classList.add('open');
  setTimeout(()=>document.getElementById('oce-prov')?.focus(),60);
}
function ocModif(){
  if(ocSelIdx===null){ toast('Seleccioná una orden','err'); return; }
  const o=getOCRows()[ocSelIdx]; if(!o){ toast('Seleccioná una orden','err'); return; }
  _ocEditNum=Number(o.pedido);
  _ocEditItems=ocItemsDe(o.pedido).map(it=>({ codint:it.codint||it.leyenda||'', codprov:it.codprov||'', cantped:Number(it.cantped)||0, cantent:Number(it.cantent)||0, costo:Number(it.costo)||0 }));
  _ocFill(o);
  document.getElementById('oce-mtit').textContent=`Modificar OC · Pedido ${o.pedido}`;
  document.getElementById('oce-mtag').textContent='MODIF';
  ocFillArtList();
  ocEditRenderItems(); ocEditCalc();
  document.getElementById('ov-oce').classList.add('open');
}
function _ocFill(o){
  const v=(id,val)=>{ const el=document.getElementById(id); if(el) el.value=(val??''); };
  v('oce-ped', o.pedido); v('oce-fecha', ocFecISO(o.fecha)); v('oce-prov', o.proveedor);
  v('oce-orden', o.orden); v('oce-emp', (o.rubro||'H').trim().toUpperCase()==='T'?'T':'H');
  v('oce-envio', ocFecISO(o.envio)); v('oce-am', (o.am||'M').trim().toUpperCase()==='A'?'A':'M');
  v('oce-ant-imp', o.anticipo); v('oce-ant-fec', ocFecISO(o.fecha_ant)); v('oce-ant-pago', o.pago_ant);
  v('oce-sal-imp', o.saldo);    v('oce-sal-fec', ocFecISO(o.fecha_sal)); v('oce-sal-pago', o.pago_sal);
  v('oce-der-imp', o.derecho);  v('oce-der-fec', ocFecISO(o.fecha_der)); v('oce-der-pago', o.pago_der);
}

function ocEditAddItem(){ _ocEditItems.push({ codint:'', codprov:'', cantped:0, cantent:0, costo:0 }); ocEditRenderItems(); ocEditCalc(); }
function ocEditClearCod(i){
  if(!_ocEditItems[i]) return;
  _ocEditItems[i].codint='';
  const r=document.querySelectorAll('#oce-items .oce-itrow')[i];
  const inp=r && r.querySelector('input[list="oce-art-list"]');
  if(inp){ inp.value=''; inp.focus(); }
}
function ocEditDelItem(i){ _ocEditItems.splice(i,1); ocEditRenderItems(); ocEditCalc(); }
function ocEditRenderItems(){
  const c=document.getElementById('oce-items'); if(!c) return;
  c.innerHTML=_ocEditItems.map((it,i)=>`
    <div class="oce-itrow">
      <span style="position:relative;display:block">
        <input class="finp" list="oce-art-list" value="${esc(it.codint||'')}" onchange="ocEditItChg(${i},'codint',this.value)" onfocus="this.select()" onclick="this.select()" placeholder="cód. interno" style="width:100%;padding-right:22px">
        <button type="button" tabindex="-1" onclick="ocEditClearCod(${i})" title="Limpiar" style="position:absolute;right:4px;top:11px;transform:translateY(-50%);background:none;border:none;color:var(--t3);cursor:pointer;font-size:13px;line-height:1;padding:0">✕</button>
        <span class="oce-desc" style="display:block;font-size:10px;line-height:1.3;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ocEditDescTxt(it.codint)}</span>
      </span>
      <input class="finp" value="${esc(it.codprov||'')}" onchange="ocEditItChg(${i},'codprov',this.value)" onfocus="this.select()" onclick="this.select()" placeholder="cód. prov.">
      <input class="finp" type="text" inputmode="numeric" value="${it.cantped||0}" oninput="ocEditItChg(${i},'cantped',this.value)" onfocus="this.select()" onclick="this.select()" style="text-align:right">
      <input class="finp" type="text" inputmode="numeric" value="${it.cantent||0}" oninput="ocEditItChg(${i},'cantent',this.value)" onfocus="this.select()" onclick="this.select()" style="text-align:right">
      <input class="finp" type="text" inputmode="decimal" value="${it.costo||0}" oninput="ocEditItChg(${i},'costo',this.value)" onfocus="this.select()" onclick="this.select()" style="text-align:right">
      <span class="mono oce-sub" style="text-align:right;align-self:center;color:var(--txt)">${ocFmt3((Number(it.cantped)||0)*(Number(it.costo)||0))}</span>
      <button class="btn dng" style="padding:2px 7px" onclick="ocEditDelItem(${i})" title="Quitar">✕</button>
    </div>`).join('') || '<div class="empty" style="padding:10px">Sin items — agregá con “＋ Item”.</div>';
}
// Debajo del código: la descripción del artículo, o el aviso de que queda como leyenda
function ocEditDescTxt(cod){
  const v=String(cod||'').trim(); if(!v) return '';
  const a=ocArt(v);
  return a ? `<span style="color:var(--t2)">${esc(a.ART_DES||'')}</span>`
           : `<span style="color:#b45309">✎ No es un artículo: queda como leyenda</span>`;
}
function ocEditItChg(i,campo,val){
  if(!_ocEditItems[i]) return;
  _ocEditItems[i][campo] = (campo==='codint'||campo==='codprov') ? val : (ocNum(val)||0);
  const r=document.querySelectorAll('#oce-items .oce-itrow')[i];
  if(campo==='codint' && r){
    const a=ocArt(val);
    if(a){ _ocEditItems[i].codint=(a.ART_COD||'').trim(); const inp=r.querySelector('input[list="oce-art-list"]'); if(inp) inp.value=_ocEditItems[i].codint; }
    const d=r.querySelector('.oce-desc'); if(d) d.innerHTML=ocEditDescTxt(val);
  }
  if(r){ const sub=r.querySelector('.oce-sub'); if(sub){ const it=_ocEditItems[i]; sub.textContent=ocFmt3((Number(it.cantped)||0)*(Number(it.costo)||0)); } }
  ocEditCalc();
}
function ocEditCalc(){
  // total OC = suma de items (cantped × costo)
  let tot=0; _ocEditItems.forEach(it=>{ tot+=(Number(it.cantped)||0)*(Number(it.costo)||0); });
  const tEl=document.getElementById('oce-total'); if(tEl) tEl.textContent=ocFmt(tot);
  // saldo de cada bloque = importe − pago
  [['ant'],['sal'],['der']].forEach(([p])=>{
    const imp=ocNum(document.getElementById('oce-'+p+'-imp')?.value)||0;
    const pago=ocNum(document.getElementById('oce-'+p+'-pago')?.value)||0;
    const sEl=document.getElementById('oce-'+p+'-saldo');
    if(sEl){ const s=imp-pago; sEl.textContent=ocFmt(s); sEl.style.color=s>0.005?'var(--red)':'var(--grn)'; }
  });
}

async function saveOC(){
  const ped=parseInt(document.getElementById('oce-ped').value,10);
  if(!ped){ toast('Falta el número de pedido','err'); return; }
  const prov=document.getElementById('oce-prov').value.trim();
  if(!prov){ toast('Falta el proveedor','err'); return; }
  if(_ocEditNum===null && OCS.some(o=>Number(o.pedido)===ped)){
    toast(`El pedido ${ped} ya existe`,'err'); return;
  }
  const numF=id=>{ const v=document.getElementById(id).value; return v.trim()===''?null:(ocNum(v)||0); };
  const fecF=id=>{ const v=document.getElementById(id).value; return v||null; };
  const total=_ocEditItems.reduce((s,it)=>s+(Number(it.cantped)||0)*(Number(it.costo)||0),0);
  const sld=(impId,pagoId)=>{ const raw=document.getElementById(impId).value; if(raw.trim()==='') return null; return (ocNum(raw)||0)-(ocNum(document.getElementById(pagoId).value)||0); };

  const hdr={
    pedido:ped, fecha:fecF('oce-fecha'), proveedor:prov,
    orden:document.getElementById('oce-orden').value.trim()||null,
    rubro:document.getElementById('oce-emp').value, envio:fecF('oce-envio'),
    am:document.getElementById('oce-am').value, total:total,
    anticipo:numF('oce-ant-imp'), fecha_ant:fecF('oce-ant-fec'), pago_ant:numF('oce-ant-pago'), saldo_ant:sld('oce-ant-imp','oce-ant-pago'),
    saldo:numF('oce-sal-imp'),    fecha_sal:fecF('oce-sal-fec'), pago_sal:numF('oce-sal-pago'), saldo_sal:sld('oce-sal-imp','oce-sal-pago'),
    derecho:numF('oce-der-imp'),  fecha_der:fecF('oce-der-fec'), pago_der:numF('oce-der-pago'), saldo_der:sld('oce-der-imp','oce-der-pago')
  };
  try{
    const items=[];
    for(const it of _ocEditItems){
      if(!(it.codint||'').trim() && !(Number(it.cantped))) continue;
      items.push({
        pedido:ped, codprov:it.codprov||null, subcod:null,
        // Si existe en el maestro va como código; si no, como leyenda
        codint: ocArt(it.codint) ? (ocArt(it.codint).ART_COD||'').trim() : null,
        // (sólo se manda si hay leyenda: así funciona aunque la columna todavía no exista)
        ...((!ocArt(it.codint) && (it.codint||'').trim()) ? { leyenda: it.codint.trim() } : {}),
        envio:hdr.envio, am:hdr.am,
        cantped:Math.round(Number(it.cantped)||0), cantent:Math.round(Number(it.cantent)||0), cantpl:null,
        costo:Number(it.costo)||0, total:(Number(it.cantped)||0)*(Number(it.costo)||0)
      });
    }
    syncSaving();
    await apiPost('/oc/guardar', { hdr, items });
    closeOv('ov-oce');
    await sbLoadOC(); await sbLoadOCItems();
    const idx=getOCRows().findIndex(o=>Number(o.pedido)===ped);
    ocSelIdx=idx>=0?idx:0;
    renderOC();
    syncOk();
    toast(_ocEditNum===null?'Orden creada':'Orden actualizada','scs');
  }catch(e){ console.error('saveOC:', e); syncErr(); toast('Error: '+e.message,'err'); }
}

// ── baja ──────────────────────────────────────────────────
function ocBaja(){
  if(ocSelIdx===null){ toast('Seleccioná una orden','err'); return; }
  const o=getOCRows()[ocSelIdx]; if(!o){ toast('Seleccioná una orden','err'); return; }
  confirm2(`¿Eliminar la OC del pedido ${o.pedido}?`, 'Se borran también sus renglones.', async ()=>{
    syncSaving();
    try{
      await apiPost('/oc/borrar', {pedido:o.pedido});
      OCS=OCS.filter(x=>Number(x.pedido)!==Number(o.pedido));
      OCITEMS=OCITEMS.filter(x=>Number(x.pedido)!==Number(o.pedido));
      ocSelIdx=null; renderOC(); syncOk(); toast('Orden eliminada','scs');
    }catch(e){ console.error('ocBaja:', e); syncErr(); toast('Error: '+e.message,'err'); }
  });
}

function ocVer(){ ocModif(); }   // doble clic / botón Ver abre el detalle editable

// ═══════════════════════════════════════════════════════════
// PAGOS (anticipo / saldo / derechos)
// ═══════════════════════════════════════════════════════════
const OC_PAGO_LBL={ANT:'Anticipo', SAL:'Saldo', DER:'Derechos'};
const OC_PAGO_F  ={ANT:['pago_ant','saldo_ant'], SAL:['pago_sal','saldo_sal'], DER:['pago_der','saldo_der']};

function ocPagoOpen(pedido){
  const o=OCS.find(x=>Number(x.pedido)===Number(pedido)); if(!o) return;
  _ocPagoPed=Number(pedido);
  document.getElementById('ocpago-tit').textContent=`Registrar pago · Pedido ${pedido}`;
  document.getElementById('ocpago-fecha').value=new Date().toISOString().substring(0,10);
  document.getElementById('ocpago-imp').value='';
  const blocks=[
    {t:'ANT', saldo:Number(o.saldo_ant)||0},
    {t:'SAL', saldo:Number(o.saldo_sal)||0},
    {t:'DER', saldo:Number(o.saldo_der)||0},
  ].filter(b=>b.saldo>0.005);
  document.getElementById('ocpago-opts').innerHTML=blocks.map((b,i)=>
    `<label style="display:flex;align-items:center;gap:7px;font-size:13px;cursor:pointer">
       <input type="radio" name="ocpago-tipo" value="${b.t}" data-saldo="${b.saldo}" ${i===0?'checked':''} onchange="ocPagoTipo()">
       ${OC_PAGO_LBL[b.t]} <span style="color:var(--t3);font-size:11px">(pend. ${ocFmt(b.saldo)})</span>
     </label>`).join('');
  ocPagoTipo();
  document.getElementById('ov-ocpago').classList.add('open');
  setTimeout(()=>document.getElementById('ocpago-imp')?.focus(),60);
}

// Al elegir el bloque se propone su saldo pendiente; al hacer clic en el
// importe queda todo seleccionado y se sobreescribe (Ricardo, 30/12/2026)
function ocPagoTipo(){
  const sel=document.querySelector('input[name="ocpago-tipo"]:checked');
  const el=document.getElementById('ocpago-imp');
  if(el) el.value=sel?ocFmt(Number(sel.dataset.saldo)||0):'';
  ocPagoChk();
}
function ocPagoChk(){
  const sel=document.querySelector('input[name="ocpago-tipo"]:checked');
  const saldo=sel?(Number(sel.dataset.saldo)||0):0;
  const imp=ocNum(document.getElementById('ocpago-imp').value)||0;
  const hint=document.getElementById('ocpago-hint');
  const btn=document.getElementById('ocpago-save');
  let ok=true, msg='';
  if(!sel){ ok=false; msg='Elegí a qué aplicar el pago.'; }
  else if(imp<=0){ ok=false; msg='Ingresá un importe.'; }
  else if(imp>saldo+0.005){ ok=false; msg=`No puede superar el saldo pendiente (${ocFmt(saldo)}).`; }
  else { msg=`Saldo del bloque luego del pago: ${ocFmt(saldo-imp)}`; }
  if(hint){ hint.textContent=msg; hint.style.color=ok?'var(--t3)':'var(--red)'; }
  if(btn){ btn.disabled=!ok; btn.style.opacity=ok?'1':'.5'; }
}

async function ocPagoSave(){
  const o=OCS.find(x=>Number(x.pedido)===Number(_ocPagoPed)); if(!o) return;
  const sel=document.querySelector('input[name="ocpago-tipo"]:checked');
  if(!sel){ toast('Elegí a qué aplicar','err'); return; }
  const tipo=sel.value;
  const fecha=document.getElementById('ocpago-fecha').value||null;
  const imp=ocNum(document.getElementById('ocpago-imp').value)||0;
  if(imp<=0){ toast('Importe inválido','err'); return; }
  syncSaving();
  try{
    const res=await apiPost('/oc/pago', {pedido:_ocPagoPed, tipo, fecha, importe:imp});
    o[res.pagoF]=res.nuevoPago; o[res.saldoF]=res.nuevoSaldo;
    await sbLoadOCPagos();
    closeOv('ov-ocpago');
    renderOC();
    syncOk();
    toast('Pago registrado','scs');
  }catch(e){ console.error('ocPagoSave:', e); syncErr(); toast('Error: '+e.message,'err'); }
}

function ocPagosVer(pedido){
  const pagos=ocPagosDe(pedido).slice().sort((a,b)=>String(a.fecha||'').localeCompare(String(b.fecha||'')));
  document.getElementById('ocpagos-tit').textContent=`Pagos · Pedido ${pedido}`;
  const list=document.getElementById('ocpagos-list');
  list.innerHTML = pagos.length ? pagos.map(p=>
    `<div class="ocpg-row">
       <span>${ocFecFmt(p.fecha)||'—'}</span>
       <span>${OC_PAGO_LBL[p.tipo]||p.tipo||''}</span>
       <span class="mono" style="text-align:right;color:var(--txt)">${ocFmt(p.importe)}</span>
     </div>`).join('')
    : '<div class="empty" style="padding:12px">Sin pagos</div>';
  document.getElementById('ocpagos-tot').textContent=ocFmt(pagos.reduce((s,p)=>s+(Number(p.importe)||0),0));
  document.getElementById('ov-ocpagos').classList.add('open');
}

// ═══════════════════════════════════════════════════════════
// ÓRDENES A PAGAR (vencimientos impagos por fecha)
// ═══════════════════════════════════════════════════════════
function ocPagarOpen(){
  _ocPagarOpen=true; _ocPagarSel=new Set();
  const det=document.getElementById('oc-detalle'); if(det) det.style.display='none';
  const pan=document.getElementById('oc-pagar'); if(pan) pan.style.display='block';
  ocPagarRender();
}
function ocPagarClose(){
  _ocPagarOpen=false;
  const pan=document.getElementById('oc-pagar'); if(pan) pan.style.display='none';
  const o=getOCRows()[ocSelIdx];
  if(o){ const det=document.getElementById('oc-detalle'); if(det) det.style.display='block'; renderOCDetail(o); }
}
function ocPagarRows(){
  const desde=document.getElementById('ocpg-desde')?.value||'';
  const hasta=document.getElementById('ocpg-hasta')?.value||'';
  const tipo=document.getElementById('ocpg-tipo')?.value||'TODOS';
  const blocks=[
    {t:'ANT', lbl:'Anticipo', fecF:'fecha_ant', salF:'saldo_ant'},
    {t:'SAL', lbl:'Saldo',    fecF:'fecha_sal', salF:'saldo_sal'},
    {t:'DER', lbl:'Derechos', fecF:'fecha_der', salF:'saldo_der'},
  ];
  const rows=[];
  (OCS||[]).forEach(o=>{
    blocks.forEach(b=>{
      if(tipo!=='TODOS' && tipo!==b.t) return;
      const saldo=Number(o[b.salF])||0;
      if(saldo<=0.005) return;                       // solo impagos
      const fec=o[b.fecF]?String(o[b.fecF]).substring(0,10):'';
      if(desde && (!fec || fec<desde)) return;       // filtro período
      if(hasta && (!fec || fec>hasta)) return;
      rows.push({pedido:o.pedido, proveedor:o.proveedor||'', orden:o.orden||'', que:b.lbl, tipo:b.t, fecha:fec, importe:saldo});
    });
  });
  rows.sort((a,b)=>String(a.fecha||'9999-99-99').localeCompare(String(b.fecha||'9999-99-99')));
  return rows;
}
function ocPagarKey(r){ return r.pedido+'-'+r.tipo; }
function ocPagarRender(){
  const rows=ocPagarRows(); _ocPagarRows=rows;
  // limpiar selección de filas que ya no figuran
  const keys=new Set(rows.map(ocPagarKey));
  [..._ocPagarSel].forEach(k=>{ if(!keys.has(k)) _ocPagarSel.delete(k); });

  const list=document.getElementById('ocpg-list'); if(!list) return;
  list.innerHTML = rows.length ? rows.map(r=>{
    const k=ocPagarKey(r);
    return `<div class="ocpagar-row">
      <span><input type="checkbox" ${_ocPagarSel.has(k)?'checked':''} onchange="ocPagarToggleSel('${k}',this.checked)"></span>
      <span>${ocFecFmt(r.fecha)||'—'}</span>
      <span class="mono">${esc(String(r.pedido))}</span>
      <span class="col-des">${esc(r.proveedor)}</span>
      <span class="mono" style="font-size:11px">${esc(r.orden||'—')}</span>
      <span>${r.que}</span>
      <span class="mono" style="text-align:right;color:var(--txt)">${ocFmt(r.importe)}</span>
    </div>`;
  }).join('') : '<div class="empty" style="padding:14px">Sin órdenes a pagar en el período</div>';

  const tEl=document.getElementById('ocpg-tot'); if(tEl) tEl.textContent=ocFmt(rows.reduce((s,r)=>s+r.importe,0));
  const all=document.getElementById('ocpg-all'); if(all) all.checked = rows.length>0 && rows.every(r=>_ocPagarSel.has(ocPagarKey(r)));
  ocPagarUpdateSel();
}
function ocPagarToggleSel(key, checked){
  if(checked) _ocPagarSel.add(key); else _ocPagarSel.delete(key);
  const all=document.getElementById('ocpg-all'); if(all) all.checked=_ocPagarRows.length>0 && _ocPagarRows.every(r=>_ocPagarSel.has(ocPagarKey(r)));
  ocPagarUpdateSel();
}
function ocPagarToggleAll(checked){
  _ocPagarSel=new Set(); if(checked) _ocPagarRows.forEach(r=>_ocPagarSel.add(ocPagarKey(r)));
  ocPagarRender();
}
function ocPagarUpdateSel(){
  let tot=0; _ocPagarRows.forEach(r=>{ if(_ocPagarSel.has(ocPagarKey(r))) tot+=r.importe; });
  const el=document.getElementById('ocpg-seltot'); if(el) el.textContent=ocFmt(tot);
}

// ── navegación por teclado ────────────────────────────────
let _ocNavInstalled=false;
function ocInstallNav(){
  if(_ocNavInstalled) return; _ocNavInstalled=true;
  document.addEventListener('keydown', function(e){
    const page=document.getElementById('page-oc');
    if(!page || !page.classList.contains('active')) return;
    if(document.querySelector('.ov.open')) return;
    const ae=document.activeElement;
    if(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    const total=getOCRows().length; if(!total) return;
    let next=(ocSelIdx==null)?0:ocSelIdx;
    switch(e.key){
      case 'ArrowDown': next++; break;
      case 'ArrowUp':   next--; break;
      case 'PageDown':  next+=12; break;
      case 'PageUp':    next-=12; break;
      case 'Home':      next=0; break;
      case 'End':       next=total-1; break;
      case 'Enter':     ocModif(); return;
      default: return;
    }
    e.preventDefault();
    next=Math.max(0,Math.min(next,total-1));
    selOC(next);
    document.getElementById('oc-body')?.querySelector(`[data-idx="${next}"]`)?.scrollIntoView({block:'nearest'});
  });
}

// Cambiar el CÓDIGO INTERNO de un renglón directo en la grilla del detalle
// (sólo quien puede modificar OC). Si el código no existe en el maestro queda
// como leyenda, igual que en la edición completa (Ricardo, Nov 2026).
async function ocCodintGrilla(id, val){
  const it=(OCITEMS||[]).find(x=>Number(x.id)===Number(id)); if(!it) return;
  const v=String(val||'').trim();
  const a=ocArt(v);
  try{
    const r=await apiPost('/oc/item-codint',{ id, codint: a ? (a.ART_COD||'').trim() : '', leyenda: a ? '' : v });
    if(!r || !r.ok) throw new Error((r&&r.error)||'No se pudo guardar');
    it.codint = a ? (a.ART_COD||'').trim() : null;
    it.leyenda = a ? null : (v||null);
    toast(a ? `Código ${it.codint} guardado` : (v ? 'No está en el maestro: quedó como leyenda' : 'Código borrado'), a||!v ? 'scs' : 'err');
  }catch(e){ toast('Error: '+e.message,'err'); }
  const list=getOCRows(); if(ocSelIdx!==null && list[ocSelIdx]) renderOCDetail(list[ocSelIdx]);
}

// ── Se actualiza sola (regla general) ──
sgvVigilar('page-oc', { segs:['oc'],
  actualizar: async()=>{
    if(!window._ocLoaded) return;
    const l=getOCRows(), selPed=(ocSelIdx!==null && l[ocSelIdx]) ? l[ocSelIdx].pedido : null;
    await sbLoadOC(); await sbLoadOCItems(); await sbLoadOCPagos();
    await sgvConScroll('oc-body', async()=>{
      if(selPed!=null){ const i=getOCRows().findIndex(o=>o.pedido===selPed); ocSelIdx = i>=0 ? i : null; }
      renderOC();
    });
  } });
