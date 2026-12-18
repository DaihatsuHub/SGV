/* ===========================================================================
   CUENTA CORRIENTE de clientes  (Clientes → Cuenta Corriente)
   - Filtra por cliente + rango de fechas.  El SERVER hace el trabajo pesado
     (endpoint /ctacte/:cli) y devuelve, por moneda: saldo anterior + movimientos.
   - Grilla: FECHA · COMPROBANTE · DEBE · HABER · SALDO (acumulativo).
   - DEBE = facturas (F) + notas de débito (D) + cheques rechazados (R)
     HABER = notas de crédito (C) + recibos/pagos.
   =========================================================================== */

let _ccData = null;   // último resultado del server { cliente, desde, hasta, monedas }
let _ccSoloSaldo = false;   // vista "solo comprobantes con saldo"
// Vista CONTABLE (arranca en OFF), igual que la ficha:
//   OFF → comprobantes que bajan STOCK, importes reales en su moneda
//   ON  → los que bajan DEPÓSITO, importes contables en pesos
// Los recibos y A/Cuenta se muestran en las dos vistas.
let _ccContable  = false;
let _ccEmpresa   = '';     // '' = las dos juntas, 'H' Hatsu, 'T' Tressa

function ctacteToggleContable(){
  _ccContable = !_ccContable;
  const b=document.getElementById('btn-cc-contable');
  if(b){
    b.classList.toggle('pri', _ccContable);
    b.textContent = _ccContable ? '📗 Contable: ON' : '📗 Contable: OFF';
  }
  if(_ccData) ctacteConsultar();   // hay que re-consultar: cambia qué trae el server
}
let _ccVerAplic  = false;   // expandir créditos mostrando contra qué débito se aplicaron

// El botón Contable se agrega desde acá (no en el HTML) para no depender de
// un cambio en index.html. Se pone al lado de "Ver aplicaciones".
// Selector de empresa: Hatsu, Tressa o las dos juntas. Se agrega desde acá
// para no depender de un cambio en index.html.
function _ccSelEmpresa(){
  const ref=document.getElementById('btn-cc-aplic');
  const bar=ref ? ref.parentElement : document.querySelector('#page-ctacte .toolbar');
  if(!bar || document.getElementById('cc-empresa')) return;
  const s=document.createElement('select');
  s.id='cc-empresa'; s.className='fsel';
  s.style.minWidth='150px';
  s.innerHTML='<option value="">Ambas empresas</option>'
            + '<option value="H">Hatsu</option>'
            + '<option value="T">Tressa</option>';
  s.onchange=function(){ _ccEmpresa=this.value; if(_ccData) ctacteConsultar(); };
  if(ref) bar.insertBefore(s, ref); else bar.appendChild(s);
}

function _ccBtnContable(){
  _ccSelEmpresa();
  const ref=document.getElementById('btn-cc-aplic');
  const bar=ref ? ref.parentElement : document.querySelector('#page-ctacte .toolbar');
  if(!bar || document.getElementById('btn-cc-contable')) return;
  const b=document.createElement('button');
  b.id='btn-cc-contable'; b.className='btn';
  b.textContent='📗 Contable: OFF';
  b.title='OFF: comprobantes que bajan stock, importes reales · ON: los que bajan depósito, importes declarados en pesos';
  b.onclick=ctacteToggleContable;
  if(ref && ref.nextSibling) bar.insertBefore(b, ref.nextSibling); else bar.appendChild(b);
}

// Muestra/oculta el botón "Ver aplicaciones": solo tiene sentido en la vista completa
function _ccBtnAplicVis(){
  const b=document.getElementById('btn-cc-aplic');
  if(b) b.style.display = _ccSoloSaldo ? 'none' : '';
}

function ctacteToggleAplic(){
  _ccVerAplic=!_ccVerAplic;
  const b=document.getElementById('btn-cc-aplic');
  if(b){ b.classList.toggle('pri',_ccVerAplic); b.textContent = _ccVerAplic?'🔗 Ocultar aplicaciones':'🔗 Ver aplicaciones'; }
  renderCtaCte();
}

