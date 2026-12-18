// ══════════════════════════════════════════════════════════════
//  REGISTRO DE COMPRAS (IVA) — Ricardo, Dic 2026
//  Compras → 📒 Registro de Compras. Un comprobante con VARIAS alícuotas y
//  VARIAS percepciones (en el DOS era un renglón por cada una).
//  Sin tabla de proveedores: ⧉ Duplicar, o tipear el CUIT y completa solo con
//  el último comprobante de ese vendedor.
//  Server: /compras, /compras/tablas, /compras/ultimo, /compras/guardar, /compras/borrar
//  Prefijo de nombres: rgc (no repetir en otros archivos)
// ══════════════════════════════════════════════════════════════
let _rgcLista = [], _rgcSel = -1, _rgcTab = null, _rgcEdit = null;

const _rgcR2 = n => Math.round((Number(n) || 0) * 100) / 100;
const _rgcFmt = n => (Number(n) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Importes tipeados: "1.234,56" · "1234,56" · un solo "." sin coma = decimal (teclado numérico)
function _rgcNum(v) {
  let s = String(v == null ? '' : v).trim().replace(/\s|\$/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = parseFloat(s); return isNaN(n) ? 0 : n;
}
const _rgcFec = s => { if (!s) return ''; const p = String(s).substring(0, 10).split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0].slice(-2)}` : s; };
const _rgcEsc = s => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s));

async function _rgcTablas() {
  if (_rgcTab) return _rgcTab;
  const r = await apiGet('/compras/tablas');
  _rgcTab = {};
  (r.tablas || []).forEach(t => { (_rgcTab[t.tabla] ||= []).push(t); });
  return _rgcTab;
}
const _rgcDet = (tabla, cod) => ((_rgcTab || {})[tabla] || []).find(x => x.codigo === cod)?.detalle || '';
function _rgcOpts(tabla, sel, vacio) {
  const L = ((_rgcTab || {})[tabla] || []);
  const falta = sel && !L.some(x => x.codigo === sel);
  return (vacio ? `<option value="">${vacio}</option>` : '') +
    L.map(x => `<option value="${_rgcEsc(x.codigo)}"${x.codigo === sel ? ' selected' : ''}>${_rgcEsc(x.codigo)} — ${_rgcEsc(x.detalle)}</option>`).join('') +
    (falta ? `<option value="${_rgcEsc(sel)}" selected>${_rgcEsc(sel)} — (no está en la tabla)</option>` : '');
}
const _rgcNeto = c => (c.compras_alic || []).reduce((t, a) => t + (Number(a.neto) || 0), 0);
const _rgcIva  = c => (c.compras_alic || []).reduce((t, a) => t + (Number(a.iva) || 0), 0);
const _rgcPerc = c => (c.compras_perc || []).reduce((t, p) => t + (Number(p.importe) || 0), 0);

// ── PANTALLA ───────────────────────────────────────────────────
function renderRegCompras() {
  const d = document.getElementById('rgc-desde'), h = document.getElementById('rgc-hasta');
  if (d && !d.value) { const t = new Date(); d.value = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-01`; }
  if (h && !h.value) { const t = new Date(); const u = new Date(t.getFullYear(), t.getMonth() + 1, 0); h.value = `${u.getFullYear()}-${String(u.getMonth() + 1).padStart(2, '0')}-${String(u.getDate()).padStart(2, '0')}`; }
  rgcConsultar();
}

async function rgcConsultar() {
  const body = document.getElementById('rgc-body'); if (!body) return;
  const emp = document.getElementById('rgc-emp')?.value || 'H';
  const de = document.getElementById('rgc-desde')?.value || '', ha = document.getElementById('rgc-hasta')?.value || '';
  const q = (document.getElementById('rgc-q')?.value || '').trim();
  body.innerHTML = '<div class="empty" style="margin-top:30px">⏳ Cargando…</div>';
  try {
    await _rgcTablas();
    const r = await apiGet(`/compras?empresa=${emp}&desde=${de}&hasta=${ha}` + (q ? '&q=' + encodeURIComponent(q) : ''));
    if (!r.ok) { body.innerHTML = `<div class="empty">${_rgcEsc(r.error || 'Error')}</div>`; return; }
    _rgcLista = r.compras || []; _rgcSel = _rgcLista.length ? _rgcLista.length - 1 : -1;
    _rgcPintar(true);
  } catch (e) { console.error(e); body.innerHTML = '<div class="empty">Error al consultar</div>'; }
}

