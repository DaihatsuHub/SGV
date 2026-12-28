// ═══════════════════════════════════════════════════════════
// USUARIOS, AUTH y DESPACHOS
// ═══════════════════════════════════════════════════════════

if (!TABLAS['USUA']) TABLAS['USUA'] = [];

let usuaSelIdx  = null;
let usuarioActual = null;

// ── LOGIN ─────────────────────────────────────────────────
async function doLogin() {
  const cod  = document.getElementById('l-user').value.trim().toUpperCase();
  const pass = document.getElementById('l-pass').value.trim();
  const errEl = document.getElementById('l-err');
  errEl.textContent = '';
  if (!cod) { errEl.textContent = 'Ingresá un usuario'; return; }
  if (!pass) { errEl.textContent = 'Ingresá la contraseña'; return; }

  const btn = document.querySelector('.login-btn');
  if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; btn.style.cursor = 'wait'; }
  errEl.textContent = '⏳ Verificando...';

  try {
    const email = cod.toLowerCase() + '@sgv.local';
    const { data, error } = await sbClient.auth.signInWithPassword({ email, password: pass });

    if (error) {
      errEl.textContent = 'Usuario o contraseña incorrectos';
      document.getElementById('l-pass').value = '';
      if (btn) { btn.disabled = false; btn.style.opacity = ''; btn.style.cursor = ''; }
      return;
    }

    const { data: uData } = await sbClient
      .from('usuarios')
      .select('codigo, nivel')
      .eq('user_id', data.user.id)
      .single();

    const nivel = uData ? parseInt(uData.nivel)||0 : 0;
    const codigo = uData ? uData.codigo : cod;

    usuarioActual = { codigo, nivel, user_id: data.user.id };
    errEl.textContent = '';
    loginOk();

  } catch(e) {
    console.error('doLogin:', e);
    errEl.textContent = 'Error al conectar';
    if (btn) { btn.disabled = false; btn.style.opacity = ''; btn.style.cursor = ''; }
  }
}

// ─────────────────────────────────────────────────────────
//  Sesión fijada por navegador: si ya hay una sesión activa,
//  el usuario queda fijo (no editable) y solo se pide la clave.
//  Evita que convivan dos usuarios distintos en el mismo navegador.
// ─────────────────────────────────────────────────────────
async function initLoginScreen(){
  try{
    const { data:{ session } } = await sbClient.auth.getSession();
    const inp  = document.getElementById('l-user');
    const hint = document.getElementById('l-fija');
    if(session && session.user){
      const { data: u } = await sbClient.from('usuarios')
        .select('codigo').eq('user_id', session.user.id).maybeSingle();
      const cod = (u && u.codigo) ? u.codigo : '';
      // Misma pestaña que ya estaba adentro → se retoma sin pedir la clave
      let act=null; try{ act=JSON.parse(sessionStorage.getItem('sgvActivo')||'null'); }catch(e){}
      if(cod && act && act.user_id===session.user.id && !usuarioActual){
        const { data: uN } = await sbClient.from('usuarios').select('codigo, nivel').eq('user_id', session.user.id).maybeSingle();
        if(uN){ usuarioActual = { codigo: uN.codigo, nivel: parseInt(uN.nivel)||0, user_id: session.user.id }; loginOk(); return; }
      }
      if(cod && inp){
        inp.value = cod;
        inp.readOnly = true;
        inp.style.opacity = '0.65';
        inp.style.cursor = 'not-allowed';
        if(hint) hint.style.display = '';
        const pass = document.getElementById('l-pass'); if(pass) pass.focus();
        return;
      }
    }
    // sin sesión activa → login normal (usuario editable)
    if(inp){ inp.readOnly=false; inp.style.opacity=''; inp.style.cursor=''; }
    if(hint) hint.style.display='none';
  }catch(e){ console.warn('initLoginScreen:', e); }
}

// Ejecutar al cargar la página
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', initLoginScreen);
else initLoginScreen();

// Si en OTRA pestaña cambia la sesión (login/logout), re-evaluar el bloqueo
window.addEventListener('storage', ()=>{
  const ls=document.getElementById('login-screen');
  if(ls && ls.style.display!=='none') initLoginScreen();
});

