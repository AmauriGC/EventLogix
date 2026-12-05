# Flujo de Git — EventLogix

> Reglas de ramas, integración y despliegue del repositorio
> `https://github.com/AmauriGC/EventLogix`.
> Basado en el flujo que usamos en Ergon. Convención de commits en
> [`CONVENCION_COMMITS.md`](./CONVENCION_COMMITS.md); qué no subir en
> [`REGLAS_IGNORE.md`](./REGLAS_IGNORE.md).

## 1. Modelo: trunk-based con 2 ramas de ambiente

EventLogix usa **trunk-based**: cada persona trabaja en ramas cortas que salen de
`develop` y vuelven a `develop` por Pull Request. `develop` es el tronco.

Encima del tronco hay dos ramas de ambiente, una por cada lugar donde se publica
la app:

```
     prod            <- servidor del equipo (eventlogix.duckdns.org), lo despliega Jenkins
      │  (se sube desde main)
     main            <- GitHub Pages: la entrega oficial que revisa el profe
      │  (se sube desde develop al cerrar un hito)
     develop         <- tronco. Aquí se integra todo el trabajo, todos los días
      │
   feat/…  fix/…  docs/…   <- ramas de trabajo (cortas, desde develop)
```

Regla de oro: **el trabajo siempre baja hacia `develop` y sube hacia arriba
(`develop → main → prod`), nunca al revés.**

- `develop` es la rama por defecto del repo y la base de toda rama de trabajo.
- `main` recibe de `develop` cuando un hito está completo y probado.
- `prod` recibe de `main` cuando esa versión ya funcionó en GitHub Pages.

## 2. Ramas protegidas

`develop`, `main` y `prod` están **protegidas** con reglas de GitHub (rulesets):
nadie hace push directo, solo se integran por Pull Request.

| Rama | Recibe de | Para qué sirve | Quién integra | Cómo se fusiona |
|---|---|---|---|---|
| `prod` | `main` | Servidor del equipo (respaldo) | Cristian, PR de promoción | Merge commit |
| `main` | `develop` | GitHub Pages (entrega oficial) | Cristian, PR de promoción | Merge commit |
| `develop` | `feat/* fix/* docs/* ...` | Trabajo diario integrado | Cada autor, por PR | Merge commit |

Lo que GitHub obliga en las tres:

| Regla | Efecto |
|---|---|
| Pull Request obligatorio | No hay push directo |
| 1 aprobación | Otra persona revisa cada PR |
| Conversaciones resueltas | No se fusiona con comentarios pendientes |
| Solo *merge commit* | Cada commit conserva a su autor; no hay *squash* ni *rebase* |
| Sin force-push ni borrado | Nadie puede reescribir ni borrar la rama |

> **Excepciones del admin (Cristian):**
> - En `develop` puede saltarse la regla para documentación o arreglos urgentes
>   que bloqueen a todos. Aun así, lo normal es que también use PR.
> - En `main` y `prod` puede fusionar **sus PRs de promoción** sin esperar
>   aprobación, porque las promociones solo las hace él. El push directo sigue
>   bloqueado también para él.

"Recibe de" es un **acuerdo del equipo**: GitHub no puede impedir que alguien
abra un PR a `main` desde otra rama. Por eso solo Cristian promueve.

## 3. Ramas de trabajo (efímeras)

- Salen **siempre de `develop`** (nunca de `main` ni de `prod`).
- Son **cortas**: una tarea (una Issue) por rama. Si pasan de 2 días, divídela.
- Nombre: `tipo/modulo-descripcion-corta`, en minúsculas, sin acentos ni espacios.
- Después de fusionarse **no se borran**: quedan como historial del trabajo hecho.

| Prefijo | Uso |
|---|---|
| `feat/` | Funcionalidad nueva |
| `fix/` | Corrección de un error |
| `docs/` | Documentación (README, MD) |
| `style/` | Solo CSS o formato visual |
| `refactor/` | Cambio interno sin cambiar el comportamiento |
| `test/` | Datos o páginas de prueba |
| `chore/` | Mantenimiento: iconos, versión de caché, configuración |

Ejemplos: `feat/shell-manifest`, `feat/db-outbox-accesos`,
`feat/camara-alternancia`, `feat/reglas-doble-checkin`,
`fix/sw-ttl-padron`, `docs/readme-cache`, `chore/sw-cache-v3`.

No se permiten ramas con nombre de persona (`rama-maxi`), ramas eternas por
módulo (`modulo-3`) ni nombres genéricos (`cambios`, `pruebas`).

## 4. Flujo diario (el que hace cada integrante)

