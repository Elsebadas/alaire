<p align="center">
  <img src="docs/logo.png" width="128" alt="Logo de AlAire">
</p>

<h1 align="center">AlAire</h1>

<p align="center">
  <b>La app gratis para streamers.</b> Overlays, alertas, multichat y bots para <b>Kick, TikTok, Twitch y YouTube</b>, todo en un solo sitio.
</p>

<p align="center">
  <a href="https://github.com/Elsebadas/alaire/releases/latest"><b>⬇ Descargar para Windows y Mac</b></a>
  &nbsp;·&nbsp;
  <a href="https://ko-fi.com/sebadas">❤️ Apoyar el proyecto</a>
</p>

---

![Overlays de AlAire](docs/capturas/overlays.png)

## ¿Qué hace?

- **Overlays «Todo en uno»**: pegas **un solo enlace** en OBS o en TikTok LIVE Studio y ya tienes meta del directo, top de donadores, top de likes, chat, alertas, música, redes sociales, encuestas, sorteos y más. Lo mueves y lo cambias desde la app, sin tocar OBS.
- **Un enlace por plataforma**: Kick, Twitch y YouTube en horizontal (1920×1080) y TikTok en vertical (1080×1920). Las alertas de cada directo salen solo en el suyo, y tú eliges qué se junta en los 4 (chat, top de donadores, espectadores…).
- **Guías al colocar**: los overlays se pegan solos a los márgenes, al centro y a los demás.
- **Multichat**: el chat de todas tus plataformas junto, con regalos, subs y donaciones en una sola lista.
- **Alertas** con sonido para regalos, subs, kicks, bits y donaciones.
- **Meta del directo** que suma lo que llega de todas las plataformas.
- **Música**: el overlay enseña lo que suena en tu PC (**Spotify** gratis o Premium, o **Apple Music**). Con Spotify Premium, el chat puede pedir canciones con `!play`.
- **Lector de chat**: lee el chat en voz alta, con voz distinta para donaciones y filtro de insultos. La voz puede sonar **desde la app**, así no se oye doble si emites con OBS y TikTok LIVE Studio a la vez.
- **Encuestas, sorteos y partidas con viewers** que el chat usa escribiendo en el chat.
- **Patrocinios**: tus estadísticas de directo y una ficha para enseñar a marcas. Con el overlay **Patrocinador**, AlAire cuenta cuántas veces salió su logo y ante cuánta gente, y te da el informe.
- **Botonera en el móvil**: desde el celular cambias de pantalla, lanzas efectos y sonidos, y manejas la cola de partidas (quién juega, quién espera, subir o quitar gente).
- **Módulos**: estilos (Digital, Pop, Noir, Táctico, Héroe, Sakura…), sonidos y overlays extra que se instalan con un clic.
- **Actualizaciones automáticas**: cuando hay versión nueva te avisa y se instala sola.

## Capturas

**Un enlace para cada directo**, con guías para colocar los overlays:

![Overlays por plataforma](docs/capturas/plataformas.png)

| Bot de música (Spotify o Apple Music) | Lector de chat |
|---|---|
| ![Bot de música](docs/capturas/musica.png) | ![Lector de chat](docs/capturas/lector.png) |

| Inicio | Multichat |
|---|---|
| ![Inicio](docs/capturas/inicio.png) | ![Multichat](docs/capturas/multichat.png) |

| Alertas | Módulos y estilos |
|---|---|
| ![Alertas](docs/capturas/alertas.png) | ![Módulos](docs/capturas/modulos.png) |

**Botonera en el móvil**, con la cola de partidas:

<img src="docs/capturas/botonera.png" alt="Botonera en el móvil con la cola de partidas" width="320">

**Así se ve en el directo** (modo prueba):

![Overlays en el directo](docs/capturas/en-directo.png)

## Descargar e instalar

Entra en **[Descargas](https://github.com/Elsebadas/alaire/releases/latest)** y elige:

| Tu equipo | Archivo |
|---|---|
| **Windows 10 y 11** | `AlAire.Setup.X.exe` |
| **Mac con chip Apple** (M1, M2, M3, M4…) | el que termina en `mac-arm64.zip` |
| **Mac con Intel** | el que termina en `mac-x64.zip` |

**Avisos normales la primera vez** (la app aún no está firmada, que cuesta dinero cada año):

- **Windows**: si sale «Windows protegió su PC», pulsa **Más información → Ejecutar de todas formas**.
- **Mac**: abre el zip y arrastra AlAire a **Aplicaciones**. Si dice que no puede comprobar el desarrollador: **Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente**.
  Si dice que **«AlAire está dañado»**, abre la app **Terminal**, pega esto y pulsa Enter (quita la marca de «descargado de internet»; no hace falta contraseña):

  ```
  xattr -cr /Applications/AlAire.app
  ```

## Empezar en 1 minuto

1. Abre AlAire y, en **Inicio**, escribe tus canales (TikTok, Kick, Twitch, YouTube) → **Conectar**.
2. Copia el enlace **«Todo en uno»**.
3. En OBS: **Fuentes → + → Navegador** → pega el enlace (1920 × 1080). En TikTok LIVE Studio usa el enlace vertical.
4. Personaliza todo en **Overlays**. Para probar sin estar en directo, activa el **Modo prueba** en Ajustes.

## ¿Quieres overlays hechos a tu medida?

Con tu nombre, tus colores y tu estilo, listos para instalar con un clic. Escríbeme por **Discord: `Sebadas`**.

## Licencia

© 2026 Sebadas. **Todos los derechos reservados.** Puedes usar AlAire gratis en tus directos, pero el código es visible y **no es de código abierto**: no se puede copiar, modificar, redistribuir ni vender sin permiso. Detalles en [LICENSE](LICENSE).

## Apoya el proyecto

AlAire es **gratis y sin anuncios**. Si te sirve, puedes invitarme un café en **[Ko-fi](https://ko-fi.com/sebadas)** ☕ y ayudarme a sacar más estilos y mejoras.
