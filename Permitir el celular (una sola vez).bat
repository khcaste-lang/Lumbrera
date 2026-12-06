@echo off
rem ============================================================
rem  Lumbrera - permite que el celular se conecte a esta compu
rem  Agrega una regla en el Firewall de Windows para el puerto 7788.
rem  Se hace UNA SOLA VEZ. Windows va a preguntar: toque "Si".
rem ============================================================
net session >nul 2>&1
if errorlevel 1 (
  echo Pidiendo permiso de administrador...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
rem Si alguna vez se toco "Cancelar" cuando Windows pregunto por PowerShell, Windows creo una regla
rem que BLOQUEA a PowerShell en silencio (el celular se queda "cargando"). Esas reglas se quitan aqui.
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Get-NetFirewallApplicationFilter -ErrorAction Stop | Where-Object { $_.Program -like '*powershell.exe' } | Get-NetFirewallRule | Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' } | ForEach-Object { Write-Host ('Quitando bloqueo: ' + $_.DisplayName); Remove-NetFirewallRule -Name $_.Name } } catch {}"
netsh advfirewall firewall delete rule name=LumbreraCelular >nul 2>&1
netsh advfirewall firewall delete rule name=LumbreraCelularPS >nul 2>&1
netsh advfirewall firewall add rule name=LumbreraCelular dir=in action=allow protocol=TCP localport=7788 profile=any
netsh advfirewall firewall add rule name=LumbreraCelularPS dir=in action=allow program="%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" protocol=TCP localport=7788 profile=any >nul 2>&1
if errorlevel 1 (
  echo.
  echo  No se pudo agregar el permiso. Si la compu tiene otro antivirus con firewall
  echo  (Norton, McAfee, Avast...), permita ahi el puerto 7788.
) else (
  echo.
  echo  Listo. El celular ya puede conectarse a Lumbrera.
  echo  Abra Lumbrera, toque el boton del celular y escanee el codigo.
)
echo.
pause