const _RGC_COLS = '62px 64px 64px 150px 170px 96px 1fr 104px 96px 90px 108px 60px';
function _rgcPintar(alFinal) {
  const body = document.getElementById('rgc-body'); if (!body) return;
  const L = _rgcLista;
  if (!L.length) { body._vN = 0; body._vFn = null; body.innerHTML = '<div class="empty" style="margin-top:30px">Sin comprobantes en el período</div>'; _rgcTotales(); return; }
  const fila = i => {
    const c = L[i], neg = (_rgcTab?.TCOM || []).find(x => x.codigo === c.comptipo)?.string1 === '-';
    const cl = neg ? ' style="color:#c0392b"' : '';
    return `<div class="rgc-tr${i === _rgcSel ? ' sel' : ''}" data-idx="${i}" onclick="rgcSel(${i})" ondblclick="rgcModif()">` +
      `<span class="m">${c.nroint ?? ''}</span><span class="m">${_rgcFec(c.fecha_cont)}</span><span class="m">${_rgcFec(c.fecha)}</span>` +
      `<span title="${_rgcEsc(_rgcDet('TCOM', c.comptipo))}">${_rgcEsc(c.comptipo)} ${_rgcEsc(_rgcDet('TCOM', c.comptipo)).slice(0, 16)}</span>` +
      `<span class="m">${_rgcEsc(c.puntovta || '')}-${_rgcEsc(String(c.compnro || '').replace(/^0+(?=\d{8})/, ''))}</span>` +
      `<span class="m">${_rgcEsc(c.vendnro || '')}</span><span class="tx" title="${_rgcEsc(c.vendnom)}">${_rgcEsc(c.vendnom || '')}</span>` +
      `<span class="r m"${cl}>${_rgcFmt(_rgcNeto(c))}</span><span class="r m"${cl}>${_rgcFmt(_rgcIva(c))}</span>` +
      `<span class="r m"${cl}>${_rgcFmt(_rgcPerc(c))}</span><span class="r m"${cl}><b>${_rgcFmt(c.imp_total)}</b></span>` +
      `<span class="m" title="${_rgcEsc(_rgcDet('CTAC', c.cuenta))}">${_rgcEsc(c.cuenta || '')}</span></div>`;
  };
  sgvVirtual(body, L.length, fila);
  sgvVirtualRefrescar(body);
  if (alFinal && _rgcSel >= 0) sgvVirtualIr(body, _rgcSel, false);
  _rgcTotales();
}
function _rgcTotales() {
  const el = document.getElementById('rgc-tot'); if (!el) return;
  let ne = 0, iv = 0, pe = 0, to = 0;
  _rgcLista.forEach(c => {
    const s = (_rgcTab?.TCOM || []).find(x => x.codigo === c.comptipo)?.string1 === '-' ? -1 : 1;
    ne += s * _rgcNeto(c); iv += s * _rgcIva(c); pe += s * _rgcPerc(c); to += s * (Number(c.imp_total) || 0);
  });
  el.innerHTML = `${_rgcLista.length} comprobante(s) · Neto <b>${_rgcFmt(ne)}</b> · IVA <b>${_rgcFmt(iv)}</b> · Percepciones <b>${_rgcFmt(pe)}</b> · Total <b>${_rgcFmt(to)}</b> <span style="color:var(--t3)">(las NC restan)</span>`;
}
function rgcSel(i) {
  _rgcSel = i;
  const body = document.getElementById('rgc-body');
  body?.querySelectorAll('.rgc-tr').forEach(el => el.classList.toggle('sel', Number(el.dataset.idx) === i));
}
document.addEventListener('keydown', e => {
  const pg = document.querySelector('.page.active');
  if (!pg || pg.id !== 'page-regc' || document.querySelector('.ov.open')) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  const n = _rgcLista.length; if (!n) return;
  let i = _rgcSel;
  if (e.key === 'ArrowDown') i = Math.min(n - 1, i + 1);
  else if (e.key === 'ArrowUp') i = Math.max(0, i - 1);
  else if (e.key === 'PageDown') i = Math.min(n - 1, i + 15);
  else if (e.key === 'PageUp') i = Math.max(0, i - 15);
  else if (e.key === 'Home') i = 0;
  else if (e.key === 'End') i = n - 1;
  else if (e.key === 'Enter') { e.preventDefault(); rgcModif(); return; }
  else return;
  e.preventDefault(); rgcSel(i); sgvVirtualIr(document.getElementById('rgc-body'), i, false); rgcSel(i);
});

