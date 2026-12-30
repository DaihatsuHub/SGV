// ═══════════════════════════════════════════════════════════
// DESPACHOS — Listado, filtros, ABM
// ═══════════════════════════════════════════════════════════

let DESPS = [];
let despSelIdx = null;

async function sbLoadDesps() {
  try {
    DESPS = await sbGetAll('despachos', 'dep_desp');
  } catch(e) { console.error('sbLoadDesps:', e); DESPS = []; }
}

function despEmpresa(depDesp) {
  return (depDesp||'').trim().toUpperCase().charAt(0);
}

// Los dos buscadores son EXCLUYENTES: escribir en uno limpia el otro
function despQArt(){
  const o=document.getElementById('desp-qdesp'); if(o) o.value='';
  despSelIdx=null; renderDesp();
}
function despQDesp(){
  const o=document.getElementById('desp-qart'); if(o) o.value='';
  despSelIdx=null; renderDesp();
}

function filtDesps() {
  const qa  = (document.getElementById('desp-qart')?.value||'').trim().toLowerCase();
  const qd  = (document.getElementById('desp-qdesp')?.value||'').trim().toLowerCase();
  const nro = document.getElementById('desp-nro')?.value||'';
  const srt = document.getElementById('desp-sort')?.value||'fec-desc';
  const emp = (document.getElementById('desp-emp')?.value||'').toUpperCase();
  const stk = document.getElementById('desp-stk')?.value||'';
  const fd  = document.getElementById('desp-fdesde')?.value||'';   // por fecha (Ricardo, 30/12/2026)
  const fh  = document.getElementById('desp-fhasta')?.value||'';

  let list = DESPS.filter(d => {
    const mn = !nro || (d.dep_desp||'').trim() === nro;
    const ma = !qa || (d.dep_art||'').toLowerCase().includes(qa);
    const md = !qd || (d.dep_desp||'').toLowerCase().includes(qd);
    // La EMPRESA está en la primera letra del número de despacho
    const me = !emp || (d.dep_desp||'').trim().charAt(0).toUpperCase() === emp;
    // Con stock = le queda disponible para facturar
    const disp = Number(d.dep_stk)||0;
    const ms = !stk || (stk==='S' ? disp > 0 : disp <= 0);
    const f = String(d.dep_fec||'').substring(0,10);
    const mf = (!fd || f >= fd) && (!fh || f <= fh);
    return mn && ma && md && me && ms && mf;
  });

  const porArt  = (a,b) => (a.dep_art ||'').localeCompare(b.dep_art ||'') || (a.dep_desp||'').localeCompare(b.dep_desp||'');
  const porDesp = (a,b) => (a.dep_desp||'').localeCompare(b.dep_desp||'') || (a.dep_art ||'').localeCompare(b.dep_art ||'');

  // Si estás buscando, el orden lo manda la búsqueda (Ricardo):
  // buscás por artículo → ordena por artículo; buscás por despacho → ordena por despacho.
  if(qa) return list.slice().sort(porArt);
  if(qd) return list.slice().sort(porDesp);

  // Dentro de cada despacho, los artículos van en orden alfabético (Ricardo, 30/12/2026)
  const dentro = (a,b) => (a.dep_desp||'').localeCompare(b.dep_desp||'') || (a.dep_art||'').localeCompare(b.dep_art||'');
  list = list.slice().sort((a,b) => {
    let r = 0;
    // Con "Desde" puesto se muestra DESDE esa fecha en adelante (Ricardo, 30/12/2026)
    if(srt==='fec-desc' && !fd) r = (b.dep_fec||'').localeCompare(a.dep_fec||'');
    else if(srt==='fec-desc') r = (a.dep_fec||'').localeCompare(b.dep_fec||'');
    else if(srt==='fec-asc')  r = (a.dep_fec||'').localeCompare(b.dep_fec||'');
    else if(srt==='nro-asc')  r = (a.dep_desp||'').localeCompare(b.dep_desp||'');
    else if(srt==='nro-desc') r = (b.dep_desp||'').localeCompare(a.dep_desp||'');
    return r || dentro(a,b);
  });
  return list;
}

