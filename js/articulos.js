// ═══════════════════════════════════════════════════════════
// ARTÍCULOS — Listado, filtros, ABM
// ═══════════════════════════════════════════════════════════

let artSoloStock = false;
let artSoloFact = false;

// Colores para diferenciar Stock vs Depósito en grilla
const STK_BG  = 'background:rgba(30,58,110,0.12)';   // azul — Stock
const DEP_BG  = 'background:rgba(26,58,42,0.12)';    // verde — Depósito
let artWinStart = 0, artWinEnd = 300;                 // ventana de filas visibles
const ART_PAGE = 300;                                 // cuántas trae por tanda
let _artSeek = false;                                 // hacer seek+scroll en el próximo render (Buscar)
const SEP_STY = 'width:4px;background:rgba(74,127,193,0.4);padding:0;flex-shrink:0'; // separador

// Filtro (achica) y Búsqueda (posiciona) son EXCLUYENTES: escribir en uno limpia el otro
function artOnFiltro(){
  const qb=document.getElementById('art-qb'); if(qb) qb.value='';
  artWinStart=0; artWinEnd=ART_PAGE; _artSeek=false;
  renderArts();
}
function artOnBusq(){
  const q=document.getElementById('art-q'); if(q) q.value='';
  if(typeof SORT_STATE!=='undefined') SORT_STATE['art']={col:null,asc:true};   // forzar orden por código
  artWinStart=0; artWinEnd=ART_PAGE; _artSeek=true;   // el render calcula y posiciona
  renderArts();
  const qb=document.getElementById('art-qb'); if(qb){ qb.value=''; qb.blur(); }   // limpia y suelta el foco (para navegar con flechas)
}
function artClear(id){
  const el=document.getElementById(id); if(el) el.value='';
  artWinStart=0; artWinEnd=ART_PAGE; _artSeek=false;
  renderArts();
}

function filtArts(){
  const q = document.getElementById('art-q').value.toLowerCase();
  // Filtros ACUMULATIVOS: se combinan entre sí y con la búsqueda. La lista que
  // queda es la que sale por impresora y por Excel (Ricardo, Sep 2026).
  const fv = id => (document.getElementById(id)?.value||'').trim();
  const fMarca=fv('af-marca'), fRubro=fv('af-rubro'), fSrub=fv('aflt-srub'), fGrupo=fv('af-grupo');
  artFiltrosCant();
  let list = ARTS.filter(a => {
    const mq = !q || a.ART_COD.toLowerCase().includes(q) || a.ART_DES.toLowerCase().includes(q);
    const ms = !artSoloStock || ((a.ART_STK||0) + (a.ART_STKT||0)) !== 0;
    const mf = !artSoloFact  || ((a.ART_DEPH||0) + (a.ART_DEPT||0)) !== 0;
    const mm = !fMarca || (a.ART_MARCA||'').trim() === fMarca;
    const mr = !fRubro || (a.ART_RUB||'').trim()   === fRubro;
    const mb = !fSrub  || (a.ART_SRUB||'').trim()  === fSrub;
    const mg = !fGrupo || (a.ART_GRUP||'').trim()  === fGrupo;
    return mq && ms && mf && mm && mr && mb && mg;
  });
  const s = SORT_STATE['art'];
  if (s && s.col) {
    list = list.slice().sort((a,b) => {
      const va=a[s.col]||'', vb=b[s.col]||'';
      const r = typeof va==='number' ? va-vb : String(va).localeCompare(String(vb));
      return s.asc ? r : -r;
    });
  } else {
    list = list.slice().sort((a,b) => (a.ART_COD||'').localeCompare(b.ART_COD||''));
  }
  return list;
}

// Los combos de filtro se llenan una vez, con las tablas
function artFillFiltros(){
  const put=(id,k,lbl)=>{
    const sel=document.getElementById(id); if(!sel||sel.options.length>1) return;
    sel.innerHTML=`<option value="">${lbl}</option>`
      + (((typeof TABLAS!=='undefined'&&TABLAS[k])||[]).map(x=>`<option value="${esc(x.CODIGO)}">${esc(x.CODIGO)} — ${esc(x.DETALLE)}</option>`).join(''));
  };
  put('af-marca','MARC','Todas las marcas');
  put('af-rubro','RUBR','Todos los rubros');
  put('aflt-srub','SRUB','Todos los sub-rubros');
  put('af-grupo','GART','Todos los grupos');   // Grupos de ARTÍCULOS (antes usaba Grupos de Compras de clientes)
}

