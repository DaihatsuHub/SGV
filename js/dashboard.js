/* ===========================================================================
   DASHBOARD / PANEL DE CONTROL   (Ventas → Panel)
   - Los números del día en una sola pantalla: ventas, deuda, cartera y alertas.
   - Mide el NEGOCIO REAL: sólo comprobantes que mueven stock, con importes
     reales (nunca los declarados a AFIP). El server ya lo filtra así.
   - Permiso propio 'dash'/'ver' — no es información para todos.
   =========================================================================== */

let _dashData = null;

function _dEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _dFmt(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function _dCorto(n){
  const v=Math.abs(Number(n)||0);
  if(v>=1e6) return (n/1e6).toLocaleString('es-AR',{minimumFractionDigits:1,maximumFractionDigits:1})+' M';
  if(v>=1e3) return (n/1e3).toLocaleString('es-AR',{minimumFractionDigits:0,maximumFractionDigits:0})+' mil';
  return _dFmt(n);
}
function _dDia(f){
  const p=(f||'').split('-'); if(p.length!==3) return '';
  const d=new Date(+p[0], +p[1]-1, +p[2]);
  return ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][d.getDay()];
}
function _dFecha(f){ const p=(f||'').substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0].slice(-2)}`:(f||''); }

// Símbolo de la moneda, de la tabla MONE
function _dSimb(cod){
  const m=((TABLAS&&TABLAS['MONE'])||[]).find(x=>x.CODIGO===cod);
  return m ? (m.STRING1||cod) : (cod==='P'?'$':cod);
}
// Un color por moneda, estable entre el gráfico y la referencia
// Un color por moneda, el MISMO en la barrita de composición y en el gráfico
const _DASH_COLORES={ P:'#378ADD', C:'#1D9E75', T:'#EF9F27', K:'#7F77DD', A:'#D4537E' };

// Un color por TEMA para las tarjetas: fondo suave + texto oscuro del mismo tono.
// Siempre el mismo: ventas azul, cobranzas verde, deuda ámbar, cartera violeta.
const _DASH_TEMA={
  hoy:     { bg:'rgba(55,138,221,.13)',  tx:'#185FA5' },
  ventas:  { bg:'rgba(212,83,126,.12)',  tx:'#993556' },
  semana:  { bg:'rgba(20,160,190,.12)',  tx:'#0B6E85' },
  cobro:   { bg:'rgba(29,158,117,.13)',  tx:'#0F6E56' },
  deuda:   { bg:'rgba(239,159,39,.16)',  tx:'#854F0B' },
  cartera: { bg:'rgba(127,119,221,.15)', tx:'#534AB7' }
};

// Importe abreviado para la tarjeta ("$ 43,97 M"); el completo va en el tooltip
function _dAbrev(n){
  const v=Number(n)||0, a=Math.abs(v);
  if(a>=1e6) return '$ '+(v/1e6).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2})+' M';
  return '$ '+v.toLocaleString('es-AR',{minimumFractionDigits:0,maximumFractionDigits:0});
}
// Barrita horizontal de composición: [{v, c}]
function _dBarra(partes){
  const tot=partes.reduce((a,p)=>a+Math.max(0,p.v),0); if(tot<=0) return '';
  return '<div class="dash-bar2">'+partes.filter(p=>p.v>0)
    .map(p=>`<div style="width:${(p.v/tot*100).toFixed(1)}%;background:${p.c}" title="${_dEsc(p.t||'')}"></div>`).join('')+'</div>';
}
function _dColorMon(cod){
  if(_DASH_COLORES[cod]) return _DASH_COLORES[cod];
  const paleta=['#2563eb','#0f9d58','#f59e0b','#a855f7','#ef4444','#06b6d4','#ec4899'];
  let h=0; for(const ch of String(cod)) h=(h*31+ch.charCodeAt(0))>>>0;
  return paleta[h%paleta.length];
}

// Parcial POR MONEDA debajo del total. La moneda dice de qué mercadería se
// trata, así que el desglose informa tanto como la cifra.
// Total por moneda: una por renglón, símbolo a la izquierda e importe encolumnado
// a la derecha; no se muestran restos de menos de 1 (Ricardo, Dic 2026)
function _dPorMoneda(obj){
  if(!obj) return '';
  const orden={P:0,C:1,T:2};
  const claves=Object.keys(obj).filter(k=>Math.abs(Number(obj[k])||0)>=0.5)
    .sort((a,b)=>((orden[a]??9)-(orden[b]??9))||a.localeCompare(b));
  if(!claves.length || (claves.length===1 && claves[0]==='P')) return '';
  return `<div class="dash-mon" style="display:grid;grid-template-columns:max-content max-content;column-gap:10px;row-gap:1px;justify-content:start">`
    + claves.map(k=>`<i style="text-align:left">${_dEsc(_dSimb(k))}</i><span style="text-align:right;font-variant-numeric:tabular-nums">${_dFmt(obj[k])}</span>`).join('')
    + `</div>`;
}

// Llena los combos de filtro
function dashFillCombos(){
  const put=(id,tabla,label)=>{
    const sel=document.getElementById(id); if(!sel||sel.options.length>1) return;
    sel.innerHTML=`<option value="">${label}</option>`+
      ((TABLAS&&TABLAS[tabla])||[]).map(x=>`<option value="${_dEsc(x.CODIGO)}">${_dEsc(x.CODIGO)} — ${_dEsc(x.DETALLE)}</option>`).join('');
  };
  put('dash-marca','MARC','Todas las marcas');
  put('dash-rubro','RUBR','Todos los rubros');
  put('dash-vend','VEND','Todos los vendedores');
  put('dash-ccos','CCOS','Todos los centros');
}

function renderDashboard(){
  dashFillCombos();
  if(!_dashData) dashConsultar();
  else pintarDash();
}

async function dashConsultar(){
  const body=document.getElementById('dash-body'); if(!body) return;
  const g=id=>(document.getElementById(id)?.value||'').trim();
  const qs=[];
  if(g('dash-desde')) qs.push('desde='+g('dash-desde'));
  if(g('dash-hasta')) qs.push('hasta='+g('dash-hasta'));
  ['marca','rubro','vend','ccos'].forEach(k=>{ if(g('dash-'+k)) qs.push(k+'='+encodeURIComponent(g('dash-'+k))); });
  body.innerHTML='<div class="empty" style="margin-top:40px">⏳ Cargando…</div>';
  try{
    window._dashQs=qs.slice();
    const r=await apiGet('/dashboard'+(qs.length?'?'+qs.join('&'):''));
    if(!r.ok){ body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+_dEsc(r.error||'Error')+'</div>'; return; }
    _dashData=r;
    // Reflejar el período que resolvió el server
    if(!g('dash-desde')&&r.desde){ const e=document.getElementById('dash-desde'); if(e) e.value=r.desde; }
    if(!g('dash-hasta')&&r.hasta){ const e=document.getElementById('dash-hasta'); if(e) e.value=r.hasta; }
    pintarDash();
  }catch(e){
    body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+_dEsc(e.message||'Error')+'</div>';
  }
}

function pintarDash(){
  const body=document.getElementById('dash-body'); if(!body||!_dashData) return;
  const D=_dashData, V=D.ventas||{}, C=D.cobranzas||{}, CH=D.cheques||{}, A=D.alertas||{}, CO=D.cobrado||{};

  const tarjeta=(tema,icono,titulo,importe,pie,extra,colorPie)=>{
    const T=_DASH_TEMA[tema];
    const clic = (tema==='ventas'||tema==='hoy') ? ` onclick="dashVentasDetalle(${tema==='hoy'})" title="Ver el detalle" style="background:${T.bg};cursor:pointer"` : ` style="background:${T.bg}"`;
    return `<div class="dash-card"${clic}>
      <div class="dash-lbl" style="color:${T.tx}"><i class="ti ti-${icono}" aria-hidden="true"></i>${titulo}</div>
      <div class="dash-val" title="$ ${_dFmt(importe)}">${_dAbrev(importe)}</div>
      ${extra||''}
      <div class="dash-pie" style="color:${colorPie||T.tx}">${pie||''}</div>
    </div>`;
  };

  // Composición de lo vendido en el período, en pesos, por moneda
  const pp=V.pesPeriodo||{};
  const barVend=_dBarra(Object.keys(pp).map(m=>({v:pp[m], c:_dColorMon(m), t:_dSimb(m)+' $ '+_dFmt(pp[m])})));
  // Por cobrar: al día vs. vencido a más de 90 días
  const barDeuda=(C.deuda>0) ? _dBarra([
    {v:(C.deuda||0)-(C.vencida||0), c:'#97C459', t:'Al día'},
    {v:C.vencida||0, c:'#E24B4A', t:'Más de 90 días'}]) : '';

  const nomMes=(()=>{ const f=(D.hasta||'').split('-'); const ms=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
    return (D.desde||'').substring(0,7)===(D.hasta||'').substring(0,7) && f[1] ? ms[+f[1]-1] : 'el período'; })();

  const cVenHoy=tarjeta('hoy','shopping-cart','Vendido hoy',V.hoy,`${V.compHoy||0} comprobante${V.compHoy===1?'':'s'}`,_dPorMoneda(V.monHoy));
  const cVenMes=tarjeta('ventas','chart-bar','Vendido en '+nomMes,V.periodo,`${V.compPeriodo||0} comprobante${V.compPeriodo===1?'':'s'}`,_dPorMoneda(V.monPeriodo)+barVend);
  const cCobHoy=tarjeta('cobro','cash','Cobrado hoy',CO.hoy,`${_dAbrev(CO.periodo)} en ${nomMes==='el período'?'el período':'el mes'}`);
  const cDeuda=tarjeta('deuda','receipt','Por cobrar',C.deuda, C.vencida>0?`${_dAbrev(C.vencida)} con +90 días`:'sin deuda vencida', _dPorMoneda(C.porMoneda)+barDeuda, C.vencida>0?'#A32D2D':null);
  const cCheq=tarjeta('cartera','wallet','Cheques en cartera',CH.cartera,
        // Pie: cantidad e importe de Físicos y de E-Cheq por separado (Ricardo, Nov 2026).
        // Los que vencen esta semana siguen en las alertas.
        // Pie: los que VENCEN ESTA SEMANA, con cantidad e importe de Físicos y
        // de E-Cheq por separado (Ricardo, Nov 2026)
        (CH.vencenPronto
          ? `Vencen esta semana:<br>Físicos ${CH.semana?.cantF||0} · <b class="dash-imp">$ ${_dFmt(CH.semana?.impF||0)}</b><br>E-Cheq ${CH.semana?.cantE||0} · <b class="dash-imp">$ ${_dFmt(CH.semana?.impE||0)}</b>`
          : 'ninguno vence esta semana'),
        ((CH.fisicos||0)>0.005||(CH.echeq||0)>0.005)
          ? `<div class="dash-mon" style="flex-direction:column"><span><i>Físicos · ${CH.cantF||0}</i> <b class="dash-imp">$ ${_dFmt(CH.fisicos)}</b></span><span><i>E-Cheq · ${CH.cantE||0}</i> <b class="dash-imp">$ ${_dFmt(CH.echeq)}</b></span></div>`
            + _dBarra([{v:CH.fisicos||0,c:'#7F77DD',t:'Físicos'},{v:CH.echeq||0,c:'#AFA9EC',t:'E-Cheq'}])
          : '',
        CH.vencenPronto?'#854F0B':null);

  // Gráfico: barras apiladas por moneda, con el total arriba de cada día
  const serie=D.serie||[];
  const max=Math.max(1,...serie.map(x=>Math.abs(x.importe)));
  const monsSerie=[...new Set(serie.flatMap(x=>Object.keys(x.porMoneda||{})))]
    .sort((a,b)=>(a==='P'?-1:b==='P'?1:0)||a.localeCompare(b));
  const barras=serie.map(x=>{
    const esHoy=x.fecha===D.hoy, pm=x.porMoneda||{}, total=Math.abs(x.importe);
    const alto=total>0.005?Math.max(3,Math.round(total/max*56)):0;
    const franjas=total>0.005 ? monsSerie.filter(m=>Math.abs(pm[m]||0)>0.005).map(m=>
      `<div style="height:${Math.max(1,Math.round(Math.abs(pm[m])/total*alto))}px;background:${_dColorMon(m)}" title="${_dEsc(_dSimb(m))} $ ${_dFmt(pm[m])}"></div>`).join('') : '';
    const etiq = total>0.005 ? `<div class="dash-bar-v" style="${esHoy?'font-weight:600;color:var(--txt)':''}">${_dCorto(x.importe)}</div>` : '';
    return `<div class="dash-bar-col" title="${_dFecha(x.fecha)}: $ ${_dFmt(x.importe)}">
      ${etiq}
      ${alto ? `<div class="dash-bar" style="height:${alto}px">${franjas}</div>` : '<div class="dash-bar-0"></div>'}
      <span style="${esHoy?'color:var(--txt);font-weight:600':'color:var(--t3)'}">${esHoy?'Hoy':_dDia(x.fecha)}</span>
    </div>`;
  }).join('');
  const refer = monsSerie.length ? `<div class="dash-ref">`+monsSerie.map(m=>
      `<span><i style="background:${_dColorMon(m)}"></i>${_dEsc(_dSimb(m))}</span>`).join('')+`</div>` : '';

  // Requiere atención: la cantidad destacada, rojo lo urgente y ámbar lo que puede esperar
  const alerta=(n,txt,grave,accion)=>
    `<div class="dash-alert" onclick="${accion}">
       <span class="dash-badge ${grave?'grave':'aviso'}">${n}</span>
       <span style="flex:1">${txt}</span><span class="dash-chev">›</span>
     </div>`;
  let alertas='';
  if(A.sinCae)        alertas+=alerta(A.sinCae, `comprobante${A.sinCae===1?'':'s'} sin CAE`, true, "showSubPage('ven','fac')");
  if(A.sinEntrega)    alertas+=alerta(A.sinEntrega, `factura${A.sinEntrega===1?'':'s'} sin fecha de entrega`, false, "showSubPage('ven','fac')");
  if(CH.vencenPronto) alertas+=alerta(CH.vencenPronto, `cheque${CH.vencenPronto===1?'':'s'} vence${CH.vencenPronto===1?'':'n'} esta semana`, false, "showSubPage('cob','cart')");
  if(C.vencida>0)     alertas+=alerta('$', `${_dAbrev(C.vencida)} vencido a +90 días`, true, "showSubPage('cob','antig')");
  if(!alertas) alertas='<div class="dash-alert" style="cursor:default;color:var(--grn)">✓ Nada pendiente de atención</div>';

  // ORDEN (Ricardo, Dic 2026): VENTAS (hoy · mes · últimos 7 días) y
  // CAJA Y COBRANZAS (cobrado · por cobrar · cheques), cada globo de un color;
  // abajo Órdenes de Compra y Stock a todo el ancho. "Requiere atención" se
  // sacó del panel (Ricardo, Dic 2026).
  const T7=_DASH_TEMA.semana;
  const cSemana=`<div class="dash-card" style="background:${T7.bg}">
      <div class="dash-lbl" style="color:${T7.tx}"><i class="ti ti-calendar-week" aria-hidden="true"></i>Últimos 7 días ${refer}</div>
      <div class="dash-bars">${barras}</div></div>`;
  body.innerHTML=`
    <div class="dash-wrap">
      <div class="dash-sec">Ventas</div>
      <div class="dash-cards3">${cVenHoy}${cVenMes}${cSemana}</div>
      <div class="dash-sec">Caja y cobranzas</div>
      <div class="dash-cards3">${cCobHoy}${cDeuda}${cCheq}</div>
      ${_dashOCPanel(D.oc)}
      ${_dashStockPanel(D.stock)}
    </div>`;
  _dashStyle();
}

// STOCK POR CENTRO DE COSTOS (Ricardo, Dic 2026): unidades (Hatsu + Tressa) y
// costo con el mismo criterio que el Resumen de stock (último costo de despacho,
// en dólares). Es la foto de HOY: no depende de las fechas del filtro.
function _dashStockPanel(S){
  if(!S || !(S.filas||[]).length) return '';
  const oc=S.costoOculto, tot=S.costo||0, n=v=>(Number(v)||0).toLocaleString('es-AR');
  const filas=S.filas.map(f=>{
    const pct = !oc && tot>0 ? Math.round((f.costo||0)/tot*1000)/10 : null;
    return `<tr><td><b>${_dEsc(f.ccos)}</b></td><td>${_dEsc(f.detalle||'')}</td><td class="r">${n(f.arts)}</td><td class="r">${n(f.unid)}</td>`+
      (oc?'':`<td class="r">U$S ${_dFmt(f.costo)}</td><td style="width:150px"><div class="dash-sbar"><i style="width:${pct||0}%"></i></div></td><td class="r" style="width:52px">${pct==null?'':pct.toString().replace('.',',')+'%'}</td>`)+`</tr>`;
  }).join('');
  return `<div class="dash-panel" style="margin-top:12px;border-left:4px solid #0B6E85">
    <div class="dash-tit"><span><i class="ti ti-packages" aria-hidden="true"></i> Stock por centro de costos <span style="font-weight:400;color:var(--t3);font-size:11px">· hoy · costo = último costo de despacho</span></span></div>
    <table class="dash-stk"><thead><tr><th>Centro</th><th>Descripción</th><th class="r">Artículos</th><th class="r">Unidades</th>${oc?'':'<th class="r">Costo</th><th></th><th></th>'}</tr></thead>
    <tbody>${filas}</tbody>
    <tfoot><tr><td colspan="2"><b>TOTAL</b></td><td class="r"><b>${n(S.filas.reduce((t,f)=>t+f.arts,0))}</b></td><td class="r"><b>${n(S.unid)}</b></td>${oc?'':`<td class="r"><b>U$S ${_dFmt(tot)}</b></td><td></td><td></td>`}</tr></tfoot></table>
  </div>`;
}

// ÓRDENES DE COMPRA (Ricardo, Dic 2026): lo adeudado por concepto, según los
// días que faltan para el vencimiento. URGENTE = vencido + vence en 7 días;
// sin fecha, en +30. Clic en un importe → popup sólo con esas órdenes.
const _DOC_COL=[['urg','Urgente'],['d15','7/15 días'],['d30','15/30 días'],['mas','+30 días'],['total','Total']];
const _DOC_FIL=[['ANT','Anticipos'],['SAL','Saldos'],['DER','Derechos']];
function _dashOCPanel(O){
  if(!O) return '';
  const T={urg:0,d15:0,d30:0,mas:0,total:0};
  const celda=(v,c,b,neg)=>{
    const st=(b==='urg'?'color:#A32D2D;':'')+(Math.abs(v||0)>0.005?'cursor:pointer':'');
    const txt=Math.abs(v||0)>0.005?_dFmt(v):'<span style="color:var(--t3)">—</span>';
    const clk=Math.abs(v||0)>0.005?` onclick="dashOCDet('${c}','${b}')" title="Ver el detalle"`:'';
    return `<td class="r doc-c" style="${st}"${clk}>${neg?'<b>'+txt+'</b>':txt}</td>`;
  };
  const tr=_DOC_FIL.map(([k,lbl])=>{ const r=O[k]||{}; Object.keys(T).forEach(c=>T[c]+=r[c]||0);
    return `<tr><td>${lbl}</td>`+_DOC_COL.map(([b])=>celda(r[b],k,b,b==='total')).join('')+`</tr>`; }).join('');
  return `<div class="dash-panel dash-oc" style="margin-top:12px;border-left:4px solid #A32D2D">
    <div class="dash-tit" style="margin-bottom:6px"><span style="cursor:pointer" onclick="showSubPage('cmp','oc');renderOC()" title="Ir a Órdenes de Compra"><i class="ti ti-truck-delivery" aria-hidden="true"></i> Órdenes de Compra <span style="font-weight:400;color:var(--t3);font-size:11px">· adeudado por días al vencimiento</span></span></div>
    <table class="dash-stk"><thead><tr><th>Concepto</th>${_DOC_COL.map(([b,l])=>`<th class="r"${b==='urg'?' style="color:#A32D2D"':''}>${l}</th>`).join('')}</tr></thead>
    <tbody>${tr}</tbody>
    <tfoot><tr><td><b>TOTAL</b></td>${_DOC_COL.map(([b])=>celda(T[b],'*',b,true)).join('')}</tr></tfoot></table>
  </div>`;
}
// Popup: c = ANT/SAL/DER o '*' (todos), b = columna o 'total' (todas)
function dashOCDet(c,b){
  const O=(_dashData||{}).oc; if(!O) return;
  const L=(O.det||[]).filter(x=>(c==='*'||x.c===c)&&(b==='total'||x.b===b));
  const nomC=Object.fromEntries(_DOC_FIL), nomB=Object.fromEntries(_DOC_COL);
  const tit=(c==='*'?'Órdenes de Compra':nomC[c])+(b==='total'?'':' · '+nomB[b]);
  const G='70px 60px minmax(0,1fr) 120px'+(c==='*'?' 80px':'')+' 110px';
  let tot=0;
  let h=`<div style="border:1px solid var(--b1);border-radius:8px;overflow:hidden">
    <div style="display:grid;grid-template-columns:${G};gap:8px;padding:5px 8px;background:var(--s2);font-size:11px;font-weight:700;color:var(--t2)">
      <span>Vence</span><span>Pedido</span><span>Proveedor</span><span>Orden</span>${c==='*'?'<span>Concepto</span>':''}<span style="text-align:right">Importe</span></div>`;
  for(const x of L){ tot+=x.importe;
    const venc=x.dias!=null&&x.dias<0;
    h+=`<div style="display:grid;grid-template-columns:${G};gap:8px;padding:3px 8px;border-top:1px solid var(--b1);font-size:12px">
      <span style="${venc?'color:#A32D2D;font-weight:600':''}" title="${x.dias==null?'Sin fecha':venc?'Vencido hace '+(-x.dias)+' días':'Faltan '+x.dias+' días'}">${x.fecha?_dFecha(x.fecha):'—'}</span>
      <span style="font-family:var(--mono)">${_dEsc(String(x.pedido))}</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_dEsc(x.proveedor)}</span>
      <span style="font-family:var(--mono);font-size:11px">${_dEsc(x.orden)}</span>${c==='*'?`<span>${_dEsc(nomC[x.c])}</span>`:''}
      <span style="text-align:right;font-family:var(--mono)">${_dFmt(x.importe)}</span></div>`;
  }
  h+=`<div style="display:flex;justify-content:flex-end;gap:20px;padding:6px 8px;border-top:2px solid var(--acc);font-weight:700"><span>TOTAL · ${L.length} pago${L.length===1?'':'s'}</span><span style="font-family:var(--mono)">${_dFmt(tot)}</span></div></div>`;
  const ov=_vcVentana(); ov.style.display='flex';
  document.getElementById('vc-tit').textContent=tit;
  document.getElementById('vc-body').innerHTML=h;
  const xls=document.getElementById('vc-xls'); if(xls) xls.style.display='none';
  const pr=document.getElementById('vc-print');
  pr.onclick=()=>sgvPrint({ titulo:tit, subtitulo:'Órdenes de Compra · adeudado', cuerpo:document.getElementById('vc-body').innerHTML });
}

function _dashStyle(){
  // Íconos: el juego Tabler, un solo estilo en toda la pantalla (en vez de
  // emojis, que se ven distinto en cada computadora)
  if(!document.getElementById('tabler-icons')){
    const l=document.createElement('link'); l.id='tabler-icons'; l.rel='stylesheet';
    l.href='https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css';
    document.head.appendChild(l);
  }
  if(document.getElementById('dash-style')) return;
  const st=document.createElement('style'); st.id='dash-style';
  st.textContent=`
    #dash-body{padding:0 0 16px;overflow:auto}
    .dash-stk{width:100%;border-collapse:collapse;font-size:12.5px}
    .dash-stk th{text-align:left;font-size:11px;color:var(--t3);font-weight:600;padding:4px 8px;border-bottom:1px solid var(--b1)}
    .dash-stk td{padding:4px 8px;border-bottom:1px solid var(--b1)} .dash-stk .r{text-align:right;font-family:var(--mono)}
    .dash-stk tfoot td{border-top:2px solid var(--b2,#94a3b8);border-bottom:none}
    .dash-sbar{height:8px;background:rgba(127,119,221,.15);border-radius:4px;overflow:hidden} .dash-sbar i{display:block;height:100%;background:#7F77DD}
    #page-dash .toolbar{flex-wrap:wrap;row-gap:6px}
    #page-dash .toolbar select{min-width:0 !important;width:140px}
    #page-dash .toolbar input[type=date]{width:136px !important}
    .dash-wrap{margin:12px 14px 0}
    /* Tarjetas comprimidas + Órdenes de Compra a la derecha (Ricardo, Dic 2026) */
    .dash-sec{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--t2);margin:4px 2px 6px}
    .dash-cards3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px}
    .dash-cards3 .dash-bars{height:70px;gap:6px;margin-top:6px} .dash-cards3 .dash-bar-v{display:none}
    .dash-cards3 .dash-lbl .dash-ref{margin-left:auto}
    .dash-aten{margin-bottom:12px;padding:8px 14px} .dash-aten .dash-tit{margin-bottom:2px}
    .dash-aten-l{display:flex;flex-wrap:wrap;column-gap:24px} .dash-aten-l .dash-alert{border-bottom:none;padding:4px 0}
    .dash-oc .dash-stk td,.dash-oc .dash-stk th{white-space:nowrap}
    .dash-oc .dash-stk th:first-child{width:22%} .dash-oc .doc-c[onclick]:hover{background:var(--s3);text-decoration:underline}
    .dash-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:12px}
    .dash-card{border-radius:12px;padding:10px 12px;min-width:0}
    .dash-lbl{display:flex;align-items:center;gap:7px;font-size:13px;margin-bottom:6px}
    .dash-lbl i{font-size:18px}
    .dash-val{font-size:21px;font-weight:600;color:var(--txt);font-family:var(--mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .dash-pie{font-size:12px;margin-top:4px}
    .dash-mon{display:flex;flex-wrap:wrap;gap:1px 12px;margin-top:4px;font-size:11px;color:var(--t2);font-family:var(--mono)}
    .dash-mon i{color:var(--t3);font-style:normal;margin-right:2px}
    /* Importes en otro color y con $, para no confundirlos con las cantidades (Ricardo, Nov 2026) */
    .dash-imp{color:#0F6E56;font-weight:600}
    .dash-bar2{display:flex;height:5px;border-radius:3px;overflow:hidden;margin-top:7px;background:rgba(0,0,0,.06)}
    .dash-fila{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:10px}
    .dash-panel{background:var(--s2);border:1px solid var(--b1);border-radius:12px;padding:12px 16px}
    .dash-tit{display:flex;justify-content:space-between;align-items:center;font-size:14px;font-weight:600;color:var(--txt);margin-bottom:10px}
    .dash-ref{display:flex;gap:10px;font-size:11px;font-weight:400;color:var(--t2)}
    .dash-ref span{display:flex;align-items:center;gap:4px}
    .dash-ref i{width:9px;height:9px;border-radius:2px;display:block}
    .dash-bars{display:flex;align-items:flex-end;gap:10px;height:140px}
    .dash-bar-col{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;min-width:0}
    .dash-bar{width:100%;border-radius:3px 3px 0 0;overflow:hidden;display:flex;flex-direction:column-reverse}
    .dash-bar-0{width:100%;height:2px;background:var(--b1)}
    .dash-bar-v{font-size:10px;color:var(--t2);white-space:nowrap}
    .dash-bar-col>span{font-size:11px}
    .dash-alert{display:flex;align-items:center;gap:9px;padding:8px 0;border-bottom:1px solid var(--b1);font-size:13px;color:var(--txt);cursor:pointer}
    .dash-alert:last-child{border-bottom:none}
    .dash-alert:hover{background:var(--s3)}
    .dash-badge{min-width:28px;text-align:center;font-size:12px;font-weight:600;padding:2px 7px;border-radius:6px}
    .dash-badge.grave{background:rgba(226,75,74,.14);color:#A32D2D}
    .dash-badge.aviso{background:rgba(239,159,39,.18);color:#854F0B}
    .dash-chev{color:var(--t3);font-size:16px}
    @media(max-width:900px){ .dash-fila{grid-template-columns:1fr} }
    @media(max-width:900px){ .dash-cards3{grid-template-columns:1fr} }
  `;
  document.head.appendChild(st);
}

// ── DETALLE de "Vendido en …" (clic en la tarjeta, Ricardo, Dic 2026) ──────
// Los mismos comprobantes que suma el tablero, agrupados por moneda con su
// subtotal; cada número abre el comprobante. Imprimir y Excel.
let _dashDet=null;
// soloHoy (Ricardo, 28/12/2026): clic en "Vendido hoy" → SÓLO los comprobantes de hoy
async function dashVentasDetalle(soloHoy){
  const hoyF=((_dashData&&_dashData.hoy)||new Date().toISOString()).substring(0,10);
  let qs=(window._dashQs||[]).concat('detalle=1');
  if(soloHoy) qs=qs.filter(x=>!/^(desde|hasta)=/.test(x)).concat('desde='+hoyF,'hasta='+hoyF);
  let r; try{ r=await apiGet('/dashboard?'+qs.join('&')); }catch(e){ toast(e.message||'Error','err'); return; }
  if(soloHoy) r={ ...r, desde:hoyF, hasta:hoyF, detalle:(r.detalle||[]).filter(f=>String(f.fec||'').substring(0,10)===hoyF) };
  _dashDet=r;
  const filas=r.detalle||[];
  const cliNom=c=>{ const x=(typeof CLIS!=='undefined'?CLIS:[]).find(k=>(k.CLI_CODIGO||'').trim()===c); return x?x.CLI_RAZON:''; };
  const orden={P:0,C:1,T:2};
  const mons=[...new Set(filas.map(f=>f.moneda))].sort((a,b)=>((orden[a]??9)-(orden[b]??9))||a.localeCompare(b));
  const G='86px 120px minmax(0,1fr) 44px 120px 80px 130px';
  let h='', totP=0;
  for(const m of mons){
    const L=filas.filter(f=>f.moneda===m); let tO=0,tP=0;
    h+=`<div style="font-weight:700;color:var(--acc);margin:10px 0 4px">${_dEsc(_dSimb(m))} — ${L.length} comprobante${L.length===1?'':'s'}</div>
      <div style="border:1px solid var(--b1);border-radius:8px;overflow:hidden">
      <div style="display:grid;grid-template-columns:${G};gap:8px;padding:5px 8px;background:var(--s2);font-size:11px;font-weight:700;color:var(--t2)">
        <span>Fecha</span><span>Comprobante</span><span>Cliente</span><span>Vend.</span><span style="text-align:right">Total ${_dEsc(_dSimb(m))}</span><span style="text-align:right">Cotiz.</span><span style="text-align:right">En pesos</span></div>`;
    for(const f of L){
      tO+=f.total; tP+=f.pesos;
      h+=`<div style="display:grid;grid-template-columns:${G};gap:8px;padding:3px 8px;border-top:1px solid var(--b1);font-size:12px;${f.total<0?'color:var(--red)':''}">
        <span>${_vcFec(f.fec)}</span><span style="font-family:var(--mono)">${sgvCompLink(f.nro)}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_dEsc(f.cli+' '+cliNom(f.cli))}</span><span>${_dEsc(f.vend)}</span>
        <span style="text-align:right;font-family:var(--mono)">${_dFmt(f.total)}</span><span style="text-align:right;font-family:var(--mono);color:var(--t3)">${m==='P'?'':_dFmt(f.cotiz)}</span>
        <span style="text-align:right;font-family:var(--mono)">${_dFmt(f.pesos)}</span></div>`;
    }
    totP+=tP;
    h+=`<div style="display:grid;grid-template-columns:${G};gap:8px;padding:5px 8px;border-top:2px solid var(--acc);font-size:12px;font-weight:700">
      <span></span><span>Subtotal</span><span></span><span></span><span style="text-align:right;font-family:var(--mono)">${_dFmt(tO)}</span><span></span><span style="text-align:right;font-family:var(--mono)">${_dFmt(tP)}</span></div></div>`;
  }
  h+=`<div style="display:flex;justify-content:flex-end;gap:20px;margin-top:12px;font-weight:700;font-size:15px"><span>TOTAL EN PESOS</span><span style="font-family:var(--mono)">$ ${_dFmt(totP)}</span></div>`;
  if(!filas.length) h='<div class="empty" style="margin:30px">Sin comprobantes en el período</div>';
  const ov=_vcVentana(); ov.style.display='flex';
  const titV = soloHoy ? `Vendido hoy ${_vcFec(r.desde)}` : `Vendido del ${_vcFec(r.desde)} al ${_vcFec(r.hasta)}`;
  document.getElementById('vc-tit').textContent=titV;
  const body=document.getElementById('vc-body'); body.innerHTML=h;
  const pr=document.getElementById('vc-print');
  pr.onclick=()=>sgvPrint({ titulo:titV, subtitulo:'Comprobantes que mueven stock, no anulados · total con impuestos · NC restan', cuerpo:body.innerHTML });
  // Botón Excel (se agrega una sola vez al lado de Imprimir)
  if(!document.getElementById('vc-xls')){
    const b=document.createElement('button'); b.className='btn'; b.id='vc-xls'; b.style.padding='4px 10px'; b.textContent='📊 Excel';
    pr.after(b);
  }
  const xb=document.getElementById('vc-xls'); xb.style.display=''; xb.onclick=dashVentasExcel;
  // Al abrir otra cosa en la misma ventana, el botón Excel se esconde
  const _cerrar=window.sgvVerCompCerrar; window.sgvVerCompCerrar=function(){ xb.style.display='none'; window.sgvVerCompCerrar=_cerrar; _cerrar(); };
}
async function dashVentasExcel(){
  if(!_dashDet) return;
  let ExcelJS; try{ ExcelJS=await _ccLoadExcelJS(); }catch(e){ toast(e.message,'err'); return; }
  const cliNom=c=>{ const x=(typeof CLIS!=='undefined'?CLIS:[]).find(k=>(k.CLI_CODIGO||'').trim()===c); return x?x.CLI_RAZON:''; };
  const wb=new ExcelJS.Workbook(), ws=wb.addWorksheet('Vendido');
  ws.columns=[{header:'Fecha',width:11},{header:'Comprobante',width:16},{header:'Cliente',width:8},{header:'Razón social',width:34},{header:'Vend.',width:7},{header:'Moneda',width:8},{header:'Total',width:15},{header:'Cotiz.',width:10},{header:'En pesos',width:16}];
  ws.getRow(1).font={bold:true};
  (_dashDet.detalle||[]).forEach(f=>{ const r=ws.addRow([_vcFec(f.fec),f.nro,f.cli,cliNom(f.cli),f.vend,_dSimb(f.moneda),f.total,f.cotiz,f.pesos]); [7,8,9].forEach(i=>r.getCell(i).numFmt='#,##0.00'); });
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Vendido_${_dashDet.desde}_${_dashDet.hasta}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
}
