// ══════════════════════════════════════════════════════════════
//  CERTIFICADOS DE RETENCIÓN IIBB — Ricardo, Dic 2026
//  Compras → 🧾 Certificados de Retenciones. Por empresa (hoy sólo Hatsu es
//  agente; Tressa queda preparada). Numeración 0000-AAAA-NNNNNN la pone el server.
//  Datos del agente: Utilidades → Empresas. Tablas: compras_tablas (CIVA CIBR CNOR CTIP).
//  Server: /certificados, /certificados/ultimo, /certificados/guardar, /certificados/borrar
//  Prefijo de nombres: crt (no repetir en otros archivos)
// ══════════════════════════════════════════════════════════════
let _crtLista = [], _crtSel = -1, _crtEditId = null, _crtEmp = null;

const _crtFmt = n => (Number(n) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _crtFec = s => { if (!s) return ''; const p = String(s).substring(0, 10).split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0].slice(-2)}` : s; };
const _crtNum = v => { let s = String(v == null ? '' : v).trim().replace(/\s|\$|%/g, ''); if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = parseFloat(s); return isNaN(n) ? 0 : n; };
const _crtV = id => document.getElementById(id)?.value ?? '';
const _crtTab = (t) => ((typeof _rgcTab !== 'undefined' && _rgcTab) ? (_rgcTab[t] || []) : []);
const _crtDet = (t, c) => _crtTab(t).find(x => x.codigo === c)?.detalle || '';
const _crtOpts = (t, sel) => _crtTab(t).map(x => `<option value="${esc(x.codigo)}"${x.codigo === sel ? ' selected' : ''}>${esc(x.codigo)} — ${esc(x.detalle)}</option>`).join('')
  + (sel && !_crtTab(t).some(x => x.codigo === sel) ? `<option value="${esc(sel)}" selected>${esc(sel)}</option>` : '');

async function _crtEmpresas() {
  if (_crtEmp) return _crtEmp;
  const r = await apiGet('/empresas'); _crtEmp = {};
  (r.empresas || []).forEach(e => { _crtEmp[e.codigo] = e; });
  return _crtEmp;
}

// ── PANTALLA ───────────────────────────────────────────────────
function renderCertRet() {
  const d = document.getElementById('crt-desde'), h = document.getElementById('crt-hasta');
  if (d && !d.value) { const t = new Date(); d.value = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-01`; }
  if (h && !h.value) h.value = new Date().toISOString().substring(0, 10);
  crtConsultar();
}
async function crtConsultar() {
  const body = document.getElementById('crt-body'); if (!body) return;
  const emp = _crtV('crt-emp') || 'H', q = _crtV('crt-q').trim();
  body.innerHTML = '<div class="empty" style="margin-top:30px">⏳ Cargando…</div>';
  try {
    if (typeof _rgcTablas === 'function') await _rgcTablas();
    const r = await apiGet(`/certificados?empresa=${emp}&desde=${_crtV('crt-desde')}&hasta=${_crtV('crt-hasta')}` + (q ? '&q=' + encodeURIComponent(q) : ''));
    if (!r.ok) { body.innerHTML = `<div class="empty">${esc(r.error || 'Error')}</div>`; return; }
    _crtLista = r.certificados || []; _crtSel = _crtLista.length - 1;
    _crtPintar(true);
  } catch (e) { console.error(e); body.innerHTML = '<div class="empty">Error al consultar</div>'; }
}
function _crtPintar(alFinal) {
  const body = document.getElementById('crt-body'); if (!body) return;
  const L = _crtLista;
  if (!L.length) { body._vN = 0; body._vFn = null; body.innerHTML = '<div class="empty" style="margin-top:30px">Sin certificados en el período</div>'; _crtTot(); return; }
  sgvVirtual(body, L.length, i => {
    const c = L[i];
    return `<div class="crt-tr${i === _crtSel ? ' sel' : ''}" data-idx="${i}" onclick="crtSel(${i})" ondblclick="crtImprimir()">` +
      `<span class="m">${esc(c.nro)}</span><span class="m">${_crtFec(c.fecha)}</span><span class="m">${esc(c.cuit || '')}</span>` +
      `<span class="tx" title="${esc(c.razon)}">${esc(c.razon || '')}</span>` +
      `<span title="${esc(_crtDet('CNOR', c.norma))}">${esc(c.norma || '')}</span>` +
      `<span class="m">${esc(c.letcomp || '')}-${esc(c.precomp || '')}-${esc(c.nrocomp || '')}</span>` +
      `<span class="r m">${_crtFmt(c.moncomp)}</span><span class="r m">${_crtFmt(c.impsuje)}</span>` +
      `<span class="r m">${String(c.alicuota ?? '').replace('.', ',')}%</span><span class="r m"><b>${_crtFmt(c.monto)}</b></span></div>`;
  });
  sgvVirtualRefrescar(body);
  if (alFinal && _crtSel >= 0) sgvVirtualIr(body, _crtSel, false);
  _crtTot();
}
function _crtTot() {
  const el = document.getElementById('crt-tot'); if (!el) return;
  const t = _crtLista.reduce((s, c) => s + (Number(c.monto) || 0), 0);
  el.innerHTML = `${_crtLista.length} certificado(s) · Total retenido <b>$ ${_crtFmt(t)}</b>`;
}
function crtSel(i) {
  _crtSel = i;
  document.querySelectorAll('#crt-body .crt-tr').forEach(el => el.classList.toggle('sel', Number(el.dataset.idx) === i));
}
document.addEventListener('keydown', e => {
  const pg = document.querySelector('.page.active');
  if (!pg || pg.id !== 'page-cret' || document.querySelector('.ov.open')) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  const n = _crtLista.length; if (!n) return;
  let i = _crtSel;
  if (e.key === 'ArrowDown') i = Math.min(n - 1, i + 1);
  else if (e.key === 'ArrowUp') i = Math.max(0, i - 1);
  else if (e.key === 'Home') i = 0; else if (e.key === 'End') i = n - 1;
  else if (e.key === 'Enter') { e.preventDefault(); crtModif(); return; }
  else return;
  e.preventDefault(); sgvVirtualIr(document.getElementById('crt-body'), i, false); crtSel(i);
});