// ── FORMULARIO ─────────────────────────────────────────────────
function _rgcOv() {
  let ov = document.getElementById('ov-regc');
  if (ov) return ov;
  ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'ov-regc';
  ov.innerHTML = `<div class="modal" style="width:980px;max-width:97vw">
    <div class="mhd" style="padding:7px 16px"><div class="mtit"><span id="rgc-mtit">Comprobante de compra</span><span class="mtag tag-a" id="rgc-mtag">ALTA</span></div>
      <button class="mcls" onclick="closeOv('ov-regc')">✕</button></div>
    <div class="mbdy rgc-f" id="rgc-fbody" style="max-height:78vh;overflow:auto;padding:10px 16px"></div>
    <div class="mft" style="justify-content:space-between;padding:6px 16px">
      <span id="rgc-dif" style="font-size:13px"></span>
      <div style="display:flex;gap:8px"><button class="btn" onclick="closeOv('ov-regc')">Cancelar</button>
      <button class="btn pri" id="rgc-save" onclick="rgcGuardar()">💾 Guardar</button></div>
    </div></div>`;
  document.body.appendChild(ov);
  return ov;
}
const _rgcV = id => document.getElementById(id)?.value ?? '';
const _rgcInpN = (id, v, extra = '') => `<input class="finp r" id="${id}" value="${v ? _rgcFmt(v) : ''}" onfocus="this.select()" onchange="this.value=this.value?_rgcFmt(_rgcNum(this.value)):'';rgcRecalc()" ${extra}>`;

