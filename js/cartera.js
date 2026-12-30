// ═══════════════════════════════════════════════════════════
// CARTERA DE VALORES (cheques)
// ═══════════════════════════════════════════════════════════

let CHEQUES = [];
let cheqSelIdx = null;
let cheqFiltEstado = 'cartera';  // arranca en "En cartera" (Ricardo, Oct 2026)
let cheqFiltFisico = 'todos';     // todos | fisico | echeq
let cheqFiltDesde = '';           // filtro rango de fechas (fecha del cheque)
let cheqFiltHasta = '';
let selectedCheqIds = new Set();
let _cheqOrig = null;

const CHEQ_ESTADOS = {
  'cartera':    'En cartera',
  'depositado': 'Depositado',
  'entregado':  'Entregado a proveedor',
  'rechazado':  'Rechazado',
  'devuelto':   'Devuelto al cliente'
};

const CART_SEL_W = '64px';   // ancho de la columna de selección

// La cartera junta TODOS los cheques recibidos con los años, así que la
// búsqueda se hace EN EL SERVER y acá sólo se dibuja. Se trae una página y,
// aparte, los totales de todo lo que cumple el filtro (Ricardo, Oct 2026).
let _cartTotales = null, _cartHayMas = false, _cartLimite = 1000;

async function sbLoadCheques(){
  try {
    // Orden original: fecha del cheque ascendente (Ricardo, Oct 2026)
    const qs=['limite='+_cartLimite,'orden=fecha+'];
    if(typeof cheqFiltEstado!=='undefined' && cheqFiltEstado && cheqFiltEstado!=='todos') qs.push('estado='+encodeURIComponent(cheqFiltEstado));
    // En "Todos" no se suman cantidad ni importe: sería el histórico completo
    else qs.push('sinTotales=1');
    const d=(document.getElementById('cart-desde')?.value||'').trim();
    const h=(document.getElementById('cart-hasta')?.value||'').trim();
    if(d) qs.push('desde='+d);
    if(h) qs.push('hasta='+h);
    const r = await apiGet('/cheques/buscar?'+qs.join('&'));
    if(r && r.ok){
      CHEQUES = r.cheques||[];
      _cartTotales = r.totales||null;
      _cartHayMas = !!r.hayMas;
    } else { CHEQUES=[]; _cartTotales=null; _cartHayMas=false; }
  }
  catch(e){ console.error('sbLoadCheques:', e); CHEQUES=[]; _cartTotales=null; _cartHayMas=false; }
  // El talonario del recibo viene con cada cheque desde el server: ya no hace
  // falta bajar todos los recibos (era lo que demoraba la entrada, Oct 2026)
  _cartCargada = true;
}
let _cartCargada = false;

function cheqEstadoLabel(e){ return CHEQ_ESTADOS[e] || e || 'En cartera'; }
function cheqEstadoColor(e){
  switch(e){
    case 'depositado': return 'var(--grn)';
    case 'entregado':  return 'var(--acc)';
    case 'rechazado':  return 'var(--red)';
    case 'devuelto':   return 'var(--t3)';
    default:           return 'var(--txt)';
  }
}
function cheqFisLabel(c){ return c.fisico ? 'Cheque' : 'ECheq'; }

async function cheqSetFiltEstado(e){
  cheqFiltEstado=e; cheqSelIdx=null;
  await sbLoadCheques();      // el estado lo filtra el server
  renderCart();
}
function cheqSetFiltFisico(f){ cheqFiltFisico=f; cheqSelIdx=null; renderCart(); }

