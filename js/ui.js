// HELPERS
// ═══════════════════════════════════════════════════════════
function closeOv(id){document.getElementById(id).classList.remove('open');}
function confirm2(tit,msg,cb){
  document.getElementById('conf-tit').textContent=tit;
  document.getElementById('conf-msg').textContent=msg;
  document.getElementById('conf-ok').onclick=()=>{closeOv('ov-conf');cb();};
  document.getElementById('ov-conf').classList.add('open');
}
function togBtn(btnId,hidId){
  const on=document.getElementById(btnId).classList.toggle('on');
  document.getElementById(hidId).value=on?'1':'0';
}
function setTog(btnId,hidId,on){
  document.getElementById(btnId).classList.toggle('on',on);
  document.getElementById(hidId).value=on?'1':'0';
}
function setMtag(id,txt,cls){const el=document.getElementById(id);el.textContent=txt;el.className='mtag '+cls;}
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function fmt(n){return Number(n||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});}
// Los ERRORES van como aviso grande en el centro con botón Continuar: el cartelito
// de abajo no se llegaba a ver (Ricardo, Dic 2026). Los de "grabado" siguen abajo.
let _toastErrAbierto = '';
function toast(msg,type='scs'){
  if(type==='err'){
    if(_toastErrAbierto===String(msg)) return;          // el mismo aviso ya está en pantalla
    _toastErrAbierto=String(msg);
    setTimeout(()=>sgvAviso({ texto:msg, tipo:'err', boton:'Continuar', alCerrar:()=>{ _toastErrAbierto=''; } }),0);
    return;
  }
  const el=document.getElementById('toast');
  el.className='toast '+type;
  document.getElementById('toast-msg').textContent=msg;
  el.classList.add('show');
  setTimeout(()=>el.classList.remove('show'),2800);
}
// openPrint vive ahora en js/sgvprint.js: delega en sgvPrint() y así los
// listados de artículos y clientes heredan el estándar de impresión
// (renglón de 18px, escalado al ancho de la hoja, cebra, títulos por hoja).
// La versión vieja estaba acá y, al cargarse ui.js DESPUÉS de sgvprint.js,
// la pisaba. No volver a definirla en este archivo.

