## ¿Qué hace este PR?

<!-- Una o dos frases. Ej.: "Agrega Geo.distanciaMetros con Haversine para validar la zona de descarga (RN-04)". -->

Cierra #

## Módulo

- [ ] 1 · Arquitectura, caché e instalabilidad
- [ ] 2 · IndexedDB y Outbox
- [ ] 3 · Sync, cámara y GPS
- [ ] 4 · Reglas de negocio y tablero
- [ ] Documentación

## ¿Cómo lo probé?

<!-- Pasos concretos. Ej.: "localhost:8080 en Chrome, modo offline en DevTools, registré 2 accesos y vi los pendientes en IndexedDB". -->

## Capturas

<!-- Si cambia algo visible. -->

## Verificación

- [ ] Sin `async` ni `await` (`grep -rn "async\|await" js/ sw.js`)
- [ ] Sin librerías externas
- [ ] Todas las rutas empiezan con `./`
- [ ] No pide permisos al abrir la app
- [ ] Respeta las firmas de `docs/contratos.md` (o lo actualicé en este PR)
- [ ] La consola no muestra errores
- [ ] Solo toqué mis archivos (o avisé al dueño)
