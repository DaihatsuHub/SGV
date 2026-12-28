// ═══════════════════════════════════════════════════════════
// CLIENTES — Listado, filtros, ABM
// ═══════════════════════════════════════════════════════════

let _cliSeek = false;   // hacer seek+scroll en el próximo render (Buscar)

// Filtrar (achica) y Buscar (posiciona) EXCLUYENTES: escribir en uno limpia el otro
function cliOnFiltro(){
  const qb=document.getElementById('cli-qb'); if(qb) qb.value='';
  _cliSeek=false; renderClis();
}
function cliOnBusq(){
  const q=document.getElementById('cli-q'); if(q) q.value='';
  if(typeof SORT_STATE!=='undefined') SORT_STATE['cli']={col:null,asc:true};   // forzar orden por código
  _cliSeek=true; renderClis();
  const qb=document.getElementById('cli-qb'); if(qb){ qb.value=''; qb.blur(); }
}
function cliClear(id){
  const el=document.getElementById(id); if(el) el.value='';
  _cliSeek=false; renderClis();
}

function filtClis(){
  const q=document.getElementById('cli-q').value.toLowerCase();
  const pv=document.getElementById('cli-prov').value;
  const vd=document.getElementById('cli-vend').value;
  const ct=document.getElementById('cli-cate')?.value||'', gr=document.getElementById('cli-grupo')?.value||'';
  return CLIS.filter(c=>{
    const mq=!q||c.CLI_CODIGO.toLowerCase().includes(q)||(c.CLI_RAZON||'').toLowerCase().includes(q);
    const me=cliFilt==='todos'
      ||(cliFilt==='ok'&&!c.CLI_INCOB&&!c.CLI_NODAR)
      ||(cliFilt==='inc'&&c.CLI_INCOB)
      ||(cliFilt==='nov'&&c.CLI_NODAR);
    const mp=!pv||c.CLI_PROVIN===pv;
    const mv=!vd||c.CLI_VEND===vd;
    const mc=!ct||(c.CLI_CATE||'')===ct, mg=!gr||(c.CLI_ABC||'')===gr;
    return mq&&me&&mp&&mv&&mc&&mg;
  }).sort((a,b)=>{
    const s=SORT_STATE['cli'];
    if(s&&s.col){
      let r;
      if(s.col==='CLI_CODIGO'){ r=(parseInt(a.CLI_CODIGO,10)||0)-(parseInt(b.CLI_CODIGO,10)||0); }
      else { const va=a[s.col]||'', vb=b[s.col]||''; r=typeof va==='number'?va-vb:String(va).localeCompare(String(vb)); }
      return s.asc?r:-r;
    }
    return (parseInt(a.CLI_CODIGO,10)||0) - (parseInt(b.CLI_CODIGO,10)||0);
  });
}