function getCheqRows(){
  const q=(document.getElementById('cart-q')?.value||'').toLowerCase();
  let list=(CHEQUES||[]).slice();
  if(cheqFiltEstado!=='todos') list=list.filter(c=>(c.estado||'cartera')===cheqFiltEstado);
  if(cheqFiltFisico==='fisico') list=list.filter(c=>!!c.fisico);
  else if(cheqFiltFisico==='echeq') list=list.filter(c=>!c.fisico);
  if(cheqFiltDesde) list=list.filter(c=>(c.fecha||'').substring(0,10) >= cheqFiltDesde);
  if(cheqFiltHasta) list=list.filter(c=>(c.fecha||'').substring(0,10) <= cheqFiltHasta);
  if(q) list=list.filter(c=>{
    const cli=sgvCli(c.cliente);
    return String(c.numero||'').includes(q) ||
      (c.cliente||'').toLowerCase().includes(q) ||
      (cli && (cli.CLI_RAZON||'').toLowerCase().includes(q)) ||
      String(c.recibo_numero||'').includes(q);
  });
  const s=(typeof SORT_STATE!=='undefined' && SORT_STATE.cart) ? SORT_STATE.cart : {col:null,asc:true};
  if(s.col){
    const razon=c=>{ const k=sgvCli(c.cliente); return (k?k.CLI_RAZON:c.cliente)||''; };
    list=list.slice().sort((a,b)=>{
      let va,vb;
      switch(s.col){
        case 'CHQ_FEC': va=a.fecha||''; vb=b.fecha||''; break;
        case 'CHQ_NUM': va=a.numero||''; vb=b.numero||''; break;
        case 'CHQ_IMP': va=a.importe||0; vb=b.importe||0; break;
        case 'CHQ_CLI': va=razon(a); vb=razon(b); break;
        case 'CHQ_EMP': va=a.empresa||''; vb=b.empresa||''; break;
        case 'CHQ_FIS': va=a.fisico?1:0; vb=b.fisico?1:0; break;
        case 'CHQ_PROP':va=a.propio?1:0; vb=b.propio?1:0; break;
        case 'CHQ_REC': va=a.recibo_numero||0; vb=b.recibo_numero||0; break;
        case 'CHQ_EST': va=cheqEstadoLabel(a.estado); vb=cheqEstadoLabel(b.estado); break;
        case 'CHQ_FSAL':va=a.fecha_salida||''; vb=b.fecha_salida||''; break;
        case 'CHQ_OBS': va=a.observaciones||''; vb=b.observaciones||''; break;
        default: va=''; vb='';
      }
      const r=(typeof va==='number'&&typeof vb==='number')?(va-vb):String(va).localeCompare(String(vb));
      // A igual valor, por importe de menor a mayor (orden inicial: fecha + importe, Ricardo 30/12/2026)
      if(r===0 && s.col!=='CHQ_IMP') return (a.importe||0)-(b.importe||0);
      return s.asc?r:-r;
    });
  }
  return list;
}

// Buscador por importe: Enter ordena la grilla por importe, se posiciona
// en el cheque de importe más cercano y blanquea el campo.
function cheqBuscarImporte(){
  const inp=document.getElementById('cart-imp'); if(!inp) return;
  let t=(inp.value||'').trim().replace(/[$\s]/g,'');
  inp.value='';
  if(!t) return;
  if(t.includes(',')) t=t.replace(/\./g,'').replace(',','.');
  else if((t.match(/\./g)||[]).length>1) t=t.replace(/\./g,'');
  const v=parseFloat(t);
  if(isNaN(v)){ toast('Importe no válido','err'); return; }
  SORT_STATE.cart={col:'CHQ_IMP',asc:true};
  const list=getCheqRows();
  if(!list.length){ renderCart(); return; }
  let best=0, dif=Infinity;
  list.forEach((c,i)=>{ const d=Math.abs((c.importe||0)-v); if(d<dif){ dif=d; best=i; } });
  cheqSelIdx=best;
  renderCart();
  document.getElementById('cart-body')?.querySelector(`[data-idx="${best}"]`)?.scrollIntoView({block:'center'});
}