function renderDesp() {
  despFiltrosCant();
  const body  = document.getElementById('desp-body');
  // ── Carga diferida: la 1ra vez que se abre Despachos, traer sus datos (no se cargan al login) ──
  if(!window._despLoaded){
    if(!window._despLoading){
      window._despLoading=true;
      if(body) body.innerHTML='<div class="empty">⏳ Cargando despachos…</div>';
      Promise.all([
        (typeof sbLoadDesps==='function'?sbLoadDesps():Promise.resolve()),
        (typeof ensureArts==='function'?ensureArts():Promise.resolve())
      ])
        .then(()=>{ window._despLoaded=true; window._despLoading=false; renderDesp(); })
        .catch(e=>{ window._despLoading=false; console.error('carga despachos:',e); if(body) body.innerHTML='<div class="empty">⚠️ Error al cargar despachos</div>'; });
    }
    return;
  }
  const list  = filtDesps();
  // Fecha siempre a la izquierda, aunque haya un orden de columnas guardado (Ricardo, 30/12/2026)
  const cols  = (()=>{ const c=getActiveCols('desp'); const i=c.findIndex(x=>x.field==='DEP_FEC'); return i>0?[c[i],...c.slice(0,i),...c.slice(i+1)]:c; })();
  const gridTpl = cols.map(c => c.width||'1fr').join(' ');

  // Actualizar selector de despacho
  const nroSel = document.getElementById('desp-nro');
  // Se rearma sólo si cambió la lista de despachos (Dic 2026)
  const _nroKey = DESPS.length + '|' + (DESPS[0]&&DESPS[0].dep_id) + '|' + (DESPS[DESPS.length-1]&&DESPS[DESPS.length-1].dep_id);
  if (nroSel && nroSel._key !== _nroKey) {
    nroSel._key = _nroKey;
    const cur = nroSel.value;
    const despNros = [...new Set(DESPS.map(d=>(d.dep_desp||'').trim()).filter(Boolean))].sort();
    nroSel.innerHTML = '<option value="">Todos los despachos</option>' +
      despNros.map(n=>`<option value="${n}"${n===cur?' selected':''}>${n}</option>`).join('');
  }

  const thDesp = document.querySelector('.th-desp');
  if (thDesp) {
    thDesp.style.gridTemplateColumns = gridTpl;
    thDesp.innerHTML = cols.map(c =>
      `<span class="th-sortable" onclick="toggleSort('desp','${c.field}')" style="${c.align?'text-align:'+c.align:''}">${c.label}${sortArrow('desp',c.field)}</span>`
    ).join('');
  }

  _despLista = list;
  if (!list.length) { body._vN=0; body._vFn=null; body.innerHTML='<div class="empty">🔍 Sin resultados</div>'; return; }

  // Índice de artículos (antes se recorría el maestro entero por CADA renglón)
  if (_despArtM.ref !== ARTS || _despArtM.n !== (ARTS||[]).length) {
    _despArtM = { ref: ARTS, n: (ARTS||[]).length, m: new Map((ARTS||[]).map(a=>[(a.ART_COD||'').trim(), a])) };
  }
  const _artM = _despArtM.m;
  const _monM = new Map((TABLAS['MONE']||[]).map(m=>[m.CODIGO, m]));

  // Sólo se dibujan los renglones que se ven (Dic 2026)
  const _fila = i => {
    const d = list[i];
    const sel = despSelIdx===i ? 'sel' : '';
    const art = _artM.get((d.dep_art||'').trim());
    const stk = (d.dep_ent||0) - (d.dep_sal||0);
    const fec = d.dep_fec ? d.dep_fec.substring(0,10).split('-').reverse().join('/') : '—';
    return `<div class="tr-art ${sel}" data-idx="${i}" style="grid-template-columns:${gridTpl};white-space:nowrap;overflow:hidden" onclick="selDesp(${i})" ondblclick="despModif()">` +
      cols.map(c => {
        if(c.field==='DEP_DESP')   return `<span class="col-cod">${esc(d.dep_desp||'')}${d.dep_sub?'<span style="color:var(--t3);font-size:10px"> '+esc(d.dep_sub)+'</span>':''}</span>`;
        if(c.field==='DEP_SUB')    return `<span class="col-sm">${esc(d.dep_sub||'')}</span>`;
        if(c.field==='DEP_FEC')    return `<span style="font-size:12px;color:var(--t2)">${fec}</span>`;
        if(c.field==='DEP_ART')    return `<span class="col-cod">${esc(d.dep_art||'')}</span>`;
        if(c.field==='DEP_DES')    return `<span class="col-des">${esc(art?art.ART_DES:'—')}</span>`;
        if(c.field==='DEP_PROC')   return `<span class="col-sm">${esc(d.dep_proc||'')}</span>`;
        if(c.field==='DEP_ENT')    return `<span class="col-num">${d.dep_ent||0}</span>`;
        if(c.field==='DEP_SAL')    return `<span class="col-num">${d.dep_sal||0}</span>`;
        if(c.field==='DEP_STK')    return `<span class="col-num" style="color:${stk<=0?'var(--red)':'var(--grn)'};font-weight:${stk>0?'600':'400'}">${stk}</span>`;
        if(c.field==='DEP_ADUA')   return `<span class="col-sm">${esc(d.dep_adua||'')}</span>`;
        if(c.field==='DEP_FOB')    {const f=(v=>v===0||v===null||v===undefined?'0,00':Number(v).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}))(d.dep_fob||0); return `<span class="col-num" style="font-weight:700">${f}</span>`;};
        if(c.field==='DEP_GAS')    return `<span class="col-num">${d.dep_gas||0}</span>`;
        if(c.field==='DEP_GAS2')   {const f=(v=>v===0||v===null||v===undefined?'0,00':Number(v).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}))(d.dep_gas2||0); return `<span class="col-num">${f}</span>`;};
        if(c.field==='DEP_MONEDA') { const mm=_monM.get(d.dep_moneda||'P'); return `<span class="col-sm">${esc(mm?(mm.STRING1||mm.CODIGO):(d.dep_moneda||'$'))}</span>`; }
        if(c.field==='DEP_COSTO')  {const f=(v=>v===0||v===null||v===undefined?'0,00':Number(v).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}))(d.dep_costo||0); return `<span class="col-num">${f}</span>`;};
        return `<span>${esc(String(d[c.field.toLowerCase()]||''))}</span>`;
      }).join('') +
    `</div>`;
  };
  sgvVirtual(body, list.length, _fila);
  sgvVirtualRefrescar(body);
}
let _despLista = null;
let _despArtM = { ref: null, n: -1, m: new Map() };

function selDesp(i) {
  despSelIdx=i;
  const body=document.getElementById('desp-body');
  // Sin redibujar toda la grilla: se marca el renglón y se lo trae a la vista
  if(body && body._vFn && _despLista){
    sgvVirtualIr(body, i, false);
    body.querySelectorAll('.tr-art').forEach(el=>el.classList.toggle('sel', Number(el.dataset.idx)===i));
  } else renderDesp();
  { const d=(_despLista||filtDesps())[i]; sgvBajaSegunUso('btn-desp-baja','despachos', d?.dep_desp, d?.dep_art); }
}

// ── Navegación por teclado en la grilla de despachos ──
// (estándar de grillas: ↑↓ / PageUp-Down / Home / End / Enter→Modificar)
document.addEventListener('keydown', e => {
  if(document.querySelector('.ov.open')) return;                       // hay un modal abierto
  if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)) return;
  const pg = document.querySelector('.page.active');
  if(!pg || pg.id !== 'page-desp') return;
  if(!window._despLoaded) return;
  const list = _despLista || filtDesps();
  if(!list.length) return;
  let cur = (despSelIdx===null||despSelIdx===undefined) ? -1 : despSelIdx;
  let next = cur;
  if(e.key==='ArrowDown'){ e.preventDefault(); next=Math.min(cur+1, list.length-1); }
  else if(e.key==='ArrowUp'){ e.preventDefault(); next=Math.max(cur-1, 0); }
  else if(e.key==='PageDown'){ e.preventDefault(); next=Math.min(cur+10, list.length-1); }
  else if(e.key==='PageUp'){ e.preventDefault(); next=Math.max(cur-10, 0); }
  else if(e.key==='Home'){ e.preventDefault(); next=0; }
  else if(e.key==='End'){ e.preventDefault(); next=list.length-1; }
  else if(e.key==='Enter'){ e.preventDefault(); if(cur>=0) despModif(); return; }
  else return;
  if(next!==cur && next>=0) selDesp(next);
});

// ── Alta ──────────────────────────────────────────────────
function despAlta() {
  clrDespForm();
  document.getElementById('df-desp').disabled = false;
  document.getElementById('df-art').disabled  = false;
  document.getElementById('desp-mtit').textContent = 'Nuevo Despacho';
  setMtag('desp-mtag','ALTA','tag-a');
  window._de = 'A';
  fillDespArtSelect('');
  fillDespMoneda('');
  document.getElementById('ov-desp').classList.add('open');
}

