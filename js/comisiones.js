/* ===========================================================================
   LIQUIDACIÓN DE COMISIONES  (Ventas → Comisiones)
   - Se comisiona SOBRE LO COBRADO, neto de IVA y percepciones, en pesos.
   - Manda la FECHA DE APLICACIÓN del recibo: un cobro de septiembre aplicado
     en octubre corresponde a octubre.
   - Sólo facturas; las notas de crédito no descuentan; lo que quedó a cuenta
     no comisiona hasta aplicarse.
   - Un vendedor → el % de la factura o el de su ficha.
     Todos los vendedores → liquidación del gerente, con % fijo.
   =========================================================================== */

let _comData = null;

function _coEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _coFmt(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function _coFecha(f){ const p=(f||'').substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0].slice(-2)}`:(f||''); }   // dd/mm/aa
function _coVal(id){ return (document.getElementById(id)?.value||'').trim(); }
const COM_GRID='minmax(170px,1fr) 150px 130px 130px 70px 130px';

function renderComisiones(){
  _coStyle();
  const d=document.getElementById('com-desde'), h=document.getElementById('com-hasta');
  if(d && !d.value){ const t=new Date(); d.value=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-01`; }
  if(h && !h.value) h.value=new Date().toISOString().substring(0,10);
  const v=document.getElementById('com-vend');
  if(v && v.options.length<=1){
    v.innerHTML='<option value="">Vendedores de Gerencia — liquidación del gerente</option>'
      + '<option value="*GER">👥 Vendedores de Gerencia — uno por uno</option>'
      + (((typeof TABLAS!=='undefined'&&TABLAS['VEND'])||[])
         .map(x=>`<option value="${_coEsc(x.CODIGO)}">${_coEsc(x.CODIGO)} — ${_coEsc(x.DETALLE)}</option>`).join(''));
  }
  comPctSync();
  // No calcula solo: espera a que toque LIQUIDAR (Ricardo, Dic 2026)
  if(!_comData) _comEspera();
  ['com-desde','com-hasta','com-vend','com-pct'].forEach(id=>{ const e=document.getElementById(id);
    if(e && !e._comLimpia){ e._comLimpia=true; e.addEventListener('change',()=>{ _comData=null; _comEspera(); }); } });
}
function _comEspera(){
  const body=document.getElementById('com-body');
  if(body) body.innerHTML='<div class="empty" style="margin-top:30px">Elegí el período y el vendedor, y tocá <b>🔍 Liquidar</b>.</div>';
}

// El % fijo sólo tiene sentido cuando se liquida a TODOS
function comPctSync(){
  const g=document.getElementById('com-pct-grp');
  if(g) g.style.display = _coVal('com-vend') ? 'none' : '';
}

async function comConsultar(){
  const body=document.getElementById('com-body'); if(!body) return;
  if(!_coVal('com-desde')||!_coVal('com-hasta')){ toast('Elegí el período','err'); return; }
  const qs=[`desde=${_coVal('com-desde')}`,`hasta=${_coVal('com-hasta')}`];
  if(_coVal('com-vend')) qs.push('vend='+encodeURIComponent(_coVal('com-vend')));
  else qs.push('pct='+(parseFloat(_coVal('com-pct'))||1));
  body.innerHTML='<div class="empty" style="margin-top:30px">⏳ Calculando…</div>';
  try{
    const r=await apiGet('/informes/comisiones?'+qs.join('&'));
    if(!r.ok){ body.innerHTML='<div class="empty" style="margin-top:30px">⚠️ '+_coEsc(r.error||'Error')+'</div>'; return; }
    // Cada centro de costos muestra la COMISIÓN que le toca (no lo cobrado):
    // lo cobrado del centro × % del renglón; el redondeo se ajusta en el centro
    // más grande para que la suma dé justo la comisión (Ricardo, Dic 2026)
    (r.detalle||[]).forEach(x=>{
      const cc=x.cc||{}, out={}; let suma=0, mayor=null;
      Object.keys(cc).forEach(c=>{ out[c]=Math.round(cc[c]*(Number(x.pct)||0))/100; suma+=out[c]; if(mayor===null||Math.abs(cc[c])>Math.abs(cc[mayor])) mayor=c; });
      if(mayor!==null) out[mayor]=Math.round((out[mayor]+(Number(x.comision)||0)-suma)*100)/100;
      x.ccCobrado=cc; x.cc=out;
    });
    _comData=r; _coPintar();
  }catch(e){ body.innerHTML='<div class="empty" style="margin-top:30px">⚠️ '+_coEsc(e.message||'Error')+'</div>'; }
}