// ── CAMPOS FECHA CON MÁSCARA ───────────────────────────────────────
// REGLA (Ricardo, Oct 2026): la fecha se ve y se escribe dd/mm/aa, COMO EN DOS.
//   · 161026 → 16/10/26 (las barras las pone el formato).
//   · Lo que se escribe PISA desde el día y lo que no se escribe QUEDA:
//     parado en 16/10/26, "14" + Enter → 14/10/26; "1411" + Enter → 14/11/26.
//   · Campo vacío: lo que no se escribe sale de HOY.
//   · ENTER acepta y pasa al campo siguiente, igual que TAB.
//   · Retroceso borra lo último tipeado; Supr deja la fecha vacía; Esc
//     descarta lo tipeado. Fecha inexistente (31/02) se rechaza y vuelve.
//   · Años 70-99 → 19xx; el resto → 20xx.
//   · El 📅 va ADENTRO del recuadro, a la derecha, y el campo es angosto
//     (del ancho de dd/mm/aa): así no corre las grillas ni desalinea títulos.
//   · TODO campo type=date se convierte SOLO, incluidos los que se arman al
//     abrir una ventana (cheques, filtros, modales): no hace falta llamarlo.
//
// POR QUÉ NO SE USA `type=date`: se intentó capturarle las teclas y NO
// funcionó (el campo nativo maneja sus segmentos por su cuenta). La solución
// es un campo de TEXTO con máscara más el calendario.
//
// CÓMO NO ROMPE LO QUE YA ESTÁ: al campo convertido se le redefine `value`,
// así que todo el código que hace `el.value` sigue recibiendo y aceptando
// 'AAAA-MM-DD' como antes. Lo único que cambia es lo que se ve.
//
// El teclado se escucha en CAPTURA para correr ANTES que los onkeydown de
// cada pantalla (Enter = consultar): así la fecha ya está aceptada.
function sgvFecha(el){
  if(!el || el._mask || el.dataset.sgvCal) return el;
  const P=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
  const ver=t=>P.set.call(el,t), leer=()=>P.get.call(el);
  const iso2d=v=>{const p=String(v||'').split('-');return p.length===3?p[2]+p[1]+p[0].slice(2):'';};
  const vis=d=>d.replace(/^(\d{2})(\d{2})(\d{2})$/,'$1/$2/$3');
  const hoy=()=>{const h=new Date();return String(h.getDate()).padStart(2,'0')+String(h.getMonth()+1).padStart(2,'0')+String(h.getFullYear()).slice(2);};
  const aa4=a=>(+a>=70?'19':'20')+a;
  const ok=d=>{const dd=+d.slice(0,2),mm=+d.slice(2,4),aa=+aa4(d.slice(4,6)),f=new Date(aa,mm-1,dd);
    return f.getFullYear()===aa&&f.getMonth()===mm-1&&f.getDate()===dd;};
  const base=()=>iso2d(el._iso)||hoy();
  // Muestra lo tipeado encima de la fecha que había, con el cursor detrás
  const pintar=()=>{const n=el._buf.length;ver(vis(el._buf+base().slice(n)));
    const p=n+(n>=2)+(n>=4);el.setSelectionRange(p,p);};
  const confirmar=()=>{
    if(!el._buf) return true;
    const d=el._buf+base().slice(el._buf.length); el._buf='';
    if(!ok(d)){ ver(vis(iso2d(el._iso))); if(typeof toast==='function') toast('Fecha inválida','err'); return false; }
    const iso=aa4(d.slice(4,6))+'-'+d.slice(2,4)+'-'+d.slice(0,2), cambio=iso!==el._iso;
    el.value=iso; if(cambio) el.dispatchEvent(new Event('change',{bubbles:true}));
    return true;
  };
  // Enter = Tab: pasa al siguiente campo de la misma ventana o pantalla
  const siguiente=()=>{
    const raiz=el.closest('.ov.open')||el.closest('[id^=page-]')||document;
    const l=[...raiz.querySelectorAll('input,select,textarea,button,[tabindex]')]
      .filter(x=>!x.disabled&&x.tabIndex>=0&&x.offsetParent!==null&&x.getBoundingClientRect().width>0);
    const s=l[l.indexOf(el)+1]; s?s.focus():el.blur();
  };

  el._mask=true; el._iso=el.value||''; el._buf='';
  el.type='text'; el.placeholder='dd/mm/aa'; el.autocomplete='off';
  // `value` sigue hablando en AAAA-MM-DD hacia afuera
  Object.defineProperty(el,'value',{configurable:true,get(){return el._iso;},
    set(v){el._iso=v||'';el.setAttribute('value',el._iso);ver(vis(iso2d(el._iso)));}});
  ver(vis(iso2d(el._iso)));

  el.addEventListener('keydown',e=>{
    if(/^\d$/.test(e.key)&&!e.ctrlKey&&!e.altKey){
      e.preventDefault(); if(el._buf.length>=6) el._buf='';
      el._buf+=e.key; pintar(); if(el._buf.length===6) confirmar(); return;
    }
    if(e.key==='Backspace'){ e.preventDefault(); el._buf=el._buf.slice(0,-1);
      el._buf?pintar():ver(vis(iso2d(el._iso))); return; }
    if(e.key==='Delete'){ e.preventDefault(); el._buf=''; el.value='';
      el.dispatchEvent(new Event('change',{bubbles:true})); return; }
    // data-sgv-enter="queda": buscadores "ir a fecha" — el Enter NO pasa al campo
    // siguiente, que es el 1er renglón de la grilla y la hacía saltar arriba (Ricardo, 31/12/2026)
    if(e.key==='Enter'){ e.preventDefault(); e.stopPropagation(); if(confirmar() && el.dataset.sgvEnter!=='queda') siguiente(); return; }
    if(e.key==='Tab'){ confirmar(); return; }
    if(e.key==='Escape'&&el._buf){ el._buf=''; ver(vis(iso2d(el._iso))); e.stopPropagation(); return; }
    if(e.key.length===1&&!e.ctrlKey&&!e.metaKey) e.preventDefault();   // sólo dígitos
  },true);
  // Pegar: acepta 161026 o 16/10/2026
  el.addEventListener('input',()=>{ let d=leer().replace(/\D/g,''); if(d.length===8) d=d.slice(0,4)+d.slice(6);
    el._buf=d.slice(0,6); el._buf.length===6?confirmar():pintar(); });
  el.addEventListener('focus',()=>{ el._buf=''; setTimeout(()=>el.setSelectionRange(0,0),0); });
  el.addEventListener('blur',()=>confirmar());

  // Fecha angosta con el calendario ADENTRO del recuadro
  const caja=document.createElement('span');
  caja.style.cssText='position:relative;display:inline-flex;align-items:center;justify-self:start;align-self:center;flex:none;max-width:100%';
  if(el.parentNode){ el.parentNode.insertBefore(caja,el); caja.appendChild(el); }
  el.style.boxSizing='border-box'; el.style.width='calc(8ch + 34px)'; el.style.paddingRight='24px';
  const btn=document.createElement('button'); btn.type='button'; btn.textContent='📅'; btn.tabIndex=-1;
  btn.title='Elegir del calendario';
  btn.style.cssText='position:absolute;right:3px;top:50%;transform:translateY(-50%);border:none;background:none;cursor:pointer;font-size:13px;padding:0;line-height:1';
  // El calendario oculto se marca para que NO se convierta él también
  const oc=document.createElement('input'); oc.type='date'; oc.dataset.sgvCal='1'; oc.tabIndex=-1;
  oc.style.cssText='position:absolute;left:0;bottom:0;opacity:0;width:0;height:0;pointer-events:none';
  oc.addEventListener('change',()=>{ if(!oc.value) return; el.value=oc.value; el.dispatchEvent(new Event('change',{bubbles:true})); });
  btn.onclick=()=>{ oc.value=el._iso||''; oc.showPicker?oc.showPicker():oc.click(); };
  caja.appendChild(btn); caja.appendChild(oc);
  return el;
}

// Convierte los campos fecha de una pantalla (o de todo el documento).
// Ya no hace falta llamarlo: se queda por compatibilidad.
function sgvFechas(sel){
  const raiz = sel ? document.querySelector(sel) : document;
  if(!raiz) return 0;
  const l = raiz.querySelectorAll('input[type=date]:not([data-sgv-cal])');
  l.forEach(sgvFecha);
  return l.length;
}

// Conversión AUTOMÁTICA de todo campo fecha, también los que se crean después
(function(){
  const arrancar=()=>{
    sgvFechas();
    if('MutationObserver' in window)
      new MutationObserver(()=>sgvFechas()).observe(document.body,{childList:true,subtree:true});
  };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', arrancar);
  else arrancar();
})();

document.addEventListener('keydown',e=>{
  if(e.key==='Escape')document.querySelectorAll('.ov.open').forEach(o=>o.classList.remove('open'));
  if(e.key==='F2'){document.getElementById('page-art').classList.contains('active')?aAlta():cAlta();}
  if(e.key==='F4'&&artSelIdx!==null&&document.getElementById('page-art').classList.contains('active'))aModif();
  if(e.key==='F4'&&cliSelIdx!==null&&document.getElementById('page-cli').classList.contains('active'))cModif();
});