function _rgcForm(c, modo) {
  const ov = _rgcOv();
  _rgcEdit = { id: modo === 'modif' ? c.id : null };
  document.getElementById('rgc-mtit').textContent = modo === 'modif' ? `Modificar compra N° ${c.nroint}` : (modo === 'dup' ? 'Nuevo (copia)' : 'Nuevo comprobante de compra');
  const tag = document.getElementById('rgc-mtag'); tag.textContent = modo === 'modif' ? 'MODIFICACIÓN' : 'ALTA';
  const emp = c.empresa || document.getElementById('rgc-emp')?.value || 'H';
  const hoy = new Date().toISOString().substring(0, 10);
  const sec = t => `<div class="rgc-sec">${t}</div>`;
  const f = (lbl, html, w) => `<div class="fgrp"${w ? ` style="grid-column:span ${w}"` : ''}><label class="flbl2">${lbl}</label>${html}</div>`;
  document.getElementById('rgc-fbody').innerHTML = `
    <div class="rgc-g">
      ${f('Empresa', `<select class="finp" id="rgc-f-emp"><option value="H"${emp === 'H' ? ' selected' : ''}>Hatsu</option><option value="T"${emp === 'T' ? ' selected' : ''}>Tressa</option></select>`)}
      ${f('N° interno', `<input class="finp" value="${modo === 'modif' ? c.nroint : '(automático)'}" readonly style="opacity:.7">`)}
      ${f('Fecha comprobante', `<input class="finp" type="date" id="rgc-f-fecha" value="${modo === 'modif' ? (c.fecha || '') : hoy}">`)}
      ${f('Fecha contable', `<input class="finp" type="date" id="rgc-f-fcont" value="${modo === 'modif' ? (c.fecha_cont || '') : ''}" title="Período del libro (vacío = la del comprobante)">`)}
    </div>
    ${sec('Comprobante')}
    <div class="rgc-g">
      ${f('Tipo de comprobante', `<select class="finp" id="rgc-f-tipo">${_rgcOpts('TCOM', c.comptipo || '01', '— Elegí —')}</select>`, 2)}
      ${f('Punto de venta', `<input class="finp m" id="rgc-f-pv" maxlength="5" value="${_rgcEsc(modo === 'dup' ? (c.puntovta || '') : (c.puntovta || ''))}">`)}
      ${f('Número', `<input class="finp m" id="rgc-f-nro" maxlength="20" value="${modo === 'modif' ? _rgcEsc(String(c.compnro || '').replace(/^0+(?=\d)/, '')) : ''}">`)}
      ${f('C.A.I. / CAE', `<input class="finp m" id="rgc-f-cai" maxlength="14" value="${modo === 'modif' ? _rgcEsc(c.cai || '') : ''}">`, 2)}
      ${f('Vto. CAI', `<input class="finp" type="date" id="rgc-f-caivto" value="${modo === 'modif' ? (c.cai_vto || '') : ''}">`)}
      ${f('Controlador fiscal', `<input class="finp" id="rgc-f-fiscal" maxlength="1" value="${_rgcEsc(c.fiscal || '')}">`)}
    </div>
    ${sec('Vendedor')}
    <div class="rgc-g">
      ${f('Documento', `<select class="finp" id="rgc-f-doc">${_rgcOpts('DOCU', c.venddoc || '80')}</select>`)}
      ${f('N° (CUIT)', `<input class="finp m" id="rgc-f-cuit" maxlength="13" value="${_rgcEsc(c.vendnro || '')}" onchange="rgcCuit()" placeholder="Tipeá el CUIT y completa solo">`)}
      ${f('Denominación', `<input class="finp" id="rgc-f-nom" maxlength="30" value="${_rgcEsc(c.vendnom || '')}" style="text-transform:uppercase">`, 3)}
      ${f('Tipo responsable', `<select class="finp" id="rgc-f-resp">${_rgcOpts('RESP', c.tiporesp || '01', '—')}</select>`, 2)}
      ${f('Moneda', `<select class="finp" id="rgc-f-mon">${_rgcOpts('MONE', c.moneda || 'PES')}</select>`)}
      ${f('Tipo de cambio', _rgcInpN('rgc-f-tc', c.tipocambio))}
    </div>
    ${sec('Importación <span style="font-weight:400;color:var(--t3)">(sólo despachos)</span>')}
    <div class="rgc-g">
      ${f('Aduana', `<select class="finp" id="rgc-f-adua">${_rgcOpts('ADUA', c.aduana || '000', '—')}</select>`, 2)}
      ${f('Destinación', `<select class="finp" id="rgc-f-dest">${_rgcOpts('DEST', c.destino || '', '—')}</select>`, 2)}
      ${f('N° despacho', `<input class="finp m" id="rgc-f-desp" maxlength="6" value="${modo === 'modif' ? _rgcEsc(c.despacho || '') : ''}">`)}
      ${f('Dígito', `<input class="finp m" id="rgc-f-dig" maxlength="1" value="${modo === 'modif' ? _rgcEsc(c.digito || '') : ''}">`)}
      ${f('Operación', `<input class="finp m" id="rgc-f-ope" maxlength="1" value="${_rgcEsc(c.codope || '')}">`)}
    </div>
    ${sec('Importes')}
    <div class="rgc-imp">
      <div>
        <div class="rgc-sub">IVA por alícuota <button class="btn" style="padding:1px 8px;font-size:11px" onclick="rgcAddAlic()">＋ Alícuota</button></div>
        <div class="rgc-mh"><span>%</span><span class="r">Neto gravado</span><span class="r">IVA</span><span></span></div>
        <div id="rgc-alic"></div>
        <div class="rgc-2">${f('No gravado', _rgcInpN('rgc-f-nograv', c.imp_nograv))}${f('Exento', _rgcInpN('rgc-f-exento', c.imp_exento))}</div>
      </div>
      <div>
        <div class="rgc-sub">Percepciones <button class="btn" style="padding:1px 8px;font-size:11px" onclick="rgcAddPerc()">＋ Percepción</button></div>
        <div class="rgc-mh" style="grid-template-columns:150px 1fr 110px 24px"><span>Tipo</span><span>Jurisdicción (IIBB)</span><span class="r">Importe</span><span></span></div>
        <div id="rgc-perc"></div>
      </div>
    </div>
    <div class="rgc-g" style="margin-top:8px">
      ${f('<b>Importe total</b>', _rgcInpN('rgc-f-total', c.imp_total, 'style="font-weight:700"'), 2)}
      <div class="fgrp" style="align-self:end"><button class="btn" onclick="rgcTotalSuma()" title="Pone como total la suma de lo cargado">= Suma</button></div>
    </div>
    ${sec('Imputación')}
    <div class="rgc-g">
      ${f('Concepto', `<input class="finp" id="rgc-f-conc" maxlength="30" value="${_rgcEsc(c.concepto || '')}" style="text-transform:uppercase">`, 3)}
      ${f('Cuenta', `<select class="finp" id="rgc-f-cta">${_rgcOpts('CTAC', c.cuenta || '', '— Elegí —')}</select>`, 3)}
    </div>`;
  const A = (c.compras_alic || []).length ? c.compras_alic : [{ alicuota: 21, neto: 0, iva: 0 }];
  document.getElementById('rgc-alic').innerHTML = '';
  A.forEach(a => rgcAddAlic(modo === 'dup' ? { alicuota: a.alicuota } : a));
  document.getElementById('rgc-perc').innerHTML = '';
  (c.compras_perc || []).forEach(p => rgcAddPerc(modo === 'dup' ? { tipo: p.tipo, jurisdiccion: p.jurisdiccion } : p));
  if (modo === 'dup') ['rgc-f-total', 'rgc-f-nograv', 'rgc-f-exento'].forEach(id => { const e = document.getElementById(id); if (e) e.value = ''; });
  ov.classList.add('open');
  rgcRecalc();
  setTimeout(() => document.getElementById(modo === 'alta' ? 'rgc-f-cuit' : 'rgc-f-nro')?.focus(), 80);
}

