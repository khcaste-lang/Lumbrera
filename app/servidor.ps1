# Lumbrera - servidor local (http://localhost:7788) y control desde el celular por WiFi.
# - La compu usa todo el programa.
# - Los celulares de la misma red WiFi solo pueden abrir la página de control (/control) y necesitan el PIN.
# Se cierra solo unos minutos después de cerrar Lumbrera.
# Compatible con Windows 7, 8, 10 y 11.
param([int]$Puerto = 7788)

$raiz = [IO.Path]::GetFullPath((Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..'))
$sep = [string][IO.Path]::DirectorySeparatorChar
if (-not $raiz.EndsWith($sep)) { $raiz += $sep }

# Abre Chrome/Edge apenas el servidor está listo (lo pide "Abrir Lumbrera.bat"): así abre más rápido
function AbrirNavegador {
  try {
    if ($env:LUM_ABRIR_EXE) {
      if ($env:LUM_ABRIR_ARGS) { Start-Process -FilePath $env:LUM_ABRIR_EXE -ArgumentList $env:LUM_ABRIR_ARGS } else { Start-Process -FilePath $env:LUM_ABRIR_EXE }
    }
  } catch {}
  try { if ($env:TEMP) { [IO.File]::WriteAllText((Join-Path $env:TEMP ('lumbrera-' + $Puerto + '.listo')), 'ok') } } catch {}
}

$escucha = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Puerto)
try { $escucha.ExclusiveAddressUse = $true } catch {}   # que nunca haya dos servidores a la vez
try { $escucha.Start() } catch {
  # ¿ya hay un Lumbrera abierto? entonces solo se abre la ventana
  try { $w = New-Object Net.WebClient; if ($w.DownloadString('http://127.0.0.1:' + $Puerto + '/__ping') -match 'lumbrera') { AbrirNavegador; exit 0 } } catch {}
  # si no se puede escuchar en la red, al menos en esta compu
  $escucha = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Puerto)
  try { $escucha.Start() } catch { AbrirNavegador; exit 2 }   # ya había un Lumbrera abierto: solo abre la ventana
}
AbrirNavegador

$tipos = @{
  '.html' = 'text/html; charset=utf-8'; '.htm' = 'text/html; charset=utf-8'
  '.js' = 'application/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'; '.txt' = 'text/plain; charset=utf-8'
  '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.png' = 'image/png'; '.webp' = 'image/webp'; '.gif' = 'image/gif'; '.svg' = 'image/svg+xml'; '.ico' = 'image/x-icon'
  '.mp4' = 'video/mp4'; '.webm' = 'video/webm'; '.mov' = 'video/quicktime'; '.mp3' = 'audio/mpeg'
  '.woff2' = 'font/woff2'; '.woff' = 'font/woff'; '.ttf' = 'font/ttf'; '.otf' = 'font/otf'
}
$TROZO = 2MB
$ultimo = Get-Date
$estado = '{"activo":false}'
$estadoV = ''
$cola = New-Object System.Collections.ArrayList
$celIp = ''; $celHora = [DateTime]::MinValue; $celVeces = 0
$clientes = New-Object System.Collections.ArrayList
$buf = New-Object byte[] 65536
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Enviar($flujo, [int]$codigo, [string]$tipo, [byte[]]$cuerpo, [string]$extra) {
  $textos = @{ 200 = 'OK'; 204 = 'No Content'; 206 = 'Partial Content'; 304 = 'Not Modified'; 403 = 'Forbidden'; 404 = 'Not Found'; 416 = 'Range Not Satisfiable' }
  $largo = 0; if ($cuerpo) { $largo = $cuerpo.Length }
  $cab = "HTTP/1.1 $codigo " + $textos[$codigo] + "`r`nContent-Type: $tipo`r`nContent-Length: $largo`r`nCache-Control: no-cache`r`nAccess-Control-Allow-Origin: *`r`nConnection: close`r`n" + $extra + "`r`n"
  $b = [Text.Encoding]::ASCII.GetBytes($cab)
  $flujo.Write($b, 0, $b.Length)
  if ($largo -gt 0) { $flujo.Write($cuerpo, 0, $largo) }
}
function Texto($s) { return $utf8.GetBytes([string]$s) }

