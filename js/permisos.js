// ═══════════════════════════════════════════════════════════
// PERMISOS — Control de acceso por nivel de usuario
// ═══════════════════════════════════════════════════════════

let _permisos = [];

let _nivelReal = null;  // nivel autoritativo leído del server (no falseable por consola)

async function loadPermisos() {
  // Permisos y nivel real, a la vez (Dic 2026)
  const [pe, me] = await Promise.all([
    sbGet('permisos', 'order=modulo.asc,accion.asc').catch(e => { console.warn('loadPermisos:', e); return []; }),
    // Nivel REAL del usuario (del token, vía server). puedeh() usa ESTE,
    // no usuarioActual.nivel, que es editable por consola.
    apiGet('/me').catch(() => null)
  ]);
  _permisos = pe || [];
  _nivelReal = (me && me.usuario) ? (me.usuario.nivel || 0) : null;
}

// Nivel efectivo: el real del server si está disponible; si no, el local (fallback).
function nivelEfectivo() {
  return (_nivelReal != null) ? _nivelReal : (usuarioActual?.nivel || 0);
}

function puedeh(modulo, accion) {
  if (!usuarioActual) return false;
  const nivel = nivelEfectivo();
  if (nivel >= 99) return true;   // superusuario por NIVEL real (no por código, que es falseable)
  // REGLA ÚNICA (Ricardo, Nov 2026): manda el GRUPO DE TRABAJO. Puede todo lo
  // que su grupo no le oculte; sin grupo, o grupo sin reglas, ve todo. Los
  // permisos por nivel ya no cuentan (salvo administración, por nivel mínimo).
  const _mr=(window.MIS_REGLAS&&window.MIS_REGLAS.menu)||[];
  if (_mr.includes(modulo)) return false;
  // MENÚ ENTERO apagado (regla 'menu:tnav-xxx'): tampoco ve los ítems que se
  // agreguen después a ese menú (Ricardo, Nov 2026: GER no debe ver Cobranzas)
  const tn=_MOD_TNAV[modulo];
  return !(tn && _mr.includes('menu:'+tn));
  const p = _permisos.find(x => x.modulo === modulo && x.accion === accion);
  if (!p) return false;
  return nivel >= (p.nivel_min || 99);
}

function _setBtn(id, visible) {
  const el = document.getElementById(id);
  if (el) el.style.display = visible ? '' : 'none';
}

