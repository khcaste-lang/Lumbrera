#!/bin/sh
# Lumbrera para Mac o Linux: doble clic (en Mac puede pedir permiso la primera vez:
# clic derecho -> Abrir). Inicia el servidor local (app/servidor.py), que abre Lumbrera en
# Chrome o Edge en modo ventana. Necesita Python 3 (en Mac viene con las herramientas de desarrollo).
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
  # el servidor se queda en segundo plano; si Lumbrera ya está abierto, solo abre la ventana
  nohup python3 "app/servidor.py" >/dev/null 2>&1 &
  exit 0
fi
# Sin Python 3: el programa se abre igual, pero no funcionan YouTube ni el control desde el celular
echo "Falta Python 3. Instálelo gratis desde python.org y vuelva a abrir Lumbrera."
if [ "$(uname)" = "Darwin" ]; then
  open "$(pwd)/Lumbrera.html"
else
  xdg-open "$(pwd)/Lumbrera.html" >/dev/null 2>&1 &
fi
