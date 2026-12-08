// ---------- «Ahora suena» leído del propio PC: funciona con Spotify GRATIS (sin Premium ni app de desarrollador) ----------
// Windows: el control de música de Windows (el mismo que sale al subir el volumen) dice qué suena en Spotify,
//          y también en otros reproductores si eliges «cualquier música». Se lee con PowerShell; no se instala nada.
// Mac:     se le pregunta a la app de Spotify (o a Música) con AppleScript. La primera vez el Mac pide permiso
//          para que AlAire «controle Spotify»: solo lee el título, nada más.
// No toca la reproducción ni manda nada fuera del PC. La portada se guarda en memoria y se sirve al overlay.
const { spawn, execFile } = require('child_process');

// el script de Windows (va por -EncodedCommand: así funciona también desde dentro del .asar del instalador)
const PS = filtro => `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$at = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Esperar($op, [Type]$t) { $task = $at.MakeGenericMethod($t).Invoke($null, @($op)); $null = $task.Wait(5000); $task.Result }
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$AsRead = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [Type[]]@([Windows.Storage.Streams.IInputStream]))
$M = Esperar ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
if (-not $M) { [Console]::Out.WriteLine('{"error":"sin-control"}'); exit 1 }
$FILTRO = '${filtro}'
$ultimo = ''
while ($true) {
  $o = @{}
  $ses = @($M.GetSessions() | Where-Object { -not $FILTRO -or $_.SourceAppUserModelId -match $FILTRO })
  $s = ($ses | Where-Object { $_.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing' } | Select-Object -First 1)
  if (-not $s) { $s = $ses | Select-Object -First 1 }
  if ($s) {
    $p = Esperar ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $pb = $s.GetPlaybackInfo(); $tl = $s.GetTimelineProperties()
    $suena = $pb.PlaybackStatus.ToString() -eq 'Playing'
    $pos = $tl.Position.TotalSeconds
    if ($suena -and $tl.LastUpdatedTime.Year -gt 2000) { $pos += ([DateTimeOffset]::Now - $tl.LastUpdatedTime).TotalSeconds }
    $o = @{ app = [string]$s.SourceAppUserModelId; title = [string]$p.Title; artist = [string]$p.Artist; playing = $suena
            position = [Math]::Round($pos, 1); duration = [Math]::Round(($tl.EndTime - $tl.StartTime).TotalSeconds, 1) }
    $clave = "$($p.Title)|$($p.Artist)"
    if ($clave -ne $ultimo -and $p.Thumbnail) {
      try {
        $st = Esperar ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        # PowerShell no deja pasar el stream de Windows tal cual: se convierte con reflexión
        $ms = New-Object IO.MemoryStream
        $net = $AsRead.Invoke($null, @($st)); $net.CopyTo($ms); $net.Dispose()
        if ($ms.Length -gt 3000000) { $ms.SetLength(0) }
        if ($ms.Length -gt 0) { $o.cover = [Convert]::ToBase64String($ms.ToArray()) }
      } catch {}
    }
    $ultimo = $clave
  }
  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); [Console]::Out.Flush()
  Start-Sleep -Seconds 2
}`;

// Mac: Spotify (con portada) y, con «cualquier música», también la app Música
const MAC_SPOTIFY = `if application "Spotify" is running then
  tell application "Spotify"
    if player state is stopped then return ""
    set t to current track
    return (name of t) & tab & (artist of t) & tab & (artwork url of t) & tab & (player state as string) & tab & (player position as string) & tab & ((duration of t) / 1000 as string)
  end tell
end if
return ""`;
const MAC_MUSICA = `if application "Music" is running then
  tell application "Music"
    if player state is stopped then return ""
    set t to current track
    return (name of t) & tab & (artist of t) & tab & "" & tab & (player state as string) & tab & (player position as string) & tab & (duration of t as string)
  end tell
end if
return ""`;