function renderCart(){
  const body=document.getElementById('cart-body'); if(!body) return;
  // Sólo se traen los cheques del filtro (no todos los recibos con sus renglones)
  if (!_cartCargada) {
    body.innerHTML='<div class="empty">⏳ Cargando cartera…</div>';
    _cartCargada = true;
    sbLoadCheques().then(renderCart);
    return;
  }
  const list=getCheqRows();

  // filtros activos (resaltado)
  document.querySelectorAll('#cart-filtros .fbtn').forEach(b=>{
    const on=b.dataset.est===cheqFiltEstado; b.style.background=on?'var(--acc)':''; b.style.color=on?'#fff':'';
  });
  document.querySelectorAll('#cart-filtros-fis .fbtn').forEach(b=>{
    const on=b.dataset.fis===cheqFiltFisico; b.style.background=on?'var(--acc)':''; b.style.color=on?'#fff':'';
  });

  // Totales: si el buscador del navegador no está filtrando, se muestran los
  // del SERVER, que son de TODO lo que cumple el filtro y no sólo de la página
  const buscando = !!(document.getElementById('cart-q')?.value||'').trim();
  // Cheques / ECheq (Ricardo, 28/12/2026): el total tiene que ser SÓLO de lo filtrado.
  // Si está toda la lista en pantalla se suma lo que se ve; si no, los parciales del server.
  const usaServer = !buscando && _cartTotales && (_cartHayMas || cheqFiltFisico==='todos');
  let tot, cnt;
  if (usaServer && cheqFiltFisico==='fisico' && _cartTotales.cantFisicos!=null){ tot=_cartTotales.fisicos; cnt=_cartTotales.cantFisicos; }
  else if (usaServer && cheqFiltFisico==='echeq' && _cartTotales.cantEcheq!=null){ tot=_cartTotales.echeq; cnt=_cartTotales.cantEcheq; }
  else if (usaServer && cheqFiltFisico==='todos'){ tot=_cartTotales.importe; cnt=_cartTotales.cantidad; }
  else { tot=list.reduce((s,c)=>s+(c.importe||0),0); cnt=list.length; }
  const sinTot = cheqFiltEstado==='todos' && !buscando;   // "Todos": no se suma el histórico
  const totEl=document.getElementById('cart-total'); if(totEl) totEl.textContent=sinTot?'—':reciFmt(tot);
  const cntEl=document.getElementById('cart-count'); if(cntEl) cntEl.textContent=sinTot?'—':cnt;

  const cols=(typeof getActiveCols==='function')?getActiveCols('cart'):[];
  // La columna para seleccionar va a la derecha del importe (Ricardo, 30/12/2026)
  const _iSel = (()=>{ const k=cols.findIndex(c=>c.field==='CHQ_IMP'); return k<0?cols.length:k+1; })();
  const _conSel = (arr, sel) => [...arr.slice(0,_iSel), sel, ...arr.slice(_iSel)];
  const gridTpl=_conSel(cols.map(c=>c.width||'1fr'), CART_SEL_W).join(' ');
  const allSel = list.length>0 && list.every(c=>selectedCheqIds.has(c.id));
  const thead=document.getElementById('cart-thead');
  if(thead){
    thead.style.gridTemplateColumns=gridTpl;
    thead.innerHTML=_conSel(cols.map(c=>`<span class="th-sortable" onclick="toggleSort('cart','${c.field}')" style="white-space:nowrap;overflow:hidden;${c.align?'text-align:'+c.align:''}${c.field==='CHQ_IMP'?';padding-right:4px':''}">${c.label}${(typeof sortArrow==='function')?sortArrow('cart',c.field):''}</span>`),
      `<span style="text-align:center"><input type="checkbox" id="cart-selall" ${allSel?'checked':''} onclick="cheqToggleAll(this.checked)" title="Seleccionar todos" style="accent-color:var(--acc);cursor:pointer"></span>`).join('');
  }

  if(!list.length){ body.innerHTML='<div class="empty">🔍 Sin cheques</div>'; cheqUpdateSel(); cheqInstallNav(); return; }
  const aviso = _cartHayMas
    ? `<div style="padding:10px;text-align:center;font-size:12px;color:var(--t2);background:var(--s2)">
         Se muestran los primeros ${CHEQUES.length}. 
         <button class="btn" style="padding:2px 10px;font-size:12px;margin-left:6px" onclick="cheqMas()">Traer más</button>
       </div>` : '';
  // Índice de clientes (antes se recorría la lista entera por cada cheque)
  const _cliM=new Map((CLIS||[]).map(k=>[(k.CLI_CODIGO||'').trim(), k]));
  body.innerHTML=aviso+list.map((c,i)=>{
    const sel=cheqSelIdx===i?'sel':'';
    const cli=_cliM.get((c.cliente||'').trim());
    const fec=c.fecha?_cartFecha(c.fecha):'—';
    const fsal=_cartFecha(c.fecha_salida);
    const emp=c.empresa==='H'?'Hatsu':(c.empresa==='T'?'Tressa':(c.empresa||''));
    const checked=selectedCheqIds.has(c.id)?'checked':'';
    const cell=f=>{
      switch(f){
        case 'CHQ_FEC':  return `<span class="col-sm" style="color:var(--t2)">${fec}</span>`;
        case 'CHQ_NUM':  return `<span class="col-cod" style="font-family:var(--mono)">${esc(_cartCheque(c))}</span>`;
        case 'CHQ_IMP':  return `<span class="col-num" style="text-align:right;font-family:var(--mono);font-size:13px;font-weight:600;padding-right:4px;white-space:nowrap">${reciFmt(c.importe||0)}</span>`;
        case 'CHQ_CLI':  return `<span class="col-des" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.cliente||'')}${cli?' — '+esc(cli.CLI_RAZON):''}</span>`;
        case 'CHQ_EMP':  return `<span class="col-sm">${esc(emp)}</span>`;
        case 'CHQ_FIS':  return `<span class="col-sm" style="color:${c.fisico?'var(--txt)':'var(--acc)'}">${cheqFisLabel(c)}</span>`;
        case 'CHQ_PROP': return `<span class="col-sm">${c.propio?'Propio':'Terceros'}</span>`;
        case 'CHQ_REC':  return `<span class="col-sm" style="font-family:var(--mono)">${esc(_cartRecibo(c))}</span>`;
        case 'CHQ_EST':  return `<span class="col-sm" style="color:${cheqEstadoColor(c.estado)};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(cheqEstadoShort(c.estado))}</span>`;
        case 'CHQ_FSAL': return `<span class="col-sm">${fsal}</span>`;
        case 'CHQ_OBS':  return `<span class="col-des" style="color:var(--t3)">${esc(c.observaciones||'')}</span>`;
        default: return `<span></span>`;
      }
    };
    return `<div class="tr-art ${sel}" data-idx="${i}" style="grid-template-columns:${gridTpl};gap:6px" onclick="selCheq(${i})" ondblclick="cheqEdit()">`
      + _conSel(cols.map(co=>cell(co.field)),
          `<span style="text-align:center"><input type="checkbox" ${checked} onclick="event.stopPropagation();cheqToggleSel(${c.id},this.checked)" style="accent-color:var(--acc);cursor:pointer"></span>`).join('')
      + `</div>`;
  }).join('');
  body.querySelector('.tr-art.sel')?.scrollIntoView({block:'nearest'});
  cheqUpdateSel();
  cheqInstallNav();
  cartFit();
}

