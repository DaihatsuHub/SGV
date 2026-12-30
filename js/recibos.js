// ═══════════════════════════════════════════════════════════
// RECIBOS — Cobranzas (listado + editor completo)
// Depende de: supabase.js, talonarios.js, retenciones.js,
//             FACS (facturacion.js), CLIS, TABLAS, PCIA
// ═══════════════════════════════════════════════════════════

let RECIS = [];
let RECI_ITEMS = [];
let reciSelIdx = null;
let reciSelId = null;
let _reciReadonly = false;
let _reciMode = 'A';
let _reciOrig = null;
let _reciHdr  = {};
let _reciDeud   = [];
let _reciACuenta= [];
let _reciTransf = [];
let _reciCheques= [];
let _reciRetenc = [];

// ── Mapeo moneda del comprobante → origen de la cotización ──
//   'pesos'  → cotización 1
//   'casio'  → cotización U$C del encabezado
//   'tressa' → cotización U$T del encabezado
//   AJUSTAR estas claves según tus códigos reales de fac_moneda:
const RECI_MON_COTIZ = { 'P':'pesos', 'U':'casio', 'C':'casio', 'T':'tressa' };
function reciMonKey(moneda){ return RECI_MON_COTIZ[moneda] || 'casio'; }

function reciMonInfo(facMon, hdr) {
  const key  = RECI_MON_COTIZ[facMon] || 'casio';
  const mone = (TABLAS['MONE']||[]).find(m => m.CODIGO === facMon);
  const simbolo = mone ? (mone.STRING1 || '$') : (key==='pesos' ? '$' : 'U$S');
  let cotiz = 1;
  if (key==='casio')  cotiz = hdr.cotCasio  || 1;
  else if (key==='tressa') cotiz = hdr.cotTressa || 1;
  return { key, simbolo, cotiz: Math.max(1, cotiz) };
}
function reciDefaultCotiz(tipoKey) {
  const cod  = Object.keys(RECI_MON_COTIZ).find(k => RECI_MON_COTIZ[k]===tipoKey);
  const mone = (TABLAS['MONE']||[]).find(m => m.CODIGO===cod);
  return mone ? (parseFloat(mone.STRING2)||1) : 1;
}
// Cotización de una moneda por su código (tabla monedas), robusta a espacios/mayúsculas
function monedaCotiz(cod){
  const m=(TABLAS['MONE']||[]).find(x=>(x.CODIGO||'').trim().toUpperCase()===String(cod).trim().toUpperCase());
  return m ? (parseFloat(m.STRING2)||1) : 1;
}

// ── Utils numéricos ────────────────────────────────────────
function round2(n){ return Math.round((Number(n)||0)*100)/100; }
function reciFmt(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
// Fecha DD/MM/AA (año 2 dígitos)
function _reciFecha(f){ if(!f) return ''; const p=String(f).substring(0,10).split('-'); return p.length<3?String(f):(p[2]+'/'+p[1]+'/'+p[0].slice(-2)); }
function reciParseNum(s){
  return sgvParseNum(s);
}
function reciVendDesc(cod){ const v=(TABLAS['VEND']||[]).find(x=>x.CODIGO===cod); return v?v.DETALLE:''; }

// ════════════════ LISTADO ════════════════
async function sbLoadRecis(){
  try { RECIS = await sbGetAll('recibos', 'fecha'); RECIS.sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||'')); }
  catch(e){ console.error('sbLoadRecis:', e); RECIS=[]; }
}
async function sbLoadReciItems(){
  try { RECI_ITEMS = await sbGetAll('recibo_items', 'id'); }
  catch(e){ console.error('sbLoadReciItems:', e); RECI_ITEMS=[]; }
}
function getReciRows(){
  const q=(document.getElementById('reci-q')?.value||'').toLowerCase();
  // Índices (Dic 2026): antes se buscaba el recibo y el cliente recorriendo la lista
  // completa por CADA renglón (miles × miles) y la pantalla tardaba en abrir
  const _cliM=new Map((CLIS||[]).map(c=>[(c.CLI_CODIGO||'').trim(), c]));
  const _recM=new Map((RECIS||[]).map(r=>[r.id, r]));
  const razon=rec=>{ const c=_cliM.get((rec.cliente||'').trim()); return (c?c.CLI_RAZON:rec.cliente)||''; };
  let rows=[];
  (RECI_ITEMS||[]).forEach(it=>{
    const rec=_recM.get(it.recibo_id);
    if(!rec || rec.anulado) return;
    rows.push({it, rec});
  });
  // Filtro por FECHA del recibo (Ricardo, Nov 2026)
  const fd=document.getElementById('reci-desde')?.value||'', fh=document.getElementById('reci-hasta')?.value||'';
  if(fd) rows=rows.filter(({rec})=>String(rec.fecha||'').substring(0,10)>=fd);
  if(fh) rows=rows.filter(({rec})=>String(rec.fecha||'').substring(0,10)<=fh);
  if(q) rows=rows.filter(({it,rec})=>
    String(rec.numero||'').includes(q) ||
    (it.comprobante||'').toLowerCase().includes(q) ||
    (rec.cliente||'').toLowerCase().includes(q) ||
    razon(rec).toLowerCase().includes(q));
  const monto=(it,key)=> reciMonKey(it.moneda)===key ? (key==='pesos'?(it.abona||0):(it.abona_orig||0)) : 0;
  const s=(typeof SORT_STATE!=='undefined' && SORT_STATE.reci) ? SORT_STATE.reci : {col:null,asc:true};
  if(s.col){
    rows=rows.slice().sort((A,B)=>{
      let va,vb;
      switch(s.col){
        case 'REC_FEC':   va=A.rec.fecha||''; vb=B.rec.fecha||''; break;
        case 'REC_CLI':   va=razon(A.rec); vb=razon(B.rec); break;
        case 'REC_COMP':  va=A.it.comprobante||''; vb=B.it.comprobante||''; break;
        case 'REC_MON':   va=A.it.moneda||''; vb=B.it.moneda||''; break;
        case 'REC_COT':   va=_reciCot(A.it,A.rec); vb=_reciCot(B.it,B.rec); break;
        case 'REC_PESOS': va=monto(A.it,'pesos'); vb=monto(B.it,'pesos'); break;
        case 'REC_CASIO': va=monto(A.it,'casio'); vb=monto(B.it,'casio'); break;
        case 'REC_TRESSA':va=monto(A.it,'tressa');vb=monto(B.it,'tressa'); break;
        case 'REC_NRO':   va=(A.rec.empresa||'')+(A.rec.talonario||'')+String(A.rec.numero||'').padStart(10,'0'); vb=(B.rec.empresa||'')+(B.rec.talonario||'')+String(B.rec.numero||'').padStart(10,'0'); break;
        default: va=''; vb='';
      }
      const r=(typeof va==='number'&&typeof vb==='number')?(va-vb):String(va).localeCompare(String(vb));
      return s.asc?r:-r;
    });
  } else {
    rows=rows.slice().sort((a,b)=>(a.rec.fecha||'').localeCompare(b.rec.fecha||'') || (Number(a.rec.numero)||0)-(Number(b.rec.numero)||0));
  }
  return rows;
}
// Cotización a la que se cobró el renglón (Ricardo, Dic 2026): la del renglón o,
// si no la tiene, la del recibo para esa moneda. En pesos no lleva.
function _reciCot(it, rec){
  const k=reciMonKey(it.moneda);
  if(k==='pesos') return 0;
  return Number(it.cotizacion)>1 ? Number(it.cotizacion) : Number(k==='casio'?rec.cot_casio:rec.cot_tressa)||0;
}
function renderReci(){
  const body=document.getElementById('reci-body'); if(!body) return;
  if (typeof _recisLoaded !== 'undefined' && !_recisLoaded) {
    body.innerHTML='<div class="empty">⏳ Cargando recibos…</div>';
    if (typeof ensureRecibos==='function') ensureRecibos().then(renderReci);
    return;
  }
  // (Dic 2026) Ya no se limita por fecha: la grilla es VIRTUAL (dibuja sólo lo que se ve)
  const list=getReciRows();
  const cols=(typeof getActiveCols==='function')?getActiveCols('reci'):[
    {field:'REC_FEC',label:'Fecha recibo',width:'100px'},{field:'REC_CLI',label:'Cliente',width:'1fr'},
    {field:'REC_COMP',label:'Comprobante',width:'130px'},{field:'REC_MON',label:'Moneda',width:'95px'},
    {field:'REC_PESOS',label:'Pesos',width:'115px',align:'right'},{field:'REC_CASIO',label:'Casio',width:'115px',align:'right'},
    {field:'REC_TRESSA',label:'Tressa',width:'115px',align:'right'}];
  const gridTpl=cols.map(c=>c.width||'1fr').join(' ');
  const thead=document.getElementById('reci-thead');
  if(thead){
    thead.style.gridTemplateColumns=gridTpl;
    thead.innerHTML=cols.map(c=>`<span class="th-sortable" onclick="toggleSort('reci','${c.field}')" style="${c.align?'text-align:'+c.align:''}">${c.label}${(typeof sortArrow==='function')?sortArrow('reci',c.field):''}</span>`).join('');
  }
  if(!list.length){ body._vN=0; body._vFn=null; body.innerHTML='<div class="empty">🔍 Sin resultados</div>'; return; }
  const _cliM=new Map((CLIS||[]).map(c=>[(c.CLI_CODIGO||'').trim(), c]));
  const _fila=(i)=>{
    const row=list[i];
    const {it,rec}=row;
    const sel=reciSelIdx===i?'sel':'';
    const cli=_cliM.get((rec.cliente||'').trim());
    const fec=_reciFecha(rec.fecha)||'—';
    const key=reciMonKey(it.moneda);
    const mone=(TABLAS['MONE']||[]).find(m=>(m.CODIGO||'')===(it.moneda||''));
    const monLabel=mone?(mone.DETALLE||mone.CODIGO):(it.moneda||'');
    const pesos = key==='pesos'  ? reciFmt(it.abona||0)      : '';
    const casio = key==='casio'  ? reciFmt(it.abona_orig||0) : '';
    const tressa= key==='tressa' ? reciFmt(it.abona_orig||0) : '';
    return `<div class="tr-art ${sel}" data-idx="${i}" style="grid-template-columns:${gridTpl};gap:6px" onclick="selReci(${i})" ondblclick="reciModif()">`+
      cols.map(c=>{
        if(c.field==='REC_FEC')   return `<span class="col-sm" style="color:var(--t2)">${fec}</span>`;
        if(c.field==='REC_CLI')   return `<span class="col-des">${esc(rec.cliente||'')}${cli?' — '+esc(cli.CLI_RAZON):''}</span>`;
        if(c.field==='REC_COMP')  return `<span class="col-cod" style="color:var(--acc)">${esc(it.comprobante||'')}</span>`;
        if(c.field==='REC_MON')   return `<span class="col-sm">${esc(monLabel)}</span>`;
        if(c.field==='REC_COT')   { const ct=_reciCot(it,rec); return `<span style="text-align:right">${ct?`<b style="background:#d9d9d9;color:#000;padding:1px 6px;border-radius:3px;font-family:var(--mono)">${reciFmt(ct)}</b>`:''}</span>`; }
        if(c.field==='REC_PESOS') return `<span class="col-num" style="text-align:right;font-family:var(--mono)">${pesos}</span>`;
        if(c.field==='REC_CASIO') return `<span class="col-num" style="text-align:right;font-family:var(--mono)">${casio}</span>`;
        if(c.field==='REC_TRESSA')return `<span class="col-num" style="text-align:right;font-family:var(--mono)">${tressa}</span>`;
        if(c.field==='REC_NRO')   return `<span class="col-sm">${esc(rec.empresa||'')}${esc(rec.talonario||'')} ${esc(String(rec.numero||''))}</span>`;
        return `<span></span>`;
      }).join('')+
    `</div>`;
  };
  if(body._vNuevoTpl!==gridTpl){ body._vH=0; body._vNuevoTpl=gridTpl; }   // otras columnas: se vuelve a medir
  body._vSucio=true;
  sgvVirtual(body, list.length, _fila);
  // Posicionar en el PRIMER comprobante de la ÚLTIMA fecha cargada (si no hay selección)
  if(window._reciIrInicio){ window._reciIrInicio=false; body.scrollTop=0; sgvVirtualRefrescar(body); }
  else if(reciSelIdx===null && list.length){
    const maxFec = list.reduce((m,r)=>{ const f=(r.rec.fecha||'').substring(0,10); return f>m?f:m; }, '');
    const idx = list.findIndex(r=>(r.rec.fecha||'').substring(0,10)===maxFec);
    if(idx>=0) sgvVirtualIr(body, idx);
  } else if(reciSelIdx!==null){
    sgvVirtualIr(body, reciSelIdx);
  }
  reciInstallNav();
  reciFit();
}