// ── Modificar ─────────────────────────────────────────────
async function despModif() {
  if(despSelIdx===null){ toast('Seleccioná un despacho','err'); return; }
  let d = filtDesps()[despSelIdx];
  // REGLA: al modificar, el registro se pide AL SERVER. El stock lo cambian
  // la facturación y los movimientos, así que lo que está en memoria puede
  // estar viejo (Ricardo, Oct 2026).
  const fresco = await sgvEditarAbrir('despachos', String(d.dep_id));
  if(!fresco) return;
  const i = DESPS.findIndex(x => String(x.dep_id) === String(d.dep_id));
  if(i >= 0) DESPS[i] = fresco;
  d = fresco;
  window._de = 'M';   // antes de llenar: al modificar se respeta la moneda que tenía
  fillDespForm(d);
  document.getElementById('df-desp').disabled = true;
  document.getElementById('df-art').disabled  = true;
  document.getElementById('desp-mtit').textContent = `Modificar: ${d.dep_desp}${d.dep_sub?' '+d.dep_sub:''}`;
  setMtag('desp-mtag','MODIFICACIÓN','tag-m');
  document.getElementById('ov-desp').classList.add('open');
  window._de = 'M';
  window._despOrig = { ...d }; // guardar original para revertir stock si es necesario
}

// ── Baja ──────────────────────────────────────────────────
function despBaja() {
  if(despSelIdx===null){ toast('Seleccioná un despacho','err'); return; }
  const d = filtDesps()[despSelIdx];
  confirm2(
    `¿Dar de baja "${d.dep_desp}${d.dep_sub?' '+d.dep_sub:''}"?`,
    `Artículo: ${d.dep_art} — Se revertirá el stock.`,
    async () => {
      syncSaving();
      try {
        const res = await apiPost('/despachos/borrar', { desp:d.dep_desp, art:d.dep_art });
        aplicarStockMemoria(res.stock);
        const idx = DESPS.findIndex(x=>x.dep_desp===d.dep_desp&&x.dep_art===d.dep_art);
        if(idx>=0) DESPS.splice(idx,1);
        despSelIdx=null;
        renderDesp();
        syncOk();
        toast('Despacho eliminado','scs');
      } catch(e){ console.error(e); syncErr(); toast('Error al eliminar: '+e.message,'err'); }
    }
  );
}