function renderClis(){
  cliFiltrosCant();
  const list=filtClis();
  const body=document.getElementById('cli-body');
  const cols=getActiveCols('cli');
  const gridTpl=cols.map(c=>c.width||'1fr').join(' ');

  // Render cabecera dinámica
  const thCli=document.querySelector('.th-cli');
  if(thCli){
    thCli.style.gridTemplateColumns=gridTpl;
    thCli.innerHTML=cols.map(c=>
      `<span class="th-sortable" onclick="toggleSort('cli','${c.field}')" style="${c.align?'text-align:'+c.align:''}">${c.label}${sortArrow('cli',c.field)}</span>`
    ).join('');
  }

  if(!list.length){body.innerHTML='<div class="empty">🔍 Sin resultados</div>';updCliFilts();return;}

  body.innerHTML=list.map(c=>{
    const idx=CLIS.indexOf(c);
    const sel=cliSelIdx===idx?'sel':'';
    const cls=c.CLI_INCOB?'incob':c.CLI_NODAR?'nodar':'';
    const st=c.CLI_INCOB?`<span class="pill pn">INCOB</span>`:c.CLI_NODAR?`<span class="pill pp">NO DAR</span>`:`<span class="pill ps">OK</span>`;

    return `<div class="tr-cli ${sel} ${cls}" style="grid-template-columns:${gridTpl}" onclick="selCli(${idx})" ondblclick="cliDetail(${idx})">` +
      cols.map(col=>{
        if(col.field==='CLI_CODIGO') return `<span class="col-cod">${esc(c.CLI_CODIGO)}</span>`;
        // NO VENDER: la razón social titila en rojo (Ricardo, Nov 2026)
        if(col.field==='CLI_RAZON')  return `<span class="col-des${c.CLI_NODAR?' cli-nodar':''}"${c.CLI_NODAR?' title="NO VENDER: no se le puede facturar"':''}>${esc(c.CLI_RAZON||'')}</span>`;
        // En negrita si el cliente tiene DOMICILIO DE ENTREGA (va en el remito); el título lo muestra
        if(col.field==='CLI_DOMIC')  return (c.CLI_ENT_DOMIC||'').trim()
          ? `<span class="col-sm" style="font-weight:700" title="Entrega: ${esc([c.CLI_ENT_DOMIC,c.CLI_ENT_LOCAL,c.CLI_ENT_CODPOS,PCIA[c.CLI_ENT_PROVIN]||c.CLI_ENT_PROVIN].filter(x=>(x||'').trim()).join(' · '))}">${esc(c.CLI_DOMIC||'')}</span>`
          : `<span class="col-sm">${esc(c.CLI_DOMIC||'')}</span>`;
        if(col.field==='CLI_LOCAL')  return `<span class="col-sm">${esc(c.CLI_LOCAL||'')}</span>`;
        if(col.field==='CLI_CODPOS') return `<span class="col-sm">${esc(c.CLI_CODPOS||'')}</span>`;
        if(col.field==='CLI_PROVIN') return `<span class="col-sm">${esc(PCIA[c.CLI_PROVIN]||c.CLI_PROVIN||'')}</span>`;
        if(col.field==='CLI_CUIT')   return `<span style="font-family:var(--mono);font-size:12px;color:var(--t2)">${esc(c.CLI_CUIT||'')}</span>`;
        if(col.field==='CLI_IVA')    return `<span class="col-sm">${IVA[c.CLI_IVA]||c.CLI_IVA||'—'}</span>`;
        if(col.field==='CLI_CONPAG') return `<span style="font-family:var(--mono);font-size:12px;text-align:center">${esc(c.CLI_CONPAG||'—')}</span>`;
        if(col.field==='CLI_ESTADO') return `<span class="col-ctr">${st}</span>`;
        if(col.field==='CLI_VEND')   return `<span class="col-sm">${esc(c.CLI_VEND||'')}</span>`;
        if(col.field==='CLI_EXPRE')  return `<span class="col-sm">${esc(c.CLI_EXPRE||'')}</span>`;
        if(col.field==='CLI_TELEF')  return `<span class="col-sm">${esc(c.CLI_TELEF||'')}</span>`;
        if(col.field==='CLI_EMAIL')  return `<span class="col-sm">${esc(c.CLI_EMAIL||'')}</span>`;
        if(col.field==='CLI_ABC')    return `<span class="col-sm">${esc(c.CLI_ABC||'')}</span>`;
        if(col.field==='CLI_DTO')    return `<span class="col-num">${c.CLI_DTO||0}%</span>`;
        if(col.field==='CLI_ICRED')  return `<span class="col-num">$${fmt(c.CLI_ICRED)}</span>`;
        if(col.field==='CLI_UFEC')   { const d=String(c.CLI_UFEC||'').substring(0,10).split('-'); return `<span class="col-sm">${d.length===3?d[2]+'/'+d[1]+'/'+d[0].substring(2):''}</span>`; }
        return `<span class="col-sm">${esc(String(c[col.field]||''))}</span>`;
      }).join('') +
    `</div>`;
  }).join('');

  updCliFilts();
  const bCli = document.getElementById('b-cli'); if(bCli) bCli.textContent = CLIS.length + ' clientes';

  // BUSCAR (seek): posiciona en el código sin achicar
  if(_cliSeek){
    const qb=(document.getElementById('cli-qb')?.value||'').trim();
    if(qb){
      const qU=qb.toUpperCase();
      let p=list.findIndex(c=>(c.CLI_CODIGO||'').toUpperCase().startsWith(qU));
      if(p<0) p=list.findIndex(c=>(c.CLI_CODIGO||'').toUpperCase().includes(qU));
      if(p>=0){
        cliSelIdx=CLIS.indexOf(list[p]);
        const rows=document.querySelectorAll('#cli-body .tr-cli');
        if(rows[p]){ document.querySelector('#cli-body .tr-cli.sel')?.classList.remove('sel'); rows[p].classList.add('sel'); rows[p].scrollIntoView({block:'center'}); }
      } else toast('No se encontró el código "'+qb+'"','err');
    }
    _cliSeek=false;
  }
}

