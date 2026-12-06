@echo off
rem ============================================================
rem  Lumbrera - abre el programa de proyeccion
rem  1) Inicia un pequeno servidor local (YouTube, celular, traduccion)
rem  2) El mismo servidor abre Chrome (o Edge) apenas esta listo:
rem     asi no se pierde tiempo esperando.
rem  Compatible con Windows 7, 8, 10 y 11
rem ============================================================
setlocal
cd /d "%~dp0"
set "PUERTO=7788"
set "URL=http://localhost:%PUERTO%/"
set "BANDERAS=--no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows"

rem Primero Google Chrome (traduccion en vivo mas rapida); si no esta, Microsoft Edge
set "NAV="
reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>&1
if not errorlevel 1 set "NAV=chrome"
if not defined NAV reg query "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>&1
if not defined NAV if not errorlevel 1 set "NAV=chrome"
if not defined NAV reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" >nul 2>&1
if not defined NAV if not errorlevel 1 set "NAV=msedge"
if not defined NAV reg query "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" >nul 2>&1
if not defined NAV if not errorlevel 1 set "NAV=msedge"

if "%NAV%"=="chrome" goto preparar_chrome
if "%NAV%"=="msedge" goto preparar_edge
rem Sin Chrome ni Edge: el navegador que tenga la compu
set "LUM_ABRIR_EXE=%URL%"
set "LUM_ABRIR_ARGS="
goto iniciar

:preparar_edge
set "LUM_ABRIR_EXE=msedge"
set "LUM_ABRIR_ARGS=--app=%URL% --user-data-dir="%LOCALAPPDATA%\Lumbrera\Edge" %BANDERAS%"
goto iniciar

:preparar_chrome
rem La primera vez con Chrome: copia los cantos, ajustes y fondos guardados con Edge
set "PE=%LOCALAPPDATA%\Lumbrera\Edge\Default"
set "PC=%LOCALAPPDATA%\Lumbrera\Chrome\Default"
if exist "%PC%" goto chrome_listo
if not exist "%PE%" goto chrome_listo
echo Pasando sus cantos y ajustes a Google Chrome (solo esta vez)...
taskkill /im msedge.exe /fi "WINDOWTITLE eq Lumbrera*" >nul 2>&1
mkdir "%PC%" >nul 2>&1
if exist "%PE%\Local Storage" xcopy "%PE%\Local Storage" "%PC%\Local Storage\" /E /I /Q /Y >nul 2>&1
if exist "%PE%\IndexedDB" xcopy "%PE%\IndexedDB" "%PC%\IndexedDB\" /E /I /Q /Y >nul 2>&1
:chrome_listo
set "LUM_ABRIR_EXE=chrome"
set "LUM_ABRIR_ARGS=--app=%URL% --user-data-dir="%LOCALAPPDATA%\Lumbrera\Chrome" %BANDERAS%"

:iniciar
rem El servidor abre el navegador en cuanto esta listo (si ya estaba abierto, abre el navegador igual)
set "MARCA=%TEMP%\lumbrera-%PUERTO%.listo"
if exist "%MARCA%" del /q "%MARCA%" >nul 2>&1
start "Lumbrera servidor" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0app\servidor.ps1" -Puerto %PUERTO%

rem Solo por si PowerShell estuviera bloqueado: se espera la marca hasta 20 segundos
set /a INTENTOS=0
:esperar
if exist "%MARCA%" goto fin
set /a INTENTOS+=1
if %INTENTOS% GEQ 20 goto sinservidor
ping -n 2 127.0.0.1 >nul
goto esperar

:sinservidor
echo.
echo  No se pudo iniciar el servidor de Lumbrera.
echo  YouTube y el celular no van a funcionar.
echo  Revise que el antivirus no bloquee PowerShell y vuelva a intentar.
echo.
pause
set "HTML=%~dp0Lumbrera.html"
set "URL=file:///%HTML:\=/%"
if "%NAV%"=="" start "" "%URL%"
if not "%NAV%"=="" start "" %NAV% --app="%URL%" %BANDERAS%

:fin
endlocal