// La grilla: un renglón por cobro, con una COLUMNA POR CENTRO DE COSTOS, y
// el VENDEDOR como subtítulo —igual que Saldos por Mes—. Cierra con el total
// de cada centro y el total de comisión (Ricardo, Oct 2026).
function _coGrid(nCC){ return `80px minmax(170px,1fr) 115px 115px 115px 52px repeat(${nCC},100px) 115px`; }

function _coPintar(){
  const body=document.getElementById('com-body'), head=document.getElementById('com-head');
  if(!body||!_comData) return;
  const D=_comData, CC=D.centros||[], T=D.totales||{}, det=D.detalle||[];
  const GRID=_coGrid(CC.length);

  if(head){
    head.style.gridTemplateColumns=GRID;
    // Sólo se comisionan FACTURAS, así que la factura cobrada va a la vista
    head.innerHTML='<span>Fecha</span><span>Cliente</span><span>Factura</span><span class="r">Cobrado</span><span class="r">S/Impuestos</span><span class="r">%</span>'
      + CC.map(c=>`<span class="r cc">${_coEsc(c)}</span>`).join('')
      + '<span class="r">Total comisión</span>';
  }
  if(!det.length){ body.innerHTML='<div class="empty" style="margin-top:30px">Sin cobranzas aplicadas en el período</div>'; return; }

  const aviso = (D.pctFijo!==null && D.pctFijo!==undefined)
    ? `<div class="co-nota">Liquidación del gerente: se aplica <b>${_coFmt(D.pctFijo)}%</b> sobre todo lo cobrado, sin mirar el porcentaje de cada vendedor.</div>`
    : (D.grupal ? `<div class="co-nota">Vendedores de Gerencia: cada vendedor con <b>su</b> porcentaje (el de la factura o el de su ficha). Al imprimir, cada liquidación sale aparte, con una línea para cortar.</div>` : '');

  // Agrupado por vendedor
  const porVend={};
  det.forEach(x=>{ (porVend[x.vend]||(porVend[x.vend]={det:x.vendDet||x.vend,filas:[]})).filas.push(x); });

  const fila=(x,cls)=>`<div class="co-row${cls||''}" style="grid-template-columns:${GRID}">
      <span>${_coFecha(x.fecha)}</span>
      <span class="cond" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_coEsc(x.cliente||'')}</span>
      <span class="co-t" style="font-size:12px;color:var(--acc)">${_coEsc(x.comprobante)}</span>
      <span class="r">${_coFmt(x.cobrado)}</span>
      <span class="r" style="font-weight:600">${_coFmt(x.base)}</span>
      <span class="r">${_coFmt(x.pct)}</span>
      ${CC.map(c=>`<span class="r cc">${x.cc&&x.cc[c]?_coFmt(x.cc[c]):''}</span>`).join('')}
      <span class="r com">${_coFmt(x.comision)}</span>
    </div>`;

  let html='';
  const totGral={cc:{},cobrado:0,base:0,comision:0};
  for(const v of Object.keys(porVend).sort((a,b)=>porVend[a].det.localeCompare(porVend[b].det))){
    const g=porVend[v];
    // ✉ si el vendedor tiene mail: le manda SU liquidación (Ricardo, 30/12/2026)
    const _vm=(typeof sgvBtnOculto==='function' && sgvBtnOculto('com-mail')) ? '' : _coVendMail(v);
    html+=`<div class="co-vend" style="grid-column:1/-1;display:flex;align-items:center;gap:10px">${_coEsc(v)} — ${_coEsc(g.det)}${_vm?` <button type="button" class="btn" onclick="comMailVend('${_coEsc(v)}')" title="Enviar la liquidación a ${_coEsc(_vm)}" style="padding:1px 9px;font-size:15px;line-height:1.3">✉</button><span style="font-size:11px;font-weight:400;color:var(--t3);text-transform:none">${_coEsc(_vm)}</span>`:''}</div>`;
    html+=g.filas.map(x=>fila(x)).join('');
    // Subtotal del vendedor
    const sub={cc:{},cobrado:0,base:0,comision:0};
    g.filas.forEach(x=>{
      CC.forEach(c=>{ if(x.cc&&x.cc[c]){ sub.cc[c]=(sub.cc[c]||0)+x.cc[c]; totGral.cc[c]=(totGral.cc[c]||0)+x.cc[c]; } });
      sub.cobrado+=x.cobrado; sub.base+=(x.base||0); sub.comision+=x.comision;
      totGral.cobrado+=x.cobrado; totGral.base+=(x.base||0); totGral.comision+=x.comision;
    });
    html+=`<div class="co-row co-sub" style="grid-template-columns:${GRID}">
      <span></span><span></span><span><b>Subtotal</b></span>
      <span class="r">${_coFmt(sub.cobrado)}</span><span class="r">${_coFmt(sub.base)}</span>
      <span></span>
    ${CC.map(c=>`<span class="r cc">${sub.cc[c]?_coFmt(sub.cc[c]):''}</span>`).join('')}
      
      <span class="r com">${_coFmt(sub.comision)}</span>
    </div>`;
  }

  html+=`<div class="co-row co-tot" style="grid-template-columns:${GRID}">
    <span><b>TOTAL</b></span><span></span><span></span>
    <span class="r">${_coFmt(totGral.cobrado)}</span><span class="r">${_coFmt(totGral.base)}</span>
    <span></span>
    ${CC.map(c=>`<span class="r cc">${totGral.cc[c]?_coFmt(totGral.cc[c]):''}</span>`).join('')}
    
    <span class="r com">${_coFmt(totGral.comision)}</span>
  </div>`;

  body.innerHTML=aviso+html;
}