// ── AVISO GRANDE ───────────────────────────────────────────────────
// Para lo que el usuario NO puede pasar por alto (registro tomado por otro,
// validaciones que frenan una operación). El toast de abajo es chico y se va
// solo; esto queda hasta que se cierra (Ricardo, Sep 2026).
//   sgvAviso({titulo, texto, tipo:'err'|'adv'|'ok', accion:{texto, fn}})
function sgvAviso(op){
  const o = typeof op === 'string' ? { texto: op } : (op || {});
  const col = o.tipo==='ok' ? '#1D9E75' : (o.tipo==='adv' ? '#EF9F27' : '#E24B4A');
  const ico = o.tipo==='ok' ? '✓' : (o.tipo==='adv' ? '⚠' : '⛔');
  const ov = document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;'
    +'justify-content:center;z-index:10000;padding:20px';
  ov.innerHTML=`<div style="background:var(--s1,#fff);border-radius:14px;max-width:520px;width:100%;
      box-shadow:0 12px 40px rgba(0,0,0,.35);overflow:hidden">
    <div style="background:${col};color:#fff;padding:14px 20px;display:flex;align-items:center;gap:10px">
      <span style="font-size:22px">${ico}</span>
      <span style="font-size:17px;font-weight:600">${esc(o.titulo||'Atención')}</span>
    </div>
    <div style="padding:18px 20px;font-size:15px;line-height:1.6;color:var(--txt,#1b2a36);white-space:pre-wrap">${esc(o.texto||'')}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;padding:0 20px 18px">
      ${o.accion?`<button class="btn" id="sgvav-ac" style="padding:7px 16px;font-size:14px">${esc(o.accion.texto||'Aceptar')}</button>`:''}
      <button class="btn pri" id="sgvav-ok" style="padding:7px 20px;font-size:14px">${esc(o.boton||'Entendido')}</button>
    </div>
  </div>`;
  document.body.appendChild(ov);
  const cerrar=()=>{ if(ov.parentNode) document.body.removeChild(ov); document.removeEventListener('keydown',esc2);
    if(typeof o.alCerrar==='function') try{ o.alCerrar(); }catch(e){ console.error(e); } };
  const esc2=e=>{ if(e.key==='Escape'||e.key==='Enter'){ e.preventDefault(); cerrar(); } };
  setTimeout(()=>document.addEventListener('keydown',esc2),0);   // el Enter que lo abrió no lo cierra
  ov.querySelector('#sgvav-ok').onclick=cerrar;
  const ac=ov.querySelector('#sgvav-ac');
  if(ac) ac.onclick=()=>{ cerrar(); try{ o.accion.fn(); }catch(e){ console.error(e); } };
  setTimeout(()=>ov.querySelector('#sgvav-ok')?.focus(),30);
  return cerrar;
}

// ── LO QUE NO SE PUEDE HACER, NO SE MUESTRA ────────────────────────
// REGLA (Ricardo, Oct 2026): si el usuario no tiene permiso para algo, la
// opción NO SE LE MUESTRA. Nada de botones visibles que después avisan "no
// tenés permiso".
//
// Los botones cuyo id sigue el patrón `btn-<modulo>-<accion>` ya los esconde
// `aplicarPermisos()`. Para los que NO siguen ese patrón —Duplicar, Importar,
// Anular, Aplicar NC— alcanza con marcarlos en el HTML:
//     <button data-perm="art:alta" …>⧉ Duplicar</button>
//     <button data-perm="fac:baja" …>🚫 Anular</button>
// Acepta varios permisos separados por coma: basta con tener UNO.
function sgvPermisosVista(raiz){
  const r = raiz || document;
  r.querySelectorAll('[data-perm]').forEach(el=>{
    const pide = String(el.dataset.perm||'').split(',').map(x=>x.trim()).filter(Boolean);
    if(!pide.length) return;
    const puede = (typeof puedeh!=='function') || pide.some(p=>{
      const [mod,acc] = p.split(':');
      return mod && acc && puedeh(mod.trim(), acc.trim());
    });
    el.style.display = puede ? '' : 'none';
  });
}

// ── BLOQUEO DE EDICIÓN (maestros y tablas) ─────────────────────────
// Una sola llamada al abrir Modificar: trae el registro FRESCO del server y lo
// reserva. Si lo tiene otro usuario, avisa con cartel grande y no deja entrar.
// Se libera al confirmar o cancelar — nunca por tiempo.
const SGV_SID = (()=>{ try{ let s=sessionStorage.getItem('sgv_sid');
  if(!s){ s=Math.random().toString(36).slice(2)+Date.now().toString(36); sessionStorage.setItem('sgv_sid',s); }
  return s; }catch(_){ return Math.random().toString(36).slice(2); } })();

async function sgvEditarAbrir(tabla, cod){
  try{
    const r = await apiPost('/editar/abrir', { tabla, cod, sid: SGV_SID });
    if(r && r.ok) return r.registro;
    if(r && r.bloqueado){
      const desde = r.desde ? new Date(r.desde).toLocaleString('es-AR') : '';
      const puedeForzar = (typeof usuarioActual!=='undefined' && (usuarioActual?.nivel||0) >= 90);
      sgvAviso({ titulo:'Registro en uso',
        texto:`${r.por} está modificando este registro${desde?' desde el '+desde:''}.\n\n`
             +`Para evitar que se pisen los cambios, no se puede abrir hasta que termine.`,
        tipo:'adv',
        accion: puedeForzar ? { texto:'Desbloquear igual', fn: async ()=>{
          const f = await apiPost('/editar/forzar', { tabla, cod });
          if(f && f.ok) sgvAviso({ titulo:'Desbloqueado', texto:'Ya podés modificarlo.', tipo:'ok' });
          else sgvAviso({ titulo:'No se pudo desbloquear', texto:(f&&f.error)||'Error', tipo:'err' });
        } } : null });
      return null;
    }
    sgvAviso({ titulo:'No se pudo abrir', texto:(r&&r.error)||'Error del servidor', tipo:'err' });
    return null;
  }catch(e){
    sgvAviso({ titulo:'No se pudo abrir', texto:e.message||'Error de conexión', tipo:'err' });
    return null;
  }
}
function sgvEditarCerrar(tabla, cod){
  if(!cod) return;
  try{ apiPost('/editar/cerrar', { tabla, cod, sid: SGV_SID }); }catch(_){}
}

