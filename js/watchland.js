// ═══════════════════════════════════════════════════════════
// WATCHLAND - CUENTA CORRIENTE (Ricardo, 30/12/2026) — Compras → ⌚ Watchland - CCte
// Reemplaza la planilla CUENTA_CORRIENTE.xlsx. Proveedor que se sigue en DÓLARES:
// cada movimiento va en pesos con su cotización; U$S = signo × importe / cotiz.
// El TIPO decide el signo (+1 suma deuda · −1 resta · 0 = el importe va con su signo).
// Prefijo: wl. Datos: /watchland.
// ═══════════════════════════════════════════════════════════
let _wlFilas = [], _wlTipos = [], _wlSel = null, _wlEdit = null;
const _wlTipo = c => _wlTipos.find(t => t.codigo === c);
const _wlNomTipo = c => (_wlTipo(c) || {}).detalle || c || '';
const _wlSigno = c => { const t = _wlTipo(c); return t ? Number(t.signo) : -1; };
// Importe con su signo (pesos) y en dólares
const _wlPesos = f => { const s = _wlSigno(f.tipo); return s === 0 ? (+f.importe || 0) : s * Math.abs(+f.importe || 0); };
const _wlUsd = f => (+f.cotiz > 0) ? _wlPesos(f) / (+f.cotiz) : 0;
const _WL_SIGN = { '1': 'Suma deuda (+)', '-1': 'Resta deuda (−)', '0': 'Con su signo (±)' };
const _wlF = n => (Number(n) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _wlFec = f => { const d = String(f || '').substring(0, 10).split('-'); return d.length === 3 ? `${d[2]}/${d[1]}/${d[0].substring(2)}` : ''; };
const _wlNum = v => { const s = String(v ?? '').trim(); if (!s) return 0; return parseFloat(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0; };
async function _wlExcelJS() {
  if (window.ExcelJS) return;
  await new Promise((res, rej) => { const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); });
}
function _wlBajar(buf, nombre) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = nombre; a.click(); URL.revokeObjectURL(a.href);
}

