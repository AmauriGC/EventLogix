# Guía de Git del equipo

> Cómo trabajamos con Git y GitHub en EventLogix. Léanla completa una vez y luego úsenla como acordeón (sección 9).

---

## 1. El modelo: Trunk-Based Development

Nuestro *trunk* es **`develop`**. Todo el trabajo diario se hace en **ramas cortas** que viven uno o dos días y regresan a `develop` por Pull Request. Las otras dos ramas solo **reciben versiones ya probadas**: nadie programa directamente en ellas.

```
feat/geo-helper  fix/sw-ttl  feat/acceso-rn01      ← ramas cortas (horas o 1–2 días)
   ●──●─●          ●──●        ●──●
  /      \        /    \      /    \
develop ──●────────●──────●──────●───────●──▶   TRUNK: aquí se integra todo, todos los días
                    \                    \
main    ─────────────●────────────────────●──▶  GitHub Pages (entrega oficial del profe)
                      \                    \
prod    ───────────────●────────────────────●─▶ Servidor propio vía Jenkins
                     v0.1.0               v1.0.0
```

| Rama | Para qué | Quién la actualiza | Se publica en |
|---|---|---|---|
| `develop` | **Trunk**: integración diaria. Es la rama por defecto del repo | Todos, por PR desde ramas cortas | — |
| `main` | Versión estable que revisa el profe | Cristian, por PR `develop → main` al cerrar cada hito | https://amaurigc.github.io/EventLogix/ |
| `prod` | Lo que está en el servidor del equipo | Cristian, por PR `main → prod` | https://eventlogix.duckdns.org/ |

Detalle del despliegue en [`docs/despliegue.md`](./docs/despliegue.md).

**¿Por qué trunk-based y no GitFlow completo?**

| Trunk-based (lo que usamos) | GitFlow (`feature`, `release`, `hotfix`...) |
|---|---|
| Integramos en `develop` todos los días: los choques salen pequeños y pronto | Cada quien acumula semanas en su rama y todo choca al final |
| Ramas de trabajo de horas o 1–2 días | Ramas de *feature* que viven semanas |
| `main` y `prod` solo se **promueven**, nunca se programan | Varias ramas largas con cambios propios |
| Ideal para 4 personas y un proyecto de semanas | Pensado para equipos grandes con versiones formales |

### Las 5 reglas del trunk

1. **`develop` siempre funciona.** Si rompes `develop`, arreglarlo es la prioridad de todos, porque de ahí sale lo que se publica.
2. **Ramas cortas.** Una rama = una tarea chica. Si una rama lleva más de **2 días**, divídela.
3. **Integra seguido.** Mínimo una vez al día trae lo último de `develop` a tu rama (sección 4.3).
4. **PRs pequeños.** Idealmente menos de ~300 líneas. Un PR chico se revisa en 5 minutos; uno gigante nadie lo lee.
5. **Lo incompleto entra oculto, no se queda afuera.** Si tu vista aún no está lista, se fusiona igual pero sin enlace en el menú (o con un aviso "En construcción"). Así no tienes una rama viva por semanas.

---

## 2. Configuración inicial (una sola vez)

### 2.1 Tu identidad

```bash
git config --global user.name "Tu Nombre Completo"
git config --global user.email "correo-verificado-en-tu-github@ejemplo.com"
```

> [!IMPORTANT]
> El correo **debe ser uno verificado en tu cuenta de GitHub** (Settings → Emails). Si no coincide, tus commits salen sin tu avatar y **no cuentan como tuyos** en *Insights → Contributors*, que es lo que revisa el profe.

Compruébalo después de tu primer push: en GitHub, tu commit debe mostrar tu foto y tu usuario.

### 2.2 Clonar el repo

```bash
git clone https://github.com/AmauriGC/EventLogix.git
cd EventLogix
```

### 2.3 Ajustes recomendados

```bash
git config --global pull.rebase true        # git pull hace rebase en lugar de merge
git config --global fetch.prune true        # borra referencias de ramas que ya no existen
git config --global init.defaultBranch main
```

### 2.4 Aceptar la invitación

Revisa tu correo o https://github.com/AmauriGC/EventLogix/invitations y acepta la invitación como *collaborator*. Sin eso no puedes hacer push.

---

## 3. Nombres de ramas

Formato: **`tipo/modulo-descripcion-corta`**, todo en minúsculas y con guiones.

| tipo | cuándo | ejemplo |
|---|---|---|
| `feat/` | funcionalidad nueva | `feat/db-outbox-accesos` |
| `fix/` | corregir un bug | `fix/camara-liberar-track` |
| `docs/` | documentación | `docs/readme-cache` |
| `style/` | CSS o formato visual | `style/tarjetas-prepermiso` |
| `refactor/` | reorganizar sin cambiar comportamiento | `refactor/sw-funciones` |
| `test/` | datos o páginas de prueba | `test/padron-asistentes` |
| `chore/` | configuración, iconos, versiones | `chore/sw-cache-v3` |

