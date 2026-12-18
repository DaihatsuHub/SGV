/* ===========================================================================
   BORRADORES COBRADOS  (Cobranzas → Borradores Cobrados)   — Ricardo, Dic 2026
   - En el período, los recibos REALES que cobraron un borrador del que salió
     una factura a un TERCERO (Facturación → Factura de Borrador).
   - A esas facturas hay que hacerles el RECIBO OFICIAL (sólo contable).
   - "Sólo pendientes": las facturas de terceros que todavía tienen saldo contable.
   =========================================================================== */

let _bcData = null;

function _bcEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _bcFmt(n){ const v=Number(n)||0; return v===0?'':v.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function _bcFecha(f){ const p=(f||'').substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0].slice(-2)}`:(f||''); }
function _bcMon(m){ return (typeof nfMonSimbolo==='function') ? nfMonSimbolo(m||'P') : (m==='P'?'$':m); }
const _BC_GRID='72px 92px minmax(150px,1fr) 104px 110px 110px 104px minmax(150px,1fr) 110px 120px';

function renderBorrCob(){
  const d=document.getElementById('bc-desde'), h=document.getElementById('bc-hasta');
  if(d && !d.value){ const t=new Date(); d.value=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-01`; }
  if(h && !h.value){ h.value=new Date().toISOString().substring(0,10); }
  if(_bcData) _bcPintar();
}

async function bcConsultar(){
  const body=document.getElementById('bc-body'); if(!body) return;
  const g=id=>(document.getElementById(id)?.value||'').trim();
  const qs=[];
  if(g('bc-desde')) qs.push('desde='+g('bc-desde'));
  if(g('bc-hasta')) qs.push('hasta='+g('bc-hasta'));
  if(g('bc-empresa')) qs.push('empresa='+g('bc-empresa'));
  if(document.getElementById('bc-pend')?.checked) qs.push('pend=1');
  body.innerHTML='<div class="empty" style="margin-top:40px">⏳ Cargando…</div>';
  try{
    const r=await apiGet('/informes/borradores-cobrados'+(qs.length?'?'+qs.join('&'):''));
    if(!r.ok){ body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+_bcEsc(r.error||'Error')+'</div>'; return; }
    _bcData=r; _bcPintar();
  }catch(e){ body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+_bcEsc(e.message||'Error')+'</div>'; }
}

function _bcPintar(){
  const body=document.getElementById('bc-body'); if(!body||!_bcData) return;
  const F=_bcData.filas||[];
  const head=document.getElementById('bc-head');
  if(head){
    head.className='th-tab'; head.style.cssText=`display:grid;grid-template-columns:${_BC_GRID};gap:6px;padding:6px 10px;font-size:11px;color:var(--t2);background:var(--s2);border-bottom:1px solid var(--b1)`;
    head.innerHTML='<span>Fecha</span><span>Recibo</span><span>Cliente real</span><span>Borrador</span>'
      +'<span style="text-align:right">Cobrado</span><span style="text-align:right">Saldo borrador</span>'
      +'<span>Factura</span><span>Tercero</span><span style="text-align:right">Total contable</span><span style="text-align:right">Falta recibo oficial</span>';
  }
  const cnt=document.getElementById('bc-count'); if(cnt) cnt.textContent=F.length;
  if(!F.length){ body.innerHTML='<div class="empty" style="margin-top:40px">No hay borradores cobrados en el período</div>'; return; }
  const rL=f=>(typeof sgvRecLink==='function')?sgvRecLink(f.recId, f.recibo):_bcEsc(f.recibo);
  const cL=n=>(typeof sgvCompLink==='function')?sgvCompLink(n):_bcEsc(n);
  let tot=0;
  body.innerHTML=F.map(f=>{
    tot+=Number(f.facPend)||0;
    const pend=Number(f.facPend)>0.005;
    return `<div style="display:grid;grid-template-columns:${_BC_GRID};gap:6px;padding:5px 10px;font-size:12px;border-bottom:1px solid var(--b1);align-items:center">
      <span>${_bcFecha(f.fecha)}</span><span>${rL(f)}</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${_bcEsc(f.cliente+' '+f.razon)}">${_bcEsc(f.cliente)} ${_bcEsc(f.razon)}</span>
      <span>${cL(f.borrador)}</span>
      <span style="text-align:right;font-family:var(--mono)">${_bcMon(f.moneda)} ${_bcFmt(f.cobrado)}</span>
      <span style="text-align:right;font-family:var(--mono)">${f.borrSaldo?_bcMon(f.moneda)+' '+_bcFmt(f.borrSaldo):'<span style="color:var(--scs,#22c55e)">pagado</span>'}</span>
      <span>${cL(f.factura)}</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${_bcEsc(f.tercero+' '+f.terceroRazon)}">${_bcEsc(f.tercero)} ${_bcEsc(f.terceroRazon)}</span>
      <span style="text-align:right;font-family:var(--mono)">$ ${_bcFmt(f.facTotal)}</span>
      <span style="text-align:right;font-family:var(--mono);font-weight:700;color:${pend?'#c0392b':'var(--scs,#22c55e)'}">${pend?'$ '+_bcFmt(f.facPend):'✔ hecho'}</span>
    </div>`;
  }).join('') + `<div style="display:grid;grid-template-columns:${_BC_GRID};gap:6px;padding:7px 10px;font-size:12px;font-weight:700;border-top:2px solid var(--acc)">
      <span></span><span></span><span>Total falta recibo oficial</span><span></span><span></span><span></span><span></span><span></span><span></span>
      <span style="text-align:right;font-family:var(--mono);color:#c0392b">$ ${_bcFmt(tot)}</span></div>`;
}