function _coVendMail(v){
  const vd=(typeof TABLAS!=='undefined') ? (TABLAS['VEND']||[]).find(x=>String(x.CODIGO||'').trim()===String(v).trim()) : null;
  return String(vd?.MAIL||'').trim();
}
// Mandar por mail la liquidación de UN vendedor, en PDF
function comMailVend(v){
  if(!_comData){ toast('Consultá primero','err'); return; }
  // Al vendedor NO se le manda la apertura por centro de costos, sólo el total (Ricardo, 30/12/2026)
  const D=_comData, CC=[], g=_coAgrupado().find(x=>String(x.vend)===String(v));
  if(!g){ toast('Ese vendedor no tiene cobranzas en el período','err'); return; }
  const mail=_coVendMail(v); if(!mail){ toast('El vendedor no tiene mail cargado','err'); return; }
  const per=`Período ${_coFecha(D.desde)} a ${_coFecha(D.hasta)} · sobre lo cobrado, neto de IVA y percepciones, en pesos`;
  const th=`<tr><th>Fecha</th><th>Cliente</th><th>Factura</th><th class="r">Cobrado</th><th class="r">S/Impuestos</th><th class="r">%</th>`
    + CC.map(c=>`<th class="r cc">${_coEsc(c)}</th>`).join('') + `<th class="r">Total comisión</th></tr>`;
  const sub=_coSuma(g.filas, CC);
  const filas=g.filas.map(x=>`<tr><td>${_coFecha(x.fecha)}</td><td class="cond">${_coEsc(x.cliente||'')}</td>
      <td>${_coEsc(x.comprobante)}</td><td class="r">${_coFmt(x.cobrado)}</td><td class="r">${_coFmt(x.base)}</td><td class="r">${_coFmt(x.pct)}</td>
      ${CC.map(c=>`<td class="r cc">${x.cc&&x.cc[c]?_coFmt(x.cc[c]):''}</td>`).join('')}
      <td class="r">${_coFmt(x.comision)}</td></tr>`).join('');
  const cuerpo=`<table><thead>${th}</thead><tbody>${filas}
      <tr class="fin"><td colspan="3"><b>TOTAL</b></td><td class="r">${_coFmt(sub.cobrado)}</td><td class="r">${_coFmt(sub.base)}</td><td></td>
      ${CC.map(c=>`<td class="r cc">${sub.cc[c]?_coFmt(sub.cc[c]):''}</td>`).join('')}
      <td class="r"><b>${_coFmt(sub.comision)}</b></td></tr></tbody></table>`;
  const per2=`${_coFecha(D.desde)} al ${_coFecha(D.hasta)}`;
  sgvMailListado({ empresas:['H','T'], empresa:'H', para:mail, titulo:'Liquidación de comisiones', nro:'',
    asunto:`Liquidación de comisiones ${per2} — ${String(g.det).trim()}`,
    archivo:`Comisiones_${String(v).trim()}_${D.desde}_${D.hasta}.pdf`, referencia:`COMI ${String(v).trim()} ${D.hasta}`,
    texto:`Hola ${String(g.det).trim()}:\nTe enviamos adjunta tu liquidación de comisiones del ${per2}.\nTotal comisión: $ ${_coFmt(sub.comision)}.\nSaludos.`,
    print:{ titulo:`Liquidación de Comisiones — ${String(v).trim()} · ${String(g.det).trim()}`, subtitulo:per,
      estilos:`td.cond{font-family:'IBM Plex Sans Condensed','Arial Narrow',sans-serif;font-stretch:condensed}`,
      cuerpo } });
}

