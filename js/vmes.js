// ═══════════════════════════════════════════════════════════
// VENTAS MENSUALES x ARTÍCULO
// ═══════════════════════════════════════════════════════════

// Código a mostrar: los CASIO por su código Casio (provisorio, Ricardo Dic 2026)
function _vmCod(r){ return (String(r.marca||'').toUpperCase().includes('CASIO') && r.codcasio) ? r.codcasio : r.cod; }
let _vmesRows = [], _vmesMonths = [], _vmesFiltrado = false, _vmesCostoOculto = false;
const VMES_MES3 = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];

function vmesMonths(n){
  const t=new Date(); let y=t.getFullYear(), m=t.getMonth(); // m: 0-11
  const arr=[];
  for(let i=0;i<n;i++){
    let mm=m-i, yy=y;
    while(mm<0){ mm+=12; yy--; }
    arr.push({ key:`${yy}-${String(mm+1).padStart(2,'0')}`, label:VMES_MES3[mm] });
  }
  return arr; // más reciente primero
}

function vmesRenderMarcas(){
  const box=document.getElementById('vmes-marcas'); if(!box) return;
  const marc=(TABLAS['MARC']||[]);
  box.innerHTML = marc.length
    ? marc.map(m=>`<label style="display:flex;align-items:center;gap:4px;font-size:12px;color:var(--txt);cursor:pointer">
        <input type="checkbox" value="${esc(m.CODIGO)}" style="accent-color:var(--acc);cursor:pointer"> ${esc(m.CODIGO)}</label>`).join('')
    : '<span style="color:var(--t3);font-size:12px">No hay marcas cargadas.</span>';
  vmesMarcasCant();
}
function vmesSetAllMarcas(on){ document.querySelectorAll('#vmes-marcas input').forEach(c=>c.checked=on); vmesMarcasCant(); }

// ── Filtros de cliente y vendedor ─────────────────────────
// Al elegir uno de los dos, el listado deja de ser "qué hay" y pasa a ser
// "qué le vendí a este". Por eso se ocultan Stock y los datos del despacho:
// no son del cliente, y mostrarlos confunde.
function vmesFillFiltros(){
  const cli=document.getElementById('vmes-cli');
  const dl=document.getElementById('vmes-cli-list');
  const sv=document.getElementById('vmes-vend');

  // La RAZÓN SOCIAL va primero: el datalist del navegador filtra por el
  // principio del texto, así que con el código adelante no se puede buscar
  // por nombre. Y autocomplete off para no ofrecer los últimos escritos.
  if(dl) dl.innerHTML=(CLIS||[]).map(c=>
    `<option value="${esc((c.CLI_RAZON||'').trim())} — ${esc((c.CLI_CODIGO||'').trim())}">`).join('');
  if(cli){ cli.setAttribute('autocomplete','off'); cli.removeAttribute('name'); cli.disabled=false; }

  if(sv && sv.options.length<=1){
    sv.innerHTML='<option value="">Todos los vendedores</option>'+
      (TABLAS['VEND']||[]).map(v=>`<option value="${esc(v.CODIGO)}">${esc(v.CODIGO)} — ${esc(v.DETALLE)}</option>`).join('');
  }
  if(sv) sv.disabled=false;
  [['vmes-rubro','RUBR','Todos los rubros'],['vmes-srub','SRUB','Todos los subrubros']].forEach(([id,k,t])=>{
    const e=document.getElementById(id);
    if(e && e.options.length<=1) e.innerHTML=`<option value="">${t}</option>`+
      (TABLAS[k]||[]).map(x=>`<option value="${esc(x.CODIGO)}">${esc(x.CODIGO)} — ${esc(x.DETALLE)}</option>`).join('');
  });

  // Cliente y vendedor son EXCLUYENTES: un cliente pertenece a un vendedor,
  // combinarlos no aporta nada. Se ATENÚA el otro, no se deshabilita:
  // deshabilitar el input rompe el desplegable del datalist.
  if(cli && !cli._vmesSync){
    cli._vmesSync=true;
    ['input','change','keyup','search','blur'].forEach(ev=>cli.addEventListener(ev, vmesSyncFiltros));
  }
  if(sv && !sv._vmesSync){
    sv._vmesSync=true;
    sv.addEventListener('change', function(){ if(sv.value && cli) cli.value=''; vmesSyncFiltros(); });
  }
  vmesSyncFiltros();
  vmesFiltrosCant();
}

function vmesSyncFiltros(){
  const cli=document.getElementById('vmes-cli'), sv=document.getElementById('vmes-vend');
  if(!cli||!sv) return;
  const hayCli=!!vmesCliCod(), hayVend=!!(sv.value||'').trim();
  sv.style.opacity  = hayCli ? .45 : 1;
  cli.style.opacity = hayVend ? .45 : 1;
  cli.placeholder   = hayVend ? '(vendedor seleccionado)' : 'Todos los clientes';
  if(hayCli && sv.value) sv.value='';
}

// Código de cliente a partir del input. El valor visible es "Razón — CÓDIGO".
// Devuelve '' si no matchea ninguno: no se filtra por texto suelto.
function vmesCliCod(){
  const val=(document.getElementById('vmes-cli')?.value||'').trim();
  if(!val) return '';
  const cod=(val.split('—').pop()||'').trim().toUpperCase();
  let c=(CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toUpperCase()===cod);
  if(!c) c=(CLIS||[]).find(x=>(x.CLI_RAZON||'').trim().toUpperCase()===val.toUpperCase());
  if(!c) c=(CLIS||[]).find(x=>(x.CLI_CODIGO||'').trim().toUpperCase()===val.toUpperCase());
  return c ? (c.CLI_CODIGO||'').trim() : '';
}
function vmesLimpiarCli(){
  const cli=document.getElementById('vmes-cli'), sv=document.getElementById('vmes-vend');
  if(cli){ cli.value=''; cli.disabled=false; }
  if(sv){ sv.value=''; sv.disabled=false; }
  vmesSyncFiltros();
  if(cli) cli.focus();
}

// El cálculo lo hace el SERVER (/informes/vmes). Antes se bajaban los ~27.000
// fac_items al navegador y se cruzaban en memoria: tardaba lo mismo con filtro
// que sin él, porque el filtro se aplicaba al final. Ahora el server filtra las
// facturas ANTES de traer los ítems, así que con un cliente es inmediato.
// Parámetros del listado según lo que está elegido en pantalla (meses, marcas,
// cliente, vendedor, rubro, subrubro)
function _vmesQsActual(){
  const n=parseInt(document.getElementById('vmes-meses').value)||6;
  const marcas=[...document.querySelectorAll('#vmes-marcas input:checked')].map(c=>c.value);
  const cli=vmesCliCod();
  const vend=(document.getElementById('vmes-vend')?.value||'').trim();
  const qs=['meses='+n, 'marcas='+encodeURIComponent(marcas.join(','))];
  if(cli)  qs.push('cli='+encodeURIComponent(cli));
  if(vend) qs.push('vend='+encodeURIComponent(vend));
  const rub=(document.getElementById('vmes-rubro')?.value||'').trim(), srub=(document.getElementById('vmes-srub')?.value||'').trim();
  if(rub)  qs.push('rubro='+encodeURIComponent(rub));
  if(srub) qs.push('srub='+encodeURIComponent(srub));
  return qs.join('&');
}
let _vmesQsUsado='';
async function vmesGenerar(){
  const n=parseInt(document.getElementById('vmes-meses').value)||6;
  const marcas=[...document.querySelectorAll('#vmes-marcas input:checked')].map(c=>c.value);
  const status=document.getElementById('vmes-status');
  if(!marcas.length){ toast('Seleccioná al menos una marca','err'); return; }

  const cli=vmesCliCod();
  const vend=(document.getElementById('vmes-vend')?.value||'').trim();

  if(status) status.textContent='Calculando…';
  try{
    const qs=['meses='+n, 'marcas='+encodeURIComponent(marcas.join(','))];
    if(cli)  qs.push('cli='+encodeURIComponent(cli));
    if(vend) qs.push('vend='+encodeURIComponent(vend));
    const rub=(document.getElementById('vmes-rubro')?.value||'').trim(), srub=(document.getElementById('vmes-srub')?.value||'').trim();
    if(rub)  qs.push('rubro='+encodeURIComponent(rub));
    if(srub) qs.push('srub='+encodeURIComponent(srub));
    const r=await apiGet('/informes/vmes?'+qs.join('&'));
    if(r.ok) _vmesQsUsado=_vmesQsActual();
    if(!r.ok){ toast(r.error||'Error al generar','err'); if(status) status.textContent=''; return; }

    _vmesRows=r.filas||[]; _vmesMonths=r.meses||[]; _vmesFiltrado=!!r.filtrado; _vmesCostoOculto=!!r.costoOculto;
    vmesRender(_vmesRows, _vmesMonths);
    if(status){
      const quien=[];
      if(cli)  quien.push('cliente '+cli);
      if(vend) quien.push('vendedor '+vend);
      status.textContent=`${_vmesRows.length} artículo(s)`+(quien.length?' · '+quien.join(' · '):'');
    }
  }catch(e){
    console.error('vmesGenerar:', e);
    toast('Error al generar el listado','err');
    if(status) status.textContent='';
  }
}