// ─── Escalar la grilla para que entre completa en cualquier pantalla ───
let _reciFitBound = false;
function reciFit(){
  const wrap = document.querySelector('#page-reci .tbl-wrap');
  if(!wrap) return;
  const cols = (typeof getActiveCols==='function') ? getActiveCols('reci') : [];
  let sum = 0, ok = true;
  cols.forEach(c=>{ const m=/^(\d+(?:\.\d+)?)px$/.exec(c.width||''); if(m) sum+=parseFloat(m[1]); else ok=false; });
  if(!ok){ wrap.style.zoom=''; wrap.style.width=''; return; }
  const tracks  = cols.length;
  const PAD     = 24;
  const natural = sum + (tracks-1)*6 + PAD;
  const parent  = wrap.parentElement;
  // Ancho ÚTIL: sin el padding del contenedor (margen de las flechas de scroll)
  let avail = natural;
  if(parent){ const cs=getComputedStyle(parent); avail=parent.clientWidth-(parseFloat(cs.paddingLeft)||0)-(parseFloat(cs.paddingRight)||0); }
  if(natural>0 && avail>0){
    const z = Math.min(1, avail/natural);   // nunca AGRANDA (letra normal); solo achica si no entra
    wrap.style.width = natural+'px';
    wrap.style.zoom = z.toFixed(4);
  }
  if(!_reciFitBound){
    window.addEventListener('resize', ()=>{ if(document.getElementById('reci-thead')) reciFit(); });
    _reciFitBound = true;
  }
}