> **Regla de oro contra cambios perdidos:** tu rama debe nacer y seguir
> actualizada con `develop`. **Antes de empezar y antes de subir tu rama**, trae
> lo último de `develop`. Si tu rama se queda atrás, tu PR puede **sobreescribir**
> trabajo que ya se fusionó.

0. **Elige tu Issue** en el Project *EventLogix* y muévela a **In Progress**.

1. **Actualiza `develop`** y crea tu rama desde lo más reciente:
   ```bash
   git switch develop
   git pull --no-rebase
   git switch -c feat/geo-haversine
   ```

2. Trabaja con **commits pequeños y atómicos**
   (ver [`CONVENCION_COMMITS.md`](./CONVENCION_COMMITS.md)):
   ```bash
   git status                       # qué cambié
   git add js/geo-helper.js         # solo lo de este commit, por ruta
   git commit -m "feat(geo): agrega distancia en metros con haversine" -m "Refs: #26"
   ```

3. **Antes de subir**, vuelve a traer lo último de `develop` a tu rama:
   ```bash
   git fetch origin
   git merge origin/develop
   ```
   Si hay conflictos, se resuelven **aquí, en tu rama**, no en el PR (sección 6).

4. Revisa las reglas del profe y sube tu rama:
   ```bash
   grep -rnE "\b(async|await)\b" js/ sw.js     # no debe salir nada
   grep -rnE '(src|href)="/' index.html          # no debe salir nada
   git push -u origin feat/geo-haversine
   ```

5. Abre el **Pull Request hacia `develop`** (botón *Compare & pull request* o
   `gh pr create --base develop`), llena la plantilla, escribe `Closes #26` y
   pide revisión a **un compañero**. Mueve la tarjeta a **In Review**.

6. Con la aprobación y sin conflictos, el **autor** fusiona con
   **Create a merge commit** (`Merge pull request #N`). La Issue se cierra sola
   y la tarjeta pasa a **Done**. La rama se conserva.

### Si tomaste un receso o tu rama quedó vieja

```bash
git switch develop
git pull --no-rebase
git switch feat/geo-haversine
git merge develop
```

Si hubo muchos cambios, es mejor **fusionar tu rama pronto** (PR pequeño) que
dejarla creciendo desactualizada.

### Qué NO hacer

- **No** subas tu rama sin antes traer `develop` (evita sobreescribir cambios).
- **No** uses `git push --force` ni `git rebase` en una rama ya publicada:
  borran o reescriben commits, tuyos y ajenos.
- **No** fusiones un PR si GitHub dice que está **behind** o con conflictos:
  actualízalo primero (paso 3).
- **No** toques archivos de otro módulo sin avisar; el dueño revisa tu PR
  (GitHub se lo pide solo con `CODEOWNERS`).

## 5. Pull Requests

Todo PR debe:

- Tener **título con el formato de commit**: `feat(geo): agrega distancia con haversine`.
- Decir **qué** cambia, **por qué** y **cómo lo probaste** (la plantilla lo pide).
- Ligar su Issue con `Closes #n` para que se cierre sola.
- Ser **pequeño**: un tema por PR, idealmente menos de ~300 líneas.
- Pasar la lista de verificación: sin `async`/`await`, sin librerías, rutas `./`,
  sin permisos al abrir, consola sin errores.

Para revisar el PR de alguien:

```bash
gh pr checkout 12        # baja su rama para probarla
```

- ¿Lo entiendo? Si yo no lo entiendo, el profe tampoco.
- ¿Respeta las firmas de [`docs/contratos.md`](../contratos.md)?
- ¿Lo probé en `localhost`?
- Comentarios concretos y con respeto ("aquí falta `tx.onerror`", no "está mal").

Meta: **revisar en menos de 24 horas**. Un PR esperando bloquea al autor.
No se fusiona un PR propio sin la revisión de otra persona.

## 6. Conflictos

Pasan cuando tú y alguien más cambiaron las mismas líneas. Con ramas cortas y
trayendo `develop` seguido son raros y pequeños.

```bash
git fetch origin
git merge origin/develop
# Git avisa: CONFLICT (content): Merge conflict in js/app.js
```

El archivo queda así:

```
<<<<<<< HEAD
lo que tienes en tu rama
=======
lo que llegó de develop
>>>>>>> origin/develop
```

1. Deja la versión correcta (o combina las dos) y borra las marcas
   `<<<<<<<`, `=======` y `>>>>>>>`.
2. Termina el merge:
   ```bash
   git add js/app.js
   git commit                      # deja el mensaje "Merge ..." que propone Git
   ```
