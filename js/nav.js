// ═══════════════════════════════════════════════════════════
// NAVEGACIÓN
// ═══════════════════════════════════════════════════════════

// Ejecuta una acción del menú Utilidades (cierra el desplegable primero).
function utilRun(fn){
  document.querySelectorAll('.dd-menu').forEach(m=>m.classList.remove('open'));
  document.querySelectorAll('.dd-arrow').forEach(a=>a.classList.remove('open'));
  if(typeof fn==='function') fn();
}

function _setPageTitle(sub){
  const tb = document.getElementById('page-titlebar');
  if(!tb) return;
  const t = (typeof tituloDeSub==='function') ? tituloDeSub(sub) : '';
  if(t){ tb.textContent = t; tb.style.display=''; }
  else { tb.style.display='none'; }
}

function showPage(pg, el){
  if (typeof accesoSubPermitido==='function' && !accesoSubPermitido(pg)) {
    if (typeof toast==='function') toast('🔒 Sin acceso a esta pantalla','err');
    return;
  }
  _setPageTitle(pg);
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.querySelectorAll('.tnav').forEach(t=>t.classList.remove('active'));
  const pageEl = document.getElementById('page-'+pg);
  if(pageEl) pageEl.classList.add('active');
  if(el) el.classList.add('active');
  if(pg==='art'){ renderArts(); if(typeof nfStockFresco==='function') nfStockFresco(true).then(()=>renderArts()); }
  else if(pg==='usua') renderUsua();
}

function showSubPage(menu, sub) {
  if (typeof accesoSubPermitido==='function' && !accesoSubPermitido(sub)) {
    if (typeof toast==='function') toast('🔒 Sin acceso a esta pantalla','err');
    return;
  }
  _setPageTitle(sub);
  // Botones que se agregaron después de entrar: se marcan para que las reglas del grupo los alcancen
  setTimeout(()=>{ if(typeof sgvMarcarBotones==='function') sgvMarcarBotones(); }, 300);
  document.querySelectorAll('.dd-menu').forEach(m=>m.classList.remove('open'));
  document.querySelectorAll('.dd-arrow').forEach(a=>a.classList.remove('open'));
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.querySelectorAll('.tnav').forEach(t=>t.classList.remove('active'));
  document.querySelectorAll('.dd-item').forEach(t=>t.classList.remove('active'));
  document.getElementById('tnav-'+menu)?.classList.add('active');
  document.getElementById('ddi-'+sub)?.classList.add('active');
  document.getElementById('page-'+sub)?.classList.add('active');
  if      (sub==='art'){ renderArts(); if(typeof nfStockFresco==='function') nfStockFresco(true).then(()=>renderArts()); }
  else if (sub==='marc') renderTabGral('MARC');
  else if (sub==='rubr') renderTabGral('RUBR');
  else if (sub==='ccos') renderTabGral('CCOS');
  else if (sub==='srub') renderTabGral('SRUB');
  else if (sub==='gart') renderTabGral('GART');
  else if (sub==='banc') renderTabGral('BANC');
  else if (sub==='ctab') renderTabGral('CTAB');
  else if (sub==='cgas') renderTabGral('CGAS');
  else if (sub==='estu') renderTabGral('ESTU');
  else if (sub==='mstk') { if(typeof renderMovStock==='function') renderMovStock(); }
  else if (sub==='grtr') renderTabGral('GRTR');
  else if (sub==='emp') { if(typeof renderEmpresas==='function') renderEmpresas(); }
  else if (sub==='bmail') { if(typeof renderBuscaMail==='function') renderBuscaMail(); }
  else if (sub==='casc') { if(typeof renderCasillas==='function') renderCasillas(); }
  else if (sub==='regl2') { if(typeof renderReglas2==='function') renderReglas2(); }
  else if (sub==='regl') { if(typeof renderReglas==='function') renderReglas(); }
  else if (sub==='gast') { if(typeof renderGastos==='function') renderGastos(); }
  else if (sub==='trf')  { if(typeof renderTransferencias==='function') renderTransferencias(); }
  else if (sub==='prov') renderTabGral('PROV');
  else if (sub==='desp') renderDesp();
  else if (sub==='cli')  renderClis();
  else if (sub==='cpag') renderTabGral('CPAG');
  else if (sub==='vend') renderTabGral('VEND');
  else if (sub==='cate') renderTabGral('CATE');
  else if (sub==='grup') renderTabGral('GRUP');
  else if (sub==='perc') renderTabGral('PERC');
  else if (sub==='expr') renderTabGral('EXPR');
  else if (sub==='usua') renderUsua();
  else if (sub==='fac')  renderFac();
  else if (sub==='reci') renderReci();
  else if (sub==='cart') renderCart();
  else if (sub==='ficha') renderFicha();
  else if (sub==='ctacte') { if(typeof ctacteFillClientes==='function') ctacteFillClientes(); /* se renderiza al Consultar */ }
  else if (sub==='comp') { if(typeof renderComposicion==='function') renderComposicion(); }
  else if (sub==='listcob') { /* se renderiza al consultar */ }
  else if (sub==='sdcob') { if(typeof renderSubdiarioCob==='function') renderSubdiarioCob(); }
  else if (sub==='borrcob') { if(typeof renderBorrCob==='function') renderBorrCob(); }
  else if (sub==='histart') { if(typeof ensureArts==='function') ensureArts(); /* se renderiza al consultar */ }
  else if (sub==='vmes') { if(typeof vmesRenderMarcas==='function') vmesRenderMarcas();
                           if(typeof vmesFillFiltros==='function') vmesFillFiltros(); }
  else if (sub==='pib')  { if(typeof renderPib==='function') renderPib(); }
  else if (sub==='edd')  { if(typeof renderEdd==='function') renderEdd(); }
  else if (sub==='dash') { if(typeof renderDashboard==='function') renderDashboard(); }
  else if (sub==='rcc') { if(typeof renderResultadoCcos==='function') renderResultadoCcos(); }
  else if (sub==='arm') { if(typeof renderArmador==='function') renderArmador(); }
  else if (sub==='cobcc') { if(typeof renderCobCC==='function') renderCobCC(); }
  else if (sub==='com') { if(typeof renderComisiones==='function') renderComisiones(); }
  else if (sub==='rank') { if(typeof renderRanking==='function') renderRanking(); }
  else if (sub==='subdcc') { if(typeof renderSubdCC==='function') renderSubdCC(); }
  else if (sub==='subd') { if(typeof renderSubdiario==='function') renderSubdiario(); }
  else if (sub==='subdctrl') { if(typeof renderSubdCtrl==='function') renderSubdCtrl(); }
  else if (sub==='regc') { if(typeof renderRegCompras==='function') renderRegCompras(); }
  else if (sub==='cret') { if(typeof renderCertRet==='function') renderCertRet(); }
  else if (sub==='meli') { if(typeof renderMeli==='function') renderMeli(); }
  else if (sub==='socios') { if(typeof renderSocios==='function') renderSocios(); }
  else if (sub==='watchland') { if(typeof renderWatchland==='function') renderWatchland(); }
  else if (sub==='antig') { if(typeof renderAntiguedad==='function') renderAntiguedad(); }
  else if (sub==='ctip') renderCtip();
  else if (sub==='mone') renderTabGral('MONE');
}