// ─── Escalar la tabla para que entre completa en cualquier pantalla (Opción A) ───
// Mantiene los anchos/proporciones exactos y hace "zoom" del contenedor para que
// llene el ancho disponible (achica si no entra, agranda si sobra).
let _cartFitBound = false;
function cartFit(){
  const wrap = document.querySelector('#page-cart .tbl-wrap');
  if(!wrap) return;
  const cols = (typeof getActiveCols==='function') ? getActiveCols('cart') : [];
  // Ancho natural = suma de columnas fijas (px) + selección + gaps + padding del thead.
  let sum = 0, ok = true;
  cols.forEach(c=>{ const m=/^(\d+(?:\.\d+)?)px$/.exec(c.width||''); if(m) sum+=parseFloat(m[1]); else ok=false; });
  if(!ok){ wrap.style.zoom=''; wrap.style.width=''; return; }   // si hay 1fr/otra unidad, no escala
  const selW    = parseFloat(CART_SEL_W) || 64;
  const tracks  = cols.length + 1;              // + columna de selección
  const PAD     = 32;                            // padding horizontal de títulos y renglones (16+16)
  const natural = sum + selW + (tracks-1)*6 + PAD;
  const parent  = wrap.parentElement;
  // Ancho ÚTIL del contenedor: clientWidth incluye el padding (p. ej. el margen
  // que dejan las flechas de scroll), así que se descuenta (Ricardo, 30/12/2026)
  let avail = natural;
  if(parent){ const cs=getComputedStyle(parent); avail=parent.clientWidth-(parseFloat(cs.paddingLeft)||0)-(parseFloat(cs.paddingRight)||0); }
  if(natural>0 && avail>0){
    wrap.style.width = natural + 'px';
    wrap.style.zoom  = Math.min(1, avail / natural).toFixed(4);   // nunca AGRANDA; solo achica si no entra
  }
  if(!_cartFitBound){
    window.addEventListener('resize', ()=>{ if(document.getElementById('cart-thead')) cartFit(); });
    _cartFitBound = true;
  }
}