async function loginOk() {
  // Marca de sesión de ESTA pestaña: si la página se recarga (girar el celular,
  // el navegador que la descarga por memoria, F5) sigue adentro sin pedir la
  // clave. Al cerrar la pestaña o cerrar sesión se pierde (Ricardo, Dic 2026).
  try { if (usuarioActual) sessionStorage.setItem('sgvActivo', JSON.stringify({ codigo: usuarioActual.codigo, user_id: usuarioActual.user_id })); } catch(e) {}
  document.getElementById('login-screen').style.display = 'none';
  // Mostrar pantalla de carga ANTES de revelar la app
  showAppLoading(true);
  try {
    // Cargar TODOS los datos antes de mostrar la app (token ya disponible)
    if (typeof iniciarApp === 'function') await iniciarApp();
  } catch (e) {
    console.error('iniciarApp:', e);
    showAppLoadingError('No se pudieron cargar los datos. Revisá la conexión con el servidor e intentá de nuevo.');
    return;
  }
  // Datos cargados → preparar y revelar la app
  document.getElementById('b-user').textContent = usuarioActual.codigo;
  if (typeof aplicarPermisos === 'function') aplicarPermisos();
  if (typeof sgvPermisosVista === 'function') sgvPermisosVista();   // lo que no puede hacer, no se muestra
  await aplicarReglasMenu();   // el grupo de trabajo puede esconder pantallas
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page-welcome')?.classList.add('active');
  renderUsua && renderUsua();
  showAppLoading(false);
  document.getElementById('app').style.display = 'block';
  inactStart();  // control de inactividad (auto-logout a los 60 min)
}

// ── QUÉ PANTALLAS NO VE ESTE USUARIO ──────────────────────
// El NIVEL ya decidió a qué módulos entra. Además, su GRUPO DE TRABAJO puede
// esconderle pantallas puntuales (Ricardo, Oct 2026). Si un menú entero queda
// sin ítems visibles, se esconde también.
async function aplicarReglasMenu(){
  try{
    // Al entrar ya se pidió junto con todo lo demás (iniciarApp)
    const pre = window._misReglasPre; window._misReglasPre = null;
    const r = (pre && await pre) || await apiGet('/mis-reglas');
    if(!r || !r.ok) return;
    if(typeof sgvMarcarBotones==='function') sgvMarcarBotones();
    // Modo prueba "sólo grupo": se vuelven a aplicar los permisos (ahora todo
    // habilitado) y después el grupo oculta lo que corresponde
    // OJO: primero se guardan las reglas, después se reaplican los permisos
    // (antes se reaplicaban con las reglas sin cargar y mandaba el nivel)
    window.MIS_REGLAS = r;
    if(typeof aplicarPermisos==='function') aplicarPermisos();
    if(typeof sgvPermisosVista==='function') sgvPermisosVista();
    // Si sólo puede ver ciertos vendedores, se recorta la tabla VEND: con eso
    // TODOS los selectores de vendedor de TODOS los informes dejan de ofrecer
    // los que no corresponden, sin tocarlos uno por uno (Ricardo, Oct 2026).
    if(Array.isArray(r.vendedores) && typeof TABLAS!=='undefined' && TABLAS['VEND']){
      TABLAS['VEND'] = TABLAS['VEND'].filter(v => r.vendedores.includes((v.CODIGO||'').trim()));
    }
    // Botones ocultos por el grupo: con una regla CSS, así siguen ocultos aunque
    // la pantalla los vuelva a mostrar o los redibuje (Ricardo, Nov 2026)
    { const ocul=(r.menu||[]).filter(x=>x.startsWith('btn:')).map(x=>x.slice(4));
      document.getElementById('sgv-btn-ocultos')?.remove();
      if(ocul.length){ const st=document.createElement('style'); st.id='sgv-btn-ocultos';
        st.textContent=ocul.map(x=>`[data-regla="${x.replace(/"/g,'')}"]`).join(',')+'{display:none!important}';
        document.head.appendChild(st); } }
    (r.menu||[]).forEach(id=>{
      if(id.startsWith('btn:')){
        // Botón dentro de una pantalla (Resumen, Excel, Imprimir…)
        document.querySelectorAll(`[data-regla="${id.slice(4)}"]`).forEach(b=>b.style.display='none');
        return;
      }
      const b=document.getElementById('ddi-'+id);
      if(b) b.style.display='none';
    });
    document.querySelectorAll('.dd-wrap').forEach(w=>{
      const items=[...w.querySelectorAll('.dd-item')];
      if(items.length && items.every(i=>i.style.display==='none')) w.style.display='none';
    });
  }catch(e){ console.warn('aplicarReglasMenu:', e); }
}

