// ── Buscador de listas en el CELULAR (Ricardo, Dic 2026) ─────────────────
// En el celular Chrome sólo sugiere las opciones que EMPIEZAN con lo que se
// escribe: "1234 — RAZÓN" no aparecía al escribir la razón social. Ahí se
// reemplaza la lista del navegador por una propia que busca en CUALQUIER parte
// (todas las palabras escritas), igual que en la PC. Sirve para todas las listas.
function sgvListaMovil(forzar){
  if(!forzar && !(window.matchMedia && matchMedia('(pointer:coarse)').matches)) return;
  if(window._sgvListaMovil) return; window._sgvListaMovil=true;
  const pop=document.createElement('div');
  pop.id='sgv-lmov';
  pop.style.cssText='position:fixed;z-index:99999;display:none;background:var(--bg2,#fff);color:var(--t1,#111);border:1px solid var(--bd,#999);border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.25);max-height:45vh;overflow:auto;font-size:14px';
  document.body.appendChild(pop);
  let act=null;
  const norm=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  const cerrar=()=>{ pop.style.display='none'; act=null; };
  const abrir=inp=>{
    const dl=document.getElementById(inp.dataset.sgvList); if(!dl){ cerrar(); return; }
    const pal=norm(inp.value).split(/\s+/).filter(Boolean);
    if(!pal.length){ cerrar(); return; }
    const ops=[]; for(const o of dl.options){ const v=o.value; const n=norm(v+' '+(o.label||''));
      if(pal.every(p=>n.includes(p))){ ops.push(v); if(ops.length>=40) break; } }
    if(!ops.length || (ops.length===1 && ops[0]===inp.value)){ cerrar(); return; }
    act=inp;
    pop.innerHTML=ops.map(v=>`<div class="sgv-lmov-op" style="padding:9px 10px;border-bottom:1px solid var(--bd2,#ddd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v)}</div>`).join('');
    const r=inp.getBoundingClientRect();
    pop.style.left=Math.max(4,r.left)+'px';
    pop.style.width=Math.min(window.innerWidth-8,Math.max(r.width,260))+'px';
    const abajo=window.innerHeight-r.bottom;
    if(abajo<200 && r.top>abajo){ pop.style.top=''; pop.style.bottom=(window.innerHeight-r.top+2)+'px'; }
    else { pop.style.bottom=''; pop.style.top=(r.bottom+2)+'px'; }
    pop.style.display='block';
  };
  pop.addEventListener('pointerdown',e=>{
    const op=e.target.closest('.sgv-lmov-op'); if(!op||!act) return;
    e.preventDefault();
    const inp=act; inp.value=op.textContent; cerrar();
    inp.dispatchEvent(new Event('input',{bubbles:true}));
    inp.dispatchEvent(new Event('change',{bubbles:true}));
  });
  // Se engancha a cualquier input con lista (también los que se crean después)
  document.addEventListener('focusin',e=>{
    const inp=e.target;
    if(!(inp instanceof HTMLInputElement)) return;
    const l=inp.getAttribute('list');
    if(l){ inp.dataset.sgvList=l; inp.removeAttribute('list'); }
  });
  document.addEventListener('input',e=>{ const inp=e.target; if(inp && inp.dataset && inp.dataset.sgvList) abrir(inp); });
  document.addEventListener('focusout',e=>{ if(e.target===act) setTimeout(cerrar,150); });
  window.addEventListener('scroll',e=>{ if(act && !pop.contains(e.target)) cerrar(); },true);
}
sgvListaMovil();