async function renderWatchland() {
  const body = document.getElementById('wl-body'); if (!body) return;
  body.innerHTML = '<div class="empty" style="margin-top:40px">⏳ Cargando...</div>';
  try {
    const r = await apiGet('/watchland');
    if (!r || !r.ok) throw new Error((r && r.error) || 'No se pudo leer');
    _wlFilas = r.filas || []; _wlTipos = r.tipos || []; _wlLlenarTipos();
    let s = 0; _wlFilas.forEach(f => { s += _wlUsd(f); f._saldo = s; });
    wlPintar(true);
  } catch (e) { body.innerHTML = '<div class="empty" style="margin-top:40px">⚠️ ' + esc(e.message) + '</div>'; }
}
function _wlLlenarTipos() {
  const fl = document.getElementById('wl-tipo'); if (fl) { const v = fl.value; fl.innerHTML = '<option value="">Todos los tipos</option>' + _wlTipos.map(t => `<option value="${esc(t.codigo)}">${esc(t.detalle)}</option>`).join(''); fl.value = v; }
  const fm = document.getElementById('wlf-tipo'); if (fm) fm.innerHTML = '<option value="">— Elegí el tipo —</option>' + _wlTipos.filter(t => t.activo !== false).map(t => `<option value="${esc(t.codigo)}">${esc(t.detalle)}</option>`).join('');
}
function _wlFiltradas() {
  const g = id => (document.getElementById(id)?.value || '').trim();
  const d = g('wl-desde'), h = g('wl-hasta'), tp = g('wl-tipo'), q = g('wl-q').toUpperCase();
  return _wlFilas.filter(f => (!d || f.fecha >= d) && (!h || f.fecha <= h) && (!tp || f.tipo === tp)
    && (!q || ((f.numero || '') + ' ' + (f.obs || '') + ' ' + _wlNomTipo(f.tipo)).toUpperCase().includes(q)));
}
function wlPintar(alFinal) {
  const body = document.getElementById('wl-body'); if (!body) return;
  const L = _wlFiltradas();
  const ult = _wlFilas[_wlFilas.length - 1], saldo = ult ? ult._saldo : 0;
  document.getElementById('wl-tot').innerHTML = `Saldo de la cuenta: <b style="color:${saldo > 0 ? 'var(--red)' : 'var(--grn)'}">U$S ${_wlF(saldo)}</b> <span style="font-size:11px">${saldo > 0.005 ? '(le debemos)' : saldo < -0.005 ? '(a favor)' : ''}</span>`;
  if (!L.length) { body.innerHTML = '<div class="empty" style="margin-top:40px">Sin movimientos</div>'; return; }
  let tp = 0, tu = 0;
  const tr = L.map(f => { const p = _wlPesos(f), u = _wlUsd(f); tp += p; tu += u;
    return `<tr class="${f.id === _wlSel ? 'wl-sel' : ''}" data-id="${f.id}" onclick="wlElegir(${f.id})" ondblclick="wlModif()">
      <td class="m">${_wlFec(f.fecha)}</td><td${f.tipo === 'FAC' ? ' style="font-weight:700"' : ''}>${esc(_wlNomTipo(f.tipo))}</td><td class="m">${esc(f.numero || '')}</td>
      <td class="r m" style="color:${p < 0 ? 'var(--grn)' : 'var(--red)'}">${_wlF(p)}</td>
      <td class="r m" style="color:var(--t2)">${_wlF(f.cotiz)}</td>
      <td class="r m" style="color:${u < 0 ? 'var(--grn)' : 'var(--red)'}">${_wlF(u)}</td>
      <td class="r m" style="font-weight:600">${_wlF(f._saldo)}</td>
      <td class="r m wl-sp">${_wlF(f._saldo * (+f.cotiz || 0))}</td>
      <td title="${esc(f.obs || '')}" style="color:var(--t2)">${esc(f.obs || '')}</td></tr>`; }).join('');
  body.innerHTML = `<table class="wl-t sgv-cebra"><thead><tr><th style="width:80px">Fecha</th><th style="width:170px">Tipo</th><th style="width:120px">Número</th>
      <th class="r" style="width:150px">Importe $</th><th class="r" style="width:90px">Cotiz.</th><th class="r" style="width:120px">U$S</th><th class="r" style="width:130px">Saldo U$S</th><th class="r wl-sp" style="width:160px" title="Saldo U$S × la cotización del renglón (sólo informativo)">Saldo en $</th><th>Observaciones</th></tr></thead>
    <tbody>${tr}</tbody>
    <tfoot><tr><td></td><td>TOTAL · ${L.length} mov.</td><td></td><td class="r m">${_wlF(tp)}</td><td></td><td class="r m">${_wlF(tu)}</td><td></td><td></td><td></td></tr></tfoot></table>`;
  if (alFinal) { body.scrollTop = body.scrollHeight; }
}
function wlElegir(id) { _wlSel = id; document.querySelectorAll('.wl-t tbody tr').forEach(tr => tr.classList.toggle('wl-sel', tr.dataset.id === String(id))); }

