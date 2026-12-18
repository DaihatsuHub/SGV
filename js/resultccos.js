/* ===========================================================================
   RESULTADO POR CENTRO DE COSTOS  (Ventas → Resultado por Centro de Costos)
   - En pesos, sólo comprobantes reales. El cálculo lo hace el server
     (/informes/resultado-ccos): acá sólo se muestra.
   - Un centro con renglones SIN COSTO se marca: su resultado y su margen salen
     inflados, porque esas unidades figuran como si no hubieran costado nada.
   =========================================================================== */

let _rccData = null;

function _rcEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _rcFmt(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function _rcFmt0(n){ return (Number(n)||0).toLocaleString('es-AR',{maximumFractionDigits:2}); }
function _rcSimb(m){ if(!m) return ''; const o=((typeof TABLAS!=='undefined'&&TABLAS['MONE'])||[]).find(x=>x.CODIGO===m); return o&&o.STRING1?o.STRING1:(m==='P'?'$':m); }
function _rcFecha(f){ const p=(f||'').substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:(f||''); }
const RCC_GRID='minmax(170px,1.4fr) 80px 130px 130px 120px 120px 130px 84px 26px';

function renderResultadoCcos(){
  const d=document.getElementById('rcc-desde'), h=document.getElementById('rcc-hasta');
  if(d && !d.value){ const t=new Date(); d.value=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-01`; }
  if(h && !h.value) h.value=new Date().toISOString().substring(0,10);
  // Dólar Aduana: de entrada el de HOY; si no se puede consultar, el de la
  // moneda A de la tabla Monedas (Ricardo, Nov 2026)
  const dl=document.getElementById('rcc-dolar');
  if(dl && !dl.value){ const a=(TABLAS['MONE']||[]).find(m=>m.CODIGO==='A'); if(a && parseFloat(a.STRING2)>1) dl.value=_rcDolarTxt(parseFloat(a.STRING2)); }
  _rcStyle();
  // NO se consulta solo: recién con el botón Consultar (Ricardo, Nov 2026).
  // El promedio del dólar se actualiza cada vez que cambia el período.
  ['rcc-desde','rcc-hasta'].forEach(id=>{ const el=document.getElementById(id);
    if(el && !el.dataset.refDolar){ el.addEventListener('change',()=>rccDolarRef(false)); el.dataset.refDolar='1'; } });
  if(_rccData) _rcPintar();
  else { const b=document.getElementById('rcc-body'); if(b && !b.innerHTML.trim()) b.innerHTML='<div class="empty" style="margin-top:40px">Elegí el período y tocá Consultar</div>'; }
  rccDolarRef(true);
}

const _rcDolarTxt=n=>(Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
let _rcDolarHoyPuesto=false;
// Referencia: promedio del dólar aduana en el período, al lado del campo.
// Un clic lo pasa al campo.
async function rccDolarRef(ponerHoy){
  const ref=document.getElementById('rcc-dolar-ref'); if(!ref) return;
  const g=id=>(document.getElementById(id)?.value||'').trim();
  ref.textContent='⏳ dólar aduana…';
  try{
    const r=await apiGet(`/cotiz/dolar-aduana?desde=${g('rcc-desde')}&hasta=${g('rcc-hasta')}`);
    if(!r.ok){ ref.textContent=''; return; }
    const dl=document.getElementById('rcc-dolar');
    if(ponerHoy && r.hoy && dl && !_rcDolarHoyPuesto){ dl.value=_rcDolarTxt(r.hoy.valor); dl.title=`Dólar aduana del ${_rcFecha(r.hoy.fecha)} · ${r.hoy.fuente}`; _rcDolarHoyPuesto=true; }
    const p=r.promedio;
    ref.innerHTML = p
      ? `<a href="#" onclick="document.getElementById('rcc-dolar').value='${_rcDolarTxt(p.valor)}';rccConsultar();return false" style="color:var(--t2)"
           title="Mín. ${_rcDolarTxt(p.min)} · Máx. ${_rcDolarTxt(p.max)} · clic para usarlo">Promedio ${_rcFecha(p.desde).slice(0,5)} al ${_rcFecha(p.hasta).slice(0,5)}: <b>$ ${_rcDolarTxt(p.valor)}</b></a>
         <span style="color:var(--t3)">(${p.dias} días · ${_rcEsc(p.fuente)})</span>`
      : '';
  }catch(_){ ref.textContent=''; }
}

async function rccConsultar(sinRef){
  if(!sinRef) rccDolarRef(false);
  const body=document.getElementById('rcc-body'); if(!body) return;
  const g=id=>(document.getElementById(id)?.value||'').trim();
  if(!g('rcc-desde')||!g('rcc-hasta')){ toast('Elegí el período','err'); return; }
  body.innerHTML='<div class="empty" style="margin-top:30px">⏳ Calculando…</div>';
  try{
    const dolar=sgvParseNum(g('rcc-dolar'));
    const r=await apiGet(`/informes/resultado-ccos?desde=${g('rcc-desde')}&hasta=${g('rcc-hasta')}${dolar>0?'&dolar='+dolar:''}`);
    if(!r.ok){ body.innerHTML='<div class="empty" style="margin-top:30px">⚠️ '+_rcEsc(r.error||'Error')+'</div>'; return; }
    _rccData=r; _rcPintar();
  }catch(e){ body.innerHTML='<div class="empty" style="margin-top:30px">⚠️ '+_rcEsc(e.message||'Error')+'</div>'; }
}

// Aviso de calidad del dato: unidades sin costo (el margen sale inflado) y
// unidades con costo convertido a la cotización vigente (estimado)
function _rcAviso(f,i){
  if(f.sinCosto>0) return `<span class="rc-warn" onclick="rccDetalle(${i})" title="${_rcFmt0(f.sinCosto)} unidad(es) sin costo — clic para ver cuáles">⚠</span>`;
  if(f.estimados>0) return `<span class="rc-est" title="${_rcFmt0(f.estimados)} unidad(es) con costo ESTIMADO: el despacho no tiene cotización y se usó el dólar aduana">≈</span>`;
  return '';
}

function _rcFila(f, total, i){
  const cls = total ? ' rc-tot' : (f.sinAsignar ? ' rc-sin' : '');
  const neg = v => v<0 ? ' rc-neg' : '';
  return `<div class="rc-row${cls}" style="grid-template-columns:${RCC_GRID}">
    <span class="rc-cc">${total?'<b>Total</b>'
      :(f.sinAsignar?`<i class="rc-link" onclick="rccSinAsignar(${i})" title="Ver qué cayó acá">Sin asignar</i>`
      :`<span class="rc-link" onclick="rccDetCentro(${i})" title="Ver los comprobantes y gastos de este centro"><b>${_rcEsc(f.ccos)}</b> ${_rcEsc(f.detalle)}</span>`)}</span>
    <span class="r">${_rcFmt0(f.unidades)}</span>
    <span class="r${neg(f.ventas)}">${_rcFmt(f.ventas)}</span>
    <span class="r">${_rcFmt(f.costos)}</span>
    <span class="r">${_rcFmt(f.impuestos)}</span>
    <span class="r">${_rcFmt(f.otros)}</span>
    <span class="r rc-res${neg(f.resultado)}">${_rcFmt(f.resultado)}</span>
    <span class="r${neg(f.margen)}">${(f.sinAsignar||f.margen===null||f.margen===undefined)?'—':_rcFmt(f.margen)+' %'}</span>
    <span class="c">${total?'':_rcAviso(f,i)}</span>
  </div>`;
}

function _rcPintar(){
  const body=document.getElementById('rcc-body'); if(!body||!_rccData) return;
  const head=document.getElementById('rcc-head');
  if(head){
    head.style.gridTemplateColumns=RCC_GRID;
    head.innerHTML='<span>Centro de costos</span><span class="r">Unidades</span><span class="r">Ventas</span>'
      +'<span class="r">Costos</span><span class="r">IVA + IIBB</span><span class="r">Otros gastos</span>'
      +'<span class="r">Resultado</span><span class="r">Margen</span><span></span>';
  }
  const F=_rccData.filas||[], T=_rccData.totales||{};
  if(!F.length){ body.innerHTML='<div class="empty" style="margin-top:30px">Sin movimientos en el período</div>'; return; }

  body.innerHTML=F.map((f,i)=>_rcFila(f,false,i)).join('') + _rcFila(T,true);
}

// Detalle de los artículos SIN COSTO de un centro: son los que inflan su
// resultado. Muestra el motivo, para saber qué hay que corregir en el despacho.
function rccDetalle(i){
  const f=(_rccData?.filas||[])[i]; if(!f) return;
  const lista=f.detSinCosto||[];
  const ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999';
  const filas=lista.map(x=>`<tr>
      <td style="font-family:var(--mono);color:var(--acc);white-space:nowrap">${_rcEsc(x.art)}</td>
      <td>${_rcEsc(x.des)}</td>
      <td style="text-align:right;font-family:var(--mono)">${_rcFmt0(x.unidades)}</td>
      <td style="color:#854F0B">${_rcEsc(x.motivo||'')}</td>
      <td style="font-family:var(--mono);font-size:11px;color:var(--t2)">${x.comps.map(_rcEsc).join('<br>')}</td>
    </tr>`).join('');
  ov.innerHTML=`<div class="modal" style="max-width:860px;width:94%;max-height:80vh;display:flex;flex-direction:column">
    <div class="mhd" style="display:flex;align-items:center;justify-content:space-between">
      <span style="font-weight:600;color:var(--acc)">⚠ Sin costo — ${_rcEsc(f.sinAsignar?'Sin asignar':f.ccos+' '+f.detalle)}</span>
      <button class="btn" id="rcd-x" style="padding:2px 9px">✕</button>
    </div>
    <div style="padding:6px 16px 4px;font-size:12px;color:var(--t2)">${_rcFmt0(f.sinCosto)} unidad(es) vendidas sin costo: por eso el resultado de este centro sale más alto de lo real.</div>
    <div style="overflow:auto;padding:0 16px 14px">
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead><tr style="text-align:left;color:var(--t2)">
          <th style="padding:6px 6px;border-bottom:1px solid var(--b1)">Artículo</th>
          <th style="padding:6px 6px;border-bottom:1px solid var(--b1)">Descripción</th>
          <th style="padding:6px 6px;border-bottom:1px solid var(--b1);text-align:right">Unid.</th>
          <th style="padding:6px 6px;border-bottom:1px solid var(--b1)">Motivo</th>
          <th style="padding:6px 6px;border-bottom:1px solid var(--b1)">Comprobantes</th>
        </tr></thead>
        <tbody>${filas||'<tr><td colspan="5" style="padding:10px">Sin detalle</td></tr>'}</tbody>
      </table>
    </div></div>`;
  ov.querySelectorAll('tbody td').forEach(td=>{ td.style.padding='6px'; td.style.borderBottom='1px solid var(--b1)'; td.style.verticalAlign='top'; });
  document.body.appendChild(ov);
  const cerrar=()=>{ if(ov.parentNode) document.body.removeChild(ov); document.removeEventListener('keydown',esc); };
  const esc=e=>{ if(e.key==='Escape') cerrar(); };
  document.addEventListener('keydown',esc);
  ov.querySelector('#rcd-x').onclick=cerrar;
  ov.onclick=e=>{ if(e.target===ov) cerrar(); };
}

// Qué cayó en "Sin asignar": notas de crédito sin aplicar, aplicaciones que no
// se pudieron repartir, artículos sin centro de costos y gastos sin centro.
function rccSinAsignar(i){
  const f=(_rccData?.filas||[])[i]; if(!f) return;
  const lista=f.detSinAsignar||[];
  const ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999';
  const filas=lista.map(x=>`<tr>
      <td style="white-space:nowrap">${_rcFecha(x.fecha)||''}</td>
      <td style="font-family:var(--mono);color:var(--acc);white-space:nowrap">${_rcEsc(x.comp)}</td>
      <td style="color:#854F0B">${_rcEsc(x.motivo)}</td>
      <td style="font-family:var(--mono);font-size:11px;color:var(--t2)">${_rcEsc(x.extra||'')}</td>
      <td style="text-align:right;font-family:var(--mono)${x.importe<0?';color:var(--red)':''}">${_rcFmt(x.importe)}</td>
    </tr>`).join('');
  ov.innerHTML=`<div class="modal" style="max-width:840px;width:94%;max-height:80vh;display:flex;flex-direction:column">
    <div class="mhd" style="display:flex;align-items:center;justify-content:space-between">
      <span style="font-weight:600;color:var(--acc)">Sin asignar — qué cayó acá</span>
      <button class="btn" id="rcs-x" style="padding:2px 9px">✕</button>
    </div>
    <div style="padding:6px 16px 4px;font-size:12px;color:var(--t2)">
      Total ${_rcFmt(f.ventas)}. Son importes que no se pudieron atribuir a un centro de costos.
    </div>
    <div style="overflow:auto;padding:0 16px 14px">
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead><tr style="text-align:left;color:var(--t2)">
          <th>Fecha</th><th>Comprobante</th><th>Motivo</th><th>Detalle</th><th style="text-align:right">Importe</th>
        </tr></thead>
        <tbody>${filas||'<tr><td colspan="5" style="padding:10px">Sin detalle</td></tr>'}</tbody>
      </table>
    </div></div>`;
  ov.querySelectorAll('th,td').forEach(td=>{ td.style.padding='6px'; td.style.borderBottom='1px solid var(--b1)'; td.style.verticalAlign='top'; });
  document.body.appendChild(ov);
  const cerrar=()=>{ if(ov.parentNode) document.body.removeChild(ov); document.removeEventListener('keydown',esc); };
  const esc=e=>{ if(e.key==='Escape') cerrar(); };
  document.addEventListener('keydown',esc);
  ov.querySelector('#rcs-x').onclick=cerrar;
  ov.onclick=e=>{ if(e.target===ov) cerrar(); };
}

// Detalle de un centro: los comprobantes que lo formaron y los gastos que se
// le cargaron en el período.
function rccDetCentro(i){
  const f=(_rccData?.filas||[])[i]; if(!f) return;
  const arts=f.detArt||[], gastos=f.detGastos||[];
  const ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999';
  // Resumen por MODELO, alfabético
  // Venta en la moneda del comprobante y costo en la del despacho, como están
  // cargados. El resultado y el margen van en pesos, porque ahí se mezclan.
  // Una línea por moneda: si un modelo se vendió en pesos y en dólares, los
  // importes NO se suman entre sí (mezclar monedas no significa nada).
  // Un solo importe, en la moneda del artículo. Es EXACTO: lo facturado en otra
  // moneda se convierte con la cotización que guardó cada renglón al vender.
  // La venta va en la moneda del ARTÍCULO y el costo en la del DESPACHO, que
  // es donde está cargado y no siempre coinciden.
  const org=(v,m)=>`<span style="white-space:nowrap${v<0?';color:var(--red)':''}">`
    + `<span style="color:var(--t3)">${_rcEsc(_rcSimb(m))}</span> ${_rcFmt(v)}</span>`;
  const NUM='text-align:right;font-family:var(--mono)';
  const PES=NUM+';background:rgba(55,138,221,.07)';     // columnas convertidas a pesos
  const fc=arts.map(x=>`<tr>
      <td style="font-family:var(--mono);color:var(--acc);white-space:nowrap">${_rcEsc(x.art)}</td>
      <td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_rcEsc(x.des)}</td>
      <td style="${NUM}">${_rcFmt0(x.unidades)}</td>
      <td style="${NUM}">${org(x.vtaArt,x.moneda)}</td>
      <td style="${NUM}">${org(x.cosArt,x.monCos)}</td>
      <td style="${PES};color:var(--t2)">${_rcFmt(x.bruto ?? x.ventas)}</td>
      <td style="${PES};color:${x.nc?'var(--red)':'var(--t3)'}" title="Notas de crédito por importe (descuentos, bonificaciones) aplicadas a las facturas de este modelo">${x.nc?'-'+_rcFmt(x.nc):''}</td>
      <td style="${PES};color:var(--t2)">${_rcFmt(x.ventas)}</td>
      <td style="${PES};color:var(--t2)">${_rcFmt(x.costos)}</td>
      <td style="${PES};font-weight:600${x.resultado<0?';color:var(--red)':''}">${_rcFmt(x.resultado)}</td>
      <td style="${PES}${x.margen!==null&&x.margen<0?';color:var(--red)':''}">${x.margen===null?'—':_rcFmt(x.margen)+' %'}</td>
    </tr>`).join('');
  const fg=gastos.map(x=>`<tr>
      <td style="white-space:nowrap">${_rcFecha(x.fecha)}</td>
      <td style="font-family:var(--mono)">${_rcEsc(x.concepto)}${x.impuesto?' <span style="font-size:10px;color:#854F0B">imp.</span>':''}</td>
      <td>${_rcEsc(x.detalle||'')}</td>
      <td style="text-align:right;font-family:var(--mono)">${_rcFmt(x.importe)}</td>
    </tr>`).join('');
  // Un solo atributo style por celda: antes había dos y el navegador ignoraba
  // el segundo, por eso los títulos numéricos quedaban a la izquierda.
  const TH='color:var(--t2);font-weight:500;text-align:left';
  const thI=t=>`<th style="${TH}">${t}</th>`;
  const thD=t=>`<th style="${TH};text-align:right">${t}</th>`;
  const thP=t=>`<th style="${TH};text-align:right;background:rgba(55,138,221,.10)">${t}</th>`;
  ov.innerHTML=`<div class="modal" style="max-width:1080px;width:96%;max-height:84vh;display:flex;flex-direction:column">
    <div class="mhd" style="display:flex;align-items:center;justify-content:space-between">
      <span style="font-weight:600;color:var(--acc)">${_rcEsc(f.ccos)} ${_rcEsc(f.detalle)}</span>
      <span style="display:flex;gap:6px"><button class="btn" id="rcc-xls" style="padding:2px 9px">📥 Excel</button>
      <button class="btn" id="rcc-x" style="padding:2px 9px">✕</button></span>
    </div>
    <div style="padding:6px 16px;font-size:12px;color:var(--t2)">
      Ventas ${_rcFmt(f.ventas)} · Costos ${_rcFmt(f.costos)} · Gastos ${_rcFmt((f.impuestos||0)+(f.otros||0))} ·
      <b style="color:var(--txt)">Resultado ${_rcFmt(f.resultado)}</b>
    </div>
    <div style="overflow:auto;padding:0 16px 14px">
      <div style="font-size:12px;font-weight:600;margin:6px 0">Modelos (${arts.length})</div>
      <table id="rcc-dt" style="width:100%;border-collapse:collapse;font-size:12px">
        <thead><tr>${thI('Modelo')}${thI('Descripción')}${thD('Unid.')}
          ${thD('Venta')}${thD('Costo')}
          ${thP('Facturado $')}${thP('NC $')}${thP('Ventas $')}${thP('Costos $')}${thP('Resultado $')}${thP('Margen')}</tr></thead>
        <tbody>${fc||'<tr><td colspan="11" style="padding:8px;color:var(--t3)">Sin modelos</td></tr>'}</tbody>
      </table>
      ${gastos.length?`<div style="font-size:12px;font-weight:600;margin:14px 0 6px">Gastos (${gastos.length})</div>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead><tr>${thI('Fecha')}${thI('Concepto')}${thI('Detalle')}${thD('Importe')}</tr></thead>
        <tbody>${fg}</tbody>
      </table>`:''}
    </div></div>`;
  ov.querySelectorAll('th,td').forEach(c=>{ c.style.padding='5px 6px'; c.style.borderBottom='1px solid var(--b1)'; });
  document.body.appendChild(ov);
  const cerrar=()=>{ if(ov.parentNode) document.body.removeChild(ov); document.removeEventListener('keydown',esc); };
  const esc=e=>{ if(e.key==='Escape') cerrar(); };
  document.addEventListener('keydown',esc);
  ov.querySelector('#rcc-x').onclick=cerrar;
  ov.querySelector('#rcc-xls').onclick=()=>rccDetExcel(i);
  ov.onclick=e=>{ if(e.target===ov) cerrar(); };
  // La grilla respeta el ancho del popup: si no entra, se achica la letra
  const tb=ov.querySelector('#rcc-dt'), cont=tb&&tb.parentElement;
  if(tb){
    let fs=12;
    const ajustar=()=>{ fs=12; tb.style.fontSize=fs+'px';
      while(fs>8 && tb.scrollWidth>cont.clientWidth-32){ fs-=0.5; tb.style.fontSize=fs+'px';
        tb.querySelectorAll('th,td').forEach(c=>{ c.style.padding=(fs<11?'4px 3px':'5px 6px'); }); } };
    ajustar();
    const ro=new ResizeObserver(ajustar); ro.observe(cont);
  }
}

/* ─────────── Excel del detalle de un centro ─────────── */
async function rccDetExcel(i){
  const f=(_rccData?.filas||[])[i]; if(!f) return;
  if(!window.ExcelJS){
    try{ await new Promise((res,rej)=>{ const s=document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
    catch(e){ toast(e.message,'err'); return; }
  }
  const D=_rccData, NUM='#,##0.00';
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Modelos');
  ws.columns=[{width:14},{width:34},{width:9},{width:7},{width:15},{width:7},{width:15},{width:15},{width:13},{width:15},{width:15},{width:15},{width:10}];
  ws.addRow([`${f.ccos||''} ${f.detalle||''} — ${_rcFecha(D.desde)} a ${_rcFecha(D.hasta)}`]).font={bold:true,size:13};
  ws.addRow([`Ventas ${_rcFmt(f.ventas)} · Costos ${_rcFmt(f.costos)} · Gastos ${_rcFmt((f.impuestos||0)+(f.otros||0))} · Resultado ${_rcFmt(f.resultado)}`]).font={italic:true,color:{argb:'FF666666'}};
  ws.addRow([]);
  const hr=ws.addRow(['Modelo','Descripción','Unid.','Mon.','Venta','Mon.','Costo','Facturado $','NC $','Ventas $','Costos $','Resultado $','Margen %']);
  hr.eachCell(c=>{ c.font={bold:true}; c.border={bottom:{style:'thin'}}; });
  const t={u:0,b:0,nc:0,v:0,c:0,r:0};
  (f.detArt||[]).forEach(x=>{
    const r=ws.addRow([x.art,x.des,x.unidades,_rcSimb(x.moneda),x.vtaArt,_rcSimb(x.monCos),x.cosArt,
      x.bruto ?? x.ventas, x.nc?-x.nc:null, x.ventas, x.costos, x.resultado, x.margen]);
    [5,7,8,9,10,11,12,13].forEach(k=>{ r.getCell(k).numFmt=NUM; });
    t.u+=x.unidades||0; t.b+=(x.bruto ?? x.ventas)||0; t.nc+=x.nc||0; t.v+=x.ventas||0; t.c+=x.costos||0; t.r+=x.resultado||0;
  });
  const tr=ws.addRow(['','Total',t.u,'','','','',t.b,t.nc?-t.nc:null,t.v,t.c,t.r,t.c?Math.round((t.v-t.c)/t.c*10000)/100:null]);
  [8,9,10,11,12,13].forEach(k=>{ tr.getCell(k).numFmt=NUM; });
  tr.eachCell(c=>{ c.font={bold:true}; c.border={top:{style:'medium',color:{argb:'FF0A58CA'}}}; });
  ws.views=[{state:'frozen', ySplit:4}];
  if((f.detGastos||[]).length){
    const wg=wb.addWorksheet('Gastos');
    wg.columns=[{width:12},{width:14},{width:40},{width:15}];
    const h=wg.addRow(['Fecha','Concepto','Detalle','Importe']); h.eachCell(c=>{ c.font={bold:true}; c.border={bottom:{style:'thin'}}; });
    let tg=0;
    f.detGastos.forEach(x=>{ const r=wg.addRow([_rcFecha(x.fecha),x.concepto+(x.impuesto?' (imp.)':''),x.detalle||'',x.importe]); r.getCell(4).numFmt=NUM; tg+=x.importe||0; });
    const r=wg.addRow(['','','Total',tg]); r.getCell(4).numFmt=NUM; r.eachCell(c=>{ c.font={bold:true}; });
  }
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Resultado_${(f.ccos||'SinAsignar').trim()}_${(D.desde||'').replace(/-/g,'')}_${(D.hasta||'').replace(/-/g,'')}.xlsx`;
  a.click(); URL.revokeObjectURL(a.href);
}

/* ─────────── Imprimir ─────────── */
function rccPrint(){
  if(!_rccData){ toast('Consultá primero','err'); return; }
  const D=_rccData, T=D.totales||{};
  const fila=(f,tot)=>`<tr${tot?' class="fin"':''}><td>${tot?'<b>Total</b>':(f.sinAsignar?'Sin asignar':_rcEsc(f.ccos+' '+f.detalle))}${!tot&&f.sinCosto>0?' ⚠':''}</td>
    <td class="r">${_rcFmt0(f.unidades)}</td><td class="r">${_rcFmt(f.ventas)}</td><td class="r">${_rcFmt(f.costos)}</td>
    <td class="r">${_rcFmt(f.impuestos)}</td><td class="r">${_rcFmt(f.otros)}</td><td class="r">${_rcFmt(f.resultado)}</td>
    <td class="r">${f.margen===null?'—':_rcFmt(f.margen)+' %'}</td></tr>`;
  const nota=(T.sinCosto||0)>0?`<p style="font-size:9px">⚠ ${_rcFmt0(T.sinCosto)} de ${_rcFmt0(T.unidades)} unidades sin costo: el resultado de los centros marcados está inflado.</p>`:'';
  sgvPrint({ titulo:'Resultado por Centro de Costos',
    subtitulo:`Período ${_rcFecha(D.desde)} a ${_rcFecha(D.hasta)} — en pesos, comprobantes reales`,
    cuerpo:`<table><thead><tr><th>Centro de costos</th><th class="r">Unidades</th><th class="r">Ventas</th><th class="r">Costos</th>
      <th class="r">IVA + IIBB</th><th class="r">Otros gastos</th><th class="r">Resultado</th><th class="r">Margen</th></tr></thead>
      <tbody>${(D.filas||[]).map(f=>fila(f,false)).join('')}${fila(T,true)}</tbody></table>${nota}`,
    apaisado:true });
}

/* ─────────── Excel ─────────── */
async function rccExcel(){
  if(!_rccData){ toast('Consultá primero','err'); return; }
  if(!window.ExcelJS){
    try{ await new Promise((res,rej)=>{ const s=document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
    catch(e){ toast(e.message,'err'); return; }
  }
  const D=_rccData, T=D.totales||{};
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Resultado');
  ws.columns=[{width:12},{width:28},{width:11},{width:16},{width:16},{width:15},{width:15},{width:16},{width:10},{width:13}];
  ws.addRow([`Resultado por Centro de Costos — ${_rcFecha(D.desde)} a ${_rcFecha(D.hasta)}`]).font={bold:true,size:13};
  ws.addRow(['En pesos, sólo comprobantes reales']).font={italic:true,color:{argb:'FF666666'}};
  ws.addRow([]);
  const hr=ws.addRow(['Centro','Descripción','Unidades','Ventas','Costos','IVA + IIBB','Otros gastos','Resultado','Margen %','Sin costo (u.)']);
  hr.eachCell(c=>{ c.font={bold:true}; c.border={bottom:{style:'thin'}}; });
  const NUM='#,##0.00';
  const add=(f,tot)=>{
    const r=ws.addRow([tot?'':(f.sinAsignar?'':f.ccos), tot?'Total':(f.sinAsignar?'Sin asignar':f.detalle),
      f.unidades,f.ventas,f.costos,f.impuestos,f.otros,f.resultado,f.margen,f.sinCosto||null]);
    [4,5,6,7,8,9].forEach(i=>{ r.getCell(i).numFmt=NUM; });
    if(tot) r.eachCell(c=>{ c.font={bold:true}; c.border={top:{style:'medium',color:{argb:'FF0A58CA'}}}; });
  };
  (D.filas||[]).forEach(f=>add(f,false)); add(T,true);
  ws.views=[{state:'frozen', ySplit:4}];
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Resultado_CCostos_${(D.desde||'').replace(/-/g,'')}_${(D.hasta||'').replace(/-/g,'')}.xlsx`;
  a.click(); URL.revokeObjectURL(a.href);
}

function _rcStyle(){
  if(document.getElementById('rcc-style')) return;
  const st=document.createElement('style'); st.id='rcc-style';
  st.textContent=`
    #rcc-head,.rc-row{display:grid;gap:8px;align-items:center;padding:7px 12px}
    #rcc-head{background:var(--s2);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1);position:sticky;top:0;z-index:3}
    #rcc-head .r,.rc-row .r{text-align:right}
    .rc-row .c{text-align:center}
    .rc-row{font-size:13px;border-bottom:1px solid var(--b1);font-family:var(--mono)}
    .rc-row .rc-cc{font-family:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .rc-row:hover{background:var(--s2)}
    .rc-res{font-weight:600}
    .rc-neg{color:var(--red)}
    .rc-sin{color:var(--t2);background:rgba(0,0,0,.02)}
    .rc-tot{background:var(--s2);border-top:2px solid var(--acc);font-weight:600}
    .rc-warn{color:#B45309;cursor:pointer;font-size:15px}
    .rc-link{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}
    .rc-link:hover{color:var(--acc)}
    .rc-warn:hover{color:#854F0B}
    .rc-est{color:var(--t2);cursor:help;font-size:15px}
    .rc-banner{margin:10px 12px 4px;padding:8px 12px;border-radius:6px;font-size:12px;line-height:1.5;
      background:rgba(239,159,39,.14);color:#854F0B;border-left:3px solid #EF9F27}
    .rc-banner-est{background:rgba(55,138,221,.08);color:var(--t2);border-left-color:#378ADD}
  `;
  document.head.appendChild(st);
}