/* ─────────── Imprimir ─────────── */
// Sale LO MISMO QUE SE VE: por vendedor, un renglón por cobro, una columna
// por centro de costos, con subtotales y total (Ricardo, Oct 2026).
function _coAgrupado(){
  const det=(_comData?.detalle)||[], g={};
  det.forEach(x=>{ (g[x.vend]||(g[x.vend]={det:x.vendDet||x.vend,filas:[]})).filas.push(x); });
  return Object.keys(g).sort((a,b)=>g[a].det.localeCompare(g[b].det)).map(v=>({ vend:v, ...g[v] }));
}
function _coSuma(filas, CC){
  const t={cc:{},cobrado:0,base:0,comision:0};
  filas.forEach(x=>{
    CC.forEach(c=>{ if(x.cc&&x.cc[c]) t.cc[c]=(t.cc[c]||0)+x.cc[c]; });
    t.cobrado+=x.cobrado; t.base+=(x.base||0); t.comision+=x.comision;
  });
  return t;
}

function comPrint(){
  if(!_comData){ toast('Consultá primero','err'); return; }
  if(_comData.grupal) return _coPrintGrupal();
  const D=_comData, CC=D.centros||[], grupos=_coAgrupado();
  if(!grupos.length){ toast('No hay nada para imprimir','err'); return; }

  const th=`<tr><th>Fecha</th><th>Cliente</th><th>Factura</th><th class="r">Cobrado</th><th class="r">S/Impuestos</th><th class="r">%</th>`
    + CC.map(c=>`<th class="r cc">${_coEsc(c)}</th>`).join('')
    + `<th class="r">Total comisión</th></tr>`;

  let cuerpo='', tot={cc:{},cobrado:0,base:0,comision:0};
  for(const g of grupos){
    cuerpo+=`<tr class="vend"><td colspan="${CC.length+7}">${_coEsc(g.vend)} — ${_coEsc(g.det)}</td></tr>`;
    cuerpo+=g.filas.map(x=>`<tr><td>${_coFecha(x.fecha)}</td><td class="cond">${_coEsc(x.cliente||'')}</td>
      <td>${_coEsc(x.comprobante)}</td><td class="r">${_coFmt(x.cobrado)}</td><td class="r">${_coFmt(x.base)}</td><td class="r">${_coFmt(x.pct)}</td>
      ${CC.map(c=>`<td class="r cc">${x.cc&&x.cc[c]?_coFmt(x.cc[c]):''}</td>`).join('')}
      <td class="r">${_coFmt(x.comision)}</td></tr>`).join('');
    const sub=_coSuma(g.filas, CC);
    cuerpo+=`<tr class="sub"><td colspan="3"><b>Subtotal</b></td><td class="r">${_coFmt(sub.cobrado)}</td><td class="r">${_coFmt(sub.base)}</td><td></td>
      ${CC.map(c=>`<td class="r cc">${sub.cc[c]?_coFmt(sub.cc[c]):''}</td>`).join('')}
      <td class="r"><b>${_coFmt(sub.comision)}</b></td></tr>`;
    CC.forEach(c=>{ if(sub.cc[c]) tot.cc[c]=(tot.cc[c]||0)+sub.cc[c]; });
    tot.cobrado+=sub.cobrado; tot.base+=(sub.base||0); tot.comision+=sub.comision;
  }
  cuerpo+=`<tr class="fin"><td colspan="3"><b>TOTAL</b></td><td class="r">${_coFmt(tot.cobrado)}</td><td class="r">${_coFmt(tot.base)}</td><td></td>
    ${CC.map(c=>`<td class="r cc">${tot.cc[c]?_coFmt(tot.cc[c]):''}</td>`).join('')}
    <td class="r"><b>${_coFmt(tot.comision)}</b></td></tr>`;

  const sub=`Período ${_coFecha(D.desde)} a ${_coFecha(D.hasta)} · `
    + (D.vend ? ('Vendedor '+_coEsc(D.vend)) : ('Todos los vendedores al '+_coFmt(D.pctFijo)+'%'))
    + ' · sobre lo cobrado, neto de IVA y percepciones, en pesos';

  sgvPrint({ titulo:'Liquidación de Comisiones', subtitulo:sub, apaisado:true,
    estilos:`tr.vend td{background:#e8eef7;font-weight:bold;text-transform:uppercase;font-size:10px}
             tr.sub td{background:#f4f6f9;font-weight:600}
             td.cc,th.cc{color:#6A5BD0}
             td.cond{font-family:'IBM Plex Sans Condensed','Arial Narrow',sans-serif;font-stretch:condensed}`,
    cuerpo:`<table><thead>${th}</thead><tbody>${cuerpo}</tbody></table>` });
}