// ── FORMULARIO ─────────────────────────────────────────────────
function _crtOv() {
  let ov = document.getElementById('ov-cret'); if (ov) return ov;
  ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'ov-cret';
  ov.innerHTML = `<div class="modal" style="width:820px;max-width:97vw">
    <div class="mhd" style="padding:7px 16px"><div class="mtit"><span id="crt-mtit">Certificado</span><span class="mtag tag-a" id="crt-mtag">ALTA</span></div>
      <button class="mcls" onclick="closeOv('ov-cret')">✕</button></div>
    <div class="mbdy crt-f" id="crt-fbody" style="max-height:80vh;overflow:auto;padding:10px 16px"></div>
    <div class="mft" style="justify-content:flex-end;gap:8px;padding:6px 16px">
      <button class="btn" onclick="closeOv('ov-cret')">Cancelar</button>
      <button class="btn pri" id="crt-save" onclick="crtGuardar()">💾 Guardar e imprimir</button></div></div>`;
  document.body.appendChild(ov); return ov;
}
function _crtForm(c, modo) {
  const ov = _crtOv();
  _crtEditId = modo === 'modif' ? c.id : null;
  document.getElementById('crt-mtit').textContent = modo === 'modif' ? `Certificado N° ${c.nro}` : 'Nuevo certificado de retención';
  document.getElementById('crt-mtag').textContent = modo === 'modif' ? 'MODIFICACIÓN' : 'ALTA';
  const emp = c.empresa || _crtV('crt-emp') || 'H', hoy = new Date().toISOString().substring(0, 10);
  const f = (lbl, html, w) => `<div class="fgrp"${w ? ` style="grid-column:span ${w}"` : ''}><label class="flbl2">${lbl}</label>${html}</div>`;
  const inp = (id, v, ex = '') => { const m = / class="finp m"/.test(ex); return `<input class="finp${m ? ' m' : ''}" id="${id}" value="${esc(v ?? '')}" ${ex.replace(' class="finp m"', '').replace('class="finp m" ', '')}>`; };
  const num = (id, v, ex = '') => `<input class="finp r m" id="${id}" value="${v ? _crtFmt(v) : ''}" onfocus="this.select()" onchange="this.value=this.value?_crtFmt(_crtNum(this.value)):'';crtCalc()" ${ex}>`;
  const sec = t => `<div class="rgc-sec">${t}</div>`;
  document.getElementById('crt-fbody').innerHTML = `
    <div class="crt-g">
      ${f('Empresa (agente)', `<select class="finp" id="crt-f-emp"><option value="H"${emp === 'H' ? ' selected' : ''}>Hatsu</option><option value="T"${emp === 'T' ? ' selected' : ''}>Tressa</option></select>`)}
      ${f('Certificado N°', `<input class="finp m" value="${modo === 'modif' ? esc(c.nro) : '(automático)'}" readonly style="opacity:.7">`)}
      ${f('Fecha', `<input class="finp" type="date" id="crt-f-fecha" value="${modo === 'modif' ? (c.fecha || '') : hoy}">`)}
    </div>
    ${sec('Datos del contribuyente')}
    <div class="crt-g">
      ${f('CUIT', inp('crt-f-cuit', c.cuit, 'class="finp m" maxlength="13" onchange="crtCuit()" placeholder="Tipeá el CUIT y completa solo"'))}
      ${f('Situación frente al IVA', `<select class="finp" id="crt-f-civa">${_crtOpts('CIVA', c.cativa || '1')}</select>`)}
      ${f('I.Brutos N°', inp('crt-f-nroib', c.nroib, 'maxlength="15"'))}
      ${f('Situación frente a IB', `<select class="finp" id="crt-f-sitib">${_crtOpts('CIBR', c.sitib || '2')}</select>`)}
      ${f('Razón social', inp('crt-f-razon', c.razon, 'maxlength="40" style="text-transform:uppercase"'), 2)}
      ${f('Dirección', inp('crt-f-direc', c.direc, 'maxlength="40" style="text-transform:uppercase"'), 2)}
      ${f('Localidad', inp('crt-f-loc', c.localidad, 'maxlength="30" style="text-transform:uppercase"'))}
      ${f('Provincia', inp('crt-f-prov', c.provincia, 'maxlength="30" style="text-transform:uppercase"'))}
    </div>
    ${sec('Datos de la retención')}
    <div class="crt-g">
      ${f('Régimen', `<select class="finp" id="crt-f-norma">${_crtOpts('CNOR', c.norma || '13')}</select>`, 2)}
      ${f('Retención sobre comprobante', `<select class="finp" id="crt-f-tcomp">${_crtOpts('CTIP', c.tipocomp || '01')}</select>`)}
      ${f('Fecha comprobante', `<input class="finp" type="date" id="crt-f-fcomp" value="${modo === 'modif' ? (c.feccomp || '') : ''}">`)}
      ${f('Letra', inp('crt-f-let', modo === 'modif' ? c.letcomp : (c.letcomp || 'A'), 'maxlength="1" style="text-transform:uppercase"'))}
      ${f('Punto de venta', inp('crt-f-pv', modo === 'modif' ? c.precomp : (c.precomp || ''), 'class="finp m" maxlength="5"'))}
      ${f('Número', inp('crt-f-nro', modo === 'modif' ? c.nrocomp : '', 'class="finp m" maxlength="12"'), 2)}
      ${f('Monto total del comprobante', num('crt-f-total', modo === 'modif' ? c.moncomp : 0), 2)}
      ${f('Monto sujeto a retención', num('crt-f-suje', modo === 'modif' ? c.impsuje : 0), 2)}
      ${f('Otros conceptos', `<input class="finp r m" id="crt-f-otros" readonly style="opacity:.8" value="${modo === 'modif' ? _crtFmt(c.impotros) : ''}">`, 2)}
      ${f('Alícuota %', `<input class="finp r m" id="crt-f-alic" value="${c.alicuota ? String(c.alicuota).replace('.', ',') : ''}" onfocus="this.select()" onchange="crtCalc()">`)}
      ${f('<b>Retención $</b>', `<input class="finp r m" id="crt-f-monto" readonly style="font-weight:700">`, 3)}
    </div>`;
  ov.classList.add('open'); crtCalc();
  setTimeout(() => document.getElementById(modo === 'alta' ? 'crt-f-cuit' : 'crt-f-nro')?.focus(), 80);
}
function crtCalc() {
  const t = _crtNum(_crtV('crt-f-total')), s = _crtNum(_crtV('crt-f-suje')), a = _crtNum(_crtV('crt-f-alic'));
  const o = document.getElementById('crt-f-otros'); if (o) o.value = t || s ? _crtFmt(Math.round((t - s) * 100) / 100) : '';
  const m = document.getElementById('crt-f-monto'); if (m) m.value = s && a ? _crtFmt(Math.round(s * a) / 100) : '';
}
async function crtCuit() {
  const d = _crtV('crt-f-cuit').replace(/\D/g, ''); if (d.length !== 11) return;
  document.getElementById('crt-f-cuit').value = `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
  try {
    const r = await apiGet('/certificados/ultimo?cuit=' + d), c = r && r.certificado;
    if (!c) { toast('CUIT nuevo: completá los datos del contribuyente', 'ok'); return; }
    const set = (id, v) => { const e = document.getElementById(id); if (e && v != null && v !== '') e.value = v; };
    set('crt-f-razon', c.razon); set('crt-f-direc', c.direc); set('crt-f-loc', c.localidad); set('crt-f-prov', c.provincia);
    set('crt-f-nroib', c.nroib); set('crt-f-civa', c.cativa); set('crt-f-sitib', c.sitib); set('crt-f-norma', c.norma);
    set('crt-f-tcomp', c.tipocomp); set('crt-f-let', c.letcomp); set('crt-f-pv', c.precomp);
    if (c.alicuota) set('crt-f-alic', String(c.alicuota).replace('.', ','));
    crtCalc(); toast('Datos del último certificado de ' + c.razon, 'ok');
    document.getElementById('crt-f-nro')?.focus();
  } catch (e) { console.warn(e); }
}
async function crtAlta() { if (typeof _rgcTablas === 'function') await _rgcTablas(); _crtForm({ empresa: _crtV('crt-emp') || 'H' }, 'alta'); }
async function crtModif() { const c = _crtLista[_crtSel]; if (!c) { toast('Elegí un certificado', 'err'); return; } if (typeof _rgcTablas === 'function') await _rgcTablas(); _crtForm(c, 'modif'); }
async function crtDuplicar() { const c = _crtLista[_crtSel]; if (!c) { toast('Elegí el certificado a duplicar', 'err'); return; } if (typeof _rgcTablas === 'function') await _rgcTablas(); _crtForm(c, 'dup'); }

async function crtGuardar() {
  const btn = document.getElementById('crt-save');
  const b = { id: _crtEditId, empresa: _crtV('crt-f-emp'), fecha: _crtV('crt-f-fecha'), cuit: _crtV('crt-f-cuit'),
    cativa: _crtV('crt-f-civa'), razon: _crtV('crt-f-razon'), direc: _crtV('crt-f-direc'), localidad: _crtV('crt-f-loc'),
    provincia: _crtV('crt-f-prov'), nroib: _crtV('crt-f-nroib'), sitib: _crtV('crt-f-sitib'), norma: _crtV('crt-f-norma'),
    tipocomp: _crtV('crt-f-tcomp'), letcomp: _crtV('crt-f-let'), precomp: _crtV('crt-f-pv'), nrocomp: _crtV('crt-f-nro'),
    feccomp: _crtV('crt-f-fcomp'), moncomp: _crtNum(_crtV('crt-f-total')), impsuje: _crtNum(_crtV('crt-f-suje')),
    impotros: _crtNum(_crtV('crt-f-otros')), alicuota: _crtNum(_crtV('crt-f-alic')) };
  if (btn) btn.disabled = true;
  try {
    const r = await apiPost('/certificados/guardar', b);
    if (!r.ok) { toast(r.error || 'No se pudo grabar', 'err'); return; }
    const c = r.certificado;
    closeOv('ov-cret');
    const i = _crtLista.findIndex(x => x.id === c.id);
    if (i >= 0) { _crtLista[i] = c; _crtSel = i; } else { _crtLista.push(c); _crtSel = _crtLista.length - 1; }
    _crtPintar(true);
    toast(`Certificado ${c.nro} grabado`, 'ok');
    crtImprimir(c);
  } catch (e) { console.error(e); toast('Error al grabar', 'err'); }
  finally { if (btn) btn.disabled = false; }
}
async function crtBorrar() {
  const c = _crtLista[_crtSel]; if (!c) { toast('Elegí un certificado', 'err'); return; }
  if (!confirm(`¿Borrar el certificado ${c.nro} de ${c.razon} por $ ${_crtFmt(c.monto)}?\nOjo: el número queda salteado.`)) return;
  const r = await apiPost('/certificados/borrar', { id: c.id });
  if (!r.ok) { toast(r.error || 'No se pudo borrar', 'err'); return; }
  _crtLista.splice(_crtSel, 1); _crtSel = Math.min(_crtSel, _crtLista.length - 1); _crtPintar(false); toast('Borrado', 'ok');
}

// ── IMPRESIÓN (igual al certificado del DOS) ───────────────────
async function crtImprimir(cert) {
  const c = cert || _crtLista[_crtSel]; if (!c) { toast('Elegí un certificado', 'err'); return; }
  if (typeof _rgcTablas === 'function') await _rgcTablas();
  const E = (await _crtEmpresas())[c.empresa] || {};
  if (!E.razon || !E.cuit) { toast(`Faltan los datos de agente de ${c.empresa === 'T' ? 'Tressa' : 'Hatsu'} (Utilidades → Empresas)`, 'err'); return; }
  const linea = '<div class="ln"></div>';
  const par = (l, v, l2, v2) => `<tr><td class="l">${l}</td><td class="v">${esc(v || '')}</td><td class="s">*</td><td class="l">${l2}</td><td class="v">${esc(v2 || '')}</td></tr>`;
  const tipo = (_crtDet('CTIP', c.tipocomp) || 'COMPROBANTE').toUpperCase();
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Certificado ${esc(c.nro)}</title><style>
    @page{size:A4;margin:14mm}
    body{font-family:"Courier New",Courier,monospace;font-size:12.5px;color:#000;margin:0}
    .ln{border-top:1.5px solid #000;margin:6px 0}
    .hd{display:flex;justify-content:space-between;font-weight:700;font-size:14px;padding:4px 0}
    table{border-collapse:collapse;width:100%} td{padding:3px 0;vertical-align:top}
    .l{color:#333;white-space:nowrap;padding-right:6px} .v{font-weight:700} .s{width:16px;text-align:center}
    .sub{display:flex;justify-content:space-between;text-decoration:underline;margin:10px 0 8px}
    .row{display:flex;gap:40px;padding:6px 0} b{font-weight:700}
    .imp td{padding:4px 0} .imp .r{text-align:right;font-weight:700;width:180px}
    .firma{margin-top:70px;display:flex;justify-content:flex-end} .firma div{border-top:1px solid #000;width:260px;text-align:center;padding-top:4px}
  </style></head><body>
    ${linea}<div class="hd"><span>CERTIFICADO RETENCION INGRESOS BRUTOS</span><span>N°${esc(c.nro)} &nbsp; ${_crtFec(c.fecha)}</span></div>${linea}
    <div class="sub"><span>AGENTE DE RETENCION: N°${esc(E.agente_ret || '')}</span><span>DATOS DEL CONTRIBUYENTE SUJETO A RETENCION:</span></div>
    <table>
      ${par('RAZON SOCIAL:', E.razon, 'RAZON SOCIAL:', c.razon)}
      <tr><td colspan="5" style="height:8px"></td></tr>
      ${par('CUIT &nbsp; &nbsp; :', E.cuit, 'CUIT &nbsp; &nbsp; :', c.cuit)}
      ${par('N°Inscrip.IB:', E.iibb, 'N°Inscrip.IB:', c.nroib)}
      <tr><td colspan="5" style="height:8px"></td></tr>
      ${par('DIRECCION &nbsp;:', E.direccion, 'DIRECCION &nbsp;:', c.direc)}
      ${par('LOCALIDAD &nbsp;:', E.localidad, 'LOCALIDAD &nbsp;:', c.localidad)}
      ${par('PROVINCIA &nbsp;:', E.provincia, 'PROVINCIA &nbsp;:', c.provincia)}
    </table>
    <div style="height:14px"></div>${linea}
    <div class="row"><span>REGIMEN &nbsp; &nbsp; : <b>${esc(_crtDet('CNOR', c.norma) || c.norma)}</b></span><span>ALICUOTA: <b>${String(c.alicuota ?? '').replace('.', ',')}%</b></span></div>${linea}
    <div class="row"><span>COMPROBANTE QUE ORIGINA LA RETENCION: <b>${esc(tipo)} N°${esc(c.letcomp || '')}-${esc(c.precomp || '')}-${String(c.nrocomp || '').padStart(6, '0')}</b> &nbsp; <b>${_crtFec(c.feccomp)}</b></span></div>${linea}
    <table class="imp" style="width:auto;margin-top:6px">
      <tr><td class="l">MONTO TOTAL DEL COMPROBANTE</td><td class="r">$ ${_crtFmt(c.moncomp)}</td></tr>
      <tr><td class="l">MONTO SUJETO A RETENCION</td><td class="r">$ ${_crtFmt(c.impsuje)}</td></tr>
      <tr><td class="l">OTROS CONCEPTOS</td><td class="r">$ ${_crtFmt(c.impotros)}</td></tr>
      <tr><td class="l"><b>IMPORTE RETENIDO (${String(c.alicuota ?? '').replace('.', ',')}%)</b></td><td class="r" style="font-size:14px">$ ${_crtFmt(c.monto)}</td></tr>
    </table>${linea}
    <div class="firma"><div>Firma y sello del agente de retención</div></div>
    <script>window.onload=function(){setTimeout(function(){window.print()},250)}<\/script>
  </body></html>`;
  const w = window.open('', '_blank');
  if (!w) { toast('El navegador bloqueó la ventana de impresión', 'err'); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

// Estilos propios
(function () {
  const st = document.createElement('style');
  st.textContent = `
    #crt-head,.crt-tr{display:grid;grid-template-columns:140px 68px 116px 1fr 50px 150px 118px 118px 62px 112px;gap:6px;align-items:center;padding:0 10px;white-space:nowrap}
    #crt-head{background:#1e3a6e;color:#fff;font-size:11px;font-weight:600;height:30px;position:sticky;top:0;z-index:1}
    .crt-tr{height:28px;font-size:12px;border-bottom:1px solid var(--b1);cursor:pointer}
    .crt-tr span{overflow:hidden;text-overflow:ellipsis} .crt-tr.sel{background:#dbe7ff}
    .crt-tr .m,.crt-f .m{font-family:var(--mono)} .crt-tr .r,#crt-head .r,.crt-f .r{text-align:right}
    .crt-f .fgrp{gap:1px} .crt-f .flbl2{font-size:10px} .crt-f .finp{padding:5px 8px;font-size:13px}
    .crt-g{display:grid;grid-template-columns:repeat(4,1fr);gap:6px 10px}`;
  document.head.appendChild(st);
})();