function renderArts(){
  artFillFiltros();
  // Duplicar CREA un artículo: el botón sigue al permiso de ALTA. No se oculta
  // solo porque su id no sigue el patrón btn-<modulo>-<accion> (Ricardo, Oct 2026).
  const _bDup=document.getElementById('btn-art-dup');
  if(_bDup) _bDup.style.display = (typeof puedeh!=='function' || puedeh('art','alta')) ? '' : 'none';
  if (typeof _artsLoaded !== 'undefined' && !_artsLoaded) { ensureArts().then(renderArts); return; }
  const list = filtArts();
  const body = document.getElementById('art-body');
  const cols  = getActiveCols('art');
  // El precio necesita lugar para mostrarse completo (1.699.900,00): mínimo 125px (Dic 2026)
  // La descripción se lleva ~80% del espacio libre (antes 100%) y el 20% restante
  // se reparte entre las demás columnas, que crecen un poco (Ricardo, Dic 2026)
  const _otras = cols.filter(c => (c.width||'1fr').endsWith('px')).length || 1;
  const gridTpl = cols.map(c => {
    let w = c.width || '1fr';
    if (c.field==='ART_PRE' && (parseInt(w)||0) < 125) w = '125px';
    if (w.endsWith('fr')) return `minmax(0,${(0.8*(parseFloat(w)||1)).toFixed(2)}fr)`;
    return `minmax(${w},${(0.2/_otras).toFixed(3)}fr)`;
  }).join(' ');

  const thArt = document.querySelector('.th-art');
  if (thArt) {
    thArt.style.gridTemplateColumns = gridTpl;
    thArt.innerHTML = cols.map(c => {
      let bg = '';
      if (c.field==='ART_STK'||c.field==='ART_STKT')  bg = 'background:#1e3a6e;color:#93b4d8;';
      if (c.field==='ART_DEPH'||c.field==='ART_DEPT')  bg = 'background:#1a3a2a;color:#6ab98a;';
      return `<span class="th-sortable" onclick="toggleSort('art','${c.field}')" style="${bg}${c.align?'text-align:'+c.align:''}">${c.label}${sortArrow('art',c.field)}</span>`;
    }).join('');
  }

  if (!list.length) {
    body.innerHTML = '<div class="empty">🔍 Sin resultados</div>';
    const bArt = document.getElementById('b-art'); if(bArt) bArt.textContent = ARTS.length + ' artículos';
    return;
  }

  // SEEK (solo cuando se dispara Buscar con Enter): posiciona la ventana en la coincidencia
  let scrollToIdx = -1;
  if (_artSeek) {
    const qBusq = (document.getElementById('art-qb')?.value||'').trim();
    if (qBusq) {
      const qU = qBusq.toUpperCase();
      // Buscar SOLO por código: primero por prefijo, si no por coincidencia
      let t = list.findIndex(a => (a.ART_COD||'').toUpperCase().startsWith(qU));
      if (t < 0) t = list.findIndex(a => (a.ART_COD||'').toUpperCase().includes(qU));
      if (t >= 0) { artWinStart = Math.max(0, t-40); artWinEnd = t + ART_PAGE; artSelIdx = ARTS.indexOf(list[t]); scrollToIdx = t; }
      else toast('No se encontró el código "'+qBusq+'"','err');
    }
    _artSeek = false;
  }
  if (artWinEnd > list.length) artWinEnd = list.length;
  if (artWinStart < 0 || artWinStart > artWinEnd) artWinStart = 0;
  window._artList = list; window._artCols = cols; window._artGridTpl = gridTpl;

  const slice = list.slice(artWinStart, artWinEnd);
  body.innerHTML = slice.map(a => artRowHtml(a, cols, gridTpl)).join('');
  const bArt = document.getElementById('b-art'); if(bArt) bArt.textContent = ARTS.length + ' artículos';
  const sc = artScrollEl();
  window._artScrollEl = sc;
  if (sc) sc.onscroll = artOnScroll;   // engancha siempre al elemento actual (no se pierde en re-render)
  if (scrollToIdx >= 0) { const row = body.children[scrollToIdx - artWinStart]; if (row) row.scrollIntoView({ block:'center' }); }
}

// Detecta el contenedor que realmente scrollea (art-body o un ancestro con overflow)
function artScrollEl(){
  let el = document.getElementById('art-body');
  for (let i=0; el && i<6; i++){
    const oy = getComputedStyle(el).overflowY;
    if ((oy==='auto' || oy==='scroll') && el.scrollHeight > el.clientHeight + 4) return el;
    el = el.parentElement;
  }
  return document.getElementById('art-body');
}

// Construye el HTML de UNA fila de la grilla de artículos
function artRowHtml(a, cols, gridTpl){
  const idx = ARTS.indexOf(a);
  const sel = artSelIdx===idx ? 'sel' : '';
  const sH  = a.ART_STK||0,  sT  = a.ART_STKT||0;
  const sDH = a.ART_DEPH||0, sDT = a.ART_DEPT||0;
  return `<div class="tr-art ${sel}" style="grid-template-columns:${gridTpl}" onclick="selArt(${idx})" ondblclick="artDetail(${idx})">` +
    cols.map(c => {
      if(c.field==='ART_COD')   return `<span class="col-cod">${esc(a.ART_COD)}</span>`;
      if(c.field==='ART_DES')   return `<span class="col-des cond" style="font-size:13px" title="${esc(a.ART_DES)}">${esc(a.ART_DES)}</span>`;   // condensada: más lugar para los números
      if(c.field==='ART_RUB')   return `<span style="font-family:var(--mono);font-size:12px;color:var(--t2)">${esc(a.ART_RUB||'')}</span>`;
      if(c.field==='ART_SRUB')  return `<span style="font-family:var(--mono);font-size:12px;color:var(--t3)">${esc(a.ART_SRUB||'')}</span>`;
      // Sólo el precio con el signo de su moneda. El % de IVA NO va en la
      // grilla: partía la celda en varias líneas y no aporta al listado.
      if(c.field==='ART_PRE')   { const mone=(TABLAS['MONE']||[]).find(m=>m.CODIGO===a.ART_MONEDA); const signo=mone?mone.STRING1:'$';
        if(_artPrecios) return `<span class="col-num" style="white-space:nowrap;display:flex;align-items:center;gap:3px;justify-content:flex-end" onclick="event.stopPropagation()" ondblclick="event.stopPropagation()"><span style="color:var(--t3);font-size:11px">${signo}</span><input class="finp art-pre-in" data-idx="${idx}" inputmode="decimal" data-sinfmt value="${fmt(a.ART_PRE)}" style="width:100%;min-width:0;height:24px;padding:1px 4px;text-align:right;font-family:var(--mono);font-size:12px;font-weight:700;color:var(--grn)" onfocus="selArt(${idx});this.select()" onkeydown="artPreKey(event,this)" onchange="artPrecioGrilla(${idx},this)"></span>`;
        return `<span class="col-num" style="color:var(--grn);white-space:nowrap">${signo} ${fmt(a.ART_PRE)}</span>`; }
      if(c.field==='ART_PRE_ANT'){ const mone=(TABLAS['MONE']||[]).find(m=>m.CODIGO===a.ART_MONEDA); const signo=mone?mone.STRING1:'$';
        return a.ART_PRE_ANT==null ? '<span class="col-num" style="color:var(--t3)">—</span>' : `<span class="col-num" style="color:var(--t2);white-space:nowrap">${signo} ${fmt(a.ART_PRE_ANT)}</span>`; }
      if(c.field==='ART_STK')   return `<span class="col-num" style="${STK_BG}">${sH===0?'—':sH}</span>`;
      if(c.field==='ART_STKT')  return `<span class="col-num" style="${STK_BG}">${sT===0?'—':sT}</span>`;
      if(c.field==='ART_DEPH')  return `<span class="col-num" style="${DEP_BG};border-left:3px solid rgba(74,127,193,0.5)">${sDH===0?'—':sDH}</span>`;
      if(c.field==='ART_DEPT')  return `<span class="col-num" style="${DEP_BG}">${sDT===0?'—':sDT}</span>`;
      if(c.field==='ART_ESTU')  return `<span class="col-ctr"><span class="pill ${a.ART_ESTU==='S'?'pi':'pn'}">${a.ART_ESTU||'—'}</span></span>`;
      if(c.field==='ART_ACT')   return `<span class="col-ctr"><span class="pill ${a.ART_ACT==='S'?'ps':'pn'}">${a.ART_ACT||'N'}</span></span>`;
      if(c.field==='ART_GRUP')  return `<span style="font-family:var(--mono);font-size:12px;color:var(--t3)">${esc((a.ART_GRUP||'')+(a.ART_SEX?'-'+a.ART_SEX:''))}</span>`;
      if(c.field==='ART_SEX')   return `<span class="col-sm">${esc(a.ART_SEX||'')}</span>`;
      if(c.field==='ART_MARCA') return `<span class="col-sm">${esc(a.ART_MARCA||'')}</span>`;
      if(c.field==='ART_PROV')  return `<span class="col-sm">${esc(a.ART_PROV||'')}</span>`;
      if(c.field==='CODCASIO')  return `<span class="col-sm">${esc(a.CODCASIO||'')}</span>`;
      if(c.field==='ART_UNIBULTO') return `<span class="col-num">${a.ART_UNIBULTO||''}</span>`;
      if(c.field==='ART_IVA')   return `<span class="col-num">${a.ART_IVA==null?'':a.ART_IVA}</span>`;
      if(c.field==='ART_MONEDA'){ const mone=(TABLAS['MONE']||[]).find(m=>m.CODIGO===a.ART_MONEDA); return `<span class="col-sm">${esc(mone?mone.STRING1:(a.ART_MONEDA||''))}</span>`; }
      if(c.field==='ART_CCOS'||c.field==='ART_CODANT') return `<span class="col-sm">${esc(a[c.field]||'')}</span>`;
      return `<span>${esc(String(a[c.field]||''))}</span>`;
    }).join('') +
  `</div>`;
}