// Navegación por teclado (flechas + RePág/AvPág + Inicio/Fin), instalada una sola vez.
let _reciNavInstalled=false;
function reciInstallNav(){
  if(_reciNavInstalled) return; _reciNavInstalled=true;
  document.addEventListener('keydown', function(e){
    const page=document.getElementById('page-reci');
    if(!page || !page.classList.contains('active')) return;   // solo en la pantalla de Recibos
    if(document.querySelector('.ov.open')) return;            // no si hay un modal abierto
    const ae=document.activeElement;
    if(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return; // no interferir al escribir
    const total=getReciRows().length; if(!total) return;
    let next=(reciSelIdx==null)?0:reciSelIdx;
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
    selReci(next);
  });
}
// Desde / Hasta (Ricardo, Dic 2026): ordena por fecha y muestra desde el primero del período
function reciFechaCambio(){
  if(typeof SORT_STATE!=='undefined') SORT_STATE.reci={col:null,asc:true};
  reciSelIdx=null; reciSelId=null; window._reciIrInicio=true;
  renderReci();
}
function selReci(i){ reciSelIdx=i; reciSelId=getReciRows()[i]?.rec?.id ?? null; renderReci(); }

// ════════════════ EDITOR — apertura ════════════════
async function reciAlta(){
  await sgvTablaFresca('MONE');   // cotizaciones del server, no las del login
  ensureFacturas();  // arranca la carga de facturas (la necesita reciLoadDeudores al elegir cliente)
  const _wrapCre=document.getElementById('rf-creado-wrap'); if(_wrapCre) _wrapCre.hidden=true;  // recibo nuevo: sin creador aún
  _reciMode='A'; _reciOrig=null; reciResetEnabled();
  reciCerrarInst();   // por si quedó un detalle abierto del recibo anterior
  _reciDeud=[]; _reciACuenta=[]; _reciTransf=[]; _reciCheques=[]; _reciRetenc=[];
  const emp='H';
  _reciHdr={ empresa:emp, talonario:'', numero:'', fecha:new Date().toISOString().substring(0,10),
    cliente:'', cotCasio:monedaCotiz('C'), cotTressa:monedaCotiz('T') };
  ['rf-emp','rf-talo','rf-cli'].forEach(id=>{const el=document.getElementById(id); if(el) el.disabled=false;});
  reciFillTalonarios(emp);
  document.getElementById('rf-emp').value=emp;
  const tls=talosDeEmpresa(emp); _reciHdr.talonario=tls[0]?.tipo||'';
  document.getElementById('rf-talo').value=_reciHdr.talonario;
  _reciHdr.numero=_reciHdr.talonario?taloNextNumero(emp,_reciHdr.talonario):'';
  const numElA=document.getElementById('rf-num'); if(numElA){ numElA.value=_reciHdr.numero||''; numElA.readOnly=true; }
  document.getElementById('rf-fec').value=_reciHdr.fecha;
  document.getElementById('rf-cli').value='';
  ['rf-domic','rf-local','rf-provin','rf-vend'].forEach(id=>{const el=document.getElementById(id); if(el) el.textContent='—';});
  document.getElementById('rf-cot-casio').value=reciFmt(_reciHdr.cotCasio);
  document.getElementById('rf-cot-tressa').value=reciFmt(_reciHdr.cotTressa);
  document.getElementById('rf-efectivo').value='0,00';
  { const cv=document.getElementById('rf-chqvar'); if(cv) cv.value='0,00'; }
  document.getElementById('rf-ajuste').value='0,00';
  reciFillClienteList();
  renderReciDeud(); renderReciACuenta(); renderReciTransf(); renderReciCheques(); renderReciRetenc(); reciReconcile();
  document.getElementById('reci-mtit').textContent='Nuevo Recibo';
  { const _t=document.getElementById('rf-comp-titulo'); if(_t) _t.textContent='Comprobantes deudores'; }
  setMtag('reci-mtag','ALTA','tag-a');
  document.getElementById('ov-reci').classList.add('open');
}

function reciResetEnabled(){
  const ov=document.getElementById('ov-reci'); if(!ov) return;
  ov.querySelectorAll('input,select,textarea,button').forEach(el=>{ el.disabled=false; });
  const sv=document.getElementById('rf-save'); if(sv) sv.style.display='';
  const cx=document.getElementById('rf-cancel'); if(cx) cx.textContent='Cancelar';
}
function reciApplyReadonly(){
  const ov=document.getElementById('ov-reci'); if(!ov) return;
  ov.querySelectorAll('input,select,textarea').forEach(el=>{ el.disabled=true; });
  // Imprimir SÍ tiene que andar en solo lectura: es justo cuando más se usa
  ov.querySelectorAll('button').forEach(el=>{
    if(el.id!=='rf-cancel' && el.id!=='rf-print' && !el.classList.contains('mcls')) el.disabled=true;
  });
  const sv=document.getElementById('rf-save'); if(sv) sv.style.display='none';
  // Viendo (no editando) el botón dice SALIR, no Cancelar (Ricardo, 28/12/2026)
  const cx=document.getElementById('rf-cancel'); if(cx) cx.textContent='Salir';
}
function reciModif(){ _reciReadonly=false; return _reciOpenEditor(); }
function reciVer(){ _reciReadonly=true; return _reciOpenEditor(); }
async function _reciOpenEditor(){
  if(reciSelIdx===null){ toast('Seleccioná un recibo','err'); return; }
  const sel = (reciSelId!=null ? getReciRows().find(r=>r.rec.id===reciSelId) : null) || getReciRows()[reciSelIdx];
  if(!sel){ toast('Seleccioná un recibo','err'); return; }
  const rc=sel.rec;
  reciResetEnabled();
  _reciMode='M'; _reciOrig=rc;
  _reciHdr={ empresa:rc.empresa, talonario:rc.talonario, numero:rc.numero, fecha:(rc.fecha||'').substring(0,10),
    cliente:rc.cliente, cotCasio:rc.cot_casio||1, cotTressa:rc.cot_tressa||1 };
  reciFillTalonarios(rc.empresa);
  document.getElementById('rf-emp').value=rc.empresa;  document.getElementById('rf-emp').disabled=true;
  document.getElementById('rf-talo').value=rc.talonario; document.getElementById('rf-talo').disabled=true;
  const numElM=document.getElementById('rf-num'); if(numElM){ numElM.value=rc.numero; numElM.readOnly=true; }
  document.getElementById('rf-fec').value=_reciHdr.fecha;
  document.getElementById('rf-cot-casio').value=reciFmt(_reciHdr.cotCasio);
  document.getElementById('rf-cot-tressa').value=reciFmt(_reciHdr.cotTressa);
  reciFillClienteList();
  const cli=sgvCli(rc.cliente);
  document.getElementById('rf-cli').value=cli?`${(cli.CLI_RAZON||'').trim()} — ${(cli.CLI_CODIGO||'').trim()}`:rc.cliente; document.getElementById('rf-cli').disabled=true;
  if(cli){
    document.getElementById('rf-domic').textContent=cli.CLI_DOMIC||'—';
    document.getElementById('rf-local').textContent=cli.CLI_LOCAL||'—';
    document.getElementById('rf-provin').textContent=(PCIA[cli.CLI_PROVIN]||cli.CLI_PROVIN||'—');
    document.getElementById('rf-vend').textContent=reciVendDesc(cli.CLI_VEND)||(cli.CLI_VEND||'—');
  }
  document.getElementById('rf-efectivo').value='0,00';
  { const cv=document.getElementById('rf-chqvar'); if(cv) cv.value='0,00'; }
  document.getElementById('rf-ajuste').value='0,00';
  try{
    // Facturas del cliente frescas: hacen falta para ver lo que adeuda (Ricardo, 29/12/2026)
    if(!_reciReadonly){ try{ await ensureFacturas(); await facRefrescarCliente(rc.cliente); }catch(e){ console.error('reciModif facturas:',e); } }
    const items=await sbGet('recibo_items',`recibo_id=eq.${rc.id}&order=id.asc`);
    const esAC = it => (it.a_cuenta===true) || ((it.comprobante||'')==='A/CUENTA');
    _reciDeud=items.filter(it=>!esAC(it)).map(it=>{
      const f=(FACS||[]).find(x=>x.fac_nro===it.comprobante);
      return { fac_nro:it.comprobante, fac_fec:it.fecha, fac_moneda:it.moneda,
        simbolo:reciMonInfo(it.moneda,_reciHdr).simbolo, saldo_orig:it.saldo_orig||0,
        cotizacion:it.cotizacion||1, saldo:it.saldo||0, abona:it.abona||0, abona_orig:it.abona_orig||0,
        // Parte CONTABLE que este recibo aplicó. El saldo de la factura ya
        // tiene descontado lo aplicado, así que se le vuelve a sumar para
        // mostrar el saldo que había ANTES de este recibo.
        saldo_afip: round2(Number(f?.fac_saldo_afip)||0) + round2(Number(it.abona_afip)||0),
        abona_afip: round2(Number(it.abona_afip)||0),
        // En MODIFICAR se comporta igual que en el alta: si se cambia el real,
        // el contable lo sigue. En sólo lectura da lo mismo, no se edita.
        _afipManual: false, _soloCont: !it.percep && _reciSoloCont(it.comprobante), _percep: !!it.percep,
        ...(it.percep ? { saldo_afip:0, abona_afip:0, simbolo:'$', fac_moneda:'P' } : {}) };
    });
    _reciACuenta=items.filter(esAC).map(it=>({ moneda:it.moneda||'', cotizacion:it.cotizacion||1,
      importe:it.abona_orig||0, abona:it.abona||0, simbolo:reciMonInfo(it.moneda,_reciHdr).simbolo }));
    const pagos=await sbGet('recibo_pagos',`recibo_id=eq.${rc.id}`);
    _reciTransf=pagos.filter(p=>p.tipo==='transferencia').map(p=>({fecha:p.fecha,importe:p.importe||0}));
    _reciRetenc=pagos.filter(p=>p.tipo==='retencion').map(p=>({codigo:p.ret_codigo,importe:p.importe||0}));
    const efe=pagos.find(p=>p.tipo==='efectivo'); document.getElementById('rf-efectivo').value=reciFmt(efe?efe.importe:0);
    const aju=pagos.find(p=>p.tipo==='ajuste');   document.getElementById('rf-ajuste').value=reciFmt(aju?aju.importe:0);
    { const cvp=pagos.find(p=>p.tipo==='cheques_varios'), cv=document.getElementById('rf-chqvar'); if(cv) cv.value=reciFmt(cvp?cvp.importe:0); }
    const chs=await sbGet('cheques',`recibo_id=eq.${rc.id}`);
    // El ESTADO viene del cheque: si YA NO ESTÁ EN CARTERA (se depositó, se
    // entregó, rebotó) no se puede tocar desde el recibo — habría que deshacer
    // también ese movimiento (Ricardo, Sep 2026).
    _reciCheques=chs.map(c=>({fecha:c.fecha,numero:c.numero,importe:c.importe||0,
      fisico:!!c.fisico,propio:!!c.propio,
      estado:(c.estado||'cartera'), bloqueado:(c.estado||'cartera')!=='cartera'}));
  }catch(e){ console.error('reciModif load:',e); _reciDeud=[];_reciACuenta=[];_reciTransf=[];_reciCheques=[];_reciRetenc=[]; }
  // MODIFICAR: además de lo aplicado, todo lo que el cliente adeuda, para poder
  // pasar la aplicación a otro comprobante (Ricardo, 29/12/2026)
  if(!_reciReadonly){
    const apl=_reciDeud, key=d=>(d.fac_nro||'').trim()+'|'+(d._percep?1:0);
    const ya=new Set(apl.map(key));
    try{ reciLoadDeudores(); }catch(e){ console.error('reciModif deudores:',e); _reciDeud=[]; }
    _reciDeud=_reciDeud.filter(d=>!ya.has(key(d))).concat(apl);
    _reciDeud.sort((a,b)=>String(a.fac_fec||'').localeCompare(String(b.fac_fec||'')) || String(a.fac_nro||'').localeCompare(String(b.fac_nro||'')));
    _reciTipoNoCorresponde=false;
  }
  renderReciDeud(); renderReciACuenta(); renderReciTransf(); renderReciCheques(); renderReciRetenc(); reciReconcile();
  document.getElementById('reci-mtit').textContent=`${_reciReadonly?'Ver':'Modificar'} Recibo ${rc.empresa}${rc.talonario} ${rc.numero}`;
  { const _t=document.getElementById('rf-comp-titulo'); if(_t) _t.textContent='Comprobantes aplicados'; }
  // Auditoría: quién creó el recibo, en la fila de totales (Abonado / Saldo)
  const _wrapCre=document.getElementById('rf-creado-wrap'), _elCre=document.getElementById('rf-creado');
  if(_wrapCre){ if(rc.usuario_alta){ if(_elCre) _elCre.textContent=rc.usuario_alta; _wrapCre.hidden=false; } else { _wrapCre.hidden=true; } }
  setMtag('reci-mtag', _reciReadonly?'SOLO LECTURA':'MODIFICACIÓN','tag-m');
  document.getElementById('ov-reci').classList.add('open');
  if(_reciReadonly) reciApplyReadonly();
}

function reciBaja(){
  if(reciSelIdx===null){ toast('Seleccioná un recibo','err'); return; }
  const sel = (reciSelId!=null ? getReciRows().find(r=>r.rec.id===reciSelId) : null) || getReciRows()[reciSelIdx];
  if(!sel){ toast('Seleccioná un recibo','err'); return; }
  const rc=sel.rec;
  confirm2(`¿Anular el recibo ${rc.empresa}${rc.talonario} ${rc.numero}?`,'Se revertirán los saldos de las facturas imputadas.',async()=>{
    syncSaving();
    try{
      const res=await apiPost('/recibos/anular', { id:rc.id });
      (res.facturas||[]).forEach(f=>{ const fac=FACS.find(x=>(x.fac_nro||'').trim()===String(f.fac_nro).trim()); if(fac) fac.fac_saldo=f.fac_saldo; }); (res.percepciones||[]).forEach(f=>{ const fac=FACS.find(x=>(x.fac_nro||'').trim()===String(f.fac_nro).trim()); if(fac) fac.fac_percep_saldo=f.fac_percep_saldo; });
      const idx=RECIS.findIndex(x=>x.id===rc.id); if(idx>=0) RECIS.splice(idx,1);
      await sbLoadReciItems();
      if(typeof sbLoadCheques==='function'){ await sbLoadCheques(); if(typeof renderCart==='function') renderCart(); }
      reciSelIdx=null; reciSelId=null; renderReci(); syncOk(); toast('Recibo anulado','scs');
    }catch(e){ console.error(e); syncErr(); toast('Error al anular: '+e.message,'err'); }
  });
}

// ════════════════ EDITOR — encabezado ════════════════
function reciFillTalonarios(emp){
  const sel=document.getElementById('rf-talo'); if(!sel) return;
  const tls=talosDeEmpresa(emp);
  sel.innerHTML=tls.length
    ? tls.map(t=>`<option value="${t.tipo}">${esc(t.tipo)} — ${esc(t.descripcion||'')}</option>`).join('')
    : '<option value="">(sin talonarios)</option>';
}
function reciEmpresaChange(){
  const emp=document.getElementById('rf-emp').value; _reciHdr.empresa=emp;
  reciFillTalonarios(emp);
  const tls=talosDeEmpresa(emp); _reciHdr.talonario=tls[0]?.tipo||'';
  document.getElementById('rf-talo').value=_reciHdr.talonario;
  reciSetNumero(); reciLoadDeudores();
}
// Al cambiar el TALONARIO cambia qué comprobantes corresponden (el tipo "X" no
// cobra los mismos que los fiscales), así que hay que rearmar la lista.
function reciTaloChange(){
  _reciHdr.talonario=document.getElementById('rf-talo').value;
  reciSetNumero();
  if(_reciHdr.cliente) reciClienteChange();   // vuelve a filtrar los deudores
}
function reciSetNumero(){
  if(_reciMode!=='A') return;
  _reciHdr.numero=_reciHdr.talonario?taloNextNumero(_reciHdr.empresa,_reciHdr.talonario):'';
  const el=document.getElementById('rf-num'); if(el){ el.value=_reciHdr.numero||''; el.readOnly=true; }
}
// Cuando el número se vuelve editable (por duplicado), reflejar en el estado
function reciNumeroChange(){
  _reciHdr.numero = parseInt(document.getElementById('rf-num').value) || '';
}
// Sugerir el próximo número libre del talonario (mirando recibos + contador)
async function reciSugerirNumero(emp, talo){
  try{
    const rows=await sbGet('recibos',`empresa=eq.${emp}&talonario=eq.${talo}&order=numero.desc&limit=1`);
    const maxRec=rows.length?(Number(rows[0].numero)||0):0;
    const t=taloFind(emp,talo); const ult=t?(Number(t.ultimo_nro)||0):0;
    return Math.max(maxRec,ult)+1;
  }catch(e){ return (parseInt(_reciHdr.numero)||0)+1; }
}
function reciFechaChange(){ _reciHdr.fecha=document.getElementById('rf-fec').value; }
function reciHdrCotizChange(){
  _reciHdr.cotCasio=reciParseNum(document.getElementById('rf-cot-casio')?.value||'1');
  _reciHdr.cotTressa=reciParseNum(document.getElementById('rf-cot-tressa')?.value||'1');
  _reciDeud.forEach(d=>{
    const info=reciMonInfo(d.fac_moneda,_reciHdr);
    d.cotizacion=info.cotiz; d.saldo=round2(d.saldo_orig*info.cotiz);
    if(d.abona>d.saldo) d.abona=d.saldo;
    d.abona_orig=info.cotiz>0?round2(d.abona/info.cotiz):0;
  });
  renderReciDeud(); reciReconcile();
}
function reciFillClienteList(){
  const dl=document.getElementById('rf-cli-list'); if(!dl) return;
  // "Razón social — código": el navegador filtra por lo que se escriba, así se
  // puede buscar por cualquiera de los dos (Ricardo, Oct 2026)
  dl.innerHTML=(CLIS||[]).map(c=>`<option value="${esc((c.CLI_RAZON||'').trim())} — ${esc((c.CLI_CODIGO||'').trim())}">`).join('');
}
function rfCliClear(){
  const el=document.getElementById('rf-cli'); if(!el || el.disabled) return;
  el.value=''; el.focus();
  reciClienteChange();
}
async function reciClienteChange(){
  const val=(document.getElementById('rf-cli').value||'').trim().toLowerCase();
  // Acepta "Razón — código", sólo el código o sólo la razón social
  const cod=(val.split('—').pop()||'').trim();
  const c=(CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toLowerCase()===cod)
       || (CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toLowerCase()===val)
       || (CLIS||[]).find(x=>(x.CLI_RAZON||'').trim().toLowerCase()===val);
  if(!c){ _reciHdr.cliente='';
    ['rf-domic','rf-local','rf-provin','rf-vend'].forEach(id=>{const el=document.getElementById(id); if(el) el.textContent='—';});
    _reciDeud=[]; renderReciDeud(); reciReconcile(); return;
  }
  _reciHdr.cliente=c.CLI_CODIGO;
  document.getElementById('rf-domic').textContent=c.CLI_DOMIC||'—';
  document.getElementById('rf-local').textContent=c.CLI_LOCAL||'—';
  document.getElementById('rf-provin').textContent=(PCIA[c.CLI_PROVIN]||c.CLI_PROVIN||'—');
  document.getElementById('rf-vend').textContent=reciVendDesc(c.CLI_VEND)||(c.CLI_VEND||'—');
  await ensureFacturas();   // facturas cargadas antes de buscar los deudores
  await facRefrescarCliente(c.CLI_CODIGO);   // saldos de ESE cliente frescos del server
  { const cf=await cliFresco(c.CLI_CODIGO); if(cf){
      document.getElementById('rf-domic').textContent=cf.CLI_DOMIC||'—';
      document.getElementById('rf-local').textContent=cf.CLI_LOCAL||'—';
      document.getElementById('rf-provin').textContent=(PCIA[cf.CLI_PROVIN]||cf.CLI_PROVIN||'—');
      document.getElementById('rf-vend').textContent=reciVendDesc(cf.CLI_VEND)||(cf.CLI_VEND||'—'); } }
  reciLoadDeudores();
  // Recibo con talonario CONTABLE: el cliente tiene que deber algo contable,
  // si no, no se puede seguir (Ricardo, Oct 2026)
  if(_reciMode==='A'){
    const t=(talosDeEmpresa(_reciHdr.empresa)||[]).find(x=>x.tipo===_reciHdr.talonario);
    const contable = t ? t.contable!==false : !_reciEsX();
    if(contable && !_reciDeud.some(d=>(Number(d.saldo_afip)||0)>0.005 || d._percep)){
      sgvAviso({ titulo:'El cliente no tiene saldo contable deudor', tipo:'adv',
        texto:`${(c.CLI_RAZON||'').trim()} no tiene comprobantes con saldo contable.\n\nCon un talonario contable el recibo tiene que cancelar saldo contable: elegí un talonario X u otro cliente.` });
      const el=document.getElementById('rf-cli'); if(el){ el.value=''; }
      _reciHdr.cliente='';
      ['rf-domic','rf-local','rf-provin','rf-vend'].forEach(id=>{const e=document.getElementById(id); if(e) e.textContent='—';});
      _reciDeud=[]; renderReciDeud(); reciReconcile();
      el?.focus();
    }
  }
}

// SÓLO CONTABLE: tipo Contable que baja depósito y NO stock (ej. HA6). No tiene
// deuda real: en el recibo se ve y se cobra sólo el saldo contable (Nov 2026)
function _reciSoloCont(nro){
  const n=String(nro||'').trim().toUpperCase();
  const ct=(typeof CTIPS!=='undefined'?CTIPS:[]).find(c=>(c.prefijo||'').toUpperCase()===n.substring(0,3) && (c.tipo||'').toUpperCase()===n.slice(-1));
  return !!(ct && ct.contable && ct.tab_fact && !ct.tab_stk);
}
function _reciEsSoloCont(){ return _reciDeud.some(d=>d._soloCont && (d.abona||0)>0); }

// ¿El tipo del comprobante es CONTABLE? (prefijo = 3 primeros caracteres + tipo = última letra)
function _reciTipoContable(nro){
  const n=String(nro||'').trim().toUpperCase();
  const ct=(typeof CTIPS!=='undefined'?CTIPS:[]).find(c=>(c.prefijo||'').toUpperCase()===n.substring(0,3) && (c.tipo||'').toUpperCase()===n.slice(-1));
  return ct ? !!ct.contable : true;
}

// ════════════════ EDITOR — grilla de deudores ════════════════
function reciLoadDeudores(){
  const cod=_reciHdr.cliente, emp=_reciHdr.empresa; _reciDeud=[];
  if(cod){
    // ¿El cliente tiene alguna deudora CONTABLE que además baja stock? Si la
    // hay, el talonario fiscal también puede asentar las no contables.
    // CONTABLE lo decide TIPOS DE COMPROBANTES (marca Contable), no "baja depósito":
    // hay tipos que bajan depósito y no son contables (Ricardo, Oct 2026)
    const esCont = f => !!f.fac_tab_fact && _reciTipoContable(f.fac_nro);
    const hayContableConStock = !_reciEsX() && (FACS||[]).some(f=>{
      const t=(f.fac_nro||'').trim().slice(-1);
      const mE=(f.fac_empresa? f.fac_empresa===emp : (f.fac_nro||'').startsWith(emp));
      return (f.fac_cli||'').trim()===cod.trim() && mE && ['F','D','R'].includes(t)
          && (f.fac_saldo||0)>0 && esCont(f) && !!f.fac_tab_stk;
    });
    (FACS||[]).forEach(f=>{
      const tipo=(f.fac_nro||'').trim().slice(-1);
      const esDeudor=['F','D','R'].includes(tipo);
      const mismaEmp=(f.fac_empresa? f.fac_empresa===emp : (f.fac_nro||'').startsWith(emp));
      // EL TIPO DE TALONARIO define qué comprobantes se pueden cobrar:
      //   "X"        → sólo los NO CONTABLES (no bajan depósito)
      //   los demás  → los CONTABLES y, si entre ellos hay alguno que TAMBIÉN
      //                BAJA STOCK, también los NO CONTABLES que bajan stock,
      //                para poder asentar esos pagos en el mismo recibo.
      // En el recibo fiscal, si el cliente tiene alguna contable que baja stock,
      // también entran los CHEQUES RECHAZADOS (tipo R): son deuda real no
      // contable, así que se cobran en el mismo recibo pero no aparecen en el
      // recibo impreso, que sólo muestra la parte contable.
      const esChqRech = tipo==='R';
      const okTipo = _reciEsX()
        ? !esCont(f)
        : (esCont(f)
           || (hayContableConStock && !!f.fac_tab_stk && !esCont(f))
           || (hayContableConStock && esChqRech));
      if((f.fac_cli||'').trim()===cod.trim() && mismaEmp && esDeudor && okTipo && (f.fac_saldo||0)>0){
        const soloC=_reciSoloCont(f.fac_nro);
        if(soloC && !((f.fac_saldo_afip||0)>0.005)) return;
        // Sólo contable: el saldo que se muestra y se cobra es el CONTABLE, en pesos
        const info=soloC ? { simbolo:'$', cotiz:1 } : reciMonInfo(f.fac_moneda,_reciHdr);
        const saldoOrig=round2(soloC ? (f.fac_saldo_afip||0) : (f.fac_saldo||0));
        _reciDeud.push({ fac_nro:f.fac_nro, fac_fec:f.fac_fec, fac_moneda:f.fac_moneda,
          simbolo:info.simbolo, saldo_orig:saldoOrig, cotizacion:info.cotiz,
          saldo:round2(saldoOrig*info.cotiz), abona:0, abona_orig:0,
          // Saldo CONTABLE: sólo existe si el comprobante BAJA DEPÓSITO.
          // Si no baja depo no es fiscal, así que no tiene parte contable y no
          // se muestra ni se calcula lo abonado contable.
          // …y sólo si el TIPO es CONTABLE (Tipos de Comprobantes) — Ricardo, Oct 2026
          saldo_afip: (f.fac_tab_fact && _reciTipoContable(f.fac_nro)) ? round2(f.fac_saldo_afip||0) : 0,
          abona_afip:0, _soloCont:soloC, ...(soloC?{ fac_moneda:'P' }:{}) });
      }
    });
    // Si no quedó ninguno pero el cliente SÍ debe del otro tipo, el talonario
    // elegido no corresponde: hay que avisarlo en vez de mostrar la lista vacía.
    _reciTipoNoCorresponde = !_reciDeud.length && (FACS||[]).some(f=>{
      const tipo=(f.fac_nro||'').trim().slice(-1);
      const mismaEmp=(f.fac_empresa? f.fac_empresa===emp : (f.fac_nro||'').startsWith(emp));
      return (f.fac_cli||'').trim()===cod.trim() && mismaEmp
          && ['F','D','R'].includes(tipo) && (f.fac_saldo||0)>0
          && (_reciEsX() ? esCont(f) : !esCont(f));
    });
    // PERCEPCIONES en pesos de facturas en otra moneda: renglón aparte, se pagan
    // cuando el cliente quiera (Ricardo, Nov 2026). Van en el recibo contable (son de lo facturado).
    if(!_reciEsX()) (FACS||[]).forEach(f=>{
      const mismaEmp=(f.fac_empresa? f.fac_empresa===emp : (f.fac_nro||'').startsWith(emp));
      const ps=round2(Number(f.fac_percep_saldo)||0);
      if((f.fac_cli||'').trim()===cod.trim() && mismaEmp && !f.fac_anul && ps>0.005)
        _reciDeud.push({ fac_nro:f.fac_nro, fac_fec:f.fac_fec, fac_moneda:'P', simbolo:'$', saldo_orig:ps, cotizacion:1,
          saldo:ps, abona:0, abona_orig:0, saldo_afip:0, abona_afip:0, _percep:true });
    });
    // De la más vieja a la más nueva (Ricardo, Oct 2026)
    _reciDeud.sort((a,b)=>String(a.fac_fec||'').localeCompare(String(b.fac_fec||'')) || String(a.fac_nro||'').localeCompare(String(b.fac_nro||'')));
  }
  renderReciDeud(); reciReconcile();
}
// Columnas de la grilla de comprobantes deudores: se reparten TODO el ancho y
// los importes no se cortan en dos renglones (Ricardo, Oct 2026). Los títulos
// y los totales están en index.html con el ancho fijo viejo: se les aplica el
// mismo molde acá, así quedan siempre alineados.
const RECI_DEUD_TPL='minmax(110px,1fr) 72px minmax(120px,1.3fr) minmax(100px,1fr) 56px minmax(120px,1.3fr) minmax(110px,1.1fr) minmax(120px,1.3fr) minmax(110px,1.1fr)';
function reciDeudMolde(){
  document.querySelectorAll('[style*="92px 60px 92px 84px 70px 96px 92px 96px 92px"]')
    .forEach(e=>{ e.style.gridTemplateColumns=RECI_DEUD_TPL; e.style.whiteSpace='nowrap'; });
}
function renderReciDeud(){
  reciDeudMolde();
  const body=document.getElementById('rf-deud-body'); if(!body) return;
  if(!_reciDeud.length){
    body.innerHTML = _reciTipoNoCorresponde
      ? `<div style="padding:14px;background:#7f1d1d;color:#fff;border-radius:6px;font-size:13px;font-weight:600">
           ⛔ No corresponde este tipo de Recibo
           <div style="font-weight:400;font-size:12px;margin-top:4px;opacity:.9">
             El cliente sólo tiene deuda de comprobantes ${_reciEsX()?'contables':'no contables'}.
             Elegí ${_reciEsX()?'otro talonario':'el talonario "X"'}.
           </div>
         </div>`
      : '<div class="empty" style="padding:14px">Sin comprobantes deudores</div>';
  }
  else body.innerHTML=_reciDeud.map((d,i)=>{
    const fec=_reciFecha(d.fac_fec);
    const esPeso=(RECI_MON_COTIZ[d.fac_moneda]||'')==='pesos';
    const cotizCell = esPeso
      ? `<span style="text-align:right;color:var(--t3)">1,00</span>`
      : `<input type="text" value="${reciFmt(d.cotizacion)}" onclick="event.stopPropagation()" onchange="reciCotizInput(${i},this.value)" onfocus="this.select()" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}" style="text-align:right;font-family:var(--mono);font-size:12px;height:24px">`;
    // Parte CONTABLE: el saldo es informativo; lo que se abona se propone por
    // proporción pero se puede cambiar (queda marcado con `_afipManual` para
    // que el server respete el valor en vez de recalcularlo).
    const sAfip = Number(d.saldo_afip) || 0;
    const aAfip = (d.abona_afip === undefined || d.abona_afip === null)
      ? reciAbonaAfipAuto(d) : d.abona_afip;
    // Fondo distinto al del abono real: son dos cosas que no hay que confundir
    const cellAfip = sAfip > 0
      ? `<input type="text" value="${reciFmt(aAfip)}" onclick="event.stopPropagation()" onchange="reciAbonaAfipInput(${i},this.value)" onfocus="this.select()" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}" style="text-align:right;font-family:var(--mono);font-size:12px;height:24px;background:#3b2a5c;color:#e9d5ff;border-color:#6d28d9">`
      : `<span style="text-align:right;color:var(--t3)">—</span>`;
    if(d._soloCont){
      // SÓLO CONTABLE (ej. HA6): sin parte real; se ve y se carga sólo lo contable
      const v=`<span style="text-align:right;color:var(--t3)">—</span>`;
      return `<div onclick="reciAplicarFila(${i})" title="Comprobante sólo contable: clic para aplicar" style="display:grid;grid-template-columns:${RECI_DEUD_TPL};white-space:nowrap;gap:6px;align-items:center;padding:4px 8px;border-bottom:1px solid var(--b1);font-size:12px;font-family:var(--mono);cursor:pointer">
        <span style="color:var(--acc)">${esc(d.fac_nro)} <span style="font-size:9px;background:#3b2a5c;color:#e9d5ff;padding:0 4px;border-radius:3px">CONT</span></span>
        <span style="color:var(--t2)">${fec}</span>
        ${v}${v}${v}${v}${v}
        <span style="text-align:right;color:var(--txt);font-weight:600">$ ${reciFmt(sAfip)}</span>
        <span style="display:flex;align-items:center;gap:2px;min-width:0"><input type="text" value="${reciFmt(d.abona||0)}" onclick="event.stopPropagation()" onchange="reciAbonaSoloInput(${i},this.value)" onfocus="this.select()" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}" style="flex:1;min-width:0;text-align:right;font-family:var(--mono);font-size:12px;height:24px;background:#3b2a5c;color:#e9d5ff;border-color:#6d28d9">${_reciTacho(d,i)}</span>
      </div>`;
    }
    const _tagP = d._percep ? ` <span style="font-size:9px;background:#0f766e;color:#fff;padding:0 4px;border-radius:3px" title="Percepciones en pesos de esta factura">PERCEP</span>` : '';
    return `<div onclick="reciAplicarFila(${i})" title="Clic para aplicar: ofrece el saldo del comprobante o lo que falta del saldo a aplicar" style="display:grid;grid-template-columns:${RECI_DEUD_TPL};white-space:nowrap;gap:6px;align-items:center;padding:4px 8px;border-bottom:1px solid var(--b1);font-size:12px;font-family:var(--mono);cursor:pointer">
      <span style="color:var(--acc)">${esc(d.fac_nro)}${_tagP}</span>
      <span style="color:var(--t2)">${fec}</span>
      <span style="text-align:right">${esc(d.simbolo)} ${reciFmt(d.saldo_orig)}</span>
      <span style="text-align:right;color:var(--t3)">${esc(d.simbolo)} ${reciFmt(d.abona_orig)}</span>
      ${cotizCell}
      <span style="text-align:right">$ ${reciFmt(d.saldo)}</span>
      <span style="display:flex;align-items:center;gap:2px;min-width:0"><input type="text" value="${reciFmt(d.abona)}" onclick="event.stopPropagation()" onchange="reciAbonaInput(${i},this.value)" onfocus="this.select()" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}" style="flex:1;min-width:0;text-align:right;font-family:var(--mono);font-size:12px;height:24px;background:var(--s3)">${_reciTacho(d,i)}</span>
      <span style="text-align:right;color:${sAfip>0?'var(--t2)':'var(--t3)'}">${sAfip>0?'$ '+reciFmt(sAfip):'—'}</span>
      ${cellAfip}
    </div>`;
  }).join('');
  // Los sólo contables (ej. HA6) no tienen saldo real: no suman en los totales reales
  const ts=document.getElementById('rf-tot-saldo'); if(ts) ts.textContent='$ '+reciFmt(_reciDeud.reduce((s,d)=>s+(d._soloCont?0:(d.saldo||0)),0));
  const ta=document.getElementById('rf-tot-abona'); if(ta) ta.textContent='$ '+reciFmt(_reciDeud.reduce((s,d)=>s+(d._soloCont?0:(d.abona||0)),0));
  // Abona orig.: suma por moneda (Ricardo, 29/12/2026); si hay varias, una al lado de la otra
  const tao=document.getElementById('rf-tot-abona-orig');
  if(tao){ const m={}; _reciDeud.forEach(d=>{ if(d._soloCont) return; const k=d.simbolo||'$'; m[k]=(m[k]||0)+(Number(d.abona_orig)||0); });
    tao.textContent=Object.keys(m).map(k=>k+' '+reciFmt(round2(m[k]))).join(' · '); }
  const tsa=document.getElementById('rf-tot-saldo-afip');
  if(tsa) tsa.textContent='$ '+reciFmt(_reciDeud.reduce((s,d)=>s+(Number(d.saldo_afip)||0),0));
  const taa=document.getElementById('rf-tot-abona-afip');
  if(taa) taa.textContent='$ '+reciFmt(reciTotAbonadoAfip());
}
// ¿El talonario del recibo es de tipo "X"? Esos sólo cobran comprobantes no
// fiscales (bajan stock, no depósito).
// true cuando el cliente debe, pero del OTRO tipo que el talonario elegido
let _reciTipoNoCorresponde = false;

function _reciEsX(){
  return (_reciHdr?.talonario||'').toUpperCase().includes('X');
}

// Cuánto del saldo CONTABLE cancelaría este abono, por proporción. Es la
// propuesta automática: el usuario puede cambiarla.
function reciAbonaAfipAuto(d){
  const sAfip=Number(d.saldo_afip)||0;
  const sOrig=Number(d.saldo_orig)||0;
  if(sAfip<=0 || sOrig<=0) return 0;
  return round2(sAfip * ((Number(d.abona_orig)||0) / sOrig));
}
// Si el usuario lo cambia a mano queda fijo: el server respeta el valor.
function reciAbonaAfipInput(i,val){
  const d=_reciDeud[i]; if(!d) return;
  let a=reciParseNum(val); if(a<0) a=0;
  const tope=Number(d.saldo_afip)||0;
  if(a>tope) a=tope;
  d.abona_afip=round2(a);
  d._afipManual=true;
  renderReciDeud(); reciReconcile();
}
function reciTotAbonadoAfip(){
  return round2(_reciDeud.reduce((s,d)=>{
    const v=(d.abona_afip===undefined||d.abona_afip===null)?reciAbonaAfipAuto(d):d.abona_afip;
    return s+(Number(v)||0);
  },0));
}

function reciAbonaInput(i,val){
  const d=_reciDeud[i]; if(!d) return;
  let a=reciParseNum(val); if(a<0)a=0;
  // tope = menor entre el saldo del comprobante y lo que falta para llegar al total de instrumentos
  const disponible=Math.max(0, round2(reciTotInstrumentos() - (reciTotAplicado() - (d.abona||0))));
  const tope=Math.min(d.saldo, disponible);
  if(a>tope) a=tope;
  d.abona=round2(a); d.abona_orig=d.cotizacion>0?round2(d.abona/d.cotizacion):0;
  // El contable sigue al real, salvo que se haya cargado a mano
  if(!d._afipManual) d.abona_afip=reciAbonaAfipAuto(d);
  renderReciDeud(); reciReconcile();
}
// Al clickear el comprobante: ofrecer el menor entre saldo y lo que falta de instrumentos
// Abono de un comprobante sólo contable: real = contable = lo cargado
function reciAbonaSoloInput(i,val){
  const d=_reciDeud[i]; if(!d) return;
  let a=reciParseNum(val); if(a<0) a=0;
  const tope=Number(d.saldo_afip)||0; if(a>tope) a=tope;
  d.abona=d.abona_orig=d.abona_afip=round2(a); d._afipManual=true;
  renderReciDeud(); reciReconcile();
}
// 🗑 en el renglón: deja en 0 lo aplicado a ese comprobante (Ricardo, 29/12/2026)
function _reciTacho(d,i){
  if(_reciReadonly) return '';
  const hay=(Number(d.abona)||0)>0 || (Number(d.abona_afip)||0)>0;
  // Siempre ocupa su lugar (alineado); sólo se ve y funciona si hay algo aplicado
  return `<button type="button" tabindex="-1" title="Desaplicar: poner en 0 lo aplicado a este comprobante" onclick="event.stopPropagation();reciAbonaCero(${i})" style="background:none;border:none;cursor:pointer;padding:0 2px;font-size:15px;line-height:1;flex:0 0 auto;${hay?'':'visibility:hidden'}">🗑</button>`;
}
function reciAbonaCero(i){
  const d=_reciDeud[i]; if(!d) return;
  d.abona=0; d.abona_orig=0; d.abona_afip=0; d._afipManual=false;
  renderReciDeud(); reciReconcile();
}
function reciAplicarFila(i){
  if(_reciReadonly) return;
  const d=_reciDeud[i]; if(!d) return;
  const disponible=Math.max(0, round2(reciTotInstrumentos() - (reciTotAplicado() - (d.abona||0))));
  d.abona=round2(Math.min(d.saldo, disponible));
  d.abona_orig=d.cotizacion>0?round2(d.abona/d.cotizacion):0;
  // Al aplicar, el contable se propone por proporción junto con el real
  d.abona_afip=reciAbonaAfipAuto(d);
  d._afipManual=false;
  renderReciDeud(); reciReconcile();
}
function reciCotizInput(i,val){
  const d=_reciDeud[i]; if(!d) return;
  let c=reciParseNum(val); if(c<1)c=1; d.cotizacion=c;
  d.saldo=round2(d.saldo_orig*c); if(d.abona>d.saldo)d.abona=d.saldo;
  d.abona_orig=round2(d.abona/c);
  if(!d._afipManual) d.abona_afip=reciAbonaAfipAuto(d);
  renderReciDeud(); reciReconcile();
}

// ════════════════ A/Cuenta ════════════════
// Líneas de plata recibida que NO se aplican a ninguna factura (queda a cuenta).
function renderReciACuenta(){
  const body=document.getElementById('rf-acta-body'); if(!body) return;
  if(!_reciACuenta.length){ body.innerHTML='<div class="empty" style="padding:8px;font-size:11px">Sin A/Cuenta</div>'; }
  else body.innerHTML=_reciACuenta.map((a,i)=>`
    <div style="display:grid;grid-template-columns:1fr 84px 120px 110px 30px;gap:6px;align-items:center;padding:4px 8px;border-bottom:1px solid var(--b1);font-size:12px;font-family:var(--mono);color:var(--wrn,#c8860a)">
      <span>A/CUENTA · ${esc(a.moneda||'')}</span>
      <span style="text-align:right">${reciFmt(a.cotizacion)}</span>
      <span style="text-align:right">${esc(a.simbolo||'')} ${reciFmt(a.importe)}</span>
      <span style="text-align:right">$ ${reciFmt(a.abona)}</span>
      <button onclick="reciDelACuenta(${i})" title="Quitar" ${_reciReadonly?'disabled':''} style="background:none;border:none;color:var(--red);cursor:pointer;font-size:14px">✕</button>
    </div>`).join('');
  const t=document.getElementById('rf-tot-acta'); if(t) t.textContent='$ '+reciFmt(reciTotACuenta());
}
function reciDelACuenta(i){
  if(_reciReadonly) return;
  _reciACuenta.splice(i,1);
  renderReciACuenta(); reciReconcile();
}
// Diálogo: agregar una línea A/Cuenta (moneda + cotización + importe)
function reciAddACuenta(){
  if(_reciReadonly) return;
  const monedas=(TABLAS['MONE']||[]);
  const ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:10000';
  const box=document.createElement('div');
  box.style.cssText='background:var(--s2,#fff);color:var(--t1,#111);border:1px solid var(--b1,#ccc);border-radius:10px;padding:20px;min-width:320px;box-shadow:0 10px 40px rgba(0,0,0,.35);font-family:sans-serif';
  const opts=monedas.map(m=>`<option value="${m.CODIGO}">${m.CODIGO} — ${m.DETALLE||''}</option>`).join('');
  box.innerHTML='<div style="font-size:15px;font-weight:700;margin-bottom:12px">➕ A/Cuenta</div>'
    +'<label style="font-size:12px;color:var(--t2)">Moneda</label>'
    +`<select id="ac-mon" style="width:100%;margin:3px 0 10px;padding:7px">${opts}</select>`
    +'<label style="font-size:12px;color:var(--t2)">Cotización</label>'
    +'<input id="ac-cot" type="text" style="width:100%;margin:3px 0 10px;padding:7px;text-align:right;font-family:monospace">'
    +'<label style="font-size:12px;color:var(--t2)">Importe (en esa moneda)</label>'
    +'<input id="ac-imp" type="text" value="0,00" style="width:100%;margin:3px 0 12px;padding:7px;text-align:right;font-family:monospace">'
    +'<div id="ac-pesos" style="font-size:12px;color:var(--t2);margin-bottom:14px">En pesos: $ 0,00</div>'
    +'<div style="display:flex;gap:8px;justify-content:flex-end"><button id="ac-cancel" class="btn">Cancelar</button><button id="ac-ok" class="btn pri">Agregar</button></div>';
  ov.appendChild(box); document.body.appendChild(ov);
  const selMon=box.querySelector('#ac-mon'), inpCot=box.querySelector('#ac-cot'), inpImp=box.querySelector('#ac-imp'), lblPesos=box.querySelector('#ac-pesos');
  // Se PROPONE el saldo que todavía no se aplicó (instrumentos − lo repartido),
  // convertido a la moneda elegida. Los instrumentos siempre son pesos, así que
  // el saldo se divide por la cotización (Ricardo, Sep 2026).
  const sinAplicar = () => Math.max(0, round2(reciTotInstrumentos() - reciTotAplicado()));
  const recalc=()=>{ const c=reciParseNum(inpCot.value), im=reciParseNum(inpImp.value); lblPesos.textContent='En pesos: $ '+reciFmt(round2(im*c)); };
  const proponer=()=>{
    const c=Math.max(1, reciParseNum(inpCot.value));
    inpImp.value=reciFmt(round2(sinAplicar()/c));
    recalc();
  };
  const setCot=()=>{ inpCot.value=reciFmt(reciMonInfo(selMon.value,_reciHdr).cotiz); proponer(); };
  selMon.onchange=setCot;
  inpCot.oninput=()=>{ proponer(); };          // al cambiar la cotización se recalcula el importe
  inpImp.oninput=recalc; inpImp.onfocus=function(){this.select()};
  setCot();
  setTimeout(()=>{ inpImp.focus(); inpImp.select(); }, 30);
  const cerrar=()=>{ if(ov.parentNode) document.body.removeChild(ov); };
  box.querySelector('#ac-cancel').onclick=cerrar;
  ov.onclick=(e)=>{ if(e.target===ov) cerrar(); };
  box.querySelector('#ac-ok').onclick=()=>{
    const moneda=selMon.value;
    const cotizacion=Math.max(1, reciParseNum(inpCot.value));
    const importe=round2(reciParseNum(inpImp.value));
    if(importe<=0){ toast('Ingresá un importe','err'); return; }
    _reciACuenta.push({ moneda, cotizacion, importe, abona:round2(importe*cotizacion), simbolo:reciMonInfo(moneda,_reciHdr).simbolo });
    cerrar(); renderReciACuenta(); reciReconcile();
  };
}

// ════════════════ EDITOR — instrumentos ════════════════
// ── CARGA RÁPIDA DE INSTRUMENTOS (Ricardo, Oct 2026) ─────────────────
// Vale igual para CHEQUES, TRANSFERENCIAS y RETENCIONES:
//   · ENTER = TAB en todos los campos (fecha, número, importe, Fís., Prop.,
//     código). En el último campo del último renglón NO da de alta: se queda.
//   · El alta es SÓLO con "+" o el botón Alta: renglón nuevo con el cursor en
//     su primer campo (Ricardo, Oct 2026).
//   · El campo donde se está cargando se ve resaltado (amarillo + borde azul).
//   · El primer renglón arranca con la fecha de HOY; del segundo en adelante
//     se copia el anterior (cheque: fecha, importe, Fís., Prop.;
//     transferencia: fecha e importe; retención: código e importe).
//   · Ningún importe puede ser 0 ni negativo.
//   · 🗑 borra el renglón.
//   · Cambiar un dato NO redibuja la lista: así no se pierde el cursor.
const RECI_IBODY={cheq:'rf-cheq-body',transf:'rf-transf-body',reten:'rf-reten-body'};
const RECI_IENTER=' onkeydown="reciInstEnter(event,this)"';
function reciHoyIso(){ const h=new Date(); return h.getFullYear()+'-'+String(h.getMonth()+1).padStart(2,'0')+'-'+String(h.getDate()).padStart(2,'0'); }
function reciInstVisible(){ for(const k in RECI_IBODY){ const b=document.getElementById(RECI_IBODY[k]); if(b&&b.offsetParent!==null) return k; } return null; }
function reciInstCampos(k){ return [...document.querySelectorAll('#'+RECI_IBODY[k]+' [data-nav]')].filter(x=>!x.disabled); }
function reciInstSel(e){ setTimeout(()=>{ if(typeof e.select==='function') e.select(); },40); }
function reciInstFoco(k,i){ setTimeout(()=>{ const e=document.querySelector(`#${RECI_IBODY[k]} [data-nav="${i}-0"]`); if(e){ e.focus(); reciInstSel(e); } },0); }
function reciInstSubs(){
  [['rf-cheq-sub',_reciCheques],['rf-transf-sub',_reciTransf],['rf-reten-sub',_reciRetenc]].forEach(([id,a])=>{
    const s=document.getElementById(id); if(s) s.textContent='$ '+reciFmt(a.reduce((x,y)=>x+(y.importe||0),0)); });
}
function reciInstDel(fn,i){ return `<button type="button" class="inst-del" tabindex="-1" onclick="${fn}(${i})" title="Borrar este renglón">🗑</button>`; }
// Importe: mayor a cero o no se acepta (vuelve al anterior y queda en el campo)
function reciInstImp(o,k,i,val){
  const e=document.querySelector(`#${RECI_IBODY[k]} [data-imp="${i}"]`), v=reciParseNum(val);
  if(!(v>0)){ toast('El importe tiene que ser mayor a cero','err');
    if(e){ e.value=reciFmt(o.importe); setTimeout(()=>{ e.focus(); e.select(); },0); } return false; }
  o.importe=v; if(e) e.value=reciFmt(v); return true;
}
// Lo que se estaba escribiendo se graba antes de un alta
function reciInstCommit(){
  const a=document.activeElement;
  if(a&&a.dataset&&a.dataset.nav&&!a._mask&&a.type!=='checkbox') a.dispatchEvent(new Event('change',{bubbles:true}));
}
function reciInstAlta(k){ if(k==='cheq') reciAddCheque(); else if(k==='transf') reciAddTransf(); else reciAddRetenc(); }
// ENTER = TAB. La fecha la maneja sgvFecha (ui.js), que ya pasa al siguiente.
function reciInstEnter(e,el){
  if(e.key!=='Enter') return;
  e.preventDefault(); e.stopPropagation();
  if(el.dataset.imp && !(reciParseNum(el.value)>0)){ el.dispatchEvent(new Event('change',{bubbles:true})); return; }
  if(el.type!=='checkbox'&&el.tagName!=='SELECT') el.dispatchEvent(new Event('change',{bubbles:true}));
  const k=reciInstVisible(); if(!k) return;
  const l=reciInstCampos(k), sig=l[l.indexOf(el)+1];
  if(sig){ sig.focus(); reciInstSel(sig); }     // en el último se queda: el alta es con "+" o Alta
}
// "+" = Alta en la ventana de instrumento que esté abierta; y el resaltado del foco
(function(){
  document.addEventListener('keydown',e=>{
    if(e.key!=='+') return; const k=reciInstVisible(); if(!k) return;
    e.preventDefault(); e.stopPropagation(); reciInstAlta(k);
  },true);
  const st=document.createElement('style');
  st.textContent='#inst-body input:focus,#inst-body select:focus{background:#fff6cc !important;outline:2px solid #0a58ca;outline-offset:0}'
    +'#inst-body input[type=checkbox]:focus{outline:2px solid #0a58ca;outline-offset:2px}'
    +'.inst-del{border:none;background:none;cursor:pointer;font-size:15px;padding:0;opacity:.75}.inst-del:hover{opacity:1}';
  document.head.appendChild(st);
})();

// ── TRANSFERENCIAS ──
function reciAddTransf(){ reciInstCommit(); const u=_reciTransf[_reciTransf.length-1];
  _reciTransf.push(u?{fecha:u.fecha,importe:u.importe||0}:{fecha:reciHoyIso(),importe:0});
  renderReciTransf(); reciReconcile(); reciInstFoco('transf',_reciTransf.length-1); }
function reciDelTransf(i){ _reciTransf.splice(i,1); renderReciTransf(); reciReconcile(); }
function reciTransfInput(i,campo,val){ const t=_reciTransf[i]; if(!t) return;
  if(campo==='importe'){ if(!reciInstImp(t,'transf',i,val)) return; } else t.fecha=val;
  reciInstSubs(); reciReconcile(); }
function renderReciTransf(){
  const b=document.getElementById('rf-transf-body'); if(!b) return;
  b.innerHTML=_reciTransf.map((t,i)=>`<div style="display:grid;grid-template-columns:1fr 1fr 22px;gap:6px;align-items:center;padding:3px 0">
    <input type="date" data-nav="${i}-0" value="${t.fecha||''}" onchange="reciTransfInput(${i},'fecha',this.value)" style="height:24px;font-size:12px">
    <input type="text" data-nav="${i}-1" data-imp="${i}" value="${reciFmt(t.importe)}" onchange="reciTransfInput(${i},'importe',this.value)" onfocus="this.select()"${RECI_IENTER} style="height:24px;text-align:right;font-family:var(--mono);font-size:12px">
    ${reciInstDel('reciDelTransf',i)}
  </div>`).join('');
  reciInstSubs();
}

// ── CHEQUES ──
function reciAddCheque(){ reciInstCommit(); const u=_reciCheques[_reciCheques.length-1];
  _reciCheques.push(u?{fecha:u.fecha,numero:'',importe:u.importe||0,fisico:!!u.fisico,propio:!!u.propio}
                     :{fecha:reciHoyIso(),numero:'',importe:0,fisico:true,propio:false});
  renderReciCheques(); reciReconcile(); reciInstFoco('cheq',_reciCheques.length-1); }
function reciDelCheque(i){
  if(_reciCheques[i]?.bloqueado){ toast('El cheque ya salió de cartera: no se puede quitar','err'); return; }
  _reciCheques.splice(i,1); renderReciCheques(); reciReconcile(); }
function reciChequeInput(i,campo,val,checked){
  const c=_reciCheques[i]; if(!c) return;
  if(c.bloqueado){ toast('El cheque ya salió de cartera: no se puede modificar','err'); renderReciCheques(); return; }
  if(campo==='importe'){ if(!reciInstImp(c,'cheq',i,val)) return; }
  else if(campo==='fisico'){ c.fisico=checked; _reciChequesTodosSync(); }
  else if(campo==='propio'){ c.propio=checked; _reciChequesTodosSync(); }
  else if(campo==='numero'){ c.numero=(val||'').replace(/\D/g,'').slice(0,4);
    const e=document.querySelector(`#rf-cheq-body [data-nav="${i}-1"]`); if(e) e.value=c.numero; }
  else c.fecha=val;
  reciInstSubs(); reciReconcile();
}
// Tilde del título: marca o desmarca Fís. / Prop. en todos (menos los bloqueados)
function reciChequesTodos(campo, on){
  _reciCheques.forEach(c=>{ if(!c.bloqueado) c[campo]=!!on; });
  renderReciCheques(); reciReconcile();
}
function _reciChequesTodosSync(){
  [['fisico','rf-cheq-allfis'],['propio','rf-cheq-allprop']].forEach(([k,id])=>{
    const e=document.getElementById(id); if(!e) return;
    const l=_reciCheques.filter(c=>!c.bloqueado), n=l.filter(c=>c[k]).length;
    e.checked = l.length>0 && n===l.length; e.indeterminate = n>0 && n<l.length;
  });
}
function renderReciCheques(){
  const b=document.getElementById('rf-cheq-body'); if(!b) return;
  b.innerHTML=_reciCheques.map((c,i)=>{
    // Cheque que ya salió de cartera: se muestra, pero no se toca
    const bl=!!c.bloqueado, dis=bl?' disabled':'';
    const tit=bl?` title="El cheque está ${esc(c.estado)}: no se modifica desde el recibo"`:'';
    return `<div style="display:grid;grid-template-columns:1.1fr 0.7fr 1fr 40px 40px 22px;gap:6px;align-items:center;padding:3px 0${bl?';opacity:.65':''}"${tit}>
    <input type="date" data-nav="${i}-0" value="${c.fecha||''}" onchange="reciChequeInput(${i},'fecha',this.value)" style="height:24px;font-size:12px"${dis}>
    <input type="text" data-nav="${i}-1" maxlength="4" value="${esc(c.numero||'')}" placeholder="0000" onchange="reciChequeInput(${i},'numero',this.value)" onfocus="this.select()"${RECI_IENTER} style="height:24px;font-size:12px;font-family:var(--mono)"${dis}>
    <input type="text" data-nav="${i}-2" data-imp="${i}" value="${reciFmt(c.importe)}" onchange="reciChequeInput(${i},'importe',this.value)" onfocus="this.select()"${RECI_IENTER} style="height:24px;text-align:right;font-family:var(--mono);font-size:12px"${dis}>
    <input type="checkbox" data-nav="${i}-3" ${c.fisico?'checked':''} onchange="reciChequeInput(${i},'fisico',null,this.checked)"${RECI_IENTER} title="Físico"${dis}>
    <input type="checkbox" data-nav="${i}-4" ${c.propio?'checked':''} onchange="reciChequeInput(${i},'propio',null,this.checked)"${RECI_IENTER} title="Propio"${dis}>
    ${bl ? '<span title="Fuera de cartera" style="text-align:center;color:var(--t3)">🔒</span>' : reciInstDel('reciDelCheque',i)}
  </div>`;}).join('');
  reciInstSubs(); _reciChequesTodosSync();
}

// ── RETENCIONES ──
function reciAddRetenc(){ reciInstCommit(); const u=_reciRetenc[_reciRetenc.length-1];
  _reciRetenc.push(u?{codigo:u.codigo,importe:u.importe||0}:{codigo:(RETES[0]?.codigo||''),importe:0});
  renderReciRetenc(); reciReconcile(); reciInstFoco('reten',_reciRetenc.length-1); }
function reciDelRetenc(i){ _reciRetenc.splice(i,1); renderReciRetenc(); reciReconcile(); }
function reciRetencInput(i,campo,val){ const r=_reciRetenc[i]; if(!r) return;
  if(campo==='importe'){ if(!reciInstImp(r,'reten',i,val)) return; } else r.codigo=val;
  reciInstSubs(); reciReconcile(); }
function renderReciRetenc(){
  const b=document.getElementById('rf-reten-body'); if(!b) return;
  b.innerHTML=_reciRetenc.map((r,i)=>{
    const opts=(RETES||[]).map(x=>`<option value="${esc(x.codigo)}" ${x.codigo===r.codigo?'selected':''}>${esc(x.codigo)} — ${esc(x.descripcion||'')}</option>`).join('');
    return `<div style="display:grid;grid-template-columns:1.6fr 1fr 22px;gap:6px;align-items:center;padding:3px 0">
      <select data-nav="${i}-0" onchange="reciRetencInput(${i},'codigo',this.value)"${RECI_IENTER} style="height:24px;font-size:12px">${opts}</select>
      <input type="text" data-nav="${i}-1" data-imp="${i}" value="${reciFmt(r.importe)}" onchange="reciRetencInput(${i},'importe',this.value)" onfocus="this.select()"${RECI_IENTER} style="height:24px;text-align:right;font-family:var(--mono);font-size:12px">
      ${reciInstDel('reciDelRetenc',i)}
    </div>`;
  }).join('');
  reciInstSubs();
}

// ════════════════ Reconciliación ════════════════
function reciTotAbonado(){ return round2(_reciDeud.reduce((s,d)=>s+(d.abona||0),0)); }
function reciTotACuenta(){ return round2(_reciACuenta.reduce((s,a)=>s+(a.abona||0),0)); }
// Lo aplicado total = repartido en facturas + A/Cuenta (ambos consumen instrumentos)
function reciTotAplicado(){ return round2(reciTotAbonado()+reciTotACuenta()); }

// ── CON QUÉ PAGA: una fila de tarjetas con el total de cada instrumento ──
// El detalle se abre en un popup: el bloque vive oculto en `rf-guarda` y se
// MUEVE al popup al abrirlo, así los render siguen apuntando a los mismos ids
// y no hay que duplicar nada (Ricardo, Sep 2026).
const RECI_INST = {
  transf: { tit:'Transferencias', box:'rf-box-transf', tot:()=>_reciTransf.reduce((a,x)=>a+(x.importe||0),0), n:()=>_reciTransf.length },
  cheq:   { tit:'Cheques',        box:'rf-box-cheq',   tot:()=>_reciCheques.reduce((a,x)=>a+(x.importe||0),0), n:()=>_reciCheques.length },
  reten:  { tit:'Retenciones',    box:'rf-box-reten',  tot:()=>_reciRetenc.reduce((a,x)=>a+(x.importe||0),0),  n:()=>_reciRetenc.length },
  acta:   { tit:'A/Cuenta',       box:'rf-box-acta',   tot:()=>reciTotACuenta(), n:()=>(_reciACuenta||[]).length }
};
let _reciInstAbierto = null;

// Sin CLIENTE elegido no se cargan instrumentos (Ricardo, Dic 2026)
function _reciSinCliente(){
  if(typeof _reciReadonly!=='undefined' && _reciReadonly) return false;
  if(_reciHdr && String(_reciHdr.cliente||'').trim()) return false;
  toast('Elegí primero el cliente del recibo','err');
  setTimeout(()=>document.getElementById('rf-cli')?.focus(), 50);
  return true;
}
function reciAbrirInst(k){
  if(_reciSinCliente()) return;
  const d=RECI_INST[k]; if(!d) return;
  const box=document.getElementById(d.box), body=document.getElementById('inst-body');
  if(!box||!body) return;
  body.innerHTML=''; body.appendChild(box); box.style.display='';
  document.getElementById('inst-tit').textContent=d.tit;
  document.getElementById('inst-tot').textContent='$ '+reciFmt(d.tot());
  _reciInstAbierto=k;
  document.getElementById('ov-inst').classList.add('open');
}
function reciCerrarInst(){
  const d=RECI_INST[_reciInstAbierto];
  if(d){
    const box=document.getElementById(d.box), guarda=document.getElementById('rf-guarda');
    if(box&&guarda) guarda.appendChild(box);
  }
  _reciInstAbierto=null;
  closeOv('ov-inst');
  reciReconcile();
}

// Cantidad de renglones de cada instrumento y total de la fila
function reciInstSync(){
  for(const k in RECI_INST){
    const n=RECI_INST[k].n(), e=document.getElementById('rf-n-'+k);
    if(e) e.textContent = n>0 ? n : '';
  }
  const tot=document.getElementById('rf-paga-tot');
  if(tot) tot.textContent='$ '+reciFmt(reciTotInstrumentos());
  // Total del bloque azul: lo que el cliente debe en los comprobantes listados
  const deb=document.getElementById('rf-debe-tot');
  if(deb) deb.textContent='$ '+reciFmt(_reciDeud.reduce((a,d)=>a+(d._soloCont?(Number(d.saldo_afip)||0):(Number(d.saldo)||0)),0));
  if(_reciInstAbierto){
    const t=document.getElementById('inst-tot');
    if(t) t.textContent='$ '+reciFmt(RECI_INST[_reciInstAbierto].tot());
  }
}
function reciTotInstrumentos(){
  const efe=reciParseNum(document.getElementById('rf-efectivo')?.value||'0');
  const aju=reciParseNum(document.getElementById('rf-ajuste')?.value||'0');
  const t=_reciTransf.reduce((s,x)=>s+(x.importe||0),0);
  const c=_reciCheques.reduce((s,x)=>s+(x.importe||0),0);
  const r=_reciRetenc.reduce((s,x)=>s+(x.importe||0),0);
  const cv=reciParseNum(document.getElementById('rf-chqvar')?.value||'0');
  return round2(efe+aju+t+c+r+cv);
}
function reciReconcile(){
  setTimeout(reciInstSync, 0);
  { const w=document.getElementById('rf-chqvar-wrap'), cv=document.getElementById('rf-chqvar');
    const hay=_reciDeud.some(d=>d._soloCont);
    const on=hay || reciParseNum(cv?.value||'0')>0;
    if(w) w.style.display = on ? '' : 'none';
    // Si TODOS los deudores son sólo contables, los cheques van sólo como "Cheques varios"
    const box=document.querySelector('.rf-i[onclick="reciAbrirInst(\'cheq\')"]');
    if(box) box.style.display = (hay && _reciDeud.every(d=>d._soloCont) && !_reciCheques.length) ? 'none' : ''; }
  const abonado = reciTotInstrumentos();   // total del recibo = instrumentos
  const aplicado = reciTotAplicado();       // repartido en comprobantes + A/Cuenta
  const saldoAplicar = round2(abonado - aplicado);
  const elAb=document.getElementById('rf-abonado'); if(elAb) elAb.textContent=reciFmt(abonado);
  const elSa=document.getElementById('rf-saldo-aplicar');
  if(elSa){ elSa.textContent=reciFmt(saldoAplicar); elSa.style.color = Math.abs(saldoAplicar)<0.01 ? 'var(--grn)' : 'var(--red)'; }
  const ok = abonado>0 && Math.abs(saldoAplicar)<0.01;
  const btn=document.getElementById('rf-save'); if(btn){ btn.disabled=!ok; btn.style.opacity= ok?'1':'0.5'; }
}

// ════════════════ Guardar ════════════════
// (Los helpers viejos reciInsertCabecera/reciUpdateCabecera/reciPatchFac/
//  reciDescontarFac/reciRevertir/reciBorrarHijos se eliminaron: saveReci ahora
//  hace todo en el server vía POST /recibos/guardar.)

async function saveReci(){
  const hdr=_reciHdr;
  if(!hdr.cliente){ toast('Seleccioná un cliente','err'); return; }
  if(!hdr.talonario||!hdr.numero){ toast('Falta talonario / número','err'); return; }
  const items=_reciDeud.filter(d=>(d.abona||0)>0);
  const aCta=_reciACuenta.filter(a=>(a.abona||0)>0);
  const totAplicado=round2(items.reduce((s,d)=>s+(d.abona||0),0)+aCta.reduce((s,a)=>s+(a.abona||0),0));
  if(totAplicado<=0){ toast('Cargá al menos un importe a abonar o una A/Cuenta','err'); return; }
  // Sólo contables (ej. HA6): recibo aparte, cheques como "Cheques varios"
  { const nS=items.filter(d=>d._soloCont).length;
    if(nS && (nS<items.length || aCta.length)){ toast('Los comprobantes sólo contables (ej. HA6) van en un recibo aparte: no se mezclan con otros ni con A/Cuenta','err'); return; }
    if(nS){
      items.forEach(d=>{ d.abona_afip=round2(d.abona||0); d._afipManual=true; });
      if(_reciCheques.some(c=>(c.importe||0)>0 && !c.bloqueado)){ toast('En un recibo sólo contable los cheques van en "Cheques varios" (no se cargan a la cartera)','err'); return; }
    } else if(reciParseNum(document.getElementById('rf-chqvar')?.value||'0')>0){
      toast('"Cheques varios" es sólo para recibos de comprobantes sólo contables','err'); return;
    } }
  if(Math.abs(reciTotInstrumentos()-totAplicado)>0.01){ toast('Los instrumentos no coinciden con lo abonado','err'); return; }
  // Un recibo FISCAL tiene que aplicar algo contablemente: su razón de ser es
  // cancelar la parte declarada. Los "X" no, porque cobran los no contables.
  if(!_reciEsX()){
    const totAfip=reciTotAbonadoAfip();
    if(totAfip<=0.005){
      toast('Este recibo no aplica nada contablemente. Cargá el importe en "Abona cont." o usá un talonario "X".','err');
      return;
    }
    // Las RETENCIONES son el MÍNIMO que hay que aplicar al contable: el cliente
    // las deposita a AFIP a tu nombre, así que cancelan deuda fiscal sí o sí.
    const totRet=round2((_reciRetenc||[]).reduce((s2,r)=>s2+(Number(r.importe)||0),0));
    if(totRet>0.005 && totAfip < totRet-0.011){
      toast(`Lo aplicado contablemente ($ ${reciFmt(totAfip)}) no puede ser menor que las retenciones ($ ${reciFmt(totRet)}).`,'err');
      return;
    }
  }
  const efe=reciParseNum(document.getElementById('rf-efectivo')?.value||'0');
  const aju=reciParseNum(document.getElementById('rf-ajuste')?.value||'0');
  const payload={
    modo:_reciMode,
    origId:(_reciMode==='M' && _reciOrig)?_reciOrig.id:null,
    hdr:{ empresa:hdr.empresa, talonario:hdr.talonario, numero:hdr.numero, fecha:hdr.fecha,
          cliente:hdr.cliente, cotCasio:hdr.cotCasio||0, cotTressa:hdr.cotTressa||0 },
    items:items.map(d=>({ fac_nro:d.fac_nro, fac_fec:d.fac_fec||null, fac_moneda:d.fac_moneda||null,
          saldo_orig:round2(d.saldo_orig), cotizacion:Math.max(1,d.cotizacion),
          saldo:round2(d.saldo), abona:round2(d.abona), abona_orig:round2(d.abona_orig),
          // Sólo se manda si se cargó a mano: si no, lo calcula el server
          abona_afip:d._percep?0:(d._afipManual?round2(d.abona_afip||0):null),
          ...(d._percep?{ percep:true }:{}) })),
    aCuenta:aCta.map(a=>({ moneda:a.moneda||null, cotizacion:Math.max(1,a.cotizacion),
          importe:round2(a.importe), abona:round2(a.abona) })),
    pagos:{ efectivo:round2(efe), ajuste:round2(aju),
          chequesVarios:round2(reciParseNum(document.getElementById('rf-chqvar')?.value||'0')),
          transferencias:_reciTransf.filter(t=>(t.importe||0)>0).map(t=>({fecha:t.fecha||null,importe:round2(t.importe)})),
          retenciones:_reciRetenc.filter(r=>(r.importe||0)>0).map(r=>({codigo:r.codigo||null,importe:round2(r.importe)})) },
    cheques:_reciCheques.filter(c=>(c.importe||0)>0).map(c=>({fecha:c.fecha||null,numero:c.numero||null,importe:round2(c.importe),fisico:!!c.fisico,propio:!!c.propio,bloqueado:!!c.bloqueado}))
  };

  syncSaving();
  try{
    const res=await apiPost('/recibos/guardar', payload);
    if(res.duplicate){
      const sug=res.sugerido;
      toast(`El recibo Nº ${hdr.numero} ya existe (lo tomó otro usuario). Te sugiero el ${sug}: verificá y guardá de nuevo.`,'err');
      const numEl=document.getElementById('rf-num');
      if(numEl){ numEl.readOnly=false; numEl.value=sug; numEl.focus(); }
      _reciHdr.numero=sug; syncOk();
      return;
    }
    // saldos de facturas actualizados por el server
    (res.facturas||[]).forEach(f=>{ const fac=FACS.find(x=>(x.fac_nro||'').trim()===String(f.fac_nro).trim()); if(fac) fac.fac_saldo=f.fac_saldo; }); (res.percepciones||[]).forEach(f=>{ const fac=FACS.find(x=>(x.fac_nro||'').trim()===String(f.fac_nro).trim()); if(fac) fac.fac_percep_saldo=f.fac_percep_saldo; });
    // bump del número de talonario (alta) — sigue del lado cliente por ahora
    if(_reciMode==='A' && res.talo){ const t=taloFind(res.talo.empresa,res.talo.tipo); if(t && (Number(res.talo.ultimo_nro)||0)>(Number(t.ultimo_nro)||0)) t.ultimo_nro=res.talo.ultimo_nro; }
    closeOv('ov-reci');
    await sbLoadRecis(); await sbLoadReciItems(); if(typeof sbLoadCheques==='function'){ await sbLoadCheques(); if(typeof renderCart==='function') renderCart(); } reciSelIdx=null; reciSelId=null; renderReci();
    syncOk();
    toast(_reciMode==='A'?'Recibo dado de alta':'Recibo modificado','scs');
  }catch(e){ console.error('saveReci:',e); syncErr(); toast('Error: '+e.message,'err'); }
}

// ─── Alineación encabezado↔datos de la grilla de Recibos ───
(function(){
  if(document.getElementById('reci-align-style')) return;
  const s=document.createElement('style');
  s.id='reci-align-style';
  s.textContent='#reci-thead>*,#reci-body .tr-art>*{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}';
  document.head.appendChild(s);
})();


// ══════════════════════════════════════════════════════════
//  IMPRESIÓN DE RECIBO
//  Se arma desde los datos en memoria, no leyendo el DOM.
//
//  DOS RECIBOS DISTINTOS (Ricardo, Sep 2026):
//    "R" (OFICIAL)  → lleva el MEMBRETE de la empresa y va TODO en importes
//                     CONTABLES: lo aplicado a cada comprobante y, en valores
//                     recibidos, la parte de cada instrumento imputada al
//                     contable (`imputa_afip`). Así el recibo cierra solo: no
//                     puede declarar que entraron 20.000 si aplicó 12.096,98.
//    "X" (INTERNO)  → SIN encabezado de la empresa y con los importes REALES.
// ══════════════════════════════════════════════════════════
// Imprime el recibo SELECCIONADO en la grilla, sin abrir el editor: carga sus
// datos en memoria, imprime y deja todo como estaba.
// Efectivo y ajuste para imprimir sin el formulario abierto (null = leer del DOM)
let _reciPrintEfe=null, _reciPrintAju=null, _reciPrintCv=null;

async function reciImprimirSel(){
  const hdrPrev=_reciHdr, deudPrev=_reciDeud, acPrev=_reciACuenta,
        trPrev=_reciTransf, chPrev=_reciCheques, retPrev=_reciRetenc,
        roPrev=_reciReadonly;
  try{
    _reciReadonly=true;
    const ok=await _reciOpenEditor();          // carga los datos del seleccionado
    if(ok===false) return;
    // Guardar efectivo y ajuste ANTES de cerrar: después el DOM queda vacío
    _reciPrintEfe=reciParseNum(document.getElementById('rf-efectivo')?.value||'0');
    _reciPrintAju=reciParseNum(document.getElementById('rf-ajuste')?.value||'0');
    _reciPrintCv=reciParseNum(document.getElementById('rf-chqvar')?.value||'0');
    closeOv('ov-reci');                        // no queremos el editor abierto
    reciImprimir();
  }catch(e){
    console.error('reciImprimirSel:', e);
    toast('No se pudo preparar la impresión','err');
  }finally{
    _reciHdr=hdrPrev; _reciDeud=deudPrev; _reciACuenta=acPrev;
    _reciTransf=trPrev; _reciCheques=chPrev; _reciRetenc=retPrev;
    _reciReadonly=roPrev;
    _reciPrintEfe=null; _reciPrintAju=null; _reciPrintCv=null;
  }
}

function reciImprimir(){
  const h=_reciHdr||{};
  if(!h.cliente){ toast('Abrí o cargá un recibo primero','err'); return; }
  const oficial = !_reciEsX();
  const cli=sgvCli(h.cliente);
  const nro=`${h.empresa||''}${h.talonario||''} ${String(h.numero||'').padStart(6,'0')}`;
  const fmt=v=>(Number(v)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const fec=d=>{ const p=(d||'').substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:(d||''); };
  const E=(typeof EMP_DATA!=='undefined'?EMP_DATA[h.empresa||'H']:null)||{};
  const esc2=v=>esc(v==null?'':String(v));

  // ── Comprobantes: en el oficial el importe es el CONTABLE ──
  const items=(_reciDeud||[]).filter(d=>((oficial?d.abona_afip:d.abona)||0)>0);
  const impDe = d => oficial ? (d.abona_afip||0) : (d.abona||0);
  let filas=items.map(d=>`<tr>
      <td>${esc2(d.fac_nro)}</td>
      <td>${fec(d.fac_fec)}</td>
      <td class="r">$ ${fmt(impDe(d))}</td>
    </tr>`).join('');
  if(!oficial){
    (_reciACuenta||[]).filter(a=>(a.abona||0)>0).forEach(a=>{
      filas+=`<tr><td colspan="2"><i>A/Cuenta</i></td><td class="r">$ ${fmt(a.abona)}</td></tr>`;
    });
  }
  const totAplic=items.reduce((s2,d)=>s2+impDe(d),0)
    + (oficial?0:(_reciACuenta||[]).reduce((s2,a)=>s2+(a.abona||0),0));

  // ── Valores recibidos ──
  // En el oficial, cada instrumento entra por la parte imputada al contable,
  // repartida con la MISMA prioridad que usa el server: retenciones, cheques,
  // y al final transferencias y efectivo.
  let porImputar = oficial ? totAplic : Infinity;
  const tomar = imp => {
    const v=Number(imp)||0;
    if(!oficial) return v;
    const usa=Math.min(porImputar, v);
    porImputar=round2(porImputar-usa);
    return usa;
  };
  let val='', totVal=0;
  const add=(concepto,fecha,imp)=>{
    const v=round2(tomar(imp));
    if(v<=0.005) return;
    totVal+=v;
    val+=`<tr><td>${concepto}</td><td>${fecha||''}</td><td class="r">$ ${fmt(v)}</td></tr>`;
  };
  (_reciRetenc||[]).forEach(r=>{ if((r.importe||0)>0)
    add(`Retención ${esc2(r.codigo)}${typeof reteDesc==='function'&&reteDesc(r.codigo)?' — '+esc2(reteDesc(r.codigo)):''}`,'',r.importe); });
  (_reciCheques||[]).forEach(c=>{ if((c.importe||0)>0)
    add(`Cheque ${c.fisico?'':'ECheq '}N° ${esc2(c.numero)}`, fec(c.fecha), c.importe); });
  { const cv=(_reciPrintCv!==null) ? _reciPrintCv : reciParseNum(document.getElementById('rf-chqvar')?.value||'0');
    if(cv>0) add('CHEQUES VARIOS','',cv); }
  (_reciTransf||[]).forEach(t=>{ if((t.importe||0)>0)
    add('Transferencia', fec(t.fecha), t.importe); });
  // Del formulario si está abierto; si no, de lo que dejó reciImprimirSel
  const efe = (_reciPrintEfe!==null) ? _reciPrintEfe
            : reciParseNum(document.getElementById('rf-efectivo')?.value||'0');
  if(efe>0) add('Efectivo','',efe);
  if(!oficial){
    const aju = (_reciPrintAju!==null) ? _reciPrintAju
              : reciParseNum(document.getElementById('rf-ajuste')?.value||'0');
    if(Math.abs(aju)>0.001){ totVal+=aju;
      val+=`<tr><td>Ajuste</td><td></td><td class="r">$ ${fmt(aju)}</td></tr>`; }
  }

  // El NÚMERO y la FECHA van en el recuadro de la EMPRESA, no en el del
  // cliente (Ricardo, Sep 2026)
  const datosRec = `
      <div class="rec-der">
        <div class="rec-nro">RECIBO N° ${esc2(nro)}</div>
        <div class="rec-sub">Fecha: ${fec(h.fecha)}</div>
      </div>`;
  const membrete = oficial ? `
    <div class="rec-emp" style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px">
      <div>
        <div class="rec-emp-n">${esc2(E.razon||'')}</div>
        <div class="rec-sub">${esc2(E.domic||'')} — ${esc2(E.ciudad||'')}</div>
        <div class="rec-sub">${esc2(E.tel||'')}</div>
        <div class="rec-sub">CUIT: ${esc2(E.cuit||'')} · ING.BRUTOS: ${esc2(E.iibb||'')} · ${esc2(E.iva||'')}</div>
      </div>
      ${datosRec}
    </div>` : '';

  const cuerpo=`
    ${membrete}
    <div class="rec-cab">
      <div>
        <div class="rec-cli">${esc2(cli?.CLI_RAZON||h.cliente)}</div>
        <div class="rec-sub">${esc2((h.cliente||'').trim())}</div>
        <div class="rec-sub">${esc2(cli?.CLI_DOMIC||'')}</div>
        <div class="rec-sub">${esc2(cli?.CLI_LOCAL||'')} ${esc2(PCIA[cli?.CLI_PROVIN]||cli?.CLI_PROVIN||'')}</div>
        ${cli?.CLI_CUIT?`<div class="rec-sub">CUIT: ${esc2(cli.CLI_CUIT)}</div>`:''}
      </div>
      ${oficial ? '' : datosRec}
    </div>

    <h3>Comprobantes cancelados</h3>
    <table>
      <thead><tr><th>Comprobante</th><th>Fecha</th><th class="r">Aplicado</th></tr></thead>
      <tbody>${filas||'<tr><td colspan="3"><i>Sin comprobantes</i></td></tr>'}
        <tr class="fin"><td colspan="2"><b>Total aplicado</b></td>
          <td class="r"><b>$ ${fmt(totAplic)}</b></td></tr>
      </tbody>
    </table>

    <h3>Valores recibidos</h3>
    <table>
      <thead><tr><th>Concepto</th><th>Fecha</th><th class="r">Importe</th></tr></thead>
      <tbody>${val||'<tr><td colspan="3"><i>Sin valores</i></td></tr>'}
        <tr class="fin"><td colspan="2"><b>Total</b></td><td class="r"><b>$ ${fmt(totVal)}</b></td></tr>
      </tbody>
    </table>

    <div class="rec-firma">
      <div>Recibí conforme</div>
      <div class="rec-linea"></div>
      <div class="rec-sub">Firma y aclaración</div>
    </div>
  `;

  // Sin título ni subtítulo de sgvPrint: repetirían lo que ya está en el
  // recuadro. Un recibo no es un listado, es un comprobante.
  sgvPrint({
    titulo:'',
    subtitulo:'',
    cuerpo:cuerpo,
    estilos:`
      table{width:100%}

      .rec-emp{border:1px solid #000;padding:8px;margin-bottom:8px}
      .rec-emp-n{font-size:14px;font-weight:700}
      .rec-cab{display:flex;justify-content:space-between;gap:16px;margin-bottom:10px;
               border:1px solid #000;padding:8px}
      .rec-cli{font-size:13px;font-weight:700}
      .rec-sub{font-size:10px;color:#333}
      .rec-der{text-align:right}
      .rec-nro{font-size:13px;font-weight:700}
      h3{font-size:11px;margin:10px 0 4px;text-transform:uppercase;letter-spacing:.5px}
      .rec-firma{margin-top:26px;text-align:right}
      .rec-linea{border-top:1px solid #000;width:60mm;margin:16px 0 3px auto}
    `
  });
}

// ── Se actualiza sola (regla general) ──
sgvVigilar('page-reci', { segs:['recibos','acuenta','cheques'],
  actualizar: async()=>{
    if (typeof _recisLoaded!=='undefined' && !_recisLoaded) return;
    await sbLoadRecis(); await sbLoadReciItems();
    await sgvConScroll('reci-body', async()=>{
      if(reciSelId){ const i=getReciRows().findIndex(r=>r.id===reciSelId); reciSelIdx = i>=0 ? i : null; }
      renderReci();
    });
  } });


/* ===========================================================================
   IMPORTAR CHEQUES DESDE EXCEL (Ricardo, Dic 2026)
   El archivo trae: Fecha de pago · Nº de cheque · Importe. Se cargan como
   E-CHEQ (no físicos) de terceros; con los tildes del título se cambian todos.
   - Busca los títulos ("fecha", "cheque"/"número", "importe") en las primeras
     filas; si no hay títulos, toma las columnas A, B y C en ese orden.
   - Fecha: fecha de Excel, dd/mm/aa(aa) o aaaa-mm-dd. Importe: regla general.
   - Número: los últimos 4 dígitos (como se carga a mano).
   - El selector de archivo arranca en la carpeta Descargas (Chrome/Edge).
   =========================================================================== */
async function _reciLeerArchivo(){
  if(window.showOpenFilePicker){
    try{
      const [h]=await window.showOpenFilePicker({ startIn:'downloads', multiple:false,
        types:[{ description:'Planilla de cheques', accept:{
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx'],
          'application/vnd.ms-excel':['.xls'], 'text/csv':['.csv'] } }] });
      return await h.getFile();
    }catch(e){ if(e && e.name==='AbortError') return null; }
  }
  return await new Promise(res=>{
    const inp=document.createElement('input'); inp.type='file'; inp.accept='.xlsx,.xls,.csv';
    inp.onchange=()=>res(inp.files[0]||null); inp.click();
  });
}
function _reciFechaXls(v){
  if(v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`;
  if(typeof v==='number' && v>20000 && v<80000){ const d=new Date(Math.round((v-25569)*86400000)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`; }
  const t=String(v||'').trim(); let m;
  if((m=t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  if((m=t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/))){ const a=m[3].length===2?'20'+m[3]:m[3]; return `${a}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`; }
  return '';
}
async function reciImportarCheques(){
  if(_reciSinCliente()) return;
  const f=await _reciLeerArchivo(); if(!f) return;
  try{
    if(!window.XLSX) await new Promise((ok,err)=>{ const sc=document.createElement('script');
      sc.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; sc.onload=ok; sc.onerror=()=>err(new Error('No se pudo cargar el lector de Excel')); document.head.appendChild(sc); });
    const wb=XLSX.read(await f.arrayBuffer(),{ type:'array', cellDates:true });
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{ header:1, defval:'', raw:true });
    // ¿Hay títulos? Buscarlos en las primeras 10 filas
    let cF=0, cN=1, cI=2, desde=0;
    for(let r=0;r<Math.min(rows.length,10);r++){
      const h=rows[r].map(x=>String(x||'').toLowerCase());
      const iF=h.findIndex(x=>x.includes('fecha')), iI=h.findIndex(x=>x.includes('importe')||x.includes('monto'));
      const iN=h.findIndex(x=>x.includes('cheque')||x.includes('número')||x.includes('numero')||x.includes('nro'));
      if(iF>=0 && iI>=0){ cF=iF; cI=iI; cN=iN>=0?iN:cN; desde=r+1; break; }
    }
    const nuevos=[], malos=[];
    for(let r=desde;r<rows.length;r++){
      const row=rows[r]; if(!row || row.every(x=>String(x).trim()==='')) continue;
      const fecha=_reciFechaXls(row[cF]);
      const imp=typeof row[cI]==='number'?row[cI]:sgvParseNum(row[cI]);
      const num=String(row[cN]==null?'':row[cN]).replace(/\D/g,'').slice(-4);
      if(!fecha || !(imp>0)){ malos.push(r+1); continue; }
      nuevos.push({ fecha, numero:num, importe:Math.round(imp*100)/100, fisico:false, propio:false });   // e-cheq de terceros
    }
    if(!nuevos.length){ toast('No encontré cheques válidos en el archivo (Fecha de pago, Nº de cheque, Importe)','err'); return; }
    const tot=nuevos.reduce((s,c)=>s+c.importe,0);
    if(!confirm(`Importar ${nuevos.length} e-cheq(s) de terceros por $ ${reciFmt(tot)}?`+(malos.length?`\n\nSe saltean ${malos.length} fila(s) sin fecha o importe válido (filas ${malos.slice(0,10).join(', ')}${malos.length>10?'…':''}).`:''))) return;
    // Si sólo había un renglón vacío, se reemplaza
    if(_reciCheques.length===1 && !(_reciCheques[0].importe>0) && !_reciCheques[0].bloqueado) _reciCheques.length=0;
    _reciCheques.push(...nuevos);
    renderReciCheques(); reciReconcile();
    toast(`${nuevos.length} cheque(s) importados`,'scs');
  }catch(e){ console.error(e); toast('No se pudo leer el archivo: '+e.message,'err'); }
}
