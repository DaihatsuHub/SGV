// ═══════════════════════════════════════════════════════════
// CUENTA DE SOCIOS (Ricardo, 29/12/2026) — Utilidades → 🤝 Cuenta de Socios
// Reemplaza la planilla SOCIOS.xlsx (hoja FINAL). Saldo = anterior + aporte − debe + haber.
// Prefijo: soc. Los datos los da el server (/socios); por ahora todo se carga a mano.
// ═══════════════════════════════════════════════════════════
let _socFilas = [], _socSel = null, _socEdit = null;
const SOC_TIPOS = [['APORTE','Aporte'],['RETIRO','Retiro'],['FOB','FOB / pago a proveedor'],['COMPRA','Compra'],
  ['DESPACHO','Gasto de despacho'],['GASTO','Gasto'],['COBRANZA','Cobranza'],['OTRO','Otro']];
const _socNomTipo = t => (SOC_TIPOS.find(x=>x[0]===t)||[t,t])[1];
// A qué columna va el importe según el tipo (en OTRO se elige)
const _socCol = t => t==='APORTE'||t==='RETIRO' ? 'aporte' : t==='COBRANZA' ? 'haber' : 'debe';
const _socF = n => (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
const _socFec = f => { const d=String(f||'').substring(0,10).split('-'); return d.length===3?`${d[2]}/${d[1]}/${d[0].substring(2)}`:''; };
const _socNum = v => { const s=String(v??'').trim(); if(!s) return 0; return parseFloat(s.includes(',')?s.replace(/\./g,'').replace(',','.'):s)||0; };

async function renderSocios(){
  const body=document.getElementById('soc-body'); if(!body) return;
  body.innerHTML='<div class="empty" style="margin-top:40px">⏳ Cargando...</div>';
  try{
    const r=await apiGet('/socios');
    if(!r||!r.ok) throw new Error((r&&r.error)||'No se pudo leer');
    _socFilas=r.filas||[];
    let s=0; _socFilas.forEach(f=>{ s+= (Number(f.aporte)||0)-(Number(f.debe)||0)+(Number(f.haber)||0); f._saldo=s; });
    socPintar(true);
  }catch(e){ body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+esc(e.message)+'</div>'; }
}
function _socFiltradas(){
  const g=id=>(document.getElementById(id)?.value||'').trim();
  const d=g('soc-desde'), h=g('soc-hasta'), t=g('soc-tipo'), so=g('soc-socio'), q=g('soc-q').toUpperCase();
  return _socFilas.filter(f=>(!d||f.fecha>=d)&&(!h||f.fecha<=h)&&(!t||f.tipo===t)&&(!so||(f.socio||'')===so)
    &&(!q||((f.concepto||'')+' '+(f.obs||'')).toUpperCase().includes(q)));
}
function socPintar(alFinal){
  const body=document.getElementById('soc-body'); if(!body) return;
  const L=_socFiltradas();
  if(!L.length){ body.innerHTML='<div class="empty" style="margin-top:40px">Sin movimientos</div>'; document.getElementById('soc-tot').textContent=''; return; }
  let ta=0,td=0,th=0;
  const tr=L.map(f=>{ ta+=+f.aporte||0; td+=+f.debe||0; th+=+f.haber||0;
    return `<tr class="${f.id===_socSel?'soc-sel':''}" onclick="socElegir(${f.id})" ondblclick="socModif()">
      <td class="m">${_socFec(f.fecha)}</td><td title="${esc(f.obs||'')}">${esc(f.concepto)}${f.obs?' <span style="color:var(--t3)">💬</span>':''}</td>
      <td>${esc(_socNomTipo(f.tipo))}</td><td class="c">${esc(f.socio||'')}</td><td>${esc(f.ccos||'')}</td>
      <td class="r m" style="color:${(+f.aporte||0)<0?'var(--red)':'var(--grn)'}">${+f.aporte?_socF(f.aporte):''}</td>
      <td class="r m" style="color:var(--red)">${+f.debe?_socF(f.debe):''}</td>
      <td class="r m" style="color:var(--t2)">${f.cotiz?_socF(f.cotiz):''}</td>
      <td class="r m" style="color:var(--grn)">${+f.haber?_socF(f.haber):''}</td>
      <td class="r m" style="font-weight:600">${_socF(f._saldo)}</td></tr>`; }).join('');
  body.innerHTML=`<table class="soc-t sgv-cebra"><thead><tr><th style="width:80px">Fecha</th><th>Concepto</th><th style="width:150px">Tipo</th><th style="width:50px" class="c">Socio</th><th style="width:70px">C.Costos</th>
      <th class="r" style="width:130px">Aporte / Retiro</th><th class="r" style="width:130px">Debe</th><th class="r" style="width:80px">U$S</th><th class="r" style="width:130px">Haber</th><th class="r" style="width:140px">Saldo</th></tr></thead>
    <tbody>${tr}</tbody>
    <tfoot><tr><td></td><td>TOTAL · ${L.length} movimiento${L.length===1?'':'s'}</td><td></td><td></td><td></td>
      <td class="r m">${_socF(ta)}</td><td class="r m">${_socF(td)}</td><td></td><td class="r m">${_socF(th)}</td><td class="r m">${_socF(ta-td+th)}</td></tr></tfoot></table>`;
  const ult=_socFilas[_socFilas.length-1];
  document.getElementById('soc-tot').innerHTML=`Saldo de la cuenta: <b>$ ${_socF(ult?ult._saldo:0)}</b>`;
  if(alFinal){ const w=document.getElementById('soc-body'); w.scrollTop=w.scrollHeight; }
}
function socElegir(id){ _socSel=id; document.querySelectorAll('.soc-t tbody tr').forEach(tr=>tr.classList.toggle('soc-sel',tr.getAttribute('onclick')===`socElegir(${id})`)); }

// ── Alta / Modificación / Duplicar ──
function _socAbrir(f, titulo){
  _socEdit = f && f.id && titulo!=='dup' ? f.id : null;
  document.getElementById('soc-mtit').textContent = _socEdit ? 'Modificar movimiento' : (titulo==='dup'?'Duplicar movimiento':'Nuevo movimiento');
  const set=(id,v)=>{ const e=document.getElementById(id); if(e) e.value=v??''; };
  const hoy=new Date(Date.now()-3*3600000).toISOString().substring(0,10);
  set('sof-fecha', f?.fecha&&titulo!=='dup'?f.fecha:hoy);
  set('sof-tipo', f?.tipo||'GASTO'); set('sof-socio', f?.socio||''); set('sof-concepto', f?.concepto||'');
  set('sof-ccos', f?.ccos||''); set('sof-cotiz', f?.cotiz?String(f.cotiz).replace('.',','):''); set('sof-obs', f?.obs||'');
  const col = f ? (+f.aporte ? 'aporte' : +f.haber ? 'haber' : 'debe') : _socCol(f?.tipo||'GASTO');
  set('sof-col', col);
  const imp = f ? Math.abs(+f[col]||0) : 0;
  set('sof-imp', imp ? _socF(imp) : '');
  socTipoCambio(true);
  document.getElementById('ov-soc').classList.add('open');
  setTimeout(()=>document.getElementById('sof-concepto').focus(),50);
}
function socAlta(){ _socAbrir(null); }
function socModif(){ const f=_socFilas.find(x=>x.id===_socSel); if(!f){ toast('Elegí un movimiento','err'); return; } _socAbrir(f); }
function socDuplicar(){ const f=_socFilas.find(x=>x.id===_socSel); if(!f){ toast('Elegí un movimiento para duplicar','err'); return; } _socAbrir(f,'dup'); }
function socTipoCambio(noTocarCol){
  const t=document.getElementById('sof-tipo').value;
  const col=document.getElementById('sof-col');
  if(!noTocarCol) col.value=_socCol(t);
  col.disabled = t!=='OTRO';
  document.getElementById('sof-socio-w').style.opacity = (t==='APORTE'||t==='RETIRO')?1:.5;
}
async function socGuardar(){
  const g=id=>document.getElementById(id).value;
  const tipo=g('sof-tipo'), col=document.getElementById('sof-col').value, imp=Math.abs(_socNum(g('sof-imp')));
  if(!g('sof-fecha')){ toast('Falta la fecha','err'); return; }
  if(!g('sof-concepto').trim()){ toast('Falta el concepto','err'); return; }
  if(!imp){ toast('Falta el importe','err'); return; }
  const b={ id:_socEdit, fecha:g('sof-fecha'), tipo, socio:g('sof-socio'), concepto:g('sof-concepto'), ccos:g('sof-ccos'),
    cotiz:_socNum(g('sof-cotiz'))||null, obs:g('sof-obs'), aporte:0, debe:0, haber:0 };
  b[col] = (tipo==='RETIRO') ? -imp : imp;
  try{
    const r=await apiPost('/socios/guardar', b);
    if(!r||r.ok===false) throw new Error((r&&r.error)||'No se pudo grabar');
    closeOv('ov-soc'); _socSel=r.id; toast('Movimiento grabado','scs'); await renderSocios(); socElegir(r.id);
  }catch(e){ toast('Error: '+e.message,'err'); }
}
async function socBorrar(){
  const f=_socFilas.find(x=>x.id===_socSel); if(!f){ toast('Elegí un movimiento','err'); return; }
  if(!confirm(`¿Borrar el movimiento del ${_socFec(f.fecha)} "${f.concepto}"?`)) return;
  try{ const r=await apiPost('/socios/borrar',{ id:f.id }); if(!r||r.ok===false) throw new Error((r&&r.error)||'No se pudo borrar');
    _socSel=null; toast('Movimiento borrado','scs'); renderSocios(); }catch(e){ toast('Error: '+e.message,'err'); }
}

// ── Excel ──
async function socExcel(){
  const L=_socFiltradas(); if(!L.length){ toast('No hay movimientos','err'); return; }
  if(!window.ExcelJS){ try{ await new Promise((res,rej)=>{ const s=document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'; s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
    catch(e){ toast(e.message,'err'); return; } }
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Socios');
  ws.columns=[{width:11},{width:50},{width:18},{width:7},{width:10},{width:16},{width:16},{width:9},{width:16},{width:18},{width:30}];
  ws.addRow(['Cuenta de Socios']).font={bold:true,size:14}; ws.addRow([]);
  const hr=ws.addRow(['Fecha','Concepto','Tipo','Socio','C.Costos','Aporte/Retiro','Debe','U$S','Haber','Saldo','Observaciones']);
  hr.font={bold:true}; hr.eachCell(c=>{ c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE2EAF5'}}; });
  L.forEach(f=>{ const r=ws.addRow([new Date(f.fecha+'T12:00:00'), f.concepto, _socNomTipo(f.tipo), f.socio||'', f.ccos||'',
      +f.aporte||null, +f.debe||null, f.cotiz?+f.cotiz:null, +f.haber||null, f._saldo, f.obs||'']);
    r.getCell(1).numFmt='dd/mm/yy'; [6,7,9,10].forEach(i=>r.getCell(i).numFmt='#,##0.00'); r.getCell(8).numFmt='#,##0.00'; });
  ws.views=[{state:'frozen',ySplit:3}];
  ws.autoFilter={ from:{row:3,column:1}, to:{row:3+L.length,column:11} };
  const buf=await sgvXlsBuffer(wb);
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Socios_${new Date().toISOString().substring(0,10)}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
}
function socImprimir(){
  const t=document.querySelector('.soc-t'); if(!t){ toast('No hay movimientos','err'); return; }
  sgvPrint({ titulo:'Cuenta de Socios', subtitulo:document.getElementById('soc-tot').textContent, cuerpo:t.outerHTML });
}
