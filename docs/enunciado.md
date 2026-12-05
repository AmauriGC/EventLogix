# EventLogix – Plataforma PWA de Acreditación, Control de Acceso y Logística de Eventos Masivos

**Asignatura:** Desarrollo de Aplicaciones Web Progresivas (PWA)

**Modalidad:** Equipo de 4 Integrantes (Desarrollo Integral Offline-First)

**Restricciones Arquitectónicas No Negociables:**

1. **100% JavaScript Vanilla:** Prohibido el uso de frameworks (React, Angular, Vue) y librerías externas para PWA o base de datos (`Workbox`, `Dexie`, `PouchDB`, `idb`).
2. **Cero `async / await`:** Toda la asincronía debe construirse y consumirse mediante `new Promise()`, `.then()`, `.catch()` y `Promise.all()`.
3. **Producción en GitHub Pages:** Despliegue funcional bajo HTTPS con rutas relativas (`./`) verificable tanto en computadora como en dispositivos móviles físicos (Android e iOS).

## 1. Planteamiento del Problema y Alcance Ampliado (4 Integrantes)

Las agencias organizadoras de congresos, exposiciones, ferias tecnológicas y eventos institucionales operan en auditorios cerrados, centros de convenciones o recintos feriales donde la alta concentración de asistentes satura las antenas celulares y colapsa las redes Wi-Fi locales. El control operativo durante el evento presenta cuatro cuellos de botella críticos:

1. **Filas interminables en el registro y entrega de gafetes:** Al depender de internet en la nube para validar boletos o emitir credenciales digitales, cualquier caída de red detiene el acceso al recinto y obliga a regresar a listas impresas.
2. **Descontrol en la recepción de mobiliario y proveedores:** En los muelles de carga, los proveedores entregan equipo audiovisual, mobiliario y coffee break en distintos horarios; sin evidencia fotográfica ni georreferencia de la zona de descarga, surgen disputas por faltantes o daños.
3. **Dificultad para emitir credenciales digitales en sitio:** Los asistentes registrados de último momento no cuentan con un gafete digital con fotografía verificable para ingresar a talleres o salas VIP.
4. **Baja tasa de retroalimentación al cierre del evento:** Al finalizar las ponencias, los asistentes abandonan el recinto sin responder encuestas de satisfacción porque los enlaces web tardan en cargar.

### Alcance Funcional del Sistema (4 Módulos / Responsabilidades)

Para justificar el trabajo colaborativo de **4 integrantes**, el sistema debe cubrir tanto el flujo de puertas de acceso/acreditación como la recepción logística de proveedores y evaluación de cierre, dividido en cuatro frentes técnicos:

- **Integrante 1 – Arquitectura Base, Cache API e Instalabilidad:** Diseño del *App Shell* ágil para operación en puerta, configuración de `manifest.json` (con guía manual para iOS), estrategias de caché diferenciadas (`Cache First` con TTL para agenda del evento, salas, proveedores y padrón pre-cargado de asistentes; `Network First` para métricas globales) y gestión de cuotas con expulsión FIFO.
- **Integrante 2 – Motor de Persistencia (`IndexedDB` + Patrón Outbox Multi-Store):** Diseño del mini-wrapper promisificado con múltiples *Object Stores* (`padron_asistentes`, `proveedores_logistica`, `outbox_accesos`, `outbox_logistica_encuestas`) y control transaccional de estados (`pendiente`, `sincronizado`, `duplicado_bloqueado`).
- **Integrante 3 – Sincronización en Segundo Plano y Módulos de Hardware:** Implementación de *Background Sync API* (`sync` en `sw.js`), notificación a interfaz mediante `postMessage`, respaldo controlado `online` para Safari/iOS, y ensamblado de los módulos reutilizables `camera-helper.js` (cámara frontal para foto de credencial/gafete digital y cámara trasera para evidencia de recepción de proveedores) y `geo-helper.js` (validación de puerta/muelle de descarga) bajo flujos de Pre-Permiso ético.
- **Integrante 4 – Lógica de Negocio, Motor Anti-Duplicidad y Tablero de Aforo:** Implementación de reglas de control de acceso (prevención de doble check-in, validación de cupo por sala/taller, verificación de entregas de proveedores) y tablero resumen de aforo real y satisfacción del evento.

## 2. Objetos de Negocio y Estructura de Datos

El sistema debe gestionar cinco entidades principales sincronizadas entre IndexedDB y una API REST simulada o backend ligero:

| **Entidad** | **Almacenamiento Local** | **Atributos Clave** |
| --- | --- | --- |
| **`EventosYSalas`** | Cache API (TTL 24h) + IndexedDB | `idEvento`, `nombreEvento`, `fecha`, `sede`, `salas[]` (`idSala`, `nombreSala`, `cupoMaximo`, `aforoActual`), `puertasAcceso[]` (`idPuerta`, `nombrePuerta`, `latitudRef`, `longitudRef`, `esInteriorSinGPS`) |
| **`Asistentes`** | Cache API (TTL 12h) + IndexedDB | `folioBoleto`, `nombreCompleto`, `correo`, `tipoPase` (`general` | `vip` | `ponente`), `fotoCredencialBase64`, `yaIngreso` (booleano) |
| **`ProveedoresLogistica`** | Cache API (TTL 24h) + IndexedDB | `idProveedor`, `empresa`, `contacto`, `recursoEntregado` (`audiovisual` | `mobiliario` | `catering`), `cantidadPactada`, `horaPactada` |
| **`RegistroAcceso`** | IndexedDB (`outbox_accesos`) | `folioCheckIn`, `folioBoleto`, `idSala`, `timestampIngreso`, `fotoGafeteBase64`, `metodoValidacion` (`padron_local` | `alta_sitio`), `estatusSync` (`pendiente` | `sincronizado`) |
| **`EntregaLogisticaYEvaluacion`** | IndexedDB (`outbox_logistica_encuestas`) | `folioRegistro`, `tipoRegistro` (`recepcion_proveedor` | `encuesta_salida`), `idProveedor` (si aplica), `cantidadRecibida`, `condicionEntrega` (`completa` | `incompleta` | `danada`), `coordenadasPuerta` (`lat`, `lng`, `precisionMetros`), `evidenciaFotoBase64`, `calificacionEstrellas` (1–5), `estatusSync` |

## 3. Reglas de Negocio Obligatorias

La aplicación debe validar y hacer cumplir estas **7 reglas de negocio** durante la operación del staff en el evento:

1. **RN-01 (Prevención de Doble Check-In Offline):** Al validar un `folioBoleto` en puerta, el sistema consultará tanto el padrón base como el *Object Store* local `outbox_accesos` en IndexedDB. Si el asistente ya tiene un ingreso registrado en el turno actual (`yaIngreso === true`), el sistema bloqueará el acceso y mostrará una alerta roja indicando la hora exacta en que ingresó previamente.
2. **RN-02 (Control de Aforo Máximo por Sala/Taller):** Antes de registrar el ingreso a una sala o taller específico, el sistema verificará que `aforoActual < sala.cupoMaximo`. Si la sala alcanzó el 100% de su capacidad, bloqueará nuevos registros hacia esa sala y sugerirá redireccionar al asistente a una sala alterna.
3. **RN-03 (Emisión de Credencial Digital en Sitio con Cámara Frontal):** Para asistentes nuevos registrados en sitio (`alta_sitio`) o asistentes sin fotografía en el padrón, el sistema exigirá capturar su retrato mediante `camera-helper.js` utilizando por defecto la **cámara frontal (`user`)** (con aviso previo de consentimiento ético) para generar en pantalla su credencial digital con folio y código visual.
4. **RN-04 (Validación de Zona de Descarga de Proveedores):** Al registrar la llegada de un proveedor en los muelles de carga (`recepcion_proveedor`), el sistema invocará `geo-helper.js`. Si la puerta es exterior (`esInteriorSinGPS: false`) y la distancia respecto a (`latitudRef`, `longitudRef`) supera los **100 metros**, marcará la recepción como `fuera_zona_descarga`. Si el muelle es techado o subterráneo (`esInteriorSinGPS: true` o `TIMEOUT` GPS), activará el **Plan B manual** solicitando el número de andén/puerta física.
5. **RN-05 (Evidencia Fotográfica Obligatoria en Incidencias de Proveedores):** Si el miembro del staff marca la entrega de un proveedor como `'incompleta'` o `'danada'` (o cuando `cantidadRecibida < proveedor.cantidadPactada`), el sistema activará la **cámara trasera (`environment`)** y exigirá capturar al menos **1 fotografía** de evidencia antes de permitir firmar la recepción.
6. **RN-06 (Optimización y Compresión de Fotografías Offline):** Tanto los retratos de credenciales digitales como las evidencias de mobiliario/proveedores deben redimensionarse mediante un `<canvas>` oculto a un ancho máximo de **600 px** (para retratos) y **800 px** (para logística) en formato JPEG (`calidad: 0.7`) antes de encolarse en IndexedDB.
7. **RN-07 (Encuesta Rápida Kiosco e Inmutabilidad Post-Sincronización):** El módulo de encuesta de salida (`encuesta_salida`) debe reiniciarse automáticamente tras cada envío para operar en modo kiosco sin red. Una vez que cualquier registro de acceso, proveedor o encuesta pasa de `'pendiente'` a `'sincronizado'`, queda bloqueado contra edición individual.

