// ═══════════════════════════════════════════════════════════
// LISTADO DE COBRANZAS — recibos de un período, con columnas
// por instrumento de pago (Efectivo, Transfer., Cheques,
// Retenc., Ajuste) + Total. Se arma del lado cliente.
// ═══════════════════════════════════════════════════════════
let _lcobRows  = [];
let _lcobRets  = [];     // códigos de retención presentes en el período (una columna c/u)

// ¿Unificar todas las retenciones en una sola columna?
function _lcobRetTot(){ return !!document.getElementById('lcob-rettot')?.checked; }

// Columnas de retención a mostrar: una por código, o una sola totalizada
function _lcobRetCols(){
  return _lcobRetTot() ? [{key:'__TOT__', label:'Retenc.'}] : _lcobRets.map(k=>({key:k, label:k}));
}
function _lcobRetVal(ins, key){ return key==='__TOT__' ? (ins.retenc||0) : (ins.rets?.[key]||0); }

// Al cambiar el check no hace falta recalcular: solo redibujar
// DETALLADO (Ricardo, Dic 2026): debajo de cada recibo, cuánto canceló de cada comprobante
function _lcobDet(){ return !!document.getElementById('lcob-det')?.checked; }
function lcobToggleDet(){
  if(!_lcobRows.length) return;
  if(_lcobDet() && _lcobRows.some(x=>!x.det)) renderListCob(); else _lcobPintar();
}
function _lcobMonSim(m){ return (typeof nfMonSimbolo==='function') ? nfMonSimbolo(m||'P') : (m==='P'?'$':m); }
function _lcobDetTxt(d){ return (d.comp==='A/CUENTA'?'A/Cuenta':d.comp)+(d.percep?' (percepción)':'')+' · '+_lcobMonSim(d.moneda)+' '+_lcobFmt0(d.orig); }
function _lcobDetFilas(x, TPL, nRet){
  if(!_lcobDet() || !(x.det||[]).length) return '';
  return x.det.map(d=>`<div class="lcob-r" style="${TPL};padding:2px 12px 2px 12px;font-size:11px;color:var(--t2);background:rgba(127,127,127,.06)">
      <span></span><span></span>
      <span style="text-align:right">${d.cotiz?`<b style="background:#d9d9d9;color:#000;padding:0 5px;border-radius:3px">${_lcobCotTxt([{m:d.moneda,v:d.cotiz}])}</b>`:''}</span>
      <span></span>
      <span style="grid-column:span 2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">↳ ${esc(_lcobDetTxt(d))}</span>
      ${'<span></span>'.repeat(4+nRet)}
      <span></span>
      <span style="text-align:right;font-family:var(--mono)">${_lcobFmt0(d.pesos)}</span>
    </div>`).join('');
}
function lcobToggleRetTot(){ if(_lcobRows.length) _lcobPintar(); }

// Plantilla de columnas: se arma según cuántas retenciones haya
function _lcobTpl(){
  // Columnas de ANCHO FIJO (Ricardo, Nov 2026): con una columna "1fr" cada
  // renglón calculaba su propio ancho y se desarmaba el encolumnado.
  const rets=_lcobRetCols().map(()=>'92px').join(' ');
  return `display:grid;grid-template-columns:72px 100px 120px 48px 200px 40px 108px 104px 108px 108px ${rets} 84px 120px;gap:6px;align-items:center;width:max-content`;
}