module.exports = function musicaSistema({ alSonar, log = () => {} }) {
  const SOPORTADO = process.platform === 'win32' || process.platform === 'darwin';
  // modo: 'spotify' (solo Spotify) · 'apple' (solo Apple Music / iTunes) · 'todo' (cualquier música del PC) · 'no' (apagado)
  let modo = 'spotify', proc = null, timer = null, ahora = null, portada = null, portadaV = 0, error = '', fallos = 0, buf = '';

  function poner(o) {
    if (!o || !o.title) { if (ahora) { ahora = null; alSonar(null); } return; }
    // la portada (Windows) solo llega al cambiar de canción: se mantiene mientras siga la misma
    const misma = ahora && ahora.title === o.title && ahora.artist === (o.artist || '');
    let cover = '';
    if (o.cover && o.cover.startsWith('http')) cover = o.cover;
    else if (o.cover) { portada = Buffer.from(o.cover, 'base64'); portadaV++; cover = `/overlay/portada-sistema?v=${portadaV}`; }
    else if (misma) cover = ahora.cover;
    ahora = { title: o.title, artist: o.artist || '', playing: !!o.playing, position: Number(o.position) || 0, duration: Number(o.duration) || 0, cover };
    alSonar(ahora);
  }

  function parar() {
    clearInterval(timer); timer = null;
    if (proc) { proc.removeAllListeners('exit'); try { proc.kill(); } catch {} proc = null; }
    if (ahora) { ahora = null; alSonar(null); }
  }

  function windows() {
    // Apple Music de Windows se anuncia como «AppleInc.AppleMusicWin…»; el iTunes de siempre, como «iTunes»
    const filtro = modo === 'spotify' ? 'Spotify' : modo === 'apple' ? 'AppleMusic|iTunes' : '';
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(PS(filtro), 'utf16le').toString('base64')],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    buf = '';
    proc.stdout.on('data', d => {
      buf += d.toString('utf8');
      let i; while ((i = buf.indexOf('\n')) >= 0) {
        const linea = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!linea) continue;
        let o; try { o = JSON.parse(linea); } catch { continue; }
        if (o.error) { error = 'Este Windows no deja leer qué suena (hace falta Windows 10 de 2018 o más nuevo)'; continue; }
        fallos = 0; error = ''; poner(o);
      }
    });
    proc.stderr.on('data', d => log('[musica-sistema] ' + String(d).slice(0, 300)));
    proc.on('error', e => { error = 'No se pudo abrir PowerShell: ' + e.message; });
    proc.on('exit', () => { // si se cierra, se vuelve a abrir (cada vez más despacio si falla mucho)
      proc = null; if (modo === 'no') return;
      fallos++; setTimeout(() => { if (!proc && modo !== 'no') windows(); }, Math.min(60000, 2000 * fallos));
    });
  }

  function mac() {
    let ocupado = false;
    const leer = guion => new Promise(r => execFile('osascript', ['-e', guion], { timeout: 4000 }, (e, out) => r(e ? '' : String(out).trim())));
    const tick = async () => {
      if (ocupado) return; ocupado = true;
      try {
        let txt = modo === 'apple' ? '' : await leer(MAC_SPOTIFY); // Mac: «Música» es Apple Music
        if (!txt && (modo === 'todo' || modo === 'apple')) txt = await leer(MAC_MUSICA);
        if (!txt) return poner(null);
        const [title, artist, cover, estado, pos, dur] = txt.split('\t');
        const num = v => Number(String(v || '').replace(',', '.')) || 0;
        poner({ title, artist, cover: cover || '', playing: /playing/i.test(estado), position: num(pos), duration: num(dur) });
        error = '';
      } finally { ocupado = false; }
    };
    tick(); timer = setInterval(tick, 3000);
  }

  function arrancar() {
    parar(); fallos = 0; error = '';
    if (modo === 'no' || !SOPORTADO) return;
    process.platform === 'win32' ? windows() : mac();
  }

  return {
    ponerModo(m) { m = ['spotify', 'apple', 'todo', 'no'].includes(m) ? m : 'spotify'; if (m !== modo || (!proc && !timer)) { modo = m; arrancar(); } return modo; },
    modo: () => modo, ahora: () => ahora, portada: () => portada, parar,
    estado: () => ({ modo, soportado: SOPORTADO, error, ahora: ahora ? { title: ahora.title, artist: ahora.artist, playing: ahora.playing } : null }),
  };
};