function updCliFilts(){
  const pv=document.getElementById('cli-prov');
  const vd=document.getElementById('cli-vend');
  if(!pv||!vd) return;
  const curPv=pv.value, curVd=vd.value;
  const provs=[...new Set(CLIS.map(c=>c.CLI_PROVIN).filter(Boolean))].sort();
  const vends=[...new Set(CLIS.map(c=>c.CLI_VEND).filter(Boolean))].sort();
  pv.innerHTML='<option value="">Todas las provincias</option>'+provs.map(p=>`<option value="${p}"${p===curPv?' selected':''}>${PCIA[p]||p}</option>`).join('');
  // Código Y descripción, como en los selectores del formulario: el código
  // solo no dice nada (Ricardo, Oct 2026)
  const _vendDet = cod => {
    const t=((typeof TABLAS!=='undefined'&&TABLAS['VEND'])||[]).find(x=>x.CODIGO===cod);
    return t ? (cod+' — '+t.DETALLE) : cod;
  };
  vd.innerHTML='<option value="">Todos los vendedores</option>'
    +vends.map(v=>`<option value="${v}"${v===curVd?' selected':''}>${esc(_vendDet(v))}</option>`).join('');
  // Categoría y Grupo de Compras: sólo los que usa algún cliente, con código y descripción
  const _det=(tab,cod)=>{ const t=((typeof TABLAS!=='undefined'&&TABLAS[tab])||[]).find(x=>x.CODIGO===cod); return t?(cod+' — '+t.DETALLE):cod; };
  const llenar=(id,campo,tab,todos)=>{ const el=document.getElementById(id); if(!el) return; const cur=el.value;
    const vals=[...new Set(CLIS.map(c=>c[campo]).filter(Boolean))].sort();
    el.innerHTML=`<option value="">${todos}</option>`+vals.map(v=>`<option value="${esc(v)}"${v===cur?' selected':''}>${esc(_det(tab,v))}</option>`).join(''); };
  llenar('cli-cate','CLI_CATE','CATE','Todas las categorías'); llenar('cli-grupo','CLI_ABC','GRUP','Todos los grupos de compras');
}

function selCli(i){cliSelIdx=i;renderClis();sgvBajaSegunUso('btn-cli-baja','clientes',CLIS[i]?.CLI_CODIGO);}
function setCliFilt(v){
  cliFilt=v;
  // Los botones del filtro usan el prefijo `cfil-`: con `cf-` chocaban con los
  // campos del formulario (cf-inc estaba dos veces en la página).
  ['todos','ok','inc','nov'].forEach(k=>document.getElementById('cfil-'+k)?.classList.remove('on'));
  document.getElementById('cfil-'+v)?.classList.add('on');
  renderClis();
}

// Navegación por teclado (grilla de clientes)
document.addEventListener('keydown', e => {
  if(document.querySelector('.ov.open')) return;
  if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)) return;
  const page=document.getElementById('page-cli');
  if(!page?.classList.contains('active')) return;
  const list=filtClis();
  if(!list.length) return;
  const cur = cliSelIdx!==null ? list.findIndex(c=>CLIS.indexOf(c)===cliSelIdx) : -1;
  let next=cur;
  if(e.key==='ArrowDown'){ e.preventDefault(); next=Math.min(cur+1, list.length-1); }
  else if(e.key==='ArrowUp'){ e.preventDefault(); next=Math.max(cur-1, 0); }
  else if(e.key==='PageDown'){ e.preventDefault(); next=Math.min(cur+10, list.length-1); }
  else if(e.key==='PageUp'){ e.preventDefault(); next=Math.max(cur-10, 0); }
  else if(e.key==='Home'){ e.preventDefault(); next=0; }
  else if(e.key==='End'){ e.preventDefault(); next=list.length-1; }
  else if(e.key==='Enter'){ e.preventDefault(); if(cliSelIdx!==null) cliDetail(cliSelIdx); return; }
  else return;
  if(next!==cur && next>=0){
    cliSelIdx=CLIS.indexOf(list[next]);
    document.querySelector('#cli-body .tr-cli.sel')?.classList.remove('sel');
    const rows=document.querySelectorAll('#cli-body .tr-cli');
    if(rows[next]){ rows[next].classList.add('sel'); rows[next].scrollIntoView({block:'nearest'}); }
  }
});