// ── Alta / Modificación / Duplicar ──
// La cotización propuesta es la del último movimiento cargado (Ricardo, 30/12/2026)
function _wlUltCotiz() { const u = [..._wlFilas].sort((a, b) => (a.id || 0) - (b.id || 0)).pop(); return u ? +u.cotiz : 0; }
function _wlAbrir(f, modo) {
  _wlEdit = (f && modo === 'mod') ? f.id : null;
  document.getElementById('wl-mtit').textContent = modo === 'mod' ? 'Modificar movimiento' : modo === 'dup' ? 'Duplicar movimiento' : 'Nuevo movimiento';
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v ?? ''; };
  const hoy = new Date(Date.now() - 3 * 3600000).toISOString().substring(0, 10);
  _wlLlenarTipos();
  set('wlf-fecha', modo === 'mod' ? f.fecha : hoy);
  set('wlf-tipo', f?.tipo || '');
  set('wlf-num', modo === 'mod' ? (f.numero || '') : '');
  const imp = f ? (_wlSigno(f.tipo) === 0 ? +f.importe : Math.abs(+f.importe)) : 0;
  set('wlf-imp', imp ? _wlF(imp) : '');
  const cot = modo === 'mod' ? +f.cotiz : _wlUltCotiz();
  set('wlf-cotiz', cot ? _wlF(cot) : '');
  set('wlf-obs', modo === 'mod' ? (f.obs || '') : '');
  wlCalc();
  document.getElementById('ov-wl').classList.add('open');
  setTimeout(() => document.getElementById(f ? 'wlf-imp' : 'wlf-tipo').focus(), 50);
}
function wlAlta() { _wlAbrir(null, 'alta'); }
function wlModif() { const f = _wlFilas.find(x => x.id === _wlSel); if (!f) { toast('Elegí un movimiento', 'err'); return; } _wlAbrir(f, 'mod'); }
function wlDuplicar() { const f = _wlFilas.find(x => x.id === _wlSel); if (!f) { toast('Elegí un movimiento para duplicar', 'err'); return; } _wlAbrir(f, 'dup'); }
// Muestra si suma o resta y cuánto da en dólares
function wlCalc() {
  const g = id => document.getElementById(id).value;
  const t = _wlTipo(g('wlf-tipo'));
  const imp = _wlNum(g('wlf-imp')), cot = _wlNum(g('wlf-cotiz'));
  const el = document.getElementById('wlf-calc'); if (!el) return;
  if (!t) { el.textContent = '—'; return; }
  const s = Number(t.signo), p = s === 0 ? imp : s * Math.abs(imp);
  el.innerHTML = `${_WL_SIGN[String(s)]}${cot > 0 && imp ? ` · <b style="font-family:var(--mono)">U$S ${_wlF(p / cot)}</b>` : ''}`;
  el.style.color = p > 0 ? 'var(--red)' : 'var(--grn)';
}
async function wlGuardar() {
  const g = id => document.getElementById(id).value;
  const t = _wlTipo(g('wlf-tipo'));
  let imp = _wlNum(g('wlf-imp')); const cot = _wlNum(g('wlf-cotiz'));
  if (!g('wlf-fecha')) { toast('Falta la fecha', 'err'); return; }
  if (!t) { toast('Elegí el tipo', 'err'); return; }
  if (Number(t.signo) !== 0) imp = Math.abs(imp);
  if (!imp) { toast('Falta el importe', 'err'); return; }
  if (!(cot > 0)) { toast('Falta la cotización', 'err'); return; }
  const b = { id: _wlEdit, fecha: g('wlf-fecha'), tipo: t.codigo, numero: g('wlf-num'), importe: imp, cotiz: cot, obs: g('wlf-obs') };
  try {
    const r = await apiPost('/watchland/guardar', b);
    if (!r || r.ok === false) throw new Error((r && r.error) || 'No se pudo grabar');
    closeOv('ov-wl'); _wlSel = r.id; toast('Movimiento grabado', 'scs'); await renderWatchland(); wlElegir(r.id);
  } catch (e) { toast('Error: ' + e.message, 'err'); }
}
async function wlBorrar() {
  const f = _wlFilas.find(x => x.id === _wlSel); if (!f) { toast('Elegí un movimiento', 'err'); return; }
  if (!confirm(`¿Borrar el movimiento del ${_wlFec(f.fecha)} · ${_wlNomTipo(f.tipo)} ${f.numero || ''} · $ ${_wlF(_wlPesos(f))}?`)) return;
  try { const r = await apiPost('/watchland/borrar', { id: f.id }); if (!r || r.ok === false) throw new Error((r && r.error) || 'No se pudo borrar');
    _wlSel = null; toast('Movimiento borrado', 'scs'); renderWatchland(); } catch (e) { toast('Error: ' + e.message, 'err'); }
}