function clrDespForm() {
  ['df-desp','df-sub','df-adua','df-proc'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  document.getElementById('df-fec').value = new Date().toISOString().substring(0,10);
  document.getElementById('df-ent').value = 0;
  document.getElementById('df-fob').value = 0;
  document.getElementById('df-gas2').value = 0;
  const cotEl0=document.getElementById('df-cotiz'); if(cotEl0) cotEl0.value='';
  const monEl=document.getElementById('df-moneda'); if(monEl) fillDespMoneda('P');
  ['df-sal','df-stk','df-coent','df-cosal','df-costk'].forEach(id=>{const el=document.getElementById(id);if(el)el.value=0;});
}

// Poblar el combo de moneda del despacho desde la tabla MONE (unificado con Artículos/import)
// Monedas posibles de un ítem de despacho: la del artículo en el maestro o
// Dólar Aduana ('A'). Nunca otra (Ricardo, 30/12/2026).
function despMonArt(artCod){
  const a=(ARTS||[]).find(x=>(x.ART_COD||'').trim()===(artCod||'').trim());
  return a ? (String(a.ART_MONEDA||'P').trim()||'P') : '';
}
function despMonOpts(artCod, sel, conActual){
  const ma=despMonArt(artCod);
  // conActual: también la que ya tiene el ítem (despachos viejos)
  const ok = ma ? [...new Set([ma,'A', ...(conActual&&sel?[sel]:[])])] : null;   // sin artículo elegido: todas
  const L=(TABLAS['MONE']||[]).filter(m=>!ok || ok.includes(m.CODIGO));
  const s = (sel && L.some(m=>m.CODIGO===sel)) ? sel : (ma || 'P');
  return L.map(m=>`<option value="${m.CODIGO}"${m.CODIGO===s?' selected':''}>${esc(m.STRING1||'')} ${esc(m.DETALLE||'')}</option>`).join('');
}
function fillDespMoneda(sel){
  const el=document.getElementById('df-moneda'); if(!el) return;
  const s = (sel===''||sel==null) ? 'P' : sel;   // legacy '' = pesos
  // En el ALTA sólo la del artículo o Dólar Aduana; al modificar se respeta lo que tenía
  if(window._de==='A'){ el.innerHTML = despMonOpts(document.getElementById('df-art')?.value||'', sel||''); return; }
  el.innerHTML = (TABLAS['MONE']||[]).map(m=>`<option value="${m.CODIGO}"${m.CODIGO===s?' selected':''}>${(m.STRING1||'')} ${(m.DETALLE||'')}</option>`).join('');
}

function fillDespForm(d) {
  document.getElementById('df-desp').value  = d.dep_desp||'';
  document.getElementById('df-sub').value   = d.dep_sub||'';
  document.getElementById('df-fec').value   = d.dep_fec||'';
  document.getElementById('df-adua').value  = d.dep_adua||'';
  document.getElementById('df-proc').value  = d.dep_proc||'';
  document.getElementById('df-fob').value   = d.dep_fob||0;
  document.getElementById('df-gas2').value  = d.dep_gas2||0;
  const cotEl=document.getElementById('df-cotiz'); if(cotEl) cotEl.value = d.dep_cotiz||'';
  document.getElementById('df-ent').value   = d.dep_ent||0;
  fillDespMoneda(d.dep_moneda);
  { const es=document.getElementById('df-sal'); if(es)es.value=d.dep_sal||0;
    const ek=document.getElementById('df-stk'); if(ek)ek.value=d.dep_stk||0;
    const e1=document.getElementById('df-coent'); if(e1)e1.value=d.dep_coent||0;
    const e2=document.getElementById('df-cosal'); if(e2)e2.value=d.dep_cosal||0;
    const e3=document.getElementById('df-costk'); if(e3)e3.value=d.dep_costk||0; }
  fillDespArtSelect(d.dep_art||'');
}

function fillDespArtSelect(selArt) {
  const sel = document.getElementById('df-art');
  if(!sel) return;
  sel.innerHTML = '<option value="">— Seleccionar artículo —</option>' +
    ARTS.map(a=>`<option value="${a.ART_COD}"${a.ART_COD===selArt?' selected':''}>${a.ART_COD} — ${a.ART_DES}</option>`).join('');
  // Al elegir el artículo se ofrece su moneda (o Dólar Aduana)
  sel.onchange = () => { if(window._de==='A') fillDespMoneda(''); };
}

// Al cambiar ingreso, proponer los mismos valores en real y contable
function dfEntChange() {
  const val = parseInt(document.getElementById('df-ent')?.value)||0;
  // En ALTA, proponer Stock real = Ingreso (salida 0) y el contable igual al real.
  // En modif no piso lo cargado.
  if(window._de==='A'){
    const stkEl=document.getElementById('df-stk'); const salEl=document.getElementById('df-sal');
    const sal=parseInt(salEl?.value)||0;
    if(stkEl) stkEl.value = val - sal;
    const coentEl=document.getElementById('df-coent'); if(coentEl && !parseInt(coentEl.value)) coentEl.value = val;
    const costkEl=document.getElementById('df-costk'); if(costkEl && !parseInt(costkEl.value)) costkEl.value = val - sal;
  }
}

// ── Actualizar stock del artículo EN MEMORIA (el server ya lo grabó) ──
function aplicarStockMemoria(stock) {
  if (!stock || !stock.art_cod) return;
  const art = ARTS.find(a => (a.ART_COD||'').trim() === stock.art_cod.trim());
  if (!art) return;
  if (stock.art_stk  !== undefined) art.ART_STK  = stock.art_stk;
  if (stock.art_stkt !== undefined) art.ART_STKT = stock.art_stkt;
  if (stock.art_deph !== undefined) art.ART_DEPH = stock.art_deph;
  if (stock.art_dept !== undefined) art.ART_DEPT = stock.art_dept;
}

// ── Guardar ───────────────────────────────────────────────
async function saveDesp() {
  const desp  = document.getElementById('df-desp').value.trim().toUpperCase();
  const sub   = document.getElementById('df-sub').value.trim().toUpperCase();
  const fec   = document.getElementById('df-fec').value;
  const art   = document.getElementById('df-art').value;
  const ent   = parseInt(document.getElementById('df-ent').value)||0;
  const fob   = parseFloat(document.getElementById('df-fob').value)||0;
  const gas2  = parseFloat(document.getElementById('df-gas2').value)||0;
  // Cotización del despacho: con ella el costo en dólares pasa a pesos en los
  // informes de resultado y en el ranking
  const cotiz = parseFloat(document.getElementById('df-cotiz')?.value)||0;
  const adua  = document.getElementById('df-adua').value.trim().toUpperCase();
  const proc  = document.getElementById('df-proc').value.trim().toUpperCase();
  const mone  = document.getElementById('df-moneda').value;
  const coent = parseInt(document.getElementById('df-coent')?.value)||0;
  const cosal = parseInt(document.getElementById('df-cosal')?.value)||0;
  const costk = parseInt(document.getElementById('df-costk')?.value)||0;
  const sal   = parseInt(document.getElementById('df-sal')?.value)||0;
  const stk   = parseInt(document.getElementById('df-stk')?.value)||0;

  if(!desp){ toast('Ingresá el número de despacho','err'); return; }
  if(!art){  toast('Seleccioná un artículo','err'); return; }
  if(!fec){  toast('Ingresá la fecha','err'); return; }
  if(ent<=0){ toast('El ingreso debe ser mayor a 0','err'); return; }

  // Verificar duplicado en alta
  if(window._de==='A') {
    const existe = DESPS.find(d=>d.dep_desp===desp&&d.dep_art===art);
    if(existe){ toast('Ya existe ese artículo en ese despacho','err'); return; }
  }

  syncSaving();
  try {
    const res = await apiPost('/despachos/guardar', {
      modo: window._de, desp, sub, fec, art, ent, fob, gas2, cotiz, adua, proc, mone, coent, cosal, costk, sal, stk
    });
    aplicarStockMemoria(res.stock);
    if(window._de==='A') {
      DESPS.push(res.despacho);
      toast('Despacho dado de alta','scs');
    } else {
      const idx=DESPS.findIndex(d=>d.dep_desp===desp&&d.dep_art===art);
      if(idx>=0) DESPS[idx]=res.despacho;
      toast('Despacho modificado','scs');
    }
    syncOk();
    closeOv('ov-desp');
    despSelIdx=null;
    renderDesp();
  } catch(e){ console.error(e); syncErr(); toast('Error: '+e.message,'err'); }
}

// ── Recalcular costo de todos los despachos ───────────────
// ── % GASTO: aplicar % a todos los artículos del despacho seleccionado ──
async function despAplicarGasto(){
  if(despSelIdx===null){ toast('Seleccioná un despacho','err'); return; }
  const d = filtDesps()[despSelIdx];
  const desp = d.dep_desp;
  procesandoOn('Cargando despacho…');
  let res;
  try { res = await apiGet('/despachos/items/'+encodeURIComponent(desp)); }
  catch(e){ procesandoOff(); toast('No se pudo traer el despacho','err'); return; }
  procesandoOff();
  if(!res.ok || !res.items || !res.items.length){ toast('El despacho no tiene artículos','err'); return; }
  despGastoModal(desp, res.items);
}

function despGastoModal(desp, items){
  const totUnid = items.reduce((s,it)=>s+(Number(it.dep_ent)||0),0);
  const totFob  = items.reduce((s,it)=>s+((Number(it.dep_fob)||0)*(Number(it.dep_ent)||0)),0);
  const gasActual = Number(items[0]?.dep_gas2)||0;
  const cotActual = Number(items[0]?.dep_cotiz)||0;
  // MONEDA POR ÍTEM (Ricardo, 30/12/2026): la del artículo o Dólar Aduana
  const _simb = c => { const mm=(TABLAS['MONE']||[]).find(m=>m.CODIGO===(c||'P')); return mm?(mm.STRING1||mm.CODIGO):'$'; };
  const _mons = [...new Set(items.map(it=>it.dep_moneda||'P'))];
  const mon = _mons.length===1 ? _simb(_mons[0]) : '';
  const _monTodos = '<option value="">La de cada ítem</option>' + (TABLAS['MONE']||[])
    .filter(m=>m.CODIGO==='A' || items.some(it=>despMonArt(it.dep_art)===m.CODIGO))
    .map(m=>`<option value="${m.CODIGO}">${esc(m.STRING1||'')} ${esc(m.DETALLE||'')}</option>`).join('');
  window._despGastoItems = items;
  let ov=document.getElementById('ov-desp-gasto');
  if(!ov){ ov=document.createElement('div'); ov.id='ov-desp-gasto'; ov.className='ov'; document.body.appendChild(ov); }
  ov.innerHTML=`<div class="modal" style="max-width:760px;width:96%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <strong style="font-size:15px">％ Aplicar % de Gasto · Despacho ${esc(desp)}</strong>
      <button class="btn" onclick="document.getElementById('ov-desp-gasto').classList.remove('open')" style="padding:3px 9px">✕</button>
    </div>
    <div style="display:flex;gap:14px;align-items:flex-end;margin-bottom:12px">
      <div class="fgrp" style="max-width:160px"><label class="flbl2">% de Gasto a aplicar</label>
        <input id="di-gasto" class="finp" type="text" value="${fmtN(gasActual,2)}" onclick="this.select()" style="width:100%;text-align:right;font-size:15px;font-weight:700">
      </div>
      <div class="fgrp" style="max-width:160px"><label class="flbl2">Cotización del despacho</label>
        <input id="di-cotiz" class="finp" type="text" value="${cotActual?fmtN(cotActual,2):''}" placeholder="0,00" onclick="this.select()" style="width:100%;text-align:right;font-size:15px;font-weight:700">
      </div>
      <div class="fgrp" style="max-width:170px"><label class="flbl2">Moneda (todos)</label>
        <select id="dg-mon-todos" class="finp" style="width:100%" onchange="despGastoMonTodos(this.value)">${_monTodos}</select>
      </div>
      <div style="font-size:12px;color:var(--t2);padding-bottom:6px">Se recalcula <strong>Costo = FOB × (1 + %/100)</strong> en los ${items.length} artículos. La <strong>cotización</strong> —la del día que entró la mercadería— lleva ese costo a pesos en los informes de resultado.</div>
    </div>
    <div style="max-height:300px;overflow:auto;border:1px solid var(--b1);border-radius:6px">
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead><tr style="position:sticky;top:0;background:#1e3a8a;color:#fff;z-index:1">
          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--b1)">Artículo</th>
          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--b1)">Descripción</th>
          <th style="text-align:right;padding:6px 8px;border-bottom:1px solid var(--b1)">Cant</th>
          <th style="text-align:right;padding:6px 8px;border-bottom:1px solid var(--b1)">FOB unit.</th>
          <th style="text-align:right;padding:6px 8px;border-bottom:1px solid var(--b1)">FOB total</th>
          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--b1)">Moneda</th>
        </tr></thead>
        <tbody>
          ${items.map((it,i)=>{
            const art=sgvArt(it.dep_art);
            const fobTot=(Number(it.dep_fob)||0)*(Number(it.dep_ent)||0);
            return `<tr style="${i%2?'background:rgba(128,128,128,.06)':''}">
              <td style="padding:5px 8px;font-family:var(--mono);color:var(--acc)">${esc(it.dep_art||'')}</td>
              <td style="padding:5px 8px">${esc(art?art.ART_DES:'')}</td>
              <td style="padding:5px 8px;text-align:right">${it.dep_ent||0}</td>
              <td style="padding:5px 8px;text-align:right">${fmtN(it.dep_fob,2)}</td>
              <td style="padding:5px 8px;text-align:right">${fmtN(fobTot,2)}</td>
              <td style="padding:3px 8px"><select class="finp dg-mon-it" data-art="${esc(it.dep_art||'')}" style="font-size:12px;padding:2px 4px;min-width:130px">${despMonOpts(it.dep_art, it.dep_moneda||'P', true)}</select></td>
            </tr>`;
          }).join('')}
        </tbody>
        <tfoot><tr style="font-weight:700;border-top:2px solid var(--b1)">
          <td colspan="2" style="padding:8px;text-align:right">TOTALES:</td>
          <td style="padding:8px;text-align:right">${totUnid}</td>
          <td></td>
          <td style="padding:8px;text-align:right">${mon} ${fmtN(totFob,2)}</td>
          <td></td>
        </tr></tfoot>
      </table>
    </div>
    <div style="font-size:12px;color:var(--t2);margin-top:8px">${items.length} artículos · ${totUnid} unidades · FOB total ${mon} ${fmtN(totFob,2)}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
      <button class="btn" onclick="document.getElementById('ov-desp-gasto').classList.remove('open')" style="padding:8px 18px">Cancelar</button>
      <button class="btn pri" id="di-gasto-conf" onclick="despGastoConfirmar('${desp}')" style="padding:8px 24px">✓ Aplicar</button>
    </div>
  </div>`;
  ov.classList.add('open');
}

// "Moneda (todos)" en el % de gasto: la pone en los ítems que la admiten
function despGastoMonTodos(v){
  const items=window._despGastoItems||[];
  document.querySelectorAll('#ov-desp-gasto .dg-mon-it').forEach(sl=>{
    const it=items.find(x=>(x.dep_art||'')===sl.dataset.art);
    const val = v || (it && it.dep_moneda) || 'P';
    if([...sl.options].some(o=>o.value===val)) sl.value=val;
  });
}
async function despGastoConfirmar(desp){
  // Formato es-AR: "1.500,00" → 1500
  const num = id => sgvParseNum(document.getElementById(id)?.value);
  const pct   = num('di-gasto');
  const cotiz = num('di-cotiz');
  // Los dos son obligatorios: sin gasto o sin cotización el costo queda
  // incompleto y los informes de resultado no lo pueden usar.
  if(pct<=0){ toast('El % de gasto no puede ser 0','err'); document.getElementById('di-gasto')?.focus(); return; }
  const monedas={}; document.querySelectorAll('#ov-desp-gasto .dg-mon-it').forEach(sl=>{ monedas[sl.dataset.art]=sl.value; });
  // La cotización hace falta si algún ítem no está en pesos
  if(cotiz<=0 && Object.values(monedas).some(m=>m!=='P')){ toast('Cargá la cotización del despacho','err'); document.getElementById('di-cotiz')?.focus(); return; }
  const btn=document.getElementById('di-gasto-conf');
  if(btn){ btn.disabled=true; btn.textContent='⏳ Aplicando…'; }
  procesandoOn('Aplicando % de gasto…');
  syncSaving();
  try {
    const res = await apiPost('/despachos/aplicar-gasto', { desp, pct, cotiz, monedas });
    if(!res.ok){ syncErr(); procesandoOff(); toast(res.error||'Error','err'); if(btn){btn.disabled=false;btn.textContent='✓ Aplicar';} return; }
    // actualizar DESPS en memoria
    DESPS.forEach(d=>{ if(d.dep_desp===desp){ d.dep_gas2=res.pct; d.dep_cotiz=res.cotiz; d.dep_costo=Math.round((Number(d.dep_fob)||0)*(1+res.pct/100)*100)/100; if(res.monedas && res.monedas[d.dep_art]) d.dep_moneda=res.monedas[d.dep_art]; } });
    syncOk(); procesandoOff();
    document.getElementById('ov-desp-gasto').classList.remove('open');
    renderDesp();
    toast(`✓ % de gasto (${fmtN(res.pct,2)}%) aplicado a ${res.actualizados} artículos`,'scs');
  } catch(e){ console.error(e); syncErr(); procesandoOff(); toast('Error: '+e.message,'err'); if(btn){btn.disabled=false;btn.textContent='✓ Aplicar';} }
}

// ═══════════════════════════════════════════════════════════
//  IMPORTAR DESPACHO DESDE EXCEL
//  Excel: fila 1 = títulos (CODIGO=Cód.Casio / CANTIDAD / PRECIO unit.)
// ═══════════════════════════════════════════════════════════
function despLoadXLSX(){
  return new Promise((resolve,reject)=>{
    if(window.XLSX) return resolve(window.XLSX);
    const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload=()=>resolve(window.XLSX);
    s.onerror=()=>reject(new Error('No se pudo cargar la librería de Excel'));
    document.head.appendChild(s);
  });
}
// Parseo tolerante de números (acepta 1234.56, 1.234,56, número nativo de Excel)
function despNum(v){
  if(typeof v==='number') return v;
  const s=String(v==null?'':v).trim();
  if(!s) return 0;
  return sgvParseNum(s);
}

function despImportarExcel(){
  let inp=document.getElementById('desp-xlsx-input');
  if(!inp){
    inp=document.createElement('input');
    inp.type='file'; inp.id='desp-xlsx-input'; inp.accept='.xlsx,.xls';
    inp.style.display='none';
    inp.addEventListener('change', despXlsxSelected);
    document.body.appendChild(inp);
  }
  inp.value='';
  inp.click();
}

// Overlay "Procesando…" titilante, reutilizable en cualquier acción lenta
function procesandoOn(txt){
  let el=document.getElementById('proc-overlay');
  if(!el){
    el=document.createElement('div'); el.id='proc-overlay';
    el.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:99999';
    el.innerHTML='<div style="background:#1e293b;color:#fff;padding:22px 44px;border-radius:12px;font-size:16px;font-weight:600;box-shadow:0 10px 40px rgba(0,0,0,.5)"><span id="proc-txt">Procesando…</span></div>';
    document.body.appendChild(el);
    if(!document.getElementById('proc-style')){
      const st=document.createElement('style'); st.id='proc-style';
      st.textContent='@keyframes procBlink{0%,100%{opacity:1}50%{opacity:.3}} #proc-overlay #proc-txt{animation:procBlink 1s ease-in-out infinite}';
      document.head.appendChild(st);
    }
  }
  document.getElementById('proc-txt').textContent=txt||'Procesando…';
  el.style.display='flex';
}
function procesandoOff(){ const el=document.getElementById('proc-overlay'); if(el) el.style.display='none'; }

function _despBuscarArt(cod){
  const U=x=>String(x||'').trim().toUpperCase(), N=x=>U(x).replace(/[\s\-\/.]/g,'');
  const c=U(cod), n=N(cod);
  return ARTS.find(a=>U(a.ART_COD)===c) || ARTS.find(a=>N(a.ART_COD)===n)          // 1º el código (SKU)
      || ARTS.find(a=>U(a.CODCASIO)===c) || ARTS.find(a=>N(a.CODCASIO)===n) || null; // recién después Cód.Casio (temporal)
}
async function despXlsxSelected(ev){
  const file=ev.target.files&&ev.target.files[0];
  if(!file) return;
  let XLSX;
  procesandoOn('Leyendo Excel…');
  try { XLSX=await despLoadXLSX(); }
  catch(e){ procesandoOff(); toast('No se pudo cargar la librería de Excel','err'); return; }
  // Traer artículos FRESCOS del server (por si se cargaron en otra sesión)
  try { if(typeof reloadArts==='function'){ procesandoOn('Actualizando artículos…'); await reloadArts(); } }
  catch(e){ console.error('reloadArts:',e); }
  procesandoOn('Procesando importación…');
  try {
    const buf=await file.arrayBuffer();
    const wb=XLSX.read(buf,{type:'array'});
    const ws=wb.Sheets[wb.SheetNames[0]];
    const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:''});
    const datos=rows.slice(1).filter(r=>r.some(c=>String(c).trim()!==''));  // saltea encabezado
    if(!datos.length){ toast('El Excel no tiene datos','err'); return; }
    const items=[], faltantes=[];
    datos.forEach((r,i)=>{
      const codcasio=String(r[0]==null?'':r[0]).trim();
      if(!codcasio) return;
      const cant=Math.round(despNum(r[1]));
      const fob=despNum(r[2]);
      // Se busca por el CÓDIGO (el SKU); SÓLO si no aparece, por el Cód.Casio,
      // que es TEMPORAL (Ricardo, 28/12/2026).
      const art=_despBuscarArt(codcasio);
      if(!art){ faltantes.push({fila:i+2, codcasio}); return; }
      items.push({ codcasio, art:art.ART_COD, desc:art.ART_DES, moneda:(art.ART_MONEDA||''), cant, fob, importe: cant*fob });
    });
    if(faltantes.length){ despImportError(faltantes); return; }
    if(!items.length){ toast('No se reconoció ningún artículo en el Excel','err'); return; }
    window._despImport=items;
    despImportModal(items);
  } catch(e){ console.error(e); toast('Error leyendo el Excel: '+e.message,'err'); }
  finally { procesandoOff(); }
}