function selCheq(i){ cheqSelIdx=i; renderCart(); }

// ── Selección múltiple ────────────────────────────────────
function cheqToggleSel(id, checked){
  if(checked) selectedCheqIds.add(id); else selectedCheqIds.delete(id);
  cheqUpdateSel();
  const all=document.getElementById('cart-selall');
  if(all){ const list=getCheqRows(); all.checked = list.length>0 && list.every(c=>selectedCheqIds.has(c.id)); }
}
function cheqToggleAll(checked){
  const list=getCheqRows();
  if(checked) list.forEach(c=>selectedCheqIds.add(c.id));
  else list.forEach(c=>selectedCheqIds.delete(c.id));
  renderCart();
}
function cheqUpdateSel(){
  let total=0;
  CHEQUES.forEach(c=>{ if(selectedCheqIds.has(c.id)) total+=(c.importe||0); });
  const n=selectedCheqIds.size;
  const c1=document.getElementById('cart-selcount'); if(c1) c1.textContent=n;
  const c2=document.getElementById('cart-selcount2'); if(c2) c2.textContent=n;
  const t=document.getElementById('cart-seltotal'); if(t) t.textContent=reciFmt(total);
  const btn=document.getElementById('btn-cart-confirm');
  if(btn){ btn.disabled = n===0; btn.style.opacity = n===0?'0.5':'1'; }
}

// ── Edición individual ────────────────────────────────────
function cheqEdit(){
  if(cheqSelIdx===null){ toast('Seleccioná un cheque','err'); return; }
  const c=getCheqRows()[cheqSelIdx]; if(!c){ toast('Seleccioná un cheque','err'); return; }
  _cheqOrig=c;
  const cli=sgvCli(c.cliente);
  document.getElementById('cf-info').textContent =
    `Nº ${c.numero||''} · ${reciFmt(c.importe||0)} · ${cheqFisLabel(c)} · ${_cartFecha(c.fecha)} · ${cli?cli.CLI_RAZON:(c.cliente||'')}`;
  document.getElementById('cf-estado').innerHTML =
    Object.keys(CHEQ_ESTADOS).map(k=>`<option value="${k}"${(c.estado||'cartera')===k?' selected':''}>${CHEQ_ESTADOS[k]}</option>`).join('');
  document.getElementById('cf-fsalida').value=(c.fecha_salida||'').substring(0,10);
  document.getElementById('cart-obs').value=c.observaciones||'';
  // Elegir "cartera" vacía la salida y la observación, que ya no aplican
  const selE=document.getElementById('cf-estado');
  if(selE && !selE._vuelve){
    selE._vuelve=true;
    selE.addEventListener('change',()=>{
      if(selE.value==='cartera'){
        const f=document.getElementById('cf-fsalida'); if(f) f.value='';
        const o=document.getElementById('cart-obs'); if(o) o.value='';
      }
    });
  }
  document.getElementById('cart-mtit').textContent=`Cheque Nº ${c.numero||''}`;
  document.getElementById('ov-cart').classList.add('open');
}
async function saveCheq(){
  if(!_cheqOrig) return;
  const estado=document.getElementById('cf-estado').value;
  const fsal=document.getElementById('cf-fsalida').value||null;
  const obs=document.getElementById('cart-obs').value.trim()||null;
  try{
    await apiPost('/cheques/estado',{ id:_cheqOrig.id, estado, fecha_salida:fsal, observaciones:obs });
    // Si vuelve a cartera, el server blanquea salida y observación: acá también
    const vuelve = estado==='cartera';
    _cheqOrig.estado=estado;
    _cheqOrig.fecha_salida = vuelve ? null : fsal;
    _cheqOrig.observaciones = vuelve ? null : obs;
    closeOv('ov-cart'); renderCart(); toast('Cheque actualizado','scs');
  }catch(e){ console.error('saveCheq:', e); toast('Error al guardar','err'); }
}

