# Plan de trabajo

> Plan base de **Francisco Cereth Alarcon**, con ajustes de integración de **Cristian Amauri Gonzaga Castañeda**.
> Cómo trabajar con Git: [`CONTRIBUTING.md`](../CONTRIBUTING.md) · Funciones y datos: [`contratos.md`](./contratos.md)

---

## 1. Reparto de módulos

| Integrante | Módulo | Archivos de los que es dueño |
|---|---|---|
| **Francisco Cereth Alarcon** | 1 · Arquitectura base, Cache API e instalabilidad | `index.html`, `manifest.json`, `sw.js` (caché, install, activate, fetch), `js/app.js`, `css/`, `icons/` |
| **Maximiliano Torres Ménez** | 2 · Persistencia IndexedDB y patrón Outbox | `js/db-helper.js` |
| **Cristian Amauri Gonzaga Castañeda** | 3 · Background Sync, cámara y GPS | `sw.js` (solo el evento `sync`), `js/sync-helper.js`, `js/camera-helper.js`, `js/geo-helper.js`, `js/vistas/proveedores.js` (D1) |
| **Viridiana Portilla Palestina** | 4 · Reglas de negocio, anti-duplicidad y tablero | `js/reglas.js`, `js/vistas/*.js` (menos `proveedores.js`), `data/*.json` |

**Regla de oro:** cada quien hace commits **desde su cuenta y en sus archivos**. Para tocar el archivo de otro, se avisa en el grupo y se hace en un PR que el dueño revise (GitHub lo pide automático con `CODEOWNERS`).

> [!NOTE]
> **Decidido (D1):** `js/vistas/proveedores.js` pasa a Cristian. Es la vista que más usa cámara y GPS, y el Módulo 4 es el que más carga tiene. Las reglas RN-04 y RN-05 siguen en `js/reglas.js` (`Reglas.validarZona` y `Reglas.requiereEvidencia`, de Viridiana) y la vista solo las llama. Ver sección 6.

---

## 2. Fases

| Fase | Qué pasa | Quién | Hito |
|---|---|---|---|
| **0 · Arranque** | Documentación, ramas protegidas, Issues y Project; Cristian invita a cada quien; `git config` de cada quien | Cristian (repo) + todos aceptan la invitación y confirman su primer push | Todos aparecen en *Contributors* |
| **1 · Base en paralelo** | Cada quien programa sus funciones contra los [contratos](./contratos.md), con datos falsos si el otro módulo aún no existe | Todos | `v0.1.0` App Shell en Pages · `v0.2.0` módulos base |
| **2 · Integración** | Conectar vistas con DB, cámara, GPS y sync. Aquí se arreglan los choques | Todos, idealmente en sesión juntos | `v0.3.0` flujo offline completo |
| **3 · Pruebas offline** | Ensayo completo de [`defensa.md`](./defensa.md) en Android y iPhone | Todos | Ensayo ✅ x2 |
| **4 · Cierre** | README completo, consola de Pages sin errores, checklist final | Todos | `v1.0.0` entrega |

**Fecha de defensa:** _por confirmar con el profe._

### Ritmo para que el historial se vea parejo

- Cada casilla de la sección 3 equivale a **1 o 2 commits** en una rama corta y su PR.
- Meta: **8 a 12 commits por persona** repartidos en varios días. Si aparecen 40 commits en una noche, se nota.
- Cada quien **revisa** al menos un PR de cada compañero.
- Cada casilla de la sección 3 ya existe como **Issue** asignada a su módulo, dentro del Project **EventLogix** (ver sección 5). El PR la cierra con `Closes #n`.

---

## 3. Tareas por integrante

### 3.1 Francisco · Arquitectura base, Cache API e instalabilidad

- [ ] `index.html`: App Shell con navegación entre vistas (Acceso, Proveedores, Encuesta, Tablero), un contenedor por vista e indicador online/offline.
- [ ] Orden de carga de scripts: `db-helper.js` → `camera-helper.js` → `geo-helper.js` → `sync-helper.js` → `reglas.js` → `vistas/*.js` → `app.js` (`sync-helper` antes de las vistas porque `tablero.js` usa `Sync.alTerminar`).
- [ ] `manifest.json`: `display: "standalone"`, `start_url: "./index.html"`, `scope: "./"`, iconos 192 y 512 **exactos**, `theme_color` y `background_color`.
- [ ] iOS: `<link rel="apple-touch-icon">`, meta `apple-mobile-web-app-capable` y detección de iPhone con instrucciones "Compartir → Agregar a inicio".
- [ ] Android: capturar `beforeinstallprompt` y mostrar un botón propio de "Instalar".
- [ ] `sw.js` · App Shell **Cache First**: precachear HTML, CSS, iconos y todos los JS.
- [ ] `sw.js` · **Cache First con TTL** para `./data/*.json` con el header `x-sw-timestamp` (24 h eventos y proveedores, 12 h asistentes).
- [ ] `sw.js` · **Network First** para el tablero (GET a la API), caché limitada a **30 entradas** con expulsión **FIFO**.
- [ ] `App.prePermiso(titulo, motivo)` y estilos de las tarjetas.
- [ ] Limpieza de cachés viejas en `activate` y `CACHE_VERSION`, borrando **solo** las que empiezan con `eventlogix-` ([despliegue](./despliegue.md)).
- [ ] README: sección "Estrategias de caché".