// Cartel grande: hay códigos que no existen → suspende todo
function despImportError(faltantes){
  let ov=document.getElementById('ov-desp-imperr');
  if(!ov){ ov=document.createElement('div'); ov.id='ov-desp-imperr'; ov.className='ov'; document.body.appendChild(ov); }
  ov.innerHTML=`<div class="modal" style="max-width:560px;width:94%;border:2px solid var(--red)">
    <div style="text-align:center;padding:10px">
      <div style="font-size:42px">⚠️</div>
      <div style="font-size:19px;font-weight:700;color:var(--red);margin:6px 0">Importación suspendida</div>
      <div style="font-size:13px;color:var(--t2);margin-bottom:12px">Estos códigos del Excel <strong>no existen</strong> en el maestro de artículos (ni por código ni por Cód.Casio). Corregí el Excel o dá de alta esos artículos, y volvé a importar. <strong>No se cargó nada.</strong></div>
      <div style="max-height:240px;overflow:auto;text-align:left;border:1px solid var(--b1);border-radius:6px">
        ${faltantes.map(f=>`<div style="display:flex;justify-content:space-between;padding:6px 10px;border-bottom:1px solid var(--b1);font-size:12px"><span style="color:var(--t3)">Fila ${f.fila}</span><span style="font-family:var(--mono);color:var(--red);font-weight:700">${esc(f.codcasio)}</span></div>`).join('')}
      </div>
      <button class="btn pri" style="margin-top:14px;padding:8px 24px" onclick="document.getElementById('ov-desp-imperr').classList.remove('open')">Entendido</button>
    </div>
  </div>`;
  ov.classList.add('open');
}