function aplicarPermisos() {
  if (!usuarioActual) return;

  // ── Artículos ─────────────────────────────────────────
  _setBtn('btn-art-alta',   puedeh('art','alta'));
  _setBtn('btn-art-modif',  puedeh('art','modif'));
  _setBtn('btn-art-baja',   puedeh('art','baja'));
  _setBtn('btn-cfg-art',    puedeh('art','columnas'));

  // ── Clientes ──────────────────────────────────────────
  _setBtn('btn-cli-alta',   puedeh('cli','alta'));
  _setBtn('btn-cli-modif',  puedeh('cli','modif'));
  _setBtn('btn-cli-baja',   puedeh('cli','baja'));
  _setBtn('btn-cfg-cli',    puedeh('cli','columnas'));

  // ── Página genérica "Tablas": visible si hay permiso en alguna tabla auxiliar ──
  const _auxMods = ['marc','rubr','prov','cpag','vend','cate','grup','mone'];
  _setBtn('btn-tab-alta',  _auxMods.some(t=>puedeh(t,'alta')));
  _setBtn('btn-tab-modif', _auxMods.some(t=>puedeh(t,'modif')));
  _setBtn('btn-tab-baja',  _auxMods.some(t=>puedeh(t,'baja')));
  // (Los botones btn-<tabla>-alta/modif/baja de cada tabla se setean en el loop de MENU_DEF, más abajo.)

  // ── Facturación ───────────────────────────────────────
  _setBtn('btn-fac-alta',   puedeh('fac','alta'));
  _setBtn('btn-fac-modif',  puedeh('fac','modif'));
  _setBtn('btn-fac-baja',   puedeh('fac','baja'));

  // ── Tipos de Comprobantes ─────────────────────────────
  _setBtn('btn-ctip-alta',  puedeh('ctip','alta'));
  _setBtn('btn-ctip-modif', puedeh('ctip','modif'));
  _setBtn('btn-ctip-baja',  puedeh('ctip','baja'));

  // ── Despachos ─────────────────────────────────────────
  _setBtn('btn-desp-alta',  puedeh('desp','alta'));
  _setBtn('btn-desp-modif', puedeh('desp','modif'));
  _setBtn('btn-desp-baja',  puedeh('desp','baja'));
  _setBtn('btn-cfg-desp',   puedeh('desp','columnas'));

  // ── Cobranzas: Recibos ────────────────────────────────
  _setBtn('btn-reci-ver',   puedeh('reci','ver'));
  _setBtn('btn-reci-alta',  puedeh('reci','alta'));
  _setBtn('btn-reci-modif', puedeh('reci','modif'));
  _setBtn('btn-reci-baja',  puedeh('reci','baja'));
  _setBtn('btn-cfg-reci',   puedeh('reci','columnas'));

  // ── Cobranzas: Talonarios ─────────────────────────────
  _setBtn('btn-talo-alta',  puedeh('talo','alta'));
  _setBtn('btn-talo-modif', puedeh('talo','modif'));
  _setBtn('btn-talo-baja',  puedeh('talo','baja'));

  // ── Cobranzas: Tipo de Retenciones ────────────────────
  _setBtn('btn-rete-alta',  puedeh('rete','alta'));
  _setBtn('btn-rete-modif', puedeh('rete','modif'));
  _setBtn('btn-rete-baja',  puedeh('rete','baja'));

  // ── Cobranzas: Cartera de Valores ─────────────────────
  _setBtn('btn-cart-edit',    puedeh('cart','modif'));
  _setBtn('btn-cart-confirm', puedeh('cart','modif'));
  _setBtn('btn-cfg-cart',     puedeh('cart','columnas'));

  // ── Compras: Ordenes de Compra ────────────────────────
  _setBtn('btn-oc-ver',   puedeh('oc','ver'));
  _setBtn('btn-oc-alta',  puedeh('oc','alta'));
  _setBtn('btn-oc-modif', puedeh('oc','modif'));
  _setBtn('btn-oc-baja',  puedeh('oc','baja'));
  _setBtn('btn-cfg-oc',   puedeh('oc','columnas'));

  // ── Usuarios ──────────────────────────────────────────
  // (ddi-usua y btn-permisos se resuelven en el loop de MENU_DEF, más abajo)

  // ── Menú: cada ítem visible según su permiso 'ver' (driven by MENU_DEF) ──
  // Cada ítem del menú tiene su módulo propio. Para agregar uno nuevo,
  // sumalo a MENU_DEF (más abajo) y queda contemplado acá y en el panel.
  // Ítems con nivelMin se muestran por nivel (ej. Permisos: nivel>=88), no por módulo.
  MENU_DEF.forEach(g => {
    let algunoVisible = false;
    g.items.forEach(it => {
      const ve = (it.nivelMin != null) ? (nivelEfectivo() >= it.nivelMin) : puedeh(it.mod, 'ver');
      _setBtn(it.id, ve);
      if (ve) algunoVisible = true;
      if (it.tabla) {   // botones alta/modif/baja de la tabla → su propio módulo
        const _b = it.btn || it.mod;
        _setBtn(`btn-${_b}-alta`,  puedeh(it.mod,'alta'));
        _setBtn(`btn-${_b}-modif`, puedeh(it.mod,'modif'));
        _setBtn(`btn-${_b}-baja`,  puedeh(it.mod,'baja'));
      }
    });
    if (g.tnav) _setBtn(g.tnav, algunoVisible);  // el grupo se ve si algún ítem adentro es visible
  });
}

