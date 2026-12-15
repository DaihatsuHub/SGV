/* ===========================================================================
   BUSCAR EN MAILS (Utilidades) — Ricardo, Dic 2026
   Una palabra (código de artículo, nombre, etc.) en un período, dentro de una
   casilla: asunto, texto del mail y Excel/CSV adjuntos (dice hoja y fila).
   =========================================================================== */
let _bmData=null;
function _bmEsc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _bmFecha(f){ const d=f?new Date(f):null; return d&&!isNaN(d)?d.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'2-digit'})+' '+d.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'}):''; }
function renderBuscaMail(){
  if(typeof sgvCasillasOpts==='function') sgvCasillasOpts('bm-emp');
  const d=document.getElementById('bm-desde'), h=document.getElementById('bm-hasta');
  if(d&&!d.value){ const x=new Date(Date.now()-90*864e5); d.value=x.toISOString().slice(0,10); }
  if(h&&!h.value) h.value=new Date().toISOString().slice(0,10);
  setTimeout(()=>document.getElementById('bm-q')?.focus(),50);
}
async function bmBuscar(){
  const q=(document.getElementById('bm-q').value||'').trim();
  if(q.length<2){ toast('Escribí al menos 2 letras','err'); return; }
  const body=document.getElementById('bm-body'), cnt=document.getElementById('bm-count');
  body.innerHTML='<div class="empty" style="margin-top:40px">🔎 Buscando en la casilla y en los Excel adjuntos… (puede tardar un poco)</div>';
  cnt.textContent='';
  const g=id=>document.getElementById(id).value;
  try{
    const r=await apiGet(`/mail/buscar?empresa=${g('bm-emp')}&q=${encodeURIComponent(q)}&desde=${g('bm-desde')}&hasta=${g('bm-hasta')}`);
    if(!r.ok) throw new Error(r.error||'Error');
    _bmData=r; _bmPintar(q);
  }catch(e){ body.innerHTML='<div class="empty" style="margin-top:40px;color:var(--red)">⚠️ '+_bmEsc(e.message)+'</div>'; }
}
function _bmPintar(q){
  const r=_bmData, body=document.getElementById('bm-body'), cnt=document.getElementById('bm-count');
  cnt.innerHTML=`<b>${r.mails.length}</b> mail(s) encontrado(s) · se revisaron ${r.revisados} mails y ${r.planillas} planillas`+(r.recortado?' · <b style="color:#b45309">período muy largo: se revisaron los últimos 1.500 mails</b>':'');
  if(!r.mails.length){ body.innerHTML='<div class="empty" style="margin-top:40px">No aparece en ningún mail del período</div>'; return; }
  const rx=new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');
  const marca=t=>_bmEsc(t).replace(rx,m=>`<mark style="background:#fde68a;color:#000;padding:0 1px">${m}</mark>`);
  body.innerHTML=r.mails.map(m=>`<div style="padding:8px 12px;border-bottom:1px solid var(--b1)">
      <div style="display:flex;gap:12px;font-size:12.5px;align-items:baseline">
        <span style="color:var(--t2);white-space:nowrap">${_bmFecha(m.fecha)}</span>
        <b style="white-space:nowrap" title="${_bmEsc(m.deMail)}">${_bmEsc(m.de)}</b>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${marca(m.asunto)}</span></div>
      <div style="font-size:11.5px;color:var(--t2);margin:3px 0 0 4px;line-height:1.5">${m.donde.map(x=>'• '+marca(x)).join('<br>')}</div>
    </div>`).join('');
}
