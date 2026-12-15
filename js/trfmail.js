/* ===========================================================================
   IMPORTAR TRANSFERENCIAS DEL MAIL  (Transferencias de Clientes) — Ricardo, Dic 2026
   1. Lista la bandeja de entrada de la casilla de la empresa (H/T).
   2. Se eligen los mails; el server los lee (texto + adjuntos PDF/imagen) y la
      IA arma la lista de transferencias. Cliente por CUIT o nombre; marca las
      repetidas.
   3. Se revisa / corrige y se confirma: cada una se graba con /transferencias/guardar.
   =========================================================================== */
let _tmAdj=[], _tmNotas='', _tmSinTrf=[], _tmManual=[];
// Qué adjuntos se leyeron y cuáles no (para saber por qué falta alguno)
// Adjuntos de los que la IA no sacó ninguna transferencia, con su explicación
function _tmSinHtml(){
  if(!_tmSinTrf.length) return '';
  return `<details style="font-size:11.5px;color:var(--t2);margin-bottom:8px"><summary style="cursor:pointer;color:#b45309">${_tmSinTrf.length} adjunto(s) sin transferencia — ver por qué</summary>
    <div style="padding:4px 0 0 14px">${_tmSinTrf.map(x=>`• <b>${_tmEsc(x.nombre)}</b>${x.nota?': '+_tmEsc(x.nota):''}`).join('<br>')}</div></details>`;
}
function _tmAdjHtml(){
  // Sólo se avisa si algún adjunto NO se pudo leer (Ricardo, Dic 2026)
  const no=_tmAdj.filter(a=>!a.usado && !a.ignorar);   // planillas / no comprobantes: se ignoran sin avisar
  return no.length?`<div style="font-size:11.5px;color:#b45309;margin-bottom:8px">📎 No se leyeron: ${no.map(a=>_tmEsc(a.nombre)+' ('+_tmEsc(a.motivo||'')+')').join(', ')}</div>`:'';
}
let _tmMails=[], _tmFilas=[], _tmDestino='trf';   // 'recibo' = van a las transferencias del recibo en curso
function _tmEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _tmFecha(f){ const d=f?new Date(f):null; return d&&!isNaN(d)?d.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'2-digit'})+' '+d.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'}):''; }
function _tmNum(v){ return Number(String(v||'').replace(/\s/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'))||0; }

function trfImportarMail(destino){
  _tmDestino = destino==='recibo' ? 'recibo' : 'trf';
  if(_tmDestino==='trf' && typeof _tPuede==='function' && !_tPuede('alta')){ toast('Sin permiso para cargar transferencias','err'); return; }
  document.getElementById('tm-ov')?.remove();
  const ov=document.createElement('div'); ov.id='tm-ov'; ov.className='ov open';
  ov.innerHTML=`<div class="modal" style="width:min(1250px,96vw);max-height:92vh;display:flex;flex-direction:column">
    <div class="mhd"><span class="mtit">📥 Importar transferencias del mail</span><button class="mcls" onclick="document.getElementById('tm-ov').remove()">✕</button></div>
    <div id="tm-cuerpo" style="flex:1;overflow:auto;padding:12px 16px"></div>
    <div id="tm-pie" class="mft" style="display:flex;gap:8px;align-items:center"></div>
  </div>`;
  ov.style.zIndex='3000';
  document.body.appendChild(ov);
  _tmPaso1();
  // En un recibo se abre la casilla de la empresa del recibo
  if(_tmDestino==='recibo' && typeof _reciHdr!=='undefined' && _reciHdr?.empresa==='T'){ const e=document.getElementById('tm-emp'); if(e){ e.value='T'; _tmCargar(); } }
}

// ── Paso 1: elegir mails ──
function _tmPaso1(){
  const c=document.getElementById('tm-cuerpo'), p=document.getElementById('tm-pie');
  c.innerHTML=`<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap">
      <label style="font-size:12px;color:var(--t2)">Casilla</label>
      <select class="fsel" id="tm-emp" onchange="_tmCargar()" style="min-width:220px"><option value="H">Hatsu (casilla de la empresa)</option><option value="T">Tressa (casilla de la empresa)</option></select>
      <select class="fsel" id="tm-n" onchange="_tmCargar()"><option value="50">Últimos 50</option><option value="100">Últimos 100</option><option value="200">Últimos 200</option></select>
      <input class="finp" id="tm-q" placeholder="Buscar remitente o asunto…" style="flex:1;min-width:200px" oninput="_tmPintarMails()">
      <label style="font-size:12px;display:flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" id="tm-adj" onchange="_tmPintarMails()"> Sólo con adjuntos</label>
      <button class="btn" onclick="_tmCargar()">↻ Actualizar</button>
    </div><div id="tm-lista"><div class="empty">⏳ Leyendo la casilla…</div></div>`;
  p.innerHTML=`<span id="tm-sel-n" style="font-size:12px;color:var(--t2)"></span><div style="flex:1"></div>
    <button class="btn" onclick="document.getElementById('tm-ov').remove()">Cancelar</button>
    <button class="btn pri" onclick="_tmLeer()">🤖 Leer los elegidos</button>`;
  if(typeof sgvCasillasOpts==='function') sgvCasillasOpts('tm-emp').then(()=>_tmCargar()); else _tmCargar();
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

// Se lee DE A UN ADJUNTO por vez (el texto del mail cuenta como una parte), así
// se ve el avance: "Adjunto 3 de 12 · 2 transferencias" (Ricardo, Dic 2026)
async function _tmLeer(){
  const uids=_tmMails.filter(m=>m._sel).map(m=>m.uid);
  if(!uids.length){ toast('Elegí al menos un mail','err'); return; }
  if(uids.length>20){ toast('Máximo 20 mails por vez','err'); return; }
  const emp=document.getElementById('tm-emp').value;
  const c=document.getElementById('tm-cuerpo');
  document.getElementById('tm-pie').innerHTML='';
  _tmFilas=[]; _tmAdj=[]; _tmSinTrf=[]; _tmManual=[]; const notas=[], errores=[];
  c.innerHTML='<div class="empty" style="margin-top:50px">📎 Abriendo los mails…</div>';
  // 1. Qué partes tiene cada mail
  let tareas=[];
  try{
    const r=await apiPost('/mail/piezas',{ empresa:emp, uids });
    if(!r.ok) throw new Error(r.error||'Error');
    for(const m of (r.mails||[])){
      if(m.error){ errores.push((m.asunto||'mail '+m.uid)+': '+m.error); continue; }
      (m.adjuntos||[]).forEach(a=>_tmAdj.push(a));
      m.piezas.forEach((nom,k)=>tareas.push({ uid:m.uid, pieza:k, nombre:nom }));
    }
  }catch(e){
    c.innerHTML='<div class="empty" style="margin-top:40px;color:var(--red)">⚠️ '+_tmEsc(e.message)+'</div>';
    document.getElementById('tm-pie').innerHTML='<div style="flex:1"></div><button class="btn" onclick="_tmPaso1()">← Volver</button>'; return;
  }
  const N=tareas.length;
  const pinta=(k,nom)=>{
    const pct=N?Math.round(k/N*100):100;
    c.innerHTML=`<div style="max-width:560px;margin:50px auto;text-align:center">
      <div style="font-size:15px;font-weight:700;margin-bottom:6px">🤖 Leyendo los comprobantes</div>
      <div style="font-size:13px;color:var(--t2);margin-bottom:4px">Leídos <b>${k}</b> de <b>${N}</b> · <b>${_tmFilas.length}</b> transferencia(s) encontrada(s)</div>
      <div style="font-size:11.5px;color:var(--t3);margin-bottom:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_tmEsc(nom||'')}</div>
      <div style="height:12px;background:var(--s2);border-radius:6px;overflow:hidden;border:1px solid var(--b1)">
        <div style="height:100%;width:${pct}%;background:var(--acc,#1a56db);transition:width .3s"></div></div>
      <div style="font-size:11.5px;color:var(--t3);margin-top:6px">${pct}%</div></div>`;
  };
  // 2. Cada parte por separado, DE A 4 A LA VEZ (cada lectura tarda unos segundos)
  let hechas=0, sig=0;
  const una=async()=>{
    while(sig<N){
      const t=tareas[sig++];
      try{
        let r;
        try{ r=await apiPost('/mail/transferencias',{ empresa:emp, uid:t.uid, pieza:t.pieza }); }
        catch(e1){ await new Promise(z=>setTimeout(z,1500)); r=await apiPost('/mail/transferencias',{ empresa:emp, uid:t.uid, pieza:t.pieza }); }   // un reintento si se cortó
        if(!r.ok) throw new Error(r.error||'Error');
        const esCuerpo=/^(texto del mail|mail reenviado)/.test(t.nombre);
        // Cada comprobante (foto / PDF) se revisa uno por uno con lo que se detectó
        const item = r.adj ? { id:'it'+t.uid+'_'+t.pieza, uid:t.uid, nombre:t.nombre, adj:r.adj, nota:r.notas||'', ocr:r.ocr||'', _ord:tareas.indexOf(t) } : null;
        // Se frena SÓLO en los que no se leyeron bien (falta fecha o importe) — Ricardo, Dic 2026
        const incompleto = !(r.filas||[]).length || (r.filas||[]).some(f=>f.dudoso || !f.fecha || !(Number(f.importe)>0));
        if(item && incompleto) _tmManual.push(item);
        else if(!(r.filas||[]).length && !esCuerpo) _tmSinTrf.push({ nombre:t.nombre, nota:r.notas||'' });
        for(const f of (r.filas||[])){
          if(item){ f._adj=r.adj; f._item=item.id; }
          // (Ya NO se descartan iguales: el mismo día hay varias transferencias por el
          //  mismo importe de distintas personas — Ricardo, Dic 2026)
          _tmFilas.push({...f,_on:!f.repetida, _ord:tareas.indexOf(t), _cuerpo:/^(texto del mail|mail reenviado)/.test(t.nombre)});
        }
      }catch(e){ errores.push(t.nombre+': '+e.message); }
      hechas++; _tmProg.hechas=hechas;
      // Si apareció uno para completar y no hay otro en pantalla, se muestra; si no, avanza la barra
      if(_tmEsperando===null) _tmProgPie(); else if(_tmEsperando<_tmManual.length) _tmManualVer(_tmEsperando); else pinta(hechas, t.nombre);
    }
  };
  // Se lee EN SEGUNDO PLANO y se va mostrando cada comprobante apenas está
  // leído: mientras revisás uno, se leen los siguientes (Ricardo, Dic 2026)
  _tmPinta=pinta;
  pinta(0, tareas[0]?.nombre);
  _tmLeyendo=true; _tmEsperando=0; _tmProg={ hechas:0, N };
  await Promise.all([una(),una(),una(),una()]);
  _tmLeyendo=false;
  // Cuerpo vs adjuntos del MISMO mail: si el importe está en un comprobante adjunto,
  // se queda el del adjunto (trae la fecha del comprobante) — Ricardo, Dic 2026
  _tmFilas=_tmFilas.filter(f=>!(f._cuerpo && _tmFilas.some(x=>!x._cuerpo && x.uid===f.uid && Math.abs((x.importe||0)-(f.importe||0))<0.01)));
  // (sin redibujar: si estabas revisando un comprobante, sigue en pantalla)
  _tmNotas=[...notas, ...errores.map(e=>'⚠ '+e)].join(' · ');
  // Si estaba esperando el siguiente (o no hubo comprobantes), sigue solo
  // Los comprobantes que no dieron nada entran igual a la lista, vacíos, para completar
  _tmManual.forEach(m=>{ if(!_tmFilas.some(f=>f._item===m.id)) _tmFilas.push({ uid:m.uid, fecha:'', importe:0, de:'', mail:m.nombre, _on:true, _ord:m._ord, _adj:m.adj, _item:m.id }); });
  _tmFilas.sort((x,y)=>(x._ord||0)-(y._ord||0));
  if(_tmEsperando!==null){ if(_tmEsperando<_tmManual.length) _tmManualVer(_tmEsperando); else _tmPaso2(); }
  else _tmProgPie();
}
let _tmLeyendo=false, _tmEsperando=null, _tmProg={hechas:0,N:0}, _tmPinta=null;
function _tmProgPie(){
  const e=document.getElementById('tm-prog'); if(!e) return;
  e.innerHTML=_tmLeyendo?`⏳ Leyendo… ${_tmProg.hechas} de ${_tmProg.N}`:`✔ Lectura terminada (${_tmProg.N})`;
}

// ── Comprobantes que no se pudieron leer: se muestran de a uno y se pide
//    fecha e importe a quien carga (Ricardo, Dic 2026) ──
function _tmAdjUrl(adj){
  const bin=atob(adj.data), u=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([u],{type:adj.tipo}));
}
function _tmVisor(adj){
  const url=_tmAdjUrl(adj);
  return /pdf/.test(adj.tipo)
    ? `<iframe src="${url}" style="width:100%;height:100%;border:0;background:#fff"></iframe>`
    : `<img src="${url}" style="width:100%;height:100%;object-fit:contain;display:block" title="Clic para ver en tamaño real" onclick="this.style.objectFit=this.style.objectFit==='contain'?'none':'contain'">`;
}
// Revisión UNO POR UNO de cada comprobante: la imagen y lo que se detectó
// (fecha e importe), editable; Continuar pasa al siguiente (Ricardo, Dic 2026)
function _tmManualVer(k){
  const c=document.getElementById('tm-cuerpo'), p=document.getElementById('tm-pie');
  if(k<0) k=0;
  if(k>=_tmManual.length){
    if(_tmLeyendo){ _tmEsperando=k; _tmPinta&&_tmPinta(_tmProg.hechas,''); p.innerHTML=''; return; }
    _tmEsperando=null; _tmPaso2(); return;
  }
  _tmEsperando=null;
  const m=_tmManual[k];
  let fs=_tmFilas.filter(f=>f._item===m.id);
  const sug=_tmManualFecha();
  if(!fs.length) fs=[{ fecha:'', importe:'' }];
  const leido=_tmFilas.some(f=>f._item===m.id);
  c.innerHTML=`<div style="display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:16px;height:min(68vh,720px)">
      <div style="background:#222;border-radius:6px;overflow:auto;min-height:0;height:100%">${_tmVisor(m.adj)}</div>
      <div style="display:flex;flex-direction:column;gap:9px">
        <div style="font-size:14px;font-weight:700">Para completar: ${k+1} de ${_tmManual.length}${_tmLeyendo?' (sigue leyendo…)':''}</div>
        <div style="font-size:12px;color:${leido?'var(--t2)':'#b45309'}">${leido?(fs.some(f=>f.dudoso)?'Las lecturas no coincidieron: confirmá el importe mirando la imagen.':'No se leyó completo: completá lo que falta mirando la imagen.'):'No se pudo leer: cargá los datos mirando la imagen.'}</div>
        ${fs.map((f,n)=>`<div style="border:1px solid var(--b1);border-radius:6px;padding:8px;display:flex;flex-direction:column;gap:6px">
          <label style="font-size:12px;color:var(--t2)">Fecha del movimiento</label>
          <input class="finp tm-r-fec" type="date" value="${_tmEsc(f.fecha||sug)}" style="${f.fecha?'':'outline:2px solid #f59e0b'}">
          <label style="font-size:12px;color:var(--t2)">Importe</label>
          <input class="finp tm-r-imp" value="${f.importe?_tmEsc(Number(f.importe).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2})):''}" placeholder="0,00"
            style="text-align:right;font-weight:700;font-size:15px" onkeydown="if(event.key==='Enter'){event.preventDefault();_tmManualOk(${k})}">
        </div>`).join('')}
        <button class="btn pri" onclick="_tmManualOk(${k})">✔ Continuar</button>
        <button class="btn" onclick="_tmManualNo(${k})">No es una transferencia</button>
        ${m.ocr?`<details style="font-size:11px"><summary style="cursor:pointer;color:var(--t2)">🔍 Ver qué leyó el sistema</summary>
          <textarea readonly style="width:100%;height:150px;font-size:10.5px;font-family:var(--mono);margin-top:4px">${_tmEsc(m.ocr)}</textarea>
          <button class="btn" style="padding:2px 8px;font-size:11px" onclick="navigator.clipboard.writeText(this.previousElementSibling.value);toast('Copiado','scs')">📋 Copiar</button></details>`:''}
        <div style="flex:1"></div>
        <div style="display:flex;gap:6px">
          <button class="btn" style="flex:1" ${k?'':'disabled'} onclick="_tmManualVer(${k-1})">← Anterior</button>
          ${_tmLeyendo?'':`<button class="btn" style="flex:1" onclick="_tmPaso2()" title="Ver la lista con todo lo leído">Ir a la lista</button>`}
        </div>
      </div></div>`;
  p.innerHTML=`<span style="font-size:12px;color:var(--t2)">${_tmFilas.length} transferencia(s) hasta ahora · <span id="tm-prog"></span></span><div style="flex:1"></div>`;
  _tmProgPie();
  setTimeout(()=>{ const e=document.querySelector('.tm-r-imp'); if(e){ e.focus(); e.select(); } },50);
}
// Fecha sugerida: la que más se repite entre las que sí se leyeron
function _tmManualFecha(){
  const c={}; _tmFilas.forEach(f=>{ if(f.fecha) c[f.fecha]=(c[f.fecha]||0)+1; });
  return Object.keys(c).sort((a,b)=>c[b]-c[a])[0]||'';
}
function _tmManualOk(k){
  const m=_tmManual[k];
  const F=[...document.querySelectorAll('.tm-r-fec')].map(e=>e.value), I=[...document.querySelectorAll('.tm-r-imp')].map(e=>_tmNum(e.value));
  for(let n=0;n<F.length;n++){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(F[n])){ toast('Falta la fecha','err'); return; }
    if(!(I[n]>0)){ toast('Falta el importe','err'); document.querySelectorAll('.tm-r-imp')[n].focus(); return; }
  }
  const viejas=_tmFilas.filter(f=>f._item===m.id);
  _tmFilas=_tmFilas.filter(f=>f._item!==m.id);
  F.forEach((fec,n)=>{
    const v=viejas[n]||{ uid:m.uid, de:'', mail:m.nombre, _on:true, _ord:m._ord, _adj:m.adj, _item:m.id, _manual:true };
    _tmFilas.push({ ...v, fecha:fec, importe:Math.round(I[n]*100)/100, _rev:true });
  });
  _tmFilas.sort((x,y)=>(x._ord||0)-(y._ord||0));
  _tmManualVer(k+1);
}
function _tmManualNo(k){
  const m=_tmManual[k];
  _tmFilas=_tmFilas.filter(f=>f._item!==m.id);
  _tmManualVer(k+1);
}
function _tmVerAdj(i){
  const f=_tmFilas[i]; if(!f||!f._adj) return;
  const ov=document.createElement('div'); ov.className='ov open'; ov.style.zIndex='3100';
  ov.onclick=e=>{ if(e.target===ov) ov.remove(); };
  ov.innerHTML=`<div class="modal" style="width:min(900px,94vw);height:88vh;display:flex;flex-direction:column">
    <div class="mhd"><span class="mtit">🖼 ${_tmEsc(f._adj.nombre||'Comprobante')}</span><button class="mcls" onclick="this.closest('.ov').remove()">✕</button></div>
    <div style="flex:1;background:#222;overflow:auto;min-height:0">${_tmVisor(f._adj)}</div></div>`;
  document.body.appendChild(ov);
}

// ── Paso 2: revisar y confirmar ──
// Por ahora sólo FECHA e IMPORTE (Ricardo, Dic 2026); la cuenta, una para todas.
function _tmPaso2(){
  const c=document.getElementById('tm-cuerpo'), p=document.getElementById('tm-pie');
  _tmFilas=_tmFilas.filter(f=>!(f._cuerpo && _tmFilas.some(x=>!x._cuerpo && x.uid===f.uid && Math.abs((x.importe||0)-(f.importe||0))<0.01)));
  if(!_tmFilas.length){
    c.innerHTML=_tmAdjHtml()+_tmSinHtml()+'<div class="empty" style="margin-top:40px">No se encontraron transferencias en esos mails'
      +(_tmNotas?'<div style="margin-top:10px;font-size:12px;color:var(--t2)">La IA dice: '+_tmEsc(_tmNotas)+'</div>':'')+'</div>';
    p.innerHTML='<div style="flex:1"></div><button class="btn" onclick="_tmPaso1()">← Volver</button>'; return;
  }
  const G='display:grid;grid-template-columns:50px 140px 150px minmax(200px,1fr);gap:8px;align-items:center;padding:5px 8px';
  c.innerHTML=_tmAdjHtml()+_tmSinHtml()+(_tmNotas?`<div style="font-size:11.5px;color:#b45309;margin-bottom:8px">${_tmEsc(_tmNotas)}</div>`:'')+`<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;font-size:12.5px">
      ${_tmDestino==='trf'?`<span>Cuenta bancaria:</span>
      <select class="fsel" id="tm-cta" style="min-width:280px">${typeof _tCtaOpts==='function'?_tCtaOpts(''):''}</select>`:''}
      <span style="color:var(--t3)">La llave elige cuáles se ${_tmDestino==='recibo'?'agregan al recibo':'cargan'}. Las que parecen repetidas vienen apagadas.</span>
    </div>
    <div style="max-width:720px">
    <div style="${G};font-size:11px;color:var(--t2);background:var(--s2);border-bottom:1px solid var(--b1)">
      <span>Cargar</span><span>Fecha</span><span style="text-align:right">Importe</span><span>Mail</span></div>
    ${_tmFilas.map((f,i)=>`<div style="${G};font-size:12.5px;border-bottom:1px solid var(--b1);${f.repetida?'background:rgba(245,158,11,.10)':''}">
      <label class="tm-sw"><input type="checkbox" ${f._on?'checked':''} onchange="_tmFilas[${i}]._on=this.checked;_tmCuenta()"><span></span></label>
      <input class="finp" type="date" value="${_tmEsc(f.fecha)}" onchange="_tmFilas[${i}].fecha=this.value;this.style.background=this.value?'':'#fecaca';_tmCuenta()" style="padding:3px 5px;${f.fecha?'':'background:#fecaca'}" title="${f.fecha?'Fecha del comprobante':'No se detectó: completala (🖼 para ver el comprobante)'}">
      <input class="finp" value="${f.importe>0?_tmEsc(Number(f.importe).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2})):''}" placeholder="falta" onchange="_tmFilas[${i}].importe=_tmNum(this.value);this.style.background=_tmFilas[${i}].importe>0?'':'#fecaca';_tmCuenta()" style="text-align:right;padding:3px 5px;font-weight:700;${f.importe>0?'':'background:#fecaca'}" title="${f.importe>0?'':'No se detectó: completalo (🖼 para ver el comprobante)'}">
      <span style="color:var(--t2);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${_tmEsc(f.de+' · '+f.mail)}">${f._adj?`<button class="btn" style="padding:0 6px;font-size:11px;margin-right:6px" onclick="_tmVerAdj(${i})" title="Ver el comprobante">🖼</button>`:''}${f._manual?'<b>✍ a mano</b> · ':(f._rev?'✔ revisado · ':'')}${_tmEsc(f.de||f.mail||'')}${f.repetida?' · <b style="color:#b45309">⚠ ya estaría cargada</b>':''}</span>
    </div>`).join('')}
    </div>
    <style>.tm-sw{position:relative;display:inline-block;width:36px;height:20px;cursor:pointer}.tm-sw input{opacity:0;width:0;height:0}
      .tm-sw span{position:absolute;inset:0;background:#bbb;border-radius:20px;transition:.15s}
      .tm-sw span:before{content:"";position:absolute;width:16px;height:16px;left:2px;top:2px;background:#fff;border-radius:50%;transition:.15s}
      .tm-sw input:checked+span{background:#0e7c4a}.tm-sw input:checked+span:before{transform:translateX(16px)}</style>`;
  p.innerHTML=`<span id="tm-tot" style="font-size:12.5px"></span><div style="flex:1"></div>
 <button class="btn" onclick="_tmPaso1()">← Volver a los mails</button>
    ${_tmManual.length?`<button class="btn" onclick="_tmManualVer(0)">🖼 Volver a ver los que se completaron a mano</button>`:''}
    <button class="btn pri" id="tm-ok" onclick="_tmConfirmar()">✔ ${_tmDestino==='recibo'?'Agregar al recibo':'Cargar las elegidas'}</button>`;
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
  const falta=on.filter(f=>!f.fecha||!(Number(f.importe)>0)).length;
  if(e) e.innerHTML=`<b>${on.length}</b> de ${_tmFilas.length} para cargar · Total <b>$ ${t.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2})}</b>`
    +(falta?` · <b style="color:#c0392b">⚠ ${falta} sin fecha o importe</b>`:' · <span style="color:#0e7c4a">✔ todo completo</span>');
}
async function _tmConfirmar(){
  const on=_tmFilas.filter(f=>f._on);
  if(!on.length){ toast('No hay ninguna elegida','err'); return; }
  // RECIBO: se agregan a sus transferencias (fecha + importe) y se sigue con el recibo
  if(_tmDestino==='recibo'){
    const falta=on.filter(f=>!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha||'')||!(Number(f.importe)>0));
    if(falta.length){ toast(`Revisá ${falta.length} renglón(es): falta la fecha o el importe`,'err'); return; }
    if(typeof reciInstCommit==='function') reciInstCommit();
    for(let k=_reciTransf.length-1;k>=0;k--) if(!(Number(_reciTransf[k].importe)>0)) _reciTransf.splice(k,1);   // renglones vacíos
    on.forEach(f=>_reciTransf.push({ fecha:f.fecha, importe:Math.round(Number(f.importe)*100)/100 }));
    document.getElementById('tm-ov')?.remove();
    renderReciTransf(); reciReconcile();
    toast(`Se agregaron ${on.length} transferencia(s) al recibo`,'scs');
    return;
  }
  const cuenta=document.getElementById('tm-cta')?.value||'';
  if(!cuenta){ toast('Elegí la cuenta bancaria','err'); document.getElementById('tm-cta')?.focus(); return; }
  const falta=on.filter(f=>!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha||'')||!(Number(f.importe)>0));
  if(falta.length){ toast(`Revisá ${falta.length} renglón(es): falta la fecha o el importe`,'err'); return; }
  const btn=document.getElementById('tm-ok'); if(btn){ btn.disabled=true; btn.textContent='⏳ Cargando…'; }
  let ok=0; const errs=[];
  for(const f of on){
    try{
      const r=await apiPost('/transferencias/guardar',{ fecha:f.fecha, importe:Number(f.importe), cuenta });
      if(r&&r.ok) ok++; else errs.push(f.fecha+' $'+f.importe+': '+((r&&r.error)||'error'));
    }catch(e){ errs.push(f.fecha+' $'+f.importe+': '+e.message); }
  }
  document.getElementById('tm-ov')?.remove();
  if(typeof trfConsultar==='function') await trfConsultar();
  if(typeof sgvAviso==='function') sgvAviso({ titulo:'Importar transferencias', tipo:errs.length?'adv':'ok',
    texto:`Se cargaron ${ok} transferencia(s).`+(errs.length?`\n\nNo se pudieron cargar:\n${errs.join('\n')}`:'') });
  else toast(`Se cargaron ${ok} transferencia(s)`,errs.length?'err':'scs');
}