// ── Panel interactivo de permisos ─────────────────────────
// ═══════════════════════════════════════════════════════════
//  MENU_DEF — fuente ÚNICA del menú y los permisos (1 por ítem).
//  Para agregar un ítem nuevo al menú: sumalo acá con su id (ddi-*)
//  y su módulo. Queda contemplado en el menú Y en el panel de permisos,
//  en este mismo orden. Sin tocar nada más.
//    tabla:true → además controla los botones btn-<mod>-alta/modif/baja.
// ═══════════════════════════════════════════════════════════
const MENU_DEF = [
  { grupo:'📦 Artículos', tnav:'tnav-art', items:[
    { id:'ddi-art',     mod:'art',     label:'📋 Maestro de Artículos' },
    { id:'ddi-histart', mod:'histart', label:'📈 Historia por Artículo' },
    { id:'ddi-mstk',    mod:'mstk',    label:'🔄 Movimientos de Stock' },
    { id:'ddi-marc',    mod:'marc',    label:'🏷️ Marcas',             tabla:true },
    { id:'ddi-rubr',    mod:'rubr',    label:'📦 Rubros',              tabla:true },
    { id:'ddi-srub',    mod:'rubr',    label:'📂 Sub-Rubros',          tabla:true, btn:'srub', mismoPermiso:true },   // usa el permiso de Rubros
    { id:'ddi-gart',    mod:'rubr',    label:'🗂️ Grupos de Artículos', tabla:true, btn:'gart', mismoPermiso:true },   // ídem
    { id:'ddi-estu',    mod:'estu',    label:'🎁 Estuches',            tabla:true },
    { id:'ddi-ccos',    mod:'ccos',    label:'🏢 Centros de Costos',   tabla:true },
    { id:'ddi-prov',    mod:'prov',    label:'🏭 Proveedores',         tabla:true },
    { id:'ddi-mone',    mod:'mone',    label:'💱 Monedas',             tabla:true },
  ]},
  { grupo:'👥 Clientes', tnav:'tnav-cli', items:[
    { id:'ddi-cli',    mod:'cli',    label:'📋 Maestro de Clientes' },
    { id:'ddi-ficha',  mod:'ficha',  label:'🪪 Ficha del Cliente' },
    { id:'ddi-comcli', mod:'comcli', label:'🛒 Compras por Cliente' },
    { id:'ddi-salcont',mod:'salcont',label:'📒 Saldos Contables' },
    { id:'ddi-ctacte', mod:'ctacte', label:'📄 Cuenta Corriente' },
    { id:'ddi-comp',   mod:'comp',   label:'🧾 Composición de Saldo' },
    { id:'ddi-pib',    mod:'pib',    label:'🧾 Percepciones de IIBB' },
    { id:'ddi-cpag',   mod:'cpag',   label:'💳 Condiciones de Pago', tabla:true },
    { id:'ddi-vend',   mod:'vend',   label:'👤 Vendedores',          tabla:true },
    { id:'ddi-cate',   mod:'cate',   label:'🏷️ Categorías',          tabla:true },
    { id:'ddi-grup',   mod:'grup',   label:'📂 Grupos de Compras',    tabla:true },
    { id:'ddi-perc',   mod:'perc',   label:'🧾 Percepciones',        tabla:true },
    { id:'ddi-expr',   mod:'expr',   label:'🚚 Transportes',         tabla:true },
  ]},
  { grupo:'🛒 Compras', tnav:'tnav-cmp', items:[
    { id:'ddi-oc',   mod:'oc',   label:'📋 Ordenes de Compra' },
    { id:'ddi-desp', mod:'desp', label:'🚢 Despachos' },
    { id:'ddi-gast', mod:'gast', label:'💸 Gastos Generales' },
    { id:'ddi-watchland', mod:'watchland', label:'⌚ Watchland - CCte' },   // lo habilita "Qué ve cada grupo" (arranca apagado, 30/12/2026)
    { id:'ddi-regc', mod:'regc', label:'📒 Registro de Compras (IVA)', tabla:true },
    { id:'ddi-cret', mod:'cret', label:'🧾 Certificados de Retenciones', tabla:true },
    { id:'ddi-cgas', mod:'cgas', label:'🏷 Conceptos de Gasto', tabla:true },
  ]},
  { grupo:'🧾 Ventas', tnav:'tnav-ven', items:[
    { id:'ddi-fac',  mod:'fac',  label:'📄 Facturación' },
    { id:'ddi-vmes', mod:'vmes', label:'📅 Ventas mensuales x Artículo' },
    { id:'ddi-rcc',  mod:'rcc',  label:'📈 Resultado por Centro de Costos' },
    { id:'ddi-arm',  mod:'arm',  label:'🧩 Armá tu informe' },
    { id:'ddi-rank', mod:'rank', label:'🏆 Ranking de Artículos' },
    { id:'ddi-subd', mod:'subd', label:'📒 Subdiario de IVA' },
    { id:'ddi-subdctrl', mod:'subd', label:'✅ Subdiario de IVA (control)', mismoPermiso:true },   // usa el permiso del Subdiario
    { id:'ddi-subdcc', mod:'subdcc', label:'🏢 Subdiario de IVA por Centro de Costos' },
    { id:'ddi-saldo',mod:'saldo',label:'📊 Saldos de Clientes por Mes' },
    { id:'ddi-ctip', mod:'ctip', label:'📋 Tipos de Comprobantes' },
  ]},
  { grupo:'💼 Cobranzas', tnav:'tnav-cob', items:[
    { id:'ddi-reci',    mod:'reci',    label:'🧾 Recibos' },
    { id:'ddi-cart',    mod:'cart',    label:'💼 Cartera de Valores' },
    { id:'ddi-trf',     mod:'trf',     label:'🏦 Transferencias de Clientes' },
    { id:'ddi-sdcob',   mod:'sdcob',   label:'📗 Subdiario de Cobranzas' },
    { id:'ddi-borrcob', mod:'borrcob', label:'📄 Facturas de Terceros p/Recibos' },
    { id:'ddi-listcob', mod:'listcob', label:'📋 Listado de Cobranzas' },
    { id:'ddi-cobcc',   mod:'cobcc',   label:'🏢 Cobranzas por Centro de Costos' },
    { id:'ddi-antig',   mod:'antig',   label:'⏳ Antigüedad de Saldos' },
    { id:'ddi-com',     mod:'comi',    label:'💰 Comisiones' },
    { id:'ddi-talo',    mod:'talo',    label:'📓 Talonarios' },
    { id:'ddi-rete',    mod:'rete',    label:'🧮 Tipo de Retenciones' },
    { id:'ddi-banc',    mod:'banc',    label:'🏦 Bancos', tabla:true },
    { id:'ddi-ctab',    mod:'ctab',    label:'🏧 Cuentas Bancarias', tabla:true },
  ]},
  { grupo:'📊 Dashboard', items:[      // botón propio en la barra (no es un desplegable)
    { id:'ddi-dash', mod:'dash', label:'📊 Dashboard' },
  ]},
  { grupo:'🔧 Utilidades', tnav:'tnav-util', items:[
    // Administración: sigue por NIVEL (no la abre cualquiera aunque no tenga grupo)
    { id:'ddi-usua',   nivelMin:88,    label:'🔑 Usuarios' },
    { id:'ddi-grtr',   nivelMin:88,    label:'👥 Grupos de Trabajo', tabla:true },
    { id:'ddi-regl2',  nivelMin:88,    label:'🔒 Qué ve cada grupo' },
    { id:'ddi-emp',    nivelMin:88,    label:'🏢 Empresas' },
    { id:'ddi-casc',   nivelMin:88,    label:'📮 Casillas de correo' },
    { id:'ddi-bmail',  nivelMin:88,    label:'🔎 Buscar en mails' },
    { id:'ddi-meli',   nivelMin:99,    label:'🟡 Mercado Libre' },
    { id:'ddi-socios', mod:'socios',   label:'🤝 Cuenta de Socios' },   // lo habilita "Qué ve cada grupo" (arranca apagado)
    { id:'ddi-backup', mod:'backup',   label:'🗄️ Backup' },
    { id:'ddi-edd',    nivelMin:99,    label:'🧮 Editor de datos' },
  ]},
];