**Preguntas probables:** ¿Cómo sabe el SW que el padrón caducó? ¿Por qué el tablero usa Network First y no Cache First? ¿Qué pasa con la caché vieja al cambiar `CACHE_VERSION`?

### 3.2 Maximiliano · IndexedDB y patrón Outbox

- [ ] `DB.abrir()` con `new Promise`, manejando `onupgradeneeded`, `onsuccess` y `onerror`.
- [ ] Crear los 4 Object Stores con sus `keyPath` e índices ([contratos §3](./contratos.md#3-db-helperjs--objeto-global-db)).
- [ ] `DB.guardar` y `DB.obtener`, resolviendo en `tx.oncomplete` y rechazando en `tx.onerror`.
- [ ] `DB.obtenerTodos` y `DB.buscarPorIndice`.
- [ ] `DB.pendientes(store)`: solo `estatusSync === 'pendiente'` (ignora `duplicado_bloqueado`).
- [ ] `DB.marcarSincronizado` y `DB.actualizar` con bloqueo si ya está sincronizado (RN-07).
- [ ] Funcionar dentro del SW (`self.DB`) y probarlo con `importScripts('./js/db-helper.js')`.
- [ ] `DB.cargarPadron()`: leer `./data/asistentes.json` y `proveedores.json` y guardarlos en sus stores.
- [ ] Página o comandos de prueba para demostrar cada función (capturas para el README).
- [ ] README: sección "Esquema de Object Stores".

**Preguntas probables:** ¿Por qué resuelves en `tx.oncomplete` y no en `request.onsuccess`? ¿Qué pasa si cambias la versión de la BD? ¿Cómo bloqueas la edición de un registro sincronizado?

### 3.3 Cristian · Background Sync, cámara y GPS

- [ ] `camera-helper.js`: `Camara.iniciar` con `getUserMedia({ video: { facingMode: modo } })`; el `<video>` lleva `autoplay playsinline muted`.
- [ ] `Camara.cambiar`: `track.stop()` en **todos** los tracks antes de abrir la otra cámara.
- [ ] `Camara.capturar(videoEl, anchoMax)`: `<canvas>` oculto, escalar a 600 (retrato) u 800 (logística) y `toDataURL('image/jpeg', 0.7)` (RN-06).
- [ ] `geo-helper.js`: `Geo.obtenerPosicion(timeoutMs)` con `getCurrentPosition` en `new Promise`; rechaza con `'TIMEOUT'`.
- [ ] `Geo.distanciaMetros` con la fórmula de Haversine.
- [ ] Configurar la API simulada (MockAPI) y **probar un POST con una foto real** para confirmar que acepta el tamaño.
- [ ] `sync-helper.js`: `Sync.sincronizarOutbox()` compartida (página y SW), envío individual por registro y reintento solo de los fallidos.
- [ ] `sw.js` · evento `sync` con etiqueta `'sync-outbox'` y `event.waitUntil(...)`.
- [ ] Aviso a pestañas con `self.clients.matchAll()` + `postMessage`.
- [ ] `Sync.encolar()` con `SyncManager` y respaldo `online` solo si no existe (Safari/iOS). `Sync.alTerminar(callback)`.
- [ ] README: sección "Sincronización y hardware".

**Preguntas probables:** ¿Por qué `track.stop()` antes de cambiar de cámara? ¿Qué hace `Promise.all` en el sync y qué pasa si falla un solo registro? ¿Qué es `playsinline`? ¿Por qué en iPhone no hay Background Sync?

> [!WARNING]
> Background Sync con la app cerrada **solo funciona en Chrome/Android**. La demo principal se hace en el **Android de Francisco**. En iPhone se muestra el respaldo con `online` con la app abierta.

### 3.4 Viridiana · Reglas de negocio, anti-duplicidad y tablero

- [ ] `data/eventos.json`, `asistentes.json` y `proveedores.json`: 1 evento, 3 o 4 salas (una con cupo 2 para probar el lleno), 15 a 20 asistentes (algunos sin foto), 4 proveedores y al menos una puerta con `esInteriorSinGPS: true`.
- [ ] **RN-01** `Reglas.validarCheckIn(folioBoleto, idSala)`: revisa padrón **y** `outbox_accesos`. Si ya entró, alerta roja con la **hora exacta** y guarda el intento como `duplicado_bloqueado`.
- [ ] **RN-02** `Reglas.validarAforo(idSala)`: aforo calculado offline; si está llena, bloquear y sugerir sala alterna con lugar.
- [ ] **RN-03** vista Acceso: alta en sitio o asistente sin foto → pre-permiso → cámara `'user'` → credencial digital con folio y código visual.
- [ ] **RN-04** vista Proveedores: con GPS, más de 100 m → `fuera_zona_descarga`. Si `esInteriorSinGPS` o `TIMEOUT` → Plan B con número de andén manual.
- [ ] **RN-05** vista Proveedores: `incompleta`, `danada` o `cantidadRecibida < cantidadPactada` → al menos 1 foto con cámara `'environment'` antes de firmar.
- [ ] **RN-07** vista Encuesta: estrellas 1–5; al enviar se guarda en el outbox y el formulario **se reinicia solo**.
- [ ] Vista Tablero: aforo por sala, total de ingresos, recepciones con incidencia, promedio de satisfacción, pendientes vs. sincronizados.
- [ ] Mensajes claros: rojo para bloqueo, verde para OK.
- [ ] README: sección "Reglas de negocio" (cada RN y en qué función está).

**Preguntas probables:** ¿Cómo evitas el doble check-in sin internet? ¿Cómo sabes el aforo si no hay red? ¿Qué pasa si el GPS no responde en un sótano?

---

## 4. Dependencias entre módulos

```
           Francisco (shell, SW, prePermiso)
                 │
   ┌─────────────┼──────────────┐
   ▼             ▼              ▼
Maximiliano   Cristian        Viridiana
(DB)  ──────▶ (Sync usa DB)   (vistas usan DB, Camara, Geo, Sync, App.prePermiso)
   └──────────────────────────▶
```

Para no bloquearse: cada quien programa **contra las firmas** de [`contratos.md`](./contratos.md). Si la función del otro aún no existe, usa una versión falsa temporal que regrese una `Promise.resolve(...)` con datos de ejemplo, y la borra al integrar.

---

## 5. Comunicación

| Qué | Dónde |
|---|---|
| Tareas y quién las tiene | Project **EventLogix** en GitHub (tablero con las Issues) |
| Avances diarios y bloqueos | Grupo del equipo (un mensaje corto: qué hice, qué sigue, en qué estoy atorado) |
| Cambios a un contrato | Grupo **antes** de cambiarlo, y PR que actualice `docs/contratos.md` |
| Dudas técnicas sobre un PR | Comentarios del PR |

---

### Tablero del Project

Cada Issue avanza por estas columnas. Muévela tú cuando cambie su estado:

| Columna | Cuándo |
|---|---|
| **Todo** | Aún nadie la empieza |
| **In Progress** | Ya creaste la rama y estás trabajando |
| **In Review** | Abriste el PR y esperas revisión |
| **Done** | El PR se fusionó en `develop` (se mueve sola al cerrar la Issue) |

Etiquetas: `modulo-1` a `modulo-4` para saber de quién es, `rn` para las reglas de negocio, `docs` para README y documentación.

---

## 6. Decisiones pendientes

Se votan en el grupo y quien la resuelva actualiza este documento y [`contratos.md`](./contratos.md).

| # | Tema | Propuesta | Afecta a |
|---|---|---|---|
| D1 | Reparto | ✅ **Decidido:** `vistas/proveedores.js` pasa a Cristian para equilibrar carga; las reglas RN-04 y RN-05 se quedan en `reglas.js` | Cristian, Viridiana |
| D2 | Duplicados | ✅ **Decidido:** los intentos bloqueados se guardan en `outbox_accesos` con `duplicado_bloqueado`; el sync los ignora | Maximiliano, Viridiana |
| D3 | Zona de descarga | ✅ **Decidido:** campos `validacionZona` y `andenManual` en `outbox_logistica_encuestas` | Maximiliano, Viridiana |
| D4 | Aforo offline | ✅ **Decidido:** `aforoActual` = aforo del JSON + ingresos de hoy de esa sala en `outbox_accesos` | Viridiana |
| D5 | "Turno actual" (RN-01) | ✅ **Decidido:** turno = día local del teléfono (no `evento.fecha`, que es informativo); un folio entra una vez por sala por día | Viridiana |
| D6 | Tablero | ✅ **Decidido:** Network First (FIFO 30) contra `GET API_URL/accesos` y `/logistica`; sin red muestra la última copia y lo local | Francisco, Viridiana |
| D7 | Fotos en la API | ✅ **Decidido:** MockAPI responde 413 arriba de ~100 KB. Si el registro pesa más de 90 KB en JSON se envía sin la foto (`null`) y con `fotoSoloLocal: true`; la foto se queda en IndexedDB | Cristian |

---

## 7. Checklist final antes de entregar

- [ ] `grep -rn "async\|await" js/ sw.js` no regresa nada.
- [ ] Ninguna ruta empieza con `/` (todas con `./`).
- [ ] Sin librerías externas en `index.html` ni en los JS.
- [ ] Iconos de exactamente 192x192 y 512x512, más `apple-touch-icon` de 180x180.
- [ ] La app no pide cámara ni GPS al abrir.
- [ ] La URL de Pages abre sin errores en la consola de Chrome.
- [ ] Funciona instalada en Android **y** en iPhone.
- [ ] README con esquema de Object Stores, reglas anti-duplicidad/aforo, estrategias de caché, integrantes con su módulo y URL de Pages.
- [ ] En *Insights → Contributors* los 4 aparecen con commits repartidos de forma pareja.
- [ ] La versión final está en `main` (Pages) y en `prod` (servidor), con la etiqueta `v1.0.0`.