/* GRUPAL "Vendedores de Gerencia" (Ricardo, Nov 2026): cada vendedor es una
   liquidación COMPLETA (título, período, encabezado, renglones y subtotal).
   Entre una y otra quedan unos renglones y una LÍNEA GRUESA para cortar el
   papel. Si la liquidación de uno no entra en lo que queda de la hoja, salta
   a la siguiente (break-inside:avoid); si ocupa más de una hoja, se corta
   normal (el navegador ignora el avoid cuando no entra en ninguna hoja). */
function _coPrintGrupal(){
  const D=_comData, CC=D.centros||[], grupos=_coAgrupado();
  if(!grupos.length){ toast('No hay nada para imprimir','err'); return; }
  const per=`Período ${_coFecha(D.desde)} a ${_coFecha(D.hasta)} · sobre lo cobrado, neto de IVA y percepciones, en pesos`;
  const th=`<tr><th>Fecha</th><th>Cliente</th><th>Factura</th><th class="r">Cobrado</th><th class="r">S/Impuestos</th><th class="r">%</th>`
    + CC.map(c=>`<th class="r cc">${_coEsc(c)}</th>`).join('')
    + `<th class="r">Total comisión</th></tr>`;
  const bloques=grupos.map(g=>{
    const sub=_coSuma(g.filas, CC);
    const filas=g.filas.map(x=>`<tr><td>${_coFecha(x.fecha)}</td><td class="cond">${_coEsc(x.cliente||'')}</td>
      <td>${_coEsc(x.comprobante)}</td><td class="r">${_coFmt(x.cobrado)}</td><td class="r">${_coFmt(x.base)}</td><td class="r">${_coFmt(x.pct)}</td>
      ${CC.map(c=>`<td class="r cc">${x.cc&&x.cc[c]?_coFmt(x.cc[c]):''}</td>`).join('')}
      <td class="r">${_coFmt(x.comision)}</td></tr>`).join('');
    return `<div class="blq">
      <div class="bt">Liquidación de Comisiones — ${_coEsc(g.vend)} · ${_coEsc(g.det)}</div>
      <div class="sub">${per}</div>
      <table><thead>${th}</thead><tbody>${filas}
        <tr class="fin"><td colspan="3"><b>TOTAL ${_coEsc(g.det)}</b></td><td class="r">${_coFmt(sub.cobrado)}</td><td class="r">${_coFmt(sub.base)}</td><td></td>
        ${CC.map(c=>`<td class="r cc">${sub.cc[c]?_coFmt(sub.cc[c]):''}</td>`).join('')}
        <td class="r"><b>${_coFmt(sub.comision)}</b></td></tr>
      </tbody></table>
    </div><div class="corte"></div>`;
  }).join('');
  sgvPrint({ titulo:'', subtitulo:'',
    estilos:`.blq{break-inside:avoid;page-break-inside:avoid;padding-top:4px}
             .bt{font-size:15px;font-weight:bold;margin:0 0 2px}
             .corte{border-top:3px solid #000;margin:22px 0 18px}
             td.cc,th.cc{color:#6A5BD0}
             td.cond{font-family:'IBM Plex Sans Condensed','Arial Narrow',sans-serif;font-stretch:condensed}`,
    cuerpo:bloques });
}

