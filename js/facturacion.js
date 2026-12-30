// ═══════════════════════════════════════════════════════════
// FACTURACIÓN — Facturas, Items, Tipos de Comprobante
// ═══════════════════════════════════════════════════════════

let FACS   = [];
let CTIPS  = [];
let facSelIdx  = null;
let ctipSelIdx = null;
let facSort = { col: 'fac_fec', asc: true };
let facFechaBusq = '';
let FAC_ITEMS_NUEVA = [];
let NF_PERCEP = [];   // [{cod, detalle, pct, importe}] percepciones IIBB de la factura actual
let FAC_MODO = null;

// Carga de la grilla: las páginas de 1.000 se piden DE A 4 A LA VEZ en vez de
// una detrás de otra (con 12.000 comprobantes eran 13 viajes seguidos, Oct 2026)
// Comprobantes de UN cliente frescos del server (saldos al día): se usa antes
// de armar un recibo, porque otro usuario pudo haber cobrado o facturado
// (Ricardo, Nov 2026). Reemplaza en FACS los de ese cliente.
async function facRefrescarCliente(cod){
  const k=String(cod||'').trim(); if(!k) return;
  try{
    const rows=((await sbGet('facturas',`fac_cli=like.${encodeURIComponent(k)}*&limit=5000`))||[])
      .filter(f=>String(f.fac_cli||'').trim()===k);
    const nros=new Set(rows.map(f=>String(f.fac_nro||'').trim()));
    FACS=(FACS||[]).filter(f=>!(String(f.fac_cli||'').trim()===k || nros.has(String(f.fac_nro||'').trim())));
    FACS.push(...rows);
    FACS.sort((a,b)=>(b.fac_fec||'').localeCompare(a.fac_fec||''));
  }catch(e){ console.warn('facRefrescarCliente',e); }
}
async function sbLoadFacs() {
  try {
    // Una sola consulta: el server la arma en paralelo y la manda comprimida (Dic 2026)
    FACS = await sbGetAll('facturas', 'fac_fec');
    FACS.sort((a,b) => (b.fac_fec||'').localeCompare(a.fac_fec||''));
    if(typeof sgvVigilarBase==='function') sgvVigilarBase('page-fac');
  } catch(e) { console.error('sbLoadFacs:', e); }
}

// Después de grabar, anular o eliminar se trae SÓLO ese comprobante del server
// (antes se volvían a bajar todos). Si ya no existe, se saca de la grilla.
async function facRefrescarNro(facNro){
  try{
    const r = await sbGet('facturas', 'fac_nro=eq.' + encodeURIComponent(facNro));
    const i = FACS.findIndex(x => x.fac_nro === facNro);
    if (r && r[0]) { if (i >= 0) FACS[i] = r[0]; else FACS.unshift(r[0]); }
    else if (i >= 0) FACS.splice(i, 1);
    FACS.sort((a,b) => (b.fac_fec||'').localeCompare(a.fac_fec||''));
  }catch(e){ console.error('facRefrescarNro:', e); await sbLoadFacs(); }
}

// Carga facturas bajo demanda (idempotente). La usan el módulo Facturas,
// Recibos (lista de deudores) y la Ficha del cliente. Facturas YA NO se carga al login.
async function ensureFacturas(){
  if(window._facsLoaded) return;
  if(window._facsLoadingPromise) return window._facsLoadingPromise;
  window._facsLoadingPromise = (typeof sbLoadFacs==='function' ? sbLoadFacs() : Promise.resolve())
    .then(()=>{ window._facsLoaded=true; window._facsLoadingPromise=null; })
    .catch(e=>{ window._facsLoadingPromise=null; console.error('ensureFacturas:',e); throw e; });
  return window._facsLoadingPromise;
}
async function sbLoadCtips() {
  try { CTIPS = await sbGet('comp_tipos','order=empresa.asc,prefijo.asc,tipo.asc'); }
  catch(e) { console.error('sbLoadCtips:', e); }
}
async function sbLoadItemsFac(nro) {
  try { return await sbGet('fac_items',`ite_nro=eq.${encodeURIComponent(nro)}&order=id.asc`); }
  catch(e) { console.error('sbLoadItemsFac:', e); return []; }
}

function facGetPrefijo(fac_nro) {
  const nro = (fac_nro||'').trim();
  if (nro.includes('-')) return nro.split('-')[0];
  return nro.substring(0,3);
}
function facGetTipo(fac_nro) { return (fac_nro||'').trim().slice(-1); }
function nfEsNC() {
  const val = document.getElementById('nf-ctip')?.value||'';
  if (!val) return false;
  return val.split('|')[1] === 'C';
}
// Contra qué stock del despacho trabaja el comprobante elegido.
// Si mueve depósito (tab_fact) pero NO stock físico (tab_stk), el disponible
// es dep_costk. En todos los demás casos, dep_stk. Misma regla que usa el
// server al validar: acá se aplica al FILTRO, para que el despacho se pueda
// elegir aunque su stock físico esté en cero.
// Disponible del ARTÍCULO según el comprobante elegido y la empresa.
// Si mueve depósito pero NO stock físico ("p/Facturar puro"), el disponible
// es ART_DEPH/ART_DEPT; si no, ART_STK/ART_STKT.
function nfDispArt(a, empresa) {
  const emp = empresa || document.getElementById('nf-empresa')?.value || 'H';
  const ct=(typeof nfCtipActual==='function')?nfCtipActual():null;
  const usarContable = !!(ct && ct.tab_fact && !ct.tab_stk);
  if(usarContable) return emp==='T' ? (a.ART_DEPT||0) : (a.ART_DEPH||0);
  return emp==='T' ? (a.ART_STKT||0) : (a.ART_STK||0);
}

// Sólo se ofrecen los despachos de la EMPRESA que se factura: la empresa es la
// primera letra del número de despacho (H/T). Si no empieza con H ni T, se
// ofrece igual (Ricardo, Nov 2026)
function nfDespDeEmpresa(d) {
  const l=String(d?.dep_desp||'').trim().charAt(0).toUpperCase();
  if(l!=='H' && l!=='T') return true;
  return l===((document.getElementById('nf-empresa')?.value)||'H').toUpperCase();
}
// Despachos de esos artículos, leídos por el SERVER (no por la lectura común,
// que le saca al usuario los campos que su grupo tiene ocultos: dep_desp,
// dep_art, dep_stk… y el renglón quedaba con despacho "undefined").
// Vienen del más nuevo al más viejo y sólo de la empresa que se factura.
async function nfDespachosDe(cods){
  const ct=nfCtipActual();
  if(!ct) return [];
  const r=await apiPost('/facturas/disponibles',{ ctId:ct.id, arts:cods });
  if(!r||!r.ok) throw new Error((r&&r.error)||'No se pudieron leer los despachos');
  return (r.despachos||[]).filter(nfDespDeEmpresa).reverse();
}
// STOCK DE ARTÍCULOS FRESCO DEL SERVER (Ricardo, Nov 2026): al facturar el
// stock no puede venir de la memoria del login — si otro usuario cargó stock,
// se tiene que ver. Se refresca al abrir la búsqueda, cargar por grupo o
// elegir un artículo (como mucho una vez cada 15 segundos).
let _nfStkTs=0, _nfStkProm=null;
async function nfStockFresco(forzar){
  if(!forzar && Date.now()-_nfStkTs<15000) return;
  if(_nfStkProm) return _nfStkProm;
  _nfStkProm=(async()=>{
    try{
      const r=await apiGet('/articulos/stock');
      if(r && r.ok){
        const m=new Map(r.stock.map(x=>[String(x[0]||'').trim(),x]));
        (ARTS||[]).forEach(a=>{ const x=m.get(String(a.ART_COD||'').trim()); if(x){ a.ART_STK=x[1]; a.ART_STKT=x[2]; a.ART_DEPH=x[3]; a.ART_DEPT=x[4]; } });
        _nfStkTs=Date.now();
      }
    }catch(e){ console.warn('nfStockFresco',e); }
    finally{ _nfStkProm=null; }
  })();
  return _nfStkProm;
}
function nfDispDesp(d) {
  const stk=(d.dep_stk!=null)?d.dep_stk:((d.dep_ent||0)-(d.dep_sal||0));
  const ct=(typeof nfCtipActual==='function')?nfCtipActual():null;
  const usarContable = !!(ct && ct.tab_fact && !ct.tab_stk);   // "p/Facturar puro"
  if(usarContable) return (d.dep_costk!=null)?d.dep_costk:stk;
  return stk;
}

// Letra del comprobante = 2º carácter del prefijo (H·A·4 = Hatsu / A / suc 4)
//   A → discrimina IVA (Responsable Inscripto)
//   B → Monotributista o Consumidor Final: IVA incluido, se muestra discriminado
//   X → NO chequea condición de IVA; el total ES el precio facturado, sin IVA
function nfLetraComp(){
  const val=document.getElementById('nf-ctip')?.value||'';
  const pre=(val.split('|')[0]||'');
  const l=(pre.charAt(1)||'').toUpperCase();
  return ['A','B','C','X'].includes(l) ? l : '';
}

// Qué letras admite cada condición de IVA del cliente:
//   I (Resp. Inscripto), M (Monotributista)      -> A y X   (monotributista = A desde la
//                                                   Ley 27.618 / RG 5003, con leyenda)
//   C (Cons.Final), E (Exento), N (No Responsable) -> B y X
// La X no chequea condición de IVA, así que sirve para todos.
const NF_LETRAS_POR_IVA = { I:['A','X'], M:['A','X'], C:['B','X'], E:['B','X'], N:['B','X'] };
// Leyenda obligatoria en los comprobantes A a monotributistas
const NF_LEY_MONOTRIBUTO = 'El crédito fiscal discriminado en el presente comprobante, sólo podrá ser computado a efectos del Régimen de Sostenimiento e Inclusión Fiscal para Pequeños Contribuyentes de la Ley Nº 27.618';

// '' si la combinación tipo de comprobante <-> cliente es válida; el motivo si no.
function nfLetraIncompatible(){
  const letra = nfLetraComp();
  const tiva  = (document.getElementById('nf-tiva-cod')?.value||'').trim().toUpperCase();
  if(!letra || !tiva) return '';
  const permitidas = NF_LETRAS_POR_IVA[tiva];
  if(!permitidas || permitidas.includes(letra)) return '';
  return 'No se puede facturar "'+letra+'" a un cliente '+facIvaDesc(tiva)
       + '. Para este cliente corresponde "'+permitidas[0]+'".';
}

// Muestra el aviso debajo del tipo de comprobante. Devuelve false si no cierra.
function nfChequearLetra(){
  const viejo=document.getElementById('nf-aviso-letra');
  if(viejo) viejo.remove();
  const motivo = nfLetraIncompatible();
  if(!motivo) return true;
  const ctip=document.getElementById('nf-ctip');
  if(ctip && ctip.parentElement){
    const d=document.createElement('div');
    d.id='nf-aviso-letra';
    d.style.cssText='margin-top:4px;padding:5px 8px;background:#7f1d1d;color:#fff;border-radius:4px;font-size:11px;line-height:1.3';
    d.textContent='⛔ '+motivo;
    ctip.parentElement.appendChild(d);
  }
  return false;
}

// ¿Calcula IVA? A y B sí (en B va incluido pero se discrimina). X no.
function nfEsFacturaA() {
  const val  = document.getElementById('nf-ctip')?.value||'';
  const tiva = document.getElementById('nf-tiva-cod')?.value||'';
  if (!val) return false;
  const tipo = val.split('|')[1];
  const ct = nfCtipActual();
  const paraFacturar = !!(ct && ct.tab_fact);   // p/Facturar off = mercadería → sin IVA
  if(!paraFacturar || !(tipo==='F'||tipo==='C'||tipo==='D')) return false;
  const letra = nfLetraComp();
  if(letra==='X') return false;                 // X: el total es el precio, sin IVA
  if(letra==='A'||letra==='B') return true;     // A y B discriminan IVA
  return tiva==='I';                            // sin letra en el prefijo: por el cliente
}
function facEmpresaLabel(emp) {
  if (emp==='H') return 'HATSU ELECTRONICS S.A.';
  if (emp==='T') return 'TRESSA ARGENTINA S.A.';
  return '';
}
function facFindCli(fac_cli) {
  const cod = (fac_cli||'').trim();
  return sgvCli(cod);
}

// Formato numérico con decimales y separador de miles
function fmtN(v, dec=2) {
  if(v===null||v===undefined||isNaN(v)) return '0,' + '0'.repeat(dec);
  return Number(v).toLocaleString('es-AR', {minimumFractionDigits:dec, maximumFractionDigits:dec});
}
// Símbolo/prefijo de una moneda (STRING1 de la tabla MONE)
function nfMonSimbolo(cod){
  const m=(TABLAS['MONE']||[]).find(x=>x.CODIGO===(cod||'P'));
  return (m && m.STRING1) ? m.STRING1 : '$';
}
// Parseo de número en formato es-AR ("1.234,56" -> 1234.56)
// Importes que se TIPEAN (Ricardo, Nov 2026): el "." del teclado numérico
// sirve como coma decimal. Si hay coma, la coma es el decimal y los puntos
// son de miles ("146.090,81"); si hay un solo punto y ninguna coma, el punto
// es el decimal ("16276.16"); con varios puntos, son de miles ("1.234.567").
function nfParseNum(s){ return sgvParseNum(s); }

const TIPO_LABEL = { F:'Factura', C:'Nota de Crédito', D:'Nota de Débito', R:'Cheque Rechazado' };

// Helpers descripcion
const IVA_DESC = {
  I:'Responsable Inscripto', M:'Monotributista', C:'Consumidor Final',
  E:'Exento', N:'No Responsable', L:'Pequeño Contribuyente'
};
function facIvaDesc(cod) {
  if(!cod) return '—';
  return IVA_DESC[cod] ? `${cod} — ${IVA_DESC[cod]}` : cod;
}
function facTranspDesc(cod) {
  if(!cod) return '—';
  const t=(TABLAS['EXPR']||[]).find(e=>e.CODIGO===cod);
  return t ? `${t.CODIGO} — ${t.DETALLE}` : cod;
}
function facVendDesc(cod) {
  if(!cod) return '—';
  const v=(TABLAS['VEND']||[]).find(e=>e.CODIGO===cod);
  return v ? `${v.CODIGO} — ${v.DETALLE}` : cod;
}
// Comisión configurada del vendedor (de la tabla VEND, STRING1 = %)
function facVendComision(cod){
  if(!cod) return 0;
  const v=(TABLAS['VEND']||[]).find(e=>e.CODIGO===cod);
  return v ? (parseFloat(v.STRING1)||0) : 0;
}
// Guarda la comisión (fac_vcomi) de una factura grabada (requiere permiso modificar en facturas)
async function facGuardarComision(facNro, val){
  const pct = parseFloat(val)||0;
  try{
    const res = await apiPost('/facturas/vcomi', { fac_nro:facNro, vcomi:pct });
    if(res && res.ok){
      const f = (typeof FACS!=='undefined') ? FACS.find(x=>x.fac_nro===facNro) : null;
      if(f) f.fac_vcomi = String(pct);
      toast('Comisión actualizada','scs');
    } else { toast((res&&res.error)||'No se pudo guardar la comisión','err'); }
  }catch(e){ toast('Error al guardar la comisión','err'); }
}
function facConpagDesc(cod) {
  if(!cod && cod!==0) return '—';
  const c=(TABLAS['CPAG']||[]).find(e=>String(e.CODIGO)===String(cod));
  return c ? `${c.CODIGO} — ${c.DETALLE}` : cod;
}

// Datos fiscales de empresas
const EMP_DATA = {
  H: {
    razon:  'HATSU ELECTRONICS S.A.',
    domic:  'Sarmiento 1206 - 7° "A"',
    ciudad: '(1041) Capital Federal',
    tel:    'Tel.: 4382-4779 - Fax: 4814-1092',
    email:  'daihatsu@hatsu.com.ar',
    cuit:   '30-69161036-1',
    iibb:   '901-195790-3',
    inicio: '01-08-1997',
    iva:    'I.V.A. RESPONSABLE INSCRIPTO'
  },
  T: {
    razon:  'TRESSA ARGENTINA S.A.',
    domic:  'Sarmiento 1206 - 7° "A"',
    ciudad: '(1041) Capital Federal',
    tel:    'Tel.: 4382-4779 - Fax: 4814-1092',
    email:  'ventas@tressa.com.ar',
    cuit:   '30-70912824-4',
    iibb:   '901-209397-0',
    inicio: '01-04-2005',
    iva:    'I.V.A. RESPONSABLE INSCRIPTO'
  }
};

function filtCtip() {
  const q = (document.getElementById('ctip-q')?.value||'').toLowerCase();
  let list = CTIPS.filter(c => !q || c.prefijo.toLowerCase().includes(q) ||
    c.empresa.toLowerCase().includes(q) || (TIPO_LABEL[c.tipo]||'').toLowerCase().includes(q));
  const s = SORT_STATE['ctip'];
  if(s && s.col){
    list = list.slice().sort((a,b)=>{
      let va, vb;
      if(s.col==='desc'){ va=a.empresa==='H'?'Hatsu':'Tressa'; vb=b.empresa==='H'?'Hatsu':'Tressa'; }
      else if(s.col==='tipo'){ va=TIPO_LABEL[a.tipo]||a.tipo; vb=TIPO_LABEL[b.tipo]||b.tipo; }
      else { va=a[s.col]; vb=b[s.col]; }
      if(va==null) va=''; if(vb==null) vb='';
      let r;
      if(typeof va==='boolean'||typeof vb==='boolean') r=(va===vb?0:va?1:-1);
      else if(typeof va==='number'&&typeof vb==='number') r=va-vb;
      else r=String(va).localeCompare(String(vb));
      return s.asc?r:-r;
    });
  }
  return list;
}
function renderCtip() {
  ctipBotonLiberar();          // muestra/oculta el botón según haya bloqueados
  const list = filtCtip();
  const body = document.getElementById('ctip-body');
  const cols = getActiveCols('ctip');
  const gridTpl = cols.map(c=>c.width||'1fr').join(' ');

  // Encabezado dinámico
  const th = document.querySelector('.th-ctip');
  if(th){
    th.style.gridTemplateColumns = gridTpl;
    th.innerHTML = cols.map(c=>
      `<span class="th-sortable" onclick="toggleSort('ctip','${c.field}')" style="${c.align?'text-align:'+c.align:''}">${c.label}${sortArrow('ctip',c.field)}</span>`
    ).join('');
  }

  if (!list.length) { body.innerHTML='<div class="empty">🔍 Sin resultados</div>'; return; }
  const pill = v => `<span style="text-align:center"><span class="pill ${v?'ps':'pn'}">${v?'Sí':'No'}</span></span>`;
  body.innerHTML = list.map((c,i) => {
    const sel = ctipSelIdx===i ? 'sel' : '';
    return `<div class="tr-tab ${sel}" style="display:grid;grid-template-columns:${gridTpl};gap:8px;padding:11px 16px;font-size:13px;cursor:pointer" onclick="selCtip(${i})">` +
      cols.map(col=>{
        if(col.field==='empresa')    return `<span class="col-cod">${esc(c.empresa)}</span>`;
        if(col.field==='prefijo'){
          // Si el numerador quedó bloqueado (sesión caída, browser cerrado),
          // desde nivel 80 se puede forzar la liberación desde acá.
          const bloq = !!c.bloqueado;
          const puedeForzar = (usuarioActual?.nivel||0) >= 80;
          // Sólo el candado: el botón "Liberar" va en la barra de herramientas,
          // acá no entra (la columna Prefijo tiene ancho fijo y se cortaba).
          const cand = bloq
            ? ` <span title="Bloqueado por ${esc(c.bloqueado_por||'?')}" style="color:var(--red)">🔒</span>`
            : '';
          return `<span class="col-cod">${esc(c.prefijo)}${cand}</span>`;
        }
        if(col.field==='tipo')       return `<span class="col-sm">${esc(TIPO_LABEL[c.tipo]||c.tipo)}</span>`;
        // Descripción propia del tipo (Ricardo, Oct 2026); si no tiene, la empresa
        // Descripción = para qué se usa el tipo (la empresa ya está en su columna)
        if(col.field==='desc')       return `<span style="font-size:12px;color:var(--txt);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.descripcion||'')}</span>`;
        if(col.field==='ultimo_nro') return `<span style="text-align:right;font-family:var(--mono)">${c.ultimo_nro||0}</span>`;
        if(col.field==='contable')   return pill(c.contable);
        if(col.field==='tab_stk')    return pill(c.tab_stk);
        if(col.field==='tab_fact')   return pill(c.tab_fact);
        if(col.field==='tab_percib') return pill(c.tab_percib);
        if(col.field==='cae')        return pill(c.cae);
        return `<span class="col-sm">${esc(String(c[col.field]||''))}</span>`;
      }).join('') +
    `</div>`;
  }).join('');
}
function selCtip(i) { ctipSelIdx=i; renderCtip(); }


// Botón "Liberar numerador" en la barra de Tipos de Comprobantes. Se agrega
// desde acá (no en el HTML) y sólo se muestra cuando hay alguno bloqueado.
function ctipBotonLiberar(){
  const bar=document.querySelector('#page-ctip .toolbar'); if(!bar) return;
  const hay=(typeof CTIPS!=='undefined') && CTIPS.some(c=>c.bloqueado);
  const puede=(usuarioActual?.nivel||0)>=80;
  let b=document.getElementById('btn-ctip-lib');
  if(!hay || !puede){ if(b) b.remove(); return; }
  if(!b){
    b=document.createElement('button');
    b.id='btn-ctip-lib'; b.className='btn';
    b.style.cssText='border-color:var(--red);color:var(--red)';
    b.innerHTML='🔓 Liberar numerador';
    b.onclick=ctipLiberarBloqueados;
    bar.appendChild(b);
  }
}

// Libera TODOS los numeradores bloqueados (nivel 80+). Pasa cuando una sesión
// se cae o se cierra el navegador facturando: el bloqueo queda tomado y nadie
// más puede usar ese tipo de comprobante.
async function ctipLiberarBloqueados(){
  if((usuarioActual?.nivel||0)<80){ toast('No tenés permiso para liberar el numerador','err'); return; }
  const bloq=(CTIPS||[]).filter(c=>c.bloqueado);
  if(!bloq.length){ toast('No hay numeradores bloqueados','err'); return; }
  const lista=bloq.map(c=>`• ${c.prefijo}  (tomado por ${c.bloqueado_por||'?'})`).join('\n');
  if(!confirm('¿Liberar estos numeradores?\n\n'+lista+
              '\n\nAsegurate de que esas personas NO estén facturando: si lo están, pueden perder el comprobante que tienen abierto.')) return;
  let n=0;
  for(const c of bloq){
    try{
      const r=await apiPost('/comp_tipos/desbloquear',{id:c.id,sid:'FORZADO',forzar:true});
      if(r.ok!==false){ c.bloqueado=false; c.bloqueado_por=null; n++; }
    }catch(e){ console.error('ctipLiberar:',e); }
  }
  renderCtip();
  toast(n?`✓ ${n} numerador(es) liberado(s)`:'No se pudo liberar','scs');
}

// Liberar a mano un numerador que quedó bloqueado (nivel 80+).
// Pasa cuando una sesión se cae o se cierra el navegador facturando: el
// bloqueo queda tomado y nadie más puede usar ese tipo de comprobante.
async function ctipDesbloquear(id, prefijo, quien){
  if((usuarioActual?.nivel||0) < 80){ toast('No tenés permiso para liberar el numerador','err'); return; }
  const msg = `¿Liberar el numerador ${prefijo}?` +
    (quien ? `\n\nFigura tomado por ${quien}.` : '') +
    `\n\nAsegurate de que esa persona NO esté facturando en este momento: si lo está, puede perder el comprobante que tiene abierto.`;
  if(!confirm(msg)) return;
  try{
    const res = await apiPost('/comp_tipos/desbloquear', { id, sid:'FORZADO', forzar:true });
    if(!res.ok){ toast(res.error||'No se pudo liberar','err'); return; }
    const ct = CTIPS.find(x=>x.id===id);
    if(ct){ ct.bloqueado=false; ct.bloqueado_por=null; }
    renderCtip();
    toast(`✓ Numerador ${prefijo} liberado`,'scs');
  }catch(e){ console.error('ctipDesbloquear:',e); toast('Error: '+e.message,'err'); }
}

function ctipAlta() {
  document.getElementById('ctip-empresa').value='H';
  document.getElementById('ctip-prefijo').value='';
  document.getElementById('ctip-tipo').value='F';
  document.getElementById('ctip-ultimo').value=0;
  document.getElementById('ctip-desc').value='';
  setTog('ctip-tog-cont','ctip-contable',true);
  setTog('ctip-tog-stk','ctip-stk',false);
  setTog('ctip-tog-fact','ctip-fact',false);
  setTog('ctip-tog-percib','ctip-percib',false);
  setTog('ctip-tog-cae','ctip-cae',false);
  document.getElementById('ctip-mtit').textContent='Nuevo Tipo de Comprobante';
  setMtag('ctip-mtag','ALTA','tag-a');
  document.getElementById('ov-ctip').classList.add('open');
  window._ctipe='A';
}
function ctipModif() {
  if(ctipSelIdx===null){toast('Seleccioná un tipo','err');return;}
  const c=filtCtip()[ctipSelIdx];
  document.getElementById('ctip-empresa').value=c.empresa;
  document.getElementById('ctip-prefijo').value=c.prefijo;
  document.getElementById('ctip-tipo').value=c.tipo;
  document.getElementById('ctip-ultimo').value=c.ultimo_nro||0;
  document.getElementById('ctip-desc').value=c.descripcion||'';
  setTog('ctip-tog-cont','ctip-contable',!!c.contable);
  setTog('ctip-tog-stk','ctip-stk',!!c.tab_stk);
  setTog('ctip-tog-fact','ctip-fact',!!c.tab_fact);
  setTog('ctip-tog-percib','ctip-percib',!!c.tab_percib);
  setTog('ctip-tog-cae','ctip-cae',!!c.cae);
  document.getElementById('ctip-mtit').textContent=`Modificar: ${c.empresa}${c.prefijo} ${TIPO_LABEL[c.tipo]||c.tipo}`;
  setMtag('ctip-mtag','MODIFICACIÓN','tag-m');
  document.getElementById('ov-ctip').classList.add('open');
  window._ctipe='M';
}
function ctipBaja() {
  if(ctipSelIdx===null){toast('Seleccioná un tipo','err');return;}
  const c=filtCtip()[ctipSelIdx];
  confirm2(`¿Eliminar tipo "${c.empresa}${c.prefijo} ${TIPO_LABEL[c.tipo]||c.tipo}"?`,'El tipo será eliminado.',async()=>{
    try {
      const res=await apiPost('/comp_tipos/borrar',{id:c.id});
      if(!res.ok){
      if(res.detalle&&res.detalle.length) alert('⛔ No se pudo eliminar\n\n'+res.detalle.map(d=>`• ${d.art}: ${d.motivo||'?'}`).join('\n'));
      else toast(res.error||'No se pudo eliminar','err');
      return; }
    FACS=FACS.filter(x=>x.fac_nro!==facNro);
      const idx=CTIPS.findIndex(x=>x.id===c.id);
      if(idx>=0) CTIPS.splice(idx,1);
      ctipSelIdx=null; renderCtip(); toast('Tipo eliminado','scs');
    } catch(e){toast('Error al eliminar: '+e.message,'err');}
  });
}
async function saveCtip() {
  const empresa=document.getElementById('ctip-empresa').value;
  const prefijo=document.getElementById('ctip-prefijo').value.trim().toUpperCase();
  const tipo=document.getElementById('ctip-tipo').value;
  const ultimo=parseInt(document.getElementById('ctip-ultimo').value)||0;
  const contable=document.getElementById('ctip-contable').value==='1';
  const tabStk=document.getElementById('ctip-stk').value==='1';
  const tabFact=document.getElementById('ctip-fact').value==='1';
  const tabPercib=document.getElementById('ctip-percib').value==='1';
  const pideCae=document.getElementById('ctip-cae').value==='1';
  if(!prefijo||prefijo.length!==3){toast('El prefijo debe tener exactamente 3 caracteres','err');return;}
  const data={empresa,prefijo,tipo,ultimo_nro:ultimo,contable};
  const id = window._ctipe==='A' ? null : (filtCtip()[ctipSelIdx]?.id);
  syncSaving();
  try {
    const res=await apiPost('/comp_tipos/guardar',{ id, empresa, prefijo, tipo, ultimo_nro:ultimo, contable, tab_stk:tabStk, tab_fact:tabFact, tab_percib:tabPercib, cae:pideCae,
      descripcion:(document.getElementById('ctip-desc')?.value||'').trim() });
    if(!res.ok){ syncErr(); toast(res.error||'No se pudo guardar','err'); return; }
    await sbLoadCtips(); closeOv('ov-ctip'); ctipSelIdx=null; renderCtip();
    syncOk();
    toast(window._ctipe==='A'?'Tipo dado de alta':'Tipo modificado','scs');
  } catch(e){console.error(e); syncErr(); toast('Error al guardar: '+e.message,'err');}
}

function filtFacs() {
  const emp=document.getElementById('fac-empresa')?.value||'';
  // "Pendientes de Entrega": sólo facturas no anuladas sin fecha de entrega
  const soloPend=!!document.getElementById('fac-pend')?.checked;
  const soloEsp=!!document.getElementById('fac-espera')?.checked;
  let list=FACS.filter(f=>{
    const me=!emp||(f.fac_nro||'').startsWith(emp);
    const mf=!facFechaBusq||(f.fac_fec||'').includes(facFechaBusq);
    const mp=!soloPend||((f.fac_nro||'').trim().slice(-1).toUpperCase()==='F' && !f.fac_anul && !f.fac_salida);
    // "Esperando Pagos": sólo facturas con Esperar Pago activo (y saldo)
    const mx=!soloEsp||((f.fac_nro||'').trim().slice(-1).toUpperCase()==='F' && !f.fac_anul && !!f.fac_esperar_pago
                         && Math.abs(Number(f.fac_saldo)||0)>0.005);
    return me&&mf&&mp&&mx;
  });
  // `_razon` no es una columna: se resuelve contra el maestro de clientes.
  // Al ordenar por razón social, dentro de cada cliente van de la MÁS RECIENTE
  // a la más vieja, que es lo que se quiere ver al buscar un cliente.
  const valor=(f,col)=>{
    if(col==='_razon'){ const c=facFindCli(f.fac_cli); return (c?.CLI_RAZON||f.fac_cli||'').toLowerCase(); }
    return f[col]||'';
  };
  return list.slice().sort((a,b)=>{
    const r=String(valor(a,facSort.col)).localeCompare(String(valor(b,facSort.col)));
    if(r!==0) return facSort.asc?r:-r;
    if(facSort.col==='_razon'){
      const rf=(b.fac_fec||'').localeCompare(a.fac_fec||'');   // más reciente primero
      if(rf!==0) return rf;
    }
    return (a.fac_nro||'').localeCompare(b.fac_nro||'');
  });
}
function toggleFacSort(col) {
  if(facSort.col===col) facSort.asc=!facSort.asc;
  else{facSort.col=col;facSort.asc=true;}
  facSelIdx=null; renderFac();
  if(col==='fac_fec') posicionarUltimaFecha();
}
function setFacFecha(val) {
  if(!val){facFechaBusq='';facSelIdx=null;posicionarUltimaFecha();return;}
  facSort={col:'fac_fec',asc:true}; facFechaBusq='';
  const list=filtFacs();
  let idx=list.findIndex(f=>(f.fac_fec||'')===val);
  if(idx<0) idx=list.findIndex(f=>(f.fac_fec||'')>=val);
  if(idx<0) idx=list.length-1;
  facSelIdx=idx; renderFac();
  sgvVirtualIr(document.getElementById('fac-body'), idx, true);
  document.getElementById('fac-fecha').value='';
}
function posicionarUltimaFecha() {
  const list=filtFacs();
  if(!list.length) return;
  const uf=list.map(f=>f.fac_fec||'').filter(Boolean).reduce((a,b)=>a>b?a:b,'');
  const idx=list.findIndex(f=>f.fac_fec===uf);
  if(idx>=0){facSelIdx=idx;renderFac();sgvVirtualIr(document.getElementById('fac-body'), idx, true);}
}
// Salta a una factura de la grilla; si está oculta por un filtro, lo avisa
function _facIr(nro){
  const list=filtFacs();
  const idx=list.findIndex(f=>f.fac_nro===nro);
  if(idx<0){ toast('La encontré, pero está oculta por un filtro (empresa, fecha, Pendientes de Entrega o Esperando Pagos)','err'); return false; }
  facSelIdx=idx; renderFac();
  sgvVirtualIr(document.getElementById('fac-body'), idx, true);
  return true;
}
const _facMasReciente=(a,b)=>(b.fac_fec||'').localeCompare(a.fac_fec||'')||(b.fac_nro||'').localeCompare(a.fac_nro||'');

// BUSCADOR DE CLIENTE, incremental: la lista "RAZÓN — CÓDIGO" se filtra mientras
// se escribe (código o razón social). Al elegir uno, la grilla se ordena por
// cliente y queda en su factura MÁS RECIENTE.
function facFillCliList(){
  const dl=document.getElementById('fac-cli-list'); if(!dl || dl.dataset.filled) return;
  dl.innerHTML=(CLIS||[]).map(c=>`<option value="${esc((c.CLI_RAZON||'').trim())} — ${esc((c.CLI_CODIGO||'').trim())}">`).join('');
  if((CLIS||[]).length) dl.dataset.filled='1';   // si los clientes todavía no cargaron, se reintenta
}
function facCliPick(enter){
  const val=(document.getElementById('fac-cli')?.value||'').trim().toLowerCase();
  if(!val) return;
  const cod=val.includes('—') ? (val.split('—').pop()||'').trim() : '';
  let c=cod ? (CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toLowerCase()===cod) : null;
  if(!c && enter){   // Enter sin elegir de la lista: código exacto, o la primera razón social que coincida
    c=(CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toLowerCase()===val)
      || (CLIS||[]).filter(x=>(x.CLI_RAZON||'').toLowerCase().includes(val))
                   .sort((a,b)=>(a.CLI_RAZON||'').localeCompare(b.CLI_RAZON||''))[0];
    if(!c){ toast(`No hay ningún cliente "${val}"`,'err'); return; }
  }
  if(!c) return;     // todavía escribiendo
  const codC=(c.CLI_CODIGO||'').trim();
  const suyas=FACS.filter(f=>(f.fac_cli||'').trim()===codC).sort(_facMasReciente);
  if(!suyas.length){ toast(`${(c.CLI_RAZON||'').trim()} (${codC}) no tiene comprobantes`,'err'); return; }
  facSort={col:'_razon',asc:true};
  _facIr(suyas[0].fac_nro);
}