// ── DROPDOWN CLICK ─────────────────────────────────────────────────
function toggleDD(menuId, btn) {
  const menu = document.getElementById(menuId);
  const arrow = btn.querySelector('.dd-arrow');
  const isOpen = menu.classList.contains('open');
  // Cerrar todos
  document.querySelectorAll('.dd-menu').forEach(m=>m.classList.remove('open'));
  document.querySelectorAll('.dd-arrow').forEach(a=>a.classList.remove('open'));
  // Abrir este si estaba cerrado
  if (!isOpen) {
    menu.classList.add('open');
    if(arrow) arrow.classList.add('open');
  }
}
// Click fuera cierra los dropdowns
document.addEventListener('click', function(e) {
  if (!e.target.closest('.dd-wrap')) {
    document.querySelectorAll('.dd-menu').forEach(m=>m.classList.remove('open'));
    document.querySelectorAll('.dd-arrow').forEach(a=>a.classList.remove('open'));
  }
});

document.addEventListener('DOMContentLoaded', function(){
  const lp = document.getElementById('l-pass');
  if(lp) lp.addEventListener('keydown', e=>{ if(e.key==='Enter') doLogin(); });
  const lu = document.getElementById('l-user');
  if(lu) lu.addEventListener('keydown', e=>{ if(e.key==='Enter') document.getElementById('l-pass').focus(); });
});

// ── Limpiar buscador ──────────────────────────────────────
function clrSrch(inputId, renderFn) {
  const el = document.getElementById(inputId);
  if (el) { el.value = ''; el.focus(); }
  if (typeof renderFn === 'function') renderFn();
  // Ocultar botón X
  const clr = document.getElementById(inputId + '-clr');
  if (clr) clr.style.display = 'none';
}

// Mostrar/ocultar botón X según contenido del input
document.addEventListener('input', function(e) {
  if (e.target.classList.contains('srch')) {
    const clr = document.getElementById(e.target.id + '-clr');
    if (clr) clr.style.display = e.target.value ? 'flex' : 'none';
  }
});

// ── SIN AUTOCOMPLETADO DEL NAVEGADOR ─────────────────────
// Chrome guarda lo que se escribe en los campos y después lo ofrece en un
// globo. En un sistema de gestión eso confunde: al buscar un cliente aparecen
// los últimos escritos, que no tienen nada que ver con lo que se está haciendo.
// Se apaga en TODOS los campos, incluidos los que se crean después (grillas,
// modales, filtros que se arman al vuelo).
(function(){
  function apagarAutocomplete(){
    document.querySelectorAll('input:not([type=checkbox]):not([type=radio]),textarea')
      .forEach(i=>{ if(i.getAttribute('autocomplete')!=='off') i.setAttribute('autocomplete','off'); });
  }
  const arrancar=()=>{
    apagarAutocomplete();
    if('MutationObserver' in window){
      new MutationObserver(apagarAutocomplete).observe(document.body,{childList:true,subtree:true});
    }
  };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', arrancar);
  else arrancar();
})();

