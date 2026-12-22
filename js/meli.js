// ══════════════════════════════════════════════════════════════
//  MERCADO LIBRE — conexión (Ricardo, Dic 2026)
//  Utilidades → 🟡 Mercado Libre: estado, Conectar (una sola vez, con la cuenta
//  vendedora ADMINISTRADORA) y Probar. Las claves están sólo en Render y el
//  permiso lo guarda y renueva el server. Prefijo de nombres: mli
// ══════════════════════════════════════════════════════════════
async function renderMeli(){
  const box=document.getElementById('mli-body'); if(!box) return;
  box.innerHTML='<div class="empty">⏳ Consultando…</div>';
  try{
    const r=await apiGet('/meli/estado');
    if(!r.ok){ box.innerHTML=`<div class="empty">${esc(r.error||'Error')}</div>`; return; }
    const fila=(l,v)=>`<div style="display:flex;gap:12px;padding:6px 0;border-bottom:1px solid var(--b1)"><span style="width:190px;color:var(--t3)">${l}</span><span>${v}</span></div>`;
    const fec=s=>s?new Date(s).toLocaleString('es-AR'):'—';
    box.innerHTML=`
      <div style="max-width:720px">
        ${fila('Claves en Render', r.configurado?'<b style="color:#1a7f37">✓ cargadas</b>':'<b style="color:#c0392b">✗ faltan MELI_APP_ID y MELI_SECRET</b>')}
        ${fila('Estado', r.conectado?`<b style="color:#1a7f37">✓ Conectado</b> con <b>${esc(r.nickname||r.user_id||'')}</b>`:'<b style="color:#c0392b">No conectado</b>')}
        ${r.conectado?fila('Conectado por', esc(r.conectado_por||'—')):''}
        ${r.conectado?fila('Última renovación', fec(r.actualizado)):''}
        ${r.conectado?fila('Permisos', esc(r.scope||'—')):''}
        ${fila('Redirect URI (DevCenter)', `<code>${esc(r.redirect)}</code>`)}
        <div style="display:flex;gap:10px;margin-top:16px">
          <button class="btn pri" onclick="mliConectar()" ${r.configurado?'':'disabled'}>${r.conectado?'🔄 Volver a conectar':'🔗 Conectar Mercado Libre'}</button>
          <button class="btn" onclick="mliProbar()" ${r.conectado?'':'disabled'}>🧪 Probar conexión</button>
        </div>
        <div id="mli-res" style="margin-top:14px;font-size:13px"></div>
        <div style="margin-top:18px;font-size:12px;color:var(--t3);line-height:1.5">
          Al conectar se abre Mercado Libre: entrá con la cuenta <b>vendedora</b> (titular o administrador, no un colaborador) y aceptá.
          Después SGV renueva el permiso solo. Si se cambia la clave de la cuenta o la clave secreta de la app, hay que volver a conectar.
        </div>
      </div>`;
  }catch(e){ console.error(e); box.innerHTML='<div class="empty">Error al consultar</div>'; }
}
async function mliConectar(){
  const r=await apiGet('/meli/conectar-url');
  if(!r.ok){ toast(r.error||'No se pudo','err'); return; }
  window.open(r.url,'_blank');
  const res=document.getElementById('mli-res');
  if(res) res.innerHTML='Se abrió Mercado Libre en otra pestaña. Cuando termines, tocá <button class="btn" onclick="renderMeli()">↻ Actualizar</button>';
}
async function mliProbar(){
  const res=document.getElementById('mli-res'); if(res) res.textContent='⏳ Probando…';
  try{
    const r=await apiGet('/meli/prueba');
    if(res) res.innerHTML=r.ok?`<b style="color:#1a7f37">✓ Funciona</b> — cuenta <b>${esc(r.nickname)}</b> · ${r.publicaciones??'?'} publicaciones`:`<b style="color:#c0392b">✗ ${esc(r.error||'Error')}</b>`;
  }catch(e){ if(res) res.textContent='Error: '+e.message; }
}