function _bcSub(){ const D=_bcData||{}; return 'Período: '+_bcFecha(D.desde)+' a '+(D.hasta?_bcFecha(D.hasta):'hoy')+(document.getElementById('bc-pend')?.checked?' · sólo pendientes':''); }

function bcPrint(){
  if(!_bcData){ toast('Consultá primero','err'); return; }
  const F=_bcData.filas||[]; if(!F.length){ toast('No hay nada para imprimir','err'); return; }
  let tot=0;
  const filas=F.map(f=>{ tot+=Number(f.facPend)||0; return `<tr><td>${_bcFecha(f.fecha)}</td><td>${_bcEsc(f.recibo)}</td><td>${_bcEsc(f.cliente+' '+f.razon)}</td><td>${_bcEsc(f.borrador)}</td>
    <td class="r">${_bcMon(f.moneda)} ${_bcFmt(f.cobrado)}</td><td class="r">${f.borrSaldo?_bcFmt(f.borrSaldo):'pagado'}</td><td>${_bcEsc(f.factura)}</td><td>${_bcEsc(f.tercero+' '+f.terceroRazon)}</td>
    <td class="r">${_bcFmt(f.facTotal)}</td><td class="r"><b>${Number(f.facPend)>0.005?_bcFmt(f.facPend):'hecho'}</b></td></tr>`; }).join('');
  sgvPrint({ titulo:'Facturas de Terceros p/Recibos', subtitulo:_bcSub(),
    cuerpo:`<table><thead><tr><th>Fecha</th><th>Recibo</th><th>Cliente real</th><th>Borrador</th><th class="r">Cobrado</th><th class="r">Saldo borrador</th><th>Factura</th><th>Tercero</th><th class="r">Total contable</th><th class="r">Falta recibo oficial</th></tr></thead>
      <tbody>${filas}<tr class="fin"><td colspan="9"><b>Total falta recibo oficial</b></td><td class="r"><b>${_bcFmt(tot)}</b></td></tr></tbody></table>` });
}

async function bcExcel(){
  if(!_bcData){ toast('Consultá primero','err'); return; }
  const F=_bcData.filas||[]; if(!F.length){ toast('No hay nada para exportar','err'); return; }
  if(!window.ExcelJS){ await new Promise((res,rej)=>{ const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'; s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
  const wb=new ExcelJS.Workbook(), ws=wb.addWorksheet('Facturas de Terceros');
  ws.columns=[12,14,36,14,10,14,14,14,36,16,18].map(w=>({width:w}));
  const t=ws.addRow(['Facturas de Terceros p/Recibos']); t.font={bold:true,size:13};
  ws.addRow([_bcSub()]).font={italic:true,color:{argb:'FF666666'}}; ws.addRow([]);
  const hr=ws.addRow(['Fecha','Recibo','Cliente real','Borrador','Moneda','Cobrado','Saldo borrador','Factura','Tercero','Total contable','Falta recibo oficial']);
  hr.eachCell(c=>{ c.font={bold:true}; c.border={bottom:{style:'thin'}}; });
  let tot=0;
  for(const f of F){
    tot+=Number(f.facPend)||0;
    const r=ws.addRow([_bcFecha(f.fecha), f.recibo, f.cliente+' '+f.razon, f.borrador, _bcMon(f.moneda), f.cobrado, f.borrSaldo, f.factura, f.tercero+' '+f.terceroRazon, f.facTotal, f.facPend]);
    [6,7,10,11].forEach(i=>r.getCell(i).numFmt='#,##0.00');
    if(Number(f.facPend)>0.005) r.getCell(11).font={bold:true,color:{argb:'FFC0392B'}};
  }
  const rt=ws.addRow(['','','Total falta recibo oficial','','','','','','','',tot]); rt.font={bold:true}; rt.getCell(11).numFmt='#,##0.00';
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer(), a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download='Facturas_Terceros_Recibos_'+new Date().toISOString().substring(0,10)+'.xlsx'; a.click(); URL.revokeObjectURL(a.href);
}

// Auto-refresco: si entra un recibo o una factura, se vuelve a consultar
if(typeof sgvVigilar==='function') sgvVigilar('page-borrcob', { segs:['recibos','facturas'],
  actualizar: async()=>{ if(_bcData) await sgvConScroll('bc-body', bcConsultar); } });
