# Qué no subir e ignores — EventLogix

> Qué **nunca** debe llegar a GitHub y cómo se configura el `.gitignore`.
> El repositorio es **público**: todo lo que se sube lo puede ver cualquiera.

## 1. Nunca se suben

### Secretos y datos del servidor
- Archivos `.env`, `.env.*`, `*.pem`, `*.key`, `secrets.*`.
- Contraseñas, tokens o llaves de cualquier servicio.
- La IP del servidor, puertos internos o la URL de Jenkins. En la documentación
  solo aparece el dominio (`eventlogix.duckdns.org`).

La URL de la API simulada (MockAPI) **sí** puede ir en `sync-helper.js`: es
pública por naturaleza y no da acceso a nada más. Si algún día se usa un
servicio con token, el token **no** va en el código del navegador.

### Datos personales reales
- Los JSON de `data/` llevan **datos inventados**: nombres, correos y folios de
  prueba.
- Ninguna foto real de una persona en `data/` ni en el repositorio. Para los
  asistentes "con foto" se usan avatares o imágenes generadas.
- Las fotos que se toman durante las pruebas viven en IndexedDB del teléfono;
  no se copian al repositorio.

### Artefactos, dependencias y pesados
- `node_modules/`, `dist/`, `build/`, `coverage/`. (El proyecto no usa
  dependencias, pero por si alguien prueba algo local.)
- Imágenes de más de **1 MB** o binarios que no sean recursos de la app. Los
  iconos van en su tamaño exacto (192, 512 y 180 px).

### Archivos del sistema y del editor
- `.DS_Store`, `Thumbs.db`, `desktop.ini`.
- `.idea/`, `.vscode/` (salvo configuración que el equipo acuerde compartir).

### Basura y temporales
- `*.log`, `*.tmp`, `*.bak`, `*.swp`, `*~`.

## 2. Revisión antes de commitear

```bash
git status                     # ¿qué va a entrar?
git diff --staged              # ¿qué cambia exactamente?
git check-ignore -v archivo    # ¿por qué se ignora (o no) este archivo?
```

Agrega por ruta (`git add js/geo-helper.js`), no con `git add .` a ciegas.

## 3. El `.gitignore` del repo

Ya cubre todo lo de la sección 1 que se puede ignorar por nombre. Si necesitas
ignorar algo nuevo, agrégalo en un PR `chore(git): ...` explicando por qué.

## 4. Si subiste algo que no debías

1. **Avisa de inmediato** a Cristian en el grupo. No intentes "borrarlo" con
   `--force`: las ramas están protegidas y el dato ya quedó en el historial.
2. Si fue un secreto (llave, token, contraseña): **se cambia** en el servicio
   correspondiente. Borrarlo del repo no basta, porque ya es público.
3. Se quita del repo con un commit normal y se deja de rastrear:
   ```bash
   git rm --cached archivo-secreto
   git commit -m "chore(git): deja de rastrear archivo-secreto"
   ```
   y se agrega su patrón al `.gitignore`.
