// ═══════════════════════════════════════════════════════════
// MARGEN INFERIOR DE PANTALLAS Y GRILLAS (Ricardo, 31/12/2026)
// "Que las pantallas o grillas terminen por lo menos medio cm del borde inferior".
// Las grillas tienen alturas fijas en el CSS (calc(100vh - N)) que no siempre
// cuadran con lo alto de la barra de cada pantalla: algunas llegaban hasta el
// borde o se pasaban. Esto mide, en la pantalla visible, cada zona con scroll y,
// si su recuadro termina a menos de medio cm del borde, la ACHICA (nunca la agranda).
// Corre al cambiar de pantalla, al cambiar el tamaño de la ventana y cuando se redibuja.
// ═══════════════════════════════════════════════════════════
(function(){
  const MARGEN = 20;   // px ≈ medio centímetro en pantalla
  let pend = false;

  function ajustar(){
    pend = false;
    const pg = document.querySelector('.page.active, .page-list.active');
    if(!pg) return;
    // Las que achicamos antes: se sueltan para volver a medir (la ventana pudo crecer)
    pg.querySelectorAll('[data-sgv-alto]').forEach(el => { el.style.maxHeight = el.dataset.sgvAlto === '-' ? '' : el.dataset.sgvAlto; });
    const lim = window.innerHeight - MARGEN;
    const cand = [...pg.querySelectorAll('.tbl-body, .page-list-body, [id$="-body"]')].filter(el => {
      if(!el.offsetParent) return false;
      const cs = getComputedStyle(el);
      return (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.clientHeight > 120;
    });
    for(const el of cand){
      const caja = el.closest('.tbl-wrap') || el;               // el recuadro que se ve
      const rc = caja.getBoundingClientRect(), re = el.getBoundingClientRect();
      // En coordenadas de la PÁGINA: si la página quedó corrida (scroll), igual cuenta
      const sobra = rc.bottom + window.scrollY - lim;            // cuánto se pasa del margen
      if(sobra <= 0.5) continue;
      if(el.dataset.sgvAlto == null) el.dataset.sgvAlto = el.style.maxHeight || '-';
      el.style.maxHeight = Math.max(120, Math.floor(re.height - sobra)) + 'px';
    }
  }
  function pedir(){ if(!pend){ pend = true; requestAnimationFrame(ajustar); } }
  window.sgvAjustarAltos = pedir;

  function arrancar(){
    addEventListener('resize', pedir);
    // Cambios de pantalla y redibujos: se agrupan en un solo ajuste por cuadro
    new MutationObserver(muts => {
      for(const m of muts){
        if(m.type === 'attributes' ? (m.target.classList && (m.target.classList.contains('page') || m.target.classList.contains('page-list'))) : true){ pedir(); return; }
      }
    }).observe(document.body, { subtree:true, childList:true, attributes:true, attributeFilter:['class'] });
    pedir();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();