async function cliDetail(idx){
  const c=(await cliFresco(CLIS[idx]?.CLI_CODIGO))||CLIS[idx];   // del server, no de memoria
  document.getElementById('cli-dp-tit').textContent=c.CLI_CODIGO+' — '+c.CLI_RAZON;
  document.getElementById('cli-dp-body').innerHTML=[
    ['Código',c.CLI_CODIGO],['CUIT',c.CLI_CUIT||'—'],['Razón Social',c.CLI_RAZON||'—'],
    ['Domicilio',c.CLI_DOMIC||'—'],['Localidad',c.CLI_LOCAL||'—'],['CP',c.CLI_CODPOS||'—'],
    ['Provincia',PCIA[c.CLI_PROVIN]||c.CLI_PROVIN||'—'],['Categoría',c.CLI_CATE||'—'],['Grupo de Compras',((TABLAS['GRUP']||[]).find(x=>x.CODIGO===c.CLI_ABC)||{}).DETALLE||c.CLI_ABC||'—'],
    ...((c.CLI_ENT_DOMIC||'').trim()?[['Entrega',[c.CLI_ENT_DOMIC,c.CLI_ENT_LOCAL,c.CLI_ENT_CODPOS,PCIA[c.CLI_ENT_PROVIN]||c.CLI_ENT_PROVIN].filter(x=>(x||'').trim()).join(' · ')]]:[]),
    ['Teléfono',c.CLI_TELEF||'—'],['E-mail',c.CLI_EMAIL||'—'],
    ['IVA',IVA[c.CLI_IVA]||'—'],['Cond.Pago',c.CLI_CONPAG||'—'],['Dto %',c.CLI_DTO||0],
    ['Vendedor',c.CLI_VEND||'—'],['Expreso',c.CLI_EXPRE||'—'],['Crédito','$'+fmt(c.CLI_ICRED||0)+(c.CLI_FCRED?' · vence '+String(c.CLI_FCRED).substring(0,10).split('-').reverse().join('/'):'')],
    ['Nro IB',c.CLI_NROIB||'—'],['Observ.',(c.CLI_OBS||'—').replace(/\n/g,' · ')],
  ].map(([l,v])=>`<div class="dpi"><span class="dpi-lbl">${l}</span><span class="dpi-val">${esc(String(v))}</span></div>`).join('');
  document.getElementById('cli-dp').classList.add('open');
}


// ── Percepciones del cliente (editor) ──────────────────────
let _cliPercep = [];   // [{cod, pct}] durante la edición

function fillCliPercepSelect(){
  const sel = document.getElementById('cf-percep-sel');
  if(!sel) return;
  sel.innerHTML = '<option value="">— Elegí una percepción —</option>' +
    (TABLAS['PERC']||[]).map(p=>`<option value="${p.CODIGO}">${esc(p.CODIGO)} — ${esc(p.DETALLE)}</option>`).join('');
}
function _percTablaPct(cod){
  const p = (TABLAS['PERC']||[]).find(x=>x.CODIGO===cod);
  return p ? (parseFloat(p.STRING1)||0) : 0;   // % por defecto de la tabla
}
function _percTablaDesc(cod){
  const p = (TABLAS['PERC']||[]).find(x=>x.CODIGO===cod);
  return p ? p.DETALLE : cod;
}
function renderCliPercep(){
  const box = document.getElementById('cf-percep-list');
  if(!box) return;
  if(!_cliPercep.length){ box.innerHTML='<div style="font-size:12px;color:var(--t3);padding:4px 0">Sin percepciones asignadas</div>'; return; }
  box.innerHTML = _cliPercep.map((p,i)=>`
    <div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--b1)">
      <span style="flex:1;font-size:13px">${esc(_percTablaDesc(p.cod))} <span style="font-family:var(--mono);color:var(--t3);font-size:11px">(${esc(p.cod)})</span></span>
      <input type="number" min="0" step="0.01" value="${p.pct}" style="width:80px;text-align:right;font-family:var(--mono);background:var(--s2);border:1px solid var(--b1);border-radius:4px;padding:3px 6px;color:var(--txt)" onchange="cliPercepPct(${i},this.value)"><span style="font-size:12px;color:var(--t2)">%</span>
      <button type="button" class="btn dng" style="padding:2px 8px" onclick="cliPercepDel(${i})" title="Quitar">✕</button>
    </div>`).join('');
}
function cliPercepAdd(){
  const sel = document.getElementById('cf-percep-sel');
  const cod = sel ? sel.value : '';
  if(!cod){ toast('Elegí una percepción','err'); return; }
  if(_cliPercep.find(p=>p.cod===cod)){ toast('Esa percepción ya está agregada','err'); return; }
  _cliPercep.push({ cod, pct: _percTablaPct(cod) });
  if(sel) sel.value='';
  renderCliPercep();
}
function cliPercepDel(i){ _cliPercep.splice(i,1); renderCliPercep(); }
function cliPercepPct(i,val){ if(_cliPercep[i]) _cliPercep[i].pct = parseFloat(val)||0; }

