# Publicar AlAire (Windows y Mac) y sacar actualizaciones

Todo va en **GitHub**, que es gratis: allí se crean los instaladores (también el de Mac, sin tener Mac),
se guardan las descargas y la app mira si hay versión nueva o módulos nuevos.

---

## 1. Preparar (una sola vez)

### 1.1 Cuenta y repositorio
1. Crea una cuenta en https://github.com (si no tienes).
2. Crea un repositorio nuevo, por ejemplo `alaire`, **público**.
   - Público = cualquiera puede descargar los instaladores y la app puede mirar las versiones sin contraseñas.
   - Si quieres que el **código** sea privado: crea **dos** repositorios: `alaire` (privado, el código)
     y `alaire-descargas` (público, solo las descargas). Mira el punto 1.4.

### 1.2 Decirle a la app dónde mirar
En `package.json`, pon tu repositorio de descargas:

```json
"actualizaciones": { "github": "TU_USUARIO/alaire" },
```

(Con dos repositorios: `"TU_USUARIO/alaire-descargas"`.) Sin esto, la app no busca actualizaciones.

### 1.3 Subir el código
Con **GitHub Desktop** (lo más fácil, https://desktop.github.com): File → Add local repository → elige la
carpeta `C:\stream-launcher` → «create a repository» si lo pide → Publish repository (al que creaste).

El archivo `.gitignore` ya evita subir `node_modules`, `dist`, capturas y tus datos.
`proyecto.json` (tus enlaces de donaciones y Discord) **sí** se sube: va dentro del instalador.

### 1.4 Solo si usas dos repositorios (código privado)
1. En GitHub: tu foto → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** →
   Generate new token. Repositorio: solo `alaire-descargas`. Permisos: **Contents: Read and write**.
   Cópialo (no se lo pases a nadie).
2. En el repositorio del **código** → Settings → Secrets and variables → Actions:
   - pestaña **Secrets** → New repository secret → nombre `TOKEN_DESCARGAS`, valor: el token.
   - pestaña **Variables** → New repository variable → nombre `REPO_DESCARGAS`, valor `TU_USUARIO/alaire-descargas`.

---

## 2. Sacar una versión nueva (cada vez)

1. Haz los cambios y pruébalos como siempre.
2. En `package.json` sube `"version"` (por ejemplo `0.2.0` → `0.2.1` arreglos, `0.3.0` cosas nuevas).
3. Escribe en `NOVEDADES.md` qué trae (es lo que verá la gente en el aviso).
4. Sube los cambios (GitHub Desktop → Commit → Push).
5. En GitHub → pestaña **Actions** → **Publicar versión** → **Run workflow**.
   Tarda unos 10–15 minutos y crea el instalador de Windows y los de Mac (Intel y Apple).
6. Ve a **Releases**: verás la versión como **borrador** (Draft). Descarga y prueba si quieres;
   cuando esté bien, **Edit → Publish release**.
7. Listo: a quien tenga la app le sale «✨ Versión X disponible» (al abrirla o en unas horas).
   - Windows: pulsa «Actualizar ahora» o «Al cerrar la app» y se instala solo.
   - Mac: pulsa «Descargar» y reemplaza la app (Apple no deja instalar solo sin firma).

> Tu versión (MIO) no se actualiza sola: la sigues creando con `npm run instalador:mio`.

---

## 3. Subir módulos nuevos sin sacar versión (temas, overlays, paquetes)

1. Pon la carpeta del módulo en `catalogo-fuente/<id>/` (con `modulo.json` y `vista.png`).
   Para cambiar uno que ya existe, súbele la `"version"` en su `modulo.json`.
2. Sube los cambios (Commit → Push). Se publica solo (Actions → «Publicar catálogo»).
3. A la gente le aparece en **Módulos** al abrir la app o en unas horas. Si ya lo tenían, les sale «Actualizar».

---

## 4. La página de descargas para la gente

Comparte este enlace: `https://github.com/TU_USUARIO/alaire/releases/latest`
(o el del repositorio de descargas). Ahí están:
- **Windows 10 y 11**: `AlAire Setup X.exe`
- **Mac con chip Apple**: `AlAire-X-mac-arm64.zip`
- **Mac con Intel**: `AlAire-X-mac-x64.zip`

Instrucciones para Mac: `LEEME-MAC.txt` (pégalas en la descripción de la versión o en tu web).

---

## 5. Avisos que verá la gente (normal sin firma de código)

- **Windows**: «Windows protegió su PC» → «Más información» → «Ejecutar de todas formas». Solo al instalar.
  Se quita con un certificado de firma de código (de pago, al año).
- **Mac**: «no se puede comprobar el desarrollador» → Ajustes → Privacidad y seguridad → «Abrir igualmente».
  Se quita con la cuenta Apple Developer (99 US$/año); con ella, en Mac también se actualizaría solo.

---

## 6. Antes de la primera publicación, revisa
- [ ] Ajustes (versión MIO) → tu enlace de **donaciones** y tu **Discord** puestos (van en `proyecto.json`).
- [ ] `package.json` → `actualizaciones.github` con tu repositorio.
- [ ] `NOVEDADES.md` escrito.
- [ ] Probado en un PC limpio (o en otro usuario de Windows) con el instalador del borrador.