// Módulos del panel de permisos, DERIVADOS del menú (mismo orden). Solo ítems con módulo.
const MODULOS_PERM = MENU_DEF.flatMap(g =>
  g.items.filter(it => it.mod && !it.mismoPermiso).map((it, i) => ({ key:it.mod, label:it.label, grupo: i === 0 ? g.grupo : null })));

// Mapa pantalla→módulo (derivado de MENU_DEF: id 'ddi-<sub>' → mod).
const SUB_MODULO = {};
const SUB_LABEL  = {};
// módulo → menú de la barra al que pertenece
const _MOD_TNAV = {};
MENU_DEF.forEach(g => g.items.forEach(it => { if (g.tnav) _MOD_TNAV[it.mod] = g.tnav; }));
MENU_DEF.forEach(g => g.items.forEach(it => {
  const sub = it.id.replace(/^ddi-/, '');
  SUB_MODULO[sub] = it.mod;
  SUB_LABEL[sub]  = it.label;
}));

// Título de una pantalla (para la barra de título). '' si no está en el menú.
function tituloDeSub(sub){ return SUB_LABEL[sub] || ''; }

// ¿El usuario puede VER esta pantalla? Lo usa la navegación (nav.js) para no
// abrir una pantalla sin permiso, aunque se fuerce el menú. (Sin módulo → permitida.)
function accesoSubPermitido(sub){
  const mod = SUB_MODULO[sub];
  if (!mod) return true;
  return puedeh(mod, 'ver');
}
const ACCIONES_PERM = [
  { key:'ver',      label:'Ver' },
  { key:'alta',     label:'Alta' },
  { key:'modif',    label:'Modificar' },
  { key:'baja',     label:'Baja' },
  { key:'columnas', label:'⚙️ Columnas' },
];