function fillCliSelects() {
  // Categoría y Grupo de Compras salen de sus tablas (Ricardo, Nov 2026)
  const CATE_FIJAS=[['F','Franquicia'],['M','Mayorista'],['J','Joyería'],['I','Impacto'],['*','Varios']];
  const cateEl=document.getElementById('cf-cate'), grpEl=document.getElementById('cf-grupo');
  if(cateEl){ const cur=cateEl.value; const t=(TABLAS['CATE']||[]);
    cateEl.innerHTML='<option value="">—</option>'+(t.length?t.map(x=>[x.CODIGO,x.DETALLE]):CATE_FIJAS).map(([c,d])=>`<option value="${esc(c)}">${esc(c)} — ${esc(d)}</option>`).join('');
    if(cur) cateEl.value=cur; }
  if(grpEl){ const cur=grpEl.value;
    grpEl.innerHTML='<option value="">— Sin —</option>'+(TABLAS['GRUP']||[]).map(x=>`<option value="${esc(x.CODIGO)}">${esc(x.CODIGO)} — ${esc(x.DETALLE)}</option>`).join('');
    if(cur) grpEl.value=cur; }
  const vendEl = document.getElementById('cf-vend');
  const exprEl = document.getElementById('cf-expre');
  const cpagEl = document.getElementById('cf-conpag');
  if(vendEl) {
    const cur = vendEl.value;
    vendEl.innerHTML = '<option value="">— Sin —</option>' +
      (TABLAS['VEND']||[]).map(v=>`<option value="${v.CODIGO}">${v.CODIGO} — ${v.DETALLE}</option>`).join('');
    if(cur) vendEl.value = cur;
  }
  if(exprEl) {
    const cur = exprEl.value;
    exprEl.innerHTML = '<option value="">— Sin —</option>' +
      (TABLAS['EXPR']||[]).map(e=>`<option value="${e.CODIGO}">${e.CODIGO} — ${e.DETALLE}</option>`).join('');
    if(cur) exprEl.value = cur;
  }
  if(cpagEl) {
    const cur = cpagEl.value;
    cpagEl.innerHTML = '<option value="">— Sin —</option>' +
      (TABLAS['CPAG']||[]).map(p=>`<option value="${p.CODIGO}">${p.CODIGO} — ${p.DETALLE}</option>`).join('');
    if(cur) cpagEl.value = cur;
  }
  fillCliPercepSelect();
}