// Modal con cabecera + grilla + totales + confirmar/cancelar
function despImportModal(items){
  const totUnid=items.reduce((s,it)=>s+it.cant,0);
  const totMonto=items.reduce((s,it)=>s+it.importe,0);
  const hoy=new Date().toISOString().substring(0,10);
  // Moneda común de los artículos (si todos comparten una, la preselecciono)
  const monedas=[...new Set(items.map(it=>(it.moneda||'').trim()).filter(Boolean))];
  const monComun = monedas.length===1 ? monedas[0] : '';
  // Moneda POR ÍTEM: la del artículo o Dólar Aduana (Ricardo, 30/12/2026).
  // Arriba, "Moneda (todos)" cambia de una vez los que la admiten.
  const monOpts = '<option value="">La de cada artículo</option>' +
    (TABLAS['MONE']||[]).filter(m=>m.CODIGO==='A' || monedas.includes(m.CODIGO)).map(m=>`<option value="${m.CODIGO}">${esc(m.STRING1||'')} ${esc(m.DETALLE||'')}</option>`).join('');
  let ov=document.getElementById('ov-desp-imp');
  if(!ov){ ov=document.createElement('div'); ov.id='ov-desp-imp'; ov.className='ov'; document.body.appendChild(ov); }
  ov.innerHTML=`<div class="modal" style="max-width:840px;width:96%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <strong style="font-size:15px">📥 Importar despacho desde Excel</strong>
      <button class="btn" onclick="document.getElementById('ov-desp-imp').classList.remove('open')" style="padding:3px 9px">✕</button>
    </div>
    <div style="display:grid;grid-template-columns:110px repeat(5,1fr);gap:8px;margin-bottom:12px">
      <div class="fgrp"><label class="flbl2">Empresa *</label><select id="di-emp" class="finp" style="width:100%"><option value="">— Elegí —</option><option value="H">Hatsu</option><option value="T">Tressa</option></select></div>
      <div class="fgrp"><label class="flbl2">N° Despacho *</label><input id="di-desp" class="finp" onclick="this.select()" style="width:100%;text-transform:uppercase"
        oninput="const l=this.value.trim().toUpperCase().charAt(0);if(l==='H'||l==='T')document.getElementById('di-emp').value=l"></div>
      <div class="fgrp"><label class="flbl2">Fecha *</label><input id="di-fec" type="date" class="finp" value="${hoy}" style="width:100%"></div>
      <div class="fgrp"><label class="flbl2">Moneda (todos)</label><select id="di-mone" class="finp" style="width:100%" onchange="despImpMonTodos(this.value)">${monOpts}</select></div>
      <div class="fgrp"><label class="flbl2">Procedencia</label><input id="di-proc" class="finp" onclick="this.select()" style="width:100%;text-transform:uppercase"></div>
      <div class="fgrp"><label class="flbl2">Aduana</label><input id="di-adua" class="finp" onclick="this.select()" style="width:100%;text-transform:uppercase"></div>
    </div>
    <div style="max-height:320px;overflow:auto;border:1px solid var(--b1);border-radius:6px">
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead><tr style="position:sticky;top:0;background:#1e3a8a;color:#fff;z-index:1">
          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--b1)">Casio</th>
          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--b1)">ART_Cod</th>
          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--b1)">Descripción</th>
          <th style="text-align:right;padding:6px 8px;border-bottom:1px solid var(--b1)">Cant</th>
          <th style="text-align:right;padding:6px 8px;border-bottom:1px solid var(--b1)">FOB unit.</th>
          <th style="text-align:right;padding:6px 8px;border-bottom:1px solid var(--b1)">Importe</th>
          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--b1)">Moneda</th>
        </tr></thead>
        <tbody>
          ${items.map((it,i)=>`<tr style="${i%2?'background:rgba(128,128,128,.06)':''}">
            <td style="padding:5px 8px;font-family:var(--mono)">${esc(it.codcasio)}</td>
            <td style="padding:5px 8px;font-family:var(--mono);color:var(--acc)">${esc(it.art)}</td>
            <td style="padding:5px 8px">${esc(it.desc||'')}</td>
            <td style="padding:5px 8px;text-align:right">${it.cant}</td>
            <td style="padding:5px 8px;text-align:right">${fmtN(it.fob,2)}</td>
            <td style="padding:5px 8px;text-align:right">${fmtN(it.importe,2)}</td>
            <td style="padding:3px 8px"><select class="finp di-mon-it" data-i="${i}" style="font-size:12px;padding:2px 4px;min-width:130px">${despMonOpts(it.art, it.moneda)}</select></td>
          </tr>`).join('')}
        </tbody>
        <tfoot><tr style="font-weight:700;border-top:2px solid var(--b1)">
          <td colspan="3" style="padding:8px;text-align:right">TOTALES:</td>
          <td style="padding:8px;text-align:right">${totUnid}</td>
          <td></td>
          <td style="padding:8px;text-align:right">${fmtN(totMonto,2)}</td>
          <td></td>
        </tr></tfoot>
      </table>
    </div>
    <div style="font-size:12px;color:var(--t2);margin-top:8px">${items.length} artículos · ${totUnid} unidades · monto ${fmtN(totMonto,2)}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
      <button class="btn" onclick="document.getElementById('ov-desp-imp').classList.remove('open')" style="padding:8px 18px">Cancelar</button>
      <button class="btn pri" id="di-confirmar" onclick="despImportConfirmar()" style="padding:8px 24px">✓ Confirmar e importar</button>
    </div>
  </div>`;
  ov.classList.add('open');
}