// Cotización del recibo: la de cada moneda que cobró (Ricardo, Dic 2026)
function _lcobCotTxt(L){
  L=L||[]; const f=v=>Number(v).toLocaleString('es-AR',{minimumFractionDigits:Number.isInteger(Number(v))?0:2,maximumFractionDigits:2});
  if(!L.length) return ''; if(L.length===1) return f(L[0].v);
  return L.map(x=>x.m+' '+f(x.v)).join(' · ');
}
function _lcobCotCel(L){ const t=_lcobCotTxt(L); return `<span style="text-align:right">${t?`<b style="background:#d9d9d9;color:#000;padding:1px 5px;border-radius:3px">${esc(t)}</b>`:''}</span>`; }
function _lcobFecha(f){
  if(!f) return '';
  const p=String(f).substring(0,10).split('-');           // [yyyy, mm, dd]
  return p.length<3 ? String(f) : (p[2]+'/'+p[1]+'/'+p[0].slice(-2));  // DD/MM/AA
}
function _lcobFmt(n){ n=Number(n)||0; return n? n.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}) : ''; }
function _lcobFmt0(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
// Vienen resueltos del server; se dejan como función por compatibilidad
function _lcobRecNum(r){ return r._num || ((r.empresa||'')+(r.talonario||'')+String(r.numero||'').padStart(6,'0')); }
function _lcobCliRazon(cod, fila){
  if(fila && fila._razon!==undefined) return fila._razon;
  const c=(typeof CLIS!=='undefined')?CLIS.find(k=>(k.CLI_CODIGO||'').trim()===(cod||'').trim()):null;
  return c ? (c.CLI_RAZON||'') : '';
}
function _lcobVend(cod, fila){
  if(fila && fila._vend!==undefined) return fila._vend;
  const c=(typeof CLIS!=='undefined')?CLIS.find(k=>(k.CLI_CODIGO||'').trim()===(cod||'').trim()):null;
  return c ? (c.CLI_VEND||'').trim() : '';
}

// El cálculo lo hace el SERVER (/informes/cobranzas). Antes se bajaban
// recibo_pagos y cheques ENTEROS al navegador: crecen con el tiempo aunque se
// consulte una semana, y podían quedar desactualizados si otro usuario cobraba.

async function renderListCob(){
  const body=document.getElementById('lcob-body'); if(!body) return;
  body.innerHTML='<div class="empty" style="margin-top:40px">Cargando…</div>';
  const desde=document.getElementById('lcob-desde')?.value||'';
  const hasta=document.getElementById('lcob-hasta')?.value||'';
  const totEl=document.getElementById('lcob-total');
  const cntEl=document.getElementById('lcob-count');
  try{
    const qs=[];
    if(desde) qs.push('desde='+desde);
    if(hasta) qs.push('hasta='+hasta);
    if(_lcobDet()) qs.push('detalle=1');
    const vd=document.getElementById('lcob-vend')?.value||'', cc=document.getElementById('lcob-ccos')?.value||'';
    if(vd) qs.push('vend='+encodeURIComponent(vd));
    if(cc) qs.push('ccos='+encodeURIComponent(cc));
    const r=await apiGet('/informes/cobranzas'+(qs.length?'?'+qs.join('&'):''));
    if(!r.ok){ body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+(r.error||'Error')+'</div>'; return; }

    // El server ya devuelve cada fila con sus instrumentos separados
    _lcobRows=(r.filas||[]).map(f=>({
      rec:{ fecha:f.fecha, _num:f.recibo, cliente:f.codigo, _razon:f.razon, _vend:f.vend, _cot:f.cotiz||[] },
      ins:{ efectivo:f.efectivo, transf:f.transf, cheqF:f.cheqF, cheqE:f.cheqE,
            retenc:f.retenc, ajuste:f.ajuste, rets:f.rets||{} },
      total:f.total, det:f.det||null
    }));
    _lcobRets=r.retenciones||[];

    if(cntEl) cntEl.textContent=_lcobRows.length;
    if(!_lcobRows.length){
      if(totEl) totEl.textContent='$ 0,00';
      body.innerHTML='<div class="empty" style="margin-top:40px">Sin recibos en el período</div>';
      return;
    }
    _lcobPintar();
  }catch(e){
    console.error('renderListCob:', e);
    body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+(e.message||'Error')+'</div>';
  }
}

// Dibuja la grilla con las filas ya calculadas (se llama también al togglear retenciones)
function _lcobPintar(){
  const body=document.getElementById('lcob-body'); if(!body) return;
  _lcobHead();
  const RC=_lcobRetCols();
  const T={efectivo:0,transf:0,cheqF:0,cheqE:0,ajuste:0,total:0,rets:{}};
  _lcobRows.forEach(x=>{ T.efectivo+=x.ins.efectivo; T.transf+=x.ins.transf; T.cheqF+=x.ins.cheqF; T.cheqE+=x.ins.cheqE; T.ajuste+=x.ins.ajuste; T.total+=x.total;
    RC.forEach(c=>{ T.rets[c.key]=(T.rets[c.key]||0)+_lcobRetVal(x.ins,c.key); }); });
  const totEl=document.getElementById('lcob-total'); if(totEl) totEl.textContent='$ '+_lcobFmt0(T.total);
  const TPL=_lcobTpl();
  const numCell=v=>`<span style="text-align:right;font-family:var(--mono)">${_lcobFmt(v)}</span>`;
  body.innerHTML=_lcobRows.map(x=>`
    <div class="lcob-r" style="${TPL};padding:5px 12px;border-bottom:1px solid var(--b1);font-size:12px">
      <span style="color:var(--t2);font-family:var(--mono)">${_lcobFecha(x.rec.fecha)}</span>
      <span style="font-family:var(--mono);color:var(--acc)">${esc(_lcobRecNum(x.rec))}</span>
      ${_lcobCotCel(_lcobDet()?[]:x.rec._cot)}
      <span style="font-family:var(--mono);color:var(--t2)">${esc((x.rec.cliente||'').trim())}</span>
      <span title="${esc(_lcobCliRazon(x.rec.cliente,x.rec))}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">${esc(_lcobCliRazon(x.rec.cliente,x.rec))}</span>
      <span style="font-family:var(--mono);color:var(--t2)">${esc(_lcobVend(x.rec.cliente,x.rec))}</span>
      ${numCell(x.ins.efectivo)}${numCell(x.ins.transf)}${numCell(x.ins.cheqF)}${numCell(x.ins.cheqE)}
      ${RC.map(c=>numCell(_lcobRetVal(x.ins,c.key))).join('')}
      ${numCell(x.ins.ajuste)}
      <span style="text-align:right;font-family:var(--mono);font-weight:700">${_lcobFmt0(x.total)}</span>
    </div>`+_lcobDetFilas(x, TPL, RC.length)).join('')
    + `<div class="lcob-r lcob-tot" style="${TPL};padding:8px 12px;border-top:2px solid var(--acc);font-weight:700;font-family:var(--mono);font-size:11.5px;background:var(--s2);position:sticky;bottom:0">
        <span></span><span></span><span></span><span></span><span style="text-align:right">TOTALES (${_lcobRows.length})</span><span></span>
        <span style="text-align:right">${_lcobFmt0(T.efectivo)}</span>
        <span style="text-align:right">${_lcobFmt0(T.transf)}</span>
        <span style="text-align:right">${_lcobFmt0(T.cheqF)}</span>
        <span style="text-align:right">${_lcobFmt0(T.cheqE)}</span>
        ${RC.map(c=>`<span style="text-align:right">${_lcobFmt0(T.rets[c.key]||0)}</span>`).join('')}
        <span style="text-align:right">${_lcobFmt0(T.ajuste)}</span>
        <span style="text-align:right">${_lcobFmt0(T.total)}</span>
      </div>`;
  _lcobSyncScroll();
}

// Mantiene el encabezado alineado con las columnas al scrollear en horizontal.
// El encabezado está FUERA del div que scrollea, así que hay que moverlo a mano.
function _lcobSyncScroll(){
  const body=document.getElementById('lcob-body');
  const th=document.querySelector('#page-listcob .th-tab');
  if(!body||!th) return;
  const wrap=th.parentElement;
  if(wrap) wrap.style.overflow='hidden';       // el encabezado no scrollea solo
  body.onscroll=function(){ th.style.transform='translateX(-'+body.scrollLeft+'px)'; };
  th.style.transform='translateX(-'+body.scrollLeft+'px)';
}

// El encabezado se re-arma porque las columnas de retención son variables
function _lcobHead(){
  const th=document.querySelector('#page-listcob .th-tab'); if(!th) return;
  // min-width:max-content → el encabezado mide lo mismo que las filas, si no
  // las columnas se comprimen y dejan de coincidir al scrollear.
  th.setAttribute('style', _lcobTpl()+';padding:8px 12px;background:var(--s2);border-bottom:1px solid var(--b1);font-size:11px;color:var(--t2);will-change:transform');
  if(!document.getElementById('lcob-st')){ const st=document.createElement('style'); st.id='lcob-st';
    st.textContent='.lcob-r>span{overflow:hidden;white-space:nowrap;min-width:0}'; document.head.appendChild(st); }
  th.innerHTML=`<span>Fecha</span><span>Recibo</span><span style="text-align:right">Cotización</span><span>Cód</span><span>Cliente</span><span>Vend</span>`+
    `<span style="text-align:right">Efectivo</span><span style="text-align:right">Transfer.</span><span style="text-align:right">Cheque</span><span style="text-align:right">Echeq</span>`+
    _lcobRetCols().map(c=>`<span style="text-align:right" title="Retención ${esc(c.label)}">${esc(c.label)}</span>`).join('')+
    `<span style="text-align:right">Ajuste</span><span style="text-align:right">Total</span>`;
}

// ── Exportar / Imprimir ──
function _lcobExportRows(){
  return (_lcobRows||[]).map(x=>({
    fecha:_lcobFecha(x.rec.fecha), recibo:_lcobRecNum(x.rec), cot:_lcobDet()?'':_lcobCotTxt(x.rec._cot),
    codigo:x.rec.cliente||'', razon:_lcobCliRazon(x.rec.cliente,x.rec),
    vend:_lcobVend(x.rec.cliente,x.rec),
    efectivo:x.ins.efectivo, transf:x.ins.transf, cheqF:x.ins.cheqF, cheqE:x.ins.cheqE,
    rets:x.ins.rets||{}, retenc:x.ins.retenc, ajuste:x.ins.ajuste, total:x.total,
    det:_lcobDet()?(x.det||[]):[]
  }));
}
function _lcobLoadExcelJS(){
  return new Promise((resolve,reject)=>{
    if(window.ExcelJS) return resolve(window.ExcelJS);
    const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
    s.onload=()=>resolve(window.ExcelJS); s.onerror=()=>reject(new Error('ExcelJS'));
    document.head.appendChild(s);
  });
}
async function lcobExcel(){
  const rows=_lcobExportRows();
  if(!rows.length){ toast('Consultá primero un período con recibos','err'); return; }
  let ExcelJS; try{ ExcelJS=await _lcobLoadExcelJS(); }catch(e){ toast('No se pudo cargar Excel','err'); return; }
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Cobranzas');
  const desde=document.getElementById('lcob-desde')?.value||'', hasta=document.getElementById('lcob-hasta')?.value||'';
  ws.mergeCells(1,1,1,12+_lcobRetCols().length);
  const t=ws.getCell(1,1);
  t.value='Listado de Cobranzas'+((desde||hasta)?('  ('+(desde?_lcobFecha(desde):'…')+' a '+(hasta?_lcobFecha(hasta):'…')+')'):'');
  t.font={bold:true,size:14}; t.alignment={horizontal:'center'};
  const RC=_lcobRetCols(), RT=RC.map(c=>c.key);
  const hr=ws.addRow(['Fecha','Recibo','Cotización','Código','Cliente','Vend','Efectivo','Transfer.','Cheque','Echeq',...RC.map(c=>c.label),'Ajuste','Total']);
  hr.font={bold:true}; hr.eachCell(c=>{c.border={bottom:{style:'medium'}};});
  const nCols=10+RT.length+2;
  const numIdx=[]; for(let i=7;i<=nCols;i++) numIdx.push(i);
  const T={e:0,t:0,cf:0,ce:0,a:0,tot:0,rets:{}};
  for(const r of rows){
    T.e+=r.efectivo;T.t+=r.transf;T.cf+=r.cheqF;T.ce+=r.cheqE;T.a+=r.ajuste;T.tot+=r.total;
    RT.forEach(k=>{ T.rets[k]=(T.rets[k]||0)+(k==='__TOT__'?(r.retenc||0):(r.rets[k]||0)); });
    const row=ws.addRow([r.fecha,r.recibo,r.cot||'',r.codigo,r.razon,r.vend,r.efectivo,r.transf,r.cheqF,r.cheqE,
      ...RT.map(k=>(k==='__TOT__'?(r.retenc||null):(r.rets[k]||null))), r.ajuste, r.total]);
    numIdx.forEach(i=>row.getCell(i).numFmt='#,##0.00');
    if(r.cot){ const c=row.getCell(3); c.font={bold:true,color:{argb:'FF000000'}}; c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFD9D9D9'}}; c.alignment={horizontal:'right'}; }
    for(const d of r.det){
      const v=new Array(nCols).fill(null);
      v[2]=d.cotiz?_lcobCotTxt([{m:d.moneda,v:d.cotiz}]):null; v[4]='   ↳ '+_lcobDetTxt(d); v[nCols-1]=d.pesos;
      const dr=ws.addRow(v); dr.font={size:9,color:{argb:'FF555555'}}; dr.getCell(nCols).numFmt='#,##0.00';
      if(d.cotiz){ const c=dr.getCell(3); c.font={size:9,bold:true,color:{argb:'FF000000'}}; c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFD9D9D9'}}; c.alignment={horizontal:'right'}; }
    }
  }
  const tr=ws.addRow(['','','','','TOTALES','',T.e,T.t,T.cf,T.ce,...RT.map(k=>T.rets[k]||0),T.a,T.tot]);
  tr.font={bold:true}; numIdx.forEach(i=>tr.getCell(i).numFmt='#,##0.00');
  tr.eachCell(c=>{c.border={top:{style:'double'}};});
  ws.columns=[{width:11},{width:14},{width:16},{width:9},{width:30},{width:7},{width:13},{width:13},{width:13},{width:13},
    ...RT.map(()=>({width:12})),{width:11},{width:15}];
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a');
  a.href=url; a.download='Cobranzas_'+new Date().toISOString().slice(0,10)+'.xlsx';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function lcobPrint(){
  const rows=_lcobExportRows();
  if(!rows.length){ toast('Consultá primero un período con recibos','err'); return; }
  const _e=(typeof esc==='function')?esc:(s=>String(s==null?'':s));
  const desde=document.getElementById('lcob-desde')?.value||'', hasta=document.getElementById('lcob-hasta')?.value||'';
  const RC=_lcobRetCols(), RT=RC.map(c=>c.key);
  const T={e:0,t:0,cf:0,ce:0,a:0,tot:0,rets:{}};
  let cuerpo='';
  for(const r of rows){
    T.e+=r.efectivo;T.t+=r.transf;T.cf+=r.cheqF;T.ce+=r.cheqE;T.a+=r.ajuste;T.tot+=r.total;
    RT.forEach(k=>{ T.rets[k]=(T.rets[k]||0)+(k==='__TOT__'?(r.retenc||0):(r.rets[k]||0)); });
    cuerpo+=`<tr><td>${r.fecha}</td><td>${_e(r.recibo)}</td><td class="n">${r.cot?`<b style="background:#d9d9d9;color:#000;padding:0 3px">${_e(r.cot)}</b>`:''}</td><td>${_e(r.codigo)}</td><td>${_e(sgvCorta(r.razon))}</td><td>${_e(r.vend)}</td>`
      +`<td class="n">${_lcobFmt(r.efectivo)}</td><td class="n">${_lcobFmt(r.transf)}</td><td class="n">${_lcobFmt(r.cheqF)}</td><td class="n">${_lcobFmt(r.cheqE)}</td>`
      +RT.map(k=>`<td class="n">${_lcobFmt(k==='__TOT__'?(r.retenc||0):(r.rets[k]||0))}</td>`).join('')
      +`<td class="n">${_lcobFmt(r.ajuste)}</td><td class="n"><b>${_lcobFmt0(r.total)}</b></td></tr>`;
    for(const d of r.det) cuerpo+=`<tr style="color:#555;font-size:90%"><td></td><td></td><td class="n">${d.cotiz?`<b style="background:#d9d9d9;color:#000;padding:0 3px">${_e(_lcobCotTxt([{m:d.moneda,v:d.cotiz}]))}</b>`:''}</td>`
      +`<td colspan="${7+RT.length+1}">↳ ${_e(_lcobDetTxt(d))}</td><td class="n">${_lcobFmt0(d.pesos)}</td></tr>`;
  }
  const periodo=(desde||hasta)?(' · '+(desde?_lcobFecha(desde):'…')+' a '+(hasta?_lcobFecha(hasta):'…')):'';
  sgvPrint({
    titulo:'Listado de Cobranzas',
    apaisado:true,   // 14 columnas: en vertical no entra legible
    subtitulo:`Daihatsu Electronics — ${new Date().toLocaleDateString('es-AR')}${periodo} · ${rows.length} recibo(s)`,
    cuerpo:`<table>
    <thead><tr><th>Fecha</th><th>Recibo</th><th class="n">Cotización</th><th>Cód</th><th>Cliente</th><th>Vend</th><th class="n">Efectivo</th><th class="n">Transfer.</th><th class="n">Cheque</th><th class="n">Echeq</th>${RC.map(c=>`<th class="n">${_e(c.label)}</th>`).join('')}<th class="n">Ajuste</th><th class="n">Total</th></tr></thead>
    <tbody>${cuerpo}
    <tr class="tot"><td colspan="6">TOTALES</td><td class="n">${_lcobFmt0(T.e)}</td><td class="n">${_lcobFmt0(T.t)}</td><td class="n">${_lcobFmt0(T.cf)}</td><td class="n">${_lcobFmt0(T.ce)}</td>${RC.map(c=>`<td class="n">${_lcobFmt0(T.rets[c.key]||0)}</td>`).join('')}<td class="n">${_lcobFmt0(T.a)}</td><td class="n">${_lcobFmt0(T.tot)}</td></tr></tbody>
  </table>`
  });
}