function rgcAddAlic(a = {}) {
  const box = document.getElementById('rgc-alic'); if (!box) return;
  const pct = a.alicuota == null ? 21 : Number(a.alicuota);
  const opts = ((_rgcTab || {}).ALIC || [{ valor1: 21 }]).map(x => Number(x.valor1)).sort((x, y) => y - x);
  if (!opts.includes(pct)) opts.push(pct);
  const d = document.createElement('div'); d.className = 'rgc-row';
  d.innerHTML = `<select class="finp rgc-a-p" onchange="rgcAlicIva(this)">${opts.map(o => `<option value="${o}"${o === pct ? ' selected' : ''}>${String(o).replace('.', ',')}%</option>`).join('')}</select>
    <input class="finp r rgc-a-n" value="${a.neto ? _rgcFmt(a.neto) : ''}" onfocus="this.select()" onchange="this.value=this.value?_rgcFmt(_rgcNum(this.value)):'';rgcAlicIva(this)">
    <input class="finp r rgc-a-i" value="${a.iva ? _rgcFmt(a.iva) : ''}" onfocus="this.select()" onchange="this.value=this.value?_rgcFmt(_rgcNum(this.value)):'';rgcRecalc()" title="Se calcula solo; se puede corregir">
    <button class="btn" style="padding:0 6px" onclick="this.parentNode.remove();rgcRecalc()" title="Quitar">✕</button>`;
  box.appendChild(d);
}
function rgcAlicIva(el) {
  const row = el.closest('.rgc-row');
  const p = Number(row.querySelector('.rgc-a-p').value) || 0, n = _rgcNum(row.querySelector('.rgc-a-n').value);
  row.querySelector('.rgc-a-i').value = n ? _rgcFmt(_rgcR2(n * p / 100)) : '';
  rgcRecalc();
}
function rgcAddPerc(p = {}) {
  const box = document.getElementById('rgc-perc'); if (!box) return;
  const tipo = p.tipo || 'IIBB';
  const d = document.createElement('div'); d.className = 'rgc-row'; d.style.gridTemplateColumns = '150px 1fr 110px 24px';
  d.innerHTML = `<select class="finp rgc-p-t" onchange="this.parentNode.querySelector('.rgc-p-j').style.visibility=this.value==='IIBB'?'visible':'hidden';rgcRecalc()">${_rgcOpts('TPER', tipo)}</select>
    <select class="finp rgc-p-j" style="visibility:${tipo === 'IIBB' ? 'visible' : 'hidden'}">${_rgcOpts('INGB', p.jurisdiccion || '00', '—')}</select>
    <input class="finp r rgc-p-i" value="${p.importe ? _rgcFmt(p.importe) : ''}" onfocus="this.select()" onchange="this.value=this.value?_rgcFmt(_rgcNum(this.value)):'';rgcRecalc()">
    <button class="btn" style="padding:0 6px" onclick="this.parentNode.remove();rgcRecalc()" title="Quitar">✕</button>`;
  box.appendChild(d);
}
function _rgcSuma() {
  let s = _rgcNum(_rgcV('rgc-f-nograv')) + _rgcNum(_rgcV('rgc-f-exento'));
  document.querySelectorAll('#rgc-alic .rgc-row').forEach(r => { s += _rgcNum(r.querySelector('.rgc-a-n').value) + _rgcNum(r.querySelector('.rgc-a-i').value); });
  document.querySelectorAll('#rgc-perc .rgc-row').forEach(r => { s += _rgcNum(r.querySelector('.rgc-p-i').value); });
  return _rgcR2(s);
}
function rgcRecalc() {
  const el = document.getElementById('rgc-dif'); if (!el) return;
  const s = _rgcSuma(), t = _rgcNum(_rgcV('rgc-f-total')), d = _rgcR2(t - s);
  el.innerHTML = `Suma de importes <b class="m">${_rgcFmt(s)}</b> · ` + (Math.abs(d) <= 0.05
    ? '<span style="color:#1a7f37;font-weight:600">✓ cierra con el total</span>'
    : `<span style="color:#c0392b;font-weight:600">Diferencia ${_rgcFmt(d)}</span>`);
}
function rgcTotalSuma() { const e = document.getElementById('rgc-f-total'); if (e) e.value = _rgcFmt(_rgcSuma()); rgcRecalc(); }