// Scroll incremental: agranda la ventana hacia abajo/arriba trayendo más filas (sin repintar todo)
function artOnScroll(){
  const sc = window._artScrollEl || document.getElementById('art-body');
  const body = document.getElementById('art-body');
  const list = window._artList; if(!sc || !body || !list) return;
  const cols = window._artCols, gridTpl = window._artGridTpl;
  // hacia ABAJO
  if (sc.scrollHeight - sc.scrollTop - sc.clientHeight < 600 && artWinEnd < list.length) {
    const from = artWinEnd; artWinEnd = Math.min(list.length, artWinEnd + ART_PAGE);
    body.insertAdjacentHTML('beforeend', list.slice(from, artWinEnd).map(a => artRowHtml(a, cols, gridTpl)).join(''));
  }
  // hacia ARRIBA (independiente del de abajo)
  if (sc.scrollTop < 600 && artWinStart > 0) {
    const oldH = sc.scrollHeight;
    const to = artWinStart; artWinStart = Math.max(0, artWinStart - ART_PAGE);
    body.insertAdjacentHTML('afterbegin', list.slice(artWinStart, to).map(a => artRowHtml(a, cols, gridTpl)).join(''));
    sc.scrollTop += (sc.scrollHeight - oldH);
  }
}

// ── IVA: opción "Otro…" muestra un campo al lado para tipear el % ──
function afIvaChange(){
  const sel=document.getElementById('af-iva');
  const inp=document.getElementById('af-iva-otro');
  if(!sel||!inp) return;
  if(sel.value==='__otro'){ inp.style.display=''; inp.focus(); inp.select(); }
  else { inp.style.display='none'; }
}
function afIvaVal(){
  const sel=document.getElementById('af-iva');
  if(sel && sel.value==='__otro'){
    return parseFloat((document.getElementById('af-iva-otro')?.value||'').replace(',','.'))||0;
  }
  const v=parseFloat(sel?.value);   // ojo: Exento es 0 y antes volvía 21
  return isNaN(v) ? 21 : v;
}

function togArtStock() {
  artSoloStock = !artSoloStock;
  const btn = document.getElementById('af-stock');
  btn.classList.toggle('on', artSoloStock);
  renderArts();
}
function togArtFact() {
  artSoloFact = !artSoloFact;
  const btn = document.getElementById('af-fact');
  btn.classList.toggle('on', artSoloFact);
  renderArts();
}

function selArt(i) {
  document.querySelector('#art-body .tr-art.sel')?.classList.remove('sel');
  artSelIdx = i;
  sgvBajaSegunUso('btn-art-baja','articulos', ARTS[i]?.ART_COD);
  const list = filtArts();
  const pos = list.findIndex(a => ARTS.indexOf(a) === i);
  if(pos < 0) return;
  // asegurar que la fila esté dentro de la ventana pintada
  if(pos < artWinStart || pos >= artWinEnd){
    artWinStart = Math.max(0, pos - 30);
    artWinEnd = Math.min(list.length, pos + ART_PAGE);
    renderArts();
  }
  const rows = document.querySelectorAll('#art-body .tr-art');
  const domPos = pos - artWinStart;
  if(rows[domPos]) {
    rows[domPos].classList.add('sel');
    document.activeElement?.blur();
  }
}