// "Moneda (todos)": la pone en los renglones que la admiten; vacío = la de cada artículo
function despImpMonTodos(v){
  const items=window._despImport||[];
  document.querySelectorAll('#ov-desp-imp .di-mon-it').forEach(sl=>{
    const it=items[+sl.dataset.i]; if(!it) return;
    const val = v || despMonArt(it.art) || 'P';
    if([...sl.options].some(o=>o.value===val)) sl.value=val;
  });
}
async function despImportConfirmar(){
  const items=window._despImport||[];
  if(!items.length){ toast('No hay ítems para importar','err'); return; }
  let desp=document.getElementById('di-desp').value.trim().toUpperCase();
  // EMPRESA (Ricardo, 28/12/2026): la dice la 1ª letra del número (H/T). Se elige en el
  // recuadro: si el número no la trae se le antepone; si trae la otra, se avisa.
  const emp=document.getElementById('di-emp').value;
  if(!emp){ toast('Elegí la empresa del despacho (Hatsu o Tressa)','err'); return; }
  const l0=desp.charAt(0);
  if((l0==='H'||l0==='T') && l0!==emp){ toast(`El número empieza con ${l0} (${l0==='H'?'Hatsu':'Tressa'}) y elegiste ${emp==='H'?'Hatsu':'Tressa'}`,'err'); return; }
  if(desp && l0!==emp){ desp=emp+desp; document.getElementById('di-desp').value=desp; }
  const fec =document.getElementById('di-fec').value;
  // Moneda de cada ítem (la elegida en su renglón)
  document.querySelectorAll('#ov-desp-imp .di-mon-it').forEach(sl=>{ const it=items[+sl.dataset.i]; if(it) it.mone=sl.value; });
  const proc=document.getElementById('di-proc').value.trim().toUpperCase();
  const adua=document.getElementById('di-adua').value.trim().toUpperCase();
  if(!desp){ toast('Ingresá el N° de despacho','err'); return; }
  if(!fec){  toast('Ingresá la fecha','err'); return; }
  const malos=items.filter(it=>{ const ma=despMonArt(it.art)||'P'; return it.mone!==ma && it.mone!=='A'; });
  if(malos.length){ despImportMonError(malos, ''); return; }
  const btn=document.getElementById('di-confirmar');
  if(btn){ btn.disabled=true; btn.textContent='⏳ Importando…'; }
  procesandoOn('Importando despacho…');
  syncSaving();
  try {
    const res=await apiPost('/despachos/importar',{
      desp, fec, proc, adua,
      items: items.map(it=>({ art:it.art, ent:it.cant, fob:it.fob, mone:it.mone }))
    });
    if(!res.ok){ syncErr(); procesandoOff(); toast(res.error||'Error al importar','err'); if(btn){btn.disabled=false;btn.textContent='✓ Confirmar e importar';} return; }
    (res.stock||[]).forEach(s=>aplicarStockMemoria(s));
    (res.guardadas||[]).forEach(d=>DESPS.push(d));
    syncOk(); procesandoOff();
    document.getElementById('ov-desp-imp').classList.remove('open');
    despSelIdx=null;
    renderDesp();
    const nErr=(res.errores||[]).length;
    if(nErr) toast(`Importados ${res.guardadas.length}. ${nErr} con problema: ${res.errores.slice(0,3).join('; ')}`,'err');
    else toast(`✓ ${res.guardadas.length} artículos importados en ${desp}`,'scs');
  } catch(e){ console.error(e); syncErr(); procesandoOff(); toast('Error: '+e.message,'err'); if(btn){btn.disabled=false;btn.textContent='✓ Confirmar e importar';} }
}