function Atender($cli) {
  $fl = $cli.GetStream()
  $ms = New-Object IO.MemoryStream
  $fin = -1
  while ($fin -lt 0 -and $ms.Length -lt 1MB) {
    $n = $fl.Read($buf, 0, $buf.Length)
    if ($n -le 0) { return }
    $ms.Write($buf, 0, $n)
    $fin = [Text.Encoding]::ASCII.GetString($ms.ToArray()).IndexOf("`r`n`r`n")
  }
  if ($fin -lt 0) { return }
  $todo = $ms.ToArray()
  $cabTxt = [Text.Encoding]::ASCII.GetString($todo, 0, $fin)
  $lineas = $cabTxt -split "`r`n"
  $partes = $lineas[0] -split ' '
  $metodo = $partes[0]; $url = $partes[1]
  $h = @{}
  for ($i = 1; $i -lt $lineas.Length; $i++) { $p = $lineas[$i].IndexOf(':'); if ($p -gt 0) { $h[$lineas[$i].Substring(0, $p).Trim().ToLower()] = $lineas[$i].Substring($p + 1).Trim() } }
  $largoCuerpo = 0; if ($h['content-length']) { $largoCuerpo = [int]$h['content-length'] }
  $cuerpo = New-Object IO.MemoryStream
  $ini = $fin + 4
  if ($todo.Length -gt $ini) { $cuerpo.Write($todo, $ini, $todo.Length - $ini) }
  while ($cuerpo.Length -lt $largoCuerpo) { $n = $fl.Read($buf, 0, $buf.Length); if ($n -le 0) { break }; $cuerpo.Write($buf, 0, $n) }
  $cuerpoTxt = $utf8.GetString($cuerpo.ToArray())

  $q = $url.IndexOf('?'); $ruta = $url; if ($q -ge 0) { $ruta = $url.Substring(0, $q) }
  $ruta = [Uri]::UnescapeDataString($ruta)
  $ip = $cli.Client.RemoteEndPoint.Address
  $local = [System.Net.IPAddress]::IsLoopback($ip)
  if (-not $local) { $script:celIp = $ip.ToString(); $script:celHora = Get-Date; $script:celVeces++ }   # para avisar en la compu que el celular sí llega

  # ---- API ----
  if ($ruta -eq '/__ping') { Enviar $fl 200 'text/plain' (Texto 'lumbrera') ''; return }
  if ($ruta -eq '/control' -or $ruta -eq '/control.html') { $ruta = '/app/control.html' }
  if ($ruta -eq '/api/estado' -and $metodo -eq 'GET') {
    # si el celular ya tiene esta misma versión, se contesta corto (más liviano)
    if ($script:estadoV -and $q -ge 0 -and $url.Substring($q + 1) -match '(^|&)v=(\d+)' -and $matches[2] -eq $script:estadoV) { Enviar $fl 200 'application/json' (Texto '{"igual":1}') ''; return }
    Enviar $fl 200 'application/json; charset=utf-8' (Texto $script:estado) ''; return
  }
  if ($ruta -eq '/api/cmd' -and $metodo -eq 'POST') {
    if ($script:cola.Count -lt 100) { [void]$script:cola.Add($cuerpoTxt) }
    Enviar $fl 200 'application/json' (Texto '{"ok":true}') ''; return
  }
  if (-not $local) {
    # desde otro aparato solo se permite la página de control
    # tambien la capa para OBS (si OBS esta en otra compu) y sus letras
    if ($ruta -ne '/app/control.html' -and $ruta -ne '/app/obs.html' -and -not $ruta.StartsWith('/fuentes/') -and -not $ruta.StartsWith('/fondos/mini/')) { Enviar $fl 403 'text/plain' (Texto 'Solo la pagina de control') ''; return }
  }
  if ($ruta -eq '/api/estado' -and $metodo -eq 'POST') {
    if ($cuerpoTxt -ne '=') {
      $script:estado = $cuerpoTxt
      if ($cuerpoTxt -match '^\{"v":(\d+),') { $script:estadoV = $matches[1] } else { $script:estadoV = '' }
    }
    $seg = 99999; if ($script:celVeces -gt 0) { $seg = [int]((Get-Date) - $script:celHora).TotalSeconds }
    $lista = '[' + (($script:cola | ForEach-Object { $_ }) -join ',') + ']'
    $script:cola.Clear()
    Enviar $fl 200 'application/json; charset=utf-8' (Texto $lista) "X-Cel: $seg`r`n"; return
  }
  if ($ruta -eq '/api/descargar') {
    # descarga una foto o video de internet para guardarlo como fondo
    $u = ''
    if ($q -ge 0) { foreach ($par in $url.Substring($q + 1).Split('&')) { if ($par.StartsWith('u=')) { $u = [Uri]::UnescapeDataString($par.Substring(2)) } } }
    if (-not ($u -match '^https?://')) { Enviar $fl 403 'text/plain' (Texto 'No') ''; return }
    try {
      try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072 } catch {}
      $wc = New-Object Net.WebClient
      $wc.Headers.Add('User-Agent', 'Mozilla/5.0 (Windows NT 10.0) Lumbrera')
      $datos = $wc.DownloadData($u)
      $ct = $wc.ResponseHeaders['Content-Type']; if (-not $ct) { $ct = 'application/octet-stream' }
      Enviar $fl 200 $ct $datos ''
    } catch { Enviar $fl 404 'text/plain' (Texto 'No se pudo descargar') '' }
    return
  }
  if ($ruta -eq '/api/ytbuscar') {
    # busca en YouTube sin clave: trae la página de resultados y devuelve sus datos (ytInitialData)
    $b = ''
    if ($q -ge 0) { foreach ($par in $url.Substring($q + 1).Split('&')) { if ($par.StartsWith('q=')) { $b = [Uri]::UnescapeDataString($par.Substring(2).Replace('+', ' ')) } } }
    if (-not $b) { Enviar $fl 400 'text/plain' (Texto 'Falta la busqueda') ''; return }
    try {
      try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072 } catch {}
      $wc = New-Object Net.WebClient
      $wc.Encoding = [Text.Encoding]::UTF8
      $wc.Headers.Add('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36')
      $wc.Headers.Add('Accept-Language', 'es-419,es;q=0.9')
      $wc.Headers.Add('Cookie', 'CONSENT=YES+1; SOCS=CAI')
      $html = $wc.DownloadString('https://www.youtube.com/results?hl=es&search_query=' + [Uri]::EscapeDataString($b))
      $i = $html.IndexOf('var ytInitialData = ')
      if ($i -lt 0) { $i = $html.IndexOf('window["ytInitialData"] = ') }
      if ($i -lt 0) { throw 'sin datos' }
      $i = $html.IndexOf('{', $i)
      $j = $html.IndexOf(';</script>', $i)
      if ($j -lt 0) { throw 'sin fin' }
      Enviar $fl 200 'application/json; charset=utf-8' (Texto $html.Substring($i, $j - $i)) ''
    } catch { Enviar $fl 404 'text/plain' (Texto 'YouTube no respondio') '' }
    return
  }
  if ($ruta -eq '/api/celular') {
    $seg = -1; if ($script:celVeces -gt 0) { $seg = [int]((Get-Date) - $script:celHora).TotalSeconds }
    Enviar $fl 200 'application/json' (Texto ('{"ip":"' + $script:celIp + '","seg":' + $seg + ',"veces":' + $script:celVeces + '}')) ''; return
  }
  if ($ruta -eq '/api/ip') {
    # primero la del WiFi o cable que sale a internet (tiene puerta de enlace); después las demás
    $buenas = @(); $otras = @(); $virtuales = @()
    try {
      foreach ($cfgRed in (Get-WmiObject Win32_NetworkAdapterConfiguration -Filter 'IPEnabled=TRUE')) {
        $conPuerta = $false; if ($cfgRed.DefaultIPGateway) { foreach ($g in $cfgRed.DefaultIPGateway) { if ($g -and $g -ne '0.0.0.0') { $conPuerta = $true } } }
        foreach ($a in $cfgRed.IPAddress) {
          if ($a -match '^\d+\.\d+\.\d+\.\d+$' -and -not $a.StartsWith('169.254.') -and -not $a.StartsWith('127.')) {
            if ([string]$cfgRed.Description -match 'Virtual|VMware|VirtualBox|Hyper-V|vEthernet|TAP|VPN|Tunnel|Bluetooth|Loopback|WSL|Docker') { $virtuales += $a }   # adaptadores falsos: al final
            elseif ($conPuerta) { $buenas += $a } else { $otras += $a }
          }
        }
      }
    } catch {}
    try { foreach ($a in [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName())) { $t = $a.ToString(); if ($a.AddressFamily -eq 'InterNetwork' -and -not [System.Net.IPAddress]::IsLoopback($a) -and -not $t.StartsWith('169.254.') -and ($buenas -notcontains $t) -and ($otras -notcontains $t) -and ($virtuales -notcontains $t)) { $otras += $t } } } catch {}
    $lista = @(); foreach ($x in ($buenas + $otras + $virtuales)) { $lista += '"' + $x + '"' }
    Enviar $fl 200 'application/json' (Texto ('[' + ($lista -join ',') + ']')) ''; return
  }

  # ---- archivos ----
  if ($ruta -eq '/' -or $ruta -eq '') { $ruta = '/Lumbrera.html' }
  $completo = [IO.Path]::GetFullPath((Join-Path $raiz ($ruta.TrimStart('/').Replace('/', $sep))))
  if (-not $completo.StartsWith($raiz, [StringComparison]::OrdinalIgnoreCase)) { Enviar $fl 403 'text/plain' (Texto 'No') ''; return }
  if (-not [IO.File]::Exists($completo)) { Enviar $fl 404 'text/plain' (Texto 'No encontrado') ''; return }
  $ext = [IO.Path]::GetExtension($completo).ToLower()
  $tipo = 'application/octet-stream'; if ($tipos.ContainsKey($ext)) { $tipo = $tipos[$ext] }
  # Marca de versión del archivo: si Chrome ya lo tiene igual, se contesta "sin cambios" (abre más rápido)
  $info = New-Object IO.FileInfo $completo
  $marca = '"' + $info.LastWriteTimeUtc.Ticks.ToString('x') + '-' + $info.Length.ToString('x') + '"'
  $rango = $h['range']
  if (-not $rango -and $h['if-none-match'] -eq $marca) { Enviar $fl 304 $tipo $null ("ETag: $marca`r`n"); return }
  $fs = [IO.File]::Open($completo, 'Open', 'Read', 'ReadWrite')
  try {
    $largo = $fs.Length; $desde = [int64]0; $hasta = $largo - 1; $codigo = 200; $extra = "Accept-Ranges: bytes`r`nETag: $marca`r`n"
    if ($rango -and $rango -match 'bytes=(\d*)-(\d*)') {
      if ($matches[1] -ne '') { $desde = [int64]$matches[1] }
      if ($matches[2] -ne '') { $hasta = [int64]$matches[2] } else { $hasta = [Math]::Min($desde + $TROZO - 1, $largo - 1) }
      if ($hasta -ge $largo) { $hasta = $largo - 1 }
      if ($desde -gt $hasta) { Enviar $fl 416 'text/plain' $null ("Content-Range: bytes */$largo`r`n"); return }
      $codigo = 206; $extra += "Content-Range: bytes $desde-$hasta/$largo`r`n"
    }
    $cuenta = $hasta - $desde + 1
    $textos = @{ 200 = 'OK'; 206 = 'Partial Content' }
    $cab = "HTTP/1.1 $codigo " + $textos[$codigo] + "`r`nContent-Type: $tipo`r`nContent-Length: $cuenta`r`nCache-Control: no-cache`r`nConnection: close`r`n" + $extra + "`r`n"
    $b = [Text.Encoding]::ASCII.GetBytes($cab); $fl.Write($b, 0, $b.Length)
    if ($metodo -eq 'HEAD') { return }
    [void]$fs.Seek($desde, 'Begin')
    $resta = $cuenta
    while ($resta -gt 0) {
      $n = $fs.Read($buf, 0, [int][Math]::Min($buf.Length, $resta))
      if ($n -le 0) { break }
      $fl.Write($buf, 0, $n); $resta -= $n
    }
  } finally { $fs.Close() }
}

while ($true) {
  $hubo = $false
  while ($escucha.Pending()) {
    $c = $escucha.AcceptTcpClient(); $c.SendTimeout = 5000; $c.ReceiveTimeout = 3000
    [void]$clientes.Add(@{ c = $c; t = Get-Date }); $hubo = $true
  }
  foreach ($x in @($clientes)) {
    $c = $x.c; $listo = $false
    try { $listo = $c.Connected -and $c.GetStream().DataAvailable } catch {}
    if ($listo) {
      $ultimo = Get-Date; $hubo = $true
      try { Atender $c } catch { } finally { try { $c.Close() } catch {} }
      $clientes.Remove($x)
    } elseif (((Get-Date) - $x.t).TotalSeconds -gt 10) {
      try { $c.Close() } catch {}; $clientes.Remove($x)
    }
  }
  if (-not $hubo) {
    # en reposo duerme un poco más (gasta menos la compu); con actividad responde enseguida
    $quieto = ((Get-Date) - $ultimo).TotalSeconds
    if ($quieto -gt 2) { Start-Sleep -Milliseconds 40 } else { Start-Sleep -Milliseconds 10 }
    if ($quieto -gt 180) { break }
  }
}
$escucha.Stop()