// Pantalla de carga entre login y app
function showAppLoading(on) {
  const el = document.getElementById('app-loading');
  if (!el) return;
  if (on) {
    const txt = document.getElementById('app-loading-txt');
    if (txt) txt.textContent = 'Cargando datos…';
    const spin = el.querySelector('.app-load-spin');
    if (spin) spin.style.display = '';
    el.style.display = 'flex';
  } else {
    el.style.display = 'none';
  }
}
function showAppLoadingError(msg) {
  const el = document.getElementById('app-loading');
  if (!el) return;
  const spin = el.querySelector('.app-load-spin');
  if (spin) spin.style.display = 'none';
  const txt = document.getElementById('app-loading-txt');
  if (txt) txt.innerHTML =
    `<div style="color:#f87171;max-width:340px;text-align:center;line-height:1.5">${msg}</div>` +
    `<button onclick="location.reload()" style="margin-top:14px;padding:8px 18px;background:#4f8ef7;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:14px">Reintentar</button>`;
  el.style.display = 'flex';
}

// Al SALIR se recarga la página entera (Ricardo, Oct 2026): los datos que
// cargó el usuario anterior (facturas, artículos, reglas de su grupo, tablas
// recortadas) quedaban en memoria y el que entraba después veía lo del otro.
// Recargando, el próximo usuario arranca limpio. Al recargar también se
// sueltan los bloqueos que tuviera tomados (beacon de facturacion.js).
async function cerrarSistema() {
  inactStop();  // frenar el control de inactividad
  try { sessionStorage.removeItem('sgvActivo'); } catch(e) {}
  try { await sbClient.auth.signOut(); } catch(e) { console.warn('signOut:', e); }
  usuarioActual = null;
  document.getElementById('app').style.display = 'none';
  location.reload();
}

// ─────────────────────────────────────────────────────────
//  Cierre de sesión por INACTIVIDAD (acordado Sep 2026, completado Dic 2026)
//  · A la hora sin actividad: cartel grande con CUENTA REGRESIVA de 30 s.
//  · Cualquier tecla, clic o movimiento lo cancela.
//  · Si hay una FACTURA o un RECIBO a medio cargar NO cierra: pregunta.
//  · Al cerrar se recarga la página y el beacon suelta lo tomado
//    (numerador, registro en edición).
// ─────────────────────────────────────────────────────────
const INACT_AVISO_MS = 60*60*1000 - 30*1000;   // a los 59:30 aparece el cartel
const INACT_CUENTA   = 30;                      // segundos de cuenta regresiva
let _inactAviso=null, _inactCuenta=null, _inactQuedan=0, _inactLast=0;

