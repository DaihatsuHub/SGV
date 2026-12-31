// ═══════════════════════════════════════════════════════════
// FICHA DEL CLIENTE (consulta)
// ═══════════════════════════════════════════════════════════

let fichaCliCod = null;
// Los comprobantes que sólo bajan depósito son contables, no ventas reales:
// se ocultan salvo que se pidan expresamente (regla general de SGV).
let _fichaContables = false;
function fichaToggleContables(on){ _fichaContables=!!on; renderFicha(); }

function fichaFillClienteList(){
  const dl=document.getElementById('ficha-cli-list'); if(!dl) return;
  dl.innerHTML=(CLIS||[]).map(c=>`<option value="${esc((c.CLI_CODIGO||'').trim())} — ${esc(c.CLI_RAZON||'')}">`).join('');
}

function fichaResolveCli(val){
  val=(val||'').trim(); if(!val) return null;
  const codPart=val.split('—')[0].trim().toUpperCase();
  let c=CLIS.find(x=>(x.CLI_CODIGO||'').trim().toUpperCase()===codPart);
  if(!c) c=CLIS.find(x=>(x.CLI_RAZON||'').trim().toLowerCase()===val.toLowerCase());
  return c||null;
}

function fichaOnPick(){
  const c=fichaResolveCli(document.getElementById('ficha-cli').value);
  if(c){ fichaCliCod=(c.CLI_CODIGO||'').trim(); renderFicha(); }
}
function fichaClear(){ fichaCliCod=null; renderFicha(); }