// ── Modificar datos del cheque (Fecha, Tipo, Número, PoT) ──
// Los datos se traen frescos del servidor, no de la grilla.
let _cheqMod=null;
async function cheqModificar(){
  if(cheqSelIdx===null){ toast('Seleccioná un cheque','err'); return; }
  const g=getCheqRows()[cheqSelIdx]; if(!g){ toast('Seleccioná un cheque','err'); return; }
  let c;
  try{ c=(await sbGet('cheques','id=eq.'+g.id))[0]; }catch(e){ console.error(e); }
  if(!c){ toast('No se pudo leer el cheque del servidor','err'); return; }
  _cheqMod=g;
  const cli=sgvCli(c.cliente);
  document.getElementById('cm-tit').textContent=`Cheque Nº ${c.numero||''}`;
  document.getElementById('cm-info').textContent=`${reciFmt(c.importe||0)} · ${cli?cli.CLI_RAZON:(c.cliente||'')}`;
  document.getElementById('cm-fecha').value=(c.fecha||'').substring(0,10);
  document.getElementById('cm-numero').value=c.numero||'';
  document.getElementById('cm-fisico').value=c.fisico?'1':'0';
  document.getElementById('cm-propio').value=c.propio?'1':'0';
  document.getElementById('ov-cartmod').classList.add('open');
}
async function saveCheqMod(){
  if(!_cheqMod) return;
  const fecha=document.getElementById('cm-fecha').value;
  const numero=document.getElementById('cm-numero').value.trim();
  if(!fecha){ toast('Falta la fecha','err'); return; }
  if(!numero){ toast('Falta el número','err'); return; }
  const fisico=document.getElementById('cm-fisico').value==='1';
  const propio=document.getElementById('cm-propio').value==='1';
  try{
    await apiPost('/cheques/modificar',{ id:_cheqMod.id, fecha, numero, fisico, propio });
    Object.assign(_cheqMod,{ fecha, numero, fisico, propio });
    closeOv('ov-cartmod'); renderCart(); toast('Cheque modificado','scs');
  }catch(e){ console.error('saveCheqMod:', e); toast('Error al guardar: '+(e.message||''),'err'); }
}

// ── Confirmación masiva (varios seleccionados) ────────────
function openCheqBulk(){
  if(selectedCheqIds.size===0){ toast('No hay valores seleccionados','err'); return; }
  let total=0; CHEQUES.forEach(c=>{ if(selectedCheqIds.has(c.id)) total+=(c.importe||0); });
  document.getElementById('cb-info').textContent =
    `${selectedCheqIds.size} valor(es) seleccionado(s) · Total ${reciFmt(total)}`;
  document.getElementById('cb-estado').innerHTML =
    Object.keys(CHEQ_ESTADOS).map(k=>`<option value="${k}">${CHEQ_ESTADOS[k]}</option>`).join('');
  document.getElementById('cb-fsalida').value='';
  document.getElementById('cb-obs').value='';
  document.getElementById('ov-cartbulk').classList.add('open');
}
async function saveCheqBulk(){
  const ids=[...selectedCheqIds];
  if(!ids.length){ closeOv('ov-cartbulk'); return; }
  const estado=document.getElementById('cb-estado').value;
  const fsal=document.getElementById('cb-fsalida').value||null;
  const obs=document.getElementById('cb-obs').value.trim()||null;
  try{
    // Una sola llamada con todos los cheques (antes era una por cheque)
    const res=await apiPost('/cheques/estado',{ ids, estado, fecha_salida:fsal, observaciones:obs });
    if(res && res.ok===false){ toast(res.error||'No se pudo actualizar','err'); return; }
    // Si vuelven a cartera, el server blanquea salida y observación
    const vuelve = estado==='cartera';
    ids.forEach(id=>{
      const c=CHEQUES.find(x=>x.id===id);
      if(c){ c.estado=estado; c.fecha_salida=vuelve?null:fsal; c.observaciones=vuelve?null:obs; }
    });
    selectedCheqIds.clear();
    closeOv('ov-cartbulk'); renderCart();
    toast(`${ids.length} valor(es) actualizado(s)`,'scs');
  }catch(e){ console.error('saveCheqBulk:', e); toast('Error al actualizar','err'); }
}