// CUIT tipeado → completa con el último comprobante de ese vendedor (sólo los datos fijos)
async function rgcCuit() {
  const cuit = _rgcV('rgc-f-cuit').replace(/\D/g, ''); if (cuit.length < 7) return;
  document.getElementById('rgc-f-cuit').value = cuit;
  try {
    const r = await apiGet('/compras/ultimo?cuit=' + cuit);
    const c = r && r.compra; if (!c) { toast('CUIT nuevo: completá los datos del vendedor', 'ok'); return; }
    const set = (id, v) => { const e = document.getElementById(id); if (e && v != null && v !== '') e.value = v; };
    set('rgc-f-nom', c.vendnom); set('rgc-f-doc', c.venddoc); set('rgc-f-resp', c.tiporesp); set('rgc-f-tipo', c.comptipo);
    set('rgc-f-pv', c.puntovta); set('rgc-f-conc', c.concepto); set('rgc-f-cta', c.cuenta); set('rgc-f-mon', c.moneda);
    // Mismas alícuotas y percepciones que la última vez, sin importes
    const A = (c.compras_alic || []).length ? c.compras_alic : [{ alicuota: 21 }];
    document.getElementById('rgc-alic').innerHTML = ''; A.forEach(a => rgcAddAlic({ alicuota: a.alicuota }));
    document.getElementById('rgc-perc').innerHTML = ''; (c.compras_perc || []).forEach(p => rgcAddPerc({ tipo: p.tipo, jurisdiccion: p.jurisdiccion }));
    rgcRecalc();
    toast('Datos del último comprobante de ' + c.vendnom, 'ok');
    document.getElementById('rgc-f-nro')?.focus();
  } catch (e) { console.warn(e); }
}

async function rgcAlta() { await _rgcTablas(); _rgcForm({ empresa: document.getElementById('rgc-emp')?.value || 'H' }, 'alta'); }
async function rgcModif() { const c = _rgcLista[_rgcSel]; if (!c) { toast('Elegí un comprobante', 'err'); return; } await _rgcTablas(); _rgcForm(c, 'modif'); }
async function rgcDuplicar() { const c = _rgcLista[_rgcSel]; if (!c) { toast('Elegí el comprobante a duplicar', 'err'); return; } await _rgcTablas(); _rgcForm(c, 'dup'); }