function openPermisos() {
  if (!usuarioActual || nivelEfectivo() < 88) {
    toast('Sin acceso','err'); return;
  }
  const ov = document.getElementById('ov-permisos');
  if (!ov) return;
  renderPermisosPanel();
  ov.classList.add('open');
}

function renderPermisosPanel() {
  const body = document.getElementById('permisos-body');
  if (!body) return;
  body.innerHTML = `
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <thead>
        <tr style="background:var(--s3)">
          <th style="padding:8px 12px;text-align:left;font-family:var(--mono);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1)">Módulo</th>
          ${ACCIONES_PERM.map(a=>`<th style="padding:8px;text-align:center;font-family:var(--mono);font-size:11px;color:var(--t2);border-bottom:1px solid var(--b1)">${a.label}</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${MODULOS_PERM.map(m => `
          ${m.grupo ? `<tr><td colspan="${ACCIONES_PERM.length+1}" style="padding:10px 12px 6px;font-size:11px;
              text-transform:uppercase;letter-spacing:.5px;color:var(--acc);background:var(--s3);
              font-weight:700">${m.grupo}</td></tr>` : ''}
          <tr style="border-bottom:1px solid var(--b1)">
            <td style="padding:10px 12px;font-weight:500;color:var(--txt)">${m.label}</td>
            ${ACCIONES_PERM.map(a => {
              const p = _permisos.find(x => x.modulo === m.key && x.accion === a.key);
              const nivel = p ? p.nivel_min : 99;
              return `<td style="padding:6px;text-align:center">
                <input type="number" min="1" max="99"
                  data-modulo="${m.key}"
                  data-accion="${a.key}"
                  value="${nivel}"
                  style="width:52px;text-align:center;background:var(--s2);border:1px solid var(--b1);border-radius:4px;padding:4px;font-size:13px;font-family:var(--mono);color:var(--txt);outline:none"
                  onfocus="this.style.borderColor='var(--acc)'"
                  onblur="this.style.borderColor='var(--b1)'"
                  title="Nivel mínimo para ${a.label}">
              </td>`;
            }).join('')}
          </tr>
        `).join('')}
      </tbody>
    </table>
    <div style="margin-top:12px;font-size:12px;color:var(--t3);font-family:var(--mono)">
      💡 Nivel 1 = todos &nbsp;·&nbsp; 50 = nivel medio &nbsp;·&nbsp; 80 = admin &nbsp;·&nbsp; 88+ = administrador &nbsp;·&nbsp; 99 = solo RGRDELTA
    </div>
  `;
}

let _savingPerm = false;   // evita doble click mientras guarda

async function savePermisos() {
  if (_savingPerm) return;   // ya está guardando: ignorar clicks repetidos

  const inputs = document.querySelectorAll('#permisos-body input[data-modulo]');
  const updates = [];
  inputs.forEach(inp => {
    const modulo    = inp.dataset.modulo;
    const accion    = inp.dataset.accion;
    const nivel_min = parseInt(inp.value) || 1;
    if (modulo && accion && accion !== 'undefined') {
      updates.push({ modulo, accion, nivel_min });
    }
  });

  if (!updates.length) { toast('No hay datos para guardar','err'); return; }

  // ── Bloquear el botón y mostrar contador de segundos ──
  _savingPerm = true;
  const btn = document.getElementById('btn-save-perm');
  const txtOrig = btn ? btn.textContent : '';
  let seg = 0;
  let timer = null;
  if (btn) {
    btn.disabled = true;
    btn.style.opacity = '0.7';
    btn.style.cursor = 'wait';
    btn.textContent = '⏳ Guardando… 0s';
    timer = setInterval(() => { seg++; btn.textContent = '⏳ Guardando… ' + seg + 's'; }, 1000);
  }
  const restaurar = () => {
    if (timer) clearInterval(timer);
    if (btn) {
      btn.disabled = false;
      btn.style.opacity = '';
      btn.style.cursor = '';
      btn.textContent = txtOrig || '💾 Guardar Permisos';
    }
    _savingPerm = false;
  };

  try {
    const res = await apiPost('/permisos', { updates });
    if (res.permisos) _permisos = res.permisos;   // refrescar con lo que devolvió el server
    restaurar();
    document.getElementById('ov-permisos').classList.remove('open');
    toast('Permisos guardados', 'scs');
    aplicarPermisos();
  } catch(e) {
    console.error('savePermisos:', e);
    restaurar();
    toast('Error al guardar permisos: '+e.message, 'err');
  }
}