// ── Salidas ──
async function wlExcel() {
  const L = _wlFiltradas(); if (!L.length) { toast('No hay movimientos', 'err'); return; }
  try { await _wlExcelJS(); } catch (e) { toast(e.message, 'err'); return; }
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Watchland');
  ws.columns = [{ width: 11 }, { width: 22 }, { width: 14 }, { width: 18 }, { width: 10 }, { width: 14 }, { width: 14 }, { width: 18 }, { width: 40 }];
  ws.addRow(['Watchland - Cuenta corriente']).font = { bold: true, size: 14 }; ws.addRow([]);
  const hr = ws.addRow(['Fecha', 'Tipo', 'Número', 'Importe $', 'Cotiz.', 'U$S', 'Saldo U$S', 'Saldo en $', 'Observaciones']);
  hr.font = { bold: true }; hr.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EAF5' } }; });
  L.forEach(f => { const r = ws.addRow([new Date(f.fecha + 'T12:00:00'), _wlNomTipo(f.tipo), f.numero || '', _wlPesos(f), +f.cotiz, _wlUsd(f), f._saldo, f._saldo * (+f.cotiz || 0), f.obs || '']);
    r.getCell(1).numFmt = 'dd/mm/yy'; [4, 5, 6, 7, 8].forEach(i => r.getCell(i).numFmt = '#,##0.00');
    r.getCell(8).font = { bold: true }; r.getCell(8).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3C4' } }; });
  const n = 3 + L.length;
  const t = ws.addRow(['Total', '', '', { formula: `SUM(D4:D${n})` }, '', { formula: `SUM(F4:F${n})` }]); t.font = { bold: true }; [4, 6].forEach(i => t.getCell(i).numFmt = '#,##0.00');
  ws.views = [{ state: 'frozen', ySplit: 3 }];
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: n, column: 9 } };
  _wlBajar(await sgvXlsBuffer(wb), `Watchland_${new Date().toISOString().substring(0, 10)}.xlsx`);
}
function wlImprimir() {
  const t = document.querySelector('.wl-t'); if (!t) { toast('No hay movimientos', 'err'); return; }
  sgvPrint({ titulo: 'Watchland - Cuenta corriente', subtitulo: document.getElementById('wl-tot').textContent, cuerpo: t.outerHTML });
}
// Resumen por tipo, respetando fechas y texto
function _wlResumen() {
  const g = id => (document.getElementById(id)?.value || '').trim();
  const d = g('wl-desde'), h = g('wl-hasta'), q = g('wl-q').toUpperCase();
  const L = _wlFilas.filter(f => (!d || f.fecha >= d) && (!h || f.fecha <= h) && (!q || ((f.numero || '') + ' ' + (f.obs || '') + ' ' + _wlNomTipo(f.tipo)).toUpperCase().includes(q)));
  const por = {}; let tp = 0, tu = 0;
  L.forEach(f => { const k = f.tipo; por[k] = por[k] || { n: 0, p: 0, u: 0 }; por[k].n++; por[k].p += _wlPesos(f); por[k].u += _wlUsd(f); tp += _wlPesos(f); tu += _wlUsd(f); });
  const filas = _wlTipos.filter(t => por[t.codigo]).map(t => ({ det: t.detalle, ...por[t.codigo] }));
  return { filas, tp, tu, n: L.length, d, h };
}
function wlResumen() {
  if (!_wlFilas.length) { toast('No hay movimientos', 'err'); return; }
  const R = _wlResumen();
  const per = R.d || R.h ? `del ${R.d ? _wlFec(R.d) : 'inicio'} al ${R.h ? _wlFec(R.h) : 'hoy'}` : 'todos los movimientos';
  let h = `<div style="font-size:12px;color:var(--t2);margin-bottom:8px">${esc(per)} · ${R.n} movimientos</div>
   <table class="wl-t sgv-cebra" style="max-width:720px"><thead><tr><th>Tipo</th><th class="r" style="width:60px">Cant.</th><th class="r" style="width:170px">Importe $</th><th class="r" style="width:140px">U$S</th></tr></thead><tbody>`;
  R.filas.forEach(x => { h += `<tr><td>${esc(x.det)}</td><td class="r m">${x.n}</td><td class="r m" style="color:${x.p < 0 ? 'var(--grn)' : 'var(--red)'}">${_wlF(x.p)}</td><td class="r m" style="color:${x.u < 0 ? 'var(--grn)' : 'var(--red)'}">${_wlF(x.u)}</td></tr>`; });
  h += `</tbody><tfoot><tr><td>TOTAL (movimiento del período)</td><td class="r m">${R.n}</td><td class="r m">${_wlF(R.tp)}</td><td class="r m">${_wlF(R.tu)}</td></tr></tfoot></table>`;
  const ov = _vcVentana(); ov.style.display = 'flex';
  document.getElementById('vc-tit').textContent = 'Watchland · Resumen por tipo';
  document.getElementById('vc-body').innerHTML = h;
  const xls = document.getElementById('vc-xls'); if (xls) { xls.style.display = ''; xls.onclick = wlResumenExcel; }
  document.getElementById('vc-print').onclick = () => sgvPrint({ titulo: 'Watchland · Resumen por tipo', subtitulo: per, cuerpo: document.getElementById('vc-body').innerHTML });
}
async function wlResumenExcel() {
  const R = _wlResumen();
  try { await _wlExcelJS(); } catch (e) { toast(e.message, 'err'); return; }
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Resumen');
  ws.columns = [{ width: 30 }, { width: 8 }, { width: 20 }, { width: 16 }];
  ws.addRow(['Watchland · Resumen por tipo']).font = { bold: true, size: 14 };
  ws.addRow([R.d || R.h ? `Del ${R.d ? _wlFec(R.d) : 'inicio'} al ${R.h ? _wlFec(R.h) : 'hoy'}` : 'Todos los movimientos']); ws.addRow([]);
  ws.addRow(['Tipo', 'Cant.', 'Importe $', 'U$S']).font = { bold: true };
  R.filas.forEach(x => { const r = ws.addRow([x.det, x.n, x.p, x.u]); [3, 4].forEach(i => r.getCell(i).numFmt = '#,##0.00'); });
  const t = ws.addRow(['TOTAL', R.n, R.tp, R.tu]); t.font = { bold: true }; [3, 4].forEach(i => t.getCell(i).numFmt = '#,##0.00');
  _wlBajar(await sgvXlsBuffer(wb), `Watchland_resumen_${new Date().toISOString().substring(0, 10)}.xlsx`);
}

