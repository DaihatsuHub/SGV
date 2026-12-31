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
    // Dónde termina lo que se ve de la pantalla (en coordenadas de la PÁGINA, por si
    // quedó corrida): el recuadro de la grilla, pero también lo que haya debajo
    // (totales, barras de estado…)
    const fondo = () => {
      let b = 0;
      for(const ch of pg.children){
        if(!ch.offsetParent || ch.tagName === 'STYLE' || ch.tagName === 'SCRIPT') continue;
        b = Math.max(b, ch.getBoundingClientRect().bottom);
      }
      return b + window.scrollY;
    };
    // Cajas de alto FIJO que se pueden achicar, de afuera hacia adentro (orden del
    // documento): las grillas con scroll y los armados de alto completo (Facturación,
    // paneles de dos columnas, etc.)
    const cand = [...pg.querySelectorAll('.tbl-body, .page-list-body, [id$="-body"], .fac-layout, [style*="100vh"], [id$="-wrap"]')].filter(el => {
      if(!el.offsetParent || el.clientHeight <= 120) return false;
      const cs = getComputedStyle(el);
      return cs.overflowY === 'auto' || cs.overflowY === 'scroll' || el.matches('.fac-layout, [style*="100vh"]');
    });
    for(const el of cand){
      const sobra = fondo() - lim;                               // cuánto se pasa del margen
      if(sobra <= 0.5) break;
      const h = el.getBoundingClientRect().height;
      if(h - sobra < 120) continue;                              // esa no da para achicar: probar la siguiente
      if(el.dataset.sgvAlto == null) el.dataset.sgvAlto = el.style.maxHeight || '-';
      el.style.maxHeight = Math.floor(h - sobra) + 'px';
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