async function artDetail(idx){
  // Detalle = datos del SERVER (stock y precios que pudo cambiar otro usuario)
  try{
    const r=await sbGet('articulos','art_cod=eq.'+encodeURIComponent(ARTS[idx].ART_COD));
    if(r && r[0]) ARTS[idx]={...ARTS[idx], ...dbToArt(r[0])};
  }catch(e){ console.warn('artDetail fresco',e); }
  const a = ARTS[idx];
  document.getElementById('art-dp-tit').textContent = a.ART_COD + ' — ' + a.ART_DES;
  const sH=a.ART_STK||0, sT=a.ART_STKT||0, sDH=a.ART_DEPH||0, sDT=a.ART_DEPT||0;
  document.getElementById('art-dp-body').innerHTML = [
    ['Código',a.ART_COD],['Rubro',a.ART_RUB||'—'],['Sub-Rubro',a.ART_SRUB||'—'],
    ['Marca',a.ART_MARCA||'—'],['Proveedor',a.ART_PROV||'—'],
    ['Centro de Costos',a.ART_CCOS||'—'],
    ['Precio','$'+fmt(a.ART_PRE)+' (IVA '+(a.ART_IVA!==null&&a.ART_IVA!==undefined?a.ART_IVA:21)+'%)'],
    ['Stock Hatsu',  sH===0?'—':sH],
    ['Stock Tressa', sT===0?'—':sT],
    ['Depósito Hatsu', sDH===0?'—':sDH],
    ['Depósito Tressa',sDT===0?'—':sDT],
    ['Grupo',a.ART_GRUP||'—'],['Sexo',a.ART_SEX||'—'],['Estuche',(()=>{ const x=((typeof TABLAS!=='undefined'&&TABLAS['ESTU'])||[]).find(e=>e.CODIGO===a.ART_ESTU);
     return a.ART_ESTU ? (a.ART_ESTU+(x?' — '+x.DETALLE:'')) : '—'; })()],
    ['Unid. x Bulto',a.ART_UNIBULTO||'—'],
    ['Activo',a.ART_ACT==='S'?'Sí':'No'],['Cód.Casio',a.CODCASIO||'—'],
  ].map(([l,v])=>`<div class="dpi"><span class="dpi-lbl">${l}</span><span class="dpi-val">${esc(String(v))}</span></div>`).join('');
  document.getElementById('art-dp').classList.add('open');
}

function aAlta(){
  clrArtForm();
  document.getElementById('af-cod').disabled = false;
  document.getElementById('art-mtit').textContent = 'Nuevo Artículo';
  setMtag('art-mtag','ALTA','tag-a');
  document.getElementById('ov-art').classList.add('open');
  window._ae = 'A';
}
// Al modificar: el artículo se pide AL SERVER (otro usuario pudo cambiarlo) y se
// RESERVA. Si lo tiene otro, cartel grande y no se abre. Se libera al grabar o
// al cancelar. Mismo bloqueo general que Clientes (Ricardo, Oct 2026).
async function aModif(){
  if(artSelIdx===null){ toast('Seleccioná un artículo','err'); return; }
  const cod = ARTS[artSelIdx].ART_COD;
  const reg = await sgvEditarAbrir('articulos', cod);
  if(!reg) return;
  // Lo que trajo el server es lo real: se refresca también la grilla
  const a = artDesdeFila(reg);
  ARTS[artSelIdx] = a;
  fillArtForm(a);
  document.getElementById('af-cod').disabled = true;
  document.getElementById('art-mtit').textContent = 'Modificar: ' + a.ART_COD;
  setMtag('art-mtag','MODIFICACIÓN','tag-m');
  document.getElementById('ov-art').classList.add('open');
  window._ae = 'M';
  window._artVerEdit = a.ART_UPDATED || null;   // versión que estoy editando
  window._artEditCod = a.ART_COD;               // para liberar la reserva al cerrar
  renderArts();
}
// Fila de la base → objeto que usa la pantalla (art_xxx → ART_XXX)
function artDesdeFila(r){
  const o={};
  for(const k in r){ if(k.startsWith('art_') && !k.startsWith('art_edit')) o[k.toUpperCase()]=r[k]; }
  o.CODCASIO = r.codcasio || null;
  return o;
}
// Libera la reserva (al grabar o cancelar)
function aSalirEdicion(){
  if(window._artEditCod){
    sgvEditarCerrar('articulos', window._artEditCod);
    window._artEditCod=null;
  }
}
function aBaja(){
  if(artSelIdx===null){ toast('Seleccioná un artículo','err'); return; }
  const a = ARTS[artSelIdx];
  confirm2('¿Dar de baja "'+a.ART_COD+'"?','"'+a.ART_DES+'" será eliminado.',()=>{
    const cod = a.ART_COD;
    ARTS.splice(artSelIdx,1); artSelIdx=null; deleteArt(cod); renderArts(); toast('Artículo eliminado','scs');
  });
}
function aDuplicar(){
  // Duplicar CREA un artículo: exige el mismo permiso que el alta
  // (Ricardo, Oct 2026 — antes no lo miraba)
  if(typeof puedeh==='function' && !puedeh('art','alta')){
    toast('No tenés permiso para dar de alta artículos','err'); return;
  }
  if(artSelIdx===null){ toast('Seleccioná un artículo a duplicar','err'); return; }
  const orig = ARTS[artSelIdx];
  fillArtForm(orig);                                   // trae TODOS los datos del artículo
  document.getElementById('af-cod').value = '';        // menos el código
  document.getElementById('af-cod').disabled = false;
  const cc = document.getElementById('af-codcasio'); if(cc) cc.value='';  // y el Cód.Casio (debe ser único)
  ['af-stk','af-stkt','af-deph','af-dept'].forEach(i=>{ const el=document.getElementById(i); if(el) el.value=0; }); // stocks en 0
  document.getElementById('art-mtit').textContent = 'Duplicar de: ' + orig.ART_COD;
  setMtag('art-mtag','DUPLICAR','tag-a');
  document.getElementById('ov-art').classList.add('open');
  window._ae = 'A';                                    // modo alta → valida código y da de alta
  const codEl=document.getElementById('af-cod'); if(codEl) codEl.focus();
}

function fillArtSelects(selMarc, selRub, selSrub, selProv, selMone='P', selCcos='', selGrup='') {
  const opts = (tab, sel) => '<option value="">— Sin —</option>' +
    (TABLAS[tab]||[]).map(r=>`<option value="${r.CODIGO}"${r.CODIGO===sel?' selected':''}>${r.CODIGO} — ${r.DETALLE}</option>`).join('');
  document.getElementById('af-marc').innerHTML = opts('MARC', selMarc);
  document.getElementById('af-rub').innerHTML  = opts('RUBR', selRub);
  document.getElementById('af-srub').innerHTML = opts('SRUB', selSrub);
  const grEl = document.getElementById('af-grup');
  if (grEl) {
    const g = String(selGrup||'').trim().toUpperCase();
    // Si el artículo tiene un grupo que no está en la tabla, se muestra igual para no perderlo
    const falta = g && !(TABLAS['GART']||[]).some(r=>r.CODIGO===g);
    grEl.innerHTML = opts('GART', g) + (falta ? `<option value="${esc(g)}" selected>${esc(g)} — (no está en la tabla)</option>` : '');
  }
  document.getElementById('af-prov').innerHTML = opts('PROV', selProv);
  const ccosEl = document.getElementById('af-ccos');
  if (ccosEl) ccosEl.innerHTML = opts('CCOS', selCcos);
  const moneEl = document.getElementById('af-moneda');
  if (moneEl) moneEl.innerHTML = (TABLAS['MONE']||[]).map(m=>`<option value="${m.CODIGO}"${m.CODIGO===selMone?' selected':''}>${m.STRING1} ${m.DETALLE}</option>`).join('');
}