/* ─────────── Excel ─────────── */
async function comExcel(){
  if(!_comData){ toast('Consultá primero','err'); return; }
  if(!window.ExcelJS){
    try{ await new Promise((res,rej)=>{ const s=document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
    catch(e){ toast(e.message,'err'); return; }
  }
  const D=_comData, CC=D.centros||[], grupos=_coAgrupado(), NUM='#,##0.00';
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Comisiones');
  if(D.grupal) return _coExcelGrupal(wb, ws, D, CC, grupos, NUM);
  ws.columns=[{width:11},{width:34},{width:14},{width:15},{width:15},{width:7},...CC.map(()=>({width:13})),{width:16}];

  ws.addRow(['Liquidación de Comisiones']).font={bold:true,size:13};
  ws.addRow([`Período ${_coFecha(D.desde)} a ${_coFecha(D.hasta)} · `
    +(D.vend?('Vendedor '+D.vend):('Todos al '+_coFmt(D.pctFijo)+'%'))
    +' · sobre lo cobrado, neto de IVA y percepciones, en pesos'])
    .font={italic:true,color:{argb:'FF666666'}};
  ws.addRow([]);
  const hr=ws.addRow(['Fecha','Cliente','Factura','Cobrado','S/Impuestos','%',...CC,'Total comisión']);
  hr.eachCell(c=>{ c.font={bold:true}; c.border={bottom:{style:'thin'}}; });
  const colCC = i => 7 + i;                     // primera columna de centro (después del %)
  const colPct = 6, colCom = 7 + CC.length;
  const fmtFila = r => { r.getCell(4).numFmt=NUM; r.getCell(5).numFmt=NUM; CC.forEach((_,i)=>{ r.getCell(colCC(i)).numFmt=NUM; });
                         r.getCell(colPct).numFmt='#,##0.00'; r.getCell(colCom).numFmt=NUM; };

  const tot={cc:{},cobrado:0,base:0,comision:0};
  for(const g of grupos){
    const rv=ws.addRow([`${g.vend} — ${g.det}`]);
    rv.font={bold:true}; rv.getCell(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE8EEF7'}};
    g.filas.forEach(x=>{
      const r=ws.addRow([_coFecha(x.fecha), x.cliente||'', x.comprobante, x.cobrado, x.base, x.pct,
        ...CC.map(c=>(x.cc&&x.cc[c])?x.cc[c]:null), x.comision]);
      fmtFila(r);
    });
    const sub=_coSuma(g.filas, CC);
    const rs=ws.addRow(['','','Subtotal', sub.cobrado, sub.base, null, ...CC.map(c=>sub.cc[c]||null), sub.comision]);
    rs.font={bold:true}; fmtFila(rs);
    CC.forEach(c=>{ if(sub.cc[c]) tot.cc[c]=(tot.cc[c]||0)+sub.cc[c]; });
    tot.cobrado+=sub.cobrado; tot.base+=(sub.base||0); tot.comision+=sub.comision;
  }
  const rt=ws.addRow(['','','TOTAL', tot.cobrado, tot.base, null, ...CC.map(c=>tot.cc[c]||null), tot.comision]);
  rt.font={bold:true}; fmtFila(rt);
  rt.eachCell(c=>{ c.border={top:{style:'medium',color:{argb:'FF0A58CA'}}}; });

  ws.views=[{state:'frozen', ySplit:4}];
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Comisiones_${(D.desde||'').replace(/-/g,'')}_${(D.hasta||'').replace(/-/g,'')}.xlsx`;
  a.click(); URL.revokeObjectURL(a.href);
}

// Excel GRUPAL: lo mismo que la impresión. Cada vendedor es un bloque completo;
// entre bloques, renglones en blanco y una línea gruesa. Si el bloque no entra
// en lo que queda de la hoja (≈ 48 renglones por A4) se pone un salto de
// página antes; si es más largo que una hoja, se deja correr.
async function _coExcelGrupal(wb, ws, D, CC, grupos, NUM){
  const POR_HOJA=48, nCol=7+CC.length;
  ws.columns=[{width:11},{width:34},{width:14},{width:15},{width:15},{width:7},...CC.map(()=>({width:13})),{width:16}];
  ws.pageSetup={paperSize:9, orientation:'portrait', fitToPage:true, fitToWidth:1, fitToHeight:0,
                margins:{left:0.4,right:0.4,top:0.5,bottom:0.5,header:0.2,footer:0.2}};
  const colPct=6, colCom=7+CC.length;
  const fmtFila=r=>{ r.getCell(4).numFmt=NUM; r.getCell(5).numFmt=NUM; CC.forEach((_,i)=>{ r.getCell(7+i).numFmt=NUM; });
                     r.getCell(colPct).numFmt='#,##0.00'; r.getCell(colCom).numFmt=NUM; };
  const per=`Período ${_coFecha(D.desde)} a ${_coFecha(D.hasta)} · sobre lo cobrado, neto de IVA y percepciones, en pesos`;
  let usados=0;                                  // renglones usados en la hoja actual
  grupos.forEach((g,i)=>{
    const alto=4+g.filas.length+1;               // título, período, blanco, encabezado, filas, total
    const sep=i<grupos.length-1?4:0;             // blancos + línea de corte
    if(i>0 && usados+alto>POR_HOJA && alto<=POR_HOJA){
      ws.lastRow.addPageBreak(); usados=0;
    }
    const t=ws.addRow([`Liquidación de Comisiones — ${g.vend} · ${g.det}`]); t.font={bold:true,size:13};
    ws.addRow([per]).font={italic:true,color:{argb:'FF666666'}};
    ws.addRow([]);
    const hr=ws.addRow(['Fecha','Cliente','Factura','Cobrado','S/Impuestos','%',...CC,'Total comisión']);
    hr.eachCell(c=>{ c.font={bold:true}; c.border={bottom:{style:'thin'}};
                     c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE8EAED'}}; });
    g.filas.forEach(x=>fmtFila(ws.addRow([_coFecha(x.fecha), x.cliente||'', x.comprobante, x.cobrado, x.base, x.pct,
      ...CC.map(c=>(x.cc&&x.cc[c])?x.cc[c]:null), x.comision])));
    const sub=_coSuma(g.filas, CC);
    const rs=ws.addRow(['','',`TOTAL ${g.det}`, sub.cobrado, sub.base, null, ...CC.map(c=>sub.cc[c]||null), sub.comision]);
    rs.font={bold:true}; fmtFila(rs);
    for(let c=1;c<=nCol;c++) rs.getCell(c).border={top:{style:'medium',color:{argb:'FF0A58CA'}}};
    usados+=alto; if(usados>POR_HOJA) usados%=POR_HOJA;
    if(sep){
      ws.addRow([]); ws.addRow([]);
      const lc=ws.addRow([]);
      for(let c=1;c<=nCol;c++) lc.getCell(c).border={bottom:{style:'thick',color:{argb:'FF000000'}}};
      ws.addRow([]);
      usados+=sep;
      if(usados>=POR_HOJA) usados=usados%POR_HOJA;
    }
  });
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Comisiones_Gerencia_${(D.desde||'').replace(/-/g,'')}_${(D.hasta||'').replace(/-/g,'')}.xlsx`;
  a.click(); URL.revokeObjectURL(a.href);
}

function _coStyle(){
  if(document.getElementById('com-style')) return;
  const st=document.createElement('style'); st.id='com-style';
  st.textContent=`
    #com-head,.co-row{display:grid;gap:8px;align-items:center;padding:7px 12px}
    #com-head{background:var(--s2);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1);position:sticky;top:0;z-index:3}
    #com-head .r,.co-row .r{text-align:right}
    .co-row{font-size:13px;border-bottom:1px solid var(--b1);font-family:var(--mono)}
    .co-row .co-t{font-family:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .co-row:hover{background:var(--s2)}
    .co-row .com{font-weight:600;color:var(--grn)}
    /* Los importes por CENTRO DE COSTOS, en violeta, para distinguirlos del
       cobrado y de la comisión (Ricardo, Oct 2026) */
    .co-row .cc,#com-head .cc{color:#6A5BD0}
    .co-row .cc{background:rgba(127,119,221,.07)}
    .co-tot{background:var(--s2);border-top:2px solid var(--acc);font-weight:700}
    .co-sub{background:rgba(55,138,221,.06);font-weight:600;border-bottom:1px solid var(--b1)}
    .co-vend{margin:12px 0 0;padding:7px 12px;background:var(--s3);font-size:12px;font-weight:700;
      color:var(--acc);text-transform:uppercase;letter-spacing:.5px;border-top:1px solid var(--b1)}
    .co-nota{margin:10px 12px;padding:8px 12px;border-radius:6px;font-size:12px;line-height:1.5;
      background:rgba(55,138,221,.10);color:#185FA5}
  `;
  document.head.appendChild(st);
}