async function rgcGuardar() {
  const btn = document.getElementById('rgc-save');
  const cab = {
    empresa: _rgcV('rgc-f-emp'), fecha: _rgcV('rgc-f-fecha'), fecha_cont: _rgcV('rgc-f-fcont'),
    comptipo: _rgcV('rgc-f-tipo'), fiscal: _rgcV('rgc-f-fiscal'), puntovta: _rgcV('rgc-f-pv'), compnro: _rgcV('rgc-f-nro'),
    cai: _rgcV('rgc-f-cai'), cai_vto: _rgcV('rgc-f-caivto'), venddoc: _rgcV('rgc-f-doc'), vendnro: _rgcV('rgc-f-cuit'),
    vendnom: _rgcV('rgc-f-nom'), tiporesp: _rgcV('rgc-f-resp'), moneda: _rgcV('rgc-f-mon'), tipocambio: _rgcNum(_rgcV('rgc-f-tc')),
    aduana: _rgcV('rgc-f-adua'), destino: _rgcV('rgc-f-dest'), despacho: _rgcV('rgc-f-desp'), digito: _rgcV('rgc-f-dig'),
    codope: _rgcV('rgc-f-ope'), imp_total: _rgcNum(_rgcV('rgc-f-total')), imp_nograv: _rgcNum(_rgcV('rgc-f-nograv')),
    imp_exento: _rgcNum(_rgcV('rgc-f-exento')), concepto: _rgcV('rgc-f-conc'), cuenta: _rgcV('rgc-f-cta')
  };
  const alic = [...document.querySelectorAll('#rgc-alic .rgc-row')].map(r => ({
    alicuota: Number(r.querySelector('.rgc-a-p').value) || 0, neto: _rgcNum(r.querySelector('.rgc-a-n').value), iva: _rgcNum(r.querySelector('.rgc-a-i').value) }));
  const perc = [...document.querySelectorAll('#rgc-perc .rgc-row')].map(r => ({
    tipo: r.querySelector('.rgc-p-t').value, jurisdiccion: r.querySelector('.rgc-p-t').value === 'IIBB' ? r.querySelector('.rgc-p-j').value : null,
    importe: _rgcNum(r.querySelector('.rgc-p-i').value) }));
  if (!cab.imp_total) { toast('Falta el importe total', 'err'); return; }
  if (Math.abs(_rgcSuma() - cab.imp_total) > 0.05) { toast('El total no cierra con la suma de los importes', 'err'); return; }
  if (btn) btn.disabled = true;
  try {
    const r = await apiPost('/compras/guardar', { id: _rgcEdit?.id || null, cab, alic, perc });
    if (!r.ok) { toast(r.error || 'No se pudo grabar', 'err'); return; }
    toast(`Grabado — N° interno ${r.compra?.nroint ?? ''}`, 'ok');
    closeOv('ov-regc');
    const c = r.compra;
    const i = _rgcLista.findIndex(x => x.id === c.id);
    if (i >= 0) { _rgcLista[i] = c; _rgcSel = i; } else { _rgcLista.push(c); _rgcSel = _rgcLista.length - 1; }
    _rgcPintar(true);
  } catch (e) { console.error(e); toast('Error al grabar', 'err'); }
  finally { if (btn) btn.disabled = false; }
}

async function rgcBorrar() {
  const c = _rgcLista[_rgcSel]; if (!c) { toast('Elegí un comprobante', 'err'); return; }
  if (!confirm(`¿Borrar la compra N° ${c.nroint} de ${c.vendnom} por $ ${_rgcFmt(c.imp_total)}?`)) return;
  const r = await apiPost('/compras/borrar', { id: c.id });
  if (!r.ok) { toast(r.error || 'No se pudo borrar', 'err'); return; }
  _rgcLista.splice(_rgcSel, 1); _rgcSel = Math.min(_rgcSel, _rgcLista.length - 1);
  _rgcPintar(false); toast('Borrado', 'ok');
}