// ── TABLA DE TIPOS ──
function wlTipos() {
  const sel = (id, v) => `<select class="finp" id="${id}">${Object.entries(_WL_SIGN).map(([k, l]) => `<option value="${k}"${String(v) === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const fil = _wlTipos.map((t, i) => `<tr>
    <td><input class="finp" value="${esc(t.codigo)}" disabled style="width:90px"></td>
    <td><input class="finp" id="wt-det-${i}" value="${esc(t.detalle)}" style="width:100%"></td>
    <td>${sel('wt-sig-' + i, t.signo)}</td>
    <td><input class="finp" id="wt-ord-${i}" value="${t.orden}" style="width:60px;text-align:right"></td>
    <td class="c"><input type="checkbox" id="wt-act-${i}"${t.activo !== false ? ' checked' : ''}></td>
    <td><button class="btn" onclick="wlTipoGuardar(${i})">💾</button></td></tr>`).join('');
  const h = `<table class="wl-t"><thead><tr><th>Código</th><th>Detalle</th><th>Signo</th><th>Orden</th><th>Activo</th><th></th></tr></thead><tbody>${fil}
    <tr><td><input class="finp" id="wt-cod-n" placeholder="NUEVO" maxlength="12" style="width:90px;text-transform:uppercase"></td>
      <td><input class="finp" id="wt-det-n" placeholder="Detalle del tipo nuevo" style="width:100%"></td>
      <td>${sel('wt-sig-n', -1)}</td>
      <td><input class="finp" id="wt-ord-n" value="${_wlTipos.length + 1}" style="width:60px;text-align:right"></td><td></td>
      <td><button class="btn pri" onclick="wlTipoGuardar('n')">＋</button></td></tr></tbody></table>`;
  const ov = _vcVentana(); ov.style.display = 'flex';
  document.getElementById('vc-tit').textContent = 'Watchland · Tipos de movimiento';
  document.getElementById('vc-body').innerHTML = h;
  const xls = document.getElementById('vc-xls'); if (xls) xls.style.display = 'none';
  document.getElementById('vc-print').onclick = () => sgvPrint({ titulo: 'Watchland · Tipos de movimiento', cuerpo: h });
}
async function wlTipoGuardar(i) {
  const g = id => document.getElementById(id);
  const b = i === 'n'
    ? { codigo: g('wt-cod-n').value, detalle: g('wt-det-n').value, signo: g('wt-sig-n').value, orden: g('wt-ord-n').value, activo: true }
    : { codigo: _wlTipos[i].codigo, detalle: g('wt-det-' + i).value, signo: g('wt-sig-' + i).value, orden: g('wt-ord-' + i).value, activo: g('wt-act-' + i).checked };
  if (!String(b.codigo || '').trim()) { toast('Falta el código', 'err'); return; }
  try { const r = await apiPost('/watchland/tipos/guardar', b); if (!r || r.ok === false) throw new Error((r && r.error) || 'No se pudo grabar');
    toast('Tipo grabado', 'scs'); await renderWatchland(); wlTipos(); } catch (e) { toast('Error: ' + e.message, 'err'); }
}