// ── EXPORTAR A EXCEL ─────────────────────────────────────
function exportToXls(titulo, headers, rows) {
  const sep = '\t';
  const nl  = '\r\n';
  let csv = headers.join(sep) + nl;
  rows.forEach(row => {
    csv += row.map(v => {
      if(v === null || v === undefined) return '';
      const s = String(v);
      if(s.includes(sep) || s.includes('"') || s.includes('\n')) return '"' + s.replace(/"/g,'""') + '"';
      return s;
    }).join(sep) + nl;
  });
  const bom = '\uFEFF';
  const blob = new Blob([bom + csv], {type:'text/tab-separated-values;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = titulo.replace(/[^a-zA-Z0-9_\-\.]/g,'_') + '.xls';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Exportado: ' + rows.length + ' registros', 'scs');
}
// Selectores "Vendedor" y "Centro de Costos" (Todos o uno) de los informes
// <pref>-vend y <pref>-ccos — Ricardo, Nov 2026
function sgvFillVendCcos(pref){
  const llenar=(id,tab)=>{ const el=document.getElementById(id); if(!el||el.dataset.ok) return;
    const t=(TABLAS[tab]||[]); if(!t.length) return;
    const todos = tab==='VEND' ? 'Todos los vendedores' : 'Todos los centros de costos';
    el.innerHTML=`<option value="">${todos}</option>`+t.map(x=>`<option value="${esc(x.CODIGO)}">${esc(x.CODIGO)} — ${esc(x.DETALLE||'')}</option>`).join('');
    el.dataset.ok='1'; };
  llenar(pref+'-vend','VEND'); llenar(pref+'-ccos','CCOS');
}

// ¿El grupo del usuario tiene oculto este botón? (reglas 'btn:<id>')
function sgvBtnOculto(id){ return ((window.MIS_REGLAS&&window.MIS_REGLAS.menu)||[]).includes('btn:'+id); }

// Marca TODOS los botones de cada pantalla con data-regla="<pantalla>-<texto>"
// (los que no lo tengan), para poder ocultarlos por grupo de trabajo
// (Ricardo, Nov 2026). Se llama al entrar y desde "Qué ve cada grupo".
function sgvMarcarBotones(){
  document.querySelectorAll('.page[id^="page-"]').forEach(pg=>{
    const sub=pg.id.slice(5), usados=new Set();
    pg.querySelectorAll('button').forEach(b=>{
      if(b.dataset.regla){ usados.add(b.dataset.regla); return; }
      if(b.classList.contains('srch-clr')) return;
      const txt=(b.textContent||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()
        .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
      if(!txt) return;
      let id=sub+'-'+txt, n=2; while(usados.has(id)) id=sub+'-'+txt+'-'+(n++);
      usados.add(id); b.dataset.regla=id;
    });
  });
}

// BAJA sólo si NO tiene movimientos (Ricardo, Nov 2026): al seleccionar un
// artículo, cliente o despacho se pregunta al server; si ya se usó en
// comprobantes, el botón Baja se oculta (clase con !important, así no lo
// vuelven a mostrar los permisos).
let _sgvUsoT=null, _sgvUsoN=0;
function sgvBajaSegunUso(btnId, tabla, cod, art){
  const b=document.getElementById(btnId); if(!b) return;
  if(!document.getElementById('sgv-uso-st')){ const st=document.createElement('style'); st.id='sgv-uso-st';
    st.textContent='.sgv-usado{display:none!important}'; document.head.appendChild(st); }
  b.classList.remove('sgv-usado'); b.title='';
  clearTimeout(_sgvUsoT); const n=++_sgvUsoN;
  if(!cod) return;
  _sgvUsoT=setTimeout(async()=>{
    try{
      const r=await apiGet(`/uso/${tabla}?cod=${encodeURIComponent(String(cod).trim())}${art?'&art='+encodeURIComponent(String(art).trim()):''}`);
      if(n!==_sgvUsoN) return;            // ya se eligió otro
      if(r&&r.usado){ b.classList.add('sgv-usado'); b.title='No se puede dar de baja: '+(r.motivo||'tiene movimientos'); }
    }catch(_){}
  }, 250);
}

// Menús desplegables de las barras de botones (.tb-dd). Uno abierto a la vez;
// se cierran al hacer clic afuera o al elegir una opción del menú.
function tbDd(btn){
  const m=btn.parentElement.querySelector('.tb-dd-menu'); if(!m) return;
  const abrir=!m.classList.contains('open');
  document.querySelectorAll('.tb-dd-menu.open').forEach(x=>x.classList.remove('open'));
  if(abrir) m.classList.add('open');
}
document.addEventListener('click', e=>{
  const it=e.target.closest('.tb-dd-it');
  if(it){ it.closest('.tb-dd-menu')?.classList.remove('open'); return; }
  if(!e.target.closest('.tb-dd')) document.querySelectorAll('.tb-dd-menu.open').forEach(x=>x.classList.remove('open'));
});
document.addEventListener('keydown', e=>{ if(e.key==='Escape') document.querySelectorAll('.tb-dd-menu.open').forEach(x=>x.classList.remove('open')); });

// Botón "Filtros ▾" genérico: muestra cuántos filtros hay puestos y se pinta
function tbFiltrosCant(btnId, ids){
  const n=ids.filter(id=>(document.getElementById(id)?.value||'').trim()).length;
  const b=document.getElementById(btnId); if(!b) return;
  b.textContent = n ? `🔽 Filtros (${n}) ▾` : '🔽 Filtros ▾';
  b.classList.toggle('tb-act', !!n);
}
function tbLimpiarFiltros(btnId, ids){
  ids.forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
  tbFiltrosCant(btnId, ids);
}

// ── Importes que se TIPEAN (regla general, Ricardo Nov 2026) ──
// El "." del teclado numérico sirve como coma decimal:
//   con coma        → la coma es el decimal, los puntos de miles  ("146.090,81")
//   un solo punto   → el punto es el decimal                      ("16276.16")
//   varios puntos   → son de miles                                ("1.234.567")
// Para mostrar se sigue usando punto de miles y coma decimal.
function sgvParseNum(v){
  if(typeof v==='number') return isNaN(v)?0:v;
  let t=String(v==null?'':v).trim().replace(/[^0-9,.\-]/g,'');
  if(t.includes(',')) t=t.replace(/\./g,'').replace(',','.');
  else if((t.match(/\./g)||[]).length>1) t=t.replace(/\./g,'');
  const n=parseFloat(t); return isNaN(n)?0:n;
}

// Al salir de un campo de importe (Enter, Tab o clic afuera) se muestra con el
// formato acordado: punto de miles y coma decimal (Ricardo, Nov 2026).
// Vale para todo <input inputmode="decimal">; el que no quiera, data-sinfmt.
document.addEventListener('change', e=>{
  const el=e.target;
  if(!el || el.tagName!=='INPUT' || el.getAttribute('inputmode')!=='decimal' || el.hasAttribute('data-sinfmt')) return;
  if(!String(el.value||'').trim()) return;
  el.value=sgvParseNum(el.value).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
});

/* ===========================================================================
   GRILLAS QUE SE ACTUALIZAN SOLAS (Ricardo, Nov 2026) — REGLA GENERAL, también
   para los módulos nuevos: cada 30 s la pantalla abierta le pregunta al server
   si hubo grabaciones (GET /cambios: un contador en memoria, no va a la base).
   - Si hubo y el usuario NO está editando → la grilla se actualiza sola.
   - Si está editando → aviso arriba "Hay novedades · Actualizar".
   - Con la pestaña en segundo plano no consulta; al volver, consulta ya.
   Uso:  sgvVigilar('page-xxx', { segs:['transferencias'], editando:()=>bool,
                                  actualizar: async()=>{…} })
   =========================================================================== */
const _SGV_VIG = {};          // pagina → { segs, editando, actualizar, base }
let _sgvVigUlt = null, _sgvVigCorriendo = false;
function sgvVigilar(pagina, cfg){ _SGV_VIG[pagina] = { ...cfg, base: null }; }
// Re-pinta conservando el scroll de la grilla
async function sgvConScroll(bodyId, fn){
  const b=document.getElementById(bodyId), top=b?b.scrollTop:0;
  await fn();
  const b2=document.getElementById(bodyId); if(b2) b2.scrollTop=top;
}
function _sgvVigClave(r, segs){ return r ? r.boot + ':' + segs.map(k => (r.v && r.v[k]) || 0).join(',') : null; }
async function sgvVigilarBase(pagina){
  const w=_SGV_VIG[pagina]; if(!w) return;
  try{ const r=await apiGet('/cambios'); w.base=_sgvVigClave(r, w.segs); }catch(_){ }
}
function _sgvVigEditandoDefault(pg){
  if(document.querySelector('.ov.open, #rem-modal, #nfb-modal, #gres-ov, #vsug-ov, #sdp-ov')) return true;
  const a=document.activeElement;
  return !!(a && pg && pg.contains(a) && ['INPUT','SELECT','TEXTAREA'].includes(a.tagName) && !a.classList.contains('srch'));
}
function _sgvVigAviso(pagina, mostrar){
  const pg=document.getElementById(pagina); if(!pg) return;
  let av=pg.querySelector('.sgv-nov');
  if(!mostrar){ av?.remove(); return; }
  if(av) return;
  av=document.createElement('div'); av.className='sgv-nov';
  av.style.cssText='position:sticky;top:0;z-index:50;margin:0 0 6px;padding:7px 14px;background:#1e3a8a;color:#fff;font-size:13px;font-weight:600;border-radius:6px;display:flex;align-items:center;gap:10px';
  av.innerHTML='🔔 Otro usuario hizo cambios <button class="btn" style="padding:2px 10px;margin-left:auto">↻ Actualizar</button>';
  av.querySelector('button').onclick=()=>sgvVigilarAhora(true);
  const tb=pg.querySelector('.toolbar'); if(tb) tb.after(av); else pg.prepend(av);
}
async function sgvVigilarAhora(forzar){
  if(_sgvVigCorriendo) return;
  const pg=document.querySelector('.page.active'); if(!pg) return;
  const w=_SGV_VIG[pg.id]; if(!w) return;
  if(document.hidden && !forzar) return;
  _sgvVigCorriendo=true;
  try{
    const r=await apiGet('/cambios');
    const k=_sgvVigClave(r, w.segs);
    if(w.base===null){ w.base=k; return; }
    if(k===w.base && !forzar) return;
    // Qué segmentos cambiaron (para que el módulo decida cuánto recargar)
    const ant=String(w.base||'').split(':'), act=String(k||'').split(':');
    const vA=(ant[1]||'').split(','), vN=(act[1]||'').split(',');
    const cambiados = ant[0]!==act[0] ? w.segs.slice() : w.segs.filter((s,i)=>vA[i]!==vN[i]);
    const editando = forzar ? false : (w.editando ? w.editando() : _sgvVigEditandoDefault(pg));
    if(editando){ _sgvVigAviso(pg.id, true); return; }
    _sgvVigAviso(pg.id, false);
    w.base=k;
    await w.actualizar(cambiados.length?cambiados:w.segs.slice());
  }catch(e){ console.warn('sgvVigilar', e); }
  finally{ _sgvVigCorriendo=false; }
}
setInterval(()=>sgvVigilarAhora(false), 30000);
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) sgvVigilarAhora(false); });
window.addEventListener('focus', ()=>sgvVigilarAhora(false));

