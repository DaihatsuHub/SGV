/* ===========================================================================
   CASILLAS DE CORREO (Utilidades) — Ricardo, Dic 2026
   Cuentas de mail que SGV puede LEER (Buscar en mails, Importar transferencias):
   además de las de Empresas, ventas@tressa.com.ar, pedidos@hatsu.com.ar, etc.
   La contraseña se guarda sólo en el servidor (acá nunca se muestra).
   =========================================================================== */
let _caLista=[], _caSel=null;
function _caEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

// Opciones para los selectores de casilla: las de Empresas + las de acá
async function sgvCasillasOpts(selId, valor){
  const sel=document.getElementById(selId); if(!sel) return;
  let L=[]; try{ const r=await apiGet('/casillas'); L=(r.casillas||[]).filter(c=>c.activa); }catch(e){}
  const v=valor||sel.value||'H';
  sel.innerHTML='<option value="H">Hatsu (casilla de la empresa)</option><option value="T">Tressa (casilla de la empresa)</option>'
    +L.map(c=>`<option value="C${c.id}">${_caEsc(c.mail)}</option>`).join('');
  sel.value=[...sel.options].some(o=>o.value===v)?v:'H';
}

async function renderCasillas(){
  const b=document.getElementById('ca-body'); if(!b) return;
  try{
    const r=await apiGet('/casillas');
    _caLista=r.casillas||[];
    if(r.aviso){ b.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+_caEsc(r.aviso)+'</div>'; return; }
  }catch(e){ b.innerHTML='<div class="empty" style="margin-top:40px">⚠️ '+_caEsc(e.message)+'</div>'; return; }
  const G='display:grid;grid-template-columns:minmax(220px,1.4fr) minmax(160px,1fr) 190px 70px 90px 90px;gap:8px;align-items:center;padding:7px 12px';
  b.innerHTML=`<div class="th-tab" style="${G}"><span>Mail</span><span>Usuario</span><span>Servidor</span><span>Puerto</span><span>Contraseña</span><span>Activa</span></div>`
    +(_caLista.length?_caLista.map(c=>`<div class="tr-tab ${_caSel===c.id?'sel':''}" style="${G};cursor:pointer" onclick="caEditar(${c.id})">
      <b>${_caEsc(c.mail)}</b><span>${_caEsc(c.usuario||'(el mail)')}</span><span>${_caEsc(c.imap_host)}</span><span>${c.imap_port}</span>
      <span>${c.tienePass?'✔ cargada':'<b style="color:#c0392b">falta</b>'}</span><span>${c.activa?'Sí':'No'}</span></div>`).join('')
      :'<div class="empty" style="margin-top:30px">No hay casillas. Tocá ＋ Nueva.</div>');
}
function caEditar(id){
  _caSel=id; const c=_caLista.find(x=>x.id===id)||{};
  const ov=document.createElement('div'); ov.className='ov open'; ov.id='ca-ov';
  ov.innerHTML=`<div class="modal" style="width:min(480px,94vw)">
    <div class="mhd"><span class="mtit">📮 ${id?'Modificar':'Nueva'} casilla de correo</span><button class="mcls" onclick="document.getElementById('ca-ov').remove()">✕</button></div>
    <div style="padding:14px 18px;display:flex;flex-direction:column;gap:8px">
      <label class="flbl2">Mail</label><input class="finp" id="ca-mail" value="${_caEsc(c.mail||'')}" placeholder="pedidos@hatsu.com.ar">
      <label class="flbl2">Usuario <span style="color:var(--t3)">(vacío = el mismo mail)</span></label><input class="finp" id="ca-usu" value="${_caEsc(c.usuario||'')}">
      <label class="flbl2">Contraseña ${id&&c.tienePass?'<span style="color:var(--t3)">(vacío = deja la que está)</span>':''}</label><input class="finp" id="ca-pass" type="password" autocomplete="new-password">
      <div style="display:flex;gap:8px"><div style="flex:1"><label class="flbl2">Servidor IMAP</label><input class="finp" id="ca-host" value="${_caEsc(c.imap_host||'imap.secureserver.net')}"></div>
        <div style="width:90px"><label class="flbl2">Puerto</label><input class="finp" id="ca-port" value="${c.imap_port||993}"></div></div>
      <label style="font-size:12.5px;display:flex;gap:6px;align-items:center"><input type="checkbox" id="ca-act" ${c.activa===false?'':'checked'}> Activa</label>
      <div id="ca-est" style="font-size:12px;min-height:16px"></div>
    </div>
    <div class="mft" style="display:flex;gap:8px">
      ${id?`<button class="btn dng" onclick="caBorrar(${id})">✕ Borrar</button>`:''}<div style="flex:1"></div>
      ${id?`<button class="btn" onclick="caProbar(${id})">🔌 Probar</button>`:''}
      <button class="btn pri" onclick="caGuardar(${id||0})">💾 Guardar</button></div></div>`;
  document.body.appendChild(ov);
}
async function caGuardar(id){
  const g=x=>document.getElementById(x);
  try{
    const r=await apiPost('/casillas/guardar',{ id:id||null, mail:g('ca-mail').value, usuario:g('ca-usu').value, pass:g('ca-pass').value,
      imap_host:g('ca-host').value, imap_port:g('ca-port').value, activa:g('ca-act').checked });
    if(!r.ok) throw new Error(r.error);
    g('ca-ov')?.remove(); toast('Casilla guardada','scs'); renderCasillas();
  }catch(e){ g('ca-est').innerHTML='<span style="color:#c0392b">✖ '+_caEsc(e.message)+'</span>'; }
}
async function caProbar(id){
  const e=document.getElementById('ca-est'); e.textContent='🔌 Probando…';
  try{ const r=await apiPost('/casillas/probar',{id}); if(!r.ok) throw new Error(r.error); e.innerHTML='<span style="color:#0e7c4a">✔ Entró bien a la casilla</span>'; }
  catch(x){ e.innerHTML='<span style="color:#c0392b">✖ '+_caEsc(x.message)+'</span>'; }
}
async function caBorrar(id){
  if(!confirm('¿Borrar esta casilla?')) return;
  try{ const r=await apiPost('/casillas/borrar',{id}); if(!r.ok) throw new Error(r.error); document.getElementById('ca-ov')?.remove(); _caSel=null; renderCasillas(); }
  catch(e){ toast(e.message,'err'); }
}
