# AGENTS.md — EventLogix

> Reglas para agentes de IA (Claude, Copilot, Cursor, opencode, Codex u otro)
> que trabajen en este repositorio. **Léelo completo antes de hacer cualquier
> cosa.** Si eres una persona del equipo, también te sirve como resumen.

Proyecto escolar (UTEZ 10A, materia de PWA): app web progresiva *offline-first*
de acreditación, control de acceso y logística de eventos. Equipo de 4; cada
integrante es dueño de un módulo y **debe poder explicar y modificar su código
en vivo** frente al profesor.

## 1. Documentación (obligatorio, en este orden)

Antes de escribir código o de hacer cualquier operación de Git, lee:

1. `README.md` — qué es el proyecto, equipo, ramas y enlaces.
2. `docs/git/FLUJO_GIT.md` — ramas, flujo diario, PRs, conflictos y promoción.
3. `docs/git/CONVENCION_COMMITS.md` — formato y tamaño de los commits.
4. `docs/git/REGLAS_IGNORE.md` — qué no se sube (el repo es público).
5. `docs/contratos.md` — funciones que expone cada módulo y modelo de datos.
6. `docs/plan-de-trabajo.md` — tareas de cada integrante y decisiones pendientes.
7. `docs/enunciado.md` — requerimientos originales del profesor.

Si algo de lo que te piden contradice estos documentos, **no lo hagas en
silencio**: explica la contradicción y pregunta.

## 2. Reglas del profesor (no negociables)

Romper cualquiera de estas reprueba el proyecto:

1. **JavaScript vanilla al 100 %.** Prohibido React, Vue, Angular y cualquier
   librería de PWA o base de datos: Workbox, Dexie, PouchDB, idb, idb-keyval.
   Sin CDNs ni `npm install`.
2. **Cero `async` / `await`.** Toda la asincronía con `new Promise()`, `.then()`,
   `.catch()` y `Promise.all()`. Esto incluye ejemplos, pruebas y el Service
   Worker. No conviertas código existente a `async`/`await` "para limpiarlo".
3. **Rutas relativas con `./`** en HTML, JS, `manifest.json` y `sw.js`. Nunca
   `/archivo`. La app vive en una subcarpeta de GitHub Pages.
4. **Ningún permiso al abrir la app.** Cámara y GPS solo después de
   `App.prePermiso(titulo, motivo)`.
5. `<video>` de cámara siempre con `autoplay playsinline muted`; al cambiar de
   cámara, `track.stop()` en todos los tracks antes de abrir la otra.
6. Fotos comprimidas con `<canvas>`: 600 px (retratos) y 800 px (logística),
   JPEG calidad 0.7.

## 3. Arquitectura que hay que respetar

- **Scripts clásicos con un objeto global** (`self.DB`, `self.Sync`,
  `self.Camara`, `self.Geo`, `self.Reglas`, `self.App`). Sin `import`/`export`:
  el Service Worker carga archivos con `importScripts()`.
- Los helpers (`db-helper.js`, `sync-helper.js`, `camera-helper.js`,
  `geo-helper.js`) **no tocan el DOM**. `db-helper.js` y `sync-helper.js` también
  corren dentro del Service Worker.
- Las firmas de `docs/contratos.md` son un acuerdo del equipo. No cambies una
  firma sin que la persona lo pida; si se cambia, se actualiza
  `docs/contratos.md` en el mismo PR.
- IndexedDB: resolver en `tx.oncomplete`, rechazar en `tx.onerror`; stores solo
  en `onupgradeneeded`.
- Nombres con prefijo: cachés `eventlogix-...` y base de datos `eventlogix-db`.
  En `activate` se borran **solo** cachés `eventlogix-*` viejas (el dominio se
  comparte con otras PWAs).
- Sincronización: cada registro se envía y se marca por separado; un fallo no
  provoca reenvío de los que ya llegaron. Respaldo con evento `online` **solo**
  si no existe `SyncManager`.

## 4. Dueños de módulo

| Módulo | Dueño | Archivos |
|---|---|---|
| 1 · Arquitectura, caché e instalabilidad | Francisco | `index.html`, `manifest.json`, `sw.js` (caché), `js/app.js`, `css/`, `icons/` |
| 2 · IndexedDB y Outbox | Maximiliano | `js/db-helper.js` |
| 3 · Sync, cámara y GPS (y despliegue) | Cristian | `sw.js` (evento `sync`), `js/sync-helper.js`, `js/camera-helper.js`, `js/geo-helper.js`, `js/vistas/proveedores.js` (D1), archivos de despliegue |
| 4 · Reglas de negocio y vistas | Viridiana | `js/reglas.js`, `js/vistas/*.js` (menos `proveedores.js`), `data/*.json` |

Pregunta a la persona con la que trabajas **cuál es su módulo** y limita tus
cambios a sus archivos. Si hace falta tocar el archivo de otro integrante,
dilo explícitamente para que lo avise al equipo.

## 5. Git

- `develop` es el tronco y la rama base. **Nunca** hagas commit ni push a
  `develop`, `main` o `prod`: están protegidas y todo entra por Pull Request.
- Ramas de trabajo desde `develop`: `feat/…`, `fix/…`, `docs/…`, `style/…`,
  `refactor/…`, `test/…`, `chore/…`, cortas y en kebab-case.
- Antes de empezar y antes de subir: `git switch develop`, `git pull --no-rebase`,
  y en la rama de trabajo `git fetch origin` + `git merge origin/develop`.
- **Nunca** `git rebase` en ramas publicadas ni `git push --force`.
- Commits atómicos: `tipo(alcance): descripción` en minúscula, sin punto final,
  verbo en presente ("agrega", "corrige"); 10 archivos o menos; footer
  `Refs: #<issue>`.
- **No hagas commit, push ni abras PR sin que la persona lo pida.** Los commits
  los hace su cuenta: cuentan para su calificación individual.
- PR hacia `develop` con la plantilla completa y `Closes #<issue>`.
- Revisa `git status` antes de cada commit. Nunca subas secretos, IPs, `.env`,
  llaves ni fotos reales de personas.

## 6. Cómo ayudar sin perjudicar al equipo

- **La persona tiene que entender y defender el código.** Prefiere soluciones
  simples y explícitas a soluciones ingeniosas. Explica qué hace cada parte y
  por qué, sobre todo lo que podría preguntar el profesor (ver los repasos en
  `docs/defensa.md`).
- Cambios pequeños, uno por tema, en el orden de las Issues del Project.
- Comentarios breves en español, solo donde expliquen el **porqué**.
- Antes de dar algo por terminado, verifica:
  ```bash
  grep -rnE "\b(async|await)\b" js/ sw.js     # no debe salir nada
  grep -rnE '(src|href)="/' index.html          # no debe salir nada
  ```
  y que la app abra en `http://localhost:8080` (`python -m http.server 8080`)
  sin errores en la consola.
- Escribe en español.