// Listas (clientes, artículos…): al elegir una opción el globo del navegador se
// cierra solo. Se le saca la lista al campo apenas el texto coincide con una
// opción, y vuelve en cuanto se toca el campo o se escribe (Ricardo, Dic 2026).
document.addEventListener('input', e=>{
  const el=e.target;
  if(!(el instanceof HTMLInputElement)) return;
  const id=el.getAttribute('list'); if(!id) return;
  const dl=document.getElementById(id); if(!dl) return;
  const v=el.value;
  for(const o of dl.options){
    if(o.value===v){ el.removeAttribute('list'); el.dataset.listaPend=id; return; }
  }
});
(function(){
  const volver=e=>{
    const el=e.target;
    if(el instanceof HTMLInputElement && el.dataset.listaPend){ el.setAttribute('list', el.dataset.listaPend); delete el.dataset.listaPend; }
  };
  document.addEventListener('keydown', volver, true);
  document.addEventListener('mousedown', volver, true);
})();

// LISTA VIRTUAL (Ricardo, Dic 2026): en las grillas grandes se dibujan sólo los
// renglones que se ven (más un margen) y al hacer scroll se dibujan los que
// aparecen. Están TODOS (no se filtra nada), pero abre al instante aunque sean
// 13.000. Los renglones tienen que ser de una sola línea (alto parejo).
//   sgvVirtual(body, n, i => '<div …>renglón i</div>')   → dibuja
//   sgvVirtualIr(body, i)                                   → lleva el renglón i a la vista
function sgvVirtual(body, n, rowFn){
  if(!body) return;
  body._vN=n; body._vFn=rowFn;
  if(!body._vH) body._vH=0;
  if(!body._vBound){
    body._vBound=true;
    let pend=false;
    body.addEventListener('scroll', ()=>{ if(pend) return; pend=true; requestAnimationFrame(()=>{ pend=false; _sgvVirtPintar(body); }); });
  }
  _sgvVirtPintar(body);
}
function _sgvVirtPintar(body){
  const n=body._vN||0, fn=body._vFn; if(!fn) return;
  if(!n){ return; }
  let H=body._vH;
  if(!H){                                   // alto de un renglón: se mide dibujando el primero
    body.innerHTML=fn(0);
    H=body.firstElementChild ? body.firstElementChild.offsetHeight : 0;
    body._vH=H=H||32;
  }
  const MARGEN=25, vh=body.clientHeight||600;
  let top=body.scrollTop;
  const maxTop=Math.max(0, n*H-vh);
  if(top>maxTop){ top=maxTop; }        // la lista se achicó (búsqueda): no quedar mirando el vacío
  const ini=Math.max(0, Math.floor(top/H)-MARGEN), fin=Math.min(n, Math.ceil((top+vh)/H)+MARGEN);
  if(body._vIni===ini && body._vFin===fin && body._vN2===n && !body._vSucio) return;
  body._vIni=ini; body._vFin=fin; body._vN2=n; body._vSucio=false;
  let html=`<div style="height:${ini*H}px"></div>`;
  for(let i=ini;i<fin;i++) html+=fn(i);
  html+=`<div style="height:${(n-fin)*H}px"></div>`;
  body.innerHTML=html;
  if(body.scrollTop>maxTop) body.scrollTop=maxTop;
}
function sgvVirtualRefrescar(body){ if(body){ body._vSucio=true; _sgvVirtPintar(body); } }
function sgvVirtualIr(body, i, centrar){
  if(!body||!body._vH||i==null||i<0) return;
  const H=body._vH, vh=body.clientHeight||600, y=i*H;
  if(centrar) body.scrollTop=Math.max(0, y-vh/2+H/2);
  else if(y<body.scrollTop) body.scrollTop=y;
  else if(y+H>body.scrollTop+vh) body.scrollTop=y+H-vh;
  body._vSucio=true; _sgvVirtPintar(body);
}