**Prohibido:** ramas con tu nombre (`rama-maxi`), ramas eternas por módulo (`modulo-3`) y nombres genéricos (`cambios`, `pruebas`).

---

## 4. El flujo de cada tarea

### 4.1 Empezar

```bash
git switch develop
git pull                                   # trae lo último
git switch -c feat/geo-haversine           # crea tu rama corta
```

### 4.2 Trabajar y hacer commits

```bash
git status                                 # ¿qué cambié?
git diff                                   # ¿cómo lo cambié?
git add js/geo-helper.js                   # agrega SOLO tus archivos
git commit -m "feat(geo): calcular distancia con fórmula de haversine"
```

> [!TIP]
> Evita `git add .` sin revisar antes `git status`. Así no subes archivos de otro ni basura del editor.

### 4.3 Mantener tu rama al día (diario)

```bash
git fetch origin
git rebase origin/develop
```

Si aparecen conflictos, mira la sección 7.

### 4.4 Subir y abrir el PR

```bash
git push -u origin feat/geo-haversine
```

En GitHub aparece el botón **Compare & pull request**. También puedes usar `gh pr create`. Llena la plantilla, asigna a **un compañero** como revisor y relaciona la Issue (`Closes #12`) para que se cierre sola al fusionar. Mueve la tarjeta a **In Review** en el Project.

Si ya habías subido la rama y luego hiciste `rebase`, el push necesita:

```bash
git push --force-with-lease                # SOLO en tu propia rama, nunca en develop, main ni prod
```

### 4.5 Revisión y fusión

1. Un compañero revisa y aprueba (o pide cambios).
2. Si pide cambios: haces nuevos commits en la misma rama y vuelves a hacer push. El PR se actualiza solo.
3. Con la aprobación, el **autor** del PR lo fusiona con **Rebase and merge**.
4. GitHub borra la rama remota automáticamente. Tú limpia la local:

```bash
git switch develop
git pull
git branch -d feat/geo-haversine
```

---

## 5. Mensajes de commit

Formato **Conventional Commits**, en español y en minúsculas:

```
tipo(alcance): qué hiciste, en presente

(opcional) por qué lo hiciste, si no es obvio
```

**Alcances del proyecto:**

| Módulo | Alcances |
|---|---|
| 1 · Francisco | `shell`, `manifest`, `cache`, `sw`, `ui`, `ios`, `instalar` |
| 2 · Maximiliano | `db`, `outbox`, `padron` |
| 3 · Cristian | `sync`, `camara`, `geo` |
| 4 · Viridiana | `reglas`, `acceso`, `proveedores`, `encuesta`, `tablero`, `data` |
| Todos | `docs`, `readme` |

| ✅ Buenos | ❌ Malos |
|---|---|
| `feat(cache): cache first con ttl usando x-sw-timestamp` | `cambios` |
| `fix(camara): detener tracks antes de cambiar a environment` | `ya quedo` |
| `feat(reglas): bloquear doble check-in mostrando hora previa` | `final final v2` |
| `docs(readme): sección de esquema de object stores` | `asdf` |

**Una idea por commit.** Si tu mensaje necesita la palabra "y", probablemente son dos commits.

### Trabajo en pareja

Si dos personas programan en la misma compu, el que escribe hace el commit y agrega al otro al final del mensaje (con una línea en blanco antes):

```
feat(sync): reintentar solo los registros fallidos

Co-authored-by: Nombre Compañero <correo-github-del-compañero>
```

Así GitHub le da crédito a ambos.

---

## 6. Pull Requests y revisiones

### Al abrir un PR

- Título con el mismo formato que un commit: `feat(geo): validar zona de descarga a 100 m`.
- Llena **toda** la plantilla, incluida la lista de verificación (sin `async/await`, rutas `./`, etc.).
- Agrega capturas o GIF si cambia algo visible.
- Revisor: **un compañero distinto cada vez**, para que todos revisen a todos.

### Al revisar el PR de alguien

- [ ] ¿Lo entiendo? Si yo no lo entiendo, el profe tampoco lo va a entender.
- [ ] ¿Hay `async`, `await` o librerías prohibidas?
- [ ] ¿Las rutas empiezan con `./`?
- [ ] ¿Respeta las firmas de [`docs/contratos.md`](./docs/contratos.md)?
- [ ] ¿Lo probé? Bajar la rama y abrirla: `gh pr checkout <número>`.

Comenten con respeto y en concreto ("aquí falta `tx.onerror`"), no "está mal". Las revisiones **también cuentan** como participación visible en GitHub.

### Tiempos

Intentemos revisar los PRs en **menos de 24 horas**. Un PR esperando bloquea al autor y va en contra del trunk-based.

---

## 7. Conflictos

Pasa cuando tú y alguien más cambiaron las mismas líneas. Con ramas cortas y `rebase` diario son raros y pequeños.

```bash
git fetch origin
git rebase origin/develop
# Git se detiene y dice qué archivos chocan
```