// ALTA: se ofrece el último código + 1 (puede cambiarlo). La lista se trae del
// SERVER para no repetir un código que otro usuario acaba de dar de alta (Ricardo, Dic 2026).
async function _cliProximoCod(){
  let lista = CLIS || [];
  try { const r = await apiGet('/clientes'); if (r && r.clientes) { lista = r.clientes; CLIS = r.clientes; } } catch(e){}
  const max = lista.reduce((m,c)=>{ const n = parseInt(String(c.CLI_CODIGO||'').trim(),10);
    return (/^\s*\d+\s*$/.test(c.CLI_CODIGO||'') && n>m) ? n : m; }, 0);
  return String(max + 1);
}
// Alta: apenas se pone el código se avisa si ya existe (Ricardo, Dic 2026)
document.addEventListener('change', e=>{
  const el=e.target; if(!el || el.id!=='cf-cod' || window._ce!=='A') return;
  const cod=el.value.trim(); if(!cod){ el.style.outline=''; return; }
  const c=(CLIS||[]).find(x=>String(x.CLI_CODIGO||'').trim()===cod);
  el.style.outline = c ? '2px solid #e05555' : '';
  if(c) toast(`El código ${cod} ya existe: ${c.CLI_RAZON||''}`,'err');
});
async function cAlta(){
  _cliSoloVer(false);
  clrCliForm();
  const ci = document.getElementById('cf-cod');
  ci.style.outline = '';
  ci.disabled = false; ci.value = await _cliProximoCod();
  document.getElementById('cli-mtit').textContent='Nuevo Cliente';
  setMtag('cli-mtag','ALTA','tag-a');
  document.getElementById('ov-cli').classList.add('open');
  fillCliSelects();
  window._ce='A';
  setTimeout(()=>{ ci.focus(); ci.select(); }, 50);
}
// Al modificar: el registro se pide AL SERVER (puede haberlo cambiado otro
// usuario) y se RESERVA. Si lo tiene otro, cartel grande y no se abre.
// Se libera al confirmar o al cancelar (Ricardo, Sep 2026).
let _cliEditando = null;
async function cModif(){
  _cliSoloVer(false);
  if(cliSelIdx===null){toast('Seleccioná un cliente','err');return;}
  const cod = CLIS[cliSelIdx].CLI_CODIGO;
  const reg = await sgvEditarAbrir('clientes', cod);
  if(!reg) return;

  // Lo que trajo el server es lo real: se refresca también la grilla
  const fresco = cliDesdeFila(reg);
  CLIS[cliSelIdx] = fresco;
  _cliEditando = cod;

  document.getElementById('cf-cod').disabled=true;
  document.getElementById('cli-mtit').textContent='Modificar: '+cod;
  setMtag('cli-mtag','MODIFICACIÓN','tag-m');
  document.getElementById('ov-cli').classList.add('open');
  fillCliSelects();
  fillCliForm(fresco);
  renderClis();
  window._ce='M';
}

// Fila de la base → objeto que usa la pantalla
function cliDesdeFila(r){
  const o={};
  for(const k in r){ if(k.startsWith('cli_') && !k.startsWith('cli_edit')) o[k.toUpperCase()]=r[k]; }
  return o;
}

// Cierra el editor liberando la reserva
function cliCerrarEditor(){
  if(_cliEditando){ sgvEditarCerrar('clientes', _cliEditando); _cliEditando=null; }
  _cliSoloVer(false);
  closeOv('ov-cli');
}