// ANCHO MÍNIMO EN TODOS LOS EXCEL (Ricardo, Dic 2026): como el doble clic de Excel
// entre columnas. Cada columna queda con el ancho justo de lo que muestra.
// No cuentan: celdas combinadas (títulos que ocupan varias columnas) y renglones
// con un solo dato (título / subtítulo del informe). Las columnas finitas
// (separadores negros, ancho ≤ 2) se respetan. Se llama antes de grabar.
function _sgvXlsTexto(cell){
  let v=cell.value;
  if(v==null) return '';
  if(typeof v==='object'){
    if(v instanceof Date) return '00/00/00';
    if(v.richText) return v.richText.map(x=>x.text).join('');
    if(v.formula!==undefined || v.sharedFormula!==undefined){ v=v.result; if(v==null) return null; }
    else if(v.text!==undefined) v=v.text;
    else if(v.hyperlink) v=v.text||v.hyperlink;
  }
  if(typeof v==='number'){
    const nf=String(cell.numFmt||'');
    if(nf.includes('%')) return (v*100).toLocaleString('es-AR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
    const dec=(/\.0+/.exec(nf)||[''])[0].length-1;
    const lit=(nf.match(/"([^"]*)"/g)||[]).map(x=>x.slice(1,-1)).join('');
    return lit+v.toLocaleString('es-AR',{minimumFractionDigits:Math.max(0,dec),maximumFractionDigits:Math.max(0,dec)});
  }
  return String(v);
}
// FILTROS en OpenOffice / LibreOffice (Ricardo, 28/12/2026): ExcelJS escribe el
// autofiltro de la hoja, pero OpenOffice sólo muestra las flechitas si además existe
// el nombre definido _xlnm._FilterDatabase de esa hoja (Excel lo tolera igual).
// Uso: const buf = await sgvXlsBuffer(wb)   (en vez de wb.xlsx.writeBuffer())
async function sgvXlsBuffer(wb){
  const buf=await wb.xlsx.writeBuffer();
  try{
    const col=n=>{ let s=''; while(n>0){ const m=(n-1)%26; s=String.fromCharCode(65+m)+s; n=Math.floor((n-1)/26); } return s; };
    const ref=af=>{
      if(typeof af==='string'){ const [a,b]=af.split(':'); const q=x=>x.replace(/^([A-Z]+)(\d+)$/,'$$$1$$$2'); return q(a)+':'+q(b||a); }
      const f=af.from||{}, t=af.to||{};
      return `$${col(f.column)}$${f.row}:$${col(t.column)}$${t.row}`;
    };
    const defs=[]; let i=0;
    wb.eachSheet(ws=>{ if(ws.autoFilter){ const nom=String(ws.name).replace(/'/g,"''").replace(/&/g,'&amp;').replace(/</g,'&lt;');
      defs.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${nom}'!${ref(ws.autoFilter)}</definedName>`); } i++; });
    if(!defs.length) return buf;
    if(!window.JSZip){
      await new Promise((res,rej)=>{ const s=document.createElement('script'); s.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload=res; s.onerror=rej; document.head.appendChild(s); });
    }
    const zip=await JSZip.loadAsync(buf);
    let x=await zip.file('xl/workbook.xml').async('string');
    x=x.replace(/<definedName name="_xlnm\._FilterDatabase"[^>]*>[^<]*<\/definedName>/g,'');
    if(x.includes('<definedNames>')) x=x.replace('<definedNames>','<definedNames>'+defs.join(''));
    else if(x.includes('<definedNames/>')) x=x.replace('<definedNames/>','<definedNames>'+defs.join('')+'</definedNames>');
    else x=x.replace('</sheets>','</sheets><definedNames>'+defs.join('')+'</definedNames>');
    zip.file('xl/workbook.xml',x);
    return await zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'});
  }catch(e){ console.warn('sgvXlsBuffer:',e); return buf; }
}
function sgvXlsAnchos(wb){
  try{
    wb.eachSheet(ws=>{
      if(ws._sgvAnchos) return;          // la hoja ya se acomodó sola (Ventas mensuales)
      const max={}, solos=new Set();
      ws.eachRow({includeEmpty:false},(row,rn)=>{ let n=0; row.eachCell({includeEmpty:false},()=>n++); if(n<=1) solos.add(rn); });
      ws.eachRow({includeEmpty:false},(row,rn)=>{
        if(solos.has(rn)) return;
        row.eachCell({includeEmpty:false},(cell,cn)=>{
          if(cell.isMerged) return;
          const t=_sgvXlsTexto(cell); if(t==null) return;
          const largo=Math.max(...String(t).split('\n').map(x=>x.length))*((row.font&&row.font.bold)||(cell.font&&cell.font.bold)?1.12:1);
          max[cn]=Math.max(max[cn]||0, largo);
        });
      });
      for(let cn=1; cn<=ws.columnCount; cn++){
        const col=ws.getColumn(cn);
        if(col.width && col.width<=2) continue;      // separadores finitos
        if(max[cn]==null) continue;                  // sin datos medibles: queda como estaba
        col.width=Math.max(4, Math.min(60, Math.ceil(max[cn])+2));
      }
    });
  }catch(e){ console.warn('sgvXlsAnchos', e); }
}

// CLIENTES RECIENTES (Ricardo, Dic 2026): en cualquier buscador de clientes
// (facturas, recibos, cta. cte., ficha…) arriba aparecen los últimos 6 que usó
// ESE usuario. Se guarda en el navegador, por usuario.
function _sgvCliRecKey(){ return 'sgvCliRec_'+String((typeof usuarioActual!=='undefined'&&usuarioActual&&usuarioActual.codigo)||'').trim(); }
function sgvCliRecientes(){ try{ return JSON.parse(localStorage.getItem(_sgvCliRecKey())||'[]'); }catch(e){ return []; } }
function _sgvEsListaCli(id){ return /cli-list$/.test(id||''); }
// "1234 — RAZÓN" o "RAZÓN — 1234" → código si existe
function _sgvCliCodDe(v){
  const partes=String(v||'').split(' — ').map(x=>x.trim()).filter(Boolean);
  const C=(typeof CLIS!=='undefined'&&CLIS)||[];
  for(const p of partes){ if(C.some(c=>String(c.CLI_CODIGO||'').trim()===p)) return p; }
  return null;
}
function sgvCliRecUsar(cod){
  cod=String(cod||'').trim(); if(!cod) return;
  const L=sgvCliRecientes().filter(x=>x!==cod); L.unshift(cod);
  try{ localStorage.setItem(_sgvCliRecKey(), JSON.stringify(L.slice(0,6))); }catch(e){}
}
function _sgvCliRecOrdenar(dl){
  if(!dl) return;
  const R=sgvCliRecientes();
  for(const o of [...dl.options]) if(o.dataset.rec){ delete o.dataset.rec; o.label=''; }
  for(let i=R.length-1;i>=0;i--){
    const o=[...dl.options].find(x=>_sgvCliCodDe(x.value)===R[i]);
    if(o){ o.dataset.rec='1'; o.label='🕘 usado recientemente'; dl.insertBefore(o, dl.firstChild); }
  }
}
function _sgvCliRecRegistrar(el){
  const id=el.getAttribute('list')||el.dataset.listaPend;
  if(!_sgvEsListaCli(id)) return;
  const cod=_sgvCliCodDe(el.value); if(cod) sgvCliRecUsar(cod);
}
document.addEventListener('change', e=>{ if(e.target instanceof HTMLInputElement) _sgvCliRecRegistrar(e.target); }, true);
document.addEventListener('input', e=>{
  const el=e.target; if(!(el instanceof HTMLInputElement)) return;
  const id=el.getAttribute('list'); if(!_sgvEsListaCli(id)) return;
  const dl=document.getElementById(id); if(dl && [...dl.options].some(o=>o.value===el.value)) _sgvCliRecRegistrar(el);
}, true);
['mousedown','focusin'].forEach(ev=>document.addEventListener(ev, e=>{
  const el=e.target; if(!(el instanceof HTMLInputElement)) return;
  const id=el.getAttribute('list')||el.dataset.listaPend;
  if(_sgvEsListaCli(id)) _sgvCliRecOrdenar(document.getElementById(id));
}, true));

// Grillas con títulos aparte (.th-tab arriba de .tbl-body): al correr los datos
// hacia los costados, los títulos acompañan (Ricardo, Dic 2026)
document.addEventListener('scroll', e=>{
  const b=e.target;
  if(!b || !b.classList || !b.classList.contains('tbl-body')) return;
  const h=b.previousElementSibling;
  if(!h || !h.classList || !h.classList.contains('th-tab')) return;
  if(h.style.overflow!=='hidden') h.style.overflow='hidden';
  h.scrollLeft=b.scrollLeft;
}, true);

// BÚSQUEDA RÁPIDA de cliente / artículo por código (Dic 2026, velocidad).
// Antes cada pantalla recorría la lista entera por cada renglón (miles × miles).
// El índice se rearma solo si la lista cambió (otra lista, otro largo, o el
// renglón guardado ya no tiene ese código porque se reordenó o se reemplazó).
const _sgvIdxC={ref:null,n:-1,m:null}, _sgvIdxA={ref:null,n:-1,m:null};
function _sgvBuscarIdx(arr, campo, cache, cod){
  if(!arr) return undefined;
  const k=String(cod==null?'':cod).trim();
  const armar=()=>{ cache.ref=arr; cache.n=arr.length; cache.m=new Map(); cache.t=Date.now();
    for(let i=0;i<arr.length;i++){ const c=String((arr[i]&&arr[i][campo])||'').trim(); if(!cache.m.has(c)) cache.m.set(c,i); } };
  if(cache.ref!==arr || cache.n!==arr.length || !cache.m) armar();
  let i=cache.m.get(k);
  if(i!==undefined){
    const o=arr[i];
    if(o && String(o[campo]||'').trim()===k) return o;
    armar(); i=cache.m.get(k);
    return i!==undefined ? arr[i] : undefined;
  }
  // No está en el índice: se confirma recorriendo la lista como antes (puede ser
  // un código nuevo puesto en lugar de otro); si aparece, se rearma el índice
  const o=arr.find(x=>String((x&&x[campo])||'').trim()===k);
  if(o) armar();
  return o;
}
function sgvCli(cod){ return _sgvBuscarIdx(typeof CLIS!=='undefined'?CLIS:null, 'CLI_CODIGO', _sgvIdxC, cod); }
function sgvArt(cod){ return _sgvBuscarIdx(typeof ARTS!=='undefined'?ARTS:null, 'ART_COD', _sgvIdxA, cod); }