function vmesRender(rows, months){
  const head=document.getElementById('vmes-thead');
  const body=document.getElementById('vmes-body');
  if(!head||!body) return;
  // Con filtro de cliente/vendedor se ocultan Stock y los datos del despacho:
  // no son de ese cliente y mostrarlos confunde. Queda "qué le vendí, mes a mes".
  const filt=_vmesFiltrado;
  const grid = filt
    ? `120px ${months.map(()=>'58px').join(' ')} 72px 100px`
    : `120px ${months.map(()=>'58px').join(' ')} 72px 64px 132px 100px${_vmesCostoOculto?'':' 78px 70px 92px 110px'}`;   // FOB/gasto/costo sólo si el grupo los ve
  head.style.gridTemplateColumns=grid;
  head.innerHTML=
    // La MARCA no se muestra en la grilla, sólo en el Excel (Ricardo, Dic 2026)
    `<span>Código</span>`
    + months.map(m=>`<span style="text-align:right">${m.label}</span>`).join('')
    + (filt
        ? `<span style="text-align:right">Total</span><span style="text-align:right">Precio</span>`
        : `<span style="text-align:right">Stock</span><span style="text-align:right;background:#000;color:#fff;font-weight:700;padding:0 4px;border-radius:2px">REPO</span><span style="text-align:center;background:#0a3d6b;color:#fff;font-weight:700;padding:0 4px;border-radius:2px" title="Fecha y cantidad del último ingreso">Último Ingreso</span><span style="text-align:right">Precio</span>${_vmesCostoOculto?'':'<span style="text-align:right">FOB</span><span style="text-align:right">Gasto2</span><span style="text-align:right">Costo2</span><span style="text-align:right" title="Costo2 × Stock">Total</span>'}`);
  if(!rows.length){ body.innerHTML='<div class="empty">Sin resultados — probá otras marcas, otro cliente o más meses.</div>'; return; }
  const numF=v=>(v||0).toLocaleString('es-AR');
  const fdate=d=>{ if(!d) return ''; const p=d.substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0].slice(-2)}`:''; };
  body.innerHTML=rows.map(r=>{
    const tot=r.mes.reduce((s,q)=>s+q,0);
    return `<div class="tr-art" style="grid-template-columns:${grid}">
      <span class="col-cod" style="color:var(--acc)" title="${esc(r.cod)}">${esc(_vmCod(r))}</span>
      ${r.mes.map(q=>`<span style="text-align:right;font-family:var(--mono)">${q?numF(q):''}</span>`).join('')}
      ${filt
        ? `<span style="text-align:right;font-family:var(--mono);font-weight:600;color:var(--grn)">${numF(tot)}</span>
           <span style="text-align:right;font-family:var(--mono)">${reciFmt(r.precio)}</span>`
        : `<span style="text-align:right;font-family:var(--mono);${r.stock>0?'color:var(--grn);font-weight:600':''}">${numF(r.stock)}</span>
           <span style="text-align:right;font-family:var(--mono);font-weight:700">${r.repo?numF(r.repo):''}</span>
           <span style="display:flex;justify-content:space-between;gap:6px;font-family:var(--mono);font-weight:700;background:rgba(10,61,107,.13);border-radius:3px;padding:0 6px">${r.dfec||r.ding?`<span>${fdate(r.dfec)}</span><span>${r.ding?numF(r.ding):''}</span>`:''}</span>
           <span style="text-align:right;font-family:var(--mono)">${reciFmt(r.precio)}</span>
           ${_vmesCostoOculto?'':`<span style="text-align:right;font-family:var(--mono)">${reciFmt(r.fob)}</span>
           <span style="text-align:right;font-family:var(--mono)">${reciFmt(r.gas2)}</span>
           <span style="text-align:right;font-family:var(--mono)">${reciFmt(r.costo)}</span>
           <span style="text-align:right;font-family:var(--mono);font-weight:600">${(r.costo&&r.stock)?reciFmt((Number(r.costo)||0)*(Number(r.stock)||0)):''}</span>`}`}
    </div>`;
  }).join('') + _vmesTotales(rows, months, grid, filt, numF);
  // Títulos alineados con los datos aunque aparezca la barra de desplazamiento
  head.style.paddingRight=(12 + body.offsetWidth - body.clientWidth)+'px';
  head.scrollLeft=body.scrollLeft;
}

// Renglón de TOTALES al pie, siempre visible (Ricardo, 29/12/2026). Se suman
// las cantidades (meses, total, stock, REPO, último ingreso); precio, FOB,
// gasto y costo son unitarios y no se suman.
function _vmesTotales(rows, months, grid, filt, numF){
  const sm=months.map((_,i)=>rows.reduce((s,r)=>s+(r.mes[i]||0),0));
  const S=k=>rows.reduce((s,r)=>s+(Number(r[k])||0),0);
  const c=v=>`<span style="text-align:right;font-family:var(--mono);font-weight:700">${v?numF(v):''}</span>`;
  return `<div class="tr-art" style="grid-template-columns:${grid};position:sticky;bottom:0;z-index:2;background:var(--s2,#eef2fb);border-top:2px solid var(--acc);font-weight:700">
    <span>TOTAL</span>
    ${sm.map(c).join('')}
    ${filt
      ? c(sm.reduce((a,b)=>a+b,0))+'<span></span>'
      : c(S('stock'))+c(S('repo'))
        +`<span style="display:flex;justify-content:flex-end;font-family:var(--mono);font-weight:700;padding:0 6px">${S('ding')?numF(S('ding')):''}</span>`
        +'<span></span>'+(_vmesCostoOculto?'':'<span></span><span></span><span></span>'
          +`<span style="text-align:right;font-family:var(--mono);font-weight:700">${reciFmt(rows.reduce((s,r)=>s+(Number(r.costo)||0)*(Number(r.stock)||0),0))}</span>`)}
  </div>`;
}

// Pide un número en un cartel central (Enter acepta, Esc cancela). Devuelve null si cancela.
function _vmPedirNumero(titulo, texto, valor){
  return new Promise(res=>{
    const ov=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;z-index:9600;background:rgba(10,20,40,.45);display:flex;align-items:center;justify-content:center';
    ov.innerHTML=`<div style="background:var(--s1);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.35);padding:20px 24px;width:min(380px,90vw)">
      <div style="font-weight:700;font-size:16px;margin-bottom:6px">${esc(titulo)}</div>
      <div style="font-size:13px;color:var(--t2);margin-bottom:12px">${texto}</div>
      <input class="finp" inputmode="decimal" style="width:100%;font-size:18px;text-align:right;font-family:var(--mono)" value="${esc(String(valor??''))}">
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-x="no">Cancelar</button><button class="btn pri" data-x="si">Aceptar</button></div></div>`;
    document.body.appendChild(ov);
    const inp=ov.querySelector('input'); setTimeout(()=>{ inp.focus(); inp.select(); },30);
    const fin=ok=>{ const v=ok?(typeof sgvParseNum==='function'?sgvParseNum(inp.value):parseFloat(String(inp.value).replace(',','.'))):null; ov.remove(); res(ok&&v>0?v:null); };
    ov.querySelector('[data-x="si"]').onclick=()=>fin(true);
    ov.querySelector('[data-x="no"]').onclick=()=>fin(false);
    inp.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); fin(true); } if(e.key==='Escape'){ e.preventDefault(); fin(false); } });
  });
}

// ── Salida a Excel (.xlsx con ExcelJS) ────────────────────
function vmesLoadExcelJS(){
  if(typeof ExcelJS!=='undefined') return Promise.resolve();
  const urls=[
    'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js',
    'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',
    'https://unpkg.com/exceljs@4.4.0/dist/exceljs.min.js'
  ];
  return new Promise((resolve,reject)=>{
    let i=0;
    const tryNext=()=>{
      if(typeof ExcelJS!=='undefined') return resolve();
      if(i>=urls.length) return reject(new Error('No se pudo cargar ExcelJS'));
      const sc=document.createElement('script');
      sc.src=urls[i++];
      sc.onload=()=>resolve();
      sc.onerror=()=>{ sc.remove(); tryNext(); };
      document.head.appendChild(sc);
    };
    tryNext();
  });
}

async function vmesExportar(){
  // El Excel sale con lo que está FILTRADO en pantalla: si se cambió un filtro
  // (rubro, marca, vendedor…) y no se volvió a Generar, se genera solo antes (Dic 2026)
  if(!_vmesRows.length || _vmesQsActual()!==_vmesQsUsado) await vmesGenerar();
  if(!_vmesRows.length){ toast('Sin artículos para exportar con esos filtros','err'); return; }
  const status=document.getElementById('vmes-status');
  try{
    if(status) status.textContent='Generando Excel…';
    await vmesLoadExcelJS();
  }catch(e){ console.error(e); toast('No se pudo cargar Excel (¿sin conexión?)','err'); if(status) status.textContent=''; return; }

  // Ordenado por MARCA y RUBRO, con un renglón finito negro entre grupos (Ricardo, Dic 2026)
  const _rubDe={}; (typeof ARTS!=='undefined'?ARTS:[]).forEach(x=>{ _rubDe[(x.ART_COD||'').trim()]=(x.ART_RUB||'').trim(); });
  const rubro=r=>_rubDe[(r.cod||'').trim()]||'';
  // COSTO EN PESOS (Ricardo, Dic 2026): Casio con el dólar CASIO, el resto con el dólar ADUANA.
  // Los dos van en la FILA 1 del Excel (salen de Monedas) y se pueden cambiar ahí: recalcula todo.
  let cotAdu=null, cotCasio=null;
  const conPesos=!_vmesCostoOculto && !_vmesFiltrado;
  if(conPesos){
    try{ if(typeof sgvTablaFresca==='function') await sgvTablaFresca('MONE'); }catch(e){}
    const mon=cod=>{ const m=((typeof TABLAS!=='undefined'&&TABLAS['MONE'])||[]).find(x=>x.CODIGO===cod); return m?(parseFloat(m.STRING2)||0):0; };
    cotCasio=mon('C'); cotAdu=mon('A');
  }
  const rows=_vmesRows.slice().sort((a,b)=> (a.marca||'').localeCompare(b.marca||'') || rubro(a).localeCompare(rubro(b)) || a.cod.localeCompare(b.cod));
  const months=_vmesMonths;
  const nM=months.length;
  const fdate=d=>{ if(!d) return ''; const p=d.substring(0,10).split('-'); return p.length===3?`${p[2]}/${p[1]}/${p[0].slice(-2)}`:''; };

  const ORANGE='FFFFA500', BLACK='FF000000';
  const orangeFill={type:'pattern',pattern:'solid',fgColor:{argb:ORANGE}};
  const blackFill ={type:'pattern',pattern:'solid',fgColor:{argb:BLACK}};
  const thin={style:'thin',color:{argb:BLACK}};
  const allB={top:thin,left:thin,right:thin,bottom:thin};

  // columnas: ... Stock | [COLUMNA NEGRA ~1cm] | DFec ...
  const filt=_vmesFiltrado;
  const headers = filt
    ? ['Marca','Código', ...months.map(m=>m.label), 'Total','', 'Precio']
    : ['Marca','Código', ...months.map(m=>m.label), 'Total','Stock','REPO','', 'Fecha','Cant.','Precio', ...(_vmesCostoOculto?[]:['FOB','Gasto2','Costo2','','Costo $','','IVA %',10,5,'Rentabilidad','',24,'IMPORTE','',24,'IMPORTE','','Importe Final','Márgen'])];
  const widths = filt
    ? [10,16, ...months.map(()=>8), 10, 1, 12]
    : [10,16, ...months.map(()=>8), 10, 9, 9, 1, 10,9,12, ...(_vmesCostoOculto?[]:[10,9,11,1,15,1,7,15,11,13,1,12,14,1,13,14,1,15,11])];

  const wb=new ExcelJS.Workbook();
  const ws=wb.addWorksheet('Ventas mensuales');
  ws.columns=widths.map(w=>({width:w}));

  // posiciones (1-based)
  // Sin PR; REPO va después de Stock (sólo sin filtro)
  // Sin filtro: Total del período (gris) antes del Stock (Ricardo, Dic 2026)
  const cM0=3, cMn=2+nM;
  const cTotal = filt ? null : 3+nM;
  const cStock = filt ? 3+nM : 4+nM;
  const cRepo = filt ? null : 5+nM;
  const off = filt ? 0 : 2;
  const GRIS={type:'pattern',pattern:'solid',fgColor:{argb:'FFD9D9D9'}};
  const cBlack=4+nM+off, cDFec=5+nM+off, cDIng=6+nM+off, cPrecio=7+nM+off, cFob=8+nM+off, cGas=9+nM+off, cCosto=10+nM+off;
  const cBlack2=conPesos?11+nM+off:null, cPesos=conPesos?12+nM+off:null, cBlack3=conPesos?13+nM+off:null;
  const k=c=>conPesos?c+nM+off:null;
  const cIva=k(14), cIibb=k(15), cComi=k(16), cRent=k(17), cBlack4=k(18), cDto=k(19), cDtoImp=k(20),
        cBlack5=k(21), cRem=k(22), cRemImp=k(23),
        cBlack6=k(24), cFinal=k(25), cMargen=k(26);   // Importe Final (lo escribe el usuario) y su márgen — Dic 2026
  const CELESTE={type:'pattern',pattern:'solid',fgColor:{argb:'FFDDEBF7'}};
  const NARANJA={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFC000'}};
  // Datos del artículo para la rentabilidad: IVA % y moneda del precio de lista
  const _artDe={}; (typeof ARTS!=='undefined'?ARTS:[]).forEach(x=>{ _artDe[(x.ART_COD||'').trim()]=x; });
  const _cotMon=cod=>{ if(!cod||cod==='P') return 1; const m=((typeof TABLAS!=='undefined'&&TABLAS['MONE'])||[]).find(x=>x.CODIGO===cod); return m?(parseFloat(m.STRING2)||1):1; };
  const YELLOW={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFFF00'}};
  const negras=[cBlack,cBlack2,cBlack3,cBlack4,cBlack5,cBlack6].filter(Boolean);
  const totalCols=headers.length;

  // FILA 1 (sin filtro): dólares (azul) y títulos agrupados (naranja) — Ricardo, Dic 2026
  const HR = filt ? 1 : 2;          // fila de los títulos de columna
  if(!filt){
    const b1=ws.addRow([]);
    const AZUL={type:'pattern',pattern:'solid',fgColor:{argb:'FF0A3D6B'}}, BLANCA={bold:true,color:{argb:'FFFFFFFF'}};
    const azul=(c,v,fmt)=>{ const x=b1.getCell(c); x.value=v; x.fill=AZUL; x.font=BLANCA; x.alignment={horizontal:'center',vertical:'middle'}; x.border=allB; if(fmt) x.numFmt=fmt; };
    const nar=(c,v)=>{ const x=b1.getCell(c); x.value=v; x.fill=orangeFill; x.font={bold:true,color:{argb:'FF000000'}}; x.alignment={horizontal:'center',vertical:'middle'}; x.border=allB; };
    if(conPesos){
      azul(1,'Dólar CASIO'); azul(2,cotCasio||0,'#,##0.00');
      azul(cCosto,'Dólar ADUANA'); azul(cPesos,cotAdu||0,'#,##0.00');
      nar(cIibb,'OTROS'); nar(cComi,'COMI');
    }
    ws.mergeCells(1,cDFec,1,cDIng); nar(cDFec,'ULTIMO INGRESO');
    b1.getCell(cDFec).font={bold:true,size:8,color:{argb:'FF000000'}};   // letra chica: no ensancha las columnas (Dic 2026)
  }
  // títulos: negrita + centrados + fondo naranja (col negra va negra)
  const hr=ws.addRow(headers);
  if(cIibb){ hr.getCell(cIibb).numFmt='0"%"'; }
  if(cComi){ hr.getCell(cComi).numFmt='0"%"'; }
  if(cDto){ hr.getCell(cDto).numFmt='"Dto. "0"%"'; }
  if(cRem){ hr.getCell(cRem).numFmt='"Remito "0"%"'; }
  hr.eachCell({includeEmpty:true},(cell,col)=>{
    cell.font={bold:true};
    cell.alignment={horizontal:'center',vertical:'middle'};
    cell.fill = col===cTotal?GRIS:(negras.includes(col)||col===cRepo)?blackFill:((col===cRent||col===cDto||col===cDtoImp)?{type:'pattern',pattern:'solid',fgColor:{argb:'FFFFFF00'}}:(col===cRem||col===cRemImp)?{type:'pattern',pattern:'solid',fgColor:{argb:'FFFFC000'}}:col===cFinal?CELESTE:col===cMargen?{type:'pattern',pattern:'solid',fgColor:{argb:'FFFFFF00'}}:orangeFill);
    if(col===cRepo) cell.font={bold:true,color:{argb:'FFFFFFFF'}};
    cell.border=allB;
  });

  let prevGrupo=null, _maxMonto=0, _maxPesos=0, _maxLista=0;
  rows.forEach(r=>{
    // separador entre marca/rubro: fila negra finita a todo el ancho
    const grupo=(r.marca||'')+'|'+rubro(r);
    if(prevGrupo!==null && grupo!==prevGrupo){
      const sep=ws.addRow([]); sep.height=4;
      for(let i=1;i<=totalCols;i++){ sep.getCell(i).fill=blackFill; sep.getCell(i).border=allB; }
    }
    prevGrupo=grupo;

    const vals = filt
      ? [ r.marca, _vmCod(r), ...r.mes.map(q=>q||null),
          r.mes.reduce((s,q)=>s+q,0)||0, '', r.precio||0 ]
      : [ r.marca, _vmCod(r), ...r.mes.map(q=>q||null),
          r.mes.reduce((s,q)=>s+q,0)||0, r.stock||0, r.repo||null, '', fdate(r.dfec), r.ding||null,
          r.precio||0, ...(_vmesCostoOculto?[]:[r.fob||0, r.gas2||0, r.costo||0,
            '', null, '',
            (()=>{ const a=_artDe[(r.cod||'').trim()]; return (a&&a.ART_IVA!=null&&a.ART_IVA!=='')?Number(a.ART_IVA):21; })(), null, null, null, '', null, null, '', null, null]) ];
    const row=ws.addRow(vals);
    for(let i=cM0;i<=cMn;i++){ row.getCell(i).numFmt='#,##0'; row.getCell(i).alignment={horizontal:'right'}; }
    row.getCell(cStock).numFmt='#,##0'; row.getCell(cStock).alignment={horizontal:'right'};
    if(cTotal){ const t=row.getCell(cTotal); t.numFmt='#,##0'; t.alignment={horizontal:'right'}; t.fill=GRIS; t.font={bold:true}; }
    if(cRepo){ row.getCell(cRepo).numFmt='#,##0'; row.getCell(cRepo).alignment={horizontal:'right'}; row.getCell(cRepo).font={bold:true}; }
    if(filt){
      row.getCell(cDFec).numFmt='#,##0.00'; row.getCell(cDFec).alignment={horizontal:'right'};
    } else {
      row.getCell(cDIng).numFmt='#,##0';  row.getCell(cDIng).alignment={horizontal:'right'};
      (_vmesCostoOculto?[cPrecio]:[cPrecio,cFob,cGas,cCosto]).forEach(ci=>{ row.getCell(ci).numFmt='#,##0.00'; row.getCell(ci).alignment={horizontal:'right'}; });
      row.getCell(cDFec).alignment={horizontal:'center'};
    }
    // fondos naranja en Código y Stock; Precio naranja + negrita
    row.getCell(2).fill=orangeFill;
    row.getCell(cStock).fill=orangeFill;
    if(!filt){ row.getCell(cPrecio).fill=orangeFill; row.getCell(cPrecio).font={bold:true}; }
    // columnas negras separadoras
    negras.forEach(ci=>{ row.getCell(ci).fill=blackFill; });
    if(cPesos){
      const c=row.getCell(cPesos), K=row.getCell(cCosto).address;
      const DOL = String(r.marca||'').toUpperCase().includes('CASIO') ? '$B$1' : ws.getRow(1).getCell(cPesos).address.replace(/([A-Z]+)(\d+)/,'$$$1$$$2');
      c.value={ formula:`${K}*${DOL}` };
      c.numFmt='#,##0.00'; c.alignment={horizontal:'right'}; c.font={bold:true}; c.fill=YELLOW;
      _maxMonto=Math.max(_maxMonto,(r.costo||0)*Math.max(cotCasio||0,cotAdu||0));
      _maxPesos=Math.max(_maxPesos,(r.costo||0)*Math.max(cotCasio||0,cotAdu||0));
    }
    // RENTABILIDAD (Ricardo, Dic 2026) — todo con FÓRMULAS: los % de los títulos
    // (IIBB+OTROS 10, COMI 5, Dto 24, Remito 24) se cambian en el Excel y se recalcula.
    //  · Sin descuento: neto (lista en $ sin IVA) − IIBB+OTROS − COMI, sobre el costo en $.
    //  · Dto.: lo mismo con el precio con descuento. IMPORTE = lista en $ − descuento.
    //  · Remito: ver abajo (se factura la mitad).
    if(cRent){
      const a=_artDe[(r.cod||'').trim()], cm=_cotMon(a?a.ART_MONEDA:'P');
      const abs=c=>ws.getRow(HR).getCell(c).address.replace(/([A-Z]+)(\d+)/,'$$$1$$$2');
      const P=row.getCell(cPrecio).address, C=row.getCell(cPesos).address, I=row.getCell(cIva).address;
      const IB=abs(cIibb), CO=abs(cComi), DP=abs(cDto), RP=abs(cRem);
      const LISTA=`(${P}*${cm})`;                                   // precio de lista en pesos (con IVA)
      _maxMonto=Math.max(_maxMonto,(r.precio||0)*cm);
      _maxLista=Math.max(_maxLista,(r.precio||0)*cm);
      const NETO=`(${LISTA}/(1+${I}/100))`;                          // neto gravado
      row.getCell(cIva).alignment={horizontal:'center'};
      const money=(c,f)=>{ const x=row.getCell(c); x.value={formula:f}; x.numFmt='#,##0.00'; x.alignment={horizontal:'right'}; return x; };
      const pct=(c,f,fill)=>{ const x=row.getCell(c); x.value={formula:f}; x.numFmt='0.0%'; x.font={bold:true}; x.fill=fill; x.alignment={horizontal:'center'}; return x; };
      money(cIibb, `${NETO}*${IB}/100`);
      money(cComi, `${NETO}*${CO}/100`);
      const rc=row.getCell(cRent);
      rc.value={ formula:`IF(${C}>0,(${NETO}*(1-${IB}/100-${CO}/100))/${C}-1,"")` };
      // Con descuento
      pct(cDto, `IF(${C}>0,(${NETO}*(1-${DP}/100)*(1-${IB}/100-${CO}/100))/${C}-1,"")`, YELLOW);
      money(cDtoImp, `${LISTA}*(1-${DP}/100)`).fill=YELLOW;
      // REMITO (Ricardo, Dic 2026):
      //  IMPORTE = lista − descuento − 12% (IVA 21) ó 6% (IVA 10,5)
      //  Se factura la MITAD: GRAVADO = IMPORTE/2; IVA = GRAVADO × IVA%; OTROS = GRAVADO × OTROS%
      //  COMI = IMPORTE × COMI%;  % = (IMPORTE − IVA − OTROS − COMI) / costo − 1
      const EXTRA=`IF(${I}=21,12,IF(${I}=10.5,6,0))`;
      const IMPR=`(${LISTA}*(1-${RP}/100)*(1-${EXTRA}/100))`;
      const NF=`(${IMPR}/2)`;                                         // gravado facturado (la mitad)
      const IVF=`(${NF}*${I}/100)`;                                   // IVA facturado
      pct(cRem, `IF(${C}>0,(${IMPR}-${IVF}-${NF}*${IB}/100-${IMPR}*${CO}/100)/${C}-1,"")`, NARANJA);
      money(cRemImp, IMPR).fill=NARANJA;
      // IMPORTE FINAL (lo escribe el usuario) → MÁRGEN como el REMITO: se factura la
      // MITAD (Ricardo, Dic 2026). GRAVADO = FINAL/2; IVA = GRAVADO × IVA%;
      // OTROS = GRAVADO × OTROS%; COMI = FINAL × COMI%; % = (FINAL − IVA − OTROS − COMI) / costo − 1
      const fc=row.getCell(cFinal); fc.fill=CELESTE; fc.numFmt='#,##0.00'; fc.alignment={horizontal:'right'};
      const FI=fc.address, FG=`(${FI}/2)`;
      pct(cMargen, `IF(OR(${FI}="",${C}<=0),"",(${FI}-${FG}*${I}/100-${FG}*${IB}/100-${FI}*${CO}/100)/${C}-1)`, YELLOW);
      rc.numFmt='0.0%'; rc.font={bold:true}; rc.fill=YELLOW; rc.alignment={horizontal:'center'};
    }
    // borde simple en toda la fila
    for(let i=1;i<=totalCols;i++) row.getCell(i).border=allB;
  });

  // ANCHO MÍNIMO (Ricardo, Dic 2026): cada columna con el ancho justo de su contenido;
  // las negras quedan finitas
  const _negras=new Set(typeof negras!=='undefined'?negras:[]);
  // Monto máximo estimado POR COLUMNA para las que son fórmulas (Dic 2026)
  const _maxCol={}; const _fmt=v=>Number(v||0).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
  if(cPesos) _maxCol[cPesos]=_maxPesos;
  if(cIibb){ _maxCol[cIibb]=_maxLista*0.15; _maxCol[cComi]=_maxLista*0.15; _maxCol[cDtoImp]=_maxLista; _maxCol[cRemImp]=_maxLista; }
  ws._sgvAnchos=true;      // el ancho genérico no la toca
  ws.columns.forEach((col,i)=>{
    const ci=i+1;
    if(_negras.has(ci)){ col.width=1.5; return; }
    let max=0;
    col.eachCell({includeEmpty:false},(cell,rn)=>{
      let v=cell.value, t='';
      if(v && typeof v==='object' && v.formula!==undefined){
        // fórmulas: el ancho sale del monto más grande que puede dar (así no aparece "####")
        t = (cell.numFmt||'').includes('%') ? '-100,0%' : _fmt(_maxCol[ci]!=null?_maxCol[ci]:_maxMonto);
      }
      else if(typeof v==='number'){
        const nf=cell.numFmt||'';
        t = nf.includes('"') ? nf.replace(/"([^"]*)"/g,'$1').replace(/0/g,'').trim()+String(v)
          : v.toLocaleString('es-AR',{minimumFractionDigits:nf.includes('.00')?2:0,maximumFractionDigits:nf.includes('.00')?2:0});
      }
      else t=String(v??'');
      if(cell.isMerged) t='';                           // los títulos unidos de varias columnas no cuentan
      max=Math.max(max,t.length*(rn<=HR?1.1:1));
    });
    col.width=Math.max(3, Math.min(45, Math.ceil(max)+1.5));
  });
  ws.views=[{state:'frozen', ySplit:HR}];

  try{
    if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
    const buf=await wb.xlsx.writeBuffer();
    const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
    a.download='ventas_mensuales_x_articulo'+(filt?'_filtrado':'')+'.xlsx';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    if(status) status.textContent=`${rows.length} artículo(s)`;
  }catch(e){ console.error(e); toast('Error generando el Excel','err'); if(status) status.textContent=''; }
}

// Barra en un renglón (Nov 2026): los botones Marcas y Filtros muestran
// cuántos hay elegidos y se pintan si hay alguno
function vmesMarcasCant(){
  const n=document.querySelectorAll('#vmes-marcas input:checked').length;
  const b=document.getElementById('vmes-mbtn'); if(!b) return;
  b.textContent = n ? `🏷 Marcas (${n}) ▾` : '🏷 Marcas ▾';
  b.classList.toggle('tb-act', !!n);
}
function vmesFiltrosCant(){
  const n=['vmes-vend','vmes-rubro','vmes-srub'].filter(id=>document.getElementById(id)?.value).length;
  const b=document.getElementById('vmes-fbtn'); if(!b) return;
  b.textContent = n ? `🔽 Filtros (${n}) ▾` : '🔽 Filtros ▾';
  b.classList.toggle('tb-act', !!n);
  // Si ya hay un listado en pantalla, se actualiza solo con el filtro nuevo (Dic 2026)
  if(_vmesRows.length && _vmesQsUsado && _vmesQsActual()!==_vmesQsUsado) vmesGenerar();
}
function vmesLimpiarFiltros(){
  ['vmes-vend','vmes-rubro','vmes-srub'].forEach(id=>{ const e=document.getElementById(id); if(e) e.value=''; });
  vmesSyncFiltros(); vmesFiltrosCant();
}


/* ===========================================================================
   SUGERENCIA DE REPOSICIÓN (Ricardo, Nov 2026)
   Sale de los datos del informe (servidor): ventas por mes, stock, REPO (OC
   pendientes sin derechos pagados) y el último ingreso (fecha y cantidad).
   Por artículo:
   - VENTA MENSUAL: si el último ingreso cae dentro del período, se toma lo
     vendido DESDE ese ingreso dividido los meses que pasaron (así un artículo
     que llegó hace poco no queda subestimado). Si no, el promedio del período,
     contando el mes en curso por los días que van.
   - NECESIDAD = venta mensual × meses a cubrir (3 = un trimestre).
   - SUGERIDO = necesidad − stock − REPO (redondeado hacia arriba).
   - COBERTURA = (stock + REPO) ÷ venta mensual, en meses.
   Se listan sólo los que tienen sugerido > 0, ordenados por código.
   =========================================================================== */
let _vsug=[];
// CÁLCULO "INTELIGENTE" (Ricardo, Nov 2026: "que estime realmente lo que reponer")
//  1) DISCONTINUADOS: si el último ingreso fue hace más de X meses (12 por
//     defecto) se asume que se liquidó y no se repone.
//  2) VENTA MENSUAL REAL:
//     - Si el último ingreso cae en el período y el artículo SE AGOTÓ, se mide
//       cuánto tardó en venderse el ingreso (no se cuentan los meses sin stock,
//       que bajan el promedio aunque no haya habido qué vender).
//     - Si cae en el período y no se agotó: lo vendido desde el ingreso ÷ los
//       meses que pasaron.
//     - Si no: promedio PONDERADO (los últimos 3 meses pesan 60%), para tomar
//       la tendencia.
//  3) BAJA ROTACIÓN: si a ese ritmo un ingreso como el último tarda más de Y
//     meses en venderse (6 por defecto), no se sugiere.
//  4) SUGERIDO = venta mensual × meses a cubrir − stock − REPO.
let _vsExcl={desc:[],lenta:[]};
function _vsCalc(meses, maxSinIng, maxRot){
  const hoy=new Date(), diasMes=new Date(hoy.getFullYear(),hoy.getMonth()+1,0).getDate();
  const fracHoy=Math.max(hoy.getDate()/diasMes, 0.1);
  const nM=_vmesMonths.length, mesesEf=(nM-1)+fracHoy;
  const desdePer=nM?_vmesMonths[nM-1].key+'-01':'';
  const MS=1000*60*60*24*30.44;
  const out=[]; _vsExcl={desc:[],lenta:[]};
  for(const r of _vmesRows){
    const stock=Number(r.stock)||0, repo=Number(r.repo)||0, ding=Number(r.ding)||0;
    const df=String(r.dfec||'').substring(0,10);
    const mesesDesde = df ? Math.max((hoy-new Date(df+'T00:00:00'))/MS, 0.5) : null;
    let rate=0, base='';
    if(df && desdePer && df>=desdePer){
      const mk=df.substring(0,7);
      const cron=_vmesMonths.map((m,i)=>({k:m.key,v:Number(r.mes[i])||0})).filter(x=>x.k>=mk).reverse();   // del ingreso a hoy
      const vend=cron.reduce((t,x)=>t+x.v,0);
      if(stock<=0 && ding>0 && vend>=ding*0.9){
        // Se agotó: cuánto tardó en venderse
        let acum=0, k=0; for(;k<cron.length;k++){ acum+=cron[k].v; if(acum>=ding*0.9) break; }
        // Los datos son MENSUALES: menos de 1 mes no se puede medir (con 0,5 un
        // ingreso del día 31 daba ritmos absurdos, ej. A168WA-3A → 30/mes).
        const diaIng=Number(df.substring(8,10))||1;
        const tVenta=Math.max(k+1-(diaIng-1)/30, 1);
        const maxMes=Math.max(...cron.map(x=>x.v), 0);                   // nunca más que el mejor mes real
        const ritmoAgote=Math.min(ding/tVenta, maxMes);
        const prom=vend/mesesDesde;                                        // lo vendido desde el ingreso ÷ meses
        rate=Math.max(prom, ritmoAgote);
        base=`se agotó: el ingreso se vendió en ${tVenta.toFixed(1)} meses (ritmo ${ritmoAgote.toFixed(1)}/mes; promedio desde el ingreso ${prom.toFixed(1)}/mes; se toma el mayor)`;
      } else { rate=vend/mesesDesde; base=`desde el ingreso (${mesesDesde.toFixed(1)} meses)`; }
    } else if(nM>3){
      const ult3=(Number(r.mes[0])||0)+(Number(r.mes[1])||0)+(Number(r.mes[2])||0);
      const rest=(Number(r.total)||0)-ult3;
      rate=0.6*(ult3/(2+fracHoy)) + 0.4*(rest/(nM-3)); base='promedio ponderado (los últimos 3 meses pesan más)';
    } else { rate=(Number(r.total)||0)/mesesEf; base=`promedio de ${nM} meses`; }
    if(!(rate>0)) continue;
    const sug=Math.ceil(rate*meses-stock-repo);
    if(sug<=0) continue;
    const cob=(stock+repo)/rate;
    const mesesIng = ding ? ding/rate : null;
    const x={ cod:_vmCod(r), codint:r.cod, codcasio:r.codcasio||'', marca:r.marca, des:r.des, dfec:df, ding, mesesIng, rate, stock, repo, cob, sug, base,
      costo:Number(r.costo)||0, impo:sug*(Number(r.costo)||0), mesesDesde };
    if(mesesDesde!==null && mesesDesde>maxSinIng){ x.motivo=`último ingreso hace ${Math.round(mesesDesde)} meses`; _vsExcl.desc.push(x); continue; }
    if(mesesIng!==null && mesesIng>maxRot){ x.motivo=`vender un ingreso como el último tarda ${mesesIng.toFixed(1)} meses`; _vsExcl.lenta.push(x); continue; }
    out.push(x);
  }
  const ord=(a,b)=>String(a.cod||'').localeCompare(String(b.cod||''));   // por código (Ricardo, Nov 2026)
  out.sort(ord); _vsExcl.desc.sort(ord); _vsExcl.lenta.sort(ord);
  return out;
}
function vmesSugerencia(){
  if(!_vmesRows.length){ toast('Generá el listado primero','err'); return; }
  if(_vmesFiltrado){ toast('La sugerencia se calcula sin filtro de cliente ni vendedor','err'); return; }
  document.getElementById('vsug-ov')?.remove();
  const ov=document.createElement('div'); ov.id='vsug-ov';
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px';
  ov.innerHTML=`<div style="background:var(--s1);border-radius:12px;width:100%;max-width:1250px;height:90vh;display:flex;flex-direction:column;box-shadow:0 12px 40px rgba(0,0,0,.35);overflow:hidden">
    <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--b1);flex-wrap:wrap">
      <span style="font-weight:600;color:var(--acc)">🛒 Sugerencia de Reposición</span>
      <label style="font-size:12px;color:var(--t2);margin-left:10px">Meses a cubrir</label>
      <input id="vsug-meses" class="finp" type="number" min="1" max="12" step="1" value="3" style="width:56px;text-align:right" onchange="vmesSugRender()">
      <label style="font-size:12px;color:var(--t2)" title="Si el último ingreso es más viejo, se toma como discontinuado/liquidado">Discontinuado si no ingresa hace</label>
      <input id="vsug-maxing" class="finp" type="number" min="3" max="60" step="1" value="12" style="width:56px;text-align:right" onchange="vmesSugRender()"><span style="font-size:12px;color:var(--t2)">meses</span>
      <label style="font-size:12px;color:var(--t2)" title="Si a ese ritmo un ingreso como el último tarda más en venderse, no se sugiere">Baja rotación si el ingreso tarda más de</label>
      <input id="vsug-maxrot" class="finp" type="number" min="1" max="36" step="1" value="6" style="width:56px;text-align:right" onchange="vmesSugRender()"><span style="font-size:12px;color:var(--t2)">meses</span>
      <span id="vsug-res" style="font-size:12px;color:var(--t2)"></span>
      <span style="margin-left:auto;display:flex;gap:6px"><button class="btn" onclick="vmesSugDisponibilidad()" title="Importar el Excel con lo que el proveedor tiene disponible">📦 Disponibilidad</button><button class="btn" onclick="vmesSugPrint()">🖨 Imprimir</button>
        <button class="btn" onclick="vmesSugExcel()">⬇ Excel</button>
        <button class="btn" onclick="document.getElementById('vsug-ov').remove()">✕</button></span>
    </div>
    <div style="padding:6px 16px;font-size:11px;color:var(--t3);border-bottom:1px solid var(--b1)">Venta mensual: si el último ingreso se agotó, cuánto tardó en venderse; si no, lo vendido desde el ingreso; si el ingreso es anterior al período, promedio con más peso en los últimos 3 meses. Sugerido = venta mensual × meses − stock − REPO. No se sugieren los discontinuados ni los de baja rotación (van abajo, aparte). Pasá el mouse por un renglón para ver cómo se calculó.</div>
    <div id="vsug-body" style="flex:1;overflow:auto"></div>
  </div>`;
  document.body.appendChild(ov);
  ov.onclick=e=>{ if(e.target===ov) ov.remove(); };
  ov.addEventListener('keydown',e=>{ if(e.key==='Escape') ov.remove(); });
  vmesSugRender();
}
const _vsCols='120px 70px minmax(160px,1fr) 70px 50px 60px 70px 55px 50px 60px 72px 72px 100px';
const _vsN=(n,d=0)=>(Number(n)||0).toLocaleString('es-AR',{minimumFractionDigits:d,maximumFractionDigits:d});
const _vsF=d=>{ if(!d) return '—'; const p=d.split('-'); return `${p[2]}/${p[1]}/${p[0].slice(-2)}`; };
function vmesSugRender(){
  const m=Math.min(12,Math.max(1,parseInt(document.getElementById('vsug-meses')?.value)||3));
  const mi=Math.max(3,parseInt(document.getElementById('vsug-maxing')?.value)||12);
  const mr=Math.max(1,parseInt(document.getElementById('vsug-maxrot')?.value)||6);
  _vsug=_vsCalc(m, mi, mr);
  // Con la DISPONIBILIDAD del proveedor cargada: sólo lo que el proveedor tiene,
  // y el sugerido como máximo lo disponible (Ricardo, Dic 2026)
  if(_vsDisp){
    _vsug=_vsug.filter(x=>(_vsDispDe(x)||0)>0).map(x=>{
      const d=_vsDispDe(x), nec=x.sug, sug=Math.min(nec,d);
      return { ...x, nec, sug, impo:sug*(x.costo||0) };
    });
  }
  const body=document.getElementById('vsug-body'); if(!body) return;
  const tot=_vsug.reduce((s,x)=>s+x.impo,0), uni=_vsug.reduce((s,x)=>s+x.sug,0);
  const res=document.getElementById('vsug-res'); if(res) res.textContent=`${_vsug.length} artículo(s) · ${_vsN(uni)} unidades`+(_vmesCostoOculto?'':` · costo estimado (FOB+gastos) ${_vsN(tot,2)}`)+(_vsDisp?` · disponibilidad: ${_vsDispArch}`:'');
  const excl=(tit,arr,color)=> !arr.length ? '' : `<details style="margin:10px 16px;border:1px solid var(--b1);border-radius:8px"><summary style="padding:8px 12px;cursor:pointer;font-size:12px;font-weight:600;color:${color}">${tit} · ${arr.length} artículo(s) no sugeridos</summary>`
    + arr.map(x=>`<div style="display:grid;grid-template-columns:110px minmax(180px,1fr) 70px 70px 60px minmax(200px,1.2fr);gap:6px;padding:4px 12px;border-top:1px solid var(--b1);font-size:12px">
        <span style="font-family:var(--mono);font-weight:700">${esc(x.cod)}</span><span class="cond" style="color:var(--t2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.des)}</span>
        <span style="font-family:var(--mono)">${_vsF(x.dfec)}</span><span style="text-align:right">${_vsN(x.rate,1)}/mes</span><span style="text-align:right">st ${_vsN(x.stock)}</span><span style="color:var(--t3)">${esc(x.motivo)}</span></div>`).join('') + '</details>';
  const extra = excl('🗄 Discontinuados / liquidados', _vsExcl.desc, 'var(--t2)') + excl('🐢 Baja rotación', _vsExcl.lenta, '#d97706');
  if(!_vsug.length){ body.innerHTML='<div class="empty" style="margin-top:40px">Con lo que hay y lo que viene alcanza para '+m+' mes(es) 👍</div>'+extra; return; }
  const hd=`<div style="display:grid;grid-template-columns:${_vsCols};gap:6px;padding:7px 16px;background:var(--s2);font-size:11px;color:var(--t2);position:sticky;top:0;z-index:2">
    <span>Código</span><span>Marca</span><span>Descripción</span><span>Últ. ingreso</span><span style="text-align:right">Cant.</span><span style="text-align:right" title="Meses que tarda en venderse un ingreso como el último">Vende en</span>
    <span style="text-align:right">Venta/mes</span><span style="text-align:right">Stock</span><span style="text-align:right">REPO</span><span style="text-align:right" title="Meses que cubre stock + REPO">Cobert.</span>
    <span style="text-align:right">Sugerido</span><span style="text-align:right" title="Disponible del proveedor (botón Disponibilidad)">Disp. prov.</span><span style="text-align:right">Costo est.</span></div>`;
  const filas=_vsug.map(x=>{
    const col=x.cob<1?'var(--red)':(x.cob<2?'#d97706':'var(--t2)');
    return `<div style="display:grid;grid-template-columns:${_vsCols};gap:6px;padding:5px 16px;border-bottom:1px solid var(--b1);font-size:12px;align-items:center" title="Venta mensual ${x.base}">
      <span style="font-family:var(--mono);font-weight:700">${esc(x.cod)}</span><span>${esc(x.marca)}</span>
      <span class="cond" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--t2)">${esc(x.des)}</span>
      <span style="font-family:var(--mono)">${_vsF(x.dfec)}</span><span style="text-align:right">${x.ding?_vsN(x.ding):'—'}</span>
      <span style="text-align:right">${x.mesesIng==null?'—':_vsN(x.mesesIng,1)+' m'}</span>
      <span style="text-align:right;font-family:var(--mono)">${_vsN(x.rate,1)}</span><span style="text-align:right">${_vsN(x.stock)}</span>
      <span style="text-align:right">${x.repo?_vsN(x.repo):''}</span>
      <span style="text-align:right;font-weight:600;color:${col}">${_vsN(x.cob,1)}</span>
      <span style="text-align:right;font-weight:700;color:var(--acc);font-size:13px"${x.nec!=null&&x.nec>x.sug?` title="Hacían falta ${_vsN(x.nec)}: limitado a lo disponible"`:''}>${_vsN(x.sug)}${x.nec!=null&&x.nec>x.sug?'<span style="color:#d97706">*</span>':''}</span>
      ${_vsDispCel(x)}
      <span style="text-align:right;font-family:var(--mono)">${x.costo?_vsN(x.impo,2):'—'}</span></div>`; }).join('');
  body.innerHTML=hd+filas+extra;
}
function vmesSugPrint(){
  if(!_vsug.length){ toast('No hay sugerencias','err'); return; }
  const m=parseInt(document.getElementById('vsug-meses')?.value)||3;
  const tr=_vsug.map(x=>`<tr><td><b>${esc(x.cod)}</b></td><td>${esc(x.marca)}</td><td>${esc(sgvCorta?sgvCorta(x.des,38):x.des)}</td><td>${_vsF(x.dfec)}</td><td class="n">${x.ding?_vsN(x.ding):''}</td><td class="n">${x.mesesIng==null?'':_vsN(x.mesesIng,1)}</td><td class="n">${_vsN(x.rate,1)}</td><td class="n">${_vsN(x.stock)}</td><td class="n">${x.repo?_vsN(x.repo):''}</td><td class="n">${_vsN(x.cob,1)}</td><td class="n"><b>${_vsN(x.sug)}</b></td><td class="n">${_vsDispDe(x)==null?'':_vsN(_vsDispDe(x))}</td><td class="n">${x.costo?_vsN(x.impo,2):''}</td></tr>`).join('');
  const tot=_vsug.reduce((s,x)=>s+x.impo,0), uni=_vsug.reduce((s,x)=>s+x.sug,0);
  sgvPrint({ titulo:'Sugerencia de Reposición', subtitulo:`Para cubrir ${m} mes(es) · ${_vsug.length} artículos · ${_vsN(uni)} unidades`+(_vmesCostoOculto?'':` · costo estimado (FOB+gastos) ${_vsN(tot,2)}`),
    cuerpo:`<table><thead><tr><th>Código</th><th>Marca</th><th>Descripción</th><th>Últ. ingreso</th><th class="n">Cant.</th><th class="n">Vende en (m)</th><th class="n">Venta/mes</th><th class="n">Stock</th><th class="n">REPO</th><th class="n">Cobert.</th><th class="n">Sugerido</th><th class="n">Disp. prov.</th><th class="n">Costo est.</th></tr></thead><tbody>${tr}</tbody></table>` });
}
async function vmesSugExcel(){
  if(!_vsug.length){ toast('No hay sugerencias','err'); return; }
  try{ await vmesLoadExcelJS(); }catch(e){ toast('No se pudo cargar Excel','err'); return; }
  const m=parseInt(document.getElementById('vsug-meses')?.value)||3;
  const wb=new ExcelJS.Workbook(), ws=wb.addWorksheet('Reposición');
  ws.columns=[{width:14},{width:12},{width:40},{width:11},{width:8},{width:8},{width:10},{width:8},{width:8},{width:9},{width:10},{width:10},{width:14}];
  ws.addRow([`Sugerencia de Reposición — para cubrir ${m} mes(es)`]).font={bold:true,size:13};
  ws.addRow([]);
  const h=ws.addRow(['Código','Marca','Descripción','Últ. ingreso','Cant.','Vende en (meses)','Venta/mes','Stock','REPO','Cobert. (meses)','Sugerido','Disp. prov.','Costo est. (FOB+gastos)']);
  h.eachCell(c=>{ c.font={bold:true}; c.border={bottom:{style:'thin'}}; });
  _vsug.forEach(x=>{ const r=ws.addRow([x.cod,x.marca,x.des,_vsF(x.dfec),x.ding||null,x.mesesIng==null?null:Math.round(x.mesesIng*10)/10,Math.round(x.rate*10)/10,x.stock,x.repo||null,Math.round(x.cob*10)/10,x.sug,_vsDispDe(x),x.costo?Math.round(x.impo*100)/100:null]);
    r.getCell(13).numFmt='#,##0.00'; });
  const t=ws.addRow(['','','Total','','','','','','','',_vsug.reduce((s,x)=>s+x.sug,0),'',_vsug.reduce((s,x)=>s+x.impo,0)]);
  t.font={bold:true}; t.getCell(13).numFmt='#,##0.00';
  ws.views=[{state:'frozen', ySplit:3}];
  if(typeof sgvXlsAnchos==='function') sgvXlsAnchos(wb);   // ancho mínimo (Dic 2026)
  const buf=await wb.xlsx.writeBuffer();
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=`Sugerencia_reposicion_${new Date().toISOString().substring(0,10)}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
}


