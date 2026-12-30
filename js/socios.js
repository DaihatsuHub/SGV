// ═══════════════════════════════════════════════════════════
// CUENTA DE SOCIOS (Ricardo, 29/12/2026) — Utilidades → 🤝 Cuenta de Socios
// Reemplaza la planilla SOCIOS.xlsx (hoja FINAL). Saldo = anterior + aporte − debe + haber.
// Prefijo: soc. Los datos los da el server (/socios); por ahora todo se carga a mano.
// ═══════════════════════════════════════════════════════════
let _socFilas = [], _socRubros = [], _socSel = null, _socEdit = null;
const SOC_TIPOS = [['APORTE','Aporte'],['RETIRO','Retiro'],['FOB','FOB / pago a proveedor'],['COMPRA','Compra'],
  ['DESPACHO','Gasto de despacho'],['GASTO','Gasto'],['COBRANZA','Cobranza'],['OTRO','Otro']];
const _socNomTipo = t => (SOC_TIPOS.find(x=>x[0]===t)||[t,t])[1];
// RUBRO (Ricardo, 29/12/2026): la clasificación del cuadro resumen; dice la columna del importe
const _socRub = c => _socRubros.find(r=>r.codigo===c);
const _socNomRub = c => (_socRub(c)||{}).detalle || c || '— sin rubro —';
const _SOC_COLN = { aporte:'Aporte', retiro:'Retiro (aporte en negativo)', debe:'Debe', haber:'Haber' };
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
    _socFilas=r.filas||[]; _socRubros=r.rubros||[]; _socLlenarRubros();
    let s=0; _socFilas.forEach(f=>{ s+= (Number(f.aporte)||0)-(Number(f.debe)||0)+(Number(f.haber)||0); f._saldo=s; });
    socPintar(true);
  }catch(e){ body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+esc(e.message)+'</div>'; }
}
// Conceptos mensuales destacados (Ricardo, 30/12/2026): un color por negocio
// (HD azul, Impacto violeta, Calculadoras verde); cobranzas más fuerte que gastos.
const _SOC_COLOR = { COB_HD:'#cfe0fb', GAS_HD:'#e8f0fd', COB_HI:'#e3d5f8', GAS_HI:'#f2ebfc', COB_CALC:'#cdeedd', GAS_CALC:'#e9f7ef' };
const _socBg = r => _SOC_COLOR[r] ? `background:${_SOC_COLOR[r]} !important;` : '';
function _socLlenarRubros(){
  const op=_socRubros.filter(r=>r.activo!==false).map(r=>`<option value="${esc(r.codigo)}">${esc(r.detalle)}</option>`).join('');
  const fl=document.getElementById('soc-rubro'); if(fl){ const v=fl.value; fl.innerHTML='<option value="">Todos los rubros</option>'+_socRubros.map(r=>`<option value="${esc(r.codigo)}">${esc(r.detalle)}</option>`).join(''); fl.value=v; }
  const fm=document.getElementById('sof-rubro'); if(fm) fm.innerHTML='<option value="">— Elegí el rubro —</option>'+op;
}
function _socFiltradas(){
  const g=id=>(document.getElementById(id)?.value||'').trim();
  const d=g('soc-desde'), h=g('soc-hasta'), ru=g('soc-rubro'), q=g('soc-q').toUpperCase();
  return _socFilas.filter(f=>(!d||f.fecha>=d)&&(!h||f.fecha<=h)&&(!ru||f.rubro===ru)
    &&(!q||((f.concepto||'')+' '+(f.obs||'')).toUpperCase().includes(q)));
}
function socPintar(alFinal){
  const body=document.getElementById('soc-body'); if(!body) return;
  const L=_socFiltradas();
  if(!L.length){ body.innerHTML='<div class="empty" style="margin-top:40px">Sin movimientos</div>'; document.getElementById('soc-tot').textContent=''; return; }
  let ta=0,td=0,th=0;
  const tr=L.map(f=>{ ta+=+f.aporte||0; td+=+f.debe||0; th+=+f.haber||0;
    return `<tr class="${f.id===_socSel?'soc-sel':''}${_SOC_COLOR[f.rubro]?' soc-dest':''}" style="--socbg:${_SOC_COLOR[f.rubro]||'transparent'}" onclick="socElegir(${f.id})" ondblclick="socModif()">
      <td class="m">${_socFec(f.fecha)}</td><td title="${esc(f.obs||'')}">${esc(f.concepto)}${f.obs?' <span style="color:var(--t3)">💬</span>':''}</td>
      <td title="${esc(_socNomRub(f.rubro))}">${esc(_socNomRub(f.rubro))}</td><td class="c">${esc(f.socio||'')}</td><td>${esc(f.ccos||'')}</td>
      <td class="r m" style="color:${(+f.aporte||0)<0?'var(--red)':'var(--grn)'}">${+f.aporte?_socF(f.aporte):''}</td>
      <td class="r m" style="color:var(--red)">${+f.debe?_socF(f.debe):''}</td>
      <td class="r m" style="color:var(--t2)">${f.cotiz?_socF(f.cotiz):''}</td>
      <td class="r m" style="color:var(--grn)">${+f.haber?_socF(f.haber):''}</td>
      <td class="r m" style="font-weight:600">${_socF(f._saldo)}</td></tr>`; }).join('');
  body.innerHTML=`<table class="soc-t sgv-cebra"><thead><tr><th style="width:80px">Fecha</th><th>Concepto</th><th style="width:190px">Rubro</th><th style="width:50px" class="c">Socio</th><th style="width:70px">C.Costos</th>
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
  _socLlenarRubros();
  set('sof-rubro', f?.rubro||''); set('sof-socio', f?.socio||''); set('sof-concepto', f?.concepto||'');
  set('sof-ccos', f?.ccos||''); set('sof-cotiz', f?.cotiz?String(f.cotiz).replace('.',','):''); set('sof-obs', f?.obs||'');
  const imp = f ? Math.abs(+f.aporte||0)+Math.abs(+f.debe||0)+Math.abs(+f.haber||0) : 0;
  set('sof-imp', imp ? _socF(imp) : '');
  socRubroCambio();
  document.getElementById('ov-soc').classList.add('open');
  setTimeout(()=>document.getElementById('sof-concepto').focus(),50);
}
function socAlta(){ _socAbrir(null); }
function socModif(){ const f=_socFilas.find(x=>x.id===_socSel); if(!f){ toast('Elegí un movimiento','err'); return; } _socAbrir(f); }
function socDuplicar(){ const f=_socFilas.find(x=>x.id===_socSel); if(!f){ toast('Elegí un movimiento para duplicar','err'); return; } _socAbrir(f,'dup'); }
function socRubroCambio(){
  const r=_socRub(document.getElementById('sof-rubro').value);
  document.getElementById('sof-col').textContent = r ? (_SOC_COLN[r.columna]||r.columna) : '—';
  document.getElementById('sof-socio-w').style.opacity = r && (r.columna==='aporte'||r.columna==='retiro') ? 1 : .5;
}
async function socGuardar(){
  const g=id=>document.getElementById(id).value;
  const imp=Math.abs(_socNum(g('sof-imp')));
  if(!g('sof-fecha')){ toast('Falta la fecha','err'); return; }
  if(!g('sof-rubro')){ toast('Elegí el rubro','err'); return; }
  if(!g('sof-concepto').trim()){ toast('Falta el concepto','err'); return; }
  if(!imp){ toast('Falta el importe','err'); return; }
  const b={ id:_socEdit, fecha:g('sof-fecha'), rubro:g('sof-rubro'), socio:g('sof-socio'), concepto:g('sof-concepto'), ccos:g('sof-ccos'),
    cotiz:_socNum(g('sof-cotiz'))||null, obs:g('sof-obs'), importe:imp };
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
  ws.columns=[{width:11},{width:50},{width:30},{width:7},{width:10},{width:16},{width:16},{width:9},{width:16},{width:18},{width:30}];
  ws.addRow(['Cuenta de Socios']).font={bold:true,size:14}; ws.addRow([]);
  const hr=ws.addRow(['Fecha','Concepto','Rubro','Socio','C.Costos','Aporte/Retiro','Debe','U$S','Haber','Saldo','Observaciones']);
  hr.font={bold:true}; hr.eachCell(c=>{ c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE2EAF5'}}; });
  L.forEach(f=>{ const r=ws.addRow([new Date(f.fecha+'T12:00:00'), f.concepto, _socNomRub(f.rubro), f.socio||'', f.ccos||'',
      +f.aporte||null, +f.debe||null, f.cotiz?+f.cotiz:null, +f.haber||null, f._saldo, f.obs||'']);
    r.getCell(1).numFmt='dd/mm/yy'; [6,7,9,10].forEach(i=>r.getCell(i).numFmt='#,##0.00'); r.getCell(8).numFmt='#,##0.00';
    if(_SOC_COLOR[f.rubro]) r.eachCell({includeEmpty:true},c=>{ c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+_SOC_COLOR[f.rubro].slice(1).toUpperCase()}}; }); });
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

// ── CUADRO RESUMEN por rubro (Ricardo, 29/12/2026): el de la derecha de SOCIOS.xlsx ──
// Respeta los filtros de fecha (y de concepto). Total = saldo del período.
function _socResumen(){
  const d=(document.getElementById('soc-desde')?.value||''), h=(document.getElementById('soc-hasta')?.value||''), q=(document.getElementById('soc-q')?.value||'').trim().toUpperCase();
  const L=_socFilas.filter(f=>(!d||f.fecha>=d)&&(!h||f.fecha<=h)&&(!q||((f.concepto||'')+' '+(f.obs||'')).toUpperCase().includes(q)));
  const por={}; let retUsd=0, tot=0;
  L.forEach(f=>{ const k=f.rubro||''; const v=(+f.aporte||0)-(+f.debe||0)+(+f.haber||0); por[k]=(por[k]||0)+v; tot+=v;
    if(_socRub(f.rubro)?.columna==='retiro' && +f.cotiz>0) retUsd+=(+f.aporte||0)/(+f.cotiz); });
  const filas=_socRubros.map(r=>({ cod:r.codigo, det:r.detalle, v:por[r.codigo]||0 })).filter(x=>Math.abs(x.v)>0.005);
  if(Math.abs(por['']||0)>0.005) filas.push({ cod:'', det:'— sin rubro —', v:por[''] });
  return { filas, tot, retUsd, n:L.length, d, h };
}
function socResumen(){
  if(!_socFilas.length){ toast('No hay movimientos','err'); return; }
  const R=_socResumen();
  const per = R.d||R.h ? `del ${R.d?_socFec(R.d):'inicio'} al ${R.h?_socFec(R.h):'hoy'}` : 'todos los movimientos';
  let h=`<div style="font-size:12px;color:var(--t2);margin-bottom:8px">${esc(per)} · ${R.n} movimientos</div>
   <table class="soc-t sgv-cebra" id="soc-res-t" style="max-width:640px"><thead><tr><th>Rubro</th><th class="r" style="width:180px">Importe $</th></tr></thead><tbody>`;
  R.filas.forEach(x=>{ h+=`<tr style="${_socBg(x.cod)}"><td style="${_socBg(x.cod)}">${esc(x.det)}</td><td class="r m" style="${_socBg(x.cod)}color:${x.v<0?'var(--red)':'var(--grn)'}">${_socF(x.v)}</td></tr>`; });
  h+=`</tbody><tfoot><tr><td>TOTAL (saldo del período)</td><td class="r m">${_socF(R.tot)}</td></tr></tfoot></table>
   ${R.retUsd?`<div style="margin-top:10px;font-size:13px">Retiros en U$S: <b style="font-family:var(--mono)">${_socF(R.retUsd)}</b> <span style="font-size:11px;color:var(--t3)">(cada retiro ÷ su cotización)</span></div>`:''}`;
  const ov=_vcVentana(); ov.style.display='flex';
  document.getElementById('vc-tit').textContent='Cuenta de Socios · Cuadro resumen';
  document.getElementById('vc-body').innerHTML=h;
  const xls=document.getElementById('vc-xls'); if(xls){ xls.style.display=''; xls.onclick=socResumenExcel; }
  document.getElementById('vc-print').onclick=()=>sgvPrint({ titulo:'Cuenta de Socios · Cuadro resumen', subtitulo:per, cuerpo:document.getElementById('vc-body').innerHTML });
}
async function socResumenExcel(){
  const R=_socResumen();
  if(!window.ExcelJS){ try{ await new Promise((res,rej)=>{ const s=document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'; s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
    catch(e){ toast(e.message,'err'); return; } }
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Resumen');
  ws.columns=[{width:40},{width:20}];
  ws.addRow(['Cuenta de Socios · Cuadro resumen']).font={bold:true,size:14};
  ws.addRow([R.d||R.h?`Del ${R.d?_socFec(R.d):'inicio'} al ${R.h?_socFec(R.h):'hoy'}`:'Todos los movimientos']); ws.addRow([]);
  const hr=ws.addRow(['Rubro','Importe $']); hr.font={bold:true};
  R.filas.forEach(x=>{ const r=ws.addRow([x.det,x.v]); r.getCell(2).numFmt='#,##0.00';
    if(_SOC_COLOR[x.cod]) r.eachCell(c=>{ c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+_SOC_COLOR[x.cod].slice(1).toUpperCase()}}; }); });
  const t=ws.addRow(['TOTAL (saldo del período)',R.tot]); t.font={bold:true}; t.getCell(2).numFmt='#,##0.00';
  if(R.retUsd){ ws.addRow([]); const u=ws.addRow(['Retiros en U$S',R.retUsd]); u.getCell(2).numFmt='#,##0.00'; }
  const buf=await sgvXlsBuffer(wb);
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Socios_resumen_${new Date().toISOString().substring(0,10)}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
}

// ── TABLA DE RUBROS (alta y modificación) ──
function socRubros(){
  const fil=_socRubros.map((r,i)=>`<tr>
    <td><input class="finp" value="${esc(r.codigo)}" disabled style="width:100px"></td>
    <td><input class="finp" id="sr-det-${i}" value="${esc(r.detalle)}" style="width:100%"></td>
    <td><select class="finp" id="sr-col-${i}">${Object.entries(_SOC_COLN).map(([k,v])=>`<option value="${k}"${r.columna===k?' selected':''}>${v}</option>`).join('')}</select></td>
    <td><input class="finp" id="sr-ord-${i}" value="${r.orden}" style="width:60px;text-align:right"></td>
    <td class="c"><input type="checkbox" id="sr-act-${i}"${r.activo!==false?' checked':''}></td>
    <td><button class="btn" onclick="socRubroGuardar(${i})">💾</button></td></tr>`).join('');
  const h=`<table class="soc-t"><thead><tr><th>Código</th><th>Detalle</th><th>Columna</th><th>Orden</th><th>Activo</th><th></th></tr></thead><tbody>${fil}
    <tr><td><input class="finp" id="sr-cod-n" placeholder="NUEVO" maxlength="12" style="width:100px;text-transform:uppercase"></td>
      <td><input class="finp" id="sr-det-n" placeholder="Detalle del rubro nuevo" style="width:100%"></td>
      <td><select class="finp" id="sr-col-n">${Object.entries(_SOC_COLN).map(([k,v])=>`<option value="${k}"${k==='debe'?' selected':''}>${v}</option>`).join('')}</select></td>
      <td><input class="finp" id="sr-ord-n" value="${_socRubros.length+1}" style="width:60px;text-align:right"></td><td></td>
      <td><button class="btn pri" onclick="socRubroGuardar('n')">＋</button></td></tr></tbody></table>`;
  const ov=_vcVentana(); ov.style.display='flex';
  document.getElementById('vc-tit').textContent='Cuenta de Socios · Rubros';
  document.getElementById('vc-body').innerHTML=h;
  const xls=document.getElementById('vc-xls'); if(xls) xls.style.display='none';
  document.getElementById('vc-print').onclick=()=>sgvPrint({ titulo:'Cuenta de Socios · Rubros', cuerpo:h });
}
async function socRubroGuardar(i){
  const g=id=>document.getElementById(id);
  const b = i==='n'
    ? { codigo:g('sr-cod-n').value, detalle:g('sr-det-n').value, columna:g('sr-col-n').value, orden:g('sr-ord-n').value, activo:true }
    : { codigo:_socRubros[i].codigo, detalle:g('sr-det-'+i).value, columna:g('sr-col-'+i).value, orden:g('sr-ord-'+i).value, activo:g('sr-act-'+i).checked };
  if(!String(b.codigo||'').trim()){ toast('Falta el código','err'); return; }
  try{ const r=await apiPost('/socios/rubros/guardar',b); if(!r||r.ok===false) throw new Error((r&&r.error)||'No se pudo grabar');
    toast('Rubro grabado','scs'); await renderSocios(); socRubros(); }catch(e){ toast('Error: '+e.message,'err'); }
}
