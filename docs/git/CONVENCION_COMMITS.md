# Convención de commits — EventLogix

> Reglas para escribir commits en `AmauriGC/EventLogix`.
> Conventional Commits en español, igual que en Ergon: `tipo(alcance): descripción`.

## 1. Formato

```
tipo(alcance): descripción en minúscula

[cuerpo opcional: qué y por qué]

[footer opcional: Refs: #12, RN-01]
```

- **tipo**: una palabra de la lista de la sección 2.
- **alcance**: el área que tocas, en minúsculas (sección 3).
- **descripción**: en español, en **minúscula**, **sin punto final**, con verbo en
  presente: "agrega", "corrige", "documenta". Nada de "Se agregó..." ni mayúscula
  inicial.
- **cuerpo**: solo si hace falta explicar el por qué o el cómo. Máximo ~72
  caracteres por línea.
- **footer**: liga el commit con su Issue y su regla de negocio: `Refs: #12, RN-01`.

### Ejemplos correctos

```
feat(cache): agrega cache first con ttl para data/*.json
feat(db): crea los 4 object stores con sus índices
fix(camara): detiene los tracks antes de cambiar a environment
feat(reglas): bloquea el doble check-in con la hora del ingreso previo
docs(readme): documenta el esquema de object stores
style(ui): ajusta los colores de las tarjetas de pre-permiso
chore(sw): sube la versión de caché a eventlogix-shell-v3
```

### Ejemplos incorrectos

```
cambios                         <- no tiene tipo ni alcance
ya quedo                        <- no dice qué cambió
Login y cámara                  <- mezcla dos temas
Se agregó el manifest.          <- mayúscula, pasado y punto final
feat: avance                    <- descripción vacía de contenido
```

## 2. Tipos permitidos

| Tipo | Cuándo |
|---|---|
| `feat` | Funcionalidad nueva |
| `fix` | Corrección de un error |
| `docs` | Solo documentación (README, MD) |
| `style` | Solo CSS o formato visual, sin cambiar lógica |
| `refactor` | Cambio interno sin cambiar el comportamiento |
| `test` | Datos o páginas de prueba |
| `chore` | Mantenimiento: iconos, versión de caché, configuración |

## 3. Alcances del proyecto

| Módulo | Alcances |
|---|---|
| 1 · Francisco | `shell`, `manifest`, `sw`, `cache`, `ui`, `ios`, `instalar` |
| 2 · Maximiliano | `db`, `outbox`, `padron` |
| 3 · Cristian | `sync`, `camara`, `geo`, `deploy` |
| 4 · Viridiana | `reglas`, `acceso`, `proveedores`, `encuesta`, `tablero`, `data` |
| Todos | `docs`, `readme`, `git` |

## 4. Commits atómicos (la regla más importante)

**Un commit = un cambio lógico.**

- Agrupa por **tema**: todo lo de la cámara va en **sus propios** commits.
- No mezcles temas: lo de la cámara y lo del GPS van en commits separados.
- No mezcles tipos: un `feat` y un `fix` no van juntos.
- Cada commit debe dejar la app funcionando por sí solo.

### Límite de tamaño

- Ideal: **10 archivos o menos** por commit.
- Si un commit toca más de 10 archivos que no son de una sola funcionalidad,
  **está mal**: divídelo.
- Si es *un solo* cambio transversal (por ejemplo, renombrar una función en
  todas las vistas), sí se permite, pero se explica en el cuerpo.

### Ejemplo: cómo se sube `camera-helper.js`

No subas "toda la cámara" en un commit. Sepáralo por etapas:

```
feat(camara): agrega Camara.iniciar con facingMode
feat(camara): agrega Camara.detener liberando todos los tracks
feat(camara): agrega Camara.cambiar entre frontal y trasera
feat(camara): agrega Camara.capturar con canvas y jpeg 0.7
docs(readme): documenta la alternancia de cámaras
```

Cinco commits que cuentan la historia, y cinco commits que suman a tu
participación. Meta del equipo: **8 a 12 commits por persona**, repartidos en
varios días.

## 5. Trabajo en pareja

Si dos personas programan en la misma computadora, quien escribe hace el commit
y agrega a la otra en el footer (con una línea en blanco antes):

```
feat(sync): reintenta solo los registros fallidos

Co-authored-by: Nombre Compañero <correo-github-del-compañero>
```

Así GitHub le da crédito a las dos.

## 6. Antes de commitear

1. `git status`: revisa **qué** vas a subir.
2. Verifica que no entren secretos ni basura ([`REGLAS_IGNORE.md`](./REGLAS_IGNORE.md)).
3. Revisa las reglas del profe:
   ```bash
   grep -rnE "\b(async|await)\b" js/ sw.js     # no debe salir nada
   grep -rnE '(src|href)="/' index.html          # no debe salir nada
   ```
4. `git add` **solo** lo de este commit, por ruta (no `git add .` a ciegas).
5. Escribe el mensaje con el formato de arriba.

## 7. Reglas extra

- Nunca dejes el mensaje vacío ni genérico ("avance", "cambios", "wip").
- Un PR puede tener varios commits; cada uno debe tener sentido por separado.
- Para corregir el último commit **que aún no subes**: `git commit --amend`.
- No reescribas commits ya publicados (nada de `rebase` ni `--force`).
- Los commits de merge (`Merge pull request #N`, `Merge ... origin/develop`) los
  genera Git o GitHub: deja su mensaje como viene.