async function renderFicha(){
  fichaFillClienteList();
  const datos=document.getElementById('ficha-datos');
  const izq=document.getElementById('ficha-izq');
  const der=document.getElementById('ficha-der');
  const pie=document.getElementById('ficha-pie');
  if(!datos) return;

  if(!fichaCliCod){
    datos.innerHTML='<div style="color:var(--t3);padding:24px;text-align:center">Buscá un cliente por razón social o código.</div>';
    if(izq) izq.innerHTML=''; if(der) der.innerHTML=''; if(pie) pie.innerHTML=''; { const _cc=document.getElementById('ficha-cred'); if(_cc) _cc.innerHTML=''; }
    return;
  }
  // Datos del cliente frescos del server (domicilio, vendedor, crédito)
  const c=(typeof cliFresco==='function' ? await cliFresco(fichaCliCod) : null) || CLIS.find(x=>(x.CLI_CODIGO||'').trim()===fichaCliCod);
  if(!c){ datos.innerHTML='<div style="color:var(--red);padding:14px">Cliente no encontrado.</div>'; return; }

  // Los datos los arma el SERVER (/ficha/:cli). Antes se calculaban en memoria
  // y hacía falta tener FACS, RECIS, RECI_ITEMS y CHEQUES cargados: si no se
  // había pasado por facturación o recibos, la ficha quedaba esperando.
  datos.innerHTML='<div style="color:var(--t3);padding:24px;text-align:center">⏳ Cargando datos del cliente…</div>';
  if(izq) izq.innerHTML=''; if(der) der.innerHTML=''; if(pie) pie.innerHTML='';
  { const _cc=document.getElementById('ficha-cred'); if(_cc) _cc.innerHTML=''; }

  let D;
  try{
    const qs = _fichaContables ? '?contables=1' : '';
    D = await apiGet('/ficha/'+encodeURIComponent(fichaCliCod)+qs);
    if(!D.ok){ datos.innerHTML='<div style="color:var(--red);padding:14px">'+esc(D.error||'Error')+'</div>'; return; }
  }catch(e){
    console.error('ficha:', e);
    datos.innerHTML='<div style="color:var(--red);padding:14px">Error al cargar la ficha: '+esc(e.message||'')+'</div>';
    return;
  }

  const vend=(typeof reciVendDesc==='function')?reciVendDesc(c.CLI_VEND):'';
  // Interruptor CONTABLE, al lado del nombre. Arranca en OFF (vista real).
  //   OFF → comprobantes que bajan STOCK, saldo real en su moneda
  //   ON  → comprobantes que bajan DEPÓSITO, saldo contable en pesos
  const _sw = _fichaContables
    ? 'background:var(--acc);justify-content:flex-end'
    : 'background:var(--b1);justify-content:flex-start';
  datos.innerHTML=`
    <div style="display:flex;gap:24px;flex-wrap:wrap;align-items:baseline">
      <div style="font-size:16px;font-weight:700;color:var(--txt)">${esc(c.CLI_RAZON||'')}
        <span style="font-family:var(--mono);color:var(--acc);font-size:13px">${esc((c.CLI_CODIGO||'').trim())}</span></div>
      <div onclick="fichaToggleContables(!${_fichaContables})" title="OFF: comprobantes que bajan stock, saldo real · ON: los que bajan depósito, importe contable"
           style="display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none">
        <span style="display:flex;align-items:center;${_sw};width:34px;height:18px;border-radius:9px;padding:2px;transition:all .15s">
          <span style="width:14px;height:14px;border-radius:50%;background:#fff;display:block"></span>
        </span>
        <span style="font-size:12px;font-weight:600;color:${_fichaContables?'var(--acc)':'var(--t3)'}">Contable</span>
      </div>
      <div style="font-size:12px;color:var(--t2)">📍 ${esc(c.CLI_DOMIC||'—')}${c.CLI_LOCAL?', '+esc(c.CLI_LOCAL):''} ${esc(PCIA[c.CLI_PROVIN]||c.CLI_PROVIN||'')}</div>
      <div style="font-size:12px;color:var(--t2)">👤 Vendedor: ${esc(vend||c.CLI_VEND||'—')}</div>
    </div>`;

  // ── IZQUIERDA: comprobantes con saldo + A/Cuenta, encolumnado por moneda ──
  // Comprobante con el ancho justo; los importes se reparten el resto y no se
  // cortan nunca (Ricardo, Oct 2026: antes sobraba lugar entre Comprobante y
  // Pesos y el negativo grande desbordaba la columna).
  const LGRID='56px 92px 60px 38px repeat(3,minmax(0,1fr))';   // + Entrega (Dic 2026) + Días (31/12/2026)
  // Días que pasaron desde la entrega hasta hoy (como en la cuenta corriente)
  const _dias = ent => { if(!ent) return ''; const h=new Date(), hoy=Date.UTC(h.getFullYear(),h.getMonth(),h.getDate());
    const e=Date.parse(String(ent).substring(0,10)); return isNaN(e)?'':String(Math.round((hoy-e)/864e5)); };
  // En la vista contable todo va en pesos: se avisa arriba del bloque
  const _tit=document.getElementById('ficha-izq-tit');
  if(_tit) _tit.textContent=_fichaContables
    ? 'Comprobantes con saldo contable (en pesos)'
    : 'Comprobantes con saldo';
  // Comprobantes y A/Cuenta JUNTOS, ordenados por fecha de menor a mayor (Ricardo, Nov 2026)
  let totP=0, totT=0, totC=0, lrows='';
  const _filas=[];
  (D.comprobantes||[]).forEach(f=>{
    const key=reciMonKey(f.moneda);
    // Una NOTA DE CRÉDITO resta del saldo: antes se sumaba como cualquier
    // comprobante y el cliente aparecía debiendo de más.
    const esNC = f.tipo==='C';
    const v0 = f.saldo||0, v = esNC ? -v0 : v0;
    if(key==='pesos') totP+=v; else if(key==='tressa') totT+=v; else totC+=v;
    const fec=_fichaFec(f.fec);
    const cell = esNC ? '- '+reciFmt(v0) : reciFmt(v0);
    const est = esNC ? 'color:var(--red);font-weight:700' : '';
    _filas.push({fec:f.fec||'', k:f.nro||'', h:`<div style="display:grid;grid-template-columns:${LGRID};white-space:nowrap;gap:6px;font-size:var(--ffs,12px);font-family:var(--mono);padding:2px 0;${est}">
      <span style="${esNC?'':'color:var(--t3)'}">${fec}</span><span style="${esNC?'':'color:var(--acc)'};overflow:hidden;text-overflow:ellipsis">${sgvCompLink(f.nro||'')}</span><span style="font-weight:700" title="Fecha de entrega">${f.ent?_fichaFec(f.ent):'—'}</span>
      <span style="text-align:right" title="Días desde la entrega">${f.ent?_dias(f.ent):''}</span>
      <span style="text-align:right">${key==='pesos'?cell:''}</span>
      <span style="text-align:right">${key==='tressa'?cell:''}</span>
      <span style="text-align:right">${key==='casio'?cell:''}</span></div>`});
  });
  (D.acuenta||[]).forEach(a=>{
    const key=reciMonKey(a.moneda), v=a.importe||0;
    if(key==='pesos') totP-=v; else if(key==='tressa') totT-=v; else totC-=v;
    const fec=_fichaFec(a.fec), cell='- '+reciFmt(v);
    _filas.push({fec:a.fec||'', k:'~'+(a.desc||''), h:`<div style="display:grid;grid-template-columns:${LGRID};white-space:nowrap;gap:6px;font-size:var(--ffs,12px);font-family:var(--mono);padding:2px 0;color:var(--grn)">
      <span>${fec}</span><span style="overflow:hidden;text-overflow:ellipsis">${esc(a.desc||'A/Cuenta')}</span><span></span><span></span>
      <span style="text-align:right">${key==='pesos'?cell:''}</span>
      <span style="text-align:right">${key==='tressa'?cell:''}</span>
      <span style="text-align:right">${key==='casio'?cell:''}</span></div>`});
  });
  _filas.sort((x,y)=>x.fec.localeCompare(y.fec)||x.k.localeCompare(y.k)).forEach(r=>{ lrows+=r.h; });
  if(!lrows){ izq.innerHTML='<div style="color:var(--t3);padding:12px">Sin comprobantes con saldo ni A/Cuenta.</div>'; }
  else izq.innerHTML=
    `<div style="display:grid;grid-template-columns:${LGRID};white-space:nowrap;gap:6px;font-size:calc(var(--ffs,12px) - 1px);color:var(--t2);font-weight:600;border-bottom:1px solid var(--b1);padding:4px 0;margin-bottom:4px;position:sticky;top:-8px;background:var(--s2);z-index:1">
      <span>Fecha</span><span>Comprobante</span><span>Entrega</span><span style="text-align:right">Días</span><span style="text-align:right">Pesos</span><span style="text-align:right">Tressa</span><span style="text-align:right">Casio</span></div>`
    + lrows
    + `<div style="display:grid;grid-template-columns:${LGRID};white-space:nowrap;gap:6px;font-size:var(--ffs,12px);font-weight:700;font-family:var(--mono);border-top:1px solid var(--b1);padding:4px 0;margin-top:4px;position:sticky;bottom:-8px;background:var(--s2);z-index:1">
      <span></span><span>Saldo</span><span></span><span></span><span style="text-align:right">${reciFmt(totP)}</span><span style="text-align:right">${reciFmt(totT)}</span><span style="text-align:right">${reciFmt(totC)}</span></div>`;

  // ── DERECHA: cheques encolumnado Físico / ECheq ──
  const hoy=new Date().toISOString().substring(0,10);
  const chs=D.cheques||[];
  // El server ya manda sólo los que corresponden (desde una semana antes, y los
  // en cartera de hasta 30 días), ordenados por fecha: los que no están en cartera van en gris

  const RGRID='56px 64px repeat(2,minmax(0,1fr)) 96px';
  let totFis=0, totEch=0, rrows='';
  const chRow=(ch,gris)=>{
    const fec=_fichaFec(ch.fec);
    const est=(typeof cheqEstadoLabel==='function')?cheqEstadoLabel(ch.estado):(ch.estado||'');
    const imp=ch.importe||0;
    if(ch.fisico) totFis+=imp; else totEch+=imp;
    const estCol=gris?'var(--t3)':((typeof cheqEstadoColor==='function')?cheqEstadoColor(ch.estado):'var(--txt)');
    return `<div style="display:grid;grid-template-columns:${RGRID};gap:6px;font-size:var(--ffs,12px);font-family:var(--mono);padding:2px 0;${gris?'color:var(--t3)':''}">
      <span style="color:var(--t3)">${fec}</span><span style="overflow:hidden;text-overflow:ellipsis">${esc(ch.numero||'')}</span>
      <span style="text-align:right">${ch.fisico?reciFmt(imp):''}</span>
      <span style="text-align:right">${!ch.fisico?reciFmt(imp):''}</span>
      <span style="color:${estCol};overflow:hidden;text-overflow:ellipsis" title="${esc(est)}">${esc(est)}</span></div>`;
  };
  chs.forEach(ch=>rrows+=chRow(ch,(ch.estado||'cartera')!=='cartera'));
  if(!rrows){ der.innerHTML='<div style="color:var(--t3);padding:12px">Sin cheques.</div>'; }
  else der.innerHTML=
    `<div style="display:grid;grid-template-columns:${RGRID};gap:6px;font-size:calc(var(--ffs,12px) - 1px);color:var(--t2);font-weight:600;border-bottom:1px solid var(--b1);padding:4px 0;margin-bottom:4px;position:sticky;top:-8px;background:var(--s2);z-index:1">
      <span>Fecha</span><span>Número</span><span style="text-align:right">Físico</span><span style="text-align:right">ECheq</span><span>Estado</span></div>`
    + rrows
    + `<div style="display:grid;grid-template-columns:${RGRID};gap:6px;font-size:var(--ffs,12px);font-weight:700;font-family:var(--mono);border-top:1px solid var(--b1);padding:4px 0;margin-top:4px;position:sticky;bottom:-8px;background:var(--s2);z-index:1">
      <span></span><span>Total</span><span style="text-align:right">${reciFmt(totFis)}</span><span style="text-align:right">${reciFmt(totEch)}</span><span></span></div>`;

  fichaAjustarLetra(izq); fichaAjustarLetra(der);

  // ── Crédito otorgado + vencimiento (debajo del recuadro de cheques) ──
  const _cred = document.getElementById('ficha-cred');
  if(_cred){
    const _icred = c.CLI_ICRED || 0;
    const _fcred = c.CLI_FCRED ? _fichaFec(c.CLI_FCRED) : '—';
    _cred.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;background:var(--s2);border:1px solid var(--b1);border-radius:6px;padding:8px 12px">
        <span style="color:var(--t2)">💳 Crédito otorgado: <b style="color:var(--txt);font-family:var(--mono)">$ ${reciFmt(_icred)}</b></span>
        <span style="color:var(--t2)">📅 Vto: <b style="color:var(--txt)">${_fcred}</b></span>
      </div>`;
  }

  // ── PIE: última compra / último pago ──
  const fmtD=d=>d?d.substring(0,10).split('-').reverse().join('/'):'—';
  pie.innerHTML=`🧾 Última compra (factura): <b style="color:var(--txt)">${fmtD(D.ultCompra)}</b> &nbsp;·&nbsp; 💵 Último pago (recibo): <b style="color:var(--txt)">${fmtD(D.ultPago)}</b>`;
}

// ── Auto-refresco de la ficha ──────────────────────────────
// La ficha se recalcula sola cada vez que se la muestra, pidiendo los datos
// al server. NO depende de que se haya entrado antes a facturación o recibos,
// ni de cómo navegue el sistema.
(function(){
  const refrescar=()=>{ if(typeof fichaCliCod!=='undefined' && fichaCliCod && typeof renderFicha==='function') renderFicha(); };

  // 1) Al clickear "Ficha del Cliente" en el menú (cubre la navegación normal)
  const btn=document.getElementById('ddi-ficha');
  if(btn) btn.addEventListener('click', ()=>setTimeout(refrescar,0));

  // 2) Cuando la página de la ficha pasa a estar VISIBLE (cualquier método).
  //    offsetParent===null cuando la página (o un ancestro) está oculta.
  const pg=document.getElementById('page-ficha');
  if(pg && 'MutationObserver' in window){
    let visible = pg.offsetParent!==null;
    const chequear=()=>{ const ahora=pg.offsetParent!==null; if(ahora && !visible) refrescar(); visible=ahora; };
    const obs=new MutationObserver(chequear);
    obs.observe(pg,{attributes:true,attributeFilter:['class','style']});
    if(pg.parentElement) obs.observe(pg.parentElement,{attributes:true,attributeFilter:['class','style']});
  }
})();

// Sin scroll horizontal: si los importes no entran, se achica la letra de a medio
// punto (hasta 9px). Encabezado y totales quedan fijos arriba y abajo (Oct 2026).
function fichaAjustarLetra(el){
  if(!el) return;
  el.style.overflowX='hidden';
  let fs=12;
  el.style.setProperty('--ffs', fs+'px');
  const desborda=()=>[...el.children].some(r=>r.scrollWidth>r.clientWidth+1);
  while(fs>9 && desborda()){ fs-=0.5; el.style.setProperty('--ffs', fs+'px'); }
}
window.addEventListener('resize', ()=>{ fichaAjustarLetra(document.getElementById('ficha-izq')); fichaAjustarLetra(document.getElementById('ficha-der')); });

// Fechas de la ficha en dd/mm/aa (Ricardo, Nov 2026)
function _fichaFec(f){ const p=String(f||'').substring(0,10).split('-'); return p.length===3 ? `${p[2]}/${p[1]}/${p[0].slice(-2)}` : ''; }