// BUSCADOR DE COMPROBANTE: número completo o parcial (con o sin prefijo, guion o
// espacios), o una fecha (dd/mm/aaaa).
function buscarFac() {
  const q=(document.getElementById('fac-q')?.value||'').toLowerCase().trim();
  if(!q){facSelIdx=null;posicionarUltimaFecha();return;}
  const esFecha=/^\d{2}[\/-]\d{2}[\/-]\d{4}$/.test(q)||/^\d{4}-\d{2}-\d{2}$/.test(q);
  if(esFecha){
    let fi=q;
    if(q.includes('/')||(q.includes('-')&&q.indexOf('-')===2)){const p=q.replace(/\//g,'-').split('-');fi=p[2]+'-'+p[1]+'-'+p[0];}
    facSort={col:'fac_fec',asc:true};
    const list=filtFacs();
    let idx=list.findIndex(f=>(f.fac_fec||'')===fi);
    if(idx<0) idx=list.findIndex(f=>(f.fac_fec||'')>=fi);
    if(idx<0) idx=list.length-1;
    facSelIdx=idx; renderFac();
    sgvVirtualIr(document.getElementById('fac-body'), idx, true);
    return;
  }
  const qn=q.replace(/[\s-]/g,'');
  let f=null;
  if(/^[a-z]/i.test(q)){
    f=FACS.find(x=>(x.fac_nro||'').toLowerCase().includes(q))
      || FACS.find(x=>(x.fac_nro||'').toLowerCase().replace(/[\s-]/g,'').includes(qn));
    // "HA4 1030": prefijo + número sin ceros
    if(!f){ const m=qn.match(/^([a-z0-9]{3})(\d+)$/i);
      if(m) f=FACS.filter(x=>(x.fac_nro||'').toLowerCase().startsWith(m[1].toLowerCase())
                         && parseInt((x.fac_nro||'').slice(3,-1).replace(/\D/g,''),10)===parseInt(m[2],10)).sort(_facMasReciente)[0]; }
  } else if(/^\d+$/.test(q)){
    const n=parseInt(q,10);
    f=FACS.filter(x=>parseInt((x.fac_nro||'').slice(3,-1).replace(/\D/g,''),10)===n).sort(_facMasReciente)[0];
  }
  if(!f){ toast(`No hay ningún comprobante "${q.toUpperCase()}"`,'err'); return; }
  facSort={col:'fac_nro',asc:true};
  _facIr(f.fac_nro);
}

function renderFac() {
  const body=document.getElementById('fac-body');
  // Carga diferida: facturas no se cargan al login; se traen al abrir el módulo
  if(!window._facsLoaded){
    if(body) body.innerHTML='<div class="empty">⏳ Cargando facturas…</div>';
    Promise.all([ ensureFacturas(), (typeof ensureArts==='function'?ensureArts():Promise.resolve()) ]).then(()=>renderFac()).catch(()=>{ if(body) body.innerHTML='<div class="empty">⚠️ Error al cargar facturas</div>'; });
    return;
  }
  const list=filtFacs();
  if(!list.length){body.innerHTML='<div class="empty">🔍 Sin resultados</div>';return;}
  if(facSelIdx===null||facSelIdx>=list.length){
    const uf=list.map(f=>f.fac_fec||'').filter(Boolean).reduce((a,b)=>a>b?a:b,'');
    facSelIdx=list.findIndex(f=>f.fac_fec===uf);
    if(facSelIdx<0) facSelIdx=0;
  }
  const thFac=document.querySelector('.th-fac');
  if(thFac){
    const arr=col=>facSort.col===col?(facSort.asc?' ▲':' ▼'):' ↕';
    thFac.innerHTML=`
      <span style="cursor:pointer" onclick="toggleFacSort('fac_fec')">Fecha${arr('fac_fec')}</span>
      <span style="cursor:pointer" onclick="toggleFacSort('fac_nro')">Comprobante${arr('fac_nro')}</span>
      <span style="cursor:pointer" onclick="toggleFacSort('fac_cli')">Cliente${arr('fac_cli')}</span>`;
  }
  // GRILLA VIRTUAL (Ricardo, Dic 2026): se dibujan sólo los renglones que se ven
  const _fila=(i)=>{
    const f=list[i];
    const sel=facSelIdx===i?'sel':'';
    const fec=f.fac_fec?f.fac_fec.substring(0,10).split('-').reverse().join('/'):'—';
    const cli=facFindCli(f.fac_cli);
    const nomCli=cli?cli.CLI_RAZON:(f.fac_cli||'—').trim();
    const prefijo=facGetPrefijo(f.fac_nro);
    const ctip=CTIPS.find(c=>c.prefijo===prefijo);
    const contColor=ctip?(ctip.contable?'var(--acc)':'var(--red)'):'var(--t2)';
    const esBorrador=f.fac_afip_st==='pendiente'&&!f.fac_cae;
    const badge=f.fac_anul
      ?`<span style="font-size:10px;background:#3a1a1a;color:#f87171;padding:1px 5px;border-radius:3px;margin-left:3px">ANULADA</span>`
      :f.fac_cae
      ?`<span style="font-size:10px;background:#1a3a1a;color:#4ade80;padding:1px 5px;border-radius:3px;margin-left:3px">CAE</span>`
      :'';   // (sin etiqueta BORR en la grilla: Ricardo, Oct 2026)
    const _anulSty=f.fac_anul?'text-decoration:line-through;opacity:0.55':'';
    // Subfacturada: se distingue en la grilla con fondo violeta suave y una
    // etiqueta con el % declarado, para no confundirla con una factura al 100%.
    const _dto=Number(f.fac_monpor)||0;
    // Con descuento se marca el NÚMERO en naranja, no la fila entera
    const _dtoSty='';
    const _dtoCol=(_dto>0&&_dto<100&&!f.fac_anul)?'var(--wrn,#f59e0b)':contColor;
    // La etiqueta va en su PROPIA columna, de ancho fijo: si se pega al número
    // corre el nombre del cliente y las filas dejan de estar encolumnadas.
    // Sólo se muestra entre 1 y 99: los valores fuera de rango son comprobantes
    // viejos donde `fac_monpor` guardaba la COTIZACIÓN, no un porcentaje.
    const _dtoValido = _dto>0 && _dto<100 && !f.fac_anul;
    const _dtoTag=_dtoValido
      ?`<span title="Subfacturada al ${100-_dto}%" style="font-size:10px;background:#3b2a5c;color:#c4b5fd;padding:1px 4px;border-radius:3px;font-family:var(--mono)">${100-_dto}%</span>`
      :'';
    // Marcas al final de la fila: P = pendiente de entrega (solo facturas), $ = con saldo
    const _esF=(f.fac_nro||'').trim().slice(-1).toUpperCase()==='F';
    const _pend=_esF && !f.fac_anul && !f.fac_salida;
    const _debe=!f.fac_anul && Math.abs(Number(f.fac_saldo)||0)>0.005;
    const marcas=
      `<span title="${_pend?'Pendiente de entrega':''}" style="color:var(--wrn,#f59e0b);font-weight:700">${_pend?'P':''}</span>`+
      // Con "Esperar Pago" el $ titila: no entregar sin autorización (Ricardo, Oct 2026)
      `<span title="${_debe?(f.fac_esperar_pago?'ESPERAR PAGO — no entregar sin autorización':'Con saldo pendiente'):''}" class="${_debe&&f.fac_esperar_pago&&(f.fac_nro||'').trim().slice(-1)==='F'?'fac-espera':''}" style="color:var(--red);font-weight:700">${_debe?'$':''}</span>`;
    // La razón social se corta a 20 caracteres: la grilla nunca se estira
    const nomCorto = nomCli.length>20 ? nomCli.substring(0,20).trim()+'…' : nomCli;
    // Grilla de columnas FIJAS (antes era flex y el nombre arrancaba en una
    // posición distinta en cada fila, según el largo del número y la etiqueta).
    return `<div class="tr-fac ${sel}" data-idx="${i}" onclick="selFac(${i})" style="${_dtoSty}${_anulSty};display:grid;grid-template-columns:78px 122px 1fr 22px;gap:8px;align-items:center;overflow:hidden">
      <span style="font-size:12px;color:var(--t2);white-space:nowrap">${fec}</span>
      <span class="col-cod" style="font-family:var(--mono);color:${_dtoCol};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.fac_nro||'')}${badge}</span>
      <span title="${esc(nomCli)}" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0">${esc(nomCorto)}</span>
      <span style="text-align:right;font-size:13px;font-family:var(--mono);white-space:nowrap">${marcas}</span>
    </div>`;
  };
  body._vSucio=true;
  sgvVirtual(body, list.length, _fila);
  sgvVirtualIr(body, facSelIdx);
  const f=list[facSelIdx];
  if(f&&FAC_MODO===null) renderFacDetalle(f);
  document.onkeydown=function(e){
    const page=document.getElementById('page-fac');
    if(!page||!page.classList.contains('active')) return;
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp') return;
    e.preventDefault();
    const total=filtFacs().length;
    if(!total) return;
    let next=e.key==='ArrowDown'?(facSelIdx||0)+1:(facSelIdx||0)-1;
    next=Math.max(0,Math.min(next,total-1));
    selFac(next);
    sgvVirtualIr(body, next);
  };
}

async function selFac(i) {
  if(FAC_MODO!==null) return;
  facSelIdx=i;
  document.querySelectorAll('#fac-body .tr-fac').forEach(el=>el.classList.toggle('sel',Number(el.dataset.idx)===i));
  const f=filtFacs()[i];
  if(f) await renderFacDetalle(f);
}

// REGLA (Ricardo, Oct 2026): la GRILLA puede salir de memoria, pero el DETALLE
// de un comprobante se pide SIEMPRE al server: otro usuario pudo haberlo cambiado.
let _facDetSeq = 0;
async function facRefrescar(f){
  try{
    const r = await sbGet('facturas', 'fac_nro=eq.' + encodeURIComponent(f.fac_nro));
    if(r && r[0]) Object.assign(f, r[0]);     // actualiza también la fila de la grilla
  }catch(e){ console.error('facRefrescar:', e); }   // sin conexión: queda lo de memoria
  return f;
}

async function renderFacDetalle(f, vista) {
  const _seq = ++_facDetSeq;
  // Cabecera y renglones se piden A LA VEZ (Dic 2026: antes uno esperaba al otro)
  const _itemsP = sbLoadItemsFac(f.fac_nro);
  await facRefrescar(f);
  if(_seq !== _facDetSeq) return;     // ya se eligió otro comprobante (flechas rápidas)
  vista = (vista==='afip')?'afip':'real';
  const _fac = vista==='afip' ? (1-(Number(f.fac_monpor)||0)/100) : 1;
  const det=document.getElementById('fac-detalle');
  const fec=f.fac_fec?f.fac_fec.substring(0,10).split('-').reverse().join('/'):'—';
  const cli=facFindCli(f.fac_cli);
  const mon=nfMonSimbolo(f.fac_moneda);   // el símbolo real: U$C, U$T… (antes decía siempre u$s)
  const items=await _itemsP;
  if(_seq !== _facDetSeq) return;
  const tipoChar=facGetTipo(f.fac_nro);
  const prefijo2=facGetPrefijo(f.fac_nro);
  const ctip2=CTIPS.find(c=>c.prefijo===prefijo2&&c.tipo===tipoChar)||CTIPS.find(c=>c.prefijo===prefijo2);
  const contColor2=ctip2?(ctip2.contable?'var(--acc)':'var(--red)'):'var(--acc)';
  const esBorrador=f.fac_afip_st==='pendiente'&&!f.fac_cae;
  const esContable = ctip2 ? !!ctip2.contable : true;
  const tieneDto = (Number(f.fac_monpor)||0)!==0;
  const empLabel=facEmpresaLabel(f.fac_empresa||(f.fac_nro||'').substring(0,1));

  // Comisión del vendedor (editable si tiene permiso modificar en facturas)
  const _puedeModifFac = (typeof puedeh==='function') ? puedeh('fac','modif') : false;
  const _comVal = parseFloat(f.fac_vcomi)||0;
  const _comVend = facVendComision(f.fac_vend||'');
  const comEdit = _puedeModifFac
    ? `<input type="number" step="0.01" value="${_comVal}" style="width:60px;background:var(--s3);border:1px solid var(--b1);border-radius:4px;color:var(--txt);padding:1px 6px;font-family:var(--mono);font-size:12px" onchange="facGuardarComision('${f.fac_nro}',this.value)"> %${_comVend?` <span style="color:var(--t3);font-size:11px">(vend: ${_comVend}%)</span>`:''}`
    : `${_comVal}%`;

  // Transporte, fecha de entrega y comisión son solo de FACTURAS
  const esFactura = tipoChar==='F';

  // "ESPERAR PAGO" (Ricardo, Oct 2026): marca manual para que no se entregue el
  // pedido sin autorización. Con saldo 0 no se muestra (queda apagado).
  const _conSaldo = Math.abs(Number(f.fac_saldo)||0) > 0.005;
  // Consumidor Final: venta prepaga, no lleva "Esperar Pago" (Ricardo, Oct 2026)
  const _esCF = String(f.fac_tiva||'').trim().toUpperCase()==='C';
  const _espera = esFactura && !_esCF && !!f.fac_esperar_pago && _conSaldo;   // sólo FACTURAS
  // Entrega, transporte, "Esperar Pago", comentario y firmas: los cambia quien
  // los VE, sin depender de "Modificar" (Ricardo, 30/12/2026)
  const _puedeSeguim = (typeof puedeh==='function') ? puedeh('fac','ver') : false;
  const _dsel = _puedeSeguim && !f.fac_anul;
  const espEdit = (esFactura && !_esCF && _conSaldo)
    ? `<label style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;${_dsel?'cursor:pointer':''}">
         <input type="checkbox" ${_espera?'checked':''} ${_dsel?'':'disabled'} onchange="facGuardarCampo('${f.fac_nro}','esperar_pago',this.checked)" style="accent-color:var(--red)">
         <span style="font-weight:600;color:${_espera?'var(--red)':'var(--t2)'}">Esperar Pago</span></label>`
    : '';
  const transpEdit = _dsel
    ? `<select style="flex:1;width:100%;min-width:0;max-width:100%;box-sizing:border-box;background:var(--s3);border:1px solid var(--b1);border-radius:4px;color:var(--txt);padding:1px 4px;font-size:12px" onchange="facGuardarCampo('${f.fac_nro}','transp',this.value)">
         <option value="">—</option>${(TABLAS['EXPR']||[]).map(e=>`<option value="${esc(e.CODIGO)}"${e.CODIGO===(f.fac_transp||'').trim()?' selected':''}>${esc(e.CODIGO)} — ${esc(e.DETALLE)}</option>`).join('')}
         ${f.fac_transp && !(TABLAS['EXPR']||[]).some(e=>e.CODIGO===(f.fac_transp||'').trim())?`<option value="${esc(f.fac_transp)}" selected>${esc(f.fac_transp)} — ⚠ no existe</option>`:''}
       </select>`
    : esc(facTranspDesc(f.fac_transp||''));
  // Fila del encabezado: etiqueta a ancho fijo + valor que se corta si no entra
  const _fila = (lbl, val, plano) => `<div style="display:flex;gap:6px;align-items:center;min-width:0">`+
    `<span style="color:var(--t3);width:78px;flex-shrink:0">${lbl}:</span>`+
    (plano ? val : `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${val}</span>`)+
    `</div>`;

  // Fecha de entrega (fac_salida): editable si tiene permiso modificar en facturas
  const _salVal = (f.fac_salida||'').substring(0,10);
  const salEdit = (_puedeSeguim && !f.fac_anul && !(f.fac_esperar_pago && Math.abs(Number(f.fac_saldo)||0)>0.005))
    ? `<input type="date" value="${_salVal}" style="background:var(--s3);border:1px solid var(--b1);border-radius:4px;color:var(--txt);padding:1px 6px;font-family:var(--mono);font-size:12px" onchange="facGuardarSalida('${f.fac_nro}',this.value)">`
    : (_salVal ? _salVal.split('-').reverse().join('/') : '<span style="color:var(--wrn,#f59e0b)">pendiente</span>');

  // Anulación: banner si ya está anulada, botón si se puede anular
  const _puedeBajaFac = (typeof puedeh==='function') ? puedeh('fac','baja') : false;
  const _saldoIgual = Math.abs((Number(f.fac_saldo)||0)-(Number(f.fac_total)||0))<0.01;
  // Un comprobante NO CONTABLE (flag `contable` del tipo) no es fiscal: no se
  // imprime con formato de factura ni lleva letra. Sólo sale como borrador.
  // Un comprobante que NO BAJA DEPÓSITO no es fiscal: no se le pide CAE ni se
  // imprime como factura, aunque el tipo esté marcado como contable.
  const _esContable = ctip2 ? (!!ctip2.contable && !!ctip2.tab_fact) : true;
  // Se le pide CAE a AFIP sólo si el tipo tiene "Pide CAE" (Ricardo, Dic 2026)
  const _pideCae = ctip2 ? !!ctip2.cae : false;
  const _puedeAnular = _puedeBajaFac && !f.fac_anul && !f.fac_cae && _saldoIgual;
  // ELIMINAR: borra el registro y libera el número, por eso sólo dentro del mes
  // de la factura. Mismas condiciones que anular (sin CAE, sin cobros) más la
  // fecha. Permiso propio 'fac/eliminar', configurable en la pantalla de Permisos.
  const _puedeElim = (typeof puedeh==='function') && puedeh('fac','eliminar')
    && !f.fac_cae && (_saldoIgual || f.fac_anul);
  const anulInfo = f.fac_anul
    ? `<div style="background:#3a1a1a;border-radius:6px;padding:8px 12px;font-size:12px;color:#f87171;margin-bottom:8px;font-weight:600">
         🚫 COMPROBANTE ANULADO${f.fac_anul_por?` &nbsp;·&nbsp; por ${esc(f.fac_anul_por)}`:''}${f.fac_anul_fec?` el ${String(f.fac_anul_fec).substring(0,10).split('-').reverse().join('/')}`:''}
       </div>`
    : '';

  // FACTURA DE BORRADOR: se muestra de qué borrador salió (Ricardo, Nov 2026)
  const borrInfo = (f.fac_borrador||'').trim()
    ? `<div style="background:rgba(55,138,221,.10);color:var(--acc);border-radius:6px;padding:6px 12px;font-size:12px;margin-bottom:8px">📄 Factura del borrador <b style="font-family:var(--mono)">${esc(f.fac_borrador.trim())}</b> · Sólo contable</div>`
    : '';
  const caeInfo=f.fac_anul?'':f.fac_cae
    ?`<div style="background:#1a3a1a;border-radius:6px;padding:8px 12px;font-family:var(--mono);font-size:11px;color:#4ade80;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between">
        <span>✅ CAE: ${f.fac_cae} &nbsp;·&nbsp; Vto: ${f.fac_cae_vto||'—'}</span>
        ${_esContable&&!sgvBtnOculto('fac-imprimir')?`<button onclick="facImprimir('afip')" class="btn scs" style="padding:3px 10px;font-size:11px">🖨 Imprimir</button>`:''}
      </div>`
    :(esBorrador&&_pideCae)
      ?`<div style="background:#2a2a1a;border-radius:6px;padding:8px 12px;font-size:11px;color:#facc15;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between">
          <span>⚠️ Borrador — pendiente de autorización AFIP</span>
          ${_esContable&&!sgvBtnOculto('fac-verformato')?`<button onclick="facImprimir('afip')" class="btn" style="padding:3px 10px;font-size:11px" title="Ver el formato factura antes de autorizar. Sale marcado SIN VALOR FISCAL.">🖨 Ver formato factura</button>`:''}
          ${_pideCae&&!sgvBtnOculto('fac-afip')?`<button onclick="facAutorizarAfip('${f.fac_nro}')" class="btn pri" style="padding:3px 10px;font-size:11px;background:#b45309;border-color:#b45309">⚡ Autorizar AFIP</button>`:''}
        </div>`
      :'';

  det.innerHTML=`
    <div style="padding:16px;height:100%;overflow-y:auto;box-sizing:border-box">
      <div style="display:grid;grid-template-columns:1fr auto;gap:16px;margin-bottom:16px;padding-bottom:12px;border-bottom:2px solid var(--b1)">
        <div>
          <div style="font-size:18px;font-weight:700;color:var(--txt);letter-spacing:1px">${esc(empLabel)}</div>
          <div style="font-size:11px;color:var(--t3);margin-top:2px">I.V.A Responsable Inscripto</div>
          <div style="display:flex;flex-wrap:nowrap;gap:6px;margin-top:8px">
          ${tipoChar==='C'&&!sgvBtnOculto('fac-aplicarnc')?`<button onclick="ncAbrirAplicar('${f.fac_nro}')" class="btn pri" style="padding:5px 12px;font-size:12px;white-space:nowrap">📌 ${(f.fac_saldo||0)>0?'Aplicar saldo de NC':'Ver / cancelar aplicaciones'}</button>`:''}
          ${sgvBtnOculto('fac-comentario')?'':`<button onclick="facComentario('${f.fac_nro}')" class="btn" style="padding:5px 12px;font-size:12px;white-space:nowrap;${f.fac_coment?'background:#facc15;color:#1a1a1a;font-weight:600':''}" title="${f.fac_coment?esc(f.fac_coment):'Sin comentario'}">💬 Comentario</button>`}
          ${(tieneDto||!esContable)&&!sgvBtnOculto('fac-impborrador')?`<button onclick="facImprimirBorrador()" class="btn" style="padding:5px 12px;font-size:12px;background:var(--acc);color:#fff;white-space:nowrap">🖨 Imprimir Borrador</button>`:''}
          ${_puedeAnular&&!sgvBtnOculto('fac-anular')?`<button onclick="facAnular('${f.fac_nro}')" class="btn" style="padding:5px 12px;font-size:12px;background:var(--red);color:#fff;white-space:nowrap">🚫 Anular</button>`:''}
          ${esFactura&&!sgvBtnOculto('fac-remito')?`<button onclick="if(typeof remAbrir==='function')remAbrir('${f.fac_nro}');else toast('Falta cargar remito.js','err')" class="btn" style="padding:5px 12px;font-size:12px;white-space:nowrap" title="Imprimir el remito preimpreso">🚚 Remito</button>`:''}
          ${esFactura&&!sgvBtnOculto('fac-firmar')?`<button onclick="facFirmar('${f.fac_nro}')" class="btn" style="padding:5px 12px;font-size:12px;white-space:nowrap;${(f.fac_preparo&&f.fac_controlo)?'background:#166534;color:#fff':''}" title="Preparó: ${esc(f.fac_preparo||'—')} · Controló: ${esc(f.fac_controlo||'—')}">✍ Firmar</button>`:''}
          ${_puedeElim&&!sgvBtnOculto('fac-eliminar')?`<button onclick="facEliminar('${f.fac_nro}')" class="btn" style="padding:5px 12px;font-size:12px;background:#7f1d1d;color:#fff;white-space:nowrap" title="Borra el comprobante y sus renglones y devuelve el stock. Sin CAE y sin cobros.">🗑 Eliminar</button>`:''}
          ${_facEsMax()?`<button onclick="facUtilidad('${f.fac_nro}')" class="btn" style="padding:5px 12px;font-size:12px;background:#0B6E85;color:#fff;white-space:nowrap" title="Utilidad de cada renglón y del comprobante (venta neta contra costo del despacho)">📈 Utilidad</button>`:''}
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:22px;font-weight:700;font-family:var(--mono);color:${contColor2}">${esc(f.fac_nro||'')}</div>
          <div style="font-size:12px;color:var(--t2)">${TIPO_LABEL[tipoChar]||''}</div>
          <div style="font-size:11px;color:var(--t3)">Fecha: ${fec}</div>
          ${f.fac_usuario?`<div style="font-size:11px;color:var(--t3)">Emitió: ${esc(f.fac_usuario)}</div>`:''}
        </div>
      </div>
      ${anulInfo}${_espera?`<div style="background:#3a1a1a;border-radius:6px;padding:8px 12px;font-size:13px;color:#f87171;margin-bottom:8px;font-weight:700">⛔ ESPERAR PAGO — no entregar sin autorización</div>`:''}${borrInfo}${caeInfo}
      <div style="background:var(--s2);border-radius:6px;padding:10px 14px;margin-bottom:12px;font-size:12px">
        <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 20px">
          <div style="display:flex;flex-direction:column;gap:4px;min-width:0">
            ${_fila('Cliente', `<strong>${esc(cli?cli.CLI_RAZON:(f.fac_cli||'—').trim())}</strong> <span style="color:var(--t3)">(${esc((f.fac_cli||'').trim())})</span>`)}
            ${_fila('Dirección', esc(cli?.CLI_DOMIC||'—'))}
            ${_fila('Ciudad', esc(_ccLocProv(cli)))}
            ${_fila('Cond.Pago', esc(facConpagDesc(cli?.CLI_CONPAG||f.fac_conpag||'')))}
            ${espEdit?_fila('', espEdit, true):''}
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;min-width:0">
            ${esFactura?_fila('Transporte', transpEdit, true):''}
            ${esFactura?_fila('Fe.Entrega', salEdit, true):''}
            ${_fila('Vendedor', esc(facVendDesc(f.fac_vend||'')))}
            ${esFactura?_fila('Comisión', comEdit, true):''}
          </div>
        </div>
      </div>
      ${f.fac_leyenda ? `
      <div style="font-size:11px;color:var(--t3);font-family:var(--mono);margin-bottom:4px;letter-spacing:1px">DETALLE</div>
      <div style="background:var(--s2);border-radius:6px;padding:12px;margin-bottom:12px">
        <div style="font-size:13px;line-height:1.6;white-space:pre-wrap;color:var(--txt)">${esc(f.fac_leyenda)}</div>
        <div style="display:flex;gap:20px;margin-top:12px;padding-top:10px;border-top:1px solid var(--b1);font-size:12px;font-family:var(--mono)">
          ${(Number(f.fac_ley_neto)||0)>0?`<span style="color:var(--t2)">Neto gravado <b style="color:var(--txt)">${fmtN(f.fac_ley_neto,2)}</b></span>`:''}
          ${(Number(f.fac_ley_exento)||0)>0?`<span style="color:var(--t2)">Exento <b style="color:var(--txt)">${fmtN(f.fac_ley_exento,2)}</b></span>`:''}
          ${(Number(f.fac_ley_alic)||0)>0?`<span style="color:var(--t2)">IVA <b style="color:var(--txt)">${fmtN(f.fac_ley_alic,2)}%</b></span>`:''}
        </div>
      </div>` : `
      <div style="font-size:11px;color:var(--t3);font-family:var(--mono);margin-bottom:4px;letter-spacing:1px">ÍTEMS (${items.length})</div>
      <div style="background:var(--s2);border-radius:6px;overflow:hidden;margin-bottom:12px">
        <div style="display:grid;grid-template-columns:96px 230px 88px 44px minmax(100px,1fr) minmax(105px,1fr) 50px;gap:4px;padding:6px 10px;background:var(--s3);font-family:var(--mono);font-size:10px;color:var(--t3);text-transform:uppercase">
          <span>Código</span><span>Descripción</span><span>Despacho</span><span style="text-align:right">Cant</span><span style="text-align:right">Precio</span><span style="text-align:right">Subtotal</span><span style="text-align:right">Dto</span>
        </div>
        <div style="max-height:220px;overflow-y:auto">
        ${items.length?items.map(it=>{
          const art=sgvArt(it.ite_art);
          const desArt=art?art.ART_DES:(it.ite_desp||'');
          return `<div style="display:grid;grid-template-columns:96px 230px 88px 44px minmax(100px,1fr) minmax(105px,1fr) 50px;gap:4px;padding:6px 10px;border-bottom:1px solid var(--b1);font-size:12px;align-items:center">
            <span style="font-family:var(--mono);color:var(--acc)">${esc(it.ite_art||'')}</span>
            <span class="cond" style="color:var(--t2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(desArt||'')}">${esc(String(desArt||'').substring(0,40))}</span>
            <span style="font-family:var(--mono);font-size:10px;color:var(--t3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(it.ite_desp||'')}">${esc(it.ite_desp||'')}</span>
            <span style="text-align:right;font-family:var(--mono)">${it.ite_can||0}</span>
            <span style="text-align:right;font-family:var(--mono)">${mon}${fmt((it.ite_uni||0)*_fac)}</span>
            <span style="text-align:right;font-family:var(--mono);color:var(--grn)">${mon}${fmt((it.ite_imp||0)*_fac)}</span>
            <span style="text-align:right;font-family:var(--mono);font-size:11px">${(()=>{const o=Number(it.ite_preori)||0,u=Number(it.ite_uni)||0; if(o>0&&u<o){const d=Math.round((1-u/o)*100); if(d>=1) return `<span style="background:#b45309;color:#fff;font-weight:700;padding:1px 6px;border-radius:4px" title="Original: ${mon}${fmt(o)}">-${d}%</span>`;} return '<span style="color:var(--t3)">—</span>';})()}</span>
          </div>`;
        }).join(''):'<div style="padding:12px;text-align:center;color:var(--t3);font-size:12px">Sin ítems</div>'}
        </div>
      </div>`}
      <div style="background:var(--s2);border-radius:6px;padding:10px 14px">
        ${f.fac_leyenda ? `
          ${(Number(f.fac_ley_neto)||0)>0?`<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--t2);padding:3px 0"><span>Subtotal neto</span><span>${mon} ${fmt((Number(f.fac_ley_neto)||0)*_fac)}</span></div>`:''}
          ${(f.fac_iva||0)>0?`<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--t2);padding:3px 0"><span>IVA ${fmt(f.fac_ley_alic||21)}%</span><span>${mon} ${fmt((f.fac_iva||0)*_fac)}</span></div>`:''}
          ${(Number(f.fac_ley_exento)||0)>0?`<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--t2);padding:3px 0"><span>Exento</span><span>${mon} ${fmt((Number(f.fac_ley_exento)||0)*_fac)}</span></div>`:''}
        ` : ((f.fac_iva||0)>0?`
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--t2);padding:3px 0"><span>Subtotal neto</span><span>${mon} ${fmt(((f.fac_sub||0)-(f.fac_iva||0))*_fac)}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--t2);padding:3px 0"><span>IVA 21%</span><span>${mon} ${fmt((f.fac_iva||0)*_fac)}</span></div>`:'')}
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--t2);padding:3px 0"><span>Subtotal</span><span>${mon} ${fmt((f.fac_sub||0)*_fac)}</span></div>
        ${(tieneDto && vista!=='afip') ? '' : (Array.isArray(f.fac_percep_det)&&f.fac_percep_det.length)
          ? f.fac_percep_det.map(p=>{ const _c=Number(f.fac_cotiz)||1, _d=1-(Number(f.fac_monpor)||0)/100;
              const v=(Number(p.importe)||0)/_c/(vista==='afip'?1:(_d||1));   // guardado en pesos declarados
              return `<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--t2);padding:3px 0"><span>${esc(p.detalle||'Percepción')} (${fmt(p.pct)}%)</span><span>${mon} ${fmt(v)}</span></div>`; }).join('')
          : ((f.fac_percib||0)>0?`<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--t2);padding:3px 0"><span>Percepción IIBB</span><span>${mon} ${fmt((f.fac_percib||0)*_fac)}</span></div>`:'')}
        <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:700;color:var(--txt);padding:8px 0 3px;border-top:1px solid var(--b1);margin-top:4px"><span>TOTAL</span><span>${mon} ${fmt((f.fac_total||0)*_fac)}</span></div>
        ${(tieneDto && vista!=='afip' && facPercepFact(f).L.length) ? (()=>{ const P=facPercepFact(f);
          return `<div style="margin-top:6px;padding-top:6px;border-top:1px dashed var(--b1);font-size:12px">
            <div style="color:var(--t3);font-size:11px;margin-bottom:2px">Percepciones facturadas</div>
            ${P.L.map(p=>`<div style="display:flex;justify-content:space-between;color:var(--t2);padding:2px 0"><span>${esc(p.detalle||'Percepción')} (${fmt(p.pct)}%)</span><span>$ ${fmt(p.importe)}</span></div>`).join('')}
            ${P.L.length>1?`<div style="display:flex;justify-content:space-between;font-weight:700;padding:2px 0;border-top:1px solid var(--b1)"><span>Total percepciones</span><span>$ ${fmt(P.tot)}</span></div>`:''}
          </div>`; })() : ''}
        ${tieneDto?`<div style="display:flex;gap:6px;margin-top:6px">
          <button onclick="renderFacDetalle(FACS.find(x=>x.fac_nro==='${f.fac_nro}'),'real')" class="btn ${vista==='real'?'pri':''}" style="flex:1;padding:5px;font-size:11px">Ver Borrador</button>
          <button onclick="renderFacDetalle(FACS.find(x=>x.fac_nro==='${f.fac_nro}'),'afip')" class="btn ${vista==='afip'?'pri':''}" style="flex:1;padding:5px;font-size:11px">Ver Factura</button>
        </div>`:''}
        <div style="display:flex;justify-content:space-between;font-size:12px;padding:3px 0"><span style="color:var(--t3)">Saldo</span><span style="color:${(f.fac_saldo||0)>0?'var(--red)':'var(--grn)'}">${mon} ${fmt(f.fac_saldo)}</span></div>
      </div>
    </div>`;
}

// AUTORIZAR AFIP
// Cartel de error de AFIP: muestra el mensaje original + una explicación clara.
function facAfipError(rawMsg, extra){
  const msg=String(rawMsg||'').trim();
  const low=msg.toLowerCase();
  let trad=null;
  if(/debito o credito|cbteasoc|periodoasoc|comprobante.*asociad/.test(low))
    trad={t:'Falta el comprobante asociado',d:'Estás autorizando una Nota de Crédito o Débito. AFIP exige indicar la factura original asociada. Este sistema todavía no envía ese dato para NC/ND.'};
  else if(/no se corresponde|próximo a autorizar|proximo a autorizar|correlativ|ultimo autorizado|último autorizado/.test(low))
    trad={t:'Numeración o fecha fuera de orden',d:'El número o la fecha no coinciden con lo que espera AFIP. Los comprobantes se autorizan en orden correlativo, y la fecha no puede ser anterior al último autorizado ni tener más de 5 días de diferencia con hoy. Revisá número y fecha.'};
  else if(/cbtefch|n-5|n\+5|rango.*fecha|fecha.*rango/.test(low))
    trad={t:'Fecha fuera de rango',d:'La fecha del comprobante debe estar dentro de los 5 días anteriores o posteriores a hoy, y no puede ser anterior al último comprobante autorizado. Corregí la fecha y reintentá.'};
  else if(/consumidor final|docnro|doctipo|identificar al/.test(low))
    trad={t:'Falta identificar al cliente',d:'Para este importe AFIP no acepta “Consumidor Final” sin datos: hay que identificar al cliente con CUIT o DNI. Cargá el documento del cliente y reintentá.'};
  else if(/cuit|padron|padrón/.test(low))
    trad={t:'Documento del cliente inválido',d:'El CUIT/CUIL del cliente no es válido o no figura en los padrones de AFIP. Verificá el número de documento del cliente.'};
  else if(/token|sign|firma|certific|no autorizado a realizar/.test(low))
    trad={t:'Problema de autenticación',d:'AFIP rechazó el token, la firma o el certificado. Suele ser un tema del certificado digital o de la hora del sistema. Si persiste, revisá el certificado y su vencimiento.'};
  else if(/no respond|timeout|no disponible|caido|caído|50[234]/.test(low))
    trad={t:'AFIP no disponible',d:'El servicio de AFIP no respondió o está caído temporalmente. Esperá unos minutos y reintentá.'};

  const prev=document.getElementById('afip-err-ov'); if(prev) prev.remove();
  const ov=document.createElement('div');
  ov.id='afip-err-ov';
  ov.style.cssText='position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px';
  ov.innerHTML=
    `<div style="background:var(--s1,#1e1e22);border:1px solid var(--red,#e5484d);border-radius:12px;max-width:480px;width:100%;box-shadow:0 16px 48px rgba(0,0,0,.5);font-family:system-ui,Arial,sans-serif;overflow:hidden">
       <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:var(--red,#e5484d)">
         <span style="color:#fff;font-weight:700;font-size:14px">⚠️ AFIP rechazó el comprobante</span>
         <button id="afip-err-x" style="background:rgba(255,255,255,.22);border:none;color:#fff;width:26px;height:26px;border-radius:6px;cursor:pointer;font-size:14px">✕</button>
       </div>
       <div style="padding:16px;color:var(--txt,#e8e8e8)">
         ${trad?`<div style="font-size:14px;font-weight:700;color:var(--txt,#fff);margin-bottom:5px">${trad.t}</div>
         <div style="font-size:13px;color:var(--t2,#bbb);line-height:1.5;margin-bottom:14px">${trad.d}</div>`:''}
         <div style="font-size:10px;color:var(--t3,#888);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">Mensaje original de AFIP</div>
         <div style="background:var(--s3,#2a2a2e);border-radius:6px;padding:10px 12px;font-family:var(--mono,monospace);font-size:12px;color:var(--t1,#ddd);line-height:1.45;white-space:pre-wrap;word-break:break-word">${esc(msg)}</div>
         ${_facAfipExistenteHtml(extra)}
       </div>
       <div style="padding:0 16px 16px;display:flex;justify-content:flex-end;gap:8px">
         ${(extra&&extra.afip&&extra.afip.existente)?`<button id="afip-err-traer" class="btn pri" style="padding:7px 16px;font-size:13px">Grabar el CAE de ARCA</button>`:''}
         <button id="afip-err-ok" class="btn" style="padding:7px 16px;font-size:13px">Entendido</button>
       </div>
     </div>`;
  document.body.appendChild(ov);
  const close=()=>{ ov.remove(); document.removeEventListener('keydown',onKey); };
  function onKey(e){ if(e.key==='Escape') close(); }
  ov.querySelector('#afip-err-x').onclick=close;
  ov.querySelector('#afip-err-ok').onclick=close;
  const bt=ov.querySelector('#afip-err-traer');
  if(bt) bt.onclick=()=>{ close(); facAutorizarAfip(extra.facNro, true); };
  ov.onclick=(e)=>{ if(e.target===ov) close(); };
  document.addEventListener('keydown',onKey);
}

// El comprobante electrónico lo arma el SERVER a partir de la factura ya
// grabada. Antes se componía acá (importes, tipo, punto de venta, CUIT del
// receptor) y se mandaba directo a AFIP: el navegador decidía qué se declaraba
// ante el organismo fiscal. Ahora sólo se dice QUÉ comprobante autorizar.
// El número ya está autorizado en ARCA (p. ej. lo hizo el DOS): se muestra lo que
// tiene ARCA al lado de lo de SGV para que el usuario decida si graba ese CAE
// (Ricardo, 29/12/2026). No se autoriza nada nuevo.
function _facAfipExistenteHtml(extra){
  const ex=extra&&extra.afip&&extra.afip.existente; if(!ex) return '';
  const sg=extra.sgv||{};
  const docTxt=(t,n)=>(String(t)==='80'?'CUIT ':String(t)==='96'?'DNI ':String(t)==='99'?'Cons. final ':'Doc '+t+' ')+(Number(n)?n:'');
  const fila=(l,a,b)=>{ const dif=String(a)!==String(b);
    return `<tr><td style="padding:4px 6px;color:var(--t3)">${l}</td><td style="padding:4px 6px;text-align:right">${esc(String(a))}</td><td style="padding:4px 6px;text-align:right;${dif?'color:var(--red);font-weight:700':''}">${esc(String(b))}</td></tr>`; };
  return `<div style="margin-top:14px;font-size:13px;font-weight:700">Ese número ya está autorizado en ARCA</div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:6px">
      <tr style="border-bottom:1px solid var(--b1)"><th></th><th style="text-align:right;padding:4px 6px">En ARCA</th><th style="text-align:right;padding:4px 6px">En SGV</th></tr>
      ${fila('Fecha',ex.fecha,sg.fecha||'')}
      ${fila('Total','$ '+fmt(ex.impTotal),'$ '+fmt(sg.impTotal))}
      ${fila('Documento',docTxt(ex.docTipo,ex.docNro),docTxt(sg.docTipo,sg.docNro))}
      ${fila('CAE',ex.cae,'—')}
      ${fila('Vto. CAE',ex.caeVto,'—')}
    </table>
    <div style="font-size:12px;color:var(--t2);margin-top:8px;line-height:1.45">Si es el mismo comprobante (por ejemplo, ya autorizado desde el DOS), podés grabar en SGV el CAE que tiene ARCA. No se autoriza nada nuevo.</div>`;
}

async function facAutorizarAfip(facNro, traerExistente) {
  const f = FACS.find(x=>x.fac_nro===facNro);
  if (!f) { toast('Factura no encontrada','err'); return; }
  if (f.fac_cae) { toast('Esta factura ya tiene CAE','err'); return; }
  const btn = document.querySelector('button[onclick*="facAutorizarAfip"]');
  if (btn) { btn.disabled=true; btn.textContent='⏳ Autorizando...'; }
  try {
    const data = await apiPost('/facturas/autorizar', traerExistente ? { fac_nro: facNro, traerExistente: true } : { fac_nro: facNro });
    if (!data.ok || !data.cae) { const er=new Error(data.error || 'AFIP no devolvió CAE'); er.afip=data.afip; er.sgv=data.sgv; throw er; }
    const idx = FACS.findIndex(x=>x.fac_nro===facNro);
    if (idx>=0) {
      FACS[idx].fac_cae     = data.cae;
      FACS[idx].fac_cae_vto = data.caeVto;
      FACS[idx].fac_afip_st = 'autorizado';
    }
    toast(data.existente ? `✅ CAE de ARCA grabado: ${data.cae}` : `✅ CAE obtenido: ${data.cae}`, 'scs');
    renderFac();
    const fidx = filtFacs().findIndex(x=>x.fac_nro===facNro);
    if(fidx>=0) selFac(fidx);
  } catch(e) {
    console.error('facAutorizarAfip:', e);
    facAfipError(e.message, { afip: e.afip, sgv: e.sgv, facNro });
    if (btn) { btn.disabled=false; btn.textContent='⚡ Autorizar AFIP'; }
  }
}

// ── UTILIDAD del comprobante (Ricardo, 28/12/2026) ─────────
// Venta NETA (sin IVA) en pesos con la cotización del comprobante contra el costo
// del despacho con la cotización del despacho. El cálculo lo hace el server.
// Quién lo ve se define en "Qué ve cada grupo" (botón 📈 Utilidad de Facturación),
// no por programa (Ricardo, 28/12/2026).
function _facEsMax(){ return !sgvBtnOculto('fac-utilidad'); }
async function facUtilidad(nro){
  let r;
  try{ r=await apiGet('/facturas/utilidad?nro='+encodeURIComponent(nro)); }
  catch(e){ toast('No se pudo calcular: '+e.message,'err'); return; }
  if(!r||!r.ok){ toast((r&&r.error)||'No se pudo calcular','err'); return; }
  window._futData=r; window._futGastos=0;
  const ov=_vcVentana(); ov.style.display='flex';
  const box=document.getElementById('vc-box'); if(box) box.style.width='min(1500px,98vw)';   // más ancha (se restituye al cerrar)
  const tit='Utilidad · '+nro;
  document.getElementById('vc-tit').textContent=tit;
  const xls=document.getElementById('vc-xls'); if(xls) xls.style.display='none';
  document.getElementById('vc-print').onclick=()=>sgvPrint({ titulo:tit, subtitulo:'Utilidad por renglón ('+(_futSimb())+')', cuerpo:document.getElementById('fut-tabla').outerHTML });
  _futPintar();
}
function _futSimb(){ const m=(window._futData?.fac?.moneda)||'P'; const s=(typeof nfMonSimbolo==='function'?nfMonSimbolo(m):'')||''; return (m!=='P' && (!s||s==='$')) ? 'U$'+m : (s||'$'); }
// % de GASTOS (ej. comisión de MELI): baja el precio unitario de venta. Arranca en 0.
function futGastos(v){ window._futGastos=Math.max(0,Math.min(100,parseFloat(String(v).replace(',','.'))||0)); _futPintar(true); }
function _futPintar(soloTabla){
  const r=window._futData; if(!r) return;
  const S=_futSimb(), g=window._futGastos||0;
  const F=n=>n==null?'—':(Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const P=n=>n==null?'—':(Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:1,maximumFractionDigits:1})+' %';
  const col=n=>n==null?'var(--t3)':(n<0?'#A32D2D':'#166534');
  const modoTxt={ al100:'precio con IVA incluido: se le saca el IVA', parcial:`precio con ${F(r.fac.dto)}% de descuento: ya es neto`, sinfiscal:'sin IVA (no fiscal): el precio es el final' }[r.fac.modo]||'';
  let tv=0,tc=0,sin=0;
  const filas=r.items.map(x=>{
    const pu=x.precioU*(1-g/100), venta=pu*x.can;
    const costo=x.costoU==null?null:x.costoU*x.can;
    if(costo==null) sin++; else { tv+=venta; tc+=costo; }
    const util=costo==null?null:venta-costo, marg=costo==null||!venta?null:(venta-costo)/venta*100;
    return `<tr>
      <td class="fut-mono">${esc(x.art||'')}</td><td class="fut-des" title="${esc(x.des||'')}">${esc(x.des||'')}</td>
      <td class="r fut-mono">${x.can}</td>
      <td class="r fut-mono fut-dest">${F(pu)}</td>
      <td class="r fut-mono">${F(venta)}</td>
      <td class="r fut-mono fut-chico" title="Despacho ${esc(x.despacho||'')}${x.estimado?' · cotización ESTIMADA (dólar aduana)':''}">${x.costoU==null?esc(x.motivo||'sin costo'):(x.enPesos?'$ '+F(x.costoUsd)+' (en pesos)':'U$S '+F(x.costoUsd)+' × '+F(x.cotCosto)+(x.estimado?' *':''))}</td>
      <td class="r fut-mono fut-dest">${F(x.costoU)}</td>
      <td class="r fut-mono">${F(costo)}</td>
      <td class="r fut-mono" style="font-weight:700;color:${col(util)}">${F(util)}</td>
      <td class="r fut-mono" style="color:${col(marg)}">${P(marg)}</td></tr>`;
  }).join('');
  const tu=tv-tc, tm=tv?tu/tv*100:null;
  const tabla=`<table id="fut-tabla" class="fut-t"><thead><tr>
      <th>Artículo</th><th>Descripción</th><th class="r">Cant.</th><th class="r">Precio unit. ${esc(S)}</th><th class="r">Venta ${esc(S)}</th>
      <th class="r">Costo despacho</th><th class="r">Costo unit. ${esc(S)}</th><th class="r">Costo ${esc(S)}</th><th class="r">Utilidad ${esc(S)}</th><th class="r" title="Ganancia sobre la venta: (venta − costo) ÷ venta">% s/venta</th></tr></thead>
    <tbody>${filas}</tbody>
    <tfoot><tr><td>TOTAL</td><td></td><td></td><td></td><td class="r fut-mono">${F(tv)}</td><td></td><td></td><td class="r fut-mono">${F(tc)}</td>
      <td class="r fut-mono" style="color:${col(tu)}">${F(tu)}</td><td class="r fut-mono" style="color:${col(tm)}">${P(tm)}</td></tr></tfoot></table>`;
  const notas=(sin?`<div style="margin-top:8px;font-size:12px;color:#854F0B">⚠ ${sin} renglón${sin>1?'es':''} sin costo: no ${sin>1?'entran':'entra'} en el total.</div>`:'')
    +(r.items.some(x=>x.estimado)?`<div style="margin-top:4px;font-size:11px;color:var(--t3)">* despacho sin cotización: se usó el dólar aduana de Monedas.</div>`:'');
  const body=document.getElementById('vc-body');
  if(soloTabla && document.getElementById('fut-wrap')){ document.getElementById('fut-wrap').innerHTML=tabla; document.getElementById('fut-notas').innerHTML=notas; return; }
  body.innerHTML=`<style>
      .fut-t{width:100%;border-collapse:separate;border-spacing:0;font-size:12px}
      .fut-t th{position:sticky;top:0;z-index:2;background:var(--s2);color:var(--t2);font-size:11px;font-weight:700;text-align:left;padding:6px 8px;border-bottom:1px solid var(--b1);white-space:nowrap}
      .fut-t td{padding:5px 8px;border-bottom:1px solid var(--b1);white-space:nowrap}
      .fut-t .r{text-align:right} .fut-mono{font-family:var(--mono)} .fut-chico{font-size:11px;color:var(--t2)}
      .fut-t .fut-des{max-width:340px;overflow:hidden;text-overflow:ellipsis}
      .fut-t td.fut-dest{background:rgba(55,138,221,.12);font-weight:700;color:#185FA5}
      .fut-t tfoot td{position:sticky;bottom:0;background:var(--s1);border-top:2px solid var(--acc);font-weight:700;font-size:13px}
    </style>
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:8px;font-size:12px;color:var(--t2)">
      <span>Moneda de la factura: <b>${esc(S)}</b>${r.fac.moneda!=='P'?` · cotización ${F(r.fac.cotiz)}`:''} · ${esc(modoTxt)}</span>
      <span style="margin-left:auto;display:flex;align-items:center;gap:6px;background:rgba(239,159,39,.14);padding:4px 10px;border-radius:8px;color:#854F0B">
        <b>% Gastos</b> (ej. MELI)
        <input id="fut-gastos" class="finp" type="text" inputmode="decimal" value="${String(g).replace('.',',')}" style="width:70px;text-align:right"
          onfocus="this.select()" onmouseup="event.preventDefault()"
          onchange="futGastos(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();futGastos(this.value);this.select()}">
        <span style="font-size:11px">se descuenta del precio unitario</span></span>
    </div>
    <div id="fut-wrap" style="max-height:62vh;overflow:auto;border:1px solid var(--b1);border-radius:8px">${tabla}</div>
    <div id="fut-notas">${notas}</div>`;
}

// ── Eliminar comprobante ──────────────────────────────────
// Borra el registro y sus ítems, y LIBERA EL NÚMERO. Por eso sólo se permite
// dentro del mes de la factura: fuera de ese plazo dejaría un hueco o un
// duplicado en la numeración. Requiere el permiso 'fac/eliminar'.
async function facEliminar(facNro){
  const f=FACS.find(x=>x.fac_nro===facNro);
  if(!f) return;
  const msg=`¿ELIMINAR el comprobante ${facNro}?\n\n`
    +`Se borra el comprobante y todos sus ítems, y el stock vuelve al artículo y al despacho.\n`
    +`El numerador NO cambia: si hace falta reutilizar el número, corregilo a mano en Tipos de Comprobantes.`;
  if(!confirm(msg)) return;
  if(!confirm(`Confirmá una vez más: ${facNro} se borra definitivamente.`)) return;
  try{
    const res=await apiPost('/facturas/eliminar',{fac_nro:facNro});
    if(!res.ok){
      if(res.detalle&&res.detalle.length) alert('⛔ No se pudo eliminar\n\n'+res.detalle.map(d=>`• ${d.art}: ${d.motivo||'?'}`).join('\n'));
      else toast(res.error||'No se pudo eliminar','err');
      return; }
    FACS=FACS.filter(x=>x.fac_nro!==facNro);
    await facRefrescarNro(facNro);
    if(typeof reloadArts==='function'){ try{ await reloadArts(); }catch(_){} }
    facSelIdx=null;
    renderFac();
    const det=document.getElementById('fac-det');
    if(det) det.innerHTML='<div style="padding:24px;color:var(--t3);text-align:center">Comprobante eliminado</div>';
    toast(`✓ ${facNro} eliminado — stock devuelto`,'scs');
  }catch(e){ console.error('facEliminar:',e); toast('Error al eliminar: '+e.message,'err'); }
}

// ── Anular comprobante ────────────────────────────────────
// El server revalida (sin CAE + saldo = total) y devuelve el stock
// al artículo y al despacho. No borra: marca ANULADA.
async function facAnular(facNro) {
  const f=FACS.find(x=>x.fac_nro===facNro);
  if(!f) return;
  // Ya entregada: el stock vuelve igual, pero la mercadería tiene que haber vuelto (Ricardo, 29/12/2026)
  const _sal=(f.fac_salida||'').substring(0,10);
  const _avSal=_sal?`\n\n⚠️ Figura ENTREGADA el ${_sal.split('-').reverse().join('/')}: el stock vuelve igual. Verificá que la mercadería haya vuelto.`:'';
  if(!confirm(`¿Anular el comprobante ${facNro}?\n\nEl stock vuelve al artículo y al despacho.\nEl comprobante queda marcado como ANULADO (no se borra ni se libera el número) y sus renglones quedan guardados.${_avSal}\n\nEsta acción no se puede deshacer.`)) return;
  try{
    const res=await apiPost('/facturas/anular',{fac_nro:facNro});
    if(!res.ok){
      if(res.detalle&&res.detalle.length){
        alert('⛔ No se pudo anular\n\n'+res.detalle.map(d=>`• ${d.art}: ${d.motivo||'?'}`).join('\n'));
      } else toast(res.error||'No se pudo anular','err');
      return;
    }
    await facRefrescarNro(facNro);
    if(typeof reloadArts==='function'){ try{ await reloadArts(); }catch(_){} }
    renderFac();
    const idx=filtFacs().findIndex(x=>x.fac_nro===facNro);
    if(idx>=0) selFac(idx);
    toast(`✓ ${facNro} anulado — stock devuelto`,'scs');
  }catch(e){ console.error('facAnular:',e); toast('Error al anular: '+e.message,'err'); }
}

// Ciudad / Provincia del cliente en una sola línea
function _ccLocProv(cli){
  const loc=(cli?.CLI_LOCAL||'').trim();
  const pcia=(cli?.CLI_PROVIN||'').trim();
  const pd=(TABLAS['PCIA']||[]).find(p=>p.CODIGO===pcia);
  const pn=pd?(pd.DETALLE||pcia):pcia;
  if(loc&&pn) return loc+' / '+pn;
  return loc||pn||'—';
}

// Guardar la fecha de entrega del comprobante
// ── Comentario interno del comprobante (fac_coment) ──────────
// Nota interna: NO se imprime. Viene de FACTREF.DBF del DOS.
// Editable con permiso de modificar comprobantes; después, por grupo (Ricardo, Oct 2026).
async function facComentario(facNro){
  const f=FACS.find(x=>x.fac_nro===facNro); if(!f) return;
  await facRefrescar(f);        // siempre el dato del server
  const puede=(typeof puedeh==='function') && puedeh('fac','ver') && !sgvBtnOculto('fac-comentario');
  document.getElementById('fac-coment-modal')?.remove();
  const m=document.createElement('div');
  m.id='fac-coment-modal';
  m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center';
  m.innerHTML=`<div style="background:var(--s1);border:1px solid var(--b1);border-radius:10px;padding:16px;width:min(480px,92vw)">
      <div style="font-weight:700;margin-bottom:8px">💬 Comentario · ${esc(facNro)}</div>
      <textarea id="fac-coment-txt" maxlength="2000" ${puede?'':'readonly'}
        style="width:100%;box-sizing:border-box;height:140px;resize:vertical;background:var(--s3);border:1px solid var(--b1);border-radius:6px;color:var(--txt);padding:8px;font-size:13px">${esc(f.fac_coment||'')}</textarea>
      <div style="font-size:11px;color:var(--t3);margin-top:4px">Nota interna: no sale impresa.</div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">
        <button class="btn" onclick="document.getElementById('fac-coment-modal').remove()">${puede?'Cancelar':'Cerrar'}</button>
        ${puede?`<button class="btn pri" onclick="facComentarioGuardar('${facNro}')">Guardar</button>`:''}
      </div></div>`;
  m.addEventListener('mousedown',e=>{ if(e.target===m) m.remove(); });
  m.addEventListener('keydown',e=>{ if(e.key==='Escape') m.remove(); });
  document.body.appendChild(m);
  const t=document.getElementById('fac-coment-txt'); t.focus(); t.setSelectionRange(t.value.length,t.value.length);
}
async function facComentarioGuardar(facNro){
  const txt=(document.getElementById('fac-coment-txt')?.value||'').trim();
  try{
    const res=await apiPost('/facturas/comentario',{ fac_nro:facNro, comentario:txt });
    if(!res.ok){ toast(res.error||'No se pudo guardar el comentario','err'); return; }
    const f=FACS.find(x=>x.fac_nro===facNro); if(f) f.fac_coment=res.comentario;
    document.getElementById('fac-coment-modal')?.remove();
    renderFac();
    toast(txt?'Comentario guardado':'Comentario borrado','scs');
  }catch(e){ console.error('facComentarioGuardar:',e); toast('Error: '+e.message,'err'); }
}

// ── FIRMAR: Preparó / Controló (sólo facturas; edita quien puede modificar) ──
async function facFirmar(facNro){
  const f=FACS.find(x=>x.fac_nro===facNro); if(!f) return;
  await facRefrescar(f);                    // siempre el dato del server
  const puede=(typeof puedeh==='function') && puedeh('fac','ver') && !sgvBtnOculto('fac-firmar') && !f.fac_anul;
  document.getElementById('fac-firma-modal')?.remove();
  const m=document.createElement('div');
  m.id='fac-firma-modal';
  m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center';
  const inp=(id,v)=>`<input id="${id}" class="finp" value="${esc(v||'')}" maxlength="40" ${puede?'':'readonly'} style="width:100%;box-sizing:border-box;text-transform:uppercase">`;
  m.innerHTML=`<div style="background:var(--s1);border:1px solid var(--b1);border-radius:10px;padding:16px;width:min(380px,92vw)">
      <div style="font-weight:700;margin-bottom:12px">✍ Firmar · ${esc(facNro)}</div>
      <label style="font-size:12px;color:var(--t2)">Preparó</label>${inp('fac-firma-prep',f.fac_preparo)}
      <div style="height:8px"></div>
      <label style="font-size:12px;color:var(--t2)">Controló</label>${inp('fac-firma-ctrl',f.fac_controlo)}
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
        <button class="btn" onclick="document.getElementById('fac-firma-modal').remove()">${puede?'Cancelar':'Cerrar'}</button>
        ${puede?`<button class="btn pri" onclick="facFirmarGuardar('${facNro}')">Guardar</button>`:''}
      </div></div>`;
  m.addEventListener('mousedown',e=>{ if(e.target===m) m.remove(); });
  m.addEventListener('keydown',e=>{ if(e.key==='Escape') m.remove(); if(e.key==='Enter' && puede) facFirmarGuardar(facNro); });
  document.body.appendChild(m);
  document.getElementById('fac-firma-prep')?.focus();
}
async function facFirmarGuardar(facNro){
  const preparo=document.getElementById('fac-firma-prep')?.value||'', controlo=document.getElementById('fac-firma-ctrl')?.value||'';
  try{
    const res=await apiPost('/facturas/campo',{ fac_nro:facNro, campo:'firmas', valor:{ preparo, controlo } });
    if(!res.ok){ toast(res.error||'No se pudo guardar','err'); return; }
    const f=FACS.find(x=>x.fac_nro===facNro); if(f){ f.fac_preparo=res.fac_preparo; f.fac_controlo=res.fac_controlo; }
    document.getElementById('fac-firma-modal')?.remove();
    toast('Firmas guardadas','scs');
    renderFac();
  }catch(e){ console.error('facFirmarGuardar:',e); toast('Error: '+e.message,'err'); }
}

// Factura CON DESCUENTO (subfacturada): en el borrador las percepciones no van
// antes del TOTAL real (no lo integran: son de lo facturado). Se detallan DESPUÉS
// del total, en pesos, y si hay más de una se totalizan (Ricardo, Nov 2026).
function facPercepFact(f){
  const L=(Array.isArray(f.fac_percep_det)?f.fac_percep_det:[]).filter(p=>(Number(p.importe)||0)>0);
  return { L, tot:Math.round(L.reduce((a,p)=>a+(Number(p.importe)||0),0)*100)/100 };
}

// Transporte / Esperar Pago (permiso de modificar comprobantes)
async function facGuardarCampo(facNro, campo, valor){
  try{
    const res=await apiPost('/facturas/campo',{ fac_nro:facNro, campo, valor });
    if(!res.ok){ toast(res.error||'No se pudo guardar','err'); }
    else {
      const f=FACS.find(x=>x.fac_nro===facNro);
      if(f){ if('fac_transp' in res) f.fac_transp=res.fac_transp; if('fac_esperar_pago' in res) f.fac_esperar_pago=res.fac_esperar_pago; }
      toast(campo==='transp'?'Transporte guardado':(res.fac_esperar_pago?'Marcado: Esperar Pago':'Esperar Pago desmarcado'),'scs');
    }
  }catch(e){ console.error('facGuardarCampo:',e); toast('Error: '+e.message,'err'); }
  renderFac();
}

async function facGuardarSalida(facNro, val){
  try{
    const res=await apiPost('/facturas/salida',{ fac_nro:facNro, salida: val||null });
    if(!res.ok){ toast(res.error||'No se pudo guardar la fecha','err'); return; }
    const f=FACS.find(x=>x.fac_nro===facNro);
    if(f) f.fac_salida = val||null;
    renderFac();
    toast(val?'Fecha de entrega guardada':'Marcado como pendiente de entrega','scs');
  }catch(e){ console.error('facGuardarSalida:',e); toast('Error: '+e.message,'err'); }
}

async function facImprimir(modo) {
  modo = (modo==='afip')?'afip':'real';
  if(facSelIdx===null){toast('Seleccioná una factura','err');return;}
  const f = filtFacs()[facSelIdx];
  if(!f){toast('Factura no encontrada','err');return;}
  // Un comprobante NO CONTABLE no es fiscal: nunca se imprime como factura,
  // sale siempre como borrador (aunque se llame a esta función con 'afip').
  // NO CONTABLE → se imprime directamente como BORRADOR (Ricardo, Dic 2026)
  {
    const _pf=facGetPrefijo(f.fac_nro), _tc=facGetTipo(f.fac_nro);
    const _ct=CTIPS.find(c=>c.prefijo===_pf&&c.tipo===_tc)||CTIPS.find(c=>c.prefijo===_pf);
    if(_ct && !_ct.contable){ return facImprimirBorrador(); }
  }
  const cli = facFindCli(f.fac_cli);
  const emp = f.fac_empresa || (f.fac_nro||'').substring(0,1);
  const ed  = EMP_DATA[emp] || EMP_DATA['H'];
  const mon = nfMonSimbolo(f.fac_moneda);
  const fec = f.fac_fec?f.fac_fec.substring(0,10).split('-').reverse().join('/'):'—';
  const tipoChar = facGetTipo(f.fac_nro);
  const tipoLabel = TIPO_LABEL[tipoChar] || 'Factura';
  const items = await sbLoadItemsFac(f.fac_nro);
  const tiva = f.fac_tiva || cli?.CLI_IVA || '';
  const prefijo = facGetPrefijo(f.fac_nro);
  const ctip = CTIPS.find(c=>c.prefijo===prefijo&&c.empresa===emp);
  // La LETRA sale del 2º carácter del prefijo (H·A·4 = Hatsu / letra A / suc 4).
  //   A → discrimina IVA (Responsable Inscripto o Monotributista, éste con leyenda Ley 27.618)
  //   B → Consumidor Final / Exento / No Resp.: IVA incluido, se muestra discriminado
  //   X → no chequea condición de IVA; el total ES el precio facturado
  // Sólo si el prefijo no trae una letra válida se deduce por la condición del
  // cliente, como respaldo para comprobantes viejos.
  let letra = (prefijo.charAt(1)||'').toUpperCase();
  if(!['A','B','C','X'].includes(letra)){
    if(tiva==='I') letra='A';
    else if(tiva==='M') letra='A';
    else if(tiva==='C'||tiva==='N'||tiva==='E') letra='B';
    else letra='C';
  }
  let qrUrl = '';
  if(f.fac_cae) {
    const ptoVta = parseInt(prefijo.replace(/[^0-9]/g,''))||1;
    const cuitEmp = parseInt((ed.cuit||'').replace(/\D/g,''));
    const cuitDoc = cli?.CLI_CUIT ? parseInt((cli.CLI_CUIT||'').replace(/\D/g,'')) : 0;
    const cbteTipo = tipoChar==='F' ? (letra==='A'?1:letra==='B'?6:11) :
                     tipoChar==='C' ? (letra==='A'?3:letra==='B'?8:13) : 11;
    const qrData = {
      ver:1, fecha:f.fac_fec?f.fac_fec.substring(0,10):'',
      cuit: cuitEmp, ptoVta, tipoCmp: cbteTipo,
      nroCmp: parseInt((f.fac_nro||'').split('-')[1]||'0'),
      importe: f.fac_total||0, moneda:'PES', ctz:1,
      tipoDocRec: cuitDoc>0?80:99, nroDocRec: cuitDoc||0,
      tipoCodAut:'E', codAut: parseInt(f.fac_cae||'0')
    };
    const qrB64 = btoa(JSON.stringify(qrData));
    qrUrl = `https://www.afip.gob.ar/fe/qr/?p=${qrB64}`;
  }
  const subtotalNeto = (f.fac_sub||0)-(f.fac_iva||0);
  // Neto e IVA se muestran en A y en B (en B el IVA va incluido en el precio
  // pero igual se discrimina). En X no hay IVA: el total ES el precio facturado.
  const tieneIva = (f.fac_iva||0)>0;
  // ── Modo de impresión: 'afip' (declarado) o 'real' (interna) ──
  const _esAfip = modo==='afip';
  // La FACTURA va siempre en PESOS: se aplica el descuento Y la cotización.
  // El BORRADOR/presupuesto va en la moneda elegida y con el valor pleno.
  const _cot = Number(f.fac_cotiz)||1;
  const _factor = _esAfip ? (1-(Number(f.fac_monpor)||0)/100)*_cot : 1;
  const _monImp = _esAfip ? '$' : mon;        // símbolo a usar en la impresión
  // Con descuento, precio × cotización × (1−dto) YA es el neto (el descuento
  // cumple la función de sacar el IVA). Sin descuento el precio de lista trae
  // IVA incluido y hay que dividirlo.
  const _conDto = _esAfip && (Number(f.fac_monpor)||0) !== 0;
  // Sin descuento el neto declarado sale de dividir el precio (que trae IVA);
  // con descuento, `fac_neto_afip` ya viene calculado como precio×cotiz×(1−dto).
  // En una NC/ND POR LEYENDA el neto y el exento vienen cargados a mano: no se
  // deducen de los ítems ni de restar el IVA al subtotal.
  const _esLey = !!f.fac_leyenda;
  const _leyNeto = _esLey ? (Number(f.fac_ley_neto)||0)*_factor : 0;
  const _leyExento = _esLey ? (Number(f.fac_ley_exento)||0)*_factor : 0;
  const _netoSinDto = _esLey ? _leyNeto : (items||[]).reduce((a,it)=>
    a + ((Number(it.ite_uni)||0)*_factor)/(1+(Number(it.ite_iva_porc)||21)/100)*(Number(it.ite_can)||0), 0);
  const _vNeto   = _esLey ? _leyNeto
    : (_esAfip
      ? (_conDto ? (Number(f.fac_neto_afip)>0 ? Number(f.fac_neto_afip) : subtotalNeto*_factor) : _netoSinDto)
      : subtotalNeto);
  const _vIva    = _esAfip
    ? (_conDto ? (Number(f.fac_iva_afip)>0 ? Number(f.fac_iva_afip) : (f.fac_iva||0)*_factor)
               : (f.fac_iva||0)*_factor)
    : (f.fac_iva||0);
  const _vTotal  = _esAfip ? (Number(f.fac_total_afip)>0? Number(f.fac_total_afip): (f.fac_total||0)*_factor) : (f.fac_total||0);
  const codComp = letra==='A'?'01':letra==='B'?'06':'11';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>${tipoLabel} ${f.fac_nro||''}</title>
<style>

  /* NC/ND por leyenda: el detalle va en texto, ocupando toda la tabla */
  td.leyenda{white-space:pre-wrap;line-height:1.6;padding:6px 4px;font-size:10px;text-align:left}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Arial,sans-serif;font-size:11px;color:#000;background:#fff}
  .page{width:210mm;min-height:297mm;margin:0 auto;padding:10mm 10mm}
  @page{margin:10mm 10mm}
  .header{display:grid;grid-template-columns:1fr 40mm 1fr;gap:0;margin-bottom:4mm;border:1px solid #000}
  .h-left,.h-right{padding:3mm}
  .h-center{border-left:1px solid #000;border-right:1px solid #000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2mm}
  .letra-box{font-size:28px;font-weight:700;border:2px solid #000;width:20mm;height:20mm;display:flex;align-items:center;justify-content:center;margin-bottom:2mm}
  .emp-nombre{font-size:14px;font-weight:700;text-transform:uppercase;margin-bottom:2mm}
  .emp-dato{font-size:9px;line-height:1.4;color:#333}
  .comp-titulo{font-size:13px;font-weight:700;margin-bottom:2mm;text-align:right}
  .comp-nro{font-size:12px;font-weight:700;margin-bottom:2mm;text-align:right}
  .comp-dato{font-size:9px;line-height:1.6;text-align:right}
  .cli-box{border:1px solid #000;padding:3mm;margin-bottom:3mm;display:grid;grid-template-columns:1fr 1fr;gap:1mm 4mm;font-size:10px}
  .cli-row{display:flex;gap:2mm}
  .cli-lbl{color:#555;white-space:nowrap}
  .cli-val{font-weight:600}
  .cli-full{grid-column:1/-1}
  .items-table{width:100%;border-collapse:collapse;margin-bottom:3mm;font-size:9px;table-layout:fixed}
  .items-table th{background:#000;color:#fff;padding:1.5mm 1mm;text-align:left;font-weight:600;font-size:8px;text-transform:uppercase;white-space:nowrap;overflow:hidden}
  .items-table th.r{text-align:right}
  .items-table td{padding:1mm 1mm;border-bottom:1px solid #ddd;vertical-align:middle;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .items-table td.r{text-align:right;font-family:monospace;font-size:8.5px}
  .items-table td.des{font-size:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .items-table td.cod{font-family:monospace;font-size:8px;white-space:nowrap}
  .items-table tr:nth-child(even){background:#f9f9f9}
  .footer-grid{display:grid;grid-template-columns:1fr auto;gap:4mm;margin-top:3mm}
  .totales{border:1px solid #000;padding:3mm;min-width:60mm}
  .tot-row{display:flex;justify-content:space-between;padding:1mm 0;font-size:10px;border-bottom:1px solid #eee}
  .tot-row:last-child{border-bottom:none;font-size:13px;font-weight:700;padding-top:2mm}
  .tot-lbl{color:#555}
  .tot-val{font-family:monospace;font-weight:600}
  .cae-box{border:1px solid #000;padding:3mm;font-size:9px;margin-top:3mm;display:flex;gap:4mm;align-items:center}
  .cae-datos{flex:1}
  .cae-dato{margin-bottom:1mm}
  .qr-img{width:22mm;height:22mm}
  .extras-box{font-size:9px;border:1px solid #ddd;padding:2mm 3mm;margin-bottom:2mm}
  @media print{body{margin:0}.page{width:100%;min-height:0;padding:0}.no-print{display:none}}
</style>
</head>
<body>
<div class="page">
  <div class="no-print" style="text-align:right;margin-bottom:4mm">
    <button onclick="window.print()" style="padding:5px 14px;background:#1a56db;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px;margin-right:6px">🖨 Imprimir</button>
    <button onclick="window.close()" style="padding:5px 14px;background:#666;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px">✕ Cerrar</button>
  </div>
  <div class="header">
    <div class="h-left">
      <div class="emp-nombre">${esc(ed.razon)}</div>
      <div class="emp-dato">${esc(ed.domic)}</div>
      <div class="emp-dato">${esc(ed.ciudad)}</div>
      <div class="emp-dato">${esc(ed.tel)}</div>
      <div class="emp-dato" style="margin-top:1mm">${esc(ed.email)}</div>
      <div class="emp-dato" style="margin-top:2mm;font-weight:600">${esc(ed.iva)}</div>
    </div>
    <div class="h-center">
      <div class="letra-box">${letra}</div>
      <div style="font-size:8px;text-align:center">COD. ${codComp}</div>
      ${!_esAfip&&(Number(f.fac_monpor)||0)!==0?`<div style="font-size:8px;text-align:center;color:#b45309;font-weight:700;margin-top:2px">COPIA INTERNA · VALOR REAL</div>`:''}
      ${_esAfip&&!f.fac_cae?`<div style="font-size:9px;text-align:center;color:#b91c1c;font-weight:700;margin-top:2px;border:1px solid #b91c1c;padding:2px">SIN VALOR FISCAL · PENDIENTE DE AUTORIZACIÓN AFIP</div>`:''}
    </div>
    <div class="h-right">
      <div class="comp-titulo">${esc(tipoLabel)}</div>
      <div class="comp-nro">${(()=>{
        const nro=f.fac_nro||'';
        const partes=nro.split('-');
        if(partes.length<2) return esc(nro);
        const ptoVtaNum=parseInt(partes[0].replace(/[^0-9]/g,''))||0;
        return String(ptoVtaNum).padStart(4,'0')+'-'+partes.slice(1).join('-');
      })()}</div>
      <div class="comp-dato" style="margin-top:2mm">Buenos Aires, ${fec}</div>
      <div class="comp-dato" style="margin-top:3mm">CUIT: ${esc(ed.cuit)}</div>
      <div class="comp-dato">ING.BRUTOS C.M.: ${esc(ed.iibb)}</div>
      <div class="comp-dato">IMP. INTERNOS INSCRIPTO</div>
      <div class="comp-dato">INICIO ACTIVIDADES: ${esc(ed.inicio)}</div>
    </div>
  </div>
  <div class="cli-box" style="position:relative;min-height:22mm">
    <!-- IZQUIERDA: fluye normal, max 55% del ancho -->
    <div style="max-width:55%;font-size:9px">
      <div style="font-weight:700;font-size:11px">${esc(cli?.CLI_RAZON||'CONSUMIDOR FINAL')} <span style="font-weight:400;font-size:9px;color:#555">(${esc((cli?.CLI_CODIGO||f.fac_cli||'').trim())})</span></div>
      <div style="height:2mm"></div>
      <div style="color:#333">${esc(cli?.CLI_DOMIC||'—')}</div>
      <div style="color:#333">${esc(cli?.CLI_LOCAL||'—')}</div>
      <div style="color:#333">${esc((typeof PCIA!=='undefined'?PCIA[cli?.CLI_PROVIN||'']||cli?.CLI_PROVIN:cli?.CLI_PROVIN)||'—')}</div>
    </div>
    <!-- DERECHA: posición absoluta fija a 110mm del borde izquierdo -->
    <div style="position:absolute;top:8mm;left:110mm;font-size:9px;width:80mm">
      <div><span style="color:#555">CUIT: </span><strong>${esc(cli?.CLI_CUIT||'—')}</strong></div>
      <div><span style="color:#555">IVA: </span>${esc(IVA_DESC[tiva]||tiva||'Consumidor Final')}</div>
      <div><span style="color:#555">Cond. Pago: </span>${(()=>{
        const cpVal=cli?.CLI_CONPAG||f.fac_conpag||'';
        const cpObj=(TABLAS['CPAG']||[]).find(x=>x.CODIGO===cpVal);
        return esc(cpObj?cpObj.DETALLE:cpVal||'—');
      })()}</div>
    </div>
  </div>
  <table class="items-table">
    <thead>
      <tr>
        <th style="width:18mm">Código</th>
        <th>Descripción</th>
        <th style="width:20mm">Despacho</th>
        <th class="r" style="width:10mm">Cant</th>
        <th class="r" style="width:20mm">Precio s/IVA</th>
        <th class="r" style="width:20mm">Subtotal</th>
      </tr>
    </thead>
    <tbody>
      ${f.fac_leyenda ? `<tr><td colspan="6" class="leyenda">${esc(f.fac_leyenda)}</td></tr>` : ''}
      ${items.map(it=>{
        const art=sgvArt(it.ite_art);
        const desArt=art?art.ART_DES:(it.ite_desp||'');
        return `<tr>
          <td class="cod">${esc(it.ite_art||'')}</td>
          <td class="des" title="${esc(desArt)}">${esc(desArt)}</td>
          <td class="cod">${esc(it.ite_desp||'')}</td>
          <td class="r">${it.ite_can||0}</td>
          <td class="r">${(()=>{
            // Unitario SIN IVA:
            //   · sin descuento → el precio de lista trae IVA incluido, así que
            //     se divide por (1+IVA).  ej. 63.550 / 1,21 = 52.520,66
            //   · con descuento → precio × cotización × (1−dto) YA es el neto:
            //     el descuento cumple esa función.  ej. 41×1550×0,50 = 31.775
            const n = _conDto ? (it.ite_uni||0)*_factor
                              : ((it.ite_uni||0)*_factor)/(1+(it.ite_iva_porc||21)/100);
            return _monImp+' '+fmtN(n, 2);
          })()}</td>
          <td class="r">${(()=>{
            const u = _conDto ? (it.ite_uni||0)*_factor
                              : ((it.ite_uni||0)*_factor)/(1+(it.ite_iva_porc||21)/100);
            return _monImp+' '+fmtN(u*(it.ite_can||0), 2);
          })()}</td>
        </tr>`;
      }).join('')}
      ${items.length<8?Array(8-items.length).fill('<tr><td colspan="6" style="height:6mm">&nbsp;</td></tr>').join(''):''}
    </tbody>
  </table>
  <div class="footer-grid">
    <div></div>
    <div class="totales">
      ${tieneIva?`
        <div class="tot-row"><span class="tot-lbl">Subtotal neto</span><span class="tot-val">${_monImp} ${fmt(_vNeto)}</span></div>
        ${_leyExento>0.005?`<div class="tot-row"><span class="tot-lbl">Exento</span><span class="tot-val">${_monImp} ${fmt(_leyExento)}</span></div>`:''}
        ${(()=>{
          // IVA discriminado por alícuota. El IMPORTE TOTAL es el declarado
          // (`_vIva`): los ítems guardan `ite_iva_imp` calculado sobre el neto
          // dividido por (1+IVA), que no es la base que se factura.
          // Los ítems sólo se usan para saber QUÉ alícuotas hay y en qué
          // proporción repartir ese total.
          const porAlic={};
          items.forEach(it=>{ const pct=Number(it.ite_iva_porc)||0; if(!pct) return;
            porAlic[pct]=(porAlic[pct]||0)+(Number(it.ite_uni)||0)*(Number(it.ite_can)||0); });
          const alics=Object.keys(porAlic).sort((a,b)=>b-a);
          if(!alics.length) return `<div class="tot-row"><span class="tot-lbl">IVA</span><span class="tot-val">${_monImp} ${fmt(_vIva)}</span></div>`;
          if(alics.length===1) return `<div class="tot-row"><span class="tot-lbl">IVA ${fmt(alics[0])}%</span><span class="tot-val">${_monImp} ${fmt(_vIva)}</span></div>`;
          // Varias alícuotas: se prorratea el IVA declarado según el peso de cada una
          const baseTot=alics.reduce((a,p)=>a+porAlic[p]*(Number(p)/100),0)||1;
          return alics.map(pct=>{
            const parte=_vIva*(porAlic[pct]*(Number(pct)/100))/baseTot;
            return `<div class="tot-row"><span class="tot-lbl">IVA ${fmt(pct)}%</span><span class="tot-val">${_monImp} ${fmt(parte)}</span></div>`;
          }).join('');
        })()}
      `:''}
      ${(Array.isArray(f.fac_percep_det)&&f.fac_percep_det.length)
        // El importe guardado YA está en pesos declarados (el server lo calcula sobre el neto
        // declarado): en la factura va tal cual; en el borrador se pasa a la moneda real
        ? f.fac_percep_det.map(p=>`<div class="tot-row"><span class="tot-lbl">${esc(p.detalle||'Perc. IIBB')} (${fmt(p.pct)}%)</span><span class="tot-val">${_monImp} ${fmt(_esAfip ? (Number(p.importe)||0) : (Number(p.importe)||0)/(((1-(Number(f.fac_monpor)||0)/100)*_cot)||1))}</span></div>`).join('')
        : ((f.fac_percib||0)>0?`<div class="tot-row"><span class="tot-lbl">Perc. IIBB</span><span class="tot-val">${_monImp} ${fmt((f.fac_percib||0)*_factor)}</span></div>`:'')}
      <div class="tot-row"><span class="tot-lbl">TOTAL</span><span class="tot-val">${_monImp} ${fmt(_vTotal)}</span></div>
    </div>
  </div>
  ${(_esAfip && String(tiva).trim().toUpperCase()==='M' && (prefijo.charAt(1)||'').toUpperCase()==='A')
    ? `<div style="margin-top:3mm;font-size:9px;font-style:italic;border:1px solid #999;padding:1.5mm 2mm">${NF_LEY_MONOTRIBUTO}</div>` : ''}
  ${f.fac_cae?`
  <div class="cae-box">
    <div class="cae-datos">
      <div class="cae-dato"><strong>CAE N°:</strong> ${esc(f.fac_cae)}</div>
      <div class="cae-dato"><strong>Fecha Vto. CAE:</strong> ${esc(f.fac_cae_vto||'—')}</div>
      <div class="cae-dato" style="margin-top:2mm;font-size:8px;color:#555">
        Comprobante autorizado por A.F.I.P. — Este comprobante es válido como factura.
      </div>
    </div>
    <div style="text-align:center">
      <img src="https://api.qrserver.com/v1/create-qr-code/?size=80x80&data=${encodeURIComponent(qrUrl)}" class="qr-img" alt="QR AFIP">
      <div style="font-size:7px;margin-top:1mm">Verificar en AFIP</div>
    </div>
  </div>
  `:`
  <div class="cae-box" style="background:#fffbeb">
    <div style="color:#b45309;font-weight:600">⚠️ BORRADOR — Comprobante no autorizado por AFIP</div>
  </div>
  `}
</div>
</body>
</html>`;

  const win = window.open('','_blank','width=900,height=700');
  if(win){ win.document.write(html); win.document.close();
    if(typeof sgvMailBoton==='function') sgvMailBoton(win,{ empresa:emp, para:cli?.CLI_EMAIL||'', vend:(f.fac_vend||cli?.CLI_VEND||''), nro:f.fac_nro, titulo:tipoLabel, razon:cli?.CLI_RAZON||'' }); }
  else { toast('Activá ventanas emergentes en el navegador','err'); }
}

// ── Impresión BORRADOR (interna / valor REAL, layout simple) ──
async function facImprimirBorrador() {
  if(facSelIdx===null){toast('Seleccioná una factura','err');return;}
  const f = filtFacs()[facSelIdx];
  if(!f){toast('Factura no encontrada','err');return;}
  const cli = facFindCli(f.fac_cli);
  const mon = nfMonSimbolo(f.fac_moneda);
  const fec = f.fac_fec?f.fac_fec.substring(0,10).split('-').reverse().join('/'):'—';
  const items = await sbLoadItemsFac(f.fac_nro);

  // CHEQUE RECHAZADO (tipo R): se imprime el cheque con los datos tal cual se
  // cargaron, en vez de una grilla de ítems que no tiene.
  const _bChq = (f.fac_nro||'').trim().slice(-1).toUpperCase()==='R';
  let _bChqHtml = '';
  if(_bChq){
    let c=null;
    try{ const r=await apiGet('/cheques-rechazados/'+encodeURIComponent(f.fac_nro)); c=r&&r.cheque; }catch(_){}
    if(c){
      const bco=((TABLAS&&TABLAS['BANC'])||[]).find(b=>b.CODIGO===c.banco);
      const fp=c.fecha_pago?String(c.fecha_pago).substring(0,10).split('-').reverse().join('/'):'';
      const cel=(lbl,val,extra)=>`<div class="cq-c" ${extra||''}><div class="cq-l">${lbl}</div><div class="cq-v">${val||'&nbsp;'}</div></div>`;
      _bChqHtml = `
      <div class="cq">
        <div class="cq-f">${cel('Banco', esc((c.banco||'')+(bco?' — '+bco.DETALLE:'')), 'style="flex:1"')}${cel('Fecha de pago', fp, 'style="width:45mm"')}</div>
        <div class="cq-f">${cel('Localidad', esc(c.localidad||''), 'style="flex:1"')}${cel('N° de cheque', esc(c.numero||''), 'style="width:45mm"')}</div>
        <div class="cq-f">${cel('Librador', esc(c.librador||''), 'style="flex:1"')}${cel('Importe', '$ '+fmtN(c.importe||0,2), 'style="width:45mm" class="cq-imp"')}</div>
        <div class="cq-f">${cel('N° de cuenta', esc(c.cuenta||''), 'style="flex:1"')}${cel('Gasto', '$ '+fmtN(c.gasto||0,2), 'style="width:45mm"')}</div>
        ${c.concepto?`<div class="cq-f">${cel('Concepto', esc(c.concepto), 'style="flex:1"')}</div>`:''}
      </div>`;
    } else {
      _bChqHtml = f.fac_leyenda ? `<div class="ley">${esc(f.fac_leyenda)}</div>` : '';
    }
  }
  const esPesos = f.fac_moneda==='P';
  // ESTUCHES: un estuche POR UNIDAD del artículo, sumados por tipo. Van en el
  // borrador y el presupuesto, después de los ítems; en la factura oficial no
  // (Ricardo, Sep 2026). Sólo los artículos que tienen estuche cargado.
  const _estu={};
  items.forEach(it=>{
    const a=sgvArt(it.ite_art);
    const cod=(a?.ART_ESTU||'').trim(); if(!cod) return;
    _estu[cod]=(_estu[cod]||0)+(Number(it.ite_can)||0);
  });
  const _estuFilas=Object.entries(_estu).sort((a,b)=>a[0].localeCompare(b[0])).map(([cod,can])=>{
    const t=((typeof TABLAS!=='undefined'&&TABLAS['ESTU'])||[]).find(x=>x.CODIGO===cod);
    return `<tr><td class="cod">${esc(cod)}</td><td class="des">${esc(t?t.DETALLE:'')}</td><td class="r">${can}</td></tr>`;
  }).join('');
  const _estuTot=Object.values(_estu).reduce((a,b)=>a+b,0);

  const filas = items.map((it,i)=>{
    const art=sgvArt(it.ite_art);
    const desArt=art?art.ART_DES:(it.ite_desp||'');
    const punit=Number(it.ite_uni)||0;                 // precio c/IVA (real)
    const imp=punit*(Number(it.ite_can)||0);
    const zebra = i%2===1 ? 'background:#f3f4f6' : '';
    return `<tr style="${zebra}">
      <td class="cod">${esc(it.ite_art||'')}</td>
      <td class="des">${esc(desArt)}</td>
      <td class="r">${it.ite_can||0}</td>
      <td class="r">${mon} ${fmtN(punit,2)}</td>
      <td class="r">${mon} ${fmtN(imp,2)}</td>
    </tr>`;
  }).join('');
  const _subf = (Number(f.fac_monpor)||0)!==0;
  const percepFilas = (!_subf && esPesos && Array.isArray(f.fac_percep_det) && f.fac_percep_det.length)
    ? f.fac_percep_det.map(p=>`<tr class="tt"><td class="tl">${esc(p.detalle||'Perc. IIBB')} (${fmtN(p.pct,2)}%)</td><td class="tr">${mon} ${fmtN(p.importe,2)}</td></tr>`).join('')
    : '';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(f.fac_nro)}</title>
<style>
  *{box-sizing:border-box}
  body{font-family:Arial,sans-serif;font-size:12px;color:#000;background:#fff;margin:0;padding:10mm}
  .top{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #000;padding-bottom:3mm;margin-bottom:2mm}
  .nro{font-size:18px;font-weight:700;font-family:monospace}
  .fec{font-size:12px}
  .cli{font-size:12px;margin:2mm 0 4mm}
  table.it{width:100%;border-collapse:collapse}
  table.it thead th{text-align:left;font-size:11px;border-bottom:1.5px solid #000;padding:2mm 2mm;background:#e5e7eb}
  table.it thead th.r{text-align:right}
  table.it tbody td{padding:1.6mm 2mm;font-size:11px;border-bottom:1px solid #f0f0f0}
  table.it td.r{text-align:right;font-family:monospace}
  table.it td.cod{font-family:monospace;font-size:10px;white-space:nowrap}
  table.it td.des{font-size:11px}
  .estu{margin-top:5mm}
  .estu-tit{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:1.5mm}
  .estu table.it{max-width:110mm}
  .tot-wrap{display:flex;justify-content:flex-end;margin-top:4mm}
  table.tot{border-collapse:collapse;min-width:70mm}
  table.tot td{padding:1.4mm 2mm;font-size:12px}
  table.tot td.tl{text-align:left;color:#333}
  table.tot td.tr{text-align:right;font-family:monospace}
  table.tot tr.tt td{border-bottom:1px solid #eee}
  table.tot tr.sep td{border-top:1.5px solid #000;padding-top:0}
  table.tot tr.total td{font-size:14px;font-weight:700;padding-top:2mm}
  .noprint{margin-bottom:6mm}
  .ley{white-space:pre-wrap;line-height:1.6;font-size:12px;padding:3mm 0;border-bottom:1px solid #999;margin-bottom:3mm}
  .cq{border:1px solid #7fb3d5;border-radius:3mm;padding:4mm 5mm;margin:3mm 0 5mm;
      background:#e3f2fb repeating-linear-gradient(45deg,#cfe6f4 0,#cfe6f4 1px,transparent 1px,transparent 9px);
      -webkit-print-color-adjust:exact;print-color-adjust:exact}
  .cq-f{display:flex;gap:5mm;margin-bottom:3mm}
  .cq-f:last-child{margin-bottom:0}
  .cq-l{font-size:9px;color:#3d5a70;margin-bottom:1mm}
  .cq-v{font-size:12px;border-bottom:1px solid #9fc5de;padding-bottom:1mm;min-height:4mm}
  .cq-imp .cq-v{font-weight:700;font-size:13px;border:2px solid #1b2a36;padding:1mm 2mm;background:#fff}
  @media print{.noprint{display:none}body{padding:0}}
</style></head><body>
  <div class="noprint"><button onclick="window.print()" style="padding:6px 16px;background:#1a56db;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px">🖨 Imprimir</button></div>
  <div class="top"><span class="nro">${esc(f.fac_nro)}</span><span class="fec">Fecha: ${fec}</span></div>
  <div class="cli"><strong>Cliente:</strong> ${esc((f.fac_cli||'').trim())} — ${esc(cli?cli.CLI_RAZON:'')}</div>
  ${_bChq ? _bChqHtml : (f.fac_leyenda ? `<div class="ley">${esc(f.fac_leyenda)}</div>` : `
  <table class="it">
    <thead><tr>
      <th>Cód</th><th>Descripción</th><th class="r">Cant</th><th class="r">P.Unit</th><th class="r">Importe</th>
    </tr></thead>
    <tbody>${filas}</tbody>
  </table>`)}
  ${_estuFilas ? `
  <div class="estu">
    <div class="estu-tit">Estuches</div>
    <table class="it">
      <thead><tr><th>Código</th><th>Estuche</th><th class="r">Cantidad</th></tr></thead>
      <tbody>${_estuFilas}
        <tr><td colspan="2"><b>Total</b></td><td class="r"><b>${_estuTot}</b></td></tr>
      </tbody>
    </table>
  </div>` : ''}
  <div class="tot-wrap">
    <table class="tot">
      <tr class="tt"><td class="tl">Subtotal</td><td class="tr">${mon} ${fmtN(f.fac_sub||0,2)}</td></tr>
      ${percepFilas}
      <tr class="sep"><td colspan="2"></td></tr>
      <tr class="total"><td class="tl">TOTAL</td><td class="tr">${mon} ${fmtN(f.fac_total||0,2)}</td></tr>
      ${(_subf && facPercepFact(f).L.length) ? (()=>{ const P=facPercepFact(f);
        return `<tr class="sep"><td colspan="2"></td></tr><tr><td colspan="2" class="tl" style="font-size:11px;color:#555;padding-top:3mm">Percepciones facturadas</td></tr>`
          + P.L.map(p=>`<tr class="tt"><td class="tl">${esc(p.detalle||'Perc. IIBB')} (${fmtN(p.pct,2)}%)</td><td class="tr">$ ${fmtN(p.importe,2)}</td></tr>`).join('')
          + (P.L.length>1?`<tr class="tt"><td class="tl"><b>Total percepciones</b></td><td class="tr"><b>$ ${fmtN(P.tot,2)}</b></td></tr>`:''); })() : ''}
    </table>
  </div>
</body></html>`;
  const win = window.open('','_blank','width=900,height=700');
  if(win){ win.document.write(html); win.document.close();
    if(typeof sgvMailBoton==='function') sgvMailBoton(win,{ empresa:(f.fac_empresa||(f.fac_nro||'').substring(0,1)), para:cli?.CLI_EMAIL||'', vend:(f.fac_vend||cli?.CLI_VEND||''), nro:f.fac_nro, titulo:'Comprobante', razon:cli?.CLI_RAZON||'' }); }
  else { toast('Activá ventanas emergentes en el navegador','err'); }
}

// Permitir navegación al menú sin perder la factura en curso
function facNavegar(fn) {
  // Ocultar temporalmente el panel de factura sin perderlo
  const ov=document.getElementById('ov-nf');
  if(ov&&ov.classList.contains('open')) {
    ov.style.display='none';
    // Restaurar al volver a Facturación
    window._facNavPendiente=true;
  }
  fn();
}

async function facAlta() {
  await sgvTablaFresca('MONE');   // cotizaciones del server, no las del login
  window._nfCliAvisado=null; _nfLista='A';   // cada factura nueva arranca con la lista actual
  FAC_ITEMS_NUEVA=[]; NF_PERCEP=[]; if(typeof nfiReset==='function') nfiReset(); if(typeof nfbReset==='function') nfbReset();
  FAC_MODO='A';
  renderFacModal(new Date().toISOString().substring(0,10),'H','');
}
function facModif() {
  if(facSelIdx===null){toast('Seleccioná una factura','err');return;}
  toast('Próximamente: Modificar factura','scs');
}
function facBaja() {
  if(facSelIdx===null){toast('Seleccioná una factura','err');return;}
  toast('Próximamente: Anular factura','scs');
}
function facCancelar() {
  nfDesbloquearCtip();
  FAC_MODO=null; FAC_ITEMS_NUEVA=[]; if(typeof nfiReset==='function') nfiReset(); if(typeof nfbReset==='function') nfbReset();
  const ov=document.getElementById('ov-nf');
  if(ov) ov.classList.remove('open');
  const f=filtFacs()[facSelIdx];
  if(f) renderFacDetalle(f);
  else document.getElementById('fac-detalle').innerHTML='<div class="fac-det-placeholder">← Seleccioná una factura</div>';
}


// ══════════════════════════════════════════════════════════
// MODAL FULLSCREEN NUEVA FACTURA
// ══════════════════════════════════════════════════════════
function renderFacModal(fecha, empresa, cliCod) {
  const monesOpts=(TABLAS['MONE']||[]).map(m=>`<option value="${m.CODIGO}">${m.STRING1} ${m.DETALLE}</option>`).join('')||'<option value="P">$ Pesos</option>';
  const ctipOpts=CTIPS.filter(c=>c.empresa===empresa&&['F','C','D','R'].includes(c.tipo))
    .map(c=>`<option value="${c.prefijo}|${c.tipo}">${c.prefijo} — ${TIPO_LABEL[c.tipo]||c.tipo}${c.descripcion?' · '+esc(c.descripcion):''}</option>`).join('');
  const cpagOpts='<option value="">— Sin especificar —</option>'+(TABLAS['CPAG']||[]).map(c=>`<option value="${c.CODIGO}">${c.CODIGO} — ${c.DETALLE}</option>`).join('');
  const exprOpts='<option value="">— Sin especificar —</option>'+(TABLAS['EXPR']||[]).map(e=>`<option value="${e.CODIGO}">${e.CODIGO} — ${e.DETALLE}</option>`).join('');
  const vendOpts='<option value="">— Sin especificar —</option>'+(TABLAS['VEND']||[]).map(v=>`<option value="${v.CODIGO}">${v.CODIGO} — ${v.DETALLE}</option>`).join('');
  const marcOpts='<option value="">— Todas —</option>'+(TABLAS['MARC']||[]).map(m=>`<option value="${m.CODIGO}">${m.CODIGO} — ${m.DETALLE}</option>`).join('');
  const rubrOpts='<option value="">— Todos —</option>'+(TABLAS['RUBR']||[]).map(r=>`<option value="${r.CODIGO}">${r.CODIGO} — ${r.DETALLE}</option>`).join('');
  const srubOpts='<option value="">— Todos —</option>'+(TABLAS['SRUB']||[]).map(s=>`<option value="${s.CODIGO}">${s.CODIGO} — ${s.DETALLE}</option>`).join('');

  const ov = document.getElementById('ov-nf');
  ov.innerHTML = `
    <div style="display:flex;height:100%;overflow:hidden">

      <!-- IZQUIERDA: encabezado + totales -->
      <div style="width:380px;flex-shrink:0;display:flex;flex-direction:column;overflow-y:auto;border-right:1px solid var(--b1);background:#0a2a3a">
        <!-- título -->
        <div style="padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;flex-shrink:0;background:rgba(0,0,0,0.2)">
          <span style="font-size:14px;font-weight:700;color:var(--acc)">📄 Nueva Factura</span>
          <div style="display:flex;gap:6px">
            <button class="btn" onclick="facCancelar()" style="padding:3px 10px;font-size:12px">✕ Cancelar</button>
            <button class="btn pri nf-grabar-btn" onclick="nfGuardar()" style="padding:3px 12px;font-size:12px">💾 Guardar</button>
          </div>
        </div>
        <div style="padding:12px 14px;display:flex;flex-direction:column;gap:10px;flex:1">
          <!-- Empresa / Tipo / Número -->
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <label style="font-size:10px;color:rgba(255,255,255,0.5);display:block;margin-bottom:2px">Empresa *</label>
              <select class="finp" id="nf-empresa" onchange="nfOnEmpresaChange()" style="width:100%">
                <option value="H" ${empresa==='H'?'selected':''}>H — Hatsu</option>
                <option value="T" ${empresa==='T'?'selected':''}>T — Tressa</option>
              </select>
            </div>
            <div>
              <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Tipo *</label>
              <select class="finp" id="nf-ctip" onchange="nfOnCtipChange()" style="width:100%">
                <option value="">— Seleccionar —</option>
                ${ctipOpts}
              </select>
              <div id="nf-ctip-desc" style="font-size:11px;color:var(--acc);margin-top:2px;min-height:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></div>
            </div>
            <div>
              <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Número</label>
              <input id="nf-num" class="finp" placeholder="—" title="Podés cambiar el número" style="font-family:var(--mono);font-size:18px;font-weight:700;color:var(--acc);background:var(--s3);padding:6px 10px;border-radius:4px;display:block;width:100%;text-align:center">
            </div>
            <div>
              <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Fecha *</label>
              <input class="finp" id="nf-fecha" type="date" value="${fecha}" style="width:100%">
            </div>
            <div>
              <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Moneda</label>
              <select class="finp" id="nf-moneda" onchange="nfOnMonedaChange()" style="width:100%">${monesOpts}</select>
            </div>
            <div style="display:flex;gap:6px">
              <div style="flex:0 0 72px">
                <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Dto. %</label>
                <input class="finp" id="nf-dto" type="number" min="0" max="100" step="0.1" value="0" oninput="nfCalcTotales()" onclick="this.select()" style="width:100%">
              </div>
              <div style="flex:1;min-width:0">
                <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Lista de precios</label>
                <div id="nf-lista" style="display:flex;border:1px solid var(--b2);border-radius:8px;overflow:hidden;height:36px">
                  <button type="button" data-l="A" onclick="nfSetLista('A')" style="flex:1;border:none;cursor:pointer;font-size:12px;font-weight:600;background:var(--acc);color:#fff">Actual</button>
                  <button type="button" data-l="N" onclick="nfSetLista('N')" style="flex:1;border:none;cursor:pointer;font-size:12px;font-weight:600;background:var(--s2);color:var(--t2)">Anterior</button>
                </div>
              </div>
            </div>
          </div>
          <!-- Cliente -->
          <div style="background:rgba(255,255,255,0.07);border-radius:6px;padding:8px 10px;border:1px solid rgba(255,255,255,0.12)">
            <div style="font-size:10px;color:rgba(255,255,255,0.5);font-family:var(--mono);margin-bottom:6px;text-transform:uppercase;letter-spacing:1px">Cliente</div>
            <div style="display:grid;grid-template-columns:80px 1fr;gap:6px;margin-bottom:6px">
              <div>
                <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Código *</label>
                <input class="finp" id="nf-cli-cod" maxlength="6" style="text-transform:uppercase;width:100%" placeholder="Cód." oninput="nfOnCliCodInput()" onblur="nfOnCliCodChange()" onkeydown="if(event.key==='Enter'){this.blur();}">
              </div>
              <div style="position:relative">
                <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Razón Social</label>
                <div style="position:relative;display:flex;align-items:center">
                  <input class="finp" id="nf-cli-busq" list="nf-cli-list" placeholder="Buscar por razón social..." style="width:100%;padding-right:22px"
                    onfocus="nfFillCliList();this.select()" onclick="this.select()"
                    onchange="nfOnCliBusqPick()">
                  <button onclick="nfLimpiarBusqCli()" style="position:absolute;right:4px;background:none;border:none;color:var(--t3);cursor:pointer;font-size:12px;padding:0">✕</button>
                </div>
                <datalist id="nf-cli-list"></datalist>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
              <div>
                <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">IVA</label>
                <input class="finp" id="nf-tiva" readonly style="color:var(--t2);background:var(--s3);width:100%" placeholder="—"><input type="hidden" id="nf-tiva-cod">
              </div>
              <div>
                <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Cond. Pago</label>
                <select class="finp" id="nf-conpag" style="width:100%">${cpagOpts}</select>
              </div>
              <div>
                <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Transporte</label>
                <select class="finp" id="nf-transp" style="width:100%">${exprOpts}</select>
              </div>
              <div>
                <label style="font-size:10px;color:var(--t3);display:block;margin-bottom:2px">Vendedor</label>
                <select class="finp" id="nf-vend" style="width:100%">${vendOpts}</select>
              </div>
            </div>
          </div>
          <!-- Totales -->
          <div style="background:rgba(255,255,255,0.07);border-radius:6px;padding:10px 12px;margin-top:auto;border:1px solid rgba(255,255,255,0.12)">
            <div id="nf-fila-neto" style="display:none;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.6);padding:2px 0"><span>Subtotal neto</span><span id="nf-tot-neto">$ 0,00</span></div>
            <div id="nf-fila-iva21" style="display:none;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.6);padding:2px 0"><span>IVA 21%</span><span id="nf-tot-iva21">$ 0,00</span></div>
            <div id="nf-fila-iva105" style="display:none;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.6);padding:2px 0"><span>IVA 10.5%</span><span id="nf-tot-iva105">$ 0,00</span></div>
            <div id="nf-fila-exento" style="display:none;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.6);padding:2px 0"><span>Exento</span><span id="nf-tot-exento">$ 0,00</span></div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.6);padding:2px 0"><span>Subtotal</span><span id="nf-tot-sub">$ 0,00</span></div>
            <div id="nf-fila-dto" style="display:none;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.6);padding:2px 0"><span>Descuento</span><span id="nf-tot-dto">—</span></div>
            <div class="nf-percep-cont" style="color:rgba(255,255,255,0.8)"></div>
            <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:700;color:#fff;padding:6px 0 2px;border-top:1px solid rgba(255,255,255,0.15);margin-top:4px"><span>TOTAL</span><span id="nf-tot-total">$ 0,00</span></div>
            <div class="nf-fila-afip" style="display:none;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.75);padding:3px 0;font-style:italic"><span class="nf-afip-lbl">Comprobante</span><span class="nf-tot-afip">—</span></div>
          </div>
          <!-- Botones -->
          <div style="display:flex;flex-direction:column;gap:6px">
            <button class="btn pri nf-grabar-btn" onclick="nfGuardar()" style="padding:10px;font-size:13px;width:100%">💾 Guardar borrador</button>
            <button class="btn" onclick="facCancelar()" style="padding:8px;font-size:12px;width:100%">Cancelar</button>
          </div>
        </div>
      </div>

      <!-- DERECHA: ítems -->
      <div style="flex:1;display:flex;flex-direction:column;overflow:hidden;position:relative">
        <!-- toolbar ítems -->
        <div style="padding:8px 12px;border-bottom:1px solid var(--b1);display:flex;align-items:center;gap:6px;flex-shrink:0;background:var(--s2)">
          <span style="font-size:12px;font-weight:600;color:var(--acc);font-family:var(--mono)">ÍTEMS</span>
          <div style="flex:1"></div>
          <span id="nf-busq-wrap" style="margin-right:4px;white-space:nowrap">
            <input id="nf-busq-item" class="finp" autocomplete="off" placeholder="Buscar ítem…" style="width:170px;padding:3px 8px;font-size:11px"
                   onfocus="this.select()" onclick="this.select()" oninput="nfBuscarItem()" onkeydown="if(event.key==='Enter'){event.preventDefault();nfBuscarItem(true)}">
            <button class="btn" style="padding:2px 7px;font-size:11px" onclick="nfBuscarItemLimpiar()" title="Limpiar">✕</button>
          </span>
          <button id="nf-btn-grupo" class="btn" onclick="nfAbrirCargaGrupo()" style="padding:3px 10px;font-size:11px">📦 Grupo</button>
          <span id="nf-borr-marca" style="font-size:11px;color:var(--acc);margin-right:4px;white-space:nowrap"></span>
          ${sgvBtnOculto('fac-borrador')?'':`<button id="nf-btn-borrador" class="btn" onclick="nfbAbrir()" title="Traer los ítems de un comprobante borrador, pesificados (la factura es SÓLO CONTABLE)" style="padding:3px 10px;font-size:11px">📄 Factura de Borrador</button>`}
          ${sgvBtnOculto('fac-importar')?'':`<button id="nf-btn-importar" class="btn" onclick="nfiAbrir()" title="Importar artículos desde un Excel (ej. ventas de Mercado Libre)" style="padding:3px 10px;font-size:11px">📥 Importar</button>`}
          <button id="nf-btn-resumir" class="btn" onclick="nfResumirItems()" style="padding:3px 10px;font-size:11px;color:var(--t2)">✂ Resumir</button>
          <button id="nf-btn-dtos" class="btn" onclick="nfDtosTodos()" title="Aplicar descuentos a todos los ítems cargados" style="padding:3px 10px;font-size:11px">% Dto</button>
          <button id="nf-btn-agregar" class="btn pri" onclick="nfAbrirBusqArt()" style="padding:3px 10px;font-size:11px">＋ Agregar</button>
          <button id="nf-btn-leyenda" class="btn" onclick="nfLeyendaOn()" style="padding:3px 10px;font-size:11px;display:none">📝 Leyenda</button>
          <button id="nf-btn-leyenda-off" class="btn" onclick="nfLeyendaOff()" style="padding:3px 10px;font-size:11px;display:none;color:var(--red)">✕ Quitar leyenda</button>
        </div>
        <!-- header fijo + body con scroll -->
        <div id="nf-items-hdr" style="flex-shrink:0"></div>
        <div id="nf-items-body" style="flex:1;overflow-y:auto"></div>
        <!-- CHEQUE RECHAZADO (comprobante tipo R): se dibuja un cheque y se carga
             sobre él. Débito XX interno, sin IVA. -->
        <div id="nf-cheque-box" style="display:none;flex:1;padding:12px;overflow-y:auto">
          <div style="border:1px solid #7fb3d5;border-radius:6px;padding:16px 18px;
                      background-color:#e3f2fb;
                      background-image:repeating-linear-gradient(45deg,#cfe6f4 0px,#cfe6f4 1px,transparent 1px,transparent 9px);
                      color:#1b2a36">
            <div style="display:flex;gap:14px;align-items:flex-end;padding-bottom:12px;border-bottom:1px solid #9fc5de">
              <div style="flex:1;min-width:0">
                <div class="chq-lbl">Banco</div>
                <div style="display:flex;gap:4px">
                  <input id="nf-chq-banco-busq" list="nf-chq-banco-list" class="finp chq-inp" autocomplete="off"
                         placeholder="Número o nombre del banco…" style="flex:1;min-width:0"
                         onfocus="nfChequeBancoFocus()" oninput="nfChequeBanco()" onblur="nfChequeBancoBlur()">
                  <datalist id="nf-chq-banco-list"></datalist>
                  <button class="btn" style="padding:2px 8px;font-size:11px" onclick="nfChequeBancoLimpiar()" title="Limpiar">✕</button>
                </div>
                <input type="hidden" id="nf-chq-banco">
              </div>
              <div style="width:160px">
                <div class="chq-lbl">Fecha de pago</div>
                <input id="nf-chq-fecha" type="date" class="finp chq-inp" style="width:100%">
              </div>
            </div>
            <div style="display:flex;gap:14px;margin-top:12px">
              <div style="flex:1;min-width:0">
                <div class="chq-lbl">Localidad</div>
                <input id="nf-chq-local" class="finp chq-inp" style="width:100%" onclick="this.select()">
              </div>
              <div style="width:200px">
                <div class="chq-lbl">N° de cheque</div>
                <input id="nf-chq-nro" class="finp chq-inp" style="width:100%;font-family:var(--mono)" onclick="this.select()">
              </div>
            </div>
            <div style="display:flex;gap:14px;margin-top:12px;align-items:flex-end">
              <div style="flex:1;min-width:0">
                <div class="chq-lbl">Librador</div>
                <input id="nf-chq-librador" class="finp chq-inp" style="width:100%" onclick="this.select()">
              </div>
              <div style="width:200px">
                <div class="chq-lbl">Importe</div>
                <div style="display:flex;align-items:center;gap:6px;border:2px solid #1b2a36;border-radius:5px;padding:0 9px;background:#fff">
                  <span style="font-size:15px">$</span>
                  <input id="nf-chq-importe" type="text" value="0,00" onchange="nfCalcTotales()" onclick="this.select()"
                         style="border:none;background:transparent;text-align:right;font-family:var(--mono);font-size:15px;height:32px;flex:1;min-width:0;color:#1b2a36">
                </div>
              </div>
            </div>
            <div style="display:flex;gap:14px;margin-top:12px;align-items:flex-end">
              <div style="flex:1;min-width:0">
                <div class="chq-lbl">N° de cuenta</div>
                <input id="nf-chq-cuenta" class="finp chq-inp" style="width:100%;font-family:var(--mono)" onclick="this.select()">
              </div>
              <div style="width:200px">
                <div class="chq-lbl">Gasto</div>
                <div style="display:flex;align-items:center;gap:6px;border:1px solid #7fb3d5;border-radius:5px;padding:0 9px;background:#fff">
                  <span style="font-size:14px">$</span>
                  <input id="nf-chq-gasto" type="text" value="0,00" onchange="nfCalcTotales()" onclick="this.select()"
                         style="border:none;background:transparent;text-align:right;font-family:var(--mono);font-size:14px;height:30px;flex:1;min-width:0;color:#1b2a36">
                </div>
              </div>
            </div>
            <div style="margin-top:12px">
              <div class="chq-lbl">Concepto</div>
              <input id="nf-chq-concepto" class="finp chq-inp" style="width:100%" placeholder="Ej.: rechazado sin fondos suficientes" onclick="this.select()">
            </div>
          </div>
          <style>
            .chq-lbl{font-size:11px;color:#3d5a70;margin-bottom:3px}
            .chq-inp{background:#fff !important;color:#1b2a36 !important;border-color:#9fc5de !important}
          </style>
        </div>
        <!-- NC/ND POR LEYENDA: sin mercadería, texto libre + importes a mano -->
        <div id="nf-leyenda-box" style="display:none;flex:1;padding:12px;overflow-y:auto">
          <label style="font-size:12px;color:var(--t2);display:block;margin-bottom:4px">Detalle del comprobante</label>
          <textarea id="nf-leyenda" rows="7" placeholder="Ej.: Cheque N° 1234 del Banco X rechazado por falta de fondos, más gastos bancarios." style="width:100%;resize:vertical;font-size:13px;line-height:1.5;padding:8px;background:var(--s3);color:var(--txt);border:1px solid var(--b1);border-radius:6px;font-family:inherit"></textarea>
          <div style="display:grid;grid-template-columns:1fr 1fr 90px;gap:10px;margin-top:12px">
            <div>
              <label style="font-size:11px;color:var(--t2);display:block;margin-bottom:3px">Neto gravado (sin IVA)</label>
              <input id="nf-ley-neto" class="finp" type="text" value="0,00" onchange="nfCalcTotales()" onclick="this.select()" style="width:100%;text-align:right;font-family:var(--mono)">
            </div>
            <div>
              <label style="font-size:11px;color:var(--t2);display:block;margin-bottom:3px">Exento</label>
              <input id="nf-ley-exento" class="finp" type="text" value="0,00" onchange="nfCalcTotales()" onclick="this.select()" style="width:100%;text-align:right;font-family:var(--mono)">
            </div>
            <div>
              <label style="font-size:11px;color:var(--t2);display:block;margin-bottom:3px">% IVA</label>
              <input id="nf-ley-alic" class="finp" type="text" value="21" onchange="nfCalcTotales()" onclick="this.select()" style="width:100%;text-align:right;font-family:var(--mono)">
            </div>
          </div>
          <div style="margin-top:10px;font-size:11px;color:var(--t3);line-height:1.5">
            El IVA y el total se calculan solos. El exento no lleva IVA — sirve, por ejemplo, para el valor de un cheque rechazado, donde sólo los gastos están gravados.
          </div>
        </div>

        <!-- Popup buscar artículo — centrado en panel derecho -->
        <div id="nf-art-popup" style="display:none;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:560px;max-width:90%;background:var(--s1);border:1px solid var(--acc);border-radius:8px;z-index:1000;box-shadow:0 8px 32px rgba(0,0,0,.5)">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--b1)">
        <span style="font-weight:600;color:var(--acc)">🔍 Buscar Artículo</span>
        <button onclick="nfCerrarBusqArt()" style="background:none;border:none;color:var(--t2);cursor:pointer;font-size:18px">✕</button>
      </div>
      <div style="padding:10px 16px;border-bottom:1px solid var(--b1)">
        <input class="finp" id="nf-art-q" placeholder="Código o descripción..." style="width:100%" oninput="nfFiltrarPopupArt(this.value)" autofocus>
      </div>
      <div id="nf-art-lista" style="max-height:320px;overflow-y:auto">
        <div style="text-align:center;color:var(--t3);padding:20px;font-size:12px">Escribí para buscar artículos</div>
      </div>
    </div>
        <div id="nf-art-overlay" style="display:none;position:absolute;inset:0;background:rgba(0,0,0,.4);z-index:999" onclick="nfCerrarBusqArt()"></div>

        <!-- Popup cargar grupo — centrado en panel derecho -->
        <div id="nf-grupo-popup" style="display:none;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:500px;max-width:90%;background:var(--s1);border:1px solid var(--acc);border-radius:8px;z-index:1000;box-shadow:0 8px 32px rgba(0,0,0,.5)">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--b1)">
        <span style="font-weight:600;color:var(--acc)">📦 Cargar por Grupo</span>
        <button onclick="nfCerrarCargaGrupo()" style="background:none;border:none;color:var(--t2);cursor:pointer;font-size:18px">✕</button>
      </div>
      <div style="padding:14px 16px;display:flex;flex-direction:column;gap:10px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><label style="font-size:11px;color:var(--t3);display:block;margin-bottom:3px">Marca</label><select class="finp" id="ng-marc" style="width:100%">${marcOpts}</select></div>
          <div><label style="font-size:11px;color:var(--t3);display:block;margin-bottom:3px">Rubro</label><select class="finp" id="ng-rubr" style="width:100%">${rubrOpts}</select></div>
          <div><label style="font-size:11px;color:var(--t3);display:block;margin-bottom:3px">Sub-Rubro</label><select class="finp" id="ng-srub" style="width:100%">${srubOpts}</select></div>
          <div><label style="font-size:11px;color:var(--t3);display:block;margin-bottom:3px">Solo con stock</label>
            <select class="finp" id="ng-stock" style="width:100%">
              <option value="1">Sí (solo con stock)</option>
              <option value="0">No (todos)</option>
            </select>
          </div>
        </div>
        <div>
          <label style="font-size:11px;color:var(--t3);display:block;margin-bottom:3px">Descuentos encadenados</label>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:6px">
            <div><label style="font-size:10px;color:var(--t3);display:block">Dto 1 %</label><input class="finp" id="ng-dto1" type="number" min="0" max="100" value="0" onfocus="this.select()" onclick="this.select()" style="width:100%"></div>
            <div><label style="font-size:10px;color:var(--t3);display:block">Dto 2 %</label><input class="finp" id="ng-dto2" type="number" min="0" max="100" value="0" onfocus="this.select()" onclick="this.select()" style="width:100%"></div>
            <div><label style="font-size:10px;color:var(--t3);display:block">Dto 3 %</label><input class="finp" id="ng-dto3" type="number" min="0" max="100" value="0" onfocus="this.select()" onclick="this.select()" style="width:100%"></div>
            <div><label style="font-size:10px;color:var(--t3);display:block">Dto 4 %</label><input class="finp" id="ng-dto4" type="number" min="0" max="100" value="0" onfocus="this.select()" onclick="this.select()" style="width:100%"></div>
          </div>
        </div>
        <div id="ng-preview" style="font-size:11px;color:var(--t3);min-height:16px"></div>
        <div style="display:flex;gap:8px;justify-content:flex-end">
          <button class="btn" onclick="nfCerrarCargaGrupo()">Cancelar</button>
          <button class="btn pri" onclick="nfCargarGrupo()">📦 Cargar artículos</button>
        </div>
      </div>
    </div>
        <div id="nf-grupo-overlay" style="display:none;position:absolute;inset:0;background:rgba(0,0,0,.4);z-index:999" onclick="nfCerrarCargaGrupo()"></div>
      </div><!-- /panel items -->
    </div><!-- /flex container -->
  `;
  ov.classList.add('open');
  nfRenderItems();
  nfCalcTotales();
}

function nfLimpiarBusqCli() {
  const busqEl=document.getElementById('nf-cli-busq');
  const codEl=document.getElementById('nf-cli-cod');
  const sug=document.getElementById('nf-cli-sug');
  if(busqEl) busqEl.value='';
  if(codEl)  codEl.value='';
  if(sug){sug.innerHTML='';sug.style.display='none';}
  nfLimpiarCliente();
}

let _nfArtPopupIdx = null;

async function nfAbrirBusqArt(idx) {
  if(!nfItemsHabilitados()){
    const inc=nfLetraIncompatible();
    toast(inc||'Completá empresa, tipo y cliente primero','err');
    if(inc) nfChequearLetra();
    return;
  }
  _nfArtPopupIdx = (idx !== undefined) ? idx : null;
  document.getElementById('nf-art-popup').style.display='block';
  document.getElementById('nf-art-overlay').style.display='block';
  const q=document.getElementById('nf-art-q');
  if(q){q.value='';q.focus();}
  const lista=document.getElementById('nf-art-lista');
  if(lista) lista.innerHTML='<div style="text-align:center;color:var(--t3);padding:20px;font-size:12px">⏳ Actualizando stock…</div>';
  await nfStockFresco(true);
  nfFiltrarPopupArt(q?q.value:'');
}
function nfCerrarBusqArt() {
  document.getElementById('nf-art-popup').style.display='none';
  document.getElementById('nf-art-overlay').style.display='none';
}
function nfFiltrarPopupArt(q) {
  const lista=document.getElementById('nf-art-lista');
  const empresa=document.getElementById('nf-empresa')?.value||'H';
  const esNC=nfEsNC();
  let arts=ARTS;
  // Factura: solo con disponible. NC: todos.
  // El campo a mirar depende del comprobante: si mueve depósito pero NO stock
  // físico ("p/Facturar puro"), el disponible es ART_DEPH/ART_DEPT. Si no, el
  // artículo con stock físico en 0 pero unidades para facturar quedaba fuera
  // del buscador y no se podía seleccionar.
  if(!esNC) {
    arts=arts.filter(a=>nfDispArt(a,empresa)>0);
  }
  if(q && q.length>=1) {
    arts=arts.filter(a=>
      (a.ART_COD||'').toLowerCase().includes(q.toLowerCase())||
      (a.ART_DES||'').toLowerCase().includes(q.toLowerCase())
    );
  }
  arts=arts.slice(0,50);
  if(!arts.length){
    lista.innerHTML='<div style="text-align:center;color:var(--t3);padding:20px;font-size:12px">Sin resultados</div>';
    return;
  }
  lista.innerHTML=`
    <div style="display:grid;grid-template-columns:100px 1fr 70px;gap:4px;padding:6px 12px;background:var(--s3);font-family:var(--mono);font-size:10px;color:var(--t3);text-transform:uppercase;position:sticky;top:0">
      <span>Código</span><span>Descripción</span><span style="text-align:right">Disp.</span>
    </div>
    ${arts.map(a=>{
      const disp=nfDispArt(a,empresa);
      const dispColor=disp>0?'color:var(--grn)':'color:var(--red)';
      const sinStock=!esNC&&disp===0;
      return `<div onclick="nfSelArtPopup('${a.ART_COD}')"
        style="display:grid;grid-template-columns:100px 1fr 70px;gap:4px;padding:8px 12px;border-bottom:1px solid var(--b1);cursor:pointer;font-size:12px;${sinStock?'opacity:0.5':''}"
        onmouseover="this.style.background='var(--s3)'" onmouseout="this.style.background=''">
        <span style="font-family:var(--mono);color:var(--acc)">${esc(a.ART_COD)}</span>
        <span style="color:var(--t2)">${esc(a.ART_DES||'')}</span>
        <span style="text-align:right;font-family:var(--mono);${dispColor}">${disp}</span>
      </div>`;
    }).join('')}`;
}
function nfSelArtPopup(cod) {
  nfCerrarBusqArt();
  if(_nfArtPopupIdx !== null) {
    const input=document.getElementById(`nf-item-cod-${_nfArtPopupIdx}`);
    if(input) input.value=cod;
    nfItemArtChange(_nfArtPopupIdx, cod);
  } else {
    FAC_ITEMS_NUEVA.push({ite_art:'',ite_desp_art:'',ite_disp:0,ite_desp_nro:'',ite_desp_fec:'',ite_can:1,ite_uni:0,ite_preori:0,ite_moneda:'P',ite_cotiz:1,ite_iva_porc:21,ite_imp:0,ite_iva_imp:0,_desps:null,_desp_id:null});
    const idx=FAC_ITEMS_NUEVA.length-1;
    nfRenderItems();
    nfItemArtChange(idx, cod);
  }
}

function nfAbrirCargaGrupo() {
  if(!nfItemsHabilitados()){
    const inc=nfLetraIncompatible();
    toast(inc||'Completá empresa, tipo y cliente primero','err');
    if(inc) nfChequearLetra();
    return;
  }
  document.getElementById('nf-grupo-popup').style.display='block';
  document.getElementById('nf-grupo-overlay').style.display='block';
  const esNC=nfEsNC();
  const stockSel=document.getElementById('ng-stock');
  if(stockSel) stockSel.value=esNC?'0':'1';
}
function nfCerrarCargaGrupo() {
  document.getElementById('nf-grupo-popup').style.display='none';
  document.getElementById('nf-grupo-overlay').style.display='none';
}
// Descuentos encadenados a TODOS los ítems ya cargados. Se aplican sobre el
// precio ORIGINAL de cada ítem (ite_preori), no sobre el actual: así aplicar
// dos veces no acumula, y poner todo en 0 vuelve al precio de lista.
function nfDtosTodos(){
  if(!(FAC_ITEMS_NUEVA||[]).length){ toast('No hay ítems cargados','err'); return; }
  const ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999';
  const inp=k=>`<div><label style="font-size:10px;color:var(--t3);display:block">Dto ${k} %</label>
    <input class="finp" id="nfdt-${k}" type="number" min="0" max="100" value="0" onfocus="this.select()" onclick="this.select()" style="width:100%"></div>`;
  ov.innerHTML=`<div class="modal" style="max-width:440px;width:92%">
    <div class="mhd"><span style="font-weight:600;color:var(--acc)">% Descuento a todos los ítems</span></div>
    <div style="padding:14px 16px">
      <div style="font-size:12px;color:var(--t2);margin-bottom:10px">${(typeof NF_BORRADOR!=='undefined'&&NF_BORRADOR)?'Factura de borrador: se aplica sobre el precio que tiene cada renglón (el del borrador o el que tipeaste)':'Se aplica sobre el precio de lista'} de cada uno de los ${FAC_ITEMS_NUEVA.length} ítem(s). Con todo en 0 vuelven a ese precio.</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${[1,2,3,4].map(inp).join('')}</div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;padding:0 16px 14px">
      <button class="btn" id="nfdt-cancel">Cancelar</button>
      <button class="btn pri" id="nfdt-ok">Aplicar</button>
    </div></div>`;
  document.body.appendChild(ov);
  const cerrar=()=>{ if(ov.parentNode) document.body.removeChild(ov); };
  ov.querySelector('#nfdt-cancel').onclick=cerrar;
  ov.onclick=e=>{ if(e.target===ov) cerrar(); };
  ov.querySelector('#nfdt-ok').onclick=()=>{
    const d=[1,2,3,4].map(k=>Math.min(100,Math.max(0,parseFloat(document.getElementById('nfdt-'+k).value)||0)));
    FAC_ITEMS_NUEVA.forEach(it=>{
      const base=Number(it.ite_preori)||Number(it.ite_uni)||0;
      it.ite_uni=nfAplicarDtos(base, d[0], d[1], d[2], d[3]);
    });
    cerrar();
    nfRenderItems(); nfCalcTotales();
    toast('Descuento aplicado a '+FAC_ITEMS_NUEVA.length+' ítem(s)','scs');
  };
  setTimeout(()=>document.getElementById('nfdt-1')?.focus(),50);
}

// Buscador de ítems: incremental, POSICIONA sin filtrar (la grilla queda
// entera). Busca por código o descripción: primero lo que empieza con el
// texto, después lo que lo contiene. Enter pasa al siguiente que coincida.
let _nfBusqIdx=-1;
function nfBuscarItem(siguiente){
  const q=(document.getElementById('nf-busq-item')?.value||'').trim().toUpperCase();
  document.querySelectorAll('#nf-items-body .nf-item-row').forEach(r=>{ r.style.outline=''; });
  if(!q){ _nfBusqIdx=-1; return; }
  const txt=it=>((it.ite_art||'')+' '+(it.ite_desp_art||'')).toUpperCase();
  const lista=FAC_ITEMS_NUEVA||[];
  let hits=lista.map((it,i)=>({i,t:txt(it),c:(it.ite_art||'').toUpperCase()}))
    .filter(x=>x.c.startsWith(q)).map(x=>x.i);
  if(!hits.length) hits=lista.map((it,i)=>({i,t:txt(it)})).filter(x=>x.t.includes(q)).map(x=>x.i);
  if(!hits.length){ _nfBusqIdx=-1; return; }
  // Enter: el siguiente después del actual (vuelve al principio al final)
  if(siguiente && _nfBusqIdx>=0){
    const n=hits.find(i=>i>_nfBusqIdx);
    _nfBusqIdx = (n!==undefined) ? n : hits[0];
  } else _nfBusqIdx=hits[0];
  const row=document.querySelector(`#nf-items-body .nf-item-row[data-idx="${_nfBusqIdx}"]`);
  if(row){
    row.scrollIntoView({block:'center'});
    row.style.outline='2px solid var(--acc)';
  }
}
function nfBuscarItemLimpiar(){
  const i=document.getElementById('nf-busq-item'); if(i){ i.value=''; i.focus(); }
  _nfBusqIdx=-1;
  document.querySelectorAll('#nf-items-body .nf-item-row').forEach(r=>{ r.style.outline=''; });
}

function nfAplicarDtos(precio, d1, d2, d3, d4) {
  let p=precio;
  if(d1>0) p=p*(1-d1/100);
  if(d2>0) p=p*(1-d2/100);
  if(d3>0) p=p*(1-d3/100);
  if(d4>0) p=p*(1-d4/100);
  return Math.round(p*100)/100;
}
async function nfCargarGrupo() {
  await nfStockFresco(true);   // stock del server, no de la memoria
  const marc  = document.getElementById('ng-marc')?.value||'';
  const rubr  = document.getElementById('ng-rubr')?.value||'';
  const srub  = document.getElementById('ng-srub')?.value||'';
  const stock = document.getElementById('ng-stock')?.value==='1';
  const d1    = parseFloat(document.getElementById('ng-dto1')?.value||0)||0;
  const d2    = parseFloat(document.getElementById('ng-dto2')?.value||0)||0;
  const d3    = parseFloat(document.getElementById('ng-dto3')?.value||0)||0;
  const d4    = parseFloat(document.getElementById('ng-dto4')?.value||0)||0;
  const empresa = document.getElementById('nf-empresa')?.value||'H';
  const monFacGrupo=document.getElementById('nf-moneda')?.value||'P';
  let arts=ARTS.filter(a=>{
    if(marc && (a.ART_MARCA||'')!==marc) return false;
    if(rubr && (a.ART_RUB||'')!==rubr)   return false;
    if(srub && (a.ART_SRUB||'')!==srub)  return false;
    if(stock){
      if(nfDispArt(a,empresa)<=0) return false;
    }
    // Si factura no es pesos, solo artículos de la misma moneda
    if(monFacGrupo!=='P' && (a.ART_MONEDA||'P')!==monFacGrupo) return false;
    return true;
  });
  if(!arts.length){toast('No hay artículos con ese filtro','err');return;}

  // Los despachos de TODOS los artículos en pocas consultas, no una por
  // artículo: antes eran N viajes al server uno detrás de otro (con 80
  // artículos, medio minuto sin ningún aviso).
  const btnG=document.querySelector('#nf-grupo-popup .btn.pri, button[onclick="nfCargarGrupo()"]');
  const txtBtn=btnG?btnG.textContent:'';
  const aviso=(t)=>{ if(btnG){ btnG.disabled=true; btnG.textContent=t; } };
  aviso(`⏳ Buscando despachos de ${arts.length} artículo(s)…`);
  const despsPorArt={};
  try{
    const cods=arts.filter(a=>!FAC_ITEMS_NUEVA.find(it=>it.ite_art===a.ART_COD)).map(a=>a.ART_COD);
    // De a 200 artículos por consulta: con 2.000 artículos eran 50 viajes al
    // server y pasan a ser 10 (Ricardo, Oct 2026)
    for(let i=0;i<cods.length;i+=200){
      const lote=cods.slice(i,i+200);
      aviso(`⏳ Despachos ${Math.min(i+200,cods.length)} de ${cods.length}…`);
      // Entre comillas: los códigos traen guiones y barras
      const lista=lote.map(c=>'"'+String(c).replace(/"/g,'')+'"').join(',');
      const rows=await nfDespachosDe(lote);
      (rows||[]).forEach(d=>{ (despsPorArt[d.dep_art]||(despsPorArt[d.dep_art]=[])).push(d); });
    }
  }catch(e){ console.error('nfCargarGrupo desps:',e); }
  // "Solo con stock" se decide por el stock de los DESPACHOS, no por el de la
  // ficha del artículo: hay artículos con stock en la ficha y sin despachos
  // que lo respalden, y esos no se pueden facturar (la venta sale de un
  // despacho). Se aplica acá, después de traer los despachos.
  let sinDesp=0;
  if(stock){
    const antes=arts.length;
    arts=arts.filter(a=>(despsPorArt[a.ART_COD]||[]).some(d=>nfDispDesp(d)>0));
    sinDesp=antes-arts.length;
  }
  if(!arts.length){
    if(btnG){ btnG.disabled=false; btnG.textContent=txtBtn; }
    toast(sinDesp ? `Ninguno de los ${sinDesp} artículo(s) tiene despachos con stock` : 'No hay artículos con ese filtro','err');
    return;
  }
  aviso('⏳ Armando los ítems…');

  for(const a of arts){
    const yaExiste=FAC_ITEMS_NUEVA.find(it=>it.ite_art===a.ART_COD);
    if(yaExiste) continue;
    const disp=empresa==='T'?(a.ART_STKT||0):(a.ART_STK||0);
    let precioBase=nfPrecioLista(a);
    const monArtGrupo=a.ART_MONEDA||'P';
    let cotizItem=1;
    if(monFacGrupo==='P' && monArtGrupo!=='P') {
      const cotizG=nfGetCotiz(monArtGrupo);
      cotizItem=cotizG;
      precioBase=precioBase*cotizG;
    }
    const precio=nfAplicarDtos(precioBase, d1, d2, d3, d4);
    const ivaPct=a.ART_IVA!==null&&a.ART_IVA!==undefined?Number(a.ART_IVA):21;
    // Buscar despacho automático
    let despNro='', despFec='', despId=null, despsArr=null, depStk=null, depCostk=null;
    try {
      const desps=despsPorArt[a.ART_COD]||[];
      const despsFilt=desps.filter(d=>nfDispDesp(d)>0);
      despsArr=despsFilt;
      // Se ofrece el despacho MÁS ANTIGUO con stock (vienen ordenados del más
      // nuevo al más viejo) — Ricardo, Oct 2026
      if(despsFilt.length){
        const d=despsFilt[despsFilt.length-1];
        despNro=d.dep_desp+(d.dep_sub||'');
        despFec=d.dep_fec||'';
        depStk=(d.dep_stk!=null)?d.dep_stk:((d.dep_ent||0)-(d.dep_sal||0));
        depCostk=(d.dep_costk!=null)?d.dep_costk:depStk;
        despId=d.dep_id;
      }
    } catch(e){ console.error('nfCargarGrupo desps:',e); }
    const artReal=empresa==='T'?(a.ART_STKT||0):(a.ART_STK||0);
    const artPfac=empresa==='T'?(a.ART_DEPT||0):(a.ART_DEPH||0);
    FAC_ITEMS_NUEVA.push({
      ite_art:a.ART_COD, ite_desp_art:a.ART_DES||'',
      ite_desp_nro:despNro, ite_desp_fec:despFec, ite_can:0,
      ite_uni:precio, ite_preori:precioBase, ite_moneda:monArtGrupo, ite_cotiz:cotizItem, ite_iva_porc:ivaPct, ite_imp:0, ite_iva_imp:0,
      _artReal:artReal, _artPfac:artPfac, _depStk:depStk, _depCostk:depCostk,
      _desps:despsArr, _desp_id:despId
    });
  }
  if(btnG){ btnG.disabled=false; btnG.textContent=txtBtn; }
  if(sinDesp) toast(`${sinDesp} artículo(s) con stock en la ficha quedaron afuera: sus despachos no tienen stock`,'err');
  nfCerrarCargaGrupo();
  nfRenderItems();
  nfCalcTotales();
  toast(`${arts.length} artículos cargados`,'scs');
}

function nfResumirItems() {
  const antes=FAC_ITEMS_NUEVA.length;
  FAC_ITEMS_NUEVA=FAC_ITEMS_NUEVA.filter(it=>(it.ite_can||0)>0 && (it.ite_imp||0)>0);
  const eliminados=antes-FAC_ITEMS_NUEVA.length;
  nfRenderItems();
  nfCalcTotales();
  toast(`${eliminados} ítems con importe/cantidad 0 eliminados`,'scs');
}

function nfOnEmpresaChange() {
  const emp=document.getElementById('nf-empresa').value;
  const sel=document.getElementById('nf-ctip');
  if(!sel) return;
  const lista=CTIPS.filter(c=>c.empresa===emp&&['F','C','D','R'].includes(c.tipo));
  sel.innerHTML='<option value="">— Seleccionar —</option>'+
    lista.map(c=>`<option value="${c.prefijo}|${c.tipo}">${c.prefijo} — ${TIPO_LABEL[c.tipo]||c.tipo}${c.descripcion?' · '+esc(c.descripcion):''}</option>`).join('');
  nfOnCtipChange();
  nfRenderItems();
}
let _nfCtipBloqueadoId = null;
const _sessionId = 'S' + Math.random().toString(36).slice(2) + Date.now().toString(36);

// ── AVISO ANTES DE QUE VENZA EL NUMERADOR (Ricardo, Oct 2026) ──────────
// El server suelta el numerador a los 60 min (una PC apagada o sin conexión
// no puede avisar). A los 55 min se avisa con cartel grande y se ofrece
// "Sigo trabajando", que lo renueva por otra hora (mismo sid = renovar).
const NF_AVISO_MS = 55 * 60 * 1000;
let _nfAvisoT = null;
function nfAvisoProgramar(){
  clearTimeout(_nfAvisoT);
  _nfAvisoT = setTimeout(()=>{
    if(!_nfCtipBloqueadoId) return;
    sgvAviso({ titulo:'Factura abierta hace casi una hora', tipo:'adv',
      texto:'Tenés tomado el numerador hace casi una hora.\n\nSi no grabás ni lo renovás, en 5 minutos queda libre y otro usuario puede usarlo.',
      accion:{ texto:'Sigo trabajando', fn: async()=>{
        const res=await apiPost('/comp_tipos/bloquear',{ id:_nfCtipBloqueadoId, por:usuarioActual?.codigo||'?', sid:_sessionId });
        if(res&&res.locked){ toast('Numerador renovado por otra hora'); nfAvisoProgramar(); }
        else sgvAviso({ titulo:'No se pudo renovar', tipo:'err',
          texto:(res&&res.bloqueado_por)? res.bloqueado_por+' ya tomó el numerador.' : 'Error del servidor' });
      }}});
  }, NF_AVISO_MS);
}

// ── AL CERRAR O RECARGAR LA PESTAÑA: soltar lo tomado (Ricardo, Oct 2026) ──
// sendBeacon llega aunque la pestaña se esté cerrando. No puede llevar la
// sesión del usuario: el server suelta sólo lo que tenga tomado ESTE sid
// (el numerador de facturación y el registro de maestro que se editaba).
window.addEventListener('pagehide', ()=>{
  const b=[typeof API_URL!=='undefined'&&API_URL, typeof API_BASE!=='undefined'&&API_BASE,
    typeof SERVER_URL!=='undefined'&&SERVER_URL].find(Boolean)||'https://sgv-server.onrender.com';
  const sids=[typeof _sessionId!=='undefined'&&_sessionId, typeof SGV_SID!=='undefined'&&SGV_SID].filter(Boolean);
  try{ navigator.sendBeacon(b+'/soltar-beacon', new Blob([JSON.stringify({sids})],{type:'text/plain'})); }catch(_){}
});

async function nfDesbloquearCtip() {
  clearTimeout(_nfAvisoT); _nfAvisoT=null;
  if(_nfCtipBloqueadoId) {
    try {
      await apiPost('/comp_tipos/desbloquear', { id: _nfCtipBloqueadoId, sid: _sessionId });
      const ct=CTIPS.find(x=>x.id===_nfCtipBloqueadoId);
      if(ct){ct.bloqueado=false;ct.bloqueado_por=null;}
    } catch(e){console.error('nfDesbloquearCtip:',e);}
    _nfCtipBloqueadoId=null;
  }
}

async function nfOnCtipChange() {
  // Descripción del tipo elegido, debajo del combo (Ricardo, Oct 2026)
  { const d=document.getElementById('nf-ctip-desc'), ct=nfCtipActual(); if(d){ d.textContent=ct?.descripcion||''; d.title=ct?.descripcion||''; } }
  const val=document.getElementById('nf-ctip')?.value||'';
  const el=document.getElementById('nf-num');
  // Desbloquear el anterior si había uno
  await nfDesbloquearCtip();
  if(!val){if(el)el.value='';return;}
  const [prefijo,tipo]=val.split('|');
  const emp=document.getElementById('nf-empresa').value;
  nfSyncMoneda();
  setTimeout(nfChequearLetra, 0);
  // Al cambiar el tipo hay que decidir qué panel va: grilla, leyenda o cheque (R)
  nfLeyendaSync(); nfCalcTotales();
  const ct=CTIPS.find(c=>c.empresa===emp&&c.prefijo===prefijo&&c.tipo===tipo);
  if(!ct){if(el)el.value='';return;}
  // Bloqueo atómico en el server (lee estado fresco + bloquea si está libre o es mío)
  const miUsuario=usuarioActual?.codigo||'?';
  try {
    const res=await apiPost('/comp_tipos/bloquear', { id: ct.id, por: miUsuario, sid: _sessionId });
    if(!res.locked) {
      toast(`⚠️ ${res.bloqueado_por} está facturando con este tipo. Esperá un momento.`,'err');
      document.getElementById('nf-ctip').value='';
      if(el) el.value='';
      return;
    }
    ct.bloqueado=true; ct.bloqueado_por=miUsuario;
    if(res.ultimo_nro!==undefined) ct.ultimo_nro=res.ultimo_nro;
    _nfCtipBloqueadoId=ct.id;
    nfAvisoProgramar();
  } catch(e){
    console.error('nfOnCtipChange lock:',e);
    toast('No se pudo reservar la numeración','err');
    return;
  }
  if(el) el.value=`${prefijo}-${String((ct.ultimo_nro||0)+1).padStart(6,'0')}${tipo}`;
  nfPercepSync();
  nfRenderItems();
  nfCalcTotales();
}
function nfOnCliCodInput() {
  // Limpia razón social y datos mientras escribe el código
  const s=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v;};
  _nfLeyenda=false;
  nfChequeLimpiar();
  s('nf-leyenda',''); s('nf-ley-neto','0,00'); s('nf-ley-exento','0,00'); s('nf-ley-alic','21');
  s('nf-cli-busq',''); s('nf-razon',''); s('nf-tiva',''); s('nf-tiva-cod','');
  s('nf-conpag',''); s('nf-vend',''); s('nf-transp','');
}
function nfOnCliCodChange() {
  // Se llama en onblur — busca el cliente por código completo
  const cod=(document.getElementById('nf-cli-cod')?.value||'').trim().toUpperCase();
  const sug=document.getElementById('nf-cli-sug');
  if(sug){sug.innerHTML='';sug.style.display='none';}
  if(!cod){nfLimpiarCliente();return;}
  const cli=facFindCli(cod);
  if(cli) {
    nfSetCliente(cli);
  } else {
    toast(`Cliente ${cod} no encontrado`,'err');
    nfLimpiarCliente();
  }
}
function nfOnCliBusqInput() {
  // Solo muestra sugerencias, no toca datos del cliente
  const q=(document.getElementById('nf-cli-busq')?.value||'').toLowerCase().trim();
  const sug=document.getElementById('nf-cli-sug');
  if(!sug) return;
  if(!q||q.length<2){sug.innerHTML='';sug.style.display='none';return;}
  const matches=CLIS.filter(c=>(c.CLI_RAZON||'').toLowerCase().includes(q)||(c.CLI_CODIGO||'').trim().toLowerCase().includes(q)).slice(0,8);
  if(!matches.length){sug.innerHTML='';sug.style.display='none';return;}
  sug.style.display='block';
  sug.innerHTML=matches.map(c=>`<div onclick="nfSelCliSug('${(c.CLI_CODIGO||'').trim()}')"
    style="padding:7px 12px;cursor:pointer;font-size:13px;border-bottom:1px solid var(--b1);display:flex;gap:10px;align-items:center">
    <span style="font-family:var(--mono);color:var(--acc);flex-shrink:0">${esc((c.CLI_CODIGO||'').trim())}</span>
    <span style="color:var(--txt)">${esc(c.CLI_RAZON||'')}</span>
  </div>`).join('');
}
function nfSelCliSug(cod) {
  // Se llama al hacer click en una sugerencia
  const cli=facFindCli(cod);
  if(!cli) return;
  const sug=document.getElementById('nf-cli-sug');
  if(sug){sug.innerHTML='';sug.style.display='none';}
  nfSetCliente(cli);
}
// Búsqueda por razón social con datalist nativo (igual que recibos/ficha)
function nfFillCliList(){
  const dl=document.getElementById('nf-cli-list'); if(!dl || dl.dataset.filled) return;
  // REGLA (Ricardo, Oct 2026): en todo SGV el cliente se busca por código y/o razón social
  dl.innerHTML=(CLIS||[]).map(c=>`<option value="${esc((c.CLI_RAZON||'').trim())} — ${esc((c.CLI_CODIGO||'').trim())}">`).join('');
  dl.dataset.filled='1';
}
function nfOnCliBusqPick(){
  const val=(document.getElementById('nf-cli-busq')?.value||'').trim().toLowerCase();
  if(!val) return;
  const cod=(val.split('—').pop()||'').trim();
  const c=(CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toLowerCase()===cod)
       || (CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toLowerCase()===val)
       || (CLIS||[]).find(x=>(x.CLI_RAZON||'').trim().toLowerCase()===val);
  if(c) nfSetCliente(c);
}
// El cliente se toma SIEMPRE del server al elegirlo (regla de SGV): así el
// NO VENDER, las percepciones, el grupo y las observaciones son los actuales.
function nfSetCliente(cli) {
  if(!cli) return;
  cliFresco(cli.CLI_CODIGO).then(f=>_nfSetCliente(f||cli)).catch(()=>_nfSetCliente(cli));
}
function _nfSetCliente(cli) {
  // NO VENDER: no se le puede facturar (Ricardo, Nov 2026). Las NC y otros
  // comprobantes sí se pueden hacer.
  if(cli && cli.CLI_NODAR){
    const ct=nfCtipActual(), tipo=(ct?.tipo||'F').toUpperCase();
    if(tipo==='F'){
      sgvAviso({ titulo:'Cliente con NO VENDER', tipo:'err',
        texto:`${(cli.CLI_RAZON||'').trim()} (${(cli.CLI_CODIGO||'').trim()}) tiene marcado NO VENDER en el maestro de clientes.\n\nNo se le puede facturar.` });
      const b=document.getElementById('nf-cli-busq'); if(b) b.value='';
      const c=document.getElementById('nf-cli-cod'); if(c) c.value='';
      return;
    }
  }
  // Setea todos los campos del cliente de una vez
  const s=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v;};
  s('nf-cli-cod',  (cli.CLI_CODIGO||'').trim());
  s('nf-cli-busq', cli.CLI_RAZON||'');
  s('nf-razon',    cli.CLI_RAZON||'');
  s('nf-tiva',     facIvaDesc(cli.CLI_IVA));
  s('nf-tiva-cod', cli.CLI_IVA||'');
  // OJO: nf-dto (descuento/subfacturación) NO se toca al cargar el cliente — es manual por factura
  s('nf-conpag',   (cli.CLI_CONPAG||'').trim());
  s('nf-vend',     (cli.CLI_VEND||'').trim());
  s('nf-transp',   (cli.CLI_EXPRE||'').trim());
  window._nfCliActual=cli;
  nfPercepSync(cli);
  nfCalcTotales();
  nfRenderItems();
  nfChequearLetra();
  nfAvisoCliente(cli);
}

// Al elegir el cliente, ANTES de cargar los ítems: si tiene Grupo de Compras u
// Observaciones, se muestran en un popup (Ricardo, Nov 2026). Una vez por
// cliente en cada factura.
function nfAvisoCliente(cli){
  const cod=(cli?.CLI_CODIGO||'').trim(); if(!cod || window._nfCliAvisado===cod) return;
  window._nfCliAvisado=cod;
  const grpCod=(cli.CLI_ABC||'').trim(), obs=(cli.CLI_OBS||'').trim();
  if(!grpCod && !obs) return;
  const grp=grpCod ? (((TABLAS['GRUP']||[]).find(x=>x.CODIGO===grpCod)||{}).DETALLE||'') : '';
  const ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:10000;padding:20px';
  ov.innerHTML=`<div style="background:var(--s1,#fff);border-radius:14px;max-width:520px;width:100%;box-shadow:0 12px 40px rgba(0,0,0,.35);overflow:hidden">
    <div style="background:var(--acc,#0a58ca);color:#fff;padding:14px 20px;font-size:16px;font-weight:600">👤 ${esc((cli.CLI_RAZON||'').trim())} <span style="opacity:.75;font-weight:400">(${esc(cod)})</span></div>
    <div style="padding:16px 20px;display:flex;flex-direction:column;gap:12px">
      ${grpCod?`<div class="cli-globo cli-globo-cla" style="padding:10px 12px"><div class="cli-globo-tit" style="margin-bottom:4px">🏷 Grupo de Compras</div>
        <div style="font-size:15px;font-weight:600">${esc(grp||grpCod)} <span style="color:var(--t3);font-weight:400;font-family:var(--mono)">${esc(grpCod)}</span></div></div>`:''}
      ${obs?`<div class="cli-globo cli-globo-cre" style="padding:10px 12px"><div class="cli-globo-tit" style="margin-bottom:4px">📝 Observaciones</div>
        <div style="font-size:15px;white-space:pre-wrap">${esc(obs)}</div></div>`:''}
    </div>
    <div style="display:flex;justify-content:flex-end;padding:0 20px 16px"><button class="btn pri" id="nfav-ok" style="padding:7px 20px">Continuar con los ítems</button></div>
  </div>`;
  document.body.appendChild(ov);
  const cerrar=()=>{ ov.remove(); document.removeEventListener('keydown',tecla);
    document.querySelector('#nf-items-wrap input, #nf-art-busq, [id^="nf-art"]')?.focus?.(); };
  const tecla=e=>{ if(e.key==='Escape'||e.key==='Enter'){ e.preventDefault(); cerrar(); } };
  document.addEventListener('keydown',tecla);
  ov.querySelector('#nfav-ok').onclick=cerrar;
  setTimeout(()=>ov.querySelector('#nfav-ok')?.focus(),30);
}
function nfLimpiarCliente() {
  const s=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v;};
  window._nfCliActual=null; NF_PERCEP=[];
  s('nf-cli-cod',''); s('nf-cli-busq',''); s('nf-razon','');
  s('nf-tiva',''); s('nf-tiva-cod','');
  s('nf-conpag',''); s('nf-vend',''); s('nf-transp','');
}

function nfAgregarItem() { nfAbrirBusqArt(); }
function nfEliminarItem(idx) {
  FAC_ITEMS_NUEVA.splice(idx,1);
  nfRenderItems();
  nfCalcTotales();
}


// Helper para obtener cotización de una moneda
function nfGetCotiz(monCod) {
  if(!monCod||monCod==='P') return 1;
  const m=(TABLAS['MONE']||[]).find(x=>x.CODIGO===monCod);
  if(!m) return 1;
  return parseFloat(m.NUM||m.NUMERO||m.COT||m.STRING2||1)||1;
}
async function nfItemArtChange(idx,cod) {
  const codUp=cod.trim().toUpperCase();
  FAC_ITEMS_NUEVA[idx].ite_art=codUp;
  FAC_ITEMS_NUEVA[idx].ite_desp_art='';
  FAC_ITEMS_NUEVA[idx].ite_disp=0;
  FAC_ITEMS_NUEVA[idx]._artReal=0; FAC_ITEMS_NUEVA[idx]._artPfac=0;
  FAC_ITEMS_NUEVA[idx]._depStk=null; FAC_ITEMS_NUEVA[idx]._depCostk=null;
  FAC_ITEMS_NUEVA[idx].ite_desp_nro='';
  FAC_ITEMS_NUEVA[idx]._desps=null;
  FAC_ITEMS_NUEVA[idx]._desp_id=null;
  if(!codUp){nfRenderItems();return;}
  const art=ARTS.find(a=>(a.ART_COD||'').trim()===codUp);
  if(!art){
    FAC_ITEMS_NUEVA[idx].ite_desp_art='⚠️ Código no encontrado';
    nfRenderItems();
    return;
  }
  await nfStockFresco();      // stock del server, no de la memoria
  const empresa=document.getElementById('nf-empresa')?.value||'H';
  const monFac=document.getElementById('nf-moneda')?.value||'P';
  const monArt=art.ART_MONEDA||'P';
  FAC_ITEMS_NUEVA[idx].ite_desp_art=art.ART_DES||'';
  FAC_ITEMS_NUEVA[idx]._artReal=empresa==='T'?(art.ART_STKT||0):(art.ART_STK||0);
  FAC_ITEMS_NUEVA[idx]._artPfac=empresa==='T'?(art.ART_DEPT||0):(art.ART_DEPH||0);
  // Convertir precio según moneda
  let precio=nfPrecioLista(art);
  let cotizItem=1;
  if(monFac!==monArt) {
    if(monFac==='P' && monArt!=='P') {
      // Factura en pesos, art en otra moneda → multiplico por cotización
      const cotiz=nfGetCotiz(monArt);
      cotizItem=cotiz;
      precio=precio*cotiz;
      toast(`Precio convertido a pesos (cotiz x${cotiz})`, 'scs');
    } else {
      // Factura NO en pesos: solo se pueden facturar artículos de esa misma moneda
      toast(`Con factura en ${monFac} solo podés facturar artículos en ${monFac} (este es ${monArt}).`,'err');
      FAC_ITEMS_NUEVA[idx].ite_art='';
      FAC_ITEMS_NUEVA[idx].ite_desp_art='';
      FAC_ITEMS_NUEVA[idx]._artReal=0; FAC_ITEMS_NUEVA[idx]._artPfac=0;
      FAC_ITEMS_NUEVA[idx]._depStk=null; FAC_ITEMS_NUEVA[idx]._depCostk=null;
      FAC_ITEMS_NUEVA[idx].ite_uni=0; FAC_ITEMS_NUEVA[idx].ite_preori=0;
      FAC_ITEMS_NUEVA[idx].ite_moneda='P'; FAC_ITEMS_NUEVA[idx].ite_cotiz=1;
      FAC_ITEMS_NUEVA[idx]._desps=null; FAC_ITEMS_NUEVA[idx]._desp_id=null;
      FAC_ITEMS_NUEVA[idx].ite_desp_nro='';
      nfRenderItems(); nfCalcTotales();
      return;
    }
  }
  FAC_ITEMS_NUEVA[idx].ite_uni=precio;
  FAC_ITEMS_NUEVA[idx].ite_preori=precio;
  FAC_ITEMS_NUEVA[idx].ite_moneda=monArt;
  FAC_ITEMS_NUEVA[idx].ite_cotiz=cotizItem;
  FAC_ITEMS_NUEVA[idx].ite_iva_porc=art.ART_IVA!==null&&art.ART_IVA!==undefined?Number(art.ART_IVA):21;
  try {
    const esNC=nfEsNC();
    const desps=await nfDespachosDe([codUp]);
    const despsFilt=esNC?desps:desps.filter(d=>nfDispDesp(d)>0);
    FAC_ITEMS_NUEVA[idx]._desps=despsFilt;
    // Se ofrece el despacho MÁS ANTIGUO (vienen del más nuevo al más viejo)
    if(despsFilt.length){
      const d=despsFilt[despsFilt.length-1];
      FAC_ITEMS_NUEVA[idx].ite_desp_nro=d.dep_desp+(d.dep_sub||'');
      FAC_ITEMS_NUEVA[idx].ite_desp_fec=d.dep_fec||'';
      const dStk=(d.dep_stk!=null)?d.dep_stk:((d.dep_ent||0)-(d.dep_sal||0));
      FAC_ITEMS_NUEVA[idx]._depStk=dStk;
      FAC_ITEMS_NUEVA[idx]._depCostk=(d.dep_costk!=null)?d.dep_costk:dStk;
      FAC_ITEMS_NUEVA[idx].ite_disp=esNC?null:nfDispDesp(d);
      FAC_ITEMS_NUEVA[idx]._desp_id=d.dep_id;
    }
  } catch(e){console.error('nfItemArtChange desps:',e);}
  nfRenderItems();
  nfCalcTotales();
}

// ── Punto 5: comprobante seleccionado y máximo disponible según flags ──
function nfCtipActual(){
  const val=document.getElementById('nf-ctip')?.value||'';
  const emp=document.getElementById('nf-empresa')?.value||'';
  if(!val) return null;
  const [prefijo,tipo]=val.split('|');
  return CTIPS.find(c=>c.empresa===emp&&c.prefijo===prefijo&&c.tipo===tipo)||null;
}
// Máximo permitido para la cantidad. null = sin control (NC o sin despacho todavía).
function nfItemMax(it){
  if(nfEsNC()) return null;                 // Notas de crédito: no controla stock
  const ct=nfCtipActual();
  const ms=!!(ct&&ct.tab_stk), pf=!!(ct&&ct.tab_fact);
  if(!ms&&!pf) return null;                  // sin flags: no controla stock, pero se puede facturar
  // Contra DEP_COStk solo en "p/Facturar puro" (p/Facturar ✓ y Mueve Stock ✗)
  const usarContable = pf && !ms;
  const v = usarContable ? it._depCostk : it._depStk;
  return (v===null||v===undefined) ? null : v;
}
// Texto de "disponible" según flags (campos del artículo).
function nfItemDispTxt(it){
  if(nfEsNC()) return '—';
  const ct=nfCtipActual();
  const pf=!!(ct&&ct.tab_fact);
  const n=v=>(v===null||v===undefined)?0:v;
  if(!pf) return `${n(it._artReal)}`;                    // p/Facturar false → solo real
  // p/Facturar true → real arriba, p-Facturar abajo (apilado, sin barra)
  return `${n(it._artReal)}<br><span style="color:var(--t3);font-size:9px">${n(it._artPfac)}</span>`;
}

function nfItemDespChange(idx,depId) {
  const desps=FAC_ITEMS_NUEVA[idx]._desps||[];
  const d=desps.find(x=>String(x.dep_id)===String(depId));
  if(!d) return;
  const esNC=nfEsNC();
  FAC_ITEMS_NUEVA[idx].ite_desp_nro=d.dep_desp+(d.dep_sub||'');
  FAC_ITEMS_NUEVA[idx].ite_desp_fec=d.dep_fec||'';
  const dStk=(d.dep_stk!=null)?d.dep_stk:((d.dep_ent||0)-(d.dep_sal||0));
  const dCoStk=(d.dep_costk!=null)?d.dep_costk:dStk;
  FAC_ITEMS_NUEVA[idx]._depStk=dStk;
  FAC_ITEMS_NUEVA[idx]._depCostk=dCoStk;
  FAC_ITEMS_NUEVA[idx].ite_disp=esNC?null:nfDispDesp(d);
  FAC_ITEMS_NUEVA[idx]._desp_id=depId;
  nfRenderItems();
  nfCalcTotales();
}

// Disponible de un despacho para ESTE comprobante, descontando lo que ya usan
// los OTROS renglones del mismo artículo con ese mismo despacho
function _nfDispLibre(d, idxExcluir){
  const ct=nfCtipActual(), ms=!!(ct&&ct.tab_stk), pf=!!(ct&&ct.tab_fact);
  const stk=(d.dep_stk!=null)?d.dep_stk:((d.dep_ent||0)-(d.dep_sal||0)), co=(d.dep_costk!=null)?d.dep_costk:stk;
  const base=(pf&&!ms)?co:stk;
  const usado=FAC_ITEMS_NUEVA.reduce((t,x,i)=>t+((i!==idxExcluir&&String(x._desp_id)===String(d.dep_id))?(Number(x.ite_can)||0):0),0);
  return Math.max(0,(Number(base)||0)-usado);
}
// Pone en el renglón los datos de ese despacho
function _nfSetDesp(it,d){
  const esNC=nfEsNC();
  const dStk=(d.dep_stk!=null)?d.dep_stk:((d.dep_ent||0)-(d.dep_sal||0));
  it.ite_desp_nro=d.dep_desp+(d.dep_sub||''); it.ite_desp_fec=d.dep_fec||'';
  it._depStk=dStk; it._depCostk=(d.dep_costk!=null)?d.dep_costk:dStk;
  it.ite_disp=esNC?null:nfDispDesp(d); it._desp_id=d.dep_id;
}
function nfItemChange(idx,campo,valor) {
  const it=FAC_ITEMS_NUEVA[idx];
  if(campo==='ite_can'){
    const _max=nfItemMax(it);
    if(_max!==null&&valor>_max){
      // Más de lo que tiene el despacho: se completa con los OTROS despachos del
      // artículo, del más viejo al más nuevo, en renglones nuevos (Ricardo, Dic 2026)
      const desps=(it._desps||[]).slice().reverse();   // vienen del más nuevo al más viejo
      const actual=desps.find(d=>String(d.dep_id)===String(it._desp_id));
      const enEste=actual?Math.min(valor,_nfDispLibre(actual,idx)):Math.min(valor,_max);
      let resta=valor-enEste; const extra=[];
      for(const d of desps){
        if(resta<=0) break;
        if(String(d.dep_id)===String(it._desp_id)) continue;
        const libre=_nfDispLibre(d,-1)-extra.filter(e=>e.d===d).reduce((t,e)=>t+e.can,0);
        if(libre<=0) continue;
        const usa=Math.min(resta,libre); extra.push({d,can:usa}); resta-=usa;
      }
      if(resta>0){
        const total=enEste+extra.reduce((t,e)=>t+e.can,0);
        FAC_ITEMS_NUEVA[idx].ite_can=0;
        toast(`No alcanza: entre todos los despachos hay ${total}. La dejé en 0.`,'err');
        nfRenderItems(); nfCalcTotales();
        return;
      }
      it.ite_can=enEste;
      extra.forEach((e,k)=>{
        const nuevo={...it, ite_can:e.can};
        _nfSetDesp(nuevo,e.d);
        FAC_ITEMS_NUEVA.splice(idx+1+k,0,nuevo);
      });
      // Importes de los renglones tocados (mismo cálculo que abajo)
      const _esA=nfEsFacturaA();
      for(let k=idx;k<=idx+extra.length;k++){
        const x=FAC_ITEMS_NUEVA[k], dv=1+(x.ite_iva_porc||0)/100, nt=_esA?x.ite_uni/dv:x.ite_uni;
        x.ite_imp=Math.round(nt*(x.ite_can||0)*100)/100;
        x.ite_iva_imp=_esA?Math.round((x.ite_uni-nt)*(x.ite_can||0)*100)/100:0;
      }
      toast(`Repartido en ${extra.length+1} despachos`,'ok');
      nfRenderItems(); nfCalcTotales();
      return;
    }
  }
  FAC_ITEMS_NUEVA[idx][campo]=valor;
  // Factura de borrador: el precio que se tipea pasa a ser la base de los
  // descuentos (% Dto se calcula sobre lo que está, no sobre el maestro)
  if(campo==='ite_uni' && typeof NF_BORRADOR!=='undefined' && NF_BORRADOR) it.ite_preori=valor;
  const esA=nfEsFacturaA();
  const div=1+(it.ite_iva_porc||0)/100;
  const neto=esA?it.ite_uni/div:it.ite_uni;
  const cantAct=FAC_ITEMS_NUEVA[idx].ite_can||0;
  it.ite_imp=Math.round(neto*cantAct*100)/100;
  it.ite_iva_imp=esA?Math.round((it.ite_uni-neto)*cantAct*100)/100:0;
  // Ni la CANTIDAD ni el PRECIO repintan la grilla entera: con 1.000 o 2.000
  // renglones eso hacía que cada tecla tardara (Ricardo, Oct 2026). Se tocan
  // sólo las celdas de ese renglón.
  if(campo==='ite_can' || campo==='ite_uni') {
    const fila=document.querySelector(`#nf-items-body [data-idx="${idx}"]`);
    if(fila){
      const impEl=fila.querySelector('.nf-imp');
      if(impEl) impEl.textContent=fmtN(it.ite_imp,2);
      const netoEl=fila.querySelector('.nf-neto');
      if(netoEl) netoEl.textContent=fmtN(neto,2);
    }
    nfCalcTotales();
  } else {
    nfRenderItems();
    nfCalcTotales();
  }
}

// Habilita la carga de ítems. Además de empresa/tipo/cliente, exige que la
// LETRA del comprobante corresponda a la condición de IVA del cliente: si no
// cierra, no se puede ni cargar un ítem (no tiene sentido cargar algo que
// después no se va a poder emitir).
function nfItemsHabilitados() {
  const emp=document.getElementById('nf-empresa')?.value||'';
  const ctip=document.getElementById('nf-ctip')?.value||'';
  const cli=document.getElementById('nf-cli-cod')?.value||'';
  if(!(emp && ctip && cli)) return false;
  return !nfLetraIncompatible();
}

function nfRenderItems() {
  const body=document.getElementById('nf-items-body');
  const hdr=document.getElementById('nf-items-hdr');
  if(!body||!hdr) return;
  if(!nfItemsHabilitados()) {
    hdr.innerHTML='';
    body.innerHTML=`<div style="text-align:center;color:var(--t3);font-size:12px;padding:24px 16px;line-height:1.8">
      🔒 Completá <strong>Empresa</strong>, <strong>Tipo de Comprobante</strong> y <strong>Cliente</strong><br>para habilitar la carga de ítems.
    </div>`;
    ['nf-btn-grupo','nf-btn-resumir','nf-btn-agregar','nf-btn-dtos','nf-busq-wrap'].forEach(id=>{
      const el=document.getElementById(id);if(el)el.style.display='none';
    });
    return;
  }
  // En modo cheque rechazado o leyenda no hay ítems: los botones quedan ocultos
  ['nf-btn-grupo','nf-btn-resumir','nf-btn-agregar','nf-btn-dtos','nf-busq-wrap'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.style.display = (nfEsCheque()||_nfLeyenda) ? 'none' : '';
  });
  // Bloquear items hasta tener empresa, tipo y cliente
  if(!nfItemsHabilitados()) {
    hdr.innerHTML='';
    body.innerHTML=`<div style="text-align:center;color:var(--t3);font-size:12px;padding:24px 16px;line-height:1.8">
      🔒 Completá <strong>Empresa</strong>, <strong>Tipo de Comprobante</strong> y <strong>Cliente</strong><br>para habilitar la carga de ítems.
    </div>`;
    // Ocultar botones de items
    ['nf-btn-grupo','nf-btn-resumir','nf-btn-agregar','nf-btn-dtos','nf-busq-wrap'].forEach(id=>{
      const el=document.getElementById(id);if(el)el.style.display='none';
    });
    return;
  }
  // Mostrar botones
  // En modo cheque rechazado o leyenda no hay ítems: los botones quedan ocultos
  ['nf-btn-grupo','nf-btn-resumir','nf-btn-agregar','nf-btn-dtos','nf-busq-wrap'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.style.display = (nfEsCheque()||_nfLeyenda) ? 'none' : '';
  });
  const esA=nfEsFacturaA();
  // Descripción condensada de 40 caracteres y más lugar para los importes
  const cols=`88px 215px 42px 96px 56px minmax(112px,1fr) 38px minmax(100px,1fr) minmax(112px,1fr) 28px`;
  hdr.innerHTML=`<div style="display:grid;grid-template-columns:${cols};gap:4px;padding:6px 8px;background:var(--s3);font-family:var(--mono);font-size:10px;color:var(--t3);text-transform:uppercase">
    <span>Código</span><span>Descripción</span><span style="text-align:right">Disp</span><span>Despacho</span>
    <span style="text-align:right">Cant</span><span style="text-align:right">Precio c/IVA</span>
    <span style="text-align:center">%IVA</span>
    <span style="text-align:right">Precio s/IVA</span>
    <span style="text-align:right">Importe</span><span></span>
  </div>`;
  if(!FAC_ITEMS_NUEVA.length){
    body.innerHTML=`<div style="text-align:center;color:var(--t3);font-size:12px;padding:16px">Sin ítems — usá <strong>＋ Agregar</strong></div>`;
    return;
  }
  const _monFac=document.getElementById('nf-moneda')?.value||'P';
  const _simb=nfMonSimbolo(_monFac);
  // Con muchos renglones se dibuja POR TANDAS: la primera aparece enseguida y
  // el resto se agrega de a poco, para que la pantalla no quede trabada.
  const _filaHtml=(it,i)=>{
    const ivaPct=it.ite_iva_porc||21;
    const divIva=1+ivaPct/100;
    const precioConIva=it.ite_uni||0;
    const neto=esA?precioConIva/divIva:precioConIva;
    const cant=it.ite_can||0;
    const imp=neto*cant;
    const dispTxt=nfItemDispTxt(it);
    const dispColor=(!nfEsNC()&&it.ite_art&&(it._artReal||0)===0&&(it._artPfac||0)===0)?'color:var(--red)':'color:var(--grn)';
    const _max=nfItemMax(it);
    const _cap=(_max===null||_max===undefined)?99999:_max;
    const esInexistente=it.ite_art&&!ARTS.find(a=>(a.ART_COD||'').trim()===it.ite_art);
    const des30=(it.ite_desp_art||'').substring(0,40);
    const desps=it._desps||[];
    let despHtml='';
    if(desps.length>1){
      // Siempre se puede cambiar el despacho (antes, una vez elegido, desaparecía el combo)
      despHtml=`<select class="finp" style="font-size:10px;width:100%;padding:2px 4px" onchange="nfItemDespChange(${i},this.value)">
        ${it._desp_id?'':'<option value="">— Elegir —</option>'}
        ${desps.map(d=>{
          const disp=nfDispDesp(d);
          const fec=d.dep_fec?d.dep_fec.substring(0,10).split('-').reverse().join('/'):'';
          return `<option value="${d.dep_id}"${String(d.dep_id)===String(it._desp_id)?' selected':''}>${d.dep_desp}${d.dep_sub||''} ${fec} (${disp})</option>`;
        }).join('')}
      </select>`;
    } else {
      despHtml=`<span style="font-family:var(--mono);font-size:10px;color:var(--t2)">${esc(it.ite_desp_nro||'—')}</span>`;
    }
    return `<div class="nf-item-row" data-idx="${i}" style="display:grid;grid-template-columns:${cols};gap:4px;padding:5px 8px;border-bottom:1px solid var(--b1);align-items:center;background:${esInexistente?'#2a1a1a':'var(--s2)'}">
      <span style="font-family:var(--mono);font-size:11px;color:var(--acc);cursor:pointer" onclick="nfAbrirBusqArt(${i})" title="Cambiar artículo">${esc(it.ite_art||'—')}</span>
      <span class="cond" style="font-size:12px;color:${esInexistente?'var(--red)':'var(--t2)'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(it.ite_desp_art||'')}">${esc(des30)}</span>
      <span style="text-align:right;font-family:var(--mono);font-size:11px;${dispColor}">${dispTxt}</span>
      <div>${despHtml}</div>
      ${(_max===0)?
        `<span style="text-align:right;font-family:var(--mono);font-size:12px;color:var(--red);width:100%;display:block" title="Sin disponible">0</span>`:
        `<input class="finp" type="number" min="0" step="1" value="${cant}"
          max="${_cap}"
          style="text-align:right;font-size:12px;width:100%;${cant===0?'color:var(--t3)':''}"
          onclick="this.select()"
          onchange="nfItemChange(${i},'ite_can',parseFloat(this.value)||0)">`
      }
      <div style="display:flex;align-items:center;gap:2px;justify-content:flex-end">
        <span style="font-size:9px;color:var(--t3)">${_simb}</span>
        <input class="finp" type="text" value="${fmtN(precioConIva,2)}"
          style="text-align:right;font-family:var(--mono);font-size:11px;width:100%" inputmode="decimal"
          onclick="this.select()"
          onchange="nfItemChange(${i},'ite_uni',nfParseNum(this.value))">
      </div>
      <span style="text-align:center;font-family:var(--mono);font-size:10px;color:var(--t3)">${ivaPct}%</span>
      <span class="nf-neto" style="text-align:right;font-family:var(--mono);font-size:11px;color:var(--grn)">${fmtN(neto,2)}</span>
      <span class="nf-imp" style="text-align:right;font-family:var(--mono);font-size:12px;font-weight:600;color:var(--txt)">${fmtN(imp,2)}</span>
      <button class="btn dng" onclick="nfEliminarItem(${i})" style="padding:2px 6px;font-size:11px">✕</button>
    </div>`;
  };

  // Primera tanda inmediata; el resto en bloques, sin trabar la pantalla
  const TANDA = 150;
  const lista = FAC_ITEMS_NUEVA;
  body.innerHTML = lista.slice(0, TANDA).map(_filaHtml).join('');
  if (lista.length > TANDA) {
    const token = ++_nfRenderToken;          // si se repinta de nuevo, lo viejo se descarta
    let i = TANDA;
    const seguir = () => {
      if (token !== _nfRenderToken) return;
      const hasta = Math.min(i + 300, lista.length);
      let html = '';
      for (; i < hasta; i++) html += _filaHtml(lista[i], i);
      body.insertAdjacentHTML('beforeend', html);
      if (i < lista.length) requestAnimationFrame(seguir);
    };
    requestAnimationFrame(seguir);
  }
}
let _nfRenderToken = 0;

// ── Percepciones IIBB en facturación ──
function nfPercDetalle(cod){
  const p=(TABLAS['PERC']||[]).find(x=>x.CODIGO===cod);
  return p ? (p.DETALLE||cod) : cod;
}
function nfCtipTienePercib(){
  const ct=nfCtipActual();
  return !!(ct && ct.tab_percib);
}
// Poblar NF_PERCEP según el cliente actual + flag del comprobante
function nfPercepSync(cli){
  if(!nfCtipTienePercib()){ NF_PERCEP=[]; return; }
  const c = cli || window._nfCliActual;
  const arr = (c && Array.isArray(c.CLI_PERCEP)) ? c.CLI_PERCEP : [];
  // Conservar % ya editado si el código sigue estando
  const prev = {}; NF_PERCEP.forEach(p=>{ prev[p.cod]=p.pct; });
  NF_PERCEP = arr.map(p=>({
    cod:p.cod, detalle:nfPercDetalle(p.cod),
    pct:(prev[p.cod]!==undefined?prev[p.cod]:(Number(p.pct)||0)), importe:0
  }));
}
function nfPercepPct(i,val){
  if(NF_PERCEP[i]){ NF_PERCEP[i].pct=parseFloat(String(val).replace(',','.'))||0; nfCalcTotales(); }
}

// Recalcular precios de los ítems según la moneda actual + regla de monedas
function nfRecalcularItems(){
  const monFac=document.getElementById('nf-moneda')?.value||'P';
  const removidos=[];
  FAC_ITEMS_NUEVA = FAC_ITEMS_NUEVA.filter(it=>{
    if(!it.ite_art) return true;               // ítem vacío, lo dejo
    const a=(typeof ARTS!=='undefined'?ARTS:[]).find(x=>(x.ART_COD||'').trim()===(it.ite_art||'').trim());
    if(!a) return true;
    const monArt=a.ART_MONEDA||'P';
    // Regla de monedas: si la factura no es en pesos, sólo artículos de esa misma moneda
    if(monFac!=='P' && monArt!==monFac){ removidos.push(it.ite_art); return false; }
    let precio=nfPrecioLista(a), cotiz=1;
    if(monFac==='P' && monArt!=='P'){ cotiz=nfGetCotiz(monArt); precio=precio*cotiz; }
    it.ite_uni=precio; it.ite_preori=precio; it.ite_moneda=monArt; it.ite_cotiz=cotiz;
    return true;
  });
  if(removidos.length) toast(`Quitados por moneda (${monFac}): ${removidos.join(', ')}`,'err');
  nfPercepSync();
  nfRenderItems();
  nfCalcTotales();
}
// Handler del selector de moneda: si hay ítems cargados, recalcula
function nfOnMonedaChange(){
  const hayItems=FAC_ITEMS_NUEVA.some(it=>it.ite_art);
  if(hayItems) nfRecalcularItems();
  else { nfPercepSync(); nfCalcTotales(); }
}

// Cuándo se puede elegir moneda:
//   · prefijo con "X" en el 2º carácter → siempre
//   · sin X → sólo si el descuento es distinto de cero
// El descuento se carga DESPUÉS de elegir el comprobante, así que esto se
// vuelve a evaluar cada vez que se toca el campo: al poner un descuento se
// libera la moneda, y al volverlo a cero se bloquea y vuelve a Pesos.
// Totales del cheque rechazado: importe + gasto, todo EXENTO porque es un
// débito X sin IVA. Va por el camino de la leyenda en el server.
function nfCalcTotalesCheque(){
  const r2=x=>Math.round((Number(x)||0)*100)/100;
  const imp=r2(nfParseNum(document.getElementById('nf-chq-importe')?.value||'0'));
  const gas=r2(nfParseNum(document.getElementById('nf-chq-gasto')?.value||'0'));
  const total=r2(imp+gas);
  const set=(id,v)=>{ const e=document.getElementById(id); if(e) e.textContent=v; };
  const ver=(id,on)=>{ const e=document.getElementById(id); if(e) e.style.display = on?'flex':'none'; };
  set('nf-tot-sub',  `$ ${fmtN(total,2)}`);
  set('nf-tot-total',`$ ${fmtN(total,2)}`);
  ['nf-fila-neto','nf-fila-iva','nf-fila-iva21','nf-fila-iva105','nf-fila-exento'].forEach(id=>ver(id,false));
  document.querySelectorAll('.nf-fila-afip').forEach(e=>{ e.style.display='none'; });
  window._nfTotales={ neto:0, iva:0, iva21:0, iva105:0, subtotal:total, total, totalReal:total,
    exento:total, alic:0, dtoImp:0, totalPercep:0,
    netoAfip:0, ivaAfip:0, percepAfip:0, totalAfip:total, exentoAfip:total,
    factor:1, dto:0, cotiz:1, monSel:'P', esLeyenda:true, esCheque:true };
}

// Totales de una NC/ND por leyenda: los importes se cargan a mano y el IVA y
// el total se calculan. El EXENTO no lleva IVA (ej.: el valor de un cheque
// rechazado; sólo los gastos bancarios están gravados).
function nfCalcTotalesLeyenda(){
  const r2=x=>Math.round((Number(x)||0)*100)/100;
  const g=id=>nfParseNum(document.getElementById(id)?.value||'0');
  const neto=r2(g('nf-ley-neto'));
  const exento=r2(g('nf-ley-exento'));
  let alic=Number(String(document.getElementById('nf-ley-alic')?.value||'21').replace(',','.'))||0;
  if(alic<0) alic=0; if(alic>100) alic=100;
  const esA=nfEsFacturaA();
  const iva=esA?r2(neto*alic/100):0;

  const dto=parseFloat(document.getElementById('nf-dto')?.value||0)||0;
  const factor=1-dto/100;
  const monSel=document.getElementById('nf-moneda')?.value||'P';
  const monObj=(TABLAS['MONE']||[]).find(m=>m.CODIGO===monSel);
  const mon=monObj?monObj.STRING1:'$';
  const cotiz=monSel==='P'?1:(parseFloat(monObj?.STRING2)||1);

  // REAL: lo que se debe, en la moneda elegida y sin descuento
  const total=r2(neto+iva+exento);
  // DECLARADO: en pesos, con cotización y descuento
  const netoAfip=r2(neto*cotiz*factor);
  const exentoAfip=r2(exento*cotiz*factor);
  const ivaAfip=esA?r2(netoAfip*alic/100):0;
  const totalAfip=r2(netoAfip+ivaAfip+exentoAfip);

  // El panel de totales usa IDs (no clases): se escriben uno por uno.
  const set=(id,v)=>{ const e=document.getElementById(id); if(e) e.textContent=v; };
  const ver=(id,on)=>{ const e=document.getElementById(id); if(e) e.style.display = on?'flex':'none'; };
  set('nf-tot-neto',  `${mon} ${fmtN(neto,2)}`);
  set('nf-tot-sub',   `${mon} ${fmtN(total,2)}`);
  set('nf-tot-total', `${mon} ${fmtN(total,2)}`);
  set('nf-tot-iva',   `${mon} ${fmtN(iva,2)}`);
  set('nf-tot-iva21', `${mon} ${fmtN(iva,2)}`);
  set('nf-tot-exento',`${mon} ${fmtN(exento,2)}`);
  // Se muestran sólo las filas que tienen algo que decir
  ver('nf-fila-neto',  neto>0.005);
  ver('nf-fila-iva',   esA && iva>0.005);
  ver('nf-fila-iva21', esA && iva>0.005);
  ver('nf-fila-iva105', false);
  ver('nf-fila-exento', exento>0.005);
  document.querySelectorAll('.nf-tot-afip').forEach(e=>{ e.textContent=`$ ${fmtN(totalAfip,2)}`; });
  document.querySelectorAll('.nf-fila-afip').forEach(e=>{ e.style.display = dto!==0||cotiz!==1 ? 'flex' : 'none'; });

  window._nfTotales={ neto, iva, iva21:iva, iva105:0, subtotal:total, total, totalReal:total,
    exento, alic, dtoImp:0, totalPercep:0,
    netoAfip, ivaAfip, percepAfip:0, totalAfip, exentoAfip,
    factor, dto, cotiz, monSel, esLeyenda:true };
}

// ── CHEQUE RECHAZADO (comprobante tipo R) ────────────────
// Débito XX interno: el valor del cheque más los gastos bancarios, SIN IVA.
// Se carga sobre un cheque dibujado, y los datos se guardan en su propia
// tabla (cheques_rechazados) para consultarlos después.
function nfEsCheque(){
  const val=document.getElementById('nf-ctip')?.value||'';
  return (val.split('|')[1]||'').toUpperCase()==='R';
}

// Banco con búsqueda incremental: se puede tipear el número del BCRA (el que
// viene impreso en el cheque) o el nombre. El código queda en un campo oculto.
function nfChequeFillBancos(){
  const dl=document.getElementById('nf-chq-banco-list'); if(!dl||dl.options.length) return;
  dl.innerHTML=((TABLAS&&TABLAS['BANC'])||[])
    .map(b=>`<option value="${esc(b.CODIGO)} — ${esc(b.DETALLE)}">`).join('');
}
function nfChequeBanco(){
  const v=(document.getElementById('nf-chq-banco-busq')?.value||'').trim();
  const cod=(v.split('—')[0]||'').trim();
  const bs=(TABLAS&&TABLAS['BANC'])||[];
  // Por código exacto (con o sin ceros adelante) o por nombre exacto
  let b=bs.find(x=>x.CODIGO===cod) || bs.find(x=>x.CODIGO===cod.padStart(3,'0'))
     || bs.find(x=>(x.DETALLE||'').toUpperCase()===v.toUpperCase());
  const h=document.getElementById('nf-chq-banco'); if(h) h.value = b ? b.CODIGO : '';
}
// Al entrar se vacía el texto para que el desplegable muestre la TABLA
// COMPLETA (el datalist filtra por lo escrito); el banco actual queda como
// guía en el placeholder.
function nfChequeBancoFocus(){
  const i=document.getElementById('nf-chq-banco-busq'); if(!i) return;
  i.dataset.prev=i.value;
  if(i.value){ i.placeholder=i.value; i.value=''; }
}
// Al salir, sólo vale un banco de la tabla: si lo escrito no coincide con
// ninguno, vuelve al que estaba. No se puede inventar un nombre a mano.
function nfChequeBancoBlur(){
  const i=document.getElementById('nf-chq-banco-busq'); if(!i) return;
  nfChequeBanco();
  const cod=document.getElementById('nf-chq-banco')?.value||'';
  const b=((TABLAS&&TABLAS['BANC'])||[]).find(x=>x.CODIGO===cod);
  if(b){ i.value=`${b.CODIGO} — ${b.DETALLE}`; }
  else if(i.value.trim()){
    i.value=i.dataset.prev||''; nfChequeBanco();
    toast('Elegí un banco de la lista','err');
  }
  else { i.value=i.dataset.prev||''; nfChequeBanco(); }
  i.placeholder='Número o nombre del banco…';
}

function nfChequeBancoLimpiar(){
  const i=document.getElementById('nf-chq-banco-busq'); if(i){ i.value=''; i.focus(); }
  const h=document.getElementById('nf-chq-banco'); if(h) h.value='';
}

// El texto que queda impreso en el comprobante: se arma con los datos del
// cheque, así la leyenda no se tipea dos veces.
function nfChequeLeyenda(){
  const g=id=>(document.getElementById(id)?.value||'').trim();
  const bco=((TABLAS&&TABLAS['BANC'])||[]).find(b=>b.CODIGO===g('nf-chq-banco'));
  const imp=nfParseNum(g('nf-chq-importe')), gas=nfParseNum(g('nf-chq-gasto'));
  const fec=g('nf-chq-fecha') ? g('nf-chq-fecha').split('-').reverse().join('/') : '';
  let t=`Cheque rechazado N° ${g('nf-chq-nro')}`;
  if(bco) t+=` — ${bco.DETALLE}`;
  if(g('nf-chq-local')) t+=`, ${g('nf-chq-local').toUpperCase()}`;
  if(fec) t+=` — fecha de pago ${fec}`;
  if(g('nf-chq-librador')) t+=`\nLibrador: ${g('nf-chq-librador').toUpperCase()}`;
  if(g('nf-chq-cuenta')) t+=` — Cuenta ${g('nf-chq-cuenta')}`;
  t+=`\nValor del cheque: $ ${fmtN(imp,2)}`;
  if(gas>0) t+=`\nGastos bancarios: $ ${fmtN(gas,2)}`;
  if(g('nf-chq-concepto')) t+=`\n${g('nf-chq-concepto')}`;
  return t;
}

function nfChequeDatos(){
  const g=id=>(document.getElementById(id)?.value||'').trim();
  return { banco:g('nf-chq-banco'), localidad:g('nf-chq-local'), numero:g('nf-chq-nro'),
    fecha_pago:g('nf-chq-fecha')||null, librador:g('nf-chq-librador'), cuenta:g('nf-chq-cuenta'),
    importe:nfParseNum(g('nf-chq-importe')), gasto:nfParseNum(g('nf-chq-gasto')), concepto:g('nf-chq-concepto') };
}

function nfChequeLimpiar(){
  ['nf-chq-banco','nf-chq-banco-busq','nf-chq-fecha','nf-chq-local','nf-chq-nro','nf-chq-librador','nf-chq-cuenta','nf-chq-concepto']
    .forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
  ['nf-chq-importe','nf-chq-gasto'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value='0,00'; });
}

// ── NC/ND POR LEYENDA ────────────────────────────────────
// Hay NC y ND que no son por mercadería: bonificaciones, diferencias de cambio,
// un cheque rechazado con sus gastos. Ante AFIP son el MISMO comprobante que
// las de mercadería, así que usan el mismo prefijo y numerador — lo que cambia
// es el contenido (Ricardo, Sep 2026).
//
// Los dos modos son EXCLUYENTES: o lleva ítems o lleva leyenda. Por eso el
// botón Leyenda desaparece cuando hay ítems cargados, y los de ítems
// desaparecen cuando se está en modo leyenda.
let _nfLeyenda = false;

// El botón sólo tiene sentido en NC y ND (no en facturas) y sin ítems cargados
function nfLeyendaSync(){
  const val=document.getElementById('nf-ctip')?.value||'';
  const tipo=(val.split('|')[1]||'').toUpperCase();
  const esNCND = tipo==='C' || tipo==='D';
  const hayItems = (FAC_ITEMS_NUEVA||[]).length>0;

  const b=document.getElementById('nf-btn-leyenda');
  const bOff=document.getElementById('nf-btn-leyenda-off');
  const box=document.getElementById('nf-leyenda-box');
  const hdr=document.getElementById('nf-items-hdr');
  const body=document.getElementById('nf-items-body');
  const bAdd=document.getElementById('nf-btn-agregar');
  const bGrp=document.getElementById('nf-btn-grupo');
  const bRes=document.getElementById('nf-btn-resumir');

  // Con un comprobante R (cheque rechazado) la grilla se reemplaza por el cheque
  // Sin cliente no se muestra el cheque: queda el aviso de "completá empresa,
  // tipo y cliente", igual que para cargar ítems.
  const esChq = nfEsCheque();
  const hayCli = !!(document.getElementById('nf-cli-cod')?.value||'').trim();
  const verChq = esChq && hayCli;
  const chq=document.getElementById('nf-cheque-box');
  if(esChq){ nfChequeFillBancos(); _nfLeyenda=false; }
  if(chq) chq.style.display = verChq ? '' : 'none';
  const sinGrilla = _nfLeyenda || verChq;

  if(b)   b.style.display   = (esNCND && !_nfLeyenda && !hayItems && !esChq) ? '' : 'none';
  if(bOff)bOff.style.display= _nfLeyenda ? '' : 'none';
  if(box) box.style.display = _nfLeyenda ? '' : 'none';
  if(hdr) hdr.style.display = sinGrilla ? 'none' : '';
  if(body)body.style.display= sinGrilla ? 'none' : '';
  [bAdd,bGrp,bRes].forEach(x=>{ if(x) x.style.display = sinGrilla ? 'none' : ''; });
}

function nfLeyendaOn(){
  if((FAC_ITEMS_NUEVA||[]).length){
    toast('Ya hay artículos cargados: una NC es por mercadería o por leyenda, no las dos','err');
    return;
  }
  _nfLeyenda=true;
  nfLeyendaSync(); nfCalcTotales();
  document.getElementById('nf-leyenda')?.focus();
}

function nfLeyendaOff(){
  const txt=(document.getElementById('nf-leyenda')?.value||'').trim();
  if(txt && !confirm('¿Quitar la leyenda? Se borra el detalle cargado.')) return;
  _nfLeyenda=false;
  ['nf-leyenda'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
  ['nf-ley-neto','nf-ley-exento'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value='0,00'; });
  const a=document.getElementById('nf-ley-alic'); if(a) a.value='21';
  nfLeyendaSync(); nfCalcTotales();
}

function nfSyncMoneda(){
  const monEl=document.getElementById('nf-moneda'); if(!monEl) return;
  const val=document.getElementById('nf-ctip')?.value||'';
  const prefijo=(val.split('|')[0]||'');
  const conX=prefijo.charAt(1).toUpperCase()==='X';
  const dto=parseFloat(document.getElementById('nf-dto')?.value||0)||0;
  const libre = conX || dto!==0;
  monEl.disabled=!libre;
  if(!libre && monEl.value!=='P'){
    monEl.value='P';
    if(typeof nfOnMonedaChange==='function') nfOnMonedaChange();
  }
}

function nfCalcTotales() {
  setTimeout(nfActualizarGrabar, 0);
  nfSyncMoneda();
  nfLeyendaSync();
  if(nfEsCheque()) return nfCalcTotalesCheque();
  if(_nfLeyenda) return nfCalcTotalesLeyenda();
  const esA=nfEsFacturaA();
  const dto=parseFloat(document.getElementById('nf-dto')?.value||0)||0;
  let neto=0, iva21=0, iva105=0, ivaOtro=0;
  FAC_ITEMS_NUEVA.forEach(it=>{
    const pct=it.ite_iva_porc||21;
    const div=1+pct/100;
    const n=esA?it.ite_uni/div:it.ite_uni;
    const cant=it.ite_can||0;
    neto+=n*cant;
    if(esA){
      const ivaItem=(it.ite_uni-n)*cant;
      if(pct===21)      iva21+=ivaItem;
      else if(pct===10.5) iva105+=ivaItem;
      else              ivaOtro+=ivaItem;
    }
  });
  const iva=iva21+iva105+ivaOtro;
  const subtotal=neto+iva;
  const dtoImp=subtotal*dto/100;
  // Percepciones IIBB: se calculan más abajo, sobre el neto DECLARADO en pesos
  let totalPercep=0;
  // ── SUBFACTURACIÓN: dos juegos de totales ──
  // REAL = deuda del cliente, en la MONEDA ELEGIDA y sin el descuento.
  // DECLARADO (AFIP) = siempre EN PESOS, con la cotización y el descuento.
  //
  // Ej.: artículo de 100 U$C, dólar a 1450, descuento 30%
  //   real     → 100 U$C           (lo que debe el cliente)
  //   declarado→ 100×1450×0,70 = 101.500 pesos + impuestos
  //
  // Las PERCEPCIONES se calculan sobre el DECLARADO EN PESOS, no sobre el real.
  const r2 = x => Math.round(x*100)/100;
  const factor = 1 - dto/100;
  const monSel=document.getElementById('nf-moneda')?.value||'P';
  const monObj=(TABLAS['MONE']||[]).find(m=>m.CODIGO===monSel);
  const mon=monObj?monObj.STRING1:'$';
  // La cotización viene en STRING2 de la tabla MONE (Casio=1450, etc.)
  const cotiz = monSel==='P' ? 1 : (parseFloat(monObj?.STRING2)||1);

  // REGLA (Ricardo): el NETO a facturar depende de si hay descuento.
  //   SIN descuento -> el precio de lista TRAE IVA INCLUIDO, asi que el neto
  //     sale de dividirlo: (precio x cotiz) / (1 + IVA).
  //     ej. 41 U$C x 1550 = 63.550 -> neto 52.520,66 + IVA 11.029,34 = 63.550
  //     (el cliente paga el precio de lista, ni mas ni menos)
  //   CON descuento -> precio x cotiz x (1 - dto) YA ES el neto: el descuento
  //     cumple la funcion de sacar el IVA, que va POR ENCIMA.
  //     ej. 41 x 1550 x 0,50 = 31.775 de neto, mas IVA
  const conDto = dto !== 0;
  // Misma regla que el server (facRecalcular):
  //   · comprobante que NO discrimina IVA (X, o no baja depósito) → el total ES
  //     el precio, no se divide
  //   · A o B sin descuento → el precio trae IVA incluido, se divide
  //   · A o B con descuento → precio × cotiz × (1−dto) ya es el neto
  const netoDeItem = it => {
    const bruto = (it.ite_uni||0)*(it.ite_can||0)*cotiz*factor;
    if(!esA) return bruto;
    return conDto ? bruto : bruto/(1+(it.ite_iva_porc||21)/100);
  };
  const netoAfip = r2(FAC_ITEMS_NUEVA.reduce((a,it)=>a+netoDeItem(it), 0));

  // IVA sobre ese neto, por alicuota
  let ivaAfip = 0;
  if(esA){
    const porAlic = {};
    FAC_ITEMS_NUEVA.forEach(it=>{
      const pct=it.ite_iva_porc||21;
      porAlic[pct]=(porAlic[pct]||0)+netoDeItem(it);
    });
    for(const pct in porAlic) ivaAfip += r2(porAlic[pct])*(Number(pct)/100);
    ivaAfip = r2(ivaAfip);
  }

  // Percepciones sobre el neto DECLARADO en pesos
  totalPercep = 0;
  // Las percepciones NO corresponden si el comprobante no baja depósito o el
  // talonario es X: ahí no hay cálculo de impuestos. Misma condición que el IVA
  // (esA), así que el server calcula igual y no rechaza por diferencia.
  NF_PERCEP.forEach(p=>{
    p.importe = esA ? r2(netoAfip*(Number(p.pct)||0)/100) : 0;
    totalPercep += p.importe;
  });
  const percepAfip = r2(totalPercep);
  const totalAfip  = r2(netoAfip + ivaAfip + percepAfip);   // fac_total_afip

  // El real queda en la moneda elegida, con las percepciones (que son en pesos)
  const totalReal = r2(subtotal);                            // fac_total = REAL
  const total = totalReal;
  const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
  const setFlex=(id,show)=>{const el=document.getElementById(id);if(el)el.style.display=show?'flex':'none';};
  set('nf-tot-neto', `${mon} ${fmtN(neto,2)}`);
  set('nf-tot-iva21',`${mon} ${fmtN(iva21,2)}`);
  set('nf-tot-iva105',`${mon} ${fmtN(iva105,2)}`);
  set('nf-tot-sub',  `${mon} ${fmtN(subtotal,2)}`);
  set('nf-tot-dto',  dto>0?`- ${mon} ${fmtN(dtoImp,2)}`:'—');
  set('nf-tot-total',`${mon} ${fmtN(total,2)}`);
  // Línea de subfacturación: total declarado (AFIP) cuando hay descuento
  // El comprobante SIEMPRE es en pesos, aunque la deuda esté en otra moneda
  document.querySelectorAll('.nf-tot-afip').forEach(e=>{ e.textContent=`$ ${fmtN(totalAfip,2)}`; });
  // Rótulo neutro a propósito: no conviene que el comprobante impreso ni la
  // pantalla digan "declarado AFIP".
  document.querySelectorAll('.nf-afip-lbl').forEach(e=>{ e.textContent='Comprobante'; });
  setFlex('nf-fila-neto', esA);
  setFlex('nf-fila-iva21', esA&&iva21>0);
  setFlex('nf-fila-iva105',esA&&iva105>0);
  set('nf-tot-iva', `${mon} ${fmtN(iva,2)}`);
  setFlex('nf-fila-iva', esA&&iva>0);
  setFlex('nf-fila-dto', false);                 // el descuento ya no reduce el total real
  const setFlexAll=(cls,show)=>document.querySelectorAll(cls).forEach(e=>e.style.display=show?'flex':'none');
  setFlexAll('.nf-fila-afip', dto>0);            // muestro el declarado solo si subfacturás
  // Filas de percepciones (detalle + % editable + importe)
  const contList=document.querySelectorAll('.nf-percep-cont');
  if(contList.length){
    let html='';
    if(NF_PERCEP.length){
      html = `<div style="font-size:10px;color:var(--acc);text-transform:uppercase;letter-spacing:1px;margin:4px 0 2px;border-top:1px dashed rgba(128,128,128,.4);padding-top:4px">Percepciones IIBB (% editable)</div>` +
        NF_PERCEP.map((p,i)=>`
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:inherit;opacity:.85;padding:2px 0">
          <span style="display:flex;align-items:center;gap:4px">${esc(p.detalle)}
            <input class="finp" type="text" value="${fmtN(p.pct,2)}" onclick="this.select()" onchange="nfPercepPct(${i},this.value)" style="width:54px;text-align:right;font-size:11px;padding:1px 4px">%
          </span>
          <span>${mon} ${fmtN(p.importe,2)}</span>
        </div>`).join('');
    } else if(nfCtipTienePercib()){
      html = `<div style="font-size:11px;color:var(--wrn,#f59e0b);padding:3px 0;font-style:italic">⚠️ Este comprobante calcula Perc. IIBB, pero el cliente no tiene percepciones asignadas en su ficha.</div>`;
    }
    contList.forEach(el=>{ el.innerHTML=html; });
  }
  window._nfTotales={neto,iva21,iva105,iva,subtotal,dtoImp,totalPercep,total,totalReal,netoAfip,ivaAfip,percepAfip,totalAfip,factor,dto,cotiz,monSel};
}

// ¿Se puede grabar? Devuelve '' si sí, o el motivo si no. Los botones de
// guardar se habilitan sólo cuando está todo; el motivo queda en el tooltip,
// así se ve qué falta sin tener que intentar grabar.
function nfMotivoNoGrabar(){
  const g=id=>(document.getElementById(id)?.value||'').trim();
  if(!g('nf-empresa')) return 'Falta la empresa';
  if(!g('nf-ctip'))    return 'Falta el tipo de comprobante';
  if(!g('nf-cli-cod')) return 'Falta el cliente';
  if(!g('nf-fecha'))   return 'Falta la fecha';
  const inc=(typeof nfLetraIncompatible==='function')?nfLetraIncompatible():'';
  if(inc) return inc;
  if(nfEsCheque()){
    const c=nfChequeDatos();
    if(!c.banco)          return 'Falta el banco del cheque';
    if(!c.numero)         return 'Falta el número de cheque';
    if(!(c.importe>0))    return 'Falta el importe del cheque';
    return '';
  }
  if(_nfLeyenda){
    if(!g('nf-leyenda')) return 'Falta el detalle de la leyenda';
    const t=window._nfTotales||{};
    if(((t.neto||0)+(t.exento||0))<=0) return 'Falta el neto gravado o el exento';
    return '';
  }
  const conCant=(FAC_ITEMS_NUEVA||[]).filter(it=>(it.ite_can||0)>0&&(it.ite_uni||0)>0);
  if(!conCant.length) return 'Cargá al menos un ítem con cantidad';
  return '';
}

// Cualquier cambio dentro del formulario reevalúa el botón (algunos campos,
// como el número de cheque o el texto de la leyenda, no recalculan totales).
['input','change'].forEach(ev=>document.addEventListener(ev, e=>{
  if(e.target && e.target.closest && e.target.closest('#ov-nf')) {
    clearTimeout(window._nfGrabT); window._nfGrabT=setTimeout(nfActualizarGrabar,120);
  }
}));

function nfActualizarGrabar(){
  const motivo=nfMotivoNoGrabar();
  document.querySelectorAll('.nf-grabar-btn').forEach(b=>{
    if(b._txt!==undefined) return;             // grabando: no se toca
    b.disabled=!!motivo;
    b.style.opacity = motivo ? '0.45' : '';
    b.style.cursor  = motivo ? 'not-allowed' : '';
    b.title = motivo || 'Guardar el comprobante';
  });
}

function nfGrabarEstado(saving){
  document.querySelectorAll('.nf-grabar-btn').forEach(b=>{
    if(saving){
      b.disabled=true; if(b._txt===undefined) b._txt=b.innerHTML;
      b.innerHTML='⏳ Guardando… esperá'; b.style.opacity='0.75'; b.style.cursor='wait';
      b.style.background='var(--wrn,#f59e0b)';
    } else {
      b.disabled=false; if(b._txt!==undefined){ b.innerHTML=b._txt; b._txt=undefined; }
      b.style.opacity=''; b.style.cursor=''; b.style.background='';
    }
  });
  if(!saving) nfActualizarGrabar();
}
async function nfGuardar() {
  const empresa=document.getElementById('nf-empresa')?.value||'';
  const ctipVal=document.getElementById('nf-ctip')?.value||'';
  const cliCod=(document.getElementById('nf-cli-cod')?.value||'').trim().toUpperCase();
  const fecha=document.getElementById('nf-fecha')?.value||'';
  const moneda=document.getElementById('nf-moneda')?.value||'P';
  const tiva=document.getElementById('nf-tiva-cod')?.value||'';
  if(!empresa){toast('Seleccioná una empresa','err');return;}
  if(!ctipVal){toast('Seleccioná un tipo de comprobante','err');return;}
  if(!cliCod){toast('Ingresá un código de cliente','err');return;}
  if(!fecha){toast('Ingresá la fecha','err');return;}
  if(nfEsCheque()){
    const c=nfChequeDatos();
    if(!c.banco){ toast('Elegí el banco del cheque','err'); return; }
    if(!c.numero){ toast('Falta el número de cheque','err'); return; }
    if(!(c.importe>0)){ toast('Falta el importe del cheque','err'); return; }
    if(c.gasto<0){ toast('El gasto no puede ser negativo','err'); return; }
  }
  else if(_nfLeyenda){
    const txt=(document.getElementById('nf-leyenda')?.value||'').trim();
    if(!txt){ toast('Escribí el detalle del comprobante','err'); return; }
    const t=window._nfTotales||{};
    if(((t.neto||0)+(t.exento||0))<=0){ toast('Cargá el neto gravado o el exento','err'); return; }
  }
  else if(!FAC_ITEMS_NUEVA.length){toast('Agregá al menos un ítem','err');return;}
  const cli=facFindCli(cliCod);
  if(!cli){toast(`Cliente ${cliCod} no encontrado`,'err');return;}
  // No se puede facturar una letra que no corresponde a la condición de IVA del
  // cliente (ej. "A" a un monotributista). Es un error fiscal: se bloquea.
  const _incomp=nfLetraIncompatible();
  if(_incomp){ toast(_incomp,'err'); nfChequearLetra(); return; }

  // Renglones en $0 (cantidad o precio en cero, típico al cargar un Grupo):
  // se avisa y, con el OK, se SACAN antes de validar — así no frenan la
  // grabación por falta de despacho ni por precio, porque no se van a grabar.
  if(!nfEsCheque() && !_nfLeyenda){
    const conImp=FAC_ITEMS_NUEVA.filter(it=>(it.ite_can||0)>0&&(it.ite_uni||0)>0);
    const enCero=FAC_ITEMS_NUEVA.length-conImp.length;
    if(enCero>0){
      if(!conImp.length){ toast('No hay ningún ítem con importe para grabar','err'); return; }
      if(!confirm(`Hay ${enCero} ítem(s) con total $ 0 (sin cantidad o sin precio).\n\n`
                + `Sólo se van a grabar los ${conImp.length} ítem(s) con importe.\n\n¿Continuar?`)) return;
      FAC_ITEMS_NUEVA=conImp;
      nfRenderItems(); nfCalcTotales();
    }
  }
  for(let i=0;i<FAC_ITEMS_NUEVA.length;i++){
    const it=FAC_ITEMS_NUEVA[i];
    if(!it.ite_art?.trim()){toast(`Ítem ${i+1}: falta el código de artículo`,'err');return;}
    if(!ARTS.find(a=>(a.ART_COD||'').trim()===it.ite_art)){toast(`Ítem ${i+1}: código ${it.ite_art} no existe`,'err');return;}
    if(!(it.ite_uni>0)){toast(`Ítem ${i+1}: precio debe ser mayor a 0`,'err');return;}
    // Regla: ningún ítem se graba sin despacho asignado
    if(!it._desp_id){
      const _nd=(it._desps||[]).length;
      toast(_nd===0
        ? `Ítem ${i+1}: el artículo ${it.ite_art} no tiene despacho con stock disponible`
        : `Ítem ${i+1}: seleccioná un despacho`,'err');
      return;
    }
  }
  const [prefijo,tipo]=ctipVal.split('|');
  const ct=CTIPS.find(c=>c.empresa===empresa&&c.prefijo===prefijo&&c.tipo===tipo);
  if(!ct){toast('Tipo de comprobante no encontrado','err');return;}
  const esA=nfEsFacturaA();
  const tot=window._nfTotales||{};
  const dto=parseFloat(document.getElementById('nf-dto')?.value||0)||0;
  const conpag=document.getElementById('nf-conpag')?.value||'';
  const transp=document.getElementById('nf-transp')?.value||'';
  const vend=document.getElementById('nf-vend')?.value||'';
  const remito=document.getElementById('nf-remito')?.value||'';
  // El número lo asigna el server (autoritativo). No mandamos fac_nro.
  const facData={
    fac_fec:fecha,fac_cli:cliCod,
    fac_empresa:empresa,fac_ctip:prefijo,fac_tiva:tiva,fac_moneda:moneda,
    fac_sub:tot.subtotal||0,fac_iva:esA?(tot.iva||0):0,
    fac_total:tot.totalReal||0,fac_saldo:tot.totalReal||0,fac_percib:tot.totalPercep||0,
    // Cotización usada al emitir: sin esto no se puede reconstruir después cómo
    // se llegó al importe declarado (la tabla monedas guarda la ACTUAL).
    fac_cotiz:tot.cotiz||1,
    // NC/ND por leyenda: sin ítems, con el detalle en texto y los importes a mano
    fac_leyenda: tot.esCheque ? nfChequeLeyenda()
               : (tot.esLeyenda ? (document.getElementById('nf-leyenda')?.value||'').trim() : null),
    fac_ley_neto: tot.esLeyenda ? (tot.neto||0) : 0,
    fac_ley_exento: tot.esLeyenda ? (tot.exento||0) : 0,
    fac_ley_alic: tot.esLeyenda ? (tot.alic||0) : 0,
    // Saldo CONTABLE vivo, en pesos. Baja en PROPORCIÓN a lo que se cobre del
    // real: si paga la mitad del real, se cancela la mitad del contable.
    // Sólo los comprobantes que BAJAN DEPÓSITO tienen parte contable
    fac_saldo_afip: (nfCtipActual()?.tab_fact) ? (tot.totalAfip||0) : 0,
    fac_neto_afip:tot.netoAfip||0, fac_iva_afip:esA?(tot.ivaAfip||0):0, fac_percep_afip:tot.percepAfip||0, fac_total_afip:tot.totalAfip||0,
    fac_percep_det:NF_PERCEP.map(p=>({cod:p.cod,detalle:p.detalle,pct:p.pct,importe:p.importe})),
    fac_transp:transp,fac_remito:remito,fac_conpag:conpag,fac_monpor:dto,
    // Factura de Borrador: tipo y número del borrador del que salieron los ítems
    fac_borrador:(typeof NF_BORRADOR!=='undefined'&&NF_BORRADOR)?NF_BORRADOR:null,
    fac_vend:vend,
    fac_tab_stk:!!ct.tab_stk, fac_tab_fact:!!ct.tab_fact,
    fac_afip_st:'pendiente',fac_cae:null,fac_cae_vto:null
  };
  // Se graban los renglones con CANTIDAD y PRECIO, no los que tienen `ite_imp`
  // > 0: ese campo no siempre se recalcula al cambiar la cantidad (ej. ítems
  // cargados por Grupo en 0 y después completados), y se descartaban en
  // silencio. La pantalla los sumaba y el server no los recibía.
  const itemsAGrabar=FAC_ITEMS_NUEVA.filter(it=>(it.ite_can||0)>0&&(it.ite_uni||0)>0).map(it=>{
    const div=1+(it.ite_iva_porc||0)/100;
    const neto=esA?it.ite_uni/div:it.ite_uni;
    return {
      ite_art:it.ite_art||'',
      ite_desp:it.ite_desp_nro||'',
      ite_can:it.ite_can,ite_uni:it.ite_uni,
      ite_preori:it.ite_preori||0,
      ite_moneda:it.ite_moneda||'P',
      ite_cotiz:it.ite_cotiz||1,
      ite_imp:neto*(it.ite_can||1),
      ite_iva_porc:esA?(it.ite_iva_porc||21):0,
      ite_iva_imp:esA?(it.ite_uni-neto)*(it.ite_can||1):0,
      ite_impu:0,ite_costo:it.ite_uni,
      _dep_id:it._desp_id||null
    };
  });
  syncSaving();
  try {
    // número editable (si lo cambiaste); si no, el server usa ultimo_nro+1
    let numeroManual=null;
    const _numEl=document.getElementById('nf-num');
    if(_numEl){ const n=parseInt((String(_numEl.value||'').split('-').pop()||'').trim(),10); if(n>0) numeroManual=n; }
    nfGrabarEstado(true);
    // ── Parte A: pre-chequeo de stock REAL contra la base antes de grabar ──
    const chk=await apiPost('/facturas/stock-check',{ ctId:ct.id, items:itemsAGrabar });
    if(chk && chk.ok===false && chk.controla){
      const faltan=(chk.detalle||[]).filter(d=>!d.ok);
      nfGrabarEstado(false); syncErr();
      alert('⛔ Stock insuficiente — NO se grabó nada\n\n'+
        faltan.map(d=>`• ${d.art}  (desp. ${d.desp})\n   pedís ${d.pide} — disponible ${d.disponible} — faltan ${d.falta}`).join('\n')+
        '\n\nOtro usuario pudo haber facturado esa mercadería. Corregí las cantidades y volvé a intentar.');
      return;
    }
    if(chk && chk.ok===false && !chk.controla){
      nfGrabarEstado(false); syncErr();
      toast(chk.error||'No se pudo verificar el stock','err'); return;
    }
    const res=await apiPost('/facturas/guardar',{ ctId:ct.id, prefijo, tipo, empresa, numero:numeroManual, facData,
      items:itemsAGrabar, cheque: nfEsCheque() ? nfChequeDatos() : undefined });
    if(!res.ok){
      syncErr(); nfGrabarEstado(false);
      // Si el server rechaza por diferencia de totales, se muestra el detalle:
      // qué calculó la pantalla y qué calculó el server, campo por campo.
      if(Array.isArray(res.detalle) && res.detalle.length){
        console.warn('Totales distintos:', res.detalle, facData);
        alert('Los importes no coinciden con el cálculo del servidor.\n\n'
          + 'Pantalla ≠ Servidor:\n  ' + res.detalle.join('\n  ')
          + '\n\nComprobante ' + prefijo + ' ' + tipo
          + ' · moneda ' + (facData.fac_moneda||'P') + ' · cotiz ' + (facData.fac_cotiz||1)
          + ' · dto ' + (facData.fac_monpor||0) + '%'
          + (facData.fac_leyenda ? ' · por leyenda' : ''));
      } else toast(res.error||'No se pudo guardar','err');
      return;
    }
    if(res.chequeWarn) toast(res.chequeWarn,'err');
    // Aplicar el movimiento de stock a los datos en memoria (para verlo al instante)
    if(res.stockDebug){
      res.stockDebug.forEach(d=>{
        if(d.updArt){
          const a=sgvArt(d.art);
          if(a){
            if('art_stk'  in d.updArt) a.ART_STK =d.updArt.art_stk;
            if('art_stkt' in d.updArt) a.ART_STKT=d.updArt.art_stkt;
            if('art_deph' in d.updArt) a.ART_DEPH=d.updArt.art_deph;
            if('art_dept' in d.updArt) a.ART_DEPT=d.updArt.art_dept;
          }
        }
        if(d.updDep && d.dep && typeof DESPS!=='undefined' && Array.isArray(DESPS)){
          const dp=DESPS.find(x=>x.dep_id===d.dep);
          if(dp) Object.assign(dp, d.updDep);
        }
      });
      // Diagnóstico: avisar solo si algún ítem NO movió stock
      const fallidos=res.stockDebug.filter(d=>!d.ok);
      if(fallidos.length){
        console.warn('Stock no movido:',fallidos,'| Comprobante:',res.ct);
        alert('⚠️ No se movió stock en:\n\n'+fallidos.map(d=>`• ${d.art}: ${d.motivo||'?'}`).join('\n')+'\n\nComprobante: '+JSON.stringify(res.ct));
      }
    }
    const facNro=res.facNro;
    // Si los renglones vinieron de un Excel: se baja la copia con la columna FACTURA
    if(typeof nfiTrasGrabar==='function') nfiTrasGrabar(facNro);
    if(typeof nfbReset==='function') nfbReset();
    ct.ultimo_nro=res.nuevoUltimo; ct.bloqueado=false; ct.bloqueado_por=null;
    _nfCtipBloqueadoId=null;
    await facRefrescarNro(facNro);
    FAC_MODO=null; FAC_ITEMS_NUEVA=[];
    // Cerrar modal y volver a la grilla
    const ovNf=document.getElementById('ov-nf');
    if(ovNf) ovNf.classList.remove('open');
    renderFac();
    syncOk();
    toast(`✓ Factura ${facNro} guardada como borrador`,'scs');
    const idx=filtFacs().findIndex(f=>f.fac_nro===facNro);
    if(idx>=0) selFac(idx);
  } catch(e){console.error('nfGuardar:',e); syncErr(); nfGrabarEstado(false); toast('Error al guardar: '+e.message,'err');}
}

async function openTop10() {
  const ov=document.getElementById('ov-top10');
  if(!ov) return;
  const anio=new Date().getFullYear();
  document.getElementById('top10-desde').value=`${anio}-01-01`;
  document.getElementById('top10-hasta').value=`${anio}-12-31`;
  document.getElementById('top10-emp').value='';
  document.getElementById('top10-body').innerHTML='<div style="text-align:center;color:var(--t3);padding:20px">Presioná Calcular para ver los resultados</div>';
  ov.classList.add('open');
}
async function calcTop10() {
  const desde=document.getElementById('top10-desde').value;
  const hasta=document.getElementById('top10-hasta').value;
  const emp=document.getElementById('top10-emp').value;
  const body=document.getElementById('top10-body');
  body.innerHTML='<div style="text-align:center;color:var(--t3);padding:20px">⏳ Calculando...</div>';
  try {
    const facsResp=await sbGetAll('facturas','fac_nro',`fac_fec=gte.${desde}&fac_fec=lte.${hasta}`);
    let facNros=new Set(facsResp.map(f=>f.fac_nro));
    if(emp) facNros=new Set([...facNros].filter(n=>(n||'').startsWith(emp)));
    if(!facNros.size){body.innerHTML='<div style="text-align:center;color:var(--t3);padding:20px">Sin facturas en el período</div>';return;}
    const nrosArr=[...facNros];
    const allItems=[];
    for(let i=0;i<nrosArr.length;i+=200){
      const inList=nrosArr.slice(i,i+200).map(n=>n.trim()).join(',');
      const items=await sbGet('fac_items',`ite_nro=in.(${encodeURIComponent(inList)})&select=ite_art,ite_desp,ite_can,ite_imp&limit=10000`);
      allItems.push(...items);
    }
    const agg={};
    allItems.forEach(it=>{
      const cod=(it.ite_art||'').trim();
      if(!cod) return;
      if(!agg[cod]) agg[cod]={cant:0,imp:0};
      agg[cod].cant+=(it.ite_can||0);
      agg[cod].imp+=(it.ite_imp||0);
    });
    const top10=Object.entries(agg).sort((a,b)=>b[1].cant-a[1].cant).slice(0,10);
    if(!top10.length){body.innerHTML='<div style="text-align:center;color:var(--t3);padding:20px">Sin datos</div>';return;}
    body.innerHTML=`<table style="width:100%;border-collapse:collapse;font-size:13px">
      <thead><tr style="background:var(--s3)">
        <th style="padding:8px;text-align:center;font-family:var(--mono);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1)">#</th>
        <th style="padding:8px;text-align:left;font-family:var(--mono);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1)">Código</th>
        <th style="padding:8px;text-align:left;font-family:var(--mono);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1)">Descripción</th>
        <th style="padding:8px;text-align:right;font-family:var(--mono);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1)">Cantidad</th>
        <th style="padding:8px;text-align:right;font-family:var(--mono);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1)">Importe</th>
      </tr></thead>
      <tbody>${top10.map(([cod,d],i)=>{
        const art=ARTS.find(a=>a.ART_COD===cod);
        return `<tr style="border-bottom:1px solid var(--b1)">
          <td style="padding:9px 8px;text-align:center;font-family:var(--mono);color:var(--t3)">${i+1}</td>
          <td style="padding:9px 8px;font-family:var(--mono);color:var(--acc)">${esc(cod)}</td>
          <td style="padding:9px 8px">${esc(art?art.ART_DES:'—')}</td>
          <td style="padding:9px 8px;text-align:right;font-family:var(--mono);color:var(--grn)">${d.cant.toLocaleString('es-AR')}</td>
          <td style="padding:9px 8px;text-align:right;font-family:var(--mono)">$${fmt(d.imp)}</td>
        </tr>`;
      }).join('')}</tbody></table>`;
  } catch(e){console.error(e);body.innerHTML='<div style="text-align:center;color:var(--red);padding:20px">Error al calcular</div>';}
}

// ══════════ APLICACIÓN DE SALDO DE NOTAS DE CRÉDITO ══════════
async function ncAbrirAplicar(ncNro){
  let data, aplic={aplicaciones:[]};
  try {
    data = await apiGet('/nc/deudores/'+encodeURIComponent(ncNro));
    aplic = await apiGet('/nc/aplicaciones/'+encodeURIComponent(ncNro));
  }
  catch(e){ toast('No se pudieron traer los comprobantes','err'); return; }
  if(!data || !data.ok){ toast((data&&data.error)||'Error','err'); return; }
  const nc=data.nc, deudores=data.deudores||[];
  const mon=nfMonSimbolo(nc.fac_moneda);
  // La PARTE CONTABLE sólo se muestra si LOS DOS comprobantes bajan depósito.
  // No va atada a la proporción: se puede cancelar todo lo contable y dejar un
  // resto de lo real, o al revés, así que el importe es editable.
  const ncAfip = Number(nc.fac_saldo_afip)||0;
  // Las columnas contables se muestran si LA NC tiene saldo contable, aunque
  // ningún comprobante lo tenga: en esas filas sale un guión, y así se entiende
  // por qué no se puede aplicar (antes la columna desaparecía y parecía un
  // error, cuando en realidad la factura ya tenía el contable cancelado).
  const hayCont = !!nc.fac_tab_fact && ncAfip>0;
  // Anchos fijos: con `1fr` el número se partía en dos líneas y las columnas de
  // la derecha quedaban afuera. Los campos donde se carga el importe llevan el
  // doble de espacio que el resto, que es donde se mira.
  const gridNC = hayCont
    ? '30px 118px 74px 96px 96px 104px 142px 142px'
    : '30px 118px 74px 104px 104px 142px';
  const filas = deudores.length ? deudores.map((c,i)=>{
    const sug=Math.min(Number(nc.fac_saldo)||0, Number(c.fac_saldo)||0);
    const cAfip=Number(c.fac_saldo_afip)||0;
    const contFila = hayCont && c.fac_tab_fact && cAfip>0;
    // Se propone la proporción, pero se puede cambiar
    const sugAfip = contFila && (Number(nc.fac_saldo)||0)>0
      ? Math.min(ncAfip, cAfip, Math.round(ncAfip*(sug/(Number(nc.fac_saldo)||1))*100)/100)
      : 0;
    const fec=c.fac_fec?c.fac_fec.substring(0,10).split('-').reverse().join('/'):'—';
    // Los importes arrancan en CERO, como en recibos: hacer clic en la fila
    // propone lo que se puede aplicar, y recién el botón lo aplica. Así no
    // queda un número cargado que parece aplicado sin estarlo.
    return `<div id="ncrow-${i}" onclick="ncMarcarFila(${i})" title="Clic para marcar este comprobante" style="display:grid;grid-template-columns:${gridNC};gap:8px;align-items:center;padding:7px 8px;border-bottom:1px solid var(--b1);font-size:12px;cursor:pointer">
      <input type="checkbox" id="ncsel-${i}" onclick="event.stopPropagation();ncMarcarFila(${i},this.checked)" style="accent-color:var(--acc);cursor:pointer">
      <span style="font-family:var(--mono);color:var(--acc);white-space:nowrap;font-size:11px">${esc(c.fac_nro)}</span>
      <span style="color:var(--t3);font-size:11px;white-space:nowrap">${fec}</span>
      <span style="text-align:right;color:var(--t2);white-space:nowrap;font-family:var(--mono);font-size:11px">${mon} ${fmtN(c.fac_total,2)}</span>
      <span style="text-align:right;color:var(--red);white-space:nowrap;font-family:var(--mono);font-size:11px">${mon} ${fmtN(c.fac_saldo,2)}</span>
      ${hayCont?`<span style="text-align:right;color:#c4b5fd;font-family:var(--mono);white-space:nowrap;font-size:11px">${contFila?'$ '+fmtN(cAfip,2):'—'}</span>`:''}
      <input id="ncimp-${i}" class="finp" type="text" value="0,00" disabled
             data-sug="${sug}" data-sugafip="${sugAfip}" data-fila="${i}" data-comp="${esc(c.fac_nro)}" data-cafip="${cAfip}"
             onclick="event.stopPropagation();this.select()" onchange="ncImpInput(${i},${cAfip})"
             style="width:100%;text-align:right;font-size:12px;font-family:var(--mono)">
      ${hayCont?(contFila
        ?`<input id="ncafip-${i}" class="finp" type="text" value="0,00" disabled title="Contable a aplicar"
                 onclick="event.stopPropagation();this.select()" onchange="this.dataset.manual='1';ncRecalcTotales()"
                 style="width:100%;text-align:right;font-size:12px;font-family:var(--mono);background:#3b2a5c;color:#e9d5ff;border-color:#6d28d9">`
        :'<span style="text-align:right;color:var(--t3)">—</span>'):''}
    </div>`;
  }).join('') : '<div style="padding:20px;text-align:center;color:var(--t3);font-size:12px">No hay comprobantes deudores (misma empresa, moneda y condición) con saldo pendiente.</div>';

  const aps=aplic&&aplic.aplicaciones||[];
  const _puedeCanc = (typeof puedeh==='function') ? puedeh('fac','modif') : false;
  const bloqueAplic = aps.length ? `
    <div style="display:flex;justify-content:space-between;align-items:center;margin:14px 0 4px">
      <span style="font-size:11px;color:var(--t3);text-transform:uppercase;letter-spacing:1px">Aplicaciones realizadas (${aps.length})</span>
      ${_puedeCanc ? `<button class="btn dng" style="padding:2px 10px;font-size:11px" onclick="ncCancelarTodas('${ncNro}')">✕ Cancelar todas</button>` : ''}
    </div>
    <div style="border:1px solid var(--b1);border-radius:6px;overflow:hidden">
      ${aps.map(a=>{
        const fec=a.fecha?String(a.fecha).substring(0,10).split('-').reverse().join('/'):'—';
        return `<div style="display:grid;grid-template-columns:1fr 90px 90px 90px;gap:8px;align-items:center;padding:6px 8px;border-bottom:1px solid var(--b1);font-size:12px">
          <span style="font-family:var(--mono)">${esc(a.comp_nro)}</span>
          <span style="color:var(--t3);font-size:11px">${fec}</span>
          <span style="text-align:right;color:var(--grn)">${mon} ${fmtN(a.importe,2)}</span>
          <span style="text-align:right">${_puedeCanc ? `<button class="btn dng" style="padding:2px 8px;font-size:11px" onclick="ncCancelarAplic(${a.id},'${ncNro}')">Cancelar</button>` : ''}</span>
        </div>`;
      }).join('')}
    </div>` : '';

  let ov=document.getElementById('ov-ncap');
  if(!ov){ ov=document.createElement('div'); ov.id='ov-ncap'; ov.className='ov'; document.body.appendChild(ov); }
  ov.innerHTML=`<div class="modal" style="max-width:${hayCont?'1020px':'680px'};width:96%">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <strong style="font-size:14px">📌 Aplicar saldo · NC ${esc(ncNro)}</strong>
      <button class="btn" onclick="document.getElementById('ov-ncap').classList.remove('open')" style="padding:3px 9px">✕</button>
    </div>
    <div style="font-size:12px;color:var(--t2);margin-bottom:10px">
      Saldo disponible de la NC: <strong style="color:var(--grn)">${mon} ${fmtN(nc.fac_saldo,2)}</strong>
      &nbsp;·&nbsp; Empresa <strong>${esc(nc.fac_empresa||'')}</strong> &nbsp;·&nbsp; Moneda <strong>${nc.fac_moneda==='P'?'Pesos':nc.fac_moneda}</strong>
    </div>
    ${(Number(nc.fac_saldo)||0)>0 ? `
    <div style="display:grid;grid-template-columns:${gridNC};gap:8px;padding:5px 8px;font-size:10px;color:var(--t3);text-transform:uppercase;border-bottom:1px solid var(--b1);letter-spacing:1px">
      <span><input type="checkbox" id="ncsel-todos" onclick="ncMarcarTodos(this.checked)" title="Marcar todos" style="accent-color:var(--acc);cursor:pointer"></span><span>Comprobante</span><span>Fecha</span><span style="text-align:right">Total</span><span style="text-align:right">Saldo</span>${hayCont?'<span style="text-align:right;color:#c4b5fd">Saldo cont.</span>':''}<span style="text-align:right">Importe a aplicar</span>${hayCont?'<span style="text-align:right;color:#c4b5fd">Aplica cont.</span>':''}
    </div>
    <div style="max-height:280px;overflow:auto">${filas}</div>
    ${hayCont && !deudores.some(c=>c.fac_tab_fact && (Number(c.fac_saldo_afip)||0)>0)
      ? `<div style="margin:8px 0;padding:7px 10px;background:var(--s2);border-left:3px solid #6d28d9;border-radius:4px;font-size:11px;color:var(--t2)">
           La NC tiene $ ${fmtN(ncAfip,2)} de saldo contable, pero ninguno de estos comprobantes tiene parte contable pendiente: ya fue cancelada.
         </div>` : ''}
    <div id="nc-pie" style="display:grid;grid-template-columns:${gridNC};gap:8px;padding:8px;background:var(--s2);border-top:2px solid var(--acc);font-size:12px;font-family:var(--mono);font-weight:600">
      <span></span><span style="font-family:inherit">Total a aplicar</span><span></span><span></span><span></span>
      ${hayCont?'<span></span>':''}
      <span id="nc-tot-imp" style="text-align:right">0,00</span>
      ${hayCont?'<span id="nc-tot-afip" style="text-align:right;color:#c4b5fd">0,00</span>':''}
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
      <button class="btn" onclick="closeOv('ov-ncap')">Cancelar</button>
      <button class="btn pri" onclick="ncAplicarMarcados('${ncNro}')">✓ Aceptar</button>
    </div>` : `<div style="padding:10px;text-align:center;color:var(--t3);font-size:12px;background:var(--s2);border-radius:6px">NC totalmente aplicada (sin saldo). Podés cancelar aplicaciones abajo para liberar saldo.</div>`}
    ${bloqueAplic}
  </div>`;
  ov.classList.add('open');
}

async function ncCancelarAplic(id, ncNro){
  if(!confirm('¿Cancelar esta aplicación? El importe vuelve al saldo de la NC y del comprobante.')) return;
  let res;
  try { res=await apiPost('/nc/cancelar-aplic',{ id }); }
  catch(e){ toast('Error al cancelar','err'); return; }
  if(!res || !res.ok){ toast((res&&res.error)||'No se pudo cancelar','err'); return; }
  toast('Aplicación cancelada','scs');
  const upd=(nro,saldo)=>{ if(saldo!=null){ const f=FACS.find(x=>x.fac_nro===nro); if(f) f.fac_saldo=saldo; } };
  upd(res.nc_nro,res.ncSaldo); upd(res.comp_nro,res.compSaldo);
  ncAbrirAplicar(ncNro);
  const f=FACS.find(x=>x.fac_nro===ncNro); if(f) renderFacDetalle(f);
}

async function ncCancelarTodas(ncNro){
  if(!confirm('¿Cancelar TODAS las aplicaciones de esta NC?\nLos importes vuelven al saldo de la NC y de cada comprobante.')) return;
  let res;
  try { res=await apiPost('/nc/cancelar-todas',{ nc_nro:ncNro }); }
  catch(e){ toast('Error al cancelar','err'); return; }
  if(!res || !res.ok){ toast((res&&res.error)||'No se pudo cancelar','err'); return; }
  toast('Aplicaciones canceladas','scs');
  const f=FACS.find(x=>x.fac_nro===ncNro); if(f && res.ncSaldo!=null) f.fac_saldo=res.ncSaldo;
  (res.comps||[]).forEach(c=>{ const cf=FACS.find(x=>x.fac_nro===c.comp_nro); if(cf) cf.fac_saldo=c.saldo; });
  ncAbrirAplicar(ncNro);
  if(f) renderFacDetalle(f);
}

// ── SELECCIÓN DE COMPROBANTES ────────────────────────────
// Se marcan los que se quieren cancelar, se revisan los importes y recién
// Aceptar los aplica todos juntos. Antes cada fila tenía su propio botón, que
// aplicaba al instante y no dejaba ver el conjunto.
function ncMarcarFila(i, estado){
  const chk=document.getElementById('ncsel-'+i); if(!chk) return;
  if(estado===undefined) chk.checked=!chk.checked; else chk.checked=estado;
  const el=document.getElementById('ncimp-'+i);
  const ea=document.getElementById('ncafip-'+i);
  const row=document.getElementById('ncrow-'+i);
  if(chk.checked){
    if(el){ el.disabled=false; if(nfParseNum(el.value||'0')<=0) el.value=fmtN(Number(el.dataset.sug)||0,2); }
    if(ea){ ea.disabled=false; if(ea.dataset.manual!=='1' && nfParseNum(ea.value||'0')<=0)
      ea.value=fmtN(Number(el?.dataset.sugafip)||0,2); }
    if(row) row.style.background='var(--s3)';
  }else{
    if(el){ el.value='0,00'; el.disabled=true; }
    if(ea){ ea.value='0,00'; ea.disabled=true; delete ea.dataset.manual; }
    if(row) row.style.background='';
  }
  ncRecalcTotales();
}

function ncMarcarTodos(on){
  document.querySelectorAll('[id^="ncsel-"]').forEach(c=>{
    if(c.id==='ncsel-todos') return;
    const i=c.id.replace('ncsel-','');
    ncMarcarFila(Number(i), on);
  });
}

function ncRecalcTotales(){
  let t=0, ta=0;
  document.querySelectorAll('[id^="ncimp-"]').forEach(el=>{
    if(!el.disabled) t+=nfParseNum(el.value||'0');
  });
  document.querySelectorAll('[id^="ncafip-"]').forEach(el=>{
    if(!el.disabled) ta+=nfParseNum(el.value||'0');
  });
  const a=document.getElementById('nc-tot-imp'); if(a) a.textContent=fmtN(t,2);
  const b=document.getElementById('nc-tot-afip'); if(b) b.textContent=fmtN(ta,2);
}

// Aplica de una todos los comprobantes marcados, con una sola confirmación.
async function ncAplicarMarcados(ncNro){
  const marcados=[];
  document.querySelectorAll('[id^="ncimp-"]').forEach(el=>{
    if(el.disabled) return;
    const imp=nfParseNum(el.value||'0');
    if(imp<=0) return;
    const i=el.dataset.fila;
    const ea=document.getElementById('ncafip-'+i);
    marcados.push({ comp:el.dataset.comp, importe:imp,
      importe_afip: (ea && !ea.disabled) ? nfParseNum(ea.value||'0') : undefined });
  });
  if(!marcados.length){ toast('Marcá al menos un comprobante','err'); return; }

  const tot=marcados.reduce((s2,m)=>s2+m.importe,0);
  const det=marcados.map(m=>`• ${m.comp}: ${fmtN(m.importe,2)}`).join('\n');
  if(!confirm(`¿Aplicar la NC ${ncNro} a ${marcados.length} comprobante(s)?\n\n${det}\n\nTotal: ${fmtN(tot,2)}`)) return;

  let ok=0, errores=[];
  for(const m of marcados){
    try{
      const res=await apiPost('/nc/aplicar',{ nc_nro:ncNro, comp_nro:m.comp,
        importe:m.importe, importe_afip:m.importe_afip });
      if(res && res.ok){
        ok++;
        const f=FACS.find(x=>x.fac_nro===ncNro); if(f && res.ncSaldo!=null) f.fac_saldo=res.ncSaldo;
        const cf=FACS.find(x=>x.fac_nro===m.comp); if(cf && res.compSaldo!=null) cf.fac_saldo=res.compSaldo;
        if(f && res.ncSaldoAfip!=null) f.fac_saldo_afip=res.ncSaldoAfip;
        if(cf && res.compSaldoAfip!=null) cf.fac_saldo_afip=res.compSaldoAfip;
      }else errores.push(`${m.comp}: ${(res&&res.error)||'error'}`);
    }catch(e){ errores.push(`${m.comp}: ${e.message}`); }
  }
  if(errores.length) toast(`${ok} aplicada(s). Con problemas: ${errores.join(' · ')}`,'err');
  else toast(`✓ ${ok} comprobante(s) aplicado(s)`,'scs');
  ncAbrirAplicar(ncNro);
  const f=FACS.find(x=>x.fac_nro===ncNro); if(f) renderFacDetalle(f);
}

// Al cambiar el importe real, el contable lo sigue en proporción, salvo que se
// haya cargado a mano.
function ncImpInput(i, saldoAfip){
  const el=document.getElementById('ncimp-'+i);
  const ea=document.getElementById('ncafip-'+i);
  if(!el||!ea||ea.dataset.manual==='1') return;
  const sug=Number(el.dataset.sug)||0, sugAfip=Number(el.dataset.sugafip)||0;
  const imp=nfParseNum(el.value||'0');
  const v = sug>0 ? Math.min(saldoAfip||0, Math.round(sugAfip*(imp/sug)*100)/100) : 0;
  ea.value=fmtN(Math.max(0,v),2);
  ncRecalcTotales();
}


// "$" que titila en la grilla cuando la factura está en "Esperar Pago"
(function(){
  if(document.getElementById('fac-espera-css')) return;
  const st=document.createElement('style'); st.id='fac-espera-css';
  st.textContent='@keyframes facEspera{0%,49%{opacity:1}50%,100%{opacity:0}} .fac-espera{animation:facEspera 1s step-end infinite}';
  document.head.appendChild(st);
})();

// ── Se actualiza sola si otro usuario factura, anula, controla, prepara… ──
// Trae del server los comprobantes de los últimos 90 días (los que se mueven)
// y los reemplaza en la grilla, conservando el seleccionado y el scroll.
async function facActualizarRecientes(){
  if(!window._facsLoaded) return;
  const d=new Date(); d.setDate(d.getDate()-90);
  const desde=d.toISOString().substring(0,10);
  const rows=[];
  for(let off=0; ; off+=1000){
    const r=await sbGet('facturas',`fac_fec=gte.${desde}&order=fac_fec.asc&limit=1000&offset=${off}`);
    rows.push(...(r||[])); if(!r || r.length<1000) break;
  }
  const lista=filtFacs(), selNro=(facSelIdx!==null && lista[facSelIdx]) ? lista[facSelIdx].fac_nro : null;
  const body=document.getElementById('fac-body'), top=body?body.scrollTop:0;
  FACS=(FACS||[]).filter(f=>(f.fac_fec||'')<desde).concat(rows);
  FACS.sort((a,b)=>(b.fac_fec||'').localeCompare(a.fac_fec||''));
  if(selNro){ const i=filtFacs().findIndex(f=>f.fac_nro===selNro); facSelIdx = i>=0 ? i : null; }
  renderFac();
  if(body) body.scrollTop=top;
}
sgvVigilar('page-fac', { segs:['facturas','nc','recibos','acuenta','afip'], actualizar: facActualizarRecientes });


// ── LISTA DE PRECIOS ACTUAL / ANTERIOR (Ricardo, Dic 2026) ──
// La llave al lado del descuento decide de qué lista sale el precio de los
// ítems: Actual (por defecto, ART_PRE) o Anterior (ART_PRE_ANT). Al cambiarla
// se recalculan los ítems ya cargados. Si un artículo no tiene lista anterior
// se usa la actual y se avisa.
let _nfLista='A';
function nfPrecioLista(a){
  if(_nfLista==='N'){
    if(a && a.ART_PRE_ANT!=null) return Number(a.ART_PRE_ANT)||0;
    (window._nfSinAnt=window._nfSinAnt||new Set()).add(a?.ART_COD);
  }
  return Number(a?.ART_PRE)||0;
}
function nfSetLista(l){
  _nfLista = l==='N' ? 'N' : 'A';
  document.querySelectorAll('#nf-lista button').forEach(b=>{
    const on=b.dataset.l===_nfLista;
    b.style.background=on?(_nfLista==='N'?'#d97706':'var(--acc)'):'var(--s2)'; b.style.color=on?'#fff':'var(--t2)';
  });
  window._nfSinAnt=new Set();
  if(FAC_ITEMS_NUEVA.some(it=>it.ite_art)) nfRecalcularItems();
  const sin=[...(window._nfSinAnt||[])].filter(Boolean);
  if(_nfLista==='N' && sin.length) toast(`Sin lista anterior (va con la actual): ${sin.slice(0,6).join(', ')}${sin.length>6?'…':''}`,'err');
  else toast(_nfLista==='N'?'Precios de la LISTA ANTERIOR':'Precios de la lista actual','scs');
}
