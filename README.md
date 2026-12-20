<p align="center">
  <a href="https://alairetools.pages.dev"><img src="docs/banner.png" alt="AlAire: tu directo, al aire. Overlays, alertas, multichat y bots para Kick, TikTok, Twitch y YouTube." width="100%"></a>
</p>

<p align="center">
  <a href="https://github.com/Elsebadas/alaire/releases/latest"><img src="docs/boton-descargar.png" alt="Descargar gratis" height="52"></a>
  &nbsp;
  <a href="https://alairetools.pages.dev"><img src="docs/boton-web.png" alt="Web oficial" height="52"></a>
  &nbsp;
  <a href="https://ko-fi.com/sebadas"><img src="docs/boton-kofi.png" alt="Apoyar en Ko-fi" height="52"></a>
</p>

<p align="center">
  <b>La app gratis para streamers.</b> Un solo enlace en OBS y tienes alertas, chat, metas, música y mucho más,<br>
  para <b>Kick, TikTok, Twitch y YouTube</b> a la vez. Para <b>Windows</b> y <b>Mac</b>.
</p>

<br>

<p align="center">
  <img src="docs/funciones.png" alt="Todo lo que tu directo necesita: overlays, alertas, multichat, bots, música, lector de chat, encuestas, partidas con viewers, pantallas, estilos, estadísticas, AlAire Deck, recompensas, temas y actualizaciones automáticas" width="100%">
</p>

## Así se ve

<p align="center">
  <img src="docs/capturas/overlays.png" alt="Editor de overlays de AlAire" width="100%">
  <br><sub><b>Overlays «Todo en uno»</b>: tocas un overlay en la vista previa, lo cambias y lo mueves. Se pega solo a los márgenes y a los demás.</sub>
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/inicio.png" alt="Inicio"><br><sub><b>Inicio</b>: conecta tus canales y copia un solo enlace para OBS.</sub></td>
    <td width="50%"><img src="docs/capturas/multichat.png" alt="Multichat"><br><sub><b>Multichat</b>: los 4 chats juntos, con regalos y donaciones.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/capturas/alertas.png" alt="Alertas"><br><sub><b>Alertas</b>: forma, colores, sonido e imagen de cada aviso.</sub></td>
    <td><img src="docs/capturas/modulos.png" alt="Módulos"><br><sub><b>Módulos</b>: estilos, sonidos y overlays con un clic.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/capturas/musica.png" alt="Bot de música"><br><sub><b>Bot de música</b>: Spotify o Apple Music. Con Premium, el chat pide canciones.</sub></td>
    <td><img src="docs/capturas/lector.png" alt="Lector de chat"><br><sub><b>Lector de chat</b>: lee el chat en voz alta, con filtro de insultos.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/capturas/metas.png" alt="Metas y retos"><br><sub><b>Metas y retos</b>: subs, seguidores, likes, reto de regalo y cinta de regalos.</sub></td>
    <td><img src="docs/capturas/recompensas.png" alt="Recompensas"><br><sub><b>Recompensas</b>: un sonido, una imagen o un efecto para cada regalo.</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="34%" align="center"><img src="docs/capturas/botonera.png" alt="AlAire Deck en el móvil" width="260"></td>
    <td>
      <h3>AlAire Deck</h3>
      Tus botones del directo en el móvil, con la misma WiFi que el PC:
      <ul>
        <li>Cambia de pantalla: «Empezamos pronto», «Vuelvo enseguida», «Fin».</li>
        <li>Pon tus escenas de overlays con un toque.</li>
        <li>Lanza efectos y sonidos: confeti, nieve, fanfarria…</li>
        <li>Maneja la cola de partidas con viewers sin salir del juego.</li>
      </ul>
      <h3>A tu gusto</h3>
      Modo oscuro, claro o como Windows, y 7 paletas de color: morado, neón, océano, tóxico, fuego, oro y sakura.
    </td>
  </tr>
</table>

## Rendimiento

AlAire es ligera. Medida con el Administrador de tareas en un directo con alertas, multichat y el Deck en el móvil:

| RAM | Procesador | Gráfica |
|---|---|---|
| 200–800 MB | 1–5 % | casi 0 % |

Con 8 GB de RAM en el PC funciona sin problema.

## Descargar e instalar

<table>
  <tr><th>Tu equipo</th><th>Archivo en <a href="https://github.com/Elsebadas/alaire/releases/latest">Descargas</a></th></tr>
  <tr><td><b>Windows 10 y 11</b></td><td><code>AlAire.Setup.X.exe</code></td></tr>
  <tr><td><b>Mac con chip Apple</b> (M1, M2, M3, M4…)</td><td>el que termina en <code>mac-arm64.zip</code></td></tr>
  <tr><td><b>Mac con Intel</b></td><td>el que termina en <code>mac-x64.zip</code></td></tr>
</table>

> [!NOTE]
> **Avisos normales la primera vez.** La app todavía no está firmada (la firma cuesta dinero cada año).
> - **Windows**: si sale «Windows protegió su PC», pulsa **Más información → Ejecutar de todas formas**.
> - **Mac**: abre el zip y arrastra AlAire a **Aplicaciones**. Si dice que no puede comprobar el desarrollador: **Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente**. Si dice que **«AlAire está dañado»**, abre **Terminal**, pega esto y pulsa Enter (no pide contraseña):
>
>   ```
>   xattr -cr /Applications/AlAire.app
>   ```

## Empezar en 1 minuto

1. Abre AlAire y, en **Inicio**, escribe tus canales (TikTok, Kick, Twitch, YouTube) y pulsa **Conectar**.
2. Copia el enlace **«Todo en uno»**.
3. En OBS: **Fuentes → + → Navegador**, pega el enlace y pon 1920 × 1080. En TikTok LIVE Studio usa el enlace vertical.
4. Cambia todo a tu gusto en **Overlays**. Para probar sin estar en directo, activa el **Modo prueba** en Ajustes.

Las versiones nuevas te avisan solas y se instalan con un clic.

## ¿Overlays hechos a tu medida?

Con tu nombre, tus colores y tu estilo, listos para instalar con un clic. Escríbeme por **Discord: `Sebadas`**.

## Licencia

© 2026 Sebadas. **Todos los derechos reservados.** Puedes usar AlAire gratis en tus directos. El código se puede leer, pero **no es de código abierto**: no se puede copiar, modificar, redistribuir ni vender sin permiso. Detalles en [LICENSE](LICENSE).

## Apoya el proyecto

AlAire es **gratis y sin anuncios**. Si te sirve, puedes invitarme un café en **[Ko-fi](https://ko-fi.com/sebadas)** y ayudarme a sacar más estilos y mejoras.
