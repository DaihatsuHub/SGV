# SGV — Reglas de velocidad

Principio (Ricardo, Dic 2026): **mostrar lo necesario y lo más ágil posible**, sin
limitar por fechas por defecto (si se buscan los recibos de un cliente, se muestran todos).
Aplicar en cada pantalla o informe NUEVO y en cada uno que se toque.

## Pantallas (front)
1. **Grillas grandes → `sgvVirtual(body, n, filaFn)`** (js/ui.js). Dibuja sólo los renglones
   visibles (±25). Renglones de una sola línea (`white-space:nowrap`).
   Selección: `sgvVirtualIr(body, i)` + marcar `.sel` por `data-idx`, sin redibujar todo.
   Ejemplos: recibos.js, facturacion.js, despachos.js.
2. **Nunca buscar en la lista completa por cada renglón** (`CLIS.find`, `ARTS.find` dentro de
   un map/forEach/sort). Usar `sgvCli(cod)` / `sgvArt(cod)` (índice en ui.js) o un `Map`
   armado una vez por render.
3. **Tablas grandes en una sola consulta**: `sbGetAll(tabla, campoOrden)`. No paginar de a
   1.000 desde el navegador.
4. **Pedidos independientes a la vez** (`Promise.all`), nunca uno detrás de otro.
5. **Cada script en index.html con `?v=N`** y subir N en cada cambio.

## Servidor (server.js)
1. Consultas independientes con `Promise.all`.
2. Tandas `.in()` de a 200: armar todas y correrlas con `enTandas(consultas)` (6 a la vez).
3. Listas largas: UNA consulta sin `.range()`. El paginado automático pide 4 páginas a la vez
   y ordena de forma estable con la clave de la tabla (mapa `CLAVE`). **Tabla nueva grande →
   agregarla a `CLAVE`.**
4. **Varios usuarios a la vez**: las listas completas sin filtros (facturas, renglones de recibos,
   despachos…) se guardan en memoria compartida (`LISTAS_MEM`): si 10 usuarios piden la misma
   lista, la base se lee una vez. Se descarta ante cualquier grabación y a los 60 s.
   **Tabla nueva grande que se lea entera → agregarla a `LISTAS_MEM_TABLAS`.**
5. Ya hecho, no repetir: compresión de respuestas, auth cacheada 60 s, /tablas en paralelo.

## Medir
En la consola del navegador:
```js
(()=>{window._sgvT={};const fn=Object.keys(window).filter(k=>/^(render|load|sbLoad|abrir|generar|listar|imprimir|ver|buscar|exportar|calc)/i.test(k)&&typeof window[k]==='function');fn.forEach(k=>{const o=window[k];window[k]=function(...a){const t=performance.now();const fin=()=>{const d=performance.now()-t;const s=_sgvT[k]||(_sgvT[k]={veces:0,max:0,total:0});s.veces++;s.total+=d;s.max=Math.max(s.max,d);};let r;try{r=o.apply(this,a);}catch(e){fin();throw e;}if(r&&r.then)return r.finally(fin);fin();return r;};});return 'midiendo '+fn.length+' funciones';})()
```
Usar SGV y después:
```js
Object.entries(_sgvT).filter(([k,v])=>v.max>150).sort((a,b)=>b[1].max-a[1].max).map(([k,v])=>k+' '+Math.round(v.max)+'ms').join(' | ')
```

## Verificar cambios de servidor sin tocar producción
Levantar el server viejo y el nuevo contra una base falsa local y comparar las respuestas de
los informes: tienen que salir idénticas.

## Resultados (Dic 2026)
| | Antes | Después |
|---|---|---|
| Inicio de SGV | 6,9 s | 3,0 s |
| Recibos: dibujar grilla | 8,9 s | 31 ms |
| Facturación: dibujar grilla | 2,5 s | 28 ms |
| Carga de facturas | 4,9 s | 3,0 s |
| /tablas | 2,8 s | 0,77 s |