El archivo se verá así:

```
<<<<<<< HEAD
lo que ya está en develop
=======
lo que tú escribiste
>>>>>>> feat/tu-rama
```

1. Abre el archivo, deja la versión correcta (o combina las dos) y borra las marcas `<<<<<<<`, `=======` y `>>>>>>>`.
2. Continúa:

```bash
git add archivo-arreglado.js
git rebase --continue
```

3. Si te perdiste, vuelve a como estabas antes del rebase: `git rebase --abort`.
4. Sube con `git push --force-with-lease`.

> [!WARNING]
> Si el conflicto está en el archivo de **otro integrante**, no lo resuelvas a ciegas: avísale por el grupo y resuélvanlo juntos.

---

## 8. Reglas configuradas en GitHub

Para que nadie rompa `main` por accidente, el repo tiene:

| Configuración | `develop` | `main` | `prod` |
|---|---|---|---|
| Sin push directo: todo entra por PR | ✅ | ✅ | ✅ |
| Aprobaciones requeridas | 1 | 1 | 1 |
| Conversaciones resueltas antes de fusionar | ✅ | ✅ | ✅ |
| Forma de fusionar | **Rebase and merge** | **Merge commit** | **Merge commit** |
| Sin force-push ni borrado | ✅ | ✅ | ✅ |
| Recibe PRs desde (acuerdo del equipo, GitHub no lo obliga) | ramas cortas | `develop` | `main` |

Además: borrado automático de ramas al fusionar, y `CODEOWNERS` para que GitHub pida revisión al dueño del archivo que tocaste.

**¿Por qué Rebase and merge en `develop` y no Squash?** *Squash* junta todos los commits del PR en uno solo. Perderíamos el historial de commits chicos que el profe quiere ver por integrante. `develop` es la rama por defecto, que es la que cuenta en *Insights → Contributors*.

**¿Por qué Merge commit al promover a `main` y `prod`?** Rebase reescribe los commits con identificadores nuevos. Si promoviéramos con rebase, `main` y `develop` tendrían "los mismos" commits con distinto ID y la siguiente promoción chocaría. El merge commit conserva los commits tal cual y deja marcado cada salto de versión.

### Promover una versión (solo Cristian)

```bash
gh pr create --base main --head develop --title "release: v0.1.0 app shell instalable"
# revisión de un compañero → Merge commit → GitHub Pages se actualiza solo
gh pr create --base prod --head main --title "release: v0.1.0 a servidor"
# revisión → Merge commit → el webhook dispara Jenkins y despliega
```

### Hitos con etiquetas

Al cerrar cada fase, después de promover a `main`, se marca con una etiqueta (lo hace el dueño del repo):

```bash
git switch main && git pull
git tag -a v0.1.0 -m "App shell instalable"
git push origin v0.1.0
```

| Etiqueta | Hito |
|---|---|
| `v0.1.0` | App Shell instalable y en Pages |
| `v0.2.0` | Módulos base funcionando por separado |
| `v0.3.0` | Integración completa offline |
| `v1.0.0` | Entrega final |

---

## 9. Acordeón

| Quiero... | Comando |
|---|---|
| Ver en qué rama estoy y qué cambié | `git status` |
| Empezar una tarea | `git switch develop && git pull && git switch -c feat/mod-algo` |
| Traer lo último de develop a mi rama | `git fetch origin && git rebase origin/develop` |
| Guardar cambios a medias sin commit | `git stash` y después `git stash pop` |
| Deshacer mi último commit (sin perder cambios) | `git reset --soft HEAD~1` |
| Descartar cambios de un archivo | `git restore archivo.js` |
| Corregir el mensaje del último commit (aún sin push) | `git commit --amend` |
| Ver el historial bonito | `git log --oneline --graph --all` |
| Probar el PR de alguien | `gh pr checkout 12` |
| Ver mis PRs | `gh pr status` |

### Errores comunes

| Síntoma | Causa | Arreglo |
|---|---|---|
| `protected branch hook declined` | Intentaste hacer push a `develop`, `main` o `prod` | Crea una rama: `git switch -c feat/...` y sube esa |
| Mis commits no tienen mi avatar | Correo de git distinto al de GitHub | Corrige `user.email` (sección 2.1); los siguientes commits ya cuentan |
| `rejected ... (non-fast-forward)` en mi rama | Hiciste rebase | `git push --force-with-lease` |
| `Permission denied` / `403` | No aceptaste la invitación | Sección 2.4 |
| Hice commits en `develop` local por error | Olvidaste crear rama | `git switch -c feat/mi-rama` (se llevan los commits) y luego `git switch develop && git reset --hard origin/develop` |

---

## 10. Antes de cada push

```bash
grep -rn "async\|await" js/ sw.js       # no debe salir nada
grep -rnE "(src|href)=\"/" index.html   # no debe salir nada (rutas absolutas)
```

Y abre la app en `localhost` para confirmar que no hay errores en la consola.