function clrArtForm(){
  ['af-cod','af-des','af-grup','af-sex','af-estu','af-codcasio','af-ubul'].forEach(i=>{ const el=document.getElementById(i); if(el) el.value=''; });
  const rubSel=document.getElementById('af-rub');
  if(rubSel && !rubSel._estu){ rubSel._estu=true; rubSel.addEventListener('change', artEstucheSync); }
  ['af-pre','af-stk','af-stkt','af-deph','af-dept'].forEach(i=>{ const el=document.getElementById(i); if(el) el.value=0; });
  artMascaraPrecio();
  artEstucheOpts(''); artEstucheSync();
  const ivaEl=document.getElementById('af-iva'); if(ivaEl) ivaEl.value='21';
  const ivaInp=document.getElementById('af-iva-otro'); if(ivaInp){ ivaInp.value=''; ivaInp.style.display='none'; }
  const act = document.getElementById('af-act'); if(act) act.value='S';
  fillArtSelects('','','','','P');
  const tog = document.getElementById('atog-act'); if(tog) tog.classList.add('on');
}

function fillArtForm(a){
  document.getElementById('af-cod').value     = a.ART_COD||'';
  document.getElementById('af-des').value     = a.ART_DES||'';
  document.getElementById('af-pre').value     = a.ART_PRE||0;
  artMascaraPrecio();
  artEstucheSync();
  document.getElementById('af-stk').value     = a.ART_STK||0;
  document.getElementById('af-stkt').value    = a.ART_STKT||0;
  document.getElementById('af-deph').value    = a.ART_DEPH||0;
  document.getElementById('af-dept').value    = a.ART_DEPT||0;
  artEstucheOpts(a.ART_ESTU||'');
  document.getElementById('af-sex').value     = a.ART_SEX||'';
  const cc = document.getElementById('af-codcasio'); if(cc) cc.value = a.CODCASIO||'';
  const ub = document.getElementById('af-ubul'); if(ub) ub.value = a.ART_UNIBULTO||'';
  const actVal = a.ART_ACT||'S';
  const actInp = document.getElementById('af-act');
  const actTog = document.getElementById('atog-act');
  if(actInp) actInp.value = actVal;
  if(actTog) actTog.classList.toggle('on', actVal==='S');
  fillArtSelects(a.ART_MARCA, a.ART_RUB, a.ART_SRUB, a.ART_PROV, a.ART_MONEDA||'P', a.ART_CCOS||'', a.ART_GRUP||'');
  const ivaEl=document.getElementById('af-iva');
  const ivaInp=document.getElementById('af-iva-otro');
  if(ivaEl){
    const v=(a.ART_IVA!==null&&a.ART_IVA!==undefined)?String(a.ART_IVA):'21';
    const esFija=[...ivaEl.options].some(o=>o.value===v && o.value!=='__otro');
    if(esFija){ ivaEl.value=v; if(ivaInp){ ivaInp.value=''; ivaInp.style.display='none'; } }
    else { ivaEl.value='__otro'; if(ivaInp){ ivaInp.value=v; ivaInp.style.display=''; } }
  }
}

async function saveArt(){
  const cod = document.getElementById('af-cod').value.trim().toUpperCase();
  const des = document.getElementById('af-des').value.trim().toUpperCase();
  if(!cod||!des){ toast('Código y descripción son obligatorios','err'); return; }
  const d = {
    ART_COD:   cod,
    ART_DES:   des,
    ART_RUB:   document.getElementById('af-rub').value,
    ART_SRUB:  document.getElementById('af-srub')?.value||null,
    ART_MARCA: document.getElementById('af-marc').value,
    ART_CCOS:  document.getElementById('af-ccos')?.value||null,
    ART_PRE:   artPrecioNum(document.getElementById('af-pre').value),
    ART_STK:   parseInt(document.getElementById('af-stk').value)||0,
    ART_STKT:  parseInt(document.getElementById('af-stkt').value)||0,
    ART_DEPH:  parseInt(document.getElementById('af-deph').value)||0,
    ART_DEPT:  parseInt(document.getElementById('af-dept').value)||0,
    ART_ACT:   document.getElementById('af-act').value||'S',
    ART_ESTU:  document.getElementById('af-estu').value,
    ART_GRUP:  document.getElementById('af-grup').value.trim().toUpperCase(),
    ART_SEX:   document.getElementById('af-sex').value.trim().toUpperCase(),
    ART_PROV:  document.getElementById('af-prov').value,
    ART_MONEDA:document.getElementById('af-moneda')?.value||'P',
    ART_IVA:   afIvaVal(),
    ART_UNIBULTO: parseInt(document.getElementById('af-ubul')?.value)||null,
    CODCASIO:  document.getElementById('af-codcasio')?.value.trim()||null,
  };
  if(window._ae==='A' && ARTS.find(a=>a.ART_COD===cod)){ toast('Código ya existe','err'); return; }
  // El SERVER es la verdad: espero su OK antes de tocar memoria/cerrar.
  let res;
  try {
    res = await sbSaveArt(d, window._ae, window._ae==='M' ? (window._artVerEdit||null) : null);
  } catch(e){
    // Conflicto de edición concurrente u otro rechazo → NO piso memoria ni cierro
    toast(e.message||'No se pudo guardar','err');
    return;
  }
  if(res && res.art_updated) d.ART_UPDATED = res.art_updated;   // guardo la versión nueva
  if(window._ae==='A'){
    ARTS.unshift(d); artSelIdx=0; toast('Artículo dado de alta','scs');
  } else {
    ARTS[artSelIdx]=d; toast('Artículo modificado','scs');
  }
  aSalirEdicion();
  closeOv('ov-art'); renderArts();
}