// Cotización: solo en recibos — a qué cotización se hizo (Ricardo, Dic 2026)
function _ccCotVal(mv){ return (mv.recId && Number(mv.cotiz)) ? Number(mv.cotiz) : null; }
function _ccCotCelda(mv){ const c=_ccCotVal(mv); return `<span class="cc-num">${c?`<span class="cc-cot">${_ccFmt(c)}</span>`:''}</span>`; }

// Sub-filas de detalle: contra qué débito se aplicó cada crédito y por cuánto
function _ccFilasAplic(mv){
  if(!_ccVerAplic) return '';
  const aps=mv.aplic||[];
  if(!aps.length) return '';
  return aps.map(a=>`<div class="cc-row cc-ap">
      <span></span>
      <span class="cc-comp">↳ ${a.aCuenta?'<i>A/Cuenta (sin aplicar)</i>':_ccEsc(a.comp)}</span><span></span><span></span><span></span>
      <span class="cc-num"></span>
      <span class="cc-num">${_ccFmt(a.importe)}</span>
      <span class="cc-num"></span>
    </div>`).join('');
}

// Toggle de la vista: todos los movimientos vs. solo lo que queda pendiente
function ctacteToggleSaldo(){
  _ccSoloSaldo = !!document.getElementById('ctacte-solosaldo')?.checked;
  _ccBtnAplicVis();
  renderCtaCte();
}

// Arma las filas de la vista "solo con saldo" para una moneda:
// comprobantes con saldo pendiente + los A/Cuenta sin aplicar.
function _ccFilasSaldo(d){
  const conSaldo=(d.movimientos||[]).filter(mv=>
    mv.tipo!=='REC' && Math.abs(Number(mv.saldo)||0) > 0.005);
  const acu=(d.aCuenta||[]);
  return conSaldo.concat(acu).sort((a,b)=>
    (a.fecha||'').localeCompare(b.fecha||'') || (a.comprobante||'').localeCompare(b.comprobante||''));
}