// Cartel grande: hay artículos cuya moneda no coincide con la del despacho → suspende
function despImportMonError(distintos, mone){
  const monLbl=(TABLAS['MONE']||[]).find(m=>m.CODIGO===mone);
  const monTxt=monLbl?`${monLbl.STRING1||''} ${monLbl.DETALLE||''}`.trim():mone;
  let ov=document.getElementById('ov-desp-monerr');
  if(!ov){ ov=document.createElement('div'); ov.id='ov-desp-monerr'; ov.className='ov'; document.body.appendChild(ov); }
  ov.innerHTML=`<div class="modal" style="max-width:600px;width:94%;border:2px solid var(--red)">
    <div style="text-align:center;padding:10px">
      <div style="font-size:42px">⚠️</div>
      <div style="font-size:19px;font-weight:700;color:var(--red);margin:6px 0">Monedas que no coinciden</div>
      <div style="font-size:13px;color:var(--t2);margin-bottom:12px">Cada ítem tiene que ir en <strong>la moneda del artículo</strong> o en <strong>Dólar Aduana</strong>. Estos no cumplen: corregí la moneda del renglón o la del artículo en el maestro. <strong>No se importó nada.</strong></div>
      <div style="max-height:240px;overflow:auto;text-align:left;border:1px solid var(--b1);border-radius:6px">
        <div style="display:flex;justify-content:space-between;padding:6px 10px;border-bottom:1px solid var(--b1);font-size:10px;color:var(--t3);text-transform:uppercase;letter-spacing:1px"><span>Artículo</span><span>Su moneda</span></div>
        ${distintos.map(it=>{const ml=(TABLAS['MONE']||[]).find(m=>m.CODIGO===(it.moneda||'').trim());const mt=ml?`${ml.STRING1||''} ${ml.DETALLE||''}`.trim():(it.moneda||'—');return `<div style="display:flex;justify-content:space-between;padding:6px 10px;border-bottom:1px solid var(--b1);font-size:12px"><span style="font-family:var(--mono)">${esc(it.art)} <span style="color:var(--t3)">${esc(it.desc||'')}</span></span><span style="color:var(--red);font-weight:700">${esc(mt)}</span></div>`;}).join('')}
      </div>
      <button class="btn pri" style="margin-top:14px;padding:8px 24px" onclick="document.getElementById('ov-desp-monerr').classList.remove('open')">Entendido</button>
    </div>
  </div>`;
  ov.classList.add('open');
}

// Botón "Filtros ▾": muestra cuántos hay puestos y se pinta si hay alguno
function despFiltrosCant(){
  const n=['desp-nro','desp-emp','desp-stk','desp-fdesde','desp-fhasta'].filter(id=>document.getElementById(id)?.value).length;
  const b=document.getElementById('desp-fbtn'); if(!b) return;
  b.textContent = n ? `🔽 Filtros (${n}) ▾` : '🔽 Filtros ▾';
  b.classList.toggle('tb-act', !!n);
}
function despLimpiarFiltros(){
  ['desp-nro','desp-emp','desp-stk','desp-fdesde','desp-fhasta'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
  renderDesp();
}

// ── Se actualiza sola (regla general): altas/modificaciones de despachos y stock que mueven las ventas ──
sgvVigilar('page-desp', { segs:['despachos','facturas','mstk','articulos'],
  actualizar: async()=>{
    if(!window._despLoaded) return;
    const l=filtDesps(), selId=(despSelIdx!==null && l[despSelIdx]) ? l[despSelIdx].dep_id : null;
    await sbLoadDesps();
    await sgvConScroll('desp-body', async()=>{
      if(selId){ const i=filtDesps().findIndex(d=>d.dep_id===selId); despSelIdx = i>=0 ? i : null; }
      renderDesp();
    });
  } });
