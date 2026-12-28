// ═══════════════════════════════════════════════════════════
// API del servidor (modelo cliente-servidor)
// Pega al server Fastify usando el token de Supabase Auth que la
// app ya obtiene al loguearse.
// ═══════════════════════════════════════════════════════════

// En producción (GitHub Pages) pega al server público de Render.
// En tu máquina (local / file://) sigue usando localhost:3000.
const API_BASE = location.hostname.endsWith('github.io')
  ? 'https://sgv-server.onrender.com'
  : 'http://localhost:3000';

// Hace un GET autenticado a tu server y devuelve el JSON
// Token de la sesión. Si no está (la PC se suspendió, se cerró sesión en otra
// pestaña, venció la renovación) se intenta RENOVAR antes de dar error, para no
// perder lo que se está cargando (Ricardo, Oct 2026).
async function _apiToken(forzar) {
  if (!forzar) {
    const { data: { session } } = await sbClient.auth.getSession();
    if (session?.access_token) return session.access_token;
  }
  try {
    const { data } = await sbClient.auth.refreshSession();
    if (data?.session?.access_token) return data.session.access_token;
  } catch (_) {}
  throw new Error('Se cerró la sesión. Abrí SGV en otra pestaña, ingresá, y volvé a esta para seguir (no recargues esta).');
}

// Hace un GET autenticado a tu server y devuelve el JSON
async function apiGet(ruta) {
  let token = await _apiToken();
  let r = await fetch(API_BASE + ruta, { headers: { Authorization: 'Bearer ' + token } });
  if (r.status === 401) {                       // token vencido: se renueva y se reintenta una vez
    token = await _apiToken(true);
    r = await fetch(API_BASE + ruta, { headers: { Authorization: 'Bearer ' + token } });
  }
  if (!r.ok) {
    const txt = await r.text();
    throw new Error('API ' + r.status + ': ' + txt);
  }
  return r.json();
}

// ── REGLA GENERAL (Ricardo, 28/12/2026): al GRABAR, en cualquier pantalla, cartel
// "Actualizando datos…" y NO se puede repetir la operación mientras tanto.
// · Mientras un POST está en curso, una capa transparente tapa la pantalla (no hay
//   doble clic posible) y se frenan Enter/Espacio; a los 250 ms aparece el cartel.
// · Si llega el MISMO POST (misma ruta y mismos datos) mientras el primero no
//   terminó, no se manda de nuevo: devuelve la respuesta del primero.
// · Sin cartel: lo que no graba (reservas de edición, consultas, IA, migración).
const _API_SIN_CARTEL = /^\/(editar\/|comp_tipos\/(des)?bloquear|facturas\/(disponibles|stock-check)|datos\/leer|ia\/|migracion\/)/;
const _apiEnCurso = new Map();
let _apiGrabando = 0, _apiCartelT = null;
function _apiTeclas(e){ if(_apiGrabando>0 && (e.key==='Enter'||e.key===' ')){ e.preventDefault(); e.stopPropagation(); } }
function _apiCartel(on){
  let ov = document.getElementById('sgv-grabando');
  if (on) {
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'sgv-grabando';
      ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:transparent;cursor:progress';
      ov.innerHTML = '<div id="sgv-grabando-c" style="display:none;background:var(--s1,#fff);color:var(--txt,#1a1a1a);border:1px solid var(--b1,#ccc);border-radius:12px;padding:16px 26px;font-size:15px;font-weight:600;box-shadow:0 8px 30px rgba(0,0,0,.18)">⏳ Actualizando datos…</div>';
      document.body.appendChild(ov);
      document.addEventListener('keydown', _apiTeclas, true);
    }
    ov.style.display = 'flex';
    clearTimeout(_apiCartelT);
    _apiCartelT = setTimeout(() => { const c = document.getElementById('sgv-grabando-c'); if (c) c.style.display = 'block'; }, 250);
  } else if (ov) {
    clearTimeout(_apiCartelT);
    ov.style.display = 'none';
    const c = document.getElementById('sgv-grabando-c'); if (c) c.style.display = 'none';
  }
}

// Hace un POST autenticado a tu server y devuelve el JSON
async function apiPost(ruta, body) {
  const clave = ruta + '|' + JSON.stringify(body || {});
  if (_apiEnCurso.has(clave)) return _apiEnCurso.get(clave);   // el mismo POST ya está en camino
  const cartel = !_API_SIN_CARTEL.test(ruta) && typeof document !== 'undefined';
  const p = (async () => {
    const enviar = tk => fetch(API_BASE + ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk },
      body: JSON.stringify(body || {})
    });
    let r = await enviar(await _apiToken());
    if (r.status === 401) r = await enviar(await _apiToken(true));
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || ('API ' + r.status));
    return data;
  })();
  _apiEnCurso.set(clave, p);
  if (cartel) { _apiGrabando++; _apiCartel(true); }
  try { return await p; }
  finally {
    _apiEnCurso.delete(clave);
    if (cartel) { _apiGrabando = Math.max(0, _apiGrabando - 1); if (!_apiGrabando) _apiCartel(false); }
  }
}

// ── TEST temporal (para correr en la consola del navegador) ──
async function probarArticulosServer() {
  const res = await apiGet('/articulos');
  console.log('✅ Artículos desde el server:', res.total);
  console.log('Primero:', res.articulos[0]);
  return res.total;
}
