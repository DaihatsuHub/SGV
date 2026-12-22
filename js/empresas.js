/* ══════════════════════════════════════════════════════════════════════
   UTILIDADES → EMPRESAS (Ricardo, Dic 2026)
   Una por letra de comprobante (H, T) con la casilla de mail desde la que
   el sistema le manda al cliente facturas, cuentas corrientes, etc.
   La contraseña nunca vuelve a la pantalla: se graba en el server.
   ══════════════════════════════════════════════════════════════════════ */
let EMPRESAS = [], _empSel = null;
async function empCargar(){
  try{ const r=await apiGet('/empresas'); EMPRESAS=(r&&r.empresas)||[]; }catch(e){ EMPRESAS=[]; }
  return EMPRESAS;
}
async function renderEmpresas(){
  await empCargar();
  const b=document.getElementById('emp-body'); if(!b) return;
  if(!EMPRESAS.length){ b.innerHTML='<div class="empty">Sin empresas</div>'; return; }
  b.innerHTML=EMPRESAS.map(e=>{
    const ok=e.mail && e.smtp_host && e.smtp_user && e.tiene_pass;
    return `<div class="tr-tab ${_empSel===e.codigo?'sel':''}" style="display:grid;grid-template-columns:70px 1fr 1.3fr 1fr 130px;gap:10px;padding:11px 16px;font-size:14px;cursor:pointer" onclick="_empSel='${esc(e.codigo)}';renderEmpresas()" ondblclick="_empSel='${esc(e.codigo)}';empModif()">
      <span class="col-cod">${esc(e.codigo)}</span><span>${esc(e.detalle||'')}</span>
      <span style="font-family:var(--mono);font-size:13px">${esc(e.mail||'—')}</span>
      <span style="color:var(--t2);font-size:13px">${esc(e.nombre_rte||'')}</span>
      <span style="font-size:12px;font-weight:700;color:${ok?'var(--grn)':'var(--red)'}">${ok?'✔ Configurada':'✖ Falta configurar'}</span></div>`;
  }).join('');
}
function empModif(){
  const e=EMPRESAS.find(x=>x.codigo===_empSel); if(!e){ toast('Elegí una empresa','err'); return; }
  const v=(id,val)=>{ const el=document.getElementById(id); if(el) el.value=val??''; };
  v('ef-cod',e.codigo); document.getElementById('ef-cod').disabled=true;
  v('ef-det',e.detalle); v('ef-mail',e.mail); v('ef-rte',e.nombre_rte); v('ef-resp',e.responder_a);
  v('ef-host',e.smtp_host); v('ef-port',e.smtp_port||465); v('ef-user',e.smtp_user); v('ef-pass','');
  v('ef-razon',e.razon); v('ef-cuit',e.cuit); v('ef-agret',e.agente_ret); v('ef-iibb',e.iibb); v('ef-dir',e.direccion); v('ef-loc',e.localidad); v('ef-prov',e.provincia);
  document.getElementById('ef-pass').placeholder = e.tiene_pass ? '•••••••• (dejar vacío para no cambiarla)' : 'contraseña de la casilla';
  document.getElementById('ov-emp').classList.add('open');
}
function empAlta(){
  _empSel=null;
  ['ef-cod','ef-det','ef-mail','ef-rte','ef-resp','ef-host','ef-user','ef-pass','ef-razon','ef-cuit','ef-agret','ef-iibb','ef-dir','ef-loc','ef-prov'].forEach(id=>{ const el=document.getElementById(id); if(el) el.value=''; });
  document.getElementById('ef-port').value=465;
  document.getElementById('ef-cod').disabled=false;
  document.getElementById('ef-pass').placeholder='contraseña de la casilla';
  document.getElementById('ov-emp').classList.add('open');
}
// Si pone una casilla de Gmail, se completa el servidor solo
function empAutoServidor(){
  const m=(document.getElementById('ef-mail').value||'').toLowerCase(), h=document.getElementById('ef-host'), u=document.getElementById('ef-user');
  if(!u.value) u.value=document.getElementById('ef-mail').value.trim();
  if(h.value) return;
  if(/@gmail\.com$/.test(m)) h.value='smtp.gmail.com';
  else if(/@(outlook|hotmail|live)\./.test(m)){ h.value='smtp-mail.outlook.com'; document.getElementById('ef-port').value=587; }
}
async function empGuardar(){
  const g=id=>(document.getElementById(id)?.value||'').trim();
  const body={ codigo:g('ef-cod').toUpperCase(), detalle:g('ef-det'), mail:g('ef-mail'), nombre_rte:g('ef-rte'), responder_a:g('ef-resp'),
    smtp_host:g('ef-host'), smtp_port:g('ef-port'), smtp_user:g('ef-user'),
    razon:g('ef-razon').toUpperCase(), cuit:g('ef-cuit'), agente_ret:g('ef-agret'), iibb:g('ef-iibb'),
    direccion:g('ef-dir').toUpperCase(), localidad:g('ef-loc').toUpperCase(), provincia:g('ef-prov').toUpperCase() };
  const pass=document.getElementById('ef-pass').value; if(pass) body.smtp_pass=pass;
  if(!body.codigo){ toast('Falta el código','err'); return; }
  if(body.mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.mail)){ toast('El mail no es válido','err'); return; }
  try{ await apiPost('/empresas/guardar', body); }catch(e){ toast(e.message||'No se pudo grabar','err'); return; }
  document.getElementById('ef-pass').value='';
  closeOv('ov-emp'); _empSel=body.codigo; toast('Empresa grabada','scs'); renderEmpresas();
}
async function empProbar(){
  const e=EMPRESAS.find(x=>x.codigo===_empSel); if(!e){ toast('Elegí una empresa','err'); return; }
  const para=prompt('¿A qué mail mando la prueba?', (typeof usuarioActual!=='undefined'&&usuarioActual&&usuarioActual.email)||e.mail||'');
  if(!para) return;
  try{ await apiPost('/empresas/probar', { codigo:e.codigo, para }); sgvAviso({ titulo:'Mail enviado', texto:`Se mandó un mail de prueba a ${para} desde ${e.mail}.\n\nFijate que haya llegado (revisá también Spam).` }); }
  catch(err){ let m=String(err.message||err).replace(/^API \d+: /,''); try{ m=JSON.parse(m).error||m; }catch(_){}
    toast('No se pudo enviar el mail de prueba:\n\n'+m,'err'); }
}