// ── Navegación por teclado ────────────────────────────────
let _cheqNavInstalled=false;
function cheqInstallNav(){
  if(_cheqNavInstalled) return; _cheqNavInstalled=true;
  document.addEventListener('keydown', function(e){
    const page=document.getElementById('page-cart');
    if(!page || !page.classList.contains('active')) return;
    if(document.querySelector('.ov.open')) return;
    const ae=document.activeElement;
    if(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    const total=getCheqRows().length; if(!total) return;
    let next=(cheqSelIdx==null)?0:cheqSelIdx;
    switch(e.key){
      case 'ArrowDown': next++; break;
      case 'ArrowUp':   next--; break;
      case 'PageDown':  next+=10; break;
      case 'PageUp':    next-=10; break;
      case 'Home':      next=0; break;
      case 'End':       next=total-1; break;
      default: return;
    }
    e.preventDefault();
    next=Math.max(0,Math.min(next,total-1));
    selCheq(next);
    document.getElementById('cart-body')?.querySelector(`[data-idx="${next}"]`)?.scrollIntoView({block:'nearest'});
  });
}

// ════════════════ Filtro por fechas ════════════════
// Las fechas también las resuelve el server
async function cheqSetFiltDesde(v){ cheqFiltDesde=v||''; cheqSelIdx=null; await sbLoadCheques(); renderCart(); }
async function cheqSetFiltHasta(v){ cheqFiltHasta=v||''; cheqSelIdx=null; await sbLoadCheques(); renderCart(); }
async function cheqClearFechas(){
  cheqFiltDesde=''; cheqFiltHasta='';
  const d=document.getElementById('cart-desde'); if(d) d.value='';
  const h=document.getElementById('cart-hasta'); if(h) h.value='';
  cheqSelIdx=null; await sbLoadCheques(); renderCart();
}

// Trae más resultados cuando la lista quedó cortada
async function cheqMas(){
  _cartLimite += 1000;
  await sbLoadCheques(); renderCart();
}

// ════════════════ Exportar / Imprimir ════════════════
function _cartFmt(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function _cartFecha(f){
  if(!f) return '';
  const p=String(f).substring(0,10).split('-');   // [yyyy, mm, dd]
  return p.length<3 ? String(f) : (p[2]+'/'+p[1]+'/'+p[0].slice(-2));
}
// Recibo: empresa+talonario+numero(6 díg). Talonario del recibo real (coincide con el recibo).
function _cartRecibo(c){
  if(!c||!c.recibo_numero) return '';
  let emp=c.recibo_empresa||c.empresa||'', talo=c.recibo_talonario||'';
  if(!talo && typeof RECIS!=='undefined' && Array.isArray(RECIS)){
    const r=RECIS.find(x=>x.id===c.recibo_id);
    if(r){ emp=r.empresa||emp; talo=r.talonario||''; }
  }
  return emp+talo+String(c.recibo_numero).padStart(6,'0');
}
// Número de cheque a 4 dígitos
function _cartCheque(c){ return (c && c.numero) ? String(c.numero).padStart(4,'0') : ''; }
// Estado corto (para que entre en la columna sin ensancharla)
const CHEQ_ESTADOS_SHORT = { 'cartera':'En cartera','depositado':'Depositado','entregado':'Entregado','rechazado':'Rechazado','devuelto':'Devuelto' };
function cheqEstadoShort(e){ return CHEQ_ESTADOS_SHORT[e] || cheqEstadoLabel(e); }

// Filas visibles (respeta filtros y orden actuales), resueltas para exportar
function _cartRowsExport(){
  return getCheqRows().map(c=>{
    const cli=(typeof CLIS!=='undefined') ? sgvCli(c.cliente) : null;
    return {
      fecha: _cartFecha(c.fecha),
      numero: _cartCheque(c),
      codigo: (c.cliente||'').trim(),
      cliente: cli ? (cli.CLI_RAZON||c.cliente||'') : (c.cliente||''),
      empresa: c.empresa||'',
      tipo: c.fisico ? 'Cheque' : 'ECheq',
      propio: c.propio ? 'Sí' : '',
      estado: cheqEstadoLabel(c.estado),
      fsal: _cartFecha(c.fecha_salida),
      recibo: _cartRecibo(c),
      obs: c.observaciones||'',
      importe: Number(c.importe)||0
    };
  });
}

function _cartLoadExcelJS(){
  return new Promise((resolve,reject)=>{
    if(window.ExcelJS) return resolve(window.ExcelJS);
    const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
    s.onload=()=>resolve(window.ExcelJS); s.onerror=()=>reject(new Error('ExcelJS'));
    document.head.appendChild(s);
  });
}

async function cartExcel(){
  const rows=_cartRowsExport();
  if(!rows.length){ toast('Nada para exportar','err'); return; }
  let ExcelJS;
  try{ ExcelJS=await _cartLoadExcelJS(); }catch(e){ toast('No se pudo cargar Excel','err'); return; }
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Cartera');
  ws.mergeCells('A1:L1');
  const t=ws.getCell('A1'); t.value='Cartera de Valores — '+new Date().toLocaleDateString('es-AR');
  t.font={bold:true,size:14}; t.alignment={horizontal:'center'};
  const head=['Fecha','Número','Cód','Cliente','Empresa','Tipo','Propio','Estado','Fecha salida','Recibo','Observaciones','Importe'];
  const hr=ws.addRow(head); hr.font={bold:true}; hr.eachCell(c=>{c.border={bottom:{style:'medium'}};});
  let tot=0;
  for(const r of rows){
    tot+=r.importe;
    const row=ws.addRow([r.fecha,r.numero,r.codigo,r.cliente,r.empresa,r.tipo,r.propio,r.estado,r.fsal,r.recibo,r.obs,r.importe]);
    row.getCell(12).numFmt='#,##0.00';
  }
  const tr=ws.addRow(['','','','','','','','','','','TOTAL',tot]);
  tr.font={bold:true}; tr.getCell(12).numFmt='#,##0.00'; tr.eachCell(c=>{c.border={top:{style:'double'}};});
  ws.columns=[{width:11},{width:12},{width:9},{width:28},{width:9},{width:8},{width:7},{width:20},{width:12},{width:9},{width:26},{width:13}];
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');
  a.href=url; a.download='Cartera_'+new Date().toISOString().slice(0,10)+'.xlsx';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}

function cartPrint(){
  const rows=_cartRowsExport();
  if(!rows.length){ toast('Nada para imprimir','err'); return; }
  const _e=(typeof esc==='function')?esc:(s=>String(s==null?'':s));
  let tot=0, body='';
  for(const r of rows){
    tot+=r.importe;
    body+=`<tr><td>${r.fecha}</td><td>${_e(r.numero)}</td><td>${_e(r.codigo)}</td><td>${_e(sgvCorta(r.cliente))}</td><td>${_e(r.empresa)}</td><td>${r.tipo}</td><td style="text-align:center">${r.propio}</td><td>${_e(r.estado)}</td><td>${r.fsal}</td><td>${_e(r.recibo)}</td><td>${_e(r.obs)}</td><td class="n">${_cartFmt(r.importe)}</td></tr>`;
  }
  const fecha=new Date().toLocaleDateString('es-AR');
  sgvPrint({
    titulo:'Cartera de Valores',
    subtitulo:`Daihatsu Electronics — ${fecha} · ${rows.length} cheque(s)`,
    cuerpo:`<table>
    <thead><tr><th>Fecha</th><th>Número</th><th>Cód</th><th>Cliente</th><th>Empresa</th><th>Tipo</th><th>Propio</th><th>Estado</th><th>Fecha salida</th><th>Recibo</th><th>Observaciones</th><th class="n">Importe</th></tr></thead>
    <tbody>${body}
    <tr class="tot"><td colspan="11">TOTAL</td><td class="n">${_cartFmt(tot)}</td></tr></tbody>
  </table>`
  });
}

// ─── Alineación encabezado↔datos ───────────────────────────
// Fuerza que cada celda (título y dato) respete el ancho de su columna y
// recorte con "…" si no entra, para que nunca se solape con la siguiente.
(function(){
  if(document.getElementById('cart-align-style')) return;
  const s=document.createElement('style');
  s.id='cart-align-style';
  s.textContent='#cart-thead>*,#cart-body .tr-art>*{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}';
  document.head.appendChild(s);
})();

// ── Se actualiza sola (regla general): cheques nuevos por recibos, cambios de estado ──
sgvVigilar('page-cart', { segs:['cheques','recibos'],
  actualizar: async()=>{
    const l=getCheqRows(), selId=(cheqSelIdx!==null && l[cheqSelIdx]) ? l[cheqSelIdx].id : null;
    await sbLoadCheques();
    await sgvConScroll('cart-body', async()=>{
      if(selId){ const i=getCheqRows().findIndex(c=>c.id===selId); cheqSelIdx = i>=0 ? i : null; }
      renderCart();
    });
  } });
