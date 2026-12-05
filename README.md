# EventLogix

> PWA *offline-first* de acreditación, control de acceso y logística para eventos masivos.
> Materia: **Desarrollo de Aplicaciones Web Progresivas (PWA)** · UTEZ · 10A

| | |
|---|---|
| **Repositorio** | https://github.com/AmauriGC/EventLogix |
| **App (GitHub Pages · entrega oficial)** | https://amaurigc.github.io/EventLogix/ |
| **App (servidor del equipo)** | https://eventlogix.duckdns.org/ |
| **Guía de estudio del equipo** | https://amaurigc.github.io/Presentacion-Ergon/eventlogix/ |
| **Estado** | 📄 Fase 0: documentación y organización del equipo |

> Las dos URLs se activan cuando exista el primer `index.html` en `main` y `prod`. Detalle en [`docs/despliegue.md`](./docs/despliegue.md).

### Ramas

| Rama | Rol |
|---|---|
| `develop` | **Trunk**: aquí se integra el trabajo diario (rama por defecto) |
| `main` | Versión estable → GitHub Pages |
| `prod` | Versión en el servidor → Jenkins |

---

## ¿Qué problema resuelve?

En congresos y ferias la red se satura y el registro se detiene. EventLogix permite que el staff siga trabajando **sin internet**:

- **Acceso en puerta:** valida boletos contra un padrón guardado en el teléfono y bloquea el doble check-in.
- **Credencial digital en sitio:** toma la foto con la cámara frontal y genera el gafete.
- **Recepción de proveedores:** registra entregas con GPS (o andén manual) y foto de evidencia con la cámara trasera.
- **Encuesta de salida:** modo kiosco que se reinicia solo.
- **Tablero:** aforo por sala, incidencias, satisfacción y pendientes de sincronizar.

Todo lo que se captura sin red se guarda en **IndexedDB** (patrón Outbox) y se envía solo con **Background Sync** cuando vuelve la conexión.

## Reglas que no se rompen

1. **JavaScript vanilla al 100 %.** Sin frameworks ni Workbox, Dexie, PouchDB o idb.
2. **Cero `async` / `await`.** Solo `new Promise()`, `.then()`, `.catch()` y `Promise.all()`.
3. **Rutas relativas `./`** en todo, para que funcione en GitHub Pages y en el servidor.
4. **Ningún permiso al abrir la app.** Cámara y GPS solo después de la tarjeta de pre-permiso.

## Equipo

| Integrante | Módulo |
|---|---|
| Francisco Cereth Alarcon | 1 · Arquitectura base, Cache API e instalabilidad |
| Maximiliano Torres Ménez | 2 · Persistencia IndexedDB y patrón Outbox |
| Cristian Amauri Gonzaga Castañeda | 3 · Background Sync, cámara y GPS |
| Viridiana Portilla Palestina | 4 · Reglas de negocio, anti-duplicidad y tablero |

## Documentación

| Documento | Para qué sirve |
|---|---|
| [`AGENTS.md`](./AGENTS.md) | **Lo primero que lee cualquier IA** (y buen resumen para personas): reglas del profe, arquitectura y Git |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | **Léanlo primero.** Guía rápida: configuración inicial y el flujo en un minuto |
| [`docs/git/`](./docs/git/) | Flujo de Git completo, convención de commits y qué no subir (como en Ergon) |
| [`docs/plan-de-trabajo.md`](./docs/plan-de-trabajo.md) | Reparto, fases y tareas de cada integrante |
| [`docs/contratos.md`](./docs/contratos.md) | Estructura de carpetas, funciones que expone cada módulo y modelo de datos |
| [`docs/despliegue.md`](./docs/despliegue.md) | Ambientes, ramas que se publican y qué cuidar para que funcione en Pages y en el servidor |
| [`docs/defensa.md`](./docs/defensa.md) | Guion de la demo y preguntas probables por módulo |
| [`docs/enunciado.md`](./docs/enunciado.md) | Requerimientos originales del profe |

## Estructura planeada

```
├── index.html            App Shell
├── manifest.json
├── sw.js                 Caché + sync
├── css/styles.css
├── icons/                192, 512 y apple-touch-icon
├── data/                 JSON de prueba (eventos, asistentes, proveedores)
├── js/                   Módulos (ver docs/contratos.md)
└── docs/                 Documentación del equipo
```

## Secciones técnicas (se llenan durante el desarrollo)

Estas secciones las pide el entregable. Cada dueño completa la suya en su PR:

- **Estrategias de caché** · Francisco
- **Esquema de Object Stores** · Maximiliano
- **Sincronización y hardware** · Cristian
- **Reglas de negocio (RN-01 a RN-07)** · Viridiana

## Cómo probarla localmente

Los Service Workers necesitan `localhost` o HTTPS. Desde la raíz del repo:

```bash
python -m http.server 8080
# abrir http://localhost:8080
```
