# SGV — Procedimiento de restauración (fuerza mayor)

Actualizado: 18/12/2026. Este archivo viaja dentro de cada backup del código.

## 1. Cómo está armado SGV

| Pieza | Dónde vive | Qué contiene |
|---|---|---|
| Pantallas (front) | GitHub `DaihatsuHub/SGV`, publicado con **GitHub Pages** | index.html, js/, css/, img/ |
| Servidor | GitHub `DaihatsuHub/sgv-server`, corriendo en **Render** (`https://sgv-server.onrender.com`) | server.js, package.json, migracion/ |
| Base de datos | **Supabase** (`https://blwxnrzrsgxscmsquwlz.supabase.co`) | Todas las tablas, usuarios de login, datos |
| Claves | Variables de entorno en **Render** (nunca en GitHub) | ver punto 2 |

Las pantallas hablan SÓLO con el servidor; el servidor habla con Supabase.

## 2. Qué tener guardado FUERA de todo (en papel o en un gestor de claves)

- Usuario y clave de las cuentas: **GitHub** (org DaihatsuHub), **Render**, **Supabase**, **Anthropic** (consola de la API).
- Las variables de entorno del servidor en Render:
  - `SUPABASE_URL` → `https://blwxnrzrsgxscmsquwlz.supabase.co`
  - `SUPABASE_SERVICE_KEY` → clave "service_role" (Supabase → Project Settings → API)
  - `ANTHROPIC_API_KEY` → sólo para "Pregunta SGV" (se puede generar una nueva)
  - `IA_MODELO`, `IA_MODELO_DOC` → opcionales (modelo de IA)
  - `CORS_ORIGIN` → opcional (dirección de las pantallas)
  - `PORT` → la pone Render sola
- Las claves de correo (SMTP de cada empresa y de las casillas) están guardadas en la BASE (tablas `empresas` y `casillas_correo`): vuelven con la base. Si se pierden, se cargan de nuevo desde las pantallas de SGV.
- El certificado de AFIP (.pfx / .key) si se usa: NO está en GitHub a propósito.

## 3. Backups a hacer

1. **Código**: zip de los dos repos (pedírselo a Claude o en GitHub → Code → Download ZIP en cada repo).
2. **Datos desde SGV**: Utilidades → 🗄️ **Backup**. Baja un ZIP con un archivo por tabla
   más `_esquema.sql` (funciones de la base, p. ej. `fac_mover_stock`) y un `_LEEME.txt`.
   Hacerlo seguido y guardarlo FUERA de la nube. Si se crea una tabla nueva, agregarla a
   `BACKUP_TABLES` en el server o no entra al respaldo.
3. **Base de datos completa (estructura + datos)**: Supabase hace backups diarios según el plan
   (Supabase → Database → Backups). Además, cada tanto, un volcado propio:
   - Supabase → botón **Connect** → copiar la "connection string" (URI) de Postgres.
   - En una PC con PostgreSQL instalado:
     `pg_dump "LA_CONNECTION_STRING" --no-owner --no-privileges -f sgv_AAAA-MM-DD.sql`
   - Sólo estructura (sin datos): agregar `--schema-only`.
   - Guardar el .sql en un lugar seguro (contiene datos de clientes).

## 4. Restaurar — según qué se perdió

### A) Se rompió el SERVIDOR (Render no responde / se borró el servicio)
1. Render → New → **Web Service** → conectar GitHub → repo `DaihatsuHub/sgv-server`, rama `main`.
2. Runtime: **Node** (versión 20 o más). Build command: `npm install`. Start command: `npm start`.
3. Plan pago (el gratis se duerme y no deja mandar mails).
4. Cargar las variables de entorno del punto 2.
5. Si el nombre/dirección nueva NO es `sgv-server.onrender.com`, cambiarla en `js/api.js` del repo SGV y publicar.
6. Probar: abrir `https://<servicio>.onrender.com/` y después entrar a SGV.

### B) Se perdieron las PANTALLAS (GitHub Pages)
1. Crear el repo (o restaurarlo) en la org DaihatsuHub y subir el contenido de la carpeta `SGV/` del zip.
2. GitHub → repo → Settings → **Pages** → Source: rama `main`, carpeta `/ (root)`.
3. Esperar 1–3 min y entrar. En cada PC: **Ctrl+Shift+R**.

### C) Se perdió el código en GitHub
1. Crear de nuevo los repos `SGV` y `sgv-server` en DaihatsuHub.
2. Subir el contenido del último zip de backup (carpetas `SGV/` y `sgv-server/`).
3. Seguir A) y B).

### D) Se rompió o perdió la BASE (Supabase)
- **Mismo proyecto, datos dañados**: Supabase → Database → Backups → restaurar al día anterior al problema.
- **Proyecto perdido / nuevo**:
  1. Crear proyecto nuevo en Supabase.
  2. Restaurar el volcado: `psql "CONNECTION_STRING_NUEVA" -f sgv_AAAA-MM-DD.sql`
  3. Los usuarios de login (Authentication) también deben volver; si no, recrearlos con
     `crear-auth.js` / `reset-pass.js` del servidor.
  4. Actualizar en Render `SUPABASE_URL` y `SUPABASE_SERVICE_KEY` con los del proyecto nuevo.
  5. Actualizar la dirección de Supabase en el repo SGV: `js/supabase.js` (SB_URL) e `index.html`. Publicar.
- Los scripts de `sgv-server/migracion/` son la historia de cambios de estructura; NO reemplazan un volcado completo.

## 5. Prueba final después de restaurar
1. Entrar con un usuario nivel 99.
2. Abrir Clientes, Facturación, Recibos, Cuenta Corriente: que muestren datos.
3. Grabar algo de prueba y anularlo.
4. Mandar un PDF por mail (prueba SMTP).
5. Verificar que los demás usuarios entran y ven lo que corresponde a su nivel.