/* ── DISPONIBILIDAD DEL PROVEEDOR (Ricardo, Dic 2026) ──
   Se importa el Excel del proveedor (código + cantidad disponible) y se
   muestra al lado del Sugerido. El código se compara sin guiones, espacios ni
   barras, contra el código Casio y contra el código interno.
   Con la disponibilidad cargada se listan SÓLO los artículos que el proveedor
   tiene, y el sugerido se limita a lo disponible (con * si hacía falta más).
   Verde: alcanza para lo necesario · naranja: hay menos de lo necesario. */
let _vsDisp=null, _vsDispArch='';
const _vsNorm=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function _vsDispDe(x){
  if(!_vsDisp) return null;
  for(const k of [x.codcasio, x.cod, x.codint]){ const n=_vsNorm(k); if(n && _vsDisp.has(n)) return _vsDisp.get(n); }
  return null;
}
function _vsDispCel(x){
  if(!_vsDisp) return '<span style="text-align:right;color:var(--t3)">·</span>';
  const d=_vsDispDe(x);
  if(d==null) return '<span style="text-align:right;color:var(--t3)" title="No figura en la lista del proveedor">—</span>';
  const nec=x.nec!=null?x.nec:x.sug, alc=d>=nec;
  return `<span style="text-align:right;font-weight:700;color:${alc?'var(--grn)':'#d97706'}" title="${alc?'Alcanza para lo necesario':'Hacían falta '+_vsN(nec)+': el sugerido se limitó a lo disponible'}">${_vsN(d)}</span>`;
}
async function vmesSugDisponibilidad(){
  let f=null;
  if(window.showOpenFilePicker){
    try{ const [h]=await window.showOpenFilePicker({ startIn:'downloads', types:[{ description:'Disponibilidad del proveedor', accept:{
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx'], 'application/vnd.ms-excel':['.xls'], 'text/csv':['.csv'] } }] });
      f=await h.getFile(); }
    catch(e){ if(e && e.name==='AbortError') return; }
  }
  if(!f) f=await new Promise(res=>{ const i=document.createElement('input'); i.type='file'; i.accept='.xlsx,.xls,.csv'; i.onchange=()=>res(i.files[0]||null); i.click(); });
  if(!f) return;
  try{
    if(!window.XLSX) await new Promise((ok,err)=>{ const sc=document.createElement('script');
      sc.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; sc.onload=ok; sc.onerror=()=>err(new Error('No se pudo cargar el lector de Excel')); document.head.appendChild(sc); });
    const wb=XLSX.read(await f.arrayBuffer(),{ type:'array' });
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{ header:1, defval:'', raw:true });
    // Títulos: código / modelo y disponible / stock / cantidad. Si no hay, A y B.
    let cC=0, cD=1, desde=0;
    for(let r=0;r<Math.min(rows.length,15);r++){
      const h=rows[r].map(x=>String(x||'').toLowerCase());
      const iC=h.findIndex(x=>/c[óo]d|model|art[ií]culo|item|sku/.test(x));
      const iD=h.findIndex(x=>/disp|stock|cant|qty|avail|exist/.test(x));
      if(iC>=0 && iD>=0){ cC=iC; cD=iD; desde=r+1; break; }
    }
    const m=new Map();
    for(let r=desde;r<rows.length;r++){
      const k=_vsNorm(rows[r][cC]); if(!k) continue;
      const v=typeof rows[r][cD]==='number'?rows[r][cD]:sgvParseNum(rows[r][cD]);
      m.set(k,(m.get(k)||0)+(Number(v)||0));
    }
    if(!m.size){ toast('No encontré códigos con disponible en el archivo','err'); return; }
    _vsDisp=m; _vsDispArch=f.name;
    const enc=_vsug.filter(x=>_vsDispDe(x)!=null).length;
    toast(`Disponibilidad: ${m.size} códigos leídos · ${enc} de ${_vsug.length} sugeridos encontrados`,'scs');
    vmesSugRender();
  }catch(e){ console.error(e); toast('No se pudo leer el archivo: '+e.message,'err'); }
}