## 4. Requisitos Técnicos de Arquitectura PWA

### A. Instalabilidad y Soporte Multiplataforma (`manifest.json` e `index.html`)

- Configuración completa de `manifest.json` con `display: "standalone"`, `start_url: "./index.html"`, `scope: "./"` e iconos PNG exactos de `192x192` y `512x512`.
- Captura del evento `beforeinstallprompt` para botón de instalación propio en Android/Chrome.
- Compatibilidad explícita con **iOS/Safari**: detección de plataforma para mostrar instrucciones visuales de instalación manual (*Compartir $\rightarrow$ Agregar a inicio*), `<link rel="apple-touch-icon">` y atributos `autoplay playsinline muted` en el `<video>` de cámara para evitar pantalla completa automática en WebKit.

### B. Estrategias de Caché y Gestión de Almacenamiento (`sw.js`)

- **App Shell (`Cache First`):** Precaché de vistas, estilos, iconos y módulos JS (`db-helper.js`, `camera-helper.js`, `geo-helper.js`, `app.js`).
- **Padrón de Asistentes, Salas y Proveedores (`Cache First` con TTL):** Almacenamiento dinámico con estampado de tiempo (`x-sw-timestamp`) para garantizar validación instantánea en puerta aunque caiga el internet del recinto.
- **Reportes y Tablero de Aforo (`Network First` con Fallback a Caché):** Caché dinámica limitada a **30 registros** aplicando política de expulsión FIFO.

### C. Persistencia Transaccional y Background Sync (`IndexedDB` + `sw.js`)

- Uso exclusivo de promesas explícitas (`new Promise`) manejando correctamente `onupgradeneeded`, `tx.oncomplete` y `tx.onerror`.
- Encolado dual en IndexedDB (`outbox_accesos` y `outbox_logistica_encuestas` en estado `'pendiente'`) cuando falla la conexión de red.
- Sincronización automática en segundo plano mediante `self.addEventListener('sync')` incluso con la aplicación cerrada, notificación a pestañas activas con `postMessage`, y respaldo condicional mediante `window.addEventListener('online')` exclusivo para navegadores sin `SyncManager` (Safari/iOS).

### D. Hardware Ético y Reutilizable (`camera-helper.js` y `geo-helper.js`)

- Cero solicitudes automáticas de permisos al iniciar la aplicación.
- Tarjetas de **Pre-Permiso UX** explicando el propósito antes de invocar `getUserMedia()` o `getCurrentPosition()`.
- Alternancia limpia entre cámara frontal (`user` para gafetes) y trasera (`environment` para proveedores) garantizando siempre la liberación previa del sensor con `track.stop()`.

## 5. Entregables del Equipo y Protocolo de Defensa Final

### Entregables Obligatorios

1. **Repositorio Público en GitHub:** Código fuente modular en Vanilla JS, historial de commits que evidencie la participación equitativa de los **4 integrantes** y archivo `README.md` documentando el esquema de *Object Stores*, las reglas anti-duplicidad/aforo y las estrategias de caché.
2. **Despliegue Vivo en GitHub Pages:** URL pública HTTPS 100% operativa y auditable en Chrome DevTools sin errores de rutas relativas.

### Dinámica de Evaluación Presencial (Defensa en Equipo e Individual)

La evaluación se realizará proyectando la laptop del equipo y probando en vivo la PWA instalada en un **teléfono móvil (Android o iPhone)**:

1. **Demostración de Flujo Completo (5 minutos – Todo el equipo):**
    - Instalación de la PWA en el teléfono móvil y activación de **Modo Avión** físico.
    - Simulación de operación en puerta sin red: acreditación en sitio con cámara frontal y emisión de credencial digital comprimida, intento de doble check-in bloqueado por regla de negocio, y recepción incompleta de un proveedor usando cámara trasera + GPS/Plan B.
    - Cierre total de la PWA, desactivación del Modo Avión y demostración de la sincronización automática en segundo plano de ambos *Object Stores*.
2. **Interrogatorio Técnico Individual (90 segundos por integrante):**
    - Cada integrante defenderá su módulo y responderá una pregunta de diagnóstico o modificación en vivo sobre el código fuente (por ejemplo: explicar cómo se evita el doble check-in estando offline, cómo funciona la alternancia entre cámara frontal y trasera con `track.stop()`, el manejo de `Promise.all()` en el `sync` del Service Worker, o el comportamiento de `playsinline` y permisos aislados en iOS).