function inactStart(){
  ['mousemove','mousedown','keydown','scroll','touchstart','click'].forEach(ev=>
    document.addEventListener(ev, inactReset, { passive:true }));
  inactReset();
}
function inactStop(){
  clearTimeout(_inactAviso); clearInterval(_inactCuenta);
  inactHideWarn();
}
function _inactPendiente(){
  const nf=document.getElementById('ov-nf'), rc=document.getElementById('ov-reci');
  if(nf && nf.classList.contains('open') && typeof FAC_MODO!=='undefined' && FAC_MODO==='A') return 'una factura';
  if(rc && rc.classList.contains('open') && typeof _reciReadonly!=='undefined' && !_reciReadonly) return 'un recibo';
  return '';
}
function _inactCartel(html){
  let ov=document.getElementById('inact-warn');
  if(!ov){ ov=document.createElement('div'); ov.id='inact-warn';
    ov.style.cssText='position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55)';
    document.body.appendChild(ov); }
  ov.innerHTML=`<div style="background:var(--s1,#fff);color:var(--txt,#111);border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.4);padding:24px 28px;width:min(420px,90vw);text-align:center">${html}</div>`;
  ov.style.display='flex';
}
function inactShowWarn(){
  _inactQuedan=INACT_CUENTA;
  const pintar=()=>_inactCartel(`<div style="font-size:17px;font-weight:700;margin-bottom:8px">Tu sesión está por cerrarse</div>
    <div style="font-size:44px;font-weight:800;color:var(--red,#d33);font-family:var(--mono,monospace)">${_inactQuedan}</div>
    <div style="font-size:13px;color:var(--t2,#555);margin:6px 0 16px">segundos — tocá cualquier tecla o botón para seguir</div>
    <button class="btn pri" onclick="inactReset()" style="padding:9px 22px">Seguir conectado</button>`);
  pintar();
  clearInterval(_inactCuenta);
  _inactCuenta=setInterval(()=>{
    _inactQuedan--; if(_inactQuedan>0) return pintar();
    clearInterval(_inactCuenta);
    const p=_inactPendiente();
    if(!p){ inactStop(); if(typeof cerrarSistema==='function') cerrarSistema(); return; }
    _inactCartel(`<div style="font-size:17px;font-weight:700;margin-bottom:8px">No se cerró la sesión</div>
      <div style="font-size:14px;margin-bottom:16px">Tenés ${p} sin grabar. ¿Qué hacemos?</div>
      <div style="display:flex;gap:10px;justify-content:center"><button class="btn pri" data-inact="seguir" onclick="inactReset()">Sigo trabajando</button>
      <button class="btn" data-inact="cerrar" onclick="cerrarSistema()">Cerrar sin grabar</button></div>`);
  },1000);
}
function inactHideWarn(){
  const ov=document.getElementById('inact-warn');
  if(ov) ov.style.display='none';
}
function inactReset(e){
  if(!usuarioActual) return;
  // Si ya pasó la hora (compu suspendida), el primer movimiento NO la renueva: se cierra
  if(e && _inactLast && Date.now()-_inactLast >= INACT_AVISO_MS + INACT_CUENTA*1000
     && !(e.target && e.target.closest && e.target.closest('[data-inact="seguir"]'))){ _inactControlReal(); return; }
  const ov=document.getElementById('inact-warn'), visible=ov&&ov.style.display==='flex';
  // Con la pregunta de "sin grabar" en pantalla, sólo la cierran sus botones
  if(visible && ov.querySelector('[data-inact]') && !(e && e.target && e.target.closest && e.target.closest('[data-inact="seguir"]')) && e && e.type!=='click') return;
  if(visible && ov.querySelector('[data-inact]') && e && e.type==='click' && !(e.target.closest && e.target.closest('[data-inact="seguir"]'))) return;
  const now=Date.now();
  if(!visible && now-_inactLast < 3000) return;   // throttle de actividad normal
  _inactLast=now;
  inactStop();
  _inactAviso=setTimeout(inactShowWarn, INACT_AVISO_MS);
}
// Con la compu suspendida o la pestaña en segundo plano los temporizadores se frenan
// y la sesión quedaba abierta toda la noche. Se controla con la HORA REAL: al volver
// a la pestaña (o cada 30 s) si pasó la hora sin actividad, se cierra (Dic 2026).
function _inactControlReal(){
  if(!usuarioActual || !_inactLast) return;
  const quieto = Date.now() - _inactLast;
  if(quieto < INACT_AVISO_MS + INACT_CUENTA*1000) return;
  const ov=document.getElementById('inact-warn');
  if(ov && ov.style.display==='flex' && ov.querySelector('[data-inact]')) return;   // ya está preguntando
  clearTimeout(_inactAviso); clearInterval(_inactCuenta);
  const p=_inactPendiente();
  if(!p){ inactStop(); if(typeof cerrarSistema==='function') cerrarSistema(); return; }
  _inactCartel(`<div style="font-size:17px;font-weight:700;margin-bottom:8px">No se cerró la sesión</div>
    <div style="font-size:14px;margin-bottom:16px">Tenés ${p} sin grabar. ¿Qué hacemos?</div>
    <div style="display:flex;gap:10px;justify-content:center"><button class="btn pri" data-inact="seguir" onclick="inactReset()">Sigo trabajando</button>
    <button class="btn" data-inact="cerrar" onclick="cerrarSistema()">Cerrar sin grabar</button></div>`);
}
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) _inactControlReal(); });
window.addEventListener('focus', _inactControlReal);
setInterval(_inactControlReal, 30000);

// ── ABM USUARIOS ──────────────────────────────────────────
function getUsuaRows() {
  const q = (document.getElementById('usua-q')?.value||'').toLowerCase();
  return (TABLAS['USUA']||[]).filter(r =>
    !q || r.CODIGO.toLowerCase().includes(q)
  ).sort((a,b)=>(a.CODIGO||'').localeCompare(b.CODIGO||''));
}

