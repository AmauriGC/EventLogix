# Cómo contribuir a EventLogix

> Guía rápida. Las reglas completas están en [`docs/git/`](./docs/git/), igual
> que en Ergon. Si usas una IA (Claude, Copilot, Cursor...), que lea primero
> [`AGENTS.md`](./AGENTS.md).

| Documento | Qué tiene |
|---|---|
| [`docs/git/FLUJO_GIT.md`](./docs/git/FLUJO_GIT.md) | Ramas, flujo diario, PRs, conflictos, promoción, acordeón y errores comunes |
| [`docs/git/CONVENCION_COMMITS.md`](./docs/git/CONVENCION_COMMITS.md) | Formato de commits, alcances por módulo y commits atómicos |
| [`docs/git/REGLAS_IGNORE.md`](./docs/git/REGLAS_IGNORE.md) | Qué nunca se sube (el repo es público) |

---

## 1. Configuración inicial (una sola vez)

1. **Acepta la invitación** al repositorio (llega a tu correo, o en
   https://github.com/AmauriGC/EventLogix/invitations) y al Project *EventLogix*.
2. **Tu identidad.** El correo tiene que estar **verificado en tu GitHub**
   (Settings → Emails); si no, tus commits no cuentan como tuyos:
   ```bash
   git config --global user.name "Tu Nombre Completo"
   git config --global user.email "correo-verificado@ejemplo.com"
   git config --global pull.rebase false     # git pull hace merge, como en Ergon
   ```
3. **Clona el repo:**
   ```bash
   git clone https://github.com/AmauriGC/EventLogix.git
   cd EventLogix
   ```
   Se clona en `develop`, que es la rama por defecto.
4. **Pruébalo local:** `python -m http.server 8080` y abre http://localhost:8080.

## 2. El flujo en un minuto

```
Issue en el Project ─▶ rama desde develop ─▶ commits chicos ─▶ traer develop
   ─▶ push ─▶ PR a develop (Closes #n) ─▶ 1 revisión ─▶ Create a merge commit
```

```bash
git switch develop
git pull --no-rebase
git switch -c feat/geo-haversine

# ... trabajas ...
git status
git add js/geo-helper.js
git commit -m "feat(geo): agrega distancia en metros con haversine" -m "Refs: #26"

git fetch origin
git merge origin/develop          # ponerte al día antes de subir
git push -u origin feat/geo-haversine
gh pr create --base develop       # o el botón "Compare & pull request"
```

## 3. Las ramas

| Rama | Rol | Quién la actualiza |
|---|---|---|
| `develop` | **Tronco**: aquí se integra todo, todos los días | Todos, por PR |
| `main` | Versión estable → GitHub Pages (entrega oficial) | Cristian, PR `develop → main` |
| `prod` | Copia en el servidor → Jenkins | Cristian, PR `main → prod` |

Las tres están protegidas: sin push directo, 1 aprobación por PR y solo
*merge commit*. Detalle en [`FLUJO_GIT.md`](./docs/git/FLUJO_GIT.md#2-ramas-protegidas).

## 4. Antes de cada push

```bash
grep -rnE "\b(async|await)\b" js/ sw.js     # no debe salir nada
grep -rnE '(src|href)="/' index.html          # no debe salir nada (rutas absolutas)
```

Y abre la app en `localhost` para confirmar que no hay errores en la consola.

## 5. Si te atoras

Revisa los errores comunes de [`FLUJO_GIT.md`](./docs/git/FLUJO_GIT.md#errores-comunes)
y, si no sale, pregunta en el grupo **antes** de intentar algo con `--force`.