3. Si te perdiste, regresa a como estabas: `git merge --abort`.
4. Sube normal: `git push` (no hace falta force).

Si el conflicto está en el archivo de **otro integrante**, no lo resuelvas a
ciegas: avísale y resuélvanlo juntos.

## 7. Promoción entre ambientes

Solo Cristian promueve, siempre por Pull Request, nunca con push directo:

- **`develop → main`**: al cerrar un hito, cuando `develop` funciona completo.
  ```bash
  gh pr create --base main --head develop --title "release: v0.1.0 app shell instalable"
  ```
  Al fusionar, GitHub Pages se actualiza en 1 o 2 minutos.
- **`main → prod`**: cuando la versión ya funcionó en Pages desde el teléfono.
  ```bash
  gh pr create --base prod --head main --title "release: v0.1.0 a servidor"
  ```
  Al fusionar, el webhook avisa a Jenkins y despliega
  ([`docs/despliegue.md`](../despliegue.md)).

Nada llega a `prod` sin haber pasado por `main`. Después de promover a `main`
se marca el hito con una etiqueta:

```bash
git switch main && git pull --no-rebase
git tag -a v0.1.0 -m "app shell instalable"
git push origin v0.1.0
```

| Etiqueta | Hito |
|---|---|
| `v0.1.0` | App Shell instalable y en Pages |
| `v0.2.0` | Módulos base funcionando por separado |
| `v0.3.0` | Integración completa offline |
| `v1.0.0` | Entrega final |

## 8. Reglas rápidas

- Nunca commitear ni hacer push a `develop`, `main` o `prod`: todo por PR.
- **Siempre traer `develop` antes de empezar y antes de subir tu rama.**
- Nunca `git push --force` ni `git rebase` en ramas publicadas.
- Ramas de trabajo: salen de `develop`, kebab-case, en español, cortas.
- Un PR = un tema = una Issue (`Closes #n`).
- Antes de commitear: `git status` y [`REGLAS_IGNORE.md`](./REGLAS_IGNORE.md).
- El correo de `git config` debe estar verificado en tu GitHub o tus commits no
  cuentan como tuyos en *Insights → Contributors*.

## 9. Acordeón

| Quiero... | Comando |
|---|---|
| Ver en qué rama estoy y qué cambié | `git status` |
| Empezar una tarea | `git switch develop`, `git pull --no-rebase`, `git switch -c feat/mod-algo` |
| Traer lo último de develop a mi rama | `git fetch origin` y `git merge origin/develop` |
| Guardar cambios a medias sin commit | `git stash` y después `git stash pop` |
| Deshacer mi último commit **sin subir** (sin perder cambios) | `git reset --soft HEAD~1` |
| Descartar cambios de un archivo | `git restore js/archivo.js` |
| Corregir el mensaje del último commit **sin subir** | `git commit --amend` |
| Ver el historial | `git log --oneline --graph --all` |
| Probar el PR de alguien | `gh pr checkout 12` |
| Ver mis PRs | `gh pr status` |

En PowerShell viejo (Windows) no existe `&&`: escribe los comandos en líneas
separadas o únelos con `;`.

### Errores comunes

| Síntoma | Causa | Arreglo |
|---|---|---|
| `GH013: Repository rule violations found` al hacer push | Intentaste subir a `develop`, `main` o `prod` | Crea una rama (`git switch -c feat/...`) y sube esa |
| Mis commits no muestran mi avatar | Correo de git distinto al de GitHub | Corrige `git config --global user.email`; los siguientes commits ya cuentan |
| `rejected ... (fetch first)` al subir mi rama | Alguien más subió a tu rama | `git pull --no-rebase` y vuelve a subir |
| `Permission denied` / `403` | No aceptaste la invitación al repo | Acéptala en tu correo o en GitHub |
| Hice commits en `develop` local por error | Olvidaste crear la rama | `git switch -c feat/mi-rama` (se lleva los commits), luego `git switch develop` y `git reset --hard origin/develop` |
| El PR dice *This branch is out-of-date* | `develop` avanzó | Paso 3 del flujo y vuelve a subir |

## 10. Estado del repositorio

Al 05/12/2026:

| Rama | Estado |
|---|---|
| `develop` | Tronco y rama por defecto. Contiene la documentación inicial |
| `main` | Creada desde el commit inicial. GitHub Pages publica desde aquí (aún sin `index.html`) |
| `prod` | Creada desde el commit inicial. Jenkins se conectará cuando exista el primer `index.html` |

Tareas: 42 Issues en el Project *EventLogix*, una por casilla de
[`docs/plan-de-trabajo.md`](../plan-de-trabajo.md).