function renderUsua() {
  const list = getUsuaRows();
  const body = document.getElementById('usua-body');
  if (!list.length) { body.innerHTML='<div class="empty">👥 Sin usuarios</div>'; return; }
  body.innerHTML = list.map((r,i) => {
    const sel = usuaSelIdx===i ? 'sel' : '';
    const nivelColor = parseInt(r.NIVEL)>80 ? 'ps' : 'po';
    return `<div class="tr-tab ${sel}" style="display:grid;grid-template-columns:120px 1fr 90px 80px;gap:8px;padding:11px 16px;font-size:14px;cursor:pointer;transition:background .1s" onclick="selUsua(${i})">
      <span class="col-cod">${esc(r.CODIGO)}</span>
      <span style="color:var(--t2);font-size:13px">${'•'.repeat(Math.min(r.DETALLE.length,12))}</span>
      <span style="text-align:center;font-size:12px;color:var(--t2)">${esc(r.GRUPO||r.grupo||'')}</span>
      <span style="text-align:center"><span class="pill ${nivelColor}">${r.NIVEL}</span></span>
    </div>`;
  }).join('');
}

function selUsua(i) { usuaSelIdx=i; renderUsua(); }

// El combo de grupos sale de la tabla GRTR
function usuaFillGrupos(sel){
  const e=document.getElementById('uf-grupo'); if(!e) return;
  e.innerHTML='<option value="">— Ve todo —</option>'
    + (((typeof TABLAS!=='undefined' && TABLAS['GRTR'])||[])
       .map(g=>`<option value="${esc(g.CODIGO)}"${g.CODIGO===sel?' selected':''}>${esc(g.CODIGO)} — ${esc(g.DETALLE)}</option>`).join(''));
  if(sel) e.value=sel;
}

function usuaAlta() {
  window._uePropio = false;
  document.getElementById('uf-nivel').disabled = false;
  const gSel=document.getElementById('uf-grupo'); if(gSel) gSel.disabled = false;
  usuaFillGrupos('');
  document.getElementById('uf-cod').value='';
  document.getElementById('uf-pass').value='';
  document.getElementById('uf-pass').placeholder='';
  document.getElementById('uf-nivel').value='';
  document.getElementById('uf-cod').disabled=false;
  document.getElementById('usua-mtit').textContent='Nuevo Usuario';
  setMtag('usua-mtag','ALTA','tag-a');
  document.getElementById('ov-usua').classList.add('open');
  window._ue='A';
}

function usuaModif() {
  if (usuaSelIdx===null) { toast('Seleccioná un usuario','err'); return; }
  const r = getUsuaRows()[usuaSelIdx];
  document.getElementById('uf-cod').value=r.CODIGO;
  document.getElementById('uf-cod').disabled=true;
  document.getElementById('uf-pass').value='';                                   // vacío: la clave NO se toca salvo que escribas una nueva
  document.getElementById('uf-pass').placeholder='(dejar vacío para no cambiarla)';
  document.getElementById('uf-nivel').value=r.NIVEL;
  usuaFillGrupos(r.GRUPO||r.grupo||'');
  // Su PROPIO usuario: sólo puede cambiarse la clave, si su grupo lo tiene habilitado en
  // "Qué ve cada grupo" (Usuarios → 🔑 Cambiar mi propia clave) (Ricardo, 28/12/2026)
  const propio = r.CODIGO === usuarioActual?.codigo;
  if (propio && sgvBtnOculto('usua-miclave')) { toast('No podés modificar tu propio usuario','err'); return; }
  window._uePropio = propio;
  document.getElementById('uf-nivel').disabled = propio;
  const gSel=document.getElementById('uf-grupo'); if(gSel) gSel.disabled = propio;
  if (propio) document.getElementById('uf-pass').placeholder='Clave nueva (mínimo 6 caracteres)';
  document.getElementById('usua-mtit').textContent=(propio?'Cambiar mi clave: ':'Modificar: ')+r.CODIGO;
  setMtag('usua-mtag','MODIFICACIÓN','tag-m');
  document.getElementById('ov-usua').classList.add('open');
  window._ue='M';
}

function usuaBaja() {
  if (usuaSelIdx===null) { toast('Seleccioná un usuario','err'); return; }
  const r = getUsuaRows()[usuaSelIdx];
  if (r.CODIGO === usuarioActual?.codigo) { toast('No podés eliminar tu propio usuario','err'); return; }
  confirm2('¿Dar de baja "'+r.CODIGO+'"?', 'El usuario será eliminado.', async ()=>{
    try {
      await apiPost('/usuarios/baja', { codigo:r.CODIGO });
      const idx=(TABLAS['USUA']||[]).findIndex(x=>x.CODIGO===r.CODIGO);
      if(idx>=0) TABLAS['USUA'].splice(idx,1);
      usuaSelIdx=null; renderUsua();
      toast('Usuario eliminado','scs');
    } catch(e) {
      toast('Error al eliminar: '+e.message,'err');
    }
  });
}

