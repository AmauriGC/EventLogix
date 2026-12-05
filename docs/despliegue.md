# Despliegue

> Dónde vive la app, cómo llega cada cambio ahí y qué cuidar para que funcione en los dos lugares.

## Ambientes

| Ambiente | Rama | URL | Cómo se publica |
|---|---|---|---|
| **GitHub Pages** (entrega oficial) | `main` | https://amaurigc.github.io/EventLogix/ | Automático al fusionar en `main` |
| **Servidor del equipo** | `prod` | https://eventlogix.duckdns.org/ | Webhook de GitHub → Jenkins |
| Local | tu rama | http://localhost:8080 | `python -m http.server 8080` |

> [!IMPORTANT]
> El enunciado pide **producción en GitHub Pages** como requisito no negociable. Pages es la URL que se entrega y se evalúa. El servidor propio es un ambiente extra: suma, pero no sustituye a Pages.

Ambos ambientes sirven por **HTTPS**, que es obligatorio para el Service Worker, la cámara (`getUserMedia`) y el GPS en el teléfono.

## Flujo de un cambio

```
rama corta ──PR──▶ develop ──PR (hito)──▶ main ──▶ GitHub Pages
                                            │
                                            └──PR──▶ prod ──webhook──▶ Jenkins ──▶ eventlogix.duckdns.org
```

1. Cada quien fusiona sus ramas cortas en `develop` (ver [`CONTRIBUTING.md`](../CONTRIBUTING.md)).
2. Al cerrar un hito, Cristian abre el PR `develop → main`. Al fusionarlo, Pages se actualiza en 1 o 2 minutos.
3. Después, el PR `main → prod`. Al fusionarlo, GitHub avisa a Jenkins por webhook y Jenkins copia los archivos al servidor.

## Servidor del equipo

| Pieza | Detalle |
|---|---|
| Dominio | `eventlogix.duckdns.org` → instancia EC2 del equipo |
| HTTPS | Proxy nginx compartido con certificado de Let's Encrypt (certbot) |
| App | Contenedor `nginx:alpine` que sirve los archivos estáticos, detrás del proxy |
| Ruta | La app vive en la raíz del dominio |
| Cabeceras | `sw.js` con `Cache-Control: no-cache` para que los teléfonos detecten versiones nuevas del SW |
| Despliegue | Jenkins escucha el webhook de la rama `prod` |
| Responsable | Cristian |

Los archivos de despliegue del repo (`Dockerfile`, `docker-compose.yml`, `nginx.conf`, `.dockerignore` y `Jenkinsfile`) los agrega Cristian en un PR a `develop` cuando ya exista el primer `index.html`; no los pide el profe y no afectan a GitHub Pages.

La configuración del proxy, los certificados y el *job* de Jenkins los prepara Cristian y **no viven en este repositorio**. Tampoco se publican aquí IPs, puertos ni la URL de Jenkins: el repo es público.

## Qué cuidar en el código para que funcione en los dos lugares

En Pages la app vive **en una subcarpeta** (`/EventLogix/`) y en el servidor **en la raíz** del dominio. El mismo código tiene que funcionar en los dos, por eso:

| Regla | Motivo |
|---|---|
| **Todas las rutas con `./`**, nunca `/` | `/css/styles.css` apuntaría a la raíz del dominio, fuera de la app |
| `manifest.json` con `start_url: "./index.html"` y `scope: "./"` | Que la PWA instalada abra y controle solo su carpeta |
| Registrar el SW con `navigator.serviceWorker.register('./sw.js')` | El alcance del SW queda limitado a la carpeta de la app |
| **Nombres de caché con prefijo `eventlogix-`** (ej. `eventlogix-shell-v1`) | En `amaurigc.github.io` el dominio se comparte con las otras PWAs del usuario (prácticas), y la Cache Storage es **por dominio**, no por carpeta |
| En `activate`, borrar **solo** las cachés que empiezan con `eventlogix-` y no son la versión actual | Si se borran todas las que "no son la actual", también se borrarían las de las otras PWAs publicadas en `amaurigc.github.io` |
| Nombre de la base IndexedDB: `eventlogix-db` | Igual que la caché: IndexedDB también es por dominio |

> [!TIP]
> Antes de promover a `prod`, prueba la versión de `main` en Pages desde el teléfono. Si en Pages funciona con rutas `./`, en el servidor también.

## Verificar un despliegue

- [ ] La URL abre sin errores en la consola.
- [ ] DevTools → Application → Manifest: sin advertencias e iconos visibles.
- [ ] DevTools → Application → Service Workers: activo y con el alcance de la carpeta correcta.
- [ ] DevTools → Application → Cache Storage: solo cachés `eventlogix-*` de la versión actual.
- [ ] Se puede instalar desde el teléfono.
