# AlAire (v0.1 · prueba)

App de escritorio para streamers: multichat, alertas, meta, tops y overlays para **TikTok y Kick**
(Twitch y YouTube en camino), con una **tienda de módulos** que se descargan aparte.

## Abrir
Descarga el instalador en **Releases**. Desde el código: `npm install` y `npm start`.
- Usa el puerto **3000**: cierra antes el panel antiguo (su ventana de consola).
- Cerrar la ventana no apaga los overlays: la app sigue en la bandeja (junto al reloj). Para cerrarla: clic derecho → **Salir**.
- En OBS: una fuente de navegador con `http://localhost:3000/overlay/todo.html` (1920×1080);
  en TikTok LIVE Studio: `http://localhost:3000/overlay/todo.html?formato=vertical` (1080×1920).

## Estructura
| Carpeta / archivo | Qué es |
|---|---|
| `electron/main.js` | La app: arranca el servidor, ventana, bandeja |
| `server.js` | Servidor de overlays y conexiones (TikTok, Kick) |
| `modulos.js` | Tienda: catálogo, instalar, quitar, importar `.zip`, licencia |
| `public/launcher/` | Interfaz del launcher (Inicio, Multichat, Overlays, Módulos, Ajustes) |
| `public/overlay/` | Los overlays y los temas incluidos |
| `catalogo-fuente/<id>/` | **Aquí se crean los módulos** (cada uno con su `modulo.json`) |
| `catalogo/` | Lo que se publica: `catalogo.json` + `paquetes/*.zip` (se genera) |
| Datos del usuario | `%APPDATA%\AlAire\datos` (ajustes, meta, sonidos, módulos instalados) |

## Crear un módulo
1. Carpeta nueva en `catalogo-fuente/mi-modulo/` con un `modulo.json`:
   ```json
   { "id": "mi-modulo", "nombre": "Mi tema", "tipo": "tema", "version": "1.0.0",
     "autor": "Yo", "premium": true, "descripcion": "…", "fondo": "linear-gradient(135deg,#111,#555)" }
   ```
   Tipos: `tema` (un `tema.css` con reglas `html.d-mi-modulo …`), `sonidos` (carpeta `sonidos/` con mp3),
   `overlay` (un `overlay.html` + `"overlay": { posicion, ajustes }` en el json), `complemento` (con código; solo oficiales).
2. `npm run empaquetar` → actualiza `catalogo/`.
3. En la app: Módulos → Instalar. Un `.zip` suelto (p. ej. un overlay personalizado vendido) se instala con **Importar .zip**.

## Licencia (por ahora)
Modo **prueba**: todo Premium desbloqueado. En Ajustes → «Simular gratis» se ve cómo queda para quien no paga.
Siguiente paso: clave de Lemon Squeezy/Gumroad validada por un «portero» (Cloudflare Worker) que da enlaces temporales a los Premium.

## Pendiente
Twitch y YouTube · bot de chat · lector TTS · instalador `.exe` (electron-builder) · actualizaciones automáticas · catálogo en la web.