async function saveUsua() {
  const cod   = document.getElementById('uf-cod').value.trim().toUpperCase();
  const pass  = document.getElementById('uf-pass').value.trim();
  const nivel = parseInt(document.getElementById('uf-nivel').value)||0;
  const grupo = (document.getElementById('uf-grupo')?.value||'').trim();
  if (!cod) { toast('El usuario es obligatorio','err'); return; }
  if (window._ue==='A' && !pass) { toast('La contraseña es obligatoria','err'); return; }
  if (nivel<1||nivel>99) { toast('El nivel debe ser entre 1 y 99','err'); return; }

  try {
    if (window._ue==='A') {
      const res = await apiPost('/usuarios/alta', { codigo:cod, password:pass, nivel, grupo });
      if (!TABLAS['USUA']) TABLAS['USUA']=[];
      TABLAS['USUA'].push({ TABLA:'USUA', CODIGO:cod, DETALLE:'••••••', NIVEL:nivel, GRUPO:grupo, user_id:res.user_id, STRING1:'', STRING2:'', STRING3:'', FECHA1:'' });
      toast('Usuario dado de alta','scs');
    } else if (window._uePropio) {
      if (pass.length < 6) { toast('La clave nueva tiene que tener al menos 6 caracteres','err'); return; }
      await apiPost('/usuarios/modificar', { codigo:cod, password:pass, nivel, grupo });
      toast('Tu clave fue cambiada. La próxima vez ingresá con la nueva.','scs');
    } else {
      // pass vacío = NO se cambia la contraseña (solo el nivel)
      await apiPost('/usuarios/modificar', { codigo:cod, password:pass, nivel, grupo });
      const idx = TABLAS['USUA'].findIndex(r=>r.CODIGO===cod);
      if(idx>=0) { TABLAS['USUA'][idx].NIVEL=nivel; TABLAS['USUA'][idx].GRUPO=grupo; TABLAS['USUA'][idx].grupo=grupo; }
      toast(pass ? 'Usuario y contraseña actualizados' : 'Usuario modificado','scs');
    }
    closeOv('ov-usua'); renderUsua();
  } catch(e) {
    console.error('saveUsua:', e);
    toast('Error: '+e.message,'err');
  }
}


// REGLAS AL MOMENTO (Ricardo, Dic 2026): si alguien cambia las reglas de los
// grupos (o los usuarios), en menos de 30 s se vuelven a leer y se aplican
// sin tener que volver a entrar al sistema.
let _sgvReglasK = null;
async function sgvReglasVigilar(){
  if(typeof usuarioActual==='undefined' || !usuarioActual || document.hidden) return;
  try{
    const r = await apiGet('/cambios');
    const k = ((r.v && r.v.reglas) || 0) + ':' + ((r.v && r.v.usuarios) || 0);
    if(_sgvReglasK === null){ _sgvReglasK = k; return; }
    if(k === _sgvReglasK) return;
    _sgvReglasK = k;
    const jAntes = JSON.stringify(window.MIS_REGLAS || {});
    const antes = new Set(((window.MIS_REGLAS && window.MIS_REGLAS.menu) || []));
    document.querySelectorAll('.dd-wrap').forEach(w => { w.style.display = ''; });
    await aplicarReglasMenu();
    const ahora = new Set(((window.MIS_REGLAS && window.MIS_REGLAS.menu) || []));
    // Botones que dejaron de estar ocultos por el grupo: se vuelven a mostrar
    antes.forEach(id => { if(id.startsWith('btn:') && !ahora.has(id))
      document.querySelectorAll(`[data-regla="${id.slice(4)}"]`).forEach(b => { b.style.display = ''; }); });
    // Sólo se avisa si a ESTE usuario le cambió algo
    if(JSON.stringify(window.MIS_REGLAS || {}) !== jAntes) toast('Se actualizaron los permisos de tu grupo', 'scs');
  }catch(e){ console.warn('sgvReglasVigilar', e); }
}
setInterval(sgvReglasVigilar, 30000);
sgvReglasVigilar();
