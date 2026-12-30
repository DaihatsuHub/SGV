/* ─────────── Enviar por mail en PDF (Ricardo, Dic 2026) ───────────
   • sgvMailBoton(win, o): agrega "✉ Enviar por mail" a la ventana de impresión
     de una factura / borrador; el PDF es lo que se ve en esa ventana.
   • sgvMailListado(o): para listados que se imprimen con sgvPrint (cuenta
     corriente, etc.); o.print = { titulo, subtitulo, cuerpo, estilos }.
   Ofrece el mail del cliente y deja reemplazarlo. El PDF se arma en el
   navegador (html2pdf) y lo manda el server con la casilla de la empresa
   (Utilidades → Empresas).
   o = { empresa, empresas?, para, nro, titulo, razon, asunto?, archivo?, referencia? } */

function _mpEsc(s){ return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function _mpMailsOk(s){ const L=String(s||'').split(/[;,\s]+/).filter(Boolean); return L.length && L.every(m=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) ? L : null; }

function sgvMailBoton(win, o){
  try{
    const d=win.document, bar=d.querySelector('.no-print,.noprint');
    if(!bar || d.getElementById('mp-btn')) return;
    const b=d.createElement('button');
    b.id='mp-btn'; b.textContent='✉ Enviar por mail';
    b.style.cssText='padding:5px 14px;background:#0e7c4a;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px;margin-right:6px';
    b.onclick=()=>_mpForm(win, o||{}, ()=>_mpPdf(win, win.document.body));
    bar.insertBefore(b, bar.firstChild);
  }catch(e){ console.warn('sgvMailBoton', e); }
}

function sgvMailListado(o){
  o=o||{};
  _mpForm(window, o, ()=>_mpPdfHtml(sgvPrintHtml(o.print||{}, false)));
}

function _mpForm(win, o, armarPdf){
  const d=win.document;
  if(d.getElementById('mp-ov')) return;
  const nro=String(o.nro||'').trim(), tit=o.titulo||'Comprobante', ref=(tit+(nro?' '+nro:'')).trim();
  const ov=d.createElement('div');
  ov.id='mp-ov'; ov.className='no-print noprint';
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:99999;font-family:Arial,sans-serif;color:#222';
  const inp='width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #bbb;border-radius:4px;font-size:13px;margin:3px 0 10px;background:#fff;color:#222';
  const EMPN={H:'Daihatsu (H)',T:'Tressa (T)'};
  const selEmp=(o.empresas&&o.empresas.length>1)
    ? `<label style="font-size:12px;color:#555">Enviar desde</label>
       <select id="mp-emp" style="${inp}">${o.empresas.map(e=>`<option value="${e}"${e===o.empresa?' selected':''}>${EMPN[e]||e}</option>`).join('')}</select>` : '';
  // Vendedor del cliente: si tiene mail se ofrece mandárselo también (Dic 2026)
  const vd=(o.vend && typeof TABLAS!=='undefined') ? (TABLAS['VEND']||[]).find(v=>String(v.CODIGO||'').trim()===String(o.vend).trim()) : null;
  const vMail=String(vd?.MAIL||'').trim();
  const llave=(id,on)=>`<label style="position:relative;display:inline-block;width:36px;height:20px;flex:none;cursor:pointer">
      <input type="checkbox" id="${id}" ${on?'checked':''} style="opacity:0;width:0;height:0">
      <span class="mp-sl" style="position:absolute;inset:0;border-radius:20px;transition:.15s"></span></label>`;
  const vendHtml = vMail ? `
    <div style="display:flex;align-items:center;gap:10px;margin:2px 0 10px">${llave('mp-v-on',false)}
      <div style="font-size:13px"><b>Vendedor</b> ${_mpEsc(String(vd.DETALLE||vd.CODIGO).trim())} <span style="color:#666">· ${_mpEsc(vMail)}</span></div></div>` : '';
  ov.innerHTML=`<style>#mp-ov .mp-sl{background:#bbb}#mp-ov .mp-sl:before{content:"";position:absolute;width:16px;height:16px;left:2px;top:2px;background:#fff;border-radius:50%;transition:.15s}
      #mp-ov input:checked+.mp-sl{background:#0e7c4a}#mp-ov input:checked+.mp-sl:before{transform:translateX(16px)}</style>
    <div style="background:#fff;border-radius:8px;padding:18px 20px;width:460px;max-width:92vw;box-shadow:0 8px 30px rgba(0,0,0,.3)">
    <div style="font-size:16px;font-weight:700;margin-bottom:12px">✉ Enviar ${_mpEsc(ref)}</div>
    ${selEmp}
    <div style="display:flex;align-items:center;gap:10px">${vMail?llave('mp-c-on',true):''}
      <label style="font-size:12px;color:#555">${vMail?'<b style="color:#222;font-size:13px">Cliente</b> — ':''}Para <span style="color:#999">(varios: separados por coma)</span></label></div>
    <input id="mp-para" style="${inp}" value="${_mpEsc(o.para||'')}" placeholder="mail@cliente.com">
    ${vendHtml}
    <label style="font-size:12px;color:#555">Asunto</label>
    <input id="mp-asunto" style="${inp}" value="${_mpEsc(o.asunto||ref)}">
    <label style="font-size:12px;color:#555">Mensaje</label>
    <textarea id="mp-texto" rows="4" style="${inp};resize:vertical">${o.texto!=null?_mpEsc(o.texto):`Estimado cliente${o.razon?' ('+_mpEsc(String(o.razon).trim())+')':''}:
Le enviamos adjunto ${_mpEsc(nro?tit.toLowerCase()+' '+nro:'su '+tit.toLowerCase())}.
Saludos cordiales.`}</textarea>
    <div id="mp-est" style="font-size:12px;min-height:16px;margin-bottom:8px"></div>
    <div style="text-align:right">
      <button id="mp-cancel" style="padding:6px 14px;background:#666;color:#fff;border:none;border-radius:4px;cursor:pointer;margin-right:6px">Cancelar</button>
      <button id="mp-ok" style="padding:6px 14px;background:#0e7c4a;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:700">Enviar</button>
    </div></div>`;
  d.body.appendChild(ov);
  const $=id=>d.getElementById(id), est=(t,c)=>{ $('mp-est').textContent=t; $('mp-est').style.color=c||'#333'; };
  $('mp-cancel').onclick=()=>ov.remove();
  if(!o.para) $('mp-para').focus();
  $('mp-ok').onclick=async()=>{
    const aCli = $('mp-c-on') ? $('mp-c-on').checked : true, aVen = !!($('mp-v-on') && $('mp-v-on').checked);
    if(!aCli && !aVen){ est('Elegí a quién mandarlo: cliente, vendedor o los dos','#b91c1c'); return; }
    let para=[];
    if(aCli){ const pc=_mpMailsOk($('mp-para').value); if(!pc){ est('Revisá el mail del cliente: no es válido','#b91c1c'); $('mp-para').focus(); return; } para=pc; }
    if(aVen && !para.includes(vMail)) para.push(vMail);
    $('mp-ok').disabled=$('mp-cancel').disabled=true;
    try{
      est('Armando el PDF…');
      const pdf=await armarPdf();
      est('Enviando…');
      const r=await apiPost('/mail/comprobante',{ empresa:($('mp-emp')?$('mp-emp').value:o.empresa), para:para.join(', '),
        asunto:$('mp-asunto').value.trim()||ref, texto:$('mp-texto').value,
        archivo:o.archivo||(ref.replace(/[^\w\- ]+/g,'').replace(/\s+/g,'_')+'.pdf'), referencia:o.referencia||nro||ref, pdf });
      if(r && r.ok===false) throw new Error(r.error||'No se pudo enviar');
      est('✔ Enviado a '+para.join(', '),'#0e7c4a');
      $('mp-ok').style.display='none'; $('mp-cancel').disabled=false; $('mp-cancel').textContent='Cerrar';
    }catch(e){
      est('✖ '+(e.message||e),'#b91c1c');
      $('mp-ok').disabled=$('mp-cancel').disabled=false;
    }
  };
}

// PDF (base64) de un elemento de la ventana `win`, sin botones ni el formulario.
// Las opciones se arman DENTRO de esa ventana: html2pdf no reconoce listas de otra.
async function _mpPdf(win, el, apaisado){
  if(!win.html2pdf){
    await new Promise((res,rej)=>{ const s=win.document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('No se pudo cargar el generador de PDF')); win.document.head.appendChild(s); });
  }
  const d=win.document, ocultos=[...d.querySelectorAll('.no-print,.noprint')];
  ocultos.forEach(e=>{ e.dataset.mpDisp=e.style.display; e.style.display='none'; });
  // La factura tiene ancho fijo de hoja + márgenes: como al imprimir, se deja
  // que ocupe el ancho útil, si no el PDF sale cortado (Ricardo, Dic 2026)
  const st=d.createElement('style'); st.id='mp-pdf-css';
  st.textContent='body{margin:0!important}.page{width:auto!important;min-height:0!important;padding:0!important;margin:0!important}';
  d.head.appendChild(st);
  try{
    const opt=win.JSON.parse(JSON.stringify({ margin:[10,10,10,10], image:{type:'jpeg',quality:0.95},
      html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff'},
      jsPDF:{unit:'mm',format:'a4',orientation:apaisado?'landscape':'portrait'}, pagebreak:{mode:['css','legacy']} }));
    // Hojas numeradas abajo a la derecha, como al imprimir (Ricardo, 30/12/2026)
    const uri=await win.html2pdf().set(opt).from(el||d.body).toPdf().get('pdf').then(pdf=>{
      const n=pdf.internal.getNumberOfPages(), W=pdf.internal.pageSize.getWidth(), H=pdf.internal.pageSize.getHeight();
      if(n>1) for(let i=1;i<=n;i++){ pdf.setPage(i); pdf.setFontSize(8); pdf.setTextColor(90); pdf.text(`Hoja ${i} / ${n}`, W-10, H-5, {align:'right'}); }
    }).outputPdf('datauristring');
    return String(uri).split(',')[1];
  } finally { st.remove(); ocultos.forEach(e=>{ e.style.display=e.dataset.mpDisp||''; }); }
}

