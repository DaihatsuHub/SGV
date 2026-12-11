/* ===========================================================================
   IMPORTAR TRANSFERENCIAS DEL MAIL  (Transferencias de Clientes) — Ricardo, Dic 2026
   1. Lista la bandeja de entrada de la casilla de la empresa (H/T).
   2. Se eligen los mails; el server los lee (texto + adjuntos PDF/imagen) y la
      IA arma la lista de transferencias. Cliente por CUIT o nombre; marca las
      repetidas.
   3. Se revisa / corrige y se confirma: cada una se graba con /transferencias/guardar.
   =========================================================================== */
let _tmMails=[], _tmFilas=[];
function _tmEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _tmFecha(f){ const d=f?new Date(f):null; return d&&!isNaN(d)?d.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'2-digit'})+' '+d.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'}):''; }
function _tmNum(v){ return Number(String(v||'').replace(/\s/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'))||0; }

function trfImportarMail(){
  if(typeof _tPuede==='function' && !_tPuede('alta')){ toast('Sin permiso para cargar transferencias','err'); return; }
  document.getElementById('tm-ov')?.remove();
  const ov=document.createElement('div'); ov.id='tm-ov'; ov.className='ov open';
  ov.innerHTML=`<div class="modal" style="width:min(1250px,96vw);max-height:92vh;display:flex;flex-direction:column">
    <div class="mhd"><span class="mtit">📥 Importar transferencias del mail</span><button class="mcls" onclick="document.getElementById('tm-ov').remove()">✕</button></div>
    <div id="tm-cuerpo" style="flex:1;overflow:auto;padding:12px 16px"></div>
    <div id="tm-pie" class="mft" style="display:flex;gap:8px;align-items:center"></div>
  </div>`;
  document.body.appendChild(ov);
  _tmPaso1();
}

// ── Paso 1: elegir mails ──
function _tmPaso1(){
  const c=document.getElementById('tm-cuerpo'), p=document.getElementById('tm-pie');
  c.innerHTML=`<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap">
      <label style="font-size:12px;color:var(--t2)">Casilla</label>
      <select class="fsel" id="tm-emp" onchange="_tmCargar()"><option value="H">Hatsu (H)</option><option value="T">Tressa (T)</option></select>
      <select class="fsel" id="tm-n" onchange="_tmCargar()"><option value="50">Últimos 50</option><option value="100">Últimos 100</option><option value="200">Últimos 200</option></select>
      <input class="finp" id="tm-q" placeholder="Buscar remitente o asunto…" style="flex:1;min-width:200px" oninput="_tmPintarMails()">
      <label style="font-size:12px;display:flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" id="tm-adj" onchange="_tmPintarMails()"> Sólo con adjuntos</label>
      <button class="btn" onclick="_tmCargar()">↻ Actualizar</button>
    </div><div id="tm-lista"><div class="empty">⏳ Leyendo la casilla…</div></div>`;
  p.innerHTML=`<span id="tm-sel-n" style="font-size:12px;color:var(--t2)"></span><div style="flex:1"></div>
    <button class="btn" onclick="document.getElementById('tm-ov').remove()">Cancelar</button>
    <button class="btn pri" onclick="_tmLeer()">🤖 Leer los elegidos</button>`;
  _tmCargar();
}
async function _tmCargar(){
  const L=document.getElementById('tm-lista'); if(!L) return;
  L.innerHTML='<div class="empty">⏳ Leyendo la casilla…</div>';
  try{
    const r=await apiGet('/mail/bandeja?empresa='+document.getElementById('tm-emp').value+'&n='+document.getElementById('tm-n').value);
    if(!r.ok) throw new Error(r.error||'Error');
    _tmMails=(r.mails||[]).map(m=>({...m,_sel:false}));
    _tmPintarMails();
  }catch(e){ L.innerHTML='<div class="empty" style="color:var(--red)">⚠️ '+_tmEsc(e.message)+'</div>'; }
}
function _tmPintarMails(){
  const L=document.getElementById('tm-lista'); if(!L) return;
  const q=(document.getElementById('tm-q')?.value||'').toLowerCase(), soloAdj=document.getElementById('tm-adj')?.checked;
  const vis=_tmMails.filter(m=>(!q||(m.de+' '+m.deMail+' '+m.asunto).toLowerCase().includes(q))&&(!soloAdj||m.adjuntos>0));
  const G='grid-template-columns:30px 120px minmax(180px,1fr) minmax(240px,2fr) 70px;display:grid;gap:8px;align-items:center;padding:5px 8px';
  L.innerHTML=`<div style="${G};font-size:11px;color:var(--t2);background:var(--s2);border-bottom:1px solid var(--b1)"><span></span><span>Fecha</span><span>De</span><span>Asunto</span><span style="text-align:center">Adjuntos</span></div>`
    + (vis.length?vis.map(m=>`<label style="${G};font-size:12.5px;border-bottom:1px solid var(--b1);cursor:pointer;${m.leido?'':'font-weight:700'}">
        <input type="checkbox" ${m._sel?'checked':''} onchange="_tmMails.find(x=>x.uid===${m.uid})._sel=this.checked;_tmSelN()">
        <span style="color:var(--t2)">${_tmFecha(m.fecha)}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${_tmEsc(m.deMail)}">${_tmEsc(m.de)}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_tmEsc(m.asunto)}</span>
        <span style="text-align:center">${m.adjuntos?'📎 '+m.adjuntos:''}</span></label>`).join('')
      :'<div class="empty">Sin mails</div>');
  _tmSelN();
}
function _tmSelN(){ const n=_tmMails.filter(m=>m._sel).length; const e=document.getElementById('tm-sel-n'); if(e) e.textContent=n?n+' mail(s) elegido(s) (máx. 20)':''; }

async function _tmLeer(){
  const uids=_tmMails.filter(m=>m._sel).map(m=>m.uid);
  if(!uids.length){ toast('Elegí al menos un mail','err'); return; }
  if(uids.length>20){ toast('Máximo 20 mails por vez','err'); return; }
  const emp=document.getElementById('tm-emp').value;
  const c=document.getElementById('tm-cuerpo');
  c.innerHTML='<div class="empty" style="margin-top:40px">🤖 Leyendo los mails y sus comprobantes… (puede tardar un poco)</div>';
  document.getElementById('tm-pie').innerHTML='';
  try{
    const r=await apiPost('/mail/transferencias',{ empresa:emp, uids });
    if(!r.ok) throw new Error(r.error||'Error');
    _tmFilas=(r.filas||[]).map(f=>({...f,_on:!f.repetida}));
    _tmPaso2();
  }catch(e){
    c.innerHTML='<div class="empty" style="margin-top:40px;color:var(--red)">⚠️ '+_tmEsc(e.message)+'</div>';
    document.getElementById('tm-pie').innerHTML='<div style="flex:1"></div><button class="btn" onclick="_tmPaso1()">← Volver</button>';
  }
}

// ── Paso 2: revisar y confirmar ──
function _tmPaso2(){
  const c=document.getElementById('tm-cuerpo'), p=document.getElementById('tm-pie');
  if(!_tmFilas.length){
    c.innerHTML='<div class="empty" style="margin-top:40px">No se encontraron transferencias en esos mails</div>';
    p.innerHTML='<div style="flex:1"></div><button class="btn" onclick="_tmPaso1()">← Volver</button>'; return;
  }
  const dl=(CLIS||[]).map(x=>`<option value="${_tmEsc(String(x.CLI_CODIGO||'').trim())} — ${_tmEsc(x.CLI_RAZON||'')}">`).join('');
  const G='display:grid;grid-template-columns:44px 128px 120px minmax(150px,1fr) minmax(200px,1.3fr) minmax(170px,1fr) 110px 110px;gap:6px;align-items:center;padding:5px 8px';
  c.innerHTML=`<datalist id="tm-cli-dl">${dl}</datalist>
    <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;font-size:12px">
      <span style="color:var(--t2)">Cuenta para las que no la tienen:</span>
      <select class="fsel" id="tm-cta-def" onchange="_tmCtaDef(this.value)">${typeof _tCtaOpts==='function'?_tCtaOpts(''):''}</select>
      <span style="color:var(--t3)">· La llave elige cuáles se cargan. Las repetidas vienen apagadas.</span>
    </div>
    <div style="${G};font-size:11px;color:var(--t2);background:var(--s2);border-bottom:1px solid var(--b1)">
      <span>Cargar</span><span>Fecha</span><span style="text-align:right">Importe</span><span>Depositante</span><span>Cliente</span><span>Cuenta</span><span>Banco origen</span><span>Operación</span></div>
    ${_tmFilas.map((f,i)=>`<div style="${G};font-size:12px;border-bottom:1px solid var(--b1);${f.repetida?'background:rgba(245,158,11,.10)':''}" title="${_tmEsc('Mail: '+f.de+' · '+f.mail)}">
      <label class="tm-sw"><input type="checkbox" ${f._on?'checked':''} onchange="_tmFilas[${i}]._on=this.checked;_tmCuenta()"><span></span></label>
      <input class="finp" type="date" value="${_tmEsc(f.fecha)}" onchange="_tmFilas[${i}].fecha=this.value" style="padding:3px 5px">
      <input class="finp" value="${_tmEsc(String(f.importe).replace('.',','))}" onchange="_tmFilas[${i}].importe=_tmNum(this.value);_tmCuenta()" style="text-align:right;padding:3px 5px">
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${_tmEsc(f.depositante+(f.cuit?' · CUIT '+f.cuit:''))}">${_tmEsc(f.depositante)}${f.cuit?`<br><span style="color:var(--t3);font-size:10.5px">CUIT ${_tmEsc(f.cuit)}</span>`:''}${f.repetida?'<br><b style="color:#b45309;font-size:10.5px">⚠ ya estaría cargada</b>':''}</span>
      <div><input class="finp" list="tm-cli-dl" value="${f.cliente?_tmEsc(f.cliente+' — '+f.cliRazon):''}" placeholder="(sin definir)" onchange="_tmCli(${i},this)" style="width:100%;padding:3px 5px">
        ${f.clienteComo?`<span style="color:var(--t3);font-size:10.5px">por ${_tmEsc(f.clienteComo)}</span>`:''}</div>
      <select class="fsel tm-cta" data-i="${i}" onchange="_tmFilas[${i}].cuenta=this.value" style="padding:3px 5px;width:100%">${typeof _tCtaOpts==='function'?_tCtaOpts(f.cuenta):''}</select>
      <input class="finp" value="${_tmEsc(f.bancoOrigen)}" onchange="_tmFilas[${i}].bancoOrigen=this.value" style="padding:3px 5px">
      <input class="finp" value="${_tmEsc(f.operacion)}" onchange="_tmFilas[${i}].operacion=this.value" style="padding:3px 5px">
    </div>`).join('')}
    <style>.tm-sw{position:relative;display:inline-block;width:36px;height:20px;cursor:pointer}.tm-sw input{opacity:0;width:0;height:0}
      .tm-sw span{position:absolute;inset:0;background:#bbb;border-radius:20px;transition:.15s}
      .tm-sw span:before{content:"";position:absolute;width:16px;height:16px;left:2px;top:2px;background:#fff;border-radius:50%;transition:.15s}
      .tm-sw input:checked+span{background:#0e7c4a}.tm-sw input:checked+span:before{transform:translateX(16px)}</style>`;
  p.innerHTML=`<span id="tm-tot" style="font-size:12.5px"></span><div style="flex:1"></div>
    <button class="btn" onclick="_tmPaso1()">← Volver a los mails</button>
    <button class="btn pri" id="tm-ok" onclick="_tmConfirmar()">✔ Cargar las elegidas</button>`;
  _tmCuenta();
}
function _tmCli(i, inp){
  const cod=(typeof _tCliCod==='function')?_tCliCod(inp.value):inp.value.split(' — ')[0].trim();
  if(cod===null){ toast('Ese cliente no existe','err'); inp.focus(); return; }
  _tmFilas[i].cliente=cod||''; _tmFilas[i].clienteComo='';
}
function _tmCtaDef(v){
  _tmFilas.forEach((f,i)=>{ if(!f.cuenta){ f.cuenta=v; const s=document.querySelector(`.tm-cta[data-i="${i}"]`); if(s) s.value=v; } });
}
function _tmCuenta(){
  const on=_tmFilas.filter(f=>f._on), t=on.reduce((s,f)=>s+(Number(f.importe)||0),0);
  const e=document.getElementById('tm-tot');
  if(e) e.innerHTML=`<b>${on.length}</b> de ${_tmFilas.length} para cargar · Total <b>$ ${t.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2})}</b>`;
}
async function _tmConfirmar(){
  const on=_tmFilas.filter(f=>f._on);
  if(!on.length){ toast('No hay ninguna elegida','err'); return; }
  const falta=on.filter(f=>!f.cuenta||!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha||'')||!(Number(f.importe)>0));
  if(falta.length){ toast(`Revisá ${falta.length} renglón(es): falta la cuenta, la fecha o el importe`,'err'); return; }
  const btn=document.getElementById('tm-ok'); if(btn){ btn.disabled=true; btn.textContent='⏳ Cargando…'; }
  let ok=0; const errs=[];
  for(const f of on){
    try{
      const r=await apiPost('/transferencias/guardar',{ fecha:f.fecha, importe:Number(f.importe), cuenta:f.cuenta, cliente:f.cliente||'',
        depositante:f.depositante||'', origen:f.bancoOrigen||'', descripcion:(f.operacion?'Op. '+f.operacion:'')+(f.cuit?(f.operacion?' · ':'')+'CUIT '+f.cuit:'') });
      if(r&&r.ok) ok++; else errs.push((f.depositante||f.importe)+': '+((r&&r.error)||'error'));
    }catch(e){ errs.push((f.depositante||f.importe)+': '+e.message); }
  }
  document.getElementById('tm-ov')?.remove();
  if(typeof trfConsultar==='function') await trfConsultar();
  if(typeof sgvAviso==='function') sgvAviso({ titulo:'Importar transferencias', tipo:errs.length?'adv':'ok',
    texto:`Se cargaron ${ok} transferencia(s).`+(errs.length?`\n\nNo se pudieron cargar:\n${errs.join('\n')}`:'') });
  else toast(`Se cargaron ${ok} transferencia(s)`+(errs.length?` · ${errs.length} con error`:''),errs.length?'err':'scs');
}