// Fecha de entrega y DÍAS desde la entrega hasta hoy (sólo si tiene entrega) — Ricardo, Dic 2026
function _ccDias(ent){
  if(!ent) return '';
  const h=new Date(), hoy=Date.UTC(h.getFullYear(),h.getMonth(),h.getDate());
  const e=Date.parse(String(ent).substring(0,10)); if(isNaN(e)) return '';
  return Math.round((hoy-e)/864e5);
}
// Clic en el número → ver el comprobante (sólo facturas/NC/ND: traen fecha de entrega)
function _ccCompLink(mv){
  const t=_ccEsc(mv.comprobante);
  if(mv.recId) return `<a href="#" class="cc-ver" onclick="sgvVerRecibo(${Number(mv.recId)});return false" title="Ver el recibo">${t}</a>`;
  if(mv.ent===undefined) return t;
  return `<a href="#" class="cc-ver" onclick="sgvVerComp(this.dataset.nro);return false" data-nro="${_ccEsc(mv.comprobante)}" title="Ver el comprobante">${t}</a>`;
}
function _ccEntCeldas(mv){
  const ent=mv&&mv.ent; return `<span class="cc-ent">${ent?_ccFecha(ent):''}</span><span class="cc-num">${ent?_ccDias(ent):''}</span>`;
}
function _ccEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _ccFmt(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function _ccFecha(f){ const p=(f||'').substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0].slice(-2)}`:(f||''); }
function _ccMonLabel(m){
  const map={ P:'Pesos', U:'Dólares', C:'Dólar Casio', T:'Dólar Tressa', D:'Dólares' };
  return map[m] || (m||'—');
}
// Símbolo real de la moneda, de la tabla MONE (U$C, U$T…), no un "u$s" fijo
function _ccMonSimbolo(m){ const o=((typeof TABLAS!=='undefined'&&TABLAS['MONE'])||[]).find(x=>x.CODIGO===(m||'P')); return o&&o.STRING1?o.STRING1:(m==='P'?'$':m); }

// Llena el datalist de clientes (al abrir la página)
function ctacteFillClientes(){
  _ccBtnContable();
  const dl=document.getElementById('ctacte-cli-list'); if(!dl) return;
  dl.innerHTML=(CLIS||[]).map(c=>`<option value="${_ccEsc((c.CLI_CODIGO||'').trim())} — ${_ccEsc(c.CLI_RAZON||'')}">`).join('');
}

// Resuelve el código de cliente desde el input ("COD — Razón" o código o razón)
function _ccResolverCli(){
  const val=(document.getElementById('ctacte-cli')?.value||'').trim();
  if(!val) return null;
  const codPart=(val.split('—')[0]||'').trim().toUpperCase();
  let c=(CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toUpperCase()===codPart);
  if(!c) c=(CLIS||[]).find(x=>(x.CLI_RAZON||'').trim().toLowerCase()===val.toLowerCase());
  return c ? (c.CLI_CODIGO||'').trim() : null;
}

async function ctacteConsultar(){
  const cli=_ccResolverCli();
  const body=document.getElementById('ctacte-body');
  if(!cli){ if(typeof toast==='function') toast('Elegí un cliente','err'); return; }
  const desde=(document.getElementById('ctacte-desde')?.value||'').trim();
  const hasta=(document.getElementById('ctacte-hasta')?.value||'').trim();
  if(body) body.innerHTML='<div class="empty" style="margin-top:40px">⏳ Cargando cuenta corriente…</div>';
  try{
    const qs=[]; if(desde) qs.push('desde='+desde); if(hasta) qs.push('hasta='+hasta);
    if(_ccContable) qs.push('contable=1');
    if(_ccEmpresa)  qs.push('empresa='+_ccEmpresa);
    const r=await apiGet('/ctacte/'+encodeURIComponent(cli)+(qs.length?'?'+qs.join('&'):''));
    _ccData={ ...r, _cli:cli };
    renderCtaCte();
  }catch(e){
    if(body) body.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+_ccEsc(e.message||'Error')+'</div>';
  }
}

// Devuelve el nombre del cliente para encabezados
function _ccCliNombre(cod){
  const c=(CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim()===(cod||'').trim());
  return c ? (c.CLI_RAZON||'') : (cod||'');
}

function renderCtaCte(){
  _ccBtnContable();
  const body=document.getElementById('ctacte-body'); if(!body) return;
  if(!_ccData){ body.innerHTML='<div class="empty" style="margin-top:40px">Elegí un cliente y tocá Consultar</div>'; return; }
  const monedas=_ccData.monedas||{};
  const claves=Object.keys(monedas);
  if(!claves.length){ body.innerHTML='<div class="empty" style="margin-top:40px">Sin movimientos en el período</div>'; return; }

  // Ordenar: Pesos primero, después el resto
  claves.sort((a,b)=> (a==='P'?-1:b==='P'?1:0) || a.localeCompare(b));

  let html='';
  for(const m of claves){
    const d=monedas[m];
    const sim=_ccMonSimbolo(m);

    // ── Vista "solo con saldo": el importe mostrado es el SALDO, no el total ──
    if(_ccSoloSaldo){
      const lista=_ccFilasSaldo(d);
      if(!lista.length) continue;
      let pend=0;
      const filasS=lista.map(mv=>{
        const esCred = mv.tipo==='C' || mv.tipo==='ACU';
        const imp=Math.abs(Number(mv.saldo)||0);
        pend=Math.round((pend + (esCred?-imp:imp))*100)/100;
        const cls = mv.tipo==='ACU' ? 'cc-rec' : (mv.tipo==='C' ? 'cc-nc' : '');
        return `<div class="cc-row ${cls}">
          <span>${_ccFecha(mv.fecha)}</span>
          <span class="cc-comp">${_ccCompLink(mv)}</span>${_ccCotCelda(mv)}${_ccEntCeldas(mv)}
          <span class="cc-num">${esCred?'':_ccFmt(imp)}</span>
          <span class="cc-num cc-haber">${esCred?_ccFmt(imp):''}</span>
          <span class="cc-num cc-saldo">${_ccFmt(pend)}</span>
        </div>`;
      }).join('');
      html+=`<div class="cc-moneda">
        <div class="cc-stickyhead">
          <div class="cc-mon-tit">${_ccMonLabel(m)} <span style="opacity:.6">(${sim})</span>
            <span style="font-size:11px;font-weight:400;color:var(--t2);margin-left:8px">solo con saldo</span></div>
          <div class="cc-head">
            <span>Fecha</span><span>Comprobante</span><span class="cc-num">Cotización</span><span>Entrega</span><span class="cc-num">Días</span>
            <span class="cc-num">Saldo deudor</span><span class="cc-num">Saldo acreedor</span><span class="cc-num">Acumulado</span>
          </div>
        </div>
        <div class="cc-grid">
          ${filasS}
          <div class="cc-row cc-fin">
            <span></span><span class="cc-comp"><b>Total pendiente</b></span><span></span><span></span><span></span>
            <span class="cc-num"></span><span class="cc-num"></span>
            <span class="cc-num cc-saldo"><b>${sim} ${_ccFmt(pend)}</b></span>
          </div>
        </div>
      </div>`;
      continue;
    }

    let saldo=Number(d.saldoAnterior)||0;
    const filas=(d.movimientos||[]).map(mv=>{
      saldo=Math.round((saldo + (mv.debe||0) - (mv.haber||0))*100)/100;
      const cls = mv.tipo==='REC' ? 'cc-rec' : (mv.tipo==='C' ? 'cc-nc' : '');
      return `<div class="cc-row ${cls}">
        <span>${_ccFecha(mv.fecha)}</span>
        <span class="cc-comp">${_ccCompLink(mv)}</span>${_ccCotCelda(mv)}${_ccEntCeldas(mv)}
        <span class="cc-num">${mv.debe?_ccFmt(mv.debe):''}</span>
        <span class="cc-num cc-haber">${mv.haber?_ccFmt(mv.haber):''}</span>
        <span class="cc-num cc-saldo">${_ccFmt(saldo)}</span>
      </div>`+_ccFilasAplic(mv);
    }).join('');

    html+=`<div class="cc-moneda">
      <div class="cc-stickyhead">
        <div class="cc-mon-tit">${_ccMonLabel(m)} <span style="opacity:.6">(${sim})</span>
          ${_ccContable?'<span style="font-size:11px;font-weight:400;color:var(--t2);margin-left:8px">vista contable — importes declarados</span>':''}</div>
        <div class="cc-head">
          <span>Fecha</span><span>Comprobante</span><span class="cc-num">Cotización</span><span>Entrega</span><span class="cc-num">Días</span>
          <span class="cc-num">Debe</span><span class="cc-num">Haber</span><span class="cc-num">Saldo</span>
        </div>
      </div>
      <div class="cc-grid">
        <div class="cc-row cc-ant">
          <span></span><span class="cc-comp"><i>Saldo anterior</i></span><span></span><span></span><span></span>
          <span class="cc-num"></span><span class="cc-num"></span>
          <span class="cc-num cc-saldo">${_ccFmt(d.saldoAnterior)}</span>
        </div>
        ${filas}
        <div class="cc-row cc-fin">
          <span></span><span class="cc-comp"><b>Saldo final</b></span><span></span><span></span><span></span>
          <span class="cc-num"></span><span class="cc-num"></span>
          <span class="cc-num cc-saldo"><b>${sim} ${_ccFmt(saldo)}</b></span>
        </div>
      </div>
    </div>`;
  }
  body.innerHTML=html || '<div class="empty" style="margin-top:40px">Sin comprobantes con saldo pendiente</div>';
  _ccInjectStyle();
}

// Estilos del módulo (una sola vez)
function _ccInjectStyle(){
  if(document.getElementById('cc-style')) return;
  const st=document.createElement('style'); st.id='cc-style';
  st.textContent=`
    #ctacte-body{padding:0 0 12px}
    .cc-moneda{margin:12px 12px 22px}
    .cc-stickyhead{position:sticky;top:0;z-index:5}
    .cc-mon-tit{font-size:14px;font-weight:700;color:var(--acc);padding:6px 10px;background:var(--s2);border-bottom:2px solid var(--acc)}
    .cc-grid{border:1px solid var(--b1);border-top:none}
    .cc-head,.cc-row{display:grid;grid-template-columns:90px minmax(220px,1fr) 90px 80px 56px 130px 130px 150px;gap:6px;padding:5px 10px;align-items:center}
    .cc-head{background:var(--s2);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1)}
    .cc-row{font-size:13px;border-bottom:1px solid var(--b1);background:var(--bg)}
    .cc-row:hover{background:var(--s2)}
    .cc-haber{color:#c0392b;font-weight:700}
    .cc-cot{font-weight:700;background:#e3e3e3;color:#222;border-radius:3px;padding:1px 4px}
    .cc-num{text-align:right;font-family:var(--mono)}
    .cc-comp{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .cc-saldo{font-weight:600}
    .cc-ant{background:var(--s2);color:var(--t2)}
    .cc-fin{background:var(--s2);border-top:2px solid var(--acc)}
    .cc-rec .cc-comp{color:var(--scs,#22c55e)}
    .cc-nc .cc-comp{color:var(--wrn,#f59e0b)}
    .cc-ap{background:var(--s2);font-size:12px;color:var(--t2);border-bottom:1px dotted var(--b1)}
    .cc-ap .cc-comp{padding-left:14px}
    .cc-ent{font-family:var(--mono);font-weight:700}
    .cc-ver{color:inherit;text-decoration:none;border-bottom:1px dotted var(--acc)}
    .cc-ver:hover{color:var(--acc)}
  `;
  document.head.appendChild(st);
}

/* ─────────── Imprimir ─────────── */
// Impresión y Excel = LO QUE SE VE: respetan "Solo con saldo" y "Ver aplicaciones" (Ricardo, Dic 2026)
function _ccListado(){
  const monedas=_ccData.monedas||{}, out=[];
  const claves=Object.keys(monedas).sort((a,b)=>(a==='P'?-1:b==='P'?1:0)||a.localeCompare(b));
  for(const m of claves){
    const d=monedas[m], filas=[], tit=_ccMonLabel(m)+' ('+_ccMonSimbolo(m)+')';
    if(_ccSoloSaldo){
      const lista=_ccFilasSaldo(d); if(!lista.length) continue;
      let pend=0;
      lista.forEach(mv=>{
        const esCred=mv.tipo==='C'||mv.tipo==='ACU', imp=Math.abs(Number(mv.saldo)||0);
        pend=Math.round((pend+(esCred?-imp:imp))*100)/100;
        filas.push({t:'mov', fec:mv.fecha, comp:mv.comprobante, cot:_ccCotVal(mv), ent:mv.ent||'', debe:esCred?null:imp, haber:esCred?imp:null, saldo:pend});
      });
      filas.push({t:'fin', comp:'Total pendiente', saldo:pend});
      out.push({tit, cols:['Fecha','Comprobante','Cotización','Entrega','Días','Saldo deudor','Saldo acreedor','Acumulado'], filas});
      continue;
    }
    let saldo=Number(d.saldoAnterior)||0;
    filas.push({t:'ant', comp:'Saldo anterior', saldo});
    (d.movimientos||[]).forEach(mv=>{
      saldo=Math.round((saldo+(mv.debe||0)-(mv.haber||0))*100)/100;
      filas.push({t:'mov', fec:mv.fecha, comp:mv.comprobante, cot:_ccCotVal(mv), ent:mv.ent||'', debe:mv.debe||null, haber:mv.haber||null, saldo});
      if(_ccVerAplic) (mv.aplic||[]).forEach(a=>filas.push({t:'ap', comp:'   ↳ '+(a.aCuenta?'A/Cuenta (sin aplicar)':a.comp), haber:Number(a.importe)||0}));
    });
    filas.push({t:'fin', comp:'Saldo final', saldo});
    out.push({tit, cols:['Fecha','Comprobante','Cotización','Entrega','Días','Debe','Haber','Saldo'], filas});
  }
  return out;
}
function _ccSubtitulo(){
  const per=(_ccData.desde||_ccData.hasta)?`Período: ${_ccData.desde?_ccFecha(_ccData.desde):'inicio'} a ${_ccData.hasta?_ccFecha(_ccData.hasta):'hoy'}`:'Todos los movimientos';
  return per
    +(_ccEmpresa?' — '+(_ccEmpresa==='H'?'Hatsu':'Tressa'):'')
    +(_ccContable?' — vista contable (importes declarados, en pesos)':'')
    +(_ccSoloSaldo?' — solo con saldo':'')
    +(!_ccSoloSaldo&&_ccVerAplic?' — con aplicaciones':'');
}
function ctactePrint(){ const o=_ccPrintOpt(); if(o) sgvPrint(o); }
// Enviar la cuenta corriente en PDF por mail (lo mismo que se imprime) — Ricardo, Dic 2026
function ctacteMail(){
  const o=_ccPrintOpt(); if(!o) return;
  const cli=_ccData._cli, c=(CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim()===(cli||'').trim());
  sgvMailListado({ empresas:['H','T'], empresa:'H', para:c?.CLI_EMAIL||'', vend:c?.CLI_VEND||'', titulo:'Cuenta Corriente', nro:'',
    razon:c?.CLI_RAZON||'', asunto:'Cuenta Corriente — '+(c?.CLI_RAZON||cli), referencia:'Cta Cte '+String(cli||'').trim(),
    archivo:'Cuenta_Corriente_'+String(cli||'').trim()+'.pdf', print:o });
}
function _ccPrintOpt(){
  if(!_ccData){ if(typeof toast==='function') toast('Consultá primero','err'); return null; }
  const cli=_ccData._cli, nom=_ccCliNombre(cli);
  const L=_ccListado();
  if(!L.length){ if(typeof toast==='function') toast('No hay nada para imprimir con ese filtro','err'); return null; }
  let cuerpo='';
  for(const b of L){
    const filas=b.filas.map(f=>{
      const n=v=>v==null||v===''?'':_ccFmt(v);
      if(f.t==='fin') return `<tr class="fin"><td></td><td><b>${_ccEsc(f.comp)}</b></td><td></td><td></td><td></td><td></td><td></td><td class="r"><b>${_ccFmt(f.saldo)}</b></td></tr>`;
      if(f.t==='ant') return `<tr><td></td><td><i>${_ccEsc(f.comp)}</i></td><td></td><td></td><td></td><td></td><td></td><td class="r">${_ccFmt(f.saldo)}</td></tr>`;
      if(f.t==='ap')  return `<tr style="color:#666;font-size:90%"><td></td><td>${_ccEsc(f.comp)}</td><td></td><td></td><td></td><td></td><td class="r">${n(f.haber)}</td><td></td></tr>`;
      return `<tr><td>${_ccFecha(f.fec)}</td><td>${_ccEsc(f.comp)}</td><td class="r">${f.cot?`<b style="background:#e3e3e3;padding:0 3px">${_ccFmt(f.cot)}</b>`:''}</td><td><b>${f.ent?_ccFecha(f.ent):''}</b></td><td class="r">${f.ent?_ccDias(f.ent):''}</td><td class="r">${n(f.debe)}</td><td class="r" style="color:#c0392b;font-weight:700">${n(f.haber)}</td><td class="r">${_ccFmt(f.saldo)}</td></tr>`;
    }).join('');
    cuerpo+=`<h3>${_ccEsc(b.tit)}</h3><table><thead><tr><th>${b.cols[0]}</th><th>${b.cols[1]}</th><th class="r">${b.cols[2]}</th><th>${b.cols[3]}</th><th class="r">${b.cols[4]}</th><th class="r">${b.cols[5]}</th><th class="r">${b.cols[6]}</th><th class="r">${b.cols[7]}</th></tr></thead><tbody>${filas}</tbody></table>`;
  }
  return { titulo:`Cuenta Corriente — ${_ccEsc(cli)} ${_ccEsc(nom)}`, subtitulo:_ccSubtitulo(), cuerpo };
}
/* ─────────── Excel (.xlsx nativo con ExcelJS) ─────────── */
async function _ccLoadExcelJS(){
  if(window.ExcelJS) return window.ExcelJS;
  await new Promise((res,rej)=>{ const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
    s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); });
  return window.ExcelJS;
}
async function ctacteExcel(){
  if(!_ccData){ if(typeof toast==='function') toast('Consultá primero','err'); return; }
  const L=_ccListado();
  if(!L.length){ if(typeof toast==='function') toast('No hay nada para exportar con ese filtro','err'); return; }
  let ExcelJS; try{ ExcelJS=await _ccLoadExcelJS(); }catch(e){ if(typeof toast==='function') toast(e.message,'err'); return; }
  const cli=_ccData._cli, nom=_ccCliNombre(cli);
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Cta Corriente');
  ws.columns=[{width:12},{width:36},{width:12},{width:12},{width:8},{width:16},{width:16},{width:18}];
  const titulo=ws.addRow([`Cuenta Corriente — ${cli} ${nom}`]); titulo.font={bold:true,size:13}; ws.mergeCells(titulo.number,1,titulo.number,8);
  const rp=ws.addRow([_ccSubtitulo()]); rp.font={italic:true,color:{argb:'FF666666'}}; ws.mergeCells(rp.number,1,rp.number,8);
  ws.addRow([]);
  const NUM='#,##0.00';
  for(const b of L){
    const rm=ws.addRow([b.tit]); rm.font={bold:true,size:12,color:{argb:'FF0A58CA'}}; ws.mergeCells(rm.number,1,rm.number,8);
    const hr=ws.addRow(b.cols);
    hr.eachCell(c=>{ c.font={bold:true}; c.alignment={horizontal:'center'}; c.border={bottom:{style:'thin'}}; });
    for(const f of b.filas){
      const r=ws.addRow([f.t==='mov'?_ccFecha(f.fec):'', f.comp, f.cot??null, f.ent?_ccFecha(f.ent):'', f.ent?_ccDias(f.ent):null, f.debe??null, f.haber??null, f.t==='ap'?null:f.saldo]);
      [3,6,7,8].forEach(i=>r.getCell(i).numFmt=NUM);
      if(f.cot){ r.getCell(3).font={bold:true}; r.getCell(3).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE3E3E3'}}; }
      if(f.ent) r.getCell(4).font={bold:true};
      if(f.t==='mov' && f.haber) r.getCell(7).font={bold:true,color:{argb:'FFC0392B'}};
      if(f.t==='ant') r.getCell(2).font={italic:true};
      if(f.t==='ap')  r.eachCell(c=>{ c.font={color:{argb:'FF666666'},size:10}; });
      if(f.t==='fin'){ r.getCell(2).font={bold:true}; r.getCell(8).font={bold:true}; r.eachCell(c=>{ c.border={top:{style:'medium',color:{argb:'FF0A58CA'}}}; }); }
    }
    ws.addRow([]);
  }
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download=`CtaCte_${cli}_${new Date().toISOString().substring(0,10)}.xlsx`;
  a.click(); URL.revokeObjectURL(a.href);
}
