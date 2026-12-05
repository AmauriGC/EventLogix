# Guion de la defensa

> Practicarlo **al menos 2 veces** completo, con los teléfonos reales que se van a usar.

## Antes de entrar

- [ ] Teléfono Android (Francisco) con Chrome actualizado y batería cargada.
- [ ] iPhone de respaldo (si alguien tiene) con Safari.
- [ ] La PWA abierta **una vez con internet** para que se cachee todo.
- [ ] IndexedDB vacía o con datos limpios de prueba.
- [ ] Laptop con DevTools abiertas en la URL de Pages y el teléfono conectado (`chrome://inspect`) para proyectar.
- [ ] Folios de prueba anotados: uno del padrón con foto, uno sin foto, y el nombre de la sala con cupo 2.

## Demo en equipo (5 minutos)

| # | Paso | Quién lo narra | Qué se ve |
|---|---|---|---|
| 1 | Abrir la URL en el teléfono e **instalar** la PWA | Francisco | Botón propio de instalar / guía iOS |
| 2 | Activar **Modo Avión** | Francisco | Indicador offline |
| 3 | Alta en sitio con **cámara frontal** (pre-permiso primero) | Cristian | Credencial digital con foto comprimida |
| 4 | Meter **el mismo folio** otra vez | Viridiana | Alerta roja con la hora del ingreso previo |
| 5 | Llenar la sala con cupo 2 | Viridiana | Bloqueo y sugerencia de sala alterna |
| 6 | Recepción **incompleta** de proveedor | Cristian / Viridiana | Cámara trasera obligatoria + GPS o Plan B de andén |
| 7 | Responder una encuesta | Viridiana | El formulario se reinicia solo |
| 8 | Mostrar IndexedDB: registros en `pendiente` | Maximiliano | Ambos outbox con datos |
| 9 | **Cerrar la app por completo** y quitar Modo Avión | Cristian | — |
| 10 | Mostrar que los registros pasaron a `sincronizado` | Maximiliano / Cristian | IndexedDB y la API con los datos |
| 11 | Intentar editar un registro sincronizado | Maximiliano | Bloqueado (RN-07) |

En iPhone, el paso 9 cambia: se abre la app para que el respaldo `online` dispare la sincronización.

## Interrogatorio individual (90 s por persona)

Cada quien debe poder **explicar y modificar en vivo** su propio código.

| Integrante | Preguntas probables |
|---|---|
| Francisco | ¿Cómo sabe el SW que el padrón caducó? ¿Cómo funciona la expulsión FIFO de 30 entradas? ¿Por qué el tablero es Network First? ¿Qué hace `beforeinstallprompt` y qué pasa en iOS? |
| Maximiliano | ¿Por qué resolver en `tx.oncomplete` y no en `request.onsuccess`? ¿Cuándo corre `onupgradeneeded`? ¿Cómo impides editar un registro sincronizado? ¿Cómo usa el SW tu archivo? |
| Cristian | ¿Por qué `track.stop()` antes de cambiar de cámara? ¿Qué hace `Promise.all` en el sync y qué pasa si falla un registro? ¿Qué es `playsinline`? ¿Por qué iOS usa `online`? ¿Cómo comprimes la foto? |
| Viridiana | ¿Cómo evitas el doble check-in sin internet? ¿Cómo calculas el aforo offline? ¿Qué pasa si el GPS no responde en un sótano? ¿Cuándo es obligatoria la foto de evidencia? |

## Si algo falla en vivo

| Problema | Plan B |
|---|---|
| El sync en segundo plano tarda | Chrome puede tardar segundos o minutos; abrir la app y mostrar el respaldo, o forzarlo desde DevTools → Application → Background Services / Service Workers → *Sync* |
| El GPS no responde adentro del salón | Es justo el caso del Plan B manual: aprovecharlo para mostrar RN-04 |
| La cámara no abre | Revisar permiso del sitio en el teléfono; tener una grabación corta del flujo como respaldo |
| Pages no carga | Llevar la app ya instalada y cacheada en el teléfono, o usar la URL del servidor: https://eventlogix.duckdns.org/ |