function printArt(){
  const list = filtArts();
  const rows = list.map(a=>`<tr>
    <td style="font-family:monospace;color:#4f8ef7">${esc(a.ART_COD)}</td>
    <td>${esc(a.ART_DES||'')}</td>
    <td>${esc(a.ART_RUB||'')}</td>
    <td style="text-align:right">$${fmt(a.ART_PRE)}</td>
    <td style="text-align:right">${a.ART_STK||0}</td>
    <td style="text-align:right">${a.ART_STKT||0}</td>
    <td style="text-align:right">${a.ART_DEPH||0}</td>
    <td style="text-align:right">${a.ART_DEPT||0}</td>
  </tr>`).join('');
  openPrint('📦 Listado de Artículos',`<table><thead><tr>
    <th>CÓDIGO</th><th>DESCRIPCIÓN</th><th>RUBRO</th><th>PRECIO</th>
    <th>STK HAT</th><th>STK TRE</th><th>DEP HAT</th><th>DEP TRE</th>
  </tr></thead><tbody>${rows}</tbody></table>`,list.length);
}

// ── EXCEL ─────────────────────────────────────────────────
// Sale EXACTAMENTE la lista que se está viendo, con los filtros aplicados
async function excelArt(){
  const list = filtArts();
  if(!list.length){ toast('No hay artículos para exportar','err'); return; }
  if(!window.ExcelJS){
    try{ await new Promise((res,rej)=>{ const s=document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
    catch(e){ toast(e.message,'err'); return; }
  }
  const des=(k,c)=>{ const x=((typeof TABLAS!=='undefined'&&TABLAS[k])||[]).find(t=>t.CODIGO===c); return x?x.DETALLE:''; };
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Artículos');
  ws.columns=[{width:16},{width:40},{width:12},{width:20},{width:10},{width:12},{width:10},{width:10},
              {width:14},{width:11},{width:11},{width:11},{width:11}];
  ws.addRow(['Listado de Artículos']).font={bold:true,size:13};
  const fv=id=>{ const e=document.getElementById(id); return e&&e.value ? (e.selectedOptions?.[0]?.textContent||e.value) : ''; };
  const filtros=[fv('af-marca'),fv('af-rubro'),fv('aflt-srub'),fv('af-grupo'),
                 (typeof artSoloStock!=='undefined'&&artSoloStock)?'Con stock':'',
                 (typeof artSoloFact!=='undefined'&&artSoloFact)?'Con stock p/facturar':'',
                 (document.getElementById('art-q')?.value||'')].filter(Boolean);
  ws.addRow([filtros.length?('Filtros: '+filtros.join(' · ')):'Sin filtros'+''])
    .font={italic:true,color:{argb:'FF666666'}};
  ws.addRow([`${list.length} artículo(s)`]).font={italic:true,color:{argb:'FF666666'}};
  ws.addRow([]);
  // Centro de costos después del Sub-rubro (Ricardo, 28/12/2026)
  const hr=ws.addRow(['Código','Descripción','Marca','Rubro','Sub-rubro','C. Costos','Grupo','Moneda',
                      'Precio','Stk Hatsu','Stk Tressa','Dep Hatsu','Dep Tressa']);
  hr.eachCell(c=>{ c.font={bold:true}; c.border={bottom:{style:'thin'}}; });
  list.forEach(a=>{
    const r=ws.addRow([a.ART_COD||'', a.ART_DES||'', des('MARC',a.ART_MARCA)||a.ART_MARCA||'',
      des('RUBR',a.ART_RUB)||a.ART_RUB||'', a.ART_SRUB||'', a.ART_CCOS||'', a.ART_GRUP||'', a.ART_MONEDA||'P',
      Number(a.ART_PRE)||0, Number(a.ART_STK)||0, Number(a.ART_STKT)||0,
      Number(a.ART_DEPH)||0, Number(a.ART_DEPT)||0]);
    r.getCell(9).numFmt='#,##0.00';
    [10,11,12,13].forEach(i=>{ r.getCell(i).numFmt='#,##0'; });
  });
  ws.views=[{state:'frozen', ySplit:5}];
  // Filtro en TODAS las columnas, de la fila de títulos hasta la última
  ws.autoFilter={ from:{row:5,column:1}, to:{row:5+list.length,column:13} };
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await sgvXlsBuffer(wb);   // filtros también en OpenOffice
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Articulos_${new Date().toISOString().substring(0,10)}.xlsx`;
  a.click(); URL.revokeObjectURL(a.href);
  toast(`${list.length} artículo(s) exportados`,'scs');
}

// ── Navegación por teclado ────────────────────────────────
document.addEventListener('keydown', e => {
  // Solo cuando no hay modal abierto ni input activo
  if(document.querySelector('.ov.open')) return;
  if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)) return;

  const page = document.getElementById('page-art');
  if(!page?.classList.contains('active')) return;

  const list = filtArts();
  if(!list.length) return;
  let idx = artSelIdx;
  const cur = idx !== null ? list.findIndex(a => ARTS.indexOf(a) === idx) : -1;

  let next = cur;
  if(e.key==='ArrowDown')  { e.preventDefault(); next = Math.min(cur+1, list.length-1); }
  if(e.key==='ArrowUp')    { e.preventDefault(); next = Math.max(cur-1, 0); }
  if(e.key==='PageDown')   { e.preventDefault(); next = Math.min(cur+10, list.length-1); }
  if(e.key==='PageUp')     { e.preventDefault(); next = Math.max(cur-10, 0); }
  if(e.key==='Home')       { e.preventDefault(); next = 0; }
  if(e.key==='End')        { e.preventDefault(); next = list.length-1; }
  if(e.key==='Enter')      { e.preventDefault(); if(idx!==null) artDetail(idx); return; }
  if(e.key==='F2')         { e.preventDefault(); aModif(); return; }

  if(next !== cur && next >= 0) {
    const newIdx = ARTS.indexOf(list[next]);
    artSelIdx = newIdx;
    // Si la fila destino quedó fuera de la ventana pintada, la expando y re-pinto
    if(next < artWinStart || next >= artWinEnd){
      artWinStart = Math.max(0, next - 30);
      artWinEnd = Math.min(list.length, next + ART_PAGE);
      renderArts();
    } else {
      document.querySelector('#art-body .tr-art.sel')?.classList.remove('sel');
    }
    const rows = document.querySelectorAll('#art-body .tr-art');
    const domPos = next - artWinStart;
    if(rows[domPos]) { rows[domPos].classList.add('sel'); rows[domPos].scrollIntoView({block:'nearest'}); }
  }
});
function exportArt() {
  const list = filtArts();
  const headers = ['Código','Descripción','Rubro','Sub-Rubro','Marca','Proveedor','Moneda','Precio','IVA%','Stk Hatsu','Stk Tressa','Dep Hatsu','Dep Tressa','Estuche','Activo','Grupo','Cód.Casio'];
  const rows = list.map(a => [
    a.ART_COD, a.ART_DES, a.ART_RUB||'', a.ART_SRUB||'', a.ART_MARCA||'', a.ART_PROV||'',
    a.ART_MONEDA||'P', a.ART_PRE||0, a.ART_IVA||21,
    a.ART_STK||0, a.ART_STKT||0, a.ART_DEPH||0, a.ART_DEPT||0,
    a.ART_ESTU||'', a.ART_ACT||'S', a.ART_GRUP||'', a.CODCASIO||''
  ]);
  exportToXls('Articulos', headers, rows);
}


// ── MÁSCARA DEL PRECIO ────────────────────────────────────
// El campo muestra el signo de la moneda y separador de miles. Al entrar se
// deja el número pelado para poder editarlo sin pelear con los puntos, y al
// salir se vuelve a formatear.

// Texto con formato → número. OJO: `parseFloat` NO sirve acá, con
// "1.049.900,00" devuelve 1.
function artPrecioNum(v){
  return sgvParseNum(v);
}
function artPrecioFmt(v){
  if(v==='' || v==null) return '';
  const n = artPrecioNum(v);
  return n.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
}
// Signo de la moneda elegida en el formulario
function artPrecioSimbolo(){
  const cod = document.getElementById('af-moneda')?.value || 'P';
  const m = ((typeof TABLAS!=='undefined' && TABLAS['MONE'])||[]).find(x=>x.CODIGO===cod);
  return m ? (m.STRING1||'$') : '$';
}

// ── ESTUCHE ──────────────────────────────────────────────
// El estuche sale de la tabla ESTUCHES y sólo se usa en el rubro TREP: en los
// demás rubros el campo ni se muestra (Ricardo, Sep 2026).
// Dic 2026: RECA/TREP/IMPA/KVN pasan a ser RELOJ → el estuche va en RELOJ (TREP queda por los datos viejos)
const ART_RUBRO_ESTUCHE = ['RELOJ', 'TREP'];

function artEstucheOpts(sel){
  const e=document.getElementById('af-estu'); if(!e) return;
  e.innerHTML='<option value="">— sin estuche —</option>'
    + ((typeof TABLAS!=='undefined' && TABLAS['ESTU'])||[])
      .map(x=>`<option value="${esc(x.CODIGO)}"${x.CODIGO===sel?' selected':''}>${esc(x.CODIGO)} — ${esc(x.DETALLE)}</option>`).join('');
  if(sel) e.value=sel;
}

// Se muestra u oculta según el rubro elegido
function artEstucheSync(){
  const rub=(document.getElementById('af-rub')?.value||'').trim().toUpperCase();
  const g=document.getElementById('af-estu-grp');
  const es = ART_RUBRO_ESTUCHE.includes(String(rub||'').trim().toUpperCase());
  if(g) g.style.display = es ? '' : 'none';
  if(!es){ const e=document.getElementById('af-estu'); if(e) e.value=''; }
}

function artMascaraPrecio(){
  const inp = document.getElementById('af-pre');
  if(!inp) return;
  // El campo pasa a texto para poder mostrar los puntos; el guardado lo limpia
  // con artPrecioNum().
  inp.type = 'text';
  inp.style.fontFamily = 'var(--mono)';
  inp.style.textAlign  = 'right';

  const box = inp.parentElement;
  if(box && getComputedStyle(box).position === 'static') box.style.position = 'relative';

  let sim = document.getElementById('af-pre-sim');
  if(!sim && box){
    sim = document.createElement('span');
    sim.id = 'af-pre-sim';
    sim.style.cssText = 'position:absolute;left:10px;top:50%;transform:translateY(-50%);'
                      + 'color:var(--t3);font-family:var(--mono);pointer-events:none;font-size:13px';
    box.appendChild(sim);
  }
  const refrescarSigno = ()=>{
    if(!sim) return;
    sim.textContent = artPrecioSimbolo();
    inp.style.paddingLeft = (14 + sim.offsetWidth) + 'px';
  };
  refrescarSigno();

  if(!inp._mascara){
    inp._mascara = true;
    inp.addEventListener('focus', function(){
      this.value = artPrecioNum(this.value) || '';
      this.select();
    });
    inp.addEventListener('blur', function(){
      if(this.value !== '') this.value = artPrecioFmt(this.value);
    });
    const mon = document.getElementById('af-moneda');
    if(mon) mon.addEventListener('change', refrescarSigno);
  }
  if(inp.value !== '') inp.value = artPrecioFmt(inp.value);
}

// Botón "Filtros ▾": muestra cuántos hay puestos y se pinta si hay alguno
function artFiltrosCant(){
  const n=['af-marca','af-rubro','aflt-srub','af-grupo'].filter(id=>document.getElementById(id)?.value).length;
  const b=document.getElementById('af-btn'); if(!b) return;
  b.textContent = n ? `🔽 Filtros (${n}) ▾` : '🔽 Filtros ▾';
  b.classList.toggle('tb-act', !!n);
}
function artLimpiarFiltros(){
  ['af-marca','af-rubro','aflt-srub','af-grupo'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
  artOnFiltro();
}

// ── Se actualiza sola (regla general): si cambió el maestro se recarga entero;
//    si sólo se movió stock (ventas, despachos, movimientos), sólo los stocks ──
sgvVigilar('page-art', { segs:['articulos','facturas','despachos','mstk'],
  actualizar: async(camb)=>{
    if(typeof _artsLoaded!=='undefined' && !_artsLoaded) return;
    if(camb.includes('articulos')){ const r=await apiGet('/articulos'); if(r && r.articulos) ARTS=r.articulos; }
    else if(typeof nfStockFresco==='function') await nfStockFresco(true);
    await sgvConScroll('art-body', async()=>{ renderArts(); });
  } });


/* ===========================================================================
   💲 PRECIOS EN LA GRILLA (Ricardo, Dic 2026)
   Sólo para quien puede MODIFICAR artículos. Con el botón prendido, la columna
   Precio se vuelve editable: se cambia, Enter (o salir del campo) y se graba
   en el server; Enter baja al precio del renglón siguiente; Esc vuelve al
   valor anterior. Se graba SÓLO el precio (POST /articulos/precio).
   =========================================================================== */
let _artPrecios=false;
function artModoPrecios(){
  if(typeof puedeh==='function' && !puedeh('art','modif')){ toast('No tenés permiso para modificar precios','err'); return; }
  _artPrecios=!_artPrecios;
  const b=document.getElementById('btn-art-precios');
  if(b){ b.classList.toggle('pri', _artPrecios); b.textContent=_artPrecios?'💲 Precios ✓ (terminar)':'💲 Precios'; }
  renderArts();
  if(_artPrecios){
    toast('Modo precios: cambiá el precio y Enter. Enter baja al siguiente, Esc deshace.','scs');
    setTimeout(()=>{ (document.querySelector(`#art-body .art-pre-in[data-idx="${artSelIdx}"]`)||document.querySelector('#art-body .art-pre-in'))?.focus(); },50);
  }
}
function artPreKey(e, inp){
  if(e.key==='Escape'){ e.preventDefault(); const a=ARTS[+inp.dataset.idx]; inp.value=fmt(a?.ART_PRE||0); inp.blur(); return; }
  if(e.key==='Enter' || e.key==='ArrowDown' || e.key==='ArrowUp'){
    e.preventDefault(); e.stopPropagation();
    const todos=[...document.querySelectorAll('#art-body .art-pre-in')], k=todos.indexOf(inp);
    const sig=todos[k+(e.key==='ArrowUp'?-1:1)];
    inp.dispatchEvent(new Event('change'));
    if(sig){ sig.focus(); sig.scrollIntoView({block:'nearest'}); }
  }
}
async function artPrecioGrilla(idx, inp){
  const a=ARTS[idx]; if(!a) return;
  const nuevo=sgvParseNum(inp.value), viejo=Number(a.ART_PRE)||0;
  if(!(nuevo>=0)){ inp.value=fmt(viejo); toast('Precio no válido','err'); return; }
  if(Math.abs(nuevo-viejo)<0.005){ inp.value=fmt(viejo); return; }
  inp.disabled=true; inp.style.opacity='.6';
  try{
    const r=await apiPost('/articulos/precio',{ cod:a.ART_COD, precio:nuevo });
    if(!r || r.ok===false) throw new Error((r&&r.error)||'No se pudo grabar');
    a.ART_PRE=r.precio;
    inp.value=fmt(r.precio);
    inp.style.background='#dcfce7'; setTimeout(()=>{ inp.style.background=''; },900);
  }catch(e){ inp.value=fmt(viejo); toast(`${a.ART_COD}: ${e.message}`,'err'); }
  finally{ inp.disabled=false; inp.style.opacity=''; }
}


/* ── ⏪ PASAR A LISTA ANTERIOR (Ricardo, Dic 2026) ──
   Copia el precio ACTUAL a la LISTA ANTERIOR, de una marca o de todas, en el
   server. Pide confirmación. Sólo quien puede modificar artículos. */
function artPasarListaAnterior(){
  if(typeof puedeh==='function' && !puedeh('art','modif')){ toast('No tenés permiso','err'); return; }
  document.getElementById('art-pl-ov')?.remove();
  const marcas=[...new Set((ARTS||[]).map(a=>String(a.ART_MARCA||'').trim()).filter(Boolean))].sort();
  const ov=document.createElement('div'); ov.id='art-pl-ov';
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9000;display:flex;align-items:center;justify-content:center;padding:20px';
  ov.innerHTML=`<div style="background:var(--s1);border-radius:12px;width:100%;max-width:430px;box-shadow:0 12px 40px rgba(0,0,0,.35);overflow:hidden">
    <div style="background:var(--acc);color:#fff;padding:12px 18px;font-weight:600">⏪ Pasar a Lista Anterior</div>
    <div style="padding:16px 18px;display:flex;flex-direction:column;gap:10px">
      <div style="font-size:13px;color:var(--t2)">Copia el <b>precio actual</b> de cada artículo a la <b>Lista Anterior</b>. Lo que hoy hay en la Lista Anterior se reemplaza.</div>
      <div><div style="font-size:11px;color:var(--t2);margin-bottom:4px">Marca</div>
        <select id="art-pl-marca" class="finp" style="width:100%"><option value="">Todas las marcas</option>${marcas.map(m=>`<option value="${esc(m)}">${esc((TABLAS['MARC']||[]).find(x=>x.CODIGO===m)?.DETALLE||m)} (${esc(m)})</option>`).join('')}</select></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;padding:0 18px 16px">
      <button class="btn" onclick="document.getElementById('art-pl-ov').remove()">Cancelar</button>
      <button class="btn pri" id="art-pl-ok">⏪ Pasar</button>
    </div></div>`;
  document.body.appendChild(ov);
  ov.querySelector('#art-pl-ok').onclick=async()=>{
    const sel=document.getElementById('art-pl-marca'), marca=sel.value, txt=sel.selectedOptions[0].text;
    const n=(ARTS||[]).filter(a=>!marca || String(a.ART_MARCA||'').trim()===marca).length;
    if(!confirm(`¿Pasar a Lista Anterior los precios de ${marca?txt:'TODAS las marcas'}?\n\nSon ${n} artículo(s). Lo que hoy tiene la Lista Anterior se reemplaza.`)) return;
    try{
      const r=await apiPost('/articulos/pasar-lista',{ marca });
      if(!r || r.ok===false) throw new Error((r&&r.error)||'No se pudo');
      (ARTS||[]).forEach(a=>{ if(!marca || String(a.ART_MARCA||'').trim()===marca) a.ART_PRE_ANT=a.ART_PRE; });
      ov.remove(); renderArts();
      toast(`Listo: ${r.cantidad} artículo(s) pasados a Lista Anterior`,'scs');
    }catch(e){ toast('Error: '+e.message,'err'); }
  };
}