async function rgcExcel() {
  if (!_rgcLista.length) { toast('No hay nada para exportar', 'err'); return; }
  if (!window.ExcelJS) {
    try { await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); }); }
    catch (e) { toast(e.message, 'err'); return; }
  }
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Compras');
  const emp = document.getElementById('rgc-emp')?.value === 'T' ? 'Tressa' : 'Hatsu';
  ws.addRow([`Registro de Compras — ${emp} — ${_rgcFec(_rgcV('rgc-desde'))} al ${_rgcFec(_rgcV('rgc-hasta'))}`]).font = { bold: true, size: 13 };
  ws.addRow([]);
  const h = ws.addRow(['N° int', 'F.Contable', 'Fecha', 'Tipo', 'Pto.Vta', 'Número', 'CUIT', 'Vendedor', 'Neto 21', 'IVA 21', 'Neto 10,5', 'IVA 10,5', 'Neto 27', 'IVA 27', 'Otros netos', 'Otros IVA', 'No gravado', 'Exento', 'Perc. IVA', 'Perc. IIBB', 'Perc. Munic.', 'Otros imp.', 'Imp. internos', 'Total', 'Concepto', 'Cuenta']);
  h.font = { bold: true }; h.eachCell(c => { c.border = { bottom: { style: 'thin' } }; });
  _rgcLista.forEach(c => {
    const a = p => (c.compras_alic || []).filter(x => Number(x.alicuota) === p);
    const sumA = (L, k) => L.reduce((t, x) => t + (Number(x[k]) || 0), 0);
    const otros = (c.compras_alic || []).filter(x => ![21, 10.5, 27].includes(Number(x.alicuota)));
    const pe = t => (c.compras_perc || []).filter(x => x.tipo === t).reduce((s, x) => s + (Number(x.importe) || 0), 0);
    const r = ws.addRow([c.nroint, _rgcFec(c.fecha_cont), _rgcFec(c.fecha), c.comptipo, c.puntovta, c.compnro, c.vendnro, c.vendnom,
      sumA(a(21), 'neto'), sumA(a(21), 'iva'), sumA(a(10.5), 'neto'), sumA(a(10.5), 'iva'), sumA(a(27), 'neto'), sumA(a(27), 'iva'),
      sumA(otros, 'neto'), sumA(otros, 'iva'), Number(c.imp_nograv) || 0, Number(c.imp_exento) || 0,
      pe('IVA'), pe('IIBB'), pe('MUNI'), pe('OTRO'), pe('INT'), Number(c.imp_total) || 0, c.concepto || '', c.cuenta || '']);
    for (let k = 9; k <= 24; k++) r.getCell(k).numFmt = '#,##0.00';
  });
  if (typeof sgvXlsAnchos === 'function') sgvXlsAnchos(wb);
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = `Compras_${emp}_${_rgcV('rgc-desde')}_${_rgcV('rgc-hasta')}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Estilos propios de la pantalla
(function () {
  const st = document.createElement('style');
  st.textContent = `
    #rgc-head,.rgc-tr{display:grid;grid-template-columns:${_RGC_COLS};gap:6px;align-items:center;padding:0 10px;white-space:nowrap}
    #rgc-head{background:#1e3a6e;color:#fff;font-size:11px;font-weight:600;height:30px;position:sticky;top:0;z-index:1}
    .rgc-tr{height:28px;font-size:12px;border-bottom:1px solid var(--b1);cursor:pointer}
    .rgc-tr span{overflow:hidden;text-overflow:ellipsis}
    .rgc-tr.sel{background:#dbe7ff}
    .rgc-tr .m,.rgc-f .m{font-family:var(--mono)} .rgc-tr .r,#rgc-head .r,.rgc-f .r{text-align:right}
    .rgc-f .fgrp{gap:1px} .rgc-f .flbl2{font-size:10px} .rgc-f .finp{padding:5px 8px;font-size:13px}
    .rgc-g{display:grid;grid-template-columns:repeat(6,1fr);gap:6px 10px}
    .rgc-sec{font-family:var(--mono);font-size:10px;letter-spacing:1px;text-transform:uppercase;color:var(--acc);border-bottom:1px solid var(--b1);margin:10px 0 5px;padding-bottom:2px}
    .rgc-imp{display:grid;grid-template-columns:1fr 1fr;gap:16px}
    .rgc-sub{font-size:12px;font-weight:600;color:var(--t2);display:flex;justify-content:space-between;align-items:center;margin-bottom:3px}
    .rgc-mh,.rgc-row{display:grid;grid-template-columns:90px 1fr 1fr 24px;gap:6px;align-items:center}
    .rgc-mh{font-size:10px;color:var(--t3);padding:0 2px} .rgc-row{margin-bottom:4px}
    .rgc-2{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}`;
  document.head.appendChild(st);
})();
