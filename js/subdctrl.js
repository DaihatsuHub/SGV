// ══════════════════════════════════════════════════════════════
//  SUBDIARIO DE IVA (CONTROL) — Ricardo, Dic 2026
//  Mismos comprobantes que el Subdiario de IVA, con las columnas del
//  listado del DOS (FAC_NRO … FAC_TOTAL) para controlar uno contra otro.
//  Un renglón por alícuota de IVA. Server: /informes/subdiario-control
// ══════════════════════════════════════════════════════════════
let _sicData = null;
const _SIC_COLS = [
  ['FAC_NRO','nro','t'],['FAC_FEC','fec','f'],['FAC_CLI','cli','t'],['FAC_RAZON','razon','t'],['FAC_CUIT','cuit','t'],
  ['FAC_PROV','prov','t'],['FAC_TIVA','tiva','t'],['FAC_PIVA','piva','n'],['FAC_SUB','sub','n'],['FAC_IVAG','ivag','n'],
  ['FAC_IVAN','ivan','n'],['FAC_IMPI','impi','n'],['FAC_PERCIB','percib','n'],['FAC_TPERIB','tperib','n'],
  ['FAC_PERCRN','percrn','n'],['FAC_TPERRN','tperrn','n'],['FAC_TPERCS','tpercs','n'],['FAC_PERCK','perck','n'],['FAC_TOTAL','total','n']
];
// Fecha como el DOS: d/m/aaaa sin ceros adelante
function _sicFec(s){ if(!s) return ''; const p=String(s).substring(0,10).split('-'); return p.length===3?`${+p[2]}/${+p[1]}/${p[0]}`:s; }
function _sicNum(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false}); }

function renderSubdCtrl(){
  const d=document.getElementById('sic-desde'), h=document.getElementById('sic-hasta');
  if(d && !d.value){ const t=new Date(); d.value=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-01`; }
  if(h && !h.value) h.value=new Date().toISOString().substring(0,10);
}

async function sicConsultar(){
  const body=document.getElementById('sic-body'); if(!body) return;
  const de=document.getElementById('sic-desde')?.value, ha=document.getElementById('sic-hasta')?.value;
  const em=document.getElementById('sic-empresa')?.value||'';
  if(!de||!ha){ toast('Elegí el período','err'); return; }
  body.innerHTML='<div class="empty" style="margin-top:30px">⏳ Calculando…</div>';
  try{
    const r=await apiGet(`/informes/subdiario-control?desde=${de}&hasta=${ha}&empresa=${em}`);
    if(!r.ok){ body.innerHTML=`<div class="empty">${esc(r.error||'Error')}</div>`; return; }
    _sicData=r; _sicPintar();
  }catch(e){ console.error(e); body.innerHTML='<div class="empty">Error al consultar</div>'; }
}

function _sicPintar(){
  const body=document.getElementById('sic-body'); const D=_sicData; if(!body||!D) return;
  if(!D.filas.length){ body.innerHTML='<div class="empty" style="margin-top:30px">Sin comprobantes en el período</div>'; return; }
  const th=_SIC_COLS.map(([t,,k])=>`<th${k==='n'?' class="r"':''}>${t}</th>`).join('');
  const td=x=>_SIC_COLS.map(([,c,k])=>k==='n'?`<td class="r${(Number(x[c])||0)<0?' neg':''}">${_sicNum(x[c])}</td>`:`<td>${esc(k==='f'?_sicFec(x[c]):String(x[c]??''))}</td>`).join('');
  const T=D.totales;
  const tot=_SIC_COLS.map(([,c,k],i)=>i===0?'<td><b>TOTAL</b></td>':(k==='n'&&c in T?`<td class="r"><b>${_sicNum(T[c])}</b></td>`:'<td></td>')).join('');
  body.innerHTML=`<style>
    .sic-t{border-collapse:collapse;font-size:11px;font-family:var(--mono);white-space:nowrap}
    .sic-t th{position:sticky;top:0;background:#1e3a6e;color:#fff;padding:5px 7px;text-align:left;font-weight:600}
    .sic-t td{padding:3px 7px;border-bottom:1px solid var(--b1)} .sic-t .r{text-align:right} .sic-t .neg{color:#c0392b}
    .sic-t tr:nth-child(even) td{background:var(--s2)} .sic-t tfoot td{border-top:2px solid #1e3a6e;background:#eef3fb}
  </style><table class="sic-t"><thead><tr>${th}</tr></thead><tbody>${D.filas.map(x=>`<tr>${td(x)}</tr>`).join('')}</tbody><tfoot><tr>${tot}</tr></tfoot></table>`;
  const st=document.getElementById('sic-status');
  if(st){
    const otras=(D.jurisdicciones||[]).map(j=>`${j.detalle||j.cod} → ${({IB:'IB',RN:'Río Negro',SA:'Salta',MI:'Misiones'})[j.va]}`).join(' · ');
    st.textContent=`${D.filas.length} renglón(es)`+(otras?' · Percepciones: '+otras:'');
  }
}

async function sicExcel(){
  if(!_sicData||!_sicData.filas.length){ toast('Consultá primero','err'); return; }
  if(!window.ExcelJS){
    try{ await new Promise((res,rej)=>{ const s=document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
    catch(e){ toast(e.message,'err'); return; }
  }
  const D=_sicData, wb=new ExcelJS.Workbook(), ws=wb.addWorksheet('Subdiario control');
  // Mismo formato que el listado del DOS: encabezado en la fila 1, datos desde la 2
  const hr=ws.addRow(_SIC_COLS.map(c=>c[0])); hr.font={bold:true};
  D.filas.forEach(x=>{
    const r=ws.addRow(_SIC_COLS.map(([,c,k])=>k==='n'?(Number(x[c])||0):(k==='f'?_sicFec(x[c]):(x[c]??''))));
    _SIC_COLS.forEach(([,,k],i)=>{ if(k==='n') r.getCell(i+1).numFmt='0.00'; });
  });
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);
  const de=document.getElementById('sic-desde')?.value||'', ha=document.getElementById('sic-hasta')?.value||'';
  const buf=await wb.xlsx.writeBuffer();
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Subdiario_IVA_control_${de}_${ha}.xlsx`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