// PDF de un HTML completo (listados): se arma en un iframe invisible
async function _mpPdfHtml(html){
  const fr=document.createElement('iframe');
  fr.style.cssText='position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
  document.body.appendChild(fr);
  try{
    const w=fr.contentWindow;
    w.document.open(); w.document.write(html); w.document.close();
    await new Promise(r=>{ if(w.document.readyState==='complete') r(); else w.onload=r; setTimeout(r,1500); });
    let ap=false;
    try{ ap=_mpPaginar(w.document); }catch(e){ console.warn('mailpdf paginar', e); }
    return await _mpPdf(w, w.document.body, ap);
  } finally { fr.remove(); }
}

// LISTADOS EN PDF (Ricardo, 30/12/2026): si no entra en una hoja, se parte en
// hojas A4 y cada una REPITE los títulos de columna (el PDF se arma como imagen,
// así que el thead no se repite solo). Si la tabla es más ancha que la hoja,
// se achica entera, igual que al imprimir.
function _mpPaginar(d){
  const fit=d.getElementById('sgv-fit'); if(!fit) return false;
  const body=d.body; let bw=body.getBoundingClientRect().width; if(!bw) return false;
  let tw=bw; fit.querySelectorAll('table').forEach(t=>{ tw=Math.max(tw, t.getBoundingClientRect().width); });
  // Igual que al imprimir: vertical; si hay que achicar a menos del 80%, apaisado
  const ap = (bw/tw) < (typeof SGV_ESC_MIN!=='undefined'?SGV_ESC_MIN:0.8);
  if(ap){ body.style.width='277mm'; bw=body.getBoundingClientRect().width; tw=Math.max(tw,bw); }
  const pxmm=bw/(ap?277:190), pageH=((ap?210:297)-20-6)*pxmm;   // hoja − márgenes − pie con el número de hoja
  const s=Math.min(1, bw/tw);
  const top0=fit.getBoundingClientRect().top-body.getBoundingClientRect().top;
  // Bloques: cada renglón de tabla (con su tabla de origen) o cada elemento suelto
  const bloques=[];
  [...fit.children].forEach(el=>{
    if(el.tagName==='TABLE'){
      const th=el.tHead;
      [...el.querySelectorAll(':scope > tbody > tr, :scope > tfoot > tr, :scope > tr')].forEach(tr=>bloques.push({tr, tabla:el, th, h:tr.getBoundingClientRect().height}));
    } else bloques.push({el, h:el.getBoundingClientRect().height});
  });
  if(!bloques.length) return ap;
  const total=bloques.reduce((a,b)=>a+b.h,0)*s;
  if(total+top0<=pageH && s===1) return ap;                  // entra en una hoja: nada que hacer
  const hojas=[]; let hoja=null, libre=0, tActual=null, tbody=null;
  const nueva=()=>{ hoja=d.createElement('div'); hoja.style.cssText=`transform:scale(${s});transform-origin:left top;width:${tw}px`;
                    hojas.push(hoja); libre=(hojas.length===1?pageH-top0:pageH)/s; tActual=null; tbody=null; };
  nueva();
  for(const b of bloques){
    if(b.tr){
      const hTh=(tActual===b.tabla)?0:(b.th?b.th.getBoundingClientRect().height:0);
      if(b.h+hTh>libre && hoja.childNodes.length){ nueva(); }
      if(tActual!==b.tabla){
        const t=b.tabla.cloneNode(false); if(b.th) t.appendChild(b.th.cloneNode(true));
        tbody=d.createElement('tbody'); t.appendChild(tbody); hoja.appendChild(t);
        tActual=b.tabla; libre-=(b.th?b.th.getBoundingClientRect().height:0);
      }
      tbody.appendChild(b.tr); libre-=b.h;
    } else {
      if(b.h>libre && hoja.childNodes.length) nueva();
      hoja.appendChild(b.el); tActual=null; libre-=b.h;
    }
  }
  fit.innerHTML='';
  hojas.forEach((h,i)=>{
    if(i){ const br=d.createElement('div'); br.className='html2pdf__page-break'; fit.appendChild(br); }
    // Caja del tamaño YA achicado, para que la hoja siguiente arranque donde corresponde
    const caja=d.createElement('div'); caja.style.cssText='width:100%;overflow:hidden';
    caja.appendChild(h); fit.appendChild(caja);
    caja.style.height=Math.ceil(h.getBoundingClientRect().height)+'px';
  });
  return ap;
}