// ── VER DATOS (Ricardo, Nov 2026): la misma ficha que Modificar pero sin
// poder cambiar nada. Datos frescos del SERVER, que ya le saca al usuario los
// campos que su grupo no ve; además la ficha oculta esos campos como siempre.
// No reserva el registro (no se edita).
async function cVer(){
  if(cliSelIdx===null){toast('Seleccioná un cliente','err');return;}
  const cod = CLIS[cliSelIdx].CLI_CODIGO;
  const fresco = await cliFresco(cod);
  if(!fresco){ toast('No se encontró el cliente','err'); return; }
  _cliEditando = null;
  document.getElementById('cli-mtit').textContent='Datos: '+String(cod).trim();
  setMtag('cli-mtag','SÓLO VER','tag-m');
  document.getElementById('ov-cli').classList.add('open');
  fillCliSelects();
  fillCliForm(fresco);
  window._ce='V';
  _cliSoloVer(true);
}
function _cliSoloVer(on){
  const ov=document.getElementById('ov-cli'); if(!ov) return;
  ov.classList.toggle('solo-ver', on);
  const cancel=document.getElementById('cli-btn-cancel'); if(cancel) cancel.textContent = on ? 'Cerrar' : 'Cancelar';
  ov.querySelectorAll('.mbdy input, .mbdy select, .mbdy textarea').forEach(el=>{
    if(on){ if(!el.disabled){ el.disabled=true; el.dataset.sv='1'; } }
    else if(el.dataset.sv){ el.disabled=false; delete el.dataset.sv; }
  });
}
function cBaja(){
  if(cliSelIdx===null){toast('Seleccioná un cliente','err');return;}
  const c=CLIS[cliSelIdx];
  confirm2('¿Dar de baja "'+c.CLI_CODIGO+'"?','"'+c.CLI_RAZON+'" será eliminado.',()=>{
    const cod = c.CLI_CODIGO;
    CLIS.splice(cliSelIdx,1);cliSelIdx=null;deleteCli(cod);renderClis();toast('Cliente eliminado','scs');
  });
}
function clrCliForm(){
  ['cf-cod','cf-razon','cf-domic','cf-local','cf-cp','cf-tel','cf-email','cf-vend','cf-expre','cf-cuit','cf-conpag','cf-nroib','cf-obs'].forEach(i=>document.getElementById(i).value='');
  ['cf-icred'].forEach(i=>document.getElementById(i).value=0);
  document.getElementById('cf-fcred').value='';
  ['cf-prov','cf-cate','cf-grupo','cf-ent-domic','cf-ent-local','cf-ent-cp','cf-ent-prov'].forEach(i=>document.getElementById(i).value='');
  document.getElementById('cf-iva').value='I';
  document.getElementById('cf-tipoib').value='0';
  ['ctog-inc','ctog-nodar'].forEach(t=>setTog(t,t.replace('ctog-','cf-'),false));
  _cliPercep=[]; renderCliPercep();
}
function fillCliForm(c){
  document.getElementById('cf-cod').value=c.CLI_CODIGO;
  document.getElementById('cf-razon').value=c.CLI_RAZON||'';
  document.getElementById('cf-domic').value=c.CLI_DOMIC||'';
  document.getElementById('cf-local').value=c.CLI_LOCAL||'';
  document.getElementById('cf-cp').value=c.CLI_CODPOS||'';
  document.getElementById('cf-prov').value=c.CLI_PROVIN||'';
  document.getElementById('cf-ent-domic').value=c.CLI_ENT_DOMIC||'';
  document.getElementById('cf-ent-local').value=c.CLI_ENT_LOCAL||'';
  document.getElementById('cf-ent-cp').value=c.CLI_ENT_CODPOS||'';
  document.getElementById('cf-ent-prov').value=c.CLI_ENT_PROVIN||'';
  document.getElementById('cf-tel').value=c.CLI_TELEF||'';
  document.getElementById('cf-email').value=c.CLI_EMAIL||'';
  const vendSel=document.getElementById('cf-vend');
  if(vendSel) vendSel.value=c.CLI_VEND||'';
  const exprSel=document.getElementById('cf-expre');
  if(exprSel) exprSel.value=c.CLI_EXPRE||'';
  document.getElementById('cf-cuit').value=c.CLI_CUIT||'';
  document.getElementById('cf-iva').value=c.CLI_IVA||'I';
  const cpagSel=document.getElementById('cf-conpag');
  if(cpagSel) cpagSel.value=c.CLI_CONPAG||'';
  document.getElementById('cf-nroib').value=c.CLI_NROIB||'';
  document.getElementById('cf-tipoib').value=c.CLI_TIPOIB||'0';
  document.getElementById('cf-obs').value=c.CLI_OBS||'';
  document.getElementById('cf-icred').value=c.CLI_ICRED||0;
  // Vto. del crédito: antes no se mostraba ni se grababa (y al guardar se borraba)
  document.getElementById('cf-fcred').value=String(c.CLI_FCRED||'').substring(0,10);
  document.getElementById('cf-cate').value=c.CLI_CATE||'';
  // Grupo de Compras = campo CLI_ABC del DOS (Ricardo, Nov 2026)
  document.getElementById('cf-grupo').value=c.CLI_ABC||'';
  setTog('ctog-inc','cf-inc',!!c.CLI_INCOB);
  setTog('ctog-nodar','cf-nodar',!!c.CLI_NODAR);
  _cliPercep = Array.isArray(c.CLI_PERCEP) ? JSON.parse(JSON.stringify(c.CLI_PERCEP)) : [];
  renderCliPercep();
}
async function saveCli(){
  const cod=document.getElementById('cf-cod').value.trim();
  const razon=document.getElementById('cf-razon').value.trim();
  if(!cod||!razon){toast('Código y razón social son obligatorios','err');return;}
  const d={
    CLI_CODIGO:cod,CLI_RAZON:razon.toUpperCase(),
    CLI_DOMIC:document.getElementById('cf-domic').value.trim(),
    CLI_LOCAL:document.getElementById('cf-local').value.trim(),
    CLI_CODPOS:document.getElementById('cf-cp').value.trim(),
    CLI_PROVIN:document.getElementById('cf-prov').value,
    // Domicilio de ENTREGA (si está, va en el remito)
    CLI_ENT_DOMIC:document.getElementById('cf-ent-domic').value.trim(),
    CLI_ENT_LOCAL:document.getElementById('cf-ent-local').value.trim(),
    CLI_ENT_CODPOS:document.getElementById('cf-ent-cp').value.trim(),
    CLI_ENT_PROVIN:document.getElementById('cf-ent-prov').value,
    CLI_TELEF:document.getElementById('cf-tel').value.trim(),
    CLI_EMAIL:document.getElementById('cf-email').value.trim(),
    CLI_VEND:document.getElementById('cf-vend').value,
    CLI_EXPRE:document.getElementById('cf-expre').value,
    CLI_CUIT:document.getElementById('cf-cuit').value.trim(),
    CLI_IVA:document.getElementById('cf-iva').value,
    CLI_CONPAG:document.getElementById('cf-conpag').value,
    CLI_DTO:(window._ce==='M' && CLIS[cliSelIdx] ? (CLIS[cliSelIdx].CLI_DTO||0) : 0),
    CLI_PERCEP:_cliPercep.slice(),
    CLI_NROIB:document.getElementById('cf-nroib').value.trim(),
    CLI_TIPOIB:document.getElementById('cf-tipoib').value,
    // Percepción IIBB: ya no se marca acá (se maneja con las percepciones del cliente); se conserva lo que tenía
    CLI_PERCIB:(window._ce==='M' && CLIS[cliSelIdx] ? CLIS[cliSelIdx].CLI_PERCIB : null),
    CLI_OBS:document.getElementById('cf-obs').value.trim(),
    CLI_ICRED:parseFloat(document.getElementById('cf-icred').value)||0,
    CLI_FCRED:document.getElementById('cf-fcred').value||null,
    CLI_CATE:document.getElementById('cf-cate').value,
    CLI_ABC:document.getElementById('cf-grupo').value,     // Grupo de Compras
    CLI_INCOB:document.getElementById('cf-inc').value==='1',
    CLI_PREINC:false,     // Pre-incobrable eliminado (Ricardo, Nov 2026)
    CLI_NODAR:document.getElementById('cf-nodar').value==='1',
  };
  if(window._ce==='A'){
    if(CLIS.find(c=>String(c.CLI_CODIGO||'').trim()===cod)){toast('Código ya existe','err');return;}
    // El server rechaza el alta si el código ya existe (otro usuario pudo darlo de alta recién)
    syncSaving();
    try{ await apiPost('/clientes/guardar', { cliente: d, nuevo: true }); syncOk(); }
    catch(e){ syncErr(); toast(e.message||'No se pudo grabar','err'); return; }
    CLIS.unshift(d);cliSelIdx=0;toast('Cliente dado de alta','scs');
    cliCerrarEditor();renderClis();
    return;
  }
  CLIS[cliSelIdx]=d;toast('Cliente modificado','scs');
  sbSaveCli(d);cliCerrarEditor();renderClis();
}
function printCli(){
  const list=filtClis();
  const rows=list.map(c=>`<tr><td style="font-family:monospace">${esc(c.CLI_CODIGO)}</td><td>${esc(c.CLI_RAZON||'')}</td><td>${esc(c.CLI_DOMIC||'')}</td><td>${esc(c.CLI_LOCAL||'')}</td><td style="font-family:monospace">${esc(c.CLI_CUIT||'')}</td><td>${IVA[c.CLI_IVA]||'—'}</td><td>${esc(c.CLI_CONPAG||'')}</td></tr>`).join('');
  openPrint('👥 Listado de Clientes',`<table><thead><tr><th>CÓDIGO</th><th>RAZÓN SOCIAL</th><th>DOMICILIO</th><th>LOCALIDAD</th><th>CUIT</th><th>IVA</th><th>COND.PAGO</th></tr></thead><tbody>${rows}</tbody></table>`,list.length);
}

// Botón "Filtros ▾": muestra cuántos hay puestos y se pinta si hay alguno
function cliFiltrosCant(){
  const n=['cli-prov','cli-vend','cli-cate','cli-grupo'].filter(id=>document.getElementById(id)?.value).length;
  const b=document.getElementById('cli-fbtn'); if(!b) return;
  b.textContent = n ? `🔽 Filtros (${n}) ▾` : '🔽 Filtros ▾';
  b.classList.toggle('tb-act', !!n);
}
function cliLimpiarFiltros(){
  ['cli-prov','cli-vend','cli-cate','cli-grupo'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
  renderClis();
}
