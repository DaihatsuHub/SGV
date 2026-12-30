/* ══════════════════════════════════════════════════════════════════════
   VER COMPROBANTE (Ricardo, Dic 2026)
   Con un clic sobre el número, desde cualquier pantalla, se abre el
   comprobante en SOLO LECTURA: cabecera, renglones, totales y contra qué
   se aplicó / con qué se canceló. Los datos se piden SIEMPRE al server.
   Uso: sgvVerComp('HA4  5807C')
   ══════════════════════════════════════════════════════════════════════ */
function _vcEsc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function _vcFmt(n){ return (Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function _vcFec(s){ if(!s) return '—'; const p=String(s).substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0].substring(2)}`:s; }
function _vcMon(m){ try{ if(typeof nfMonSimbolo==='function') return nfMonSimbolo(m); }catch(e){} return m==='P'||!m?'$':m; }

function _vcVentana(){
  // Ventana (se crea una sola vez)
  let ov=document.getElementById('ov-vercomp');
  if(!ov){
    ov=document.createElement('div'); ov.id='ov-vercomp';
    ov.style.cssText='position:fixed;inset:0;z-index:9000;background:rgba(10,20,40,.45);display:flex;align-items:center;justify-content:center;padding:10px';
    ov.innerHTML=`<div id="vc-box" style="background:var(--s1);color:var(--txt);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.35);width:min(860px,100%);max-height:94vh;display:flex;flex-direction:column;overflow:hidden">
      <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:#0a3d6b;color:#fff">
        <span id="vc-tit" style="font-weight:700;font-size:15px;flex:1;font-family:var(--mono)"></span>
        <button class="btn" id="vc-print" style="padding:4px 10px">🖨 Imprimir</button>
        <button class="btn" onclick="sgvVerCompCerrar()" style="padding:4px 10px">✕</button>
      </div>
      <div id="vc-body" style="padding:12px 14px;overflow:auto;flex:1;min-height:0"></div></div>`;
    ov.addEventListener('mousedown',e=>{ if(e.target===ov) sgvVerCompCerrar(); });
    document.body.appendChild(ov);
    document.addEventListener('keydown',e=>{ if(e.key==='Escape' && document.getElementById('ov-vercomp')?.style.display!=='none') sgvVerCompCerrar(); });
  }
  return ov;
}
async function sgvVerComp(nro){
  nro=String(nro||'');
  if(!nro.trim()) return;
  const ov=_vcVentana();
  ov.style.display='flex';
  const body=document.getElementById('vc-body');
  document.getElementById('vc-tit').textContent=nro.trim();
  body.innerHTML='<div class="empty" style="margin:30px">Cargando…</div>';

  let f, items=[], apl=[], aplA=[], recIt=[], recs={};
  try{
    const r=await apiGet('/comprobante/'+encodeURIComponent(nro));
    f=r&&r.factura;
    if(!f){ body.innerHTML='<div class="empty" style="margin:30px">SIN MOVIMIENTOS</div>'; return; }
    items=r.items||[]; apl=r.aplicada||[]; aplA=r.ncs||[]; recIt=r.recItems||[];
    (r.recibos||[]).forEach(x=>{ recs[x.id]=x; });
  }catch(e){ body.innerHTML=`<div class="empty" style="margin:30px">No se pudo leer el comprobante: ${_vcEsc(e.message||e)}</div>`; return; }

  const mon=_vcMon((f.fac_moneda||'P').trim());
  const cli=(typeof CLIS!=='undefined'?CLIS:[]).find(c=>(c.CLI_CODIGO||'').trim()===(f.fac_cli||'').trim());
  const tipo=(f.fac_nro||'').trim().slice(-1);
  const tipoTxt={F:'Factura',C:'Nota de Crédito',D:'Nota de Débito',R:'Cheque rechazado'}[tipo]||'Comprobante';
  const dato=(l,v)=>`<div style="display:flex;gap:6px;min-width:0"><span style="color:var(--t3);width:82px;flex-shrink:0">${l}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600">${v}</span></div>`;
  const cot=Number(f.fac_cotiz)||1;

  let h=`<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
      <span style="font-weight:700;color:var(--acc)">${tipoTxt}</span>
      ${f.fac_anul?'<span style="background:var(--red);color:#fff;font-weight:700;padding:1px 8px;border-radius:4px">ANULADO</span>':''}
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:3px 18px;font-size:13px;margin-bottom:10px">
      ${dato('Cliente',_vcEsc((f.fac_cli||'').trim()+' — '+(cli?cli.CLI_RAZON:'')))}
      ${dato('Fecha',_vcFec(f.fac_fec))}
      ${dato('Entrega',f.fac_salida?`<b>${_vcFec(f.fac_salida)}</b>`:'—')}
      ${dato('Moneda',_vcEsc(mon)+(mon!=='$'?` · cotiz. ${_vcFmt(cot)}`:''))}
      ${dato('Vendedor',_vcEsc(f.fac_vend||'—'))}
      ${f.fac_cae?dato('CAE',_vcEsc(f.fac_cae)):''}
    </div>`;

  if(items.length){
    const ARTSL=(typeof ARTS!=='undefined'?ARTS:[]);
    h+=`<div style="border:1px solid var(--b1);border-radius:8px;overflow:hidden;margin-bottom:10px">
      <div style="display:grid;grid-template-columns:minmax(80px,.9fr) minmax(0,2fr) 44px minmax(70px,.8fr) minmax(80px,.9fr);gap:6px;padding:5px 8px;background:var(--s2);font-size:11px;font-weight:700;color:var(--t2)">
        <span>Artículo</span><span>Descripción / despacho</span><span style="text-align:right">Cant.</span><span style="text-align:right">Precio</span><span style="text-align:right">Importe</span></div>`
      + items.map(it=>{
          const a=ARTSL.find(x=>(x.ART_COD||'').trim()===(it.ite_art||'').trim());
          return `<div style="display:grid;grid-template-columns:minmax(80px,.9fr) minmax(0,2fr) 44px minmax(70px,.8fr) minmax(80px,.9fr);gap:6px;padding:4px 8px;border-top:1px solid var(--b1);font-size:12px;align-items:center">
            <span style="font-family:var(--mono);color:var(--acc);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_vcEsc(it.ite_art||'')}</span>
            <span style="min-width:0"><div class="cond" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_vcEsc(a?a.ART_DES:(it.ite_des||''))}</div>
              <div style="font-family:var(--mono);font-size:10px;color:var(--t3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_vcEsc(it.ite_desp||'')}</div></span>
            <span style="text-align:right;font-family:var(--mono)">${Number(it.ite_can)||0}</span>
            <span style="text-align:right;font-family:var(--mono)">${_vcFmt(it.ite_uni)}</span>
            <span style="text-align:right;font-family:var(--mono);font-weight:600">${_vcFmt(it.ite_imp)}</span></div>`;
        }).join('') + `</div>`;
  }

  // DETALLE de los comprobantes sin renglones: NC/ND por leyenda y cheques
  // rechazados (Ricardo, 30/12/2026)
  if(!items.length){
    let det='';
    if(tipo==='R'){
      try{
        const rc=await apiGet('/cheques-rechazados/'+encodeURIComponent((f.fac_nro||'').trim()));
        const c=rc&&rc.cheque;
        if(c){
          const bn=((typeof TABLAS!=='undefined'?TABLAS['BANC']:null)||[]).find(b=>String(b.CODIGO).trim()===String(c.banco||'').trim());
          const fila=(l,v)=>v?`<div style="display:flex;gap:6px"><span style="color:var(--t3);width:96px;flex-shrink:0">${l}</span><span style="font-weight:600">${v}</span></div>`:'';
          det+=`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:3px 18px;font-size:13px">
            ${fila('Banco',_vcEsc((c.banco||'')+(bn?' — '+bn.DETALLE:'')))}${fila('Localidad',_vcEsc(c.localidad||''))}
            ${fila('N° cheque',_vcEsc(c.numero||''))}${fila('Fecha de pago',c.fecha_pago?_vcFec(c.fecha_pago):'')}
            ${fila('Librador',_vcEsc(c.librador||''))}${fila('N° de cuenta',_vcEsc(c.cuenta||''))}
            ${fila('Importe',_vcFmt(c.importe))}${fila('Gasto',Number(c.gasto)?_vcFmt(c.gasto):'')}
          </div>${c.concepto?`<div style="margin-top:6px;white-space:pre-wrap;font-size:13px">${_vcEsc(c.concepto)}</div>`:''}`;
        }
      }catch(e){ console.warn('vercomp cheque', e); }
    }
    if(String(f.fac_leyenda||'').trim())
      det+=`<div style="white-space:pre-wrap;font-size:13px;line-height:1.5${det?';margin-top:8px':''}">${_vcEsc(String(f.fac_leyenda).trim())}</div>`;
    if(det) h+=`<div style="border:1px solid var(--b1);border-radius:8px;padding:8px 10px;margin-bottom:10px;background:var(--s2)">
        <div style="font-size:11px;font-weight:700;color:var(--t2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:5px">${tipo==='R'?'Cheque rechazado':'Detalle'}</div>${det}</div>`;
  }

  const linea=(l,v,b)=>`<div style="display:flex;justify-content:space-between;gap:20px;padding:2px 0;${b?'font-weight:700;font-size:15px;border-top:1px solid var(--b1);margin-top:3px;padding-top:5px':'font-size:13px;color:var(--t2)'}"><span>${l}</span><span style="font-family:var(--mono)">${mon} ${_vcFmt(v)}</span></div>`;
  h+=`<div style="display:flex;justify-content:flex-end;margin-bottom:10px"><div style="min-width:260px">
      ${(Number(f.fac_iva)||0)>0?linea('Subtotal neto',(Number(f.fac_sub)||0)-(Number(f.fac_iva)||0))+linea('IVA',f.fac_iva):linea('Subtotal',f.fac_sub)}
      ${(Number(f.fac_percib)||0)>0?linea('Percepciones',f.fac_percib):''}
      ${linea('TOTAL',f.fac_total,true)}
      <div style="display:flex;justify-content:space-between;gap:20px;padding:2px 0;font-size:13px;font-weight:700;color:${Math.abs(Number(f.fac_saldo)||0)>0.005?'var(--red)':'var(--grn)'}"><span>Saldo</span><span style="font-family:var(--mono)">${mon} ${_vcFmt(f.fac_saldo)}</span></div>
    </div></div>`;

  // Aplicaciones
  const ap=[];
  apl.forEach(a=>ap.push(['Aplicada a', a.comp_nro, a.importe, a.fecha]));
  aplA.forEach(a=>ap.push(['Nota de crédito', a.nc_nro, a.importe, a.fecha]));
  recIt.forEach(x=>{ const r=recs[x.recibo_id]; if(r && r.anulado) return;
    ap.push(['Recibo', r?`${r.empresa||''} ${r.talonario||''} ${String(r.numero||'')}`:'#'+x.recibo_id, x.abona_orig??x.abona, r?r.fecha:'' ]); });
  if(ap.length){
    h+=`<div style="font-weight:700;font-size:13px;color:var(--t2);margin:4px 0">Aplicaciones</div>
      <div style="border:1px solid var(--b1);border-radius:8px;overflow:hidden">`
      + ap.map(([t,n,imp,fe],i)=>`<div style="display:grid;grid-template-columns:120px minmax(0,1fr) 70px minmax(90px,auto);gap:8px;padding:4px 8px;font-size:12px;${i?'border-top:1px solid var(--b1)':''}">
          <span style="color:var(--t3)">${t}</span>
          <span style="font-family:var(--mono)">${(t!=='Recibo' && n)?`<a href="#" onclick="sgvVerComp('${_vcEsc(n).replace(/'/g,"\\'")}');return false" style="color:var(--acc)">${_vcEsc(n)}</a>`:_vcEsc(n)}</span>
          <span style="color:var(--t3)">${_vcFec(fe)}</span>
          <span style="text-align:right;font-family:var(--mono)">${_vcFmt(imp)}</span></div>`).join('')
      + `</div>`;
  }
  const obs=[f.fac_obs, f.fac_coment].filter(x=>String(x||'').trim());
  if(obs.length) h+=`<div style="margin-top:10px;font-size:12px;color:var(--t2);white-space:pre-wrap;border-left:3px solid var(--acc);padding-left:8px">${_vcEsc(obs.join('\n'))}</div>`;

  body.innerHTML=h;
  document.getElementById('vc-print').onclick=()=>sgvPrint({ titulo:`${tipoTxt} ${_vcEsc(nro.trim())}`, subtitulo:_vcEsc((f.fac_cli||'').trim()+' — '+(cli?cli.CLI_RAZON:'')), cuerpo:body.innerHTML });
}
function sgvVerCompCerrar(){ const ov=document.getElementById('ov-vercomp'); if(ov) ov.style.display='none';
  const box=document.getElementById('vc-box'); if(box) box.style.width='min(860px,100%)'; }   // la Utilidad la ensancha

// Link para usar en cualquier grilla: el número clickeable abre el comprobante.
// (Lo que va después de " · " —ej. "· Percep."— no es parte del número.)
function sgvCompLink(nro, texto){
  const n=String(nro||''); if(!n.trim()) return _vcEsc(texto??'');
  const real=n.split(' · ')[0];
  return `<a href="#" class="sgv-ver" data-nro="${_vcEsc(real)}" onclick="sgvVerComp(this.dataset.nro);return false" title="Ver el comprobante" style="color:inherit;text-decoration:none;border-bottom:1px dotted currentColor">${_vcEsc(texto??n)}</a>`;
}

// ── VER RECIBO (Ricardo, Dic 2026) ──
function sgvRecLink(id, texto){
  if(!id) return _vcEsc(texto||'');
  return `<a href="#" onclick="sgvVerRecibo(${Number(id)});return false" title="Ver el recibo" style="color:inherit;text-decoration:none;border-bottom:1px dotted currentColor">${_vcEsc(texto||'')}</a>`;
}
async function sgvVerRecibo(id){
  const ov=_vcVentana();
  ov.style.display='flex';
  const body=document.getElementById('vc-body');
  document.getElementById('vc-tit').textContent='Recibo';
  body.innerHTML='<div class="empty" style="margin:30px">Cargando…</div>';
  let d;
  try{ d=await apiGet('/recibo-ver/'+Number(id)); }
  catch(e){ body.innerHTML=`<div class="empty" style="margin:30px">No se pudo leer el recibo: ${_vcEsc(e.message||e)}</div>`; return; }
  const r=d&&d.recibo;
  if(!r){ body.innerHTML='<div class="empty" style="margin:30px">SIN MOVIMIENTOS</div>'; return; }
  const nro=`${r.empresa||''}${r.talonario||''} ${r.numero||''}`.trim();
  document.getElementById('vc-tit').textContent='Recibo '+nro;
  const dato=(l,v)=>`<div style="display:flex;gap:6px;min-width:0"><span style="color:var(--t3);width:82px;flex-shrink:0">${l}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600">${v}</span></div>`;
  const sim=m=>_vcMon((m||'P').trim());
  const tabla=(tit,cols,grid,filas)=>filas.length?`<div style="font-weight:700;font-size:13px;color:var(--t2);margin:10px 0 4px">${tit}</div>
    <div style="border:1px solid var(--b1);border-radius:8px;overflow:hidden">
      <div style="display:grid;grid-template-columns:${grid};gap:8px;padding:5px 8px;background:var(--s2);font-size:11px;font-weight:700;color:var(--t2)">${cols.map((c,i)=>`<span${i>=cols.length-1?' style="text-align:right"':''}>${c}</span>`).join('')}</div>
      ${filas.map(f=>`<div style="display:grid;grid-template-columns:${grid};gap:8px;padding:4px 8px;border-top:1px solid var(--b1);font-size:12px;align-items:center">${f}</div>`).join('')}
    </div>`:'';
  let h=`${r.anulado?'<div style="margin-bottom:8px"><span style="background:var(--red);color:#fff;font-weight:700;padding:1px 8px;border-radius:4px">ANULADO</span></div>':''}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:3px 18px;font-size:13px;margin-bottom:6px">
      ${dato('Cliente',_vcEsc((r.cliente||'').trim()+' — '+(d.razon||'')))}
      ${dato('Fecha',_vcFec(r.fecha))}
      ${(Number(r.cot_casio)||1)!==1?dato('Cotiz. Casio',_vcFmt(r.cot_casio)):''}
      ${(Number(r.cot_tressa)||1)!==1?dato('Cotiz. Tressa',_vcFmt(r.cot_tressa)):''}
      ${r.solo_contable?dato('Tipo','Sólo contable'):''}
      ${r.usuario?dato('Usuario',_vcEsc(r.usuario)):''}
    </div>`;
  // Aplicaciones
  h+=tabla('Aplicado a',['Comprobante','Moneda','Importe'],'minmax(0,1fr) 70px 120px',
    (d.items||[]).filter(i=>Math.abs(Number(i.abona_orig??i.abona)||0)>0.005).map(i=>{
      const ac=i.a_cuenta||String(i.comprobante||'').toUpperCase()==='A/CUENTA';
      const n=String(i.comprobante||'');
      return `<span style="font-family:var(--mono)">${ac?'A/Cuenta (sin aplicar)':sgvCompLink(n)}${i.percep?' · Percep.':''}</span>
        <span>${_vcEsc(sim(i.moneda))}</span><span style="text-align:right;font-family:var(--mono)">${_vcFmt(i.abona_orig??i.abona)}</span>`;
    }));
  // Pagos
  const RET={}; (d.retenciones||[]).forEach(x=>{ RET[(x.codigo||'').trim()]=x.detalle||''; });
  const TP={efectivo:'Efectivo',transferencia:'Transferencia',retencion:'Retención',cheques_varios:'Cheques varios',ajuste:'Ajuste'};
  const pagos=(d.pagos||[]).map(p=>{
    const t=TP[p.tipo]||p.tipo||'';
    const det=p.tipo==='retencion'?_vcEsc((p.ret_codigo||'')+(RET[(p.ret_codigo||'').trim()]?' — '+RET[(p.ret_codigo||'').trim()]:'')):(p.fecha?_vcFec(p.fecha):'');
    return `<span>${t}</span><span style="color:var(--t3)">${det}</span><span style="text-align:right;font-family:var(--mono)">${_vcFmt(p.importe)}</span>`;
  });
  h+=tabla('Pagos',['Medio','Detalle','Importe ($)'],'120px minmax(0,1fr) 120px',pagos);
  const EST={cartera:'En cartera',depositado:'Depositado',entregado:'Entregado',rechazado:'Rechazado'};
  h+=tabla('Cheques',['Número','Fecha','Tipo','Estado / destino','Importe ($)'],'90px 70px 90px minmax(0,1fr) 110px',
    (d.cheques||[]).map(c=>`<span style="font-family:var(--mono)">${_vcEsc(c.numero||'')}</span><span>${_vcFec(c.fecha)}</span>
      <span>${c.propio?'Propio':'Terceros'}${c.fisico?' · físico':' · e-cheq'}</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_vcEsc(EST[c.estado]||c.estado||'')}${c.fecha_salida?' '+_vcFec(c.fecha_salida):''}${c.observaciones?' — '+_vcEsc(c.observaciones):''}</span>
      <span style="text-align:right;font-family:var(--mono)">${_vcFmt(c.importe)}</span>`));
  const tot=(d.pagos||[]).filter(p=>p.tipo!=='ajuste').reduce((a,p)=>a+(Number(p.importe)||0),0)+(d.cheques||[]).reduce((a,c)=>a+(Number(c.importe)||0),0);
  h+=`<div style="display:flex;justify-content:flex-end;margin-top:10px;font-weight:700;font-size:15px;gap:20px"><span>TOTAL COBRADO</span><span style="font-family:var(--mono)">$ ${_vcFmt(tot)}</span></div>`;
  body.innerHTML=h;
  document.getElementById('vc-print').onclick=()=>sgvPrint({ titulo:'Recibo '+_vcEsc(nro), subtitulo:_vcEsc((r.cliente||'').trim()+' — '+(d.razon||'')), cuerpo:body.innerHTML });
}
