# -*- coding: utf-8 -*-
# Lumbrera - servidor local para Mac y Linux (http://localhost:7788).
# Hace lo mismo que app/servidor.ps1 (Windows): YouTube sin clave, control desde el celular
# por WiFi, descarga de fondos, y los archivos del programa. Solo usa la librería estándar de Python 3.
# Los celulares de la misma red WiFi solo pueden abrir la página de control (/control) y necesitan el PIN.
# Se cierra solo unos minutos después de cerrar Lumbrera.
# Uso: python3 app/servidor.py          (opcional: --puerto 7788)

import os
import sys
import re
import json
import socket
import shutil
import platform
import subprocess
import threading
import time
import ipaddress
import webbrowser
import urllib.request
import urllib.error
import urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

PUERTO = 7788
if '--puerto' in sys.argv:
    try:
        PUERTO = int(sys.argv[sys.argv.index('--puerto') + 1])
    except (IndexError, ValueError):
        pass

# Segundos sin uso (nadie pide nada) antes de cerrarse. Se puede cambiar con la variable LUM_INACTIVIDAD.
INACTIVIDAD_MAX = int(os.environ.get('LUM_INACTIVIDAD', '180'))
RAIZ = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
TROZO = 2 * 1024 * 1024
SISTEMA = platform.system()

TIPOS = {
    '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
    '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
    '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg',
    '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
}

lock = threading.Lock()
S = {
    'estado': '{"activo":false}',   # lo que la compu manda al celular
    'estado_v': '',                 # versión de ese estado (para contestar "sin cambios")
    'cola': [],                     # órdenes que mandó el celular y la compu aún no recibió
    'cel_ip': '', 'cel_hora': 0.0, 'cel_veces': 0,
    'ultimo': time.time(),          # última vez que alguien pidió algo
}


def es_local(ip):
    try:
        return ipaddress.ip_address(ip).is_loopback
    except ValueError:
        return False


def abrir_navegador():
    """Abre Lumbrera en Chrome o Edge en modo ventana (sin barra de direcciones); si no, el navegador normal."""
    url = 'http://localhost:%d/' % PUERTO
    banderas = ['--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required']
    try:
        if SISTEMA == 'Darwin':
            for app in ('Google Chrome', 'Microsoft Edge'):
                if subprocess.call(['open', '-a', app, '--args', '--app=' + url] + banderas,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) == 0:
                    return
            subprocess.call(['open', url])
            return
        if SISTEMA == 'Linux':
            for exe in ('google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'):
                if shutil.which(exe):
                    subprocess.Popen([exe, '--app=' + url] + banderas,
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    return
    except OSError:
        pass
    webbrowser.open(url)


def ip_del_wifi():
    """Lista las direcciones de esta compu: primero la que sale a internet (WiFi o cable)."""
    buenas, otras = [], []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))      # no envía nada: solo pregunta por cuál tarjeta saldría
        buenas.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith(('127.', '169.254.')) and ip not in buenas and ip not in otras:
                otras.append(ip)
    except OSError:
        pass
    return [ip for ip in buenas + otras if not ip.startswith(('127.', '169.254.'))]


def vigilar(srv):
    """Cierra el servidor cuando hace rato que nadie lo usa (Lumbrera se cerró)."""
    while True:
        time.sleep(5)
        with lock:
            quieto = time.time() - S['ultimo']
        if quieto > INACTIVIDAD_MAX:
            srv.shutdown()
            return


class Manejador(BaseHTTPRequestHandler):
    server_version = 'Lumbrera'
    protocol_version = 'HTTP/1.0'

    def log_message(self, fmt, *args):
        pass    # no llenar la pantalla con un registro de cada pedido

    def do_GET(self):
        self.atender('GET')

    def do_HEAD(self):
        self.atender('HEAD')

    def do_POST(self):
        self.atender('POST')

    # ---- respuestas ----
    def cabeceras(self, codigo, extra):
        self.send_response(codigo)
        for k, v in extra.items():
            self.send_header(k, v)
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Connection', 'close')
        self.end_headers()

    def texto(self, codigo, msg):
        cuerpo = msg.encode('utf-8')
        self.cabeceras(codigo, {'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': str(len(cuerpo))})
        if self.metodo != 'HEAD':
            self.wfile.write(cuerpo)

    def json_resp(self, texto_json, extra=None):
        cuerpo = texto_json.encode('utf-8')
        cab = {'Content-Type': 'application/json; charset=utf-8', 'Content-Length': str(len(cuerpo))}
        if extra:
            cab.update(extra)
        self.cabeceras(200, cab)
        if self.metodo != 'HEAD':
            self.wfile.write(cuerpo)

    # ---- lógica ----
    def atender(self, metodo):
        self.metodo = metodo
        with lock:
            S['ultimo'] = time.time()
        try:
            self.procesar(metodo)
        except (ConnectionError, OSError):
            pass    # el celular o el navegador cerró antes de tiempo: no pasa nada

    def procesar(self, metodo):
        ruta_cruda, _, query = self.path.partition('?')
        ruta = urllib.parse.unquote(ruta_cruda)
        ip = self.client_address[0]
        local = es_local(ip)
        if not local:
            with lock:
                S['cel_ip'] = ip
                S['cel_hora'] = time.time()
                S['cel_veces'] += 1       # para avisar en la compu que el celular sí llega

        # cuerpo de los POST
        cuerpo = ''
        if metodo == 'POST':
            largo = int(self.headers.get('Content-Length') or 0)
            if 0 < largo <= 1024 * 1024:
                cuerpo = self.rfile.read(largo).decode('utf-8', 'replace')

        # parámetros de la URL (como en el servidor de Windows)
        params = {}
        for par in query.split('&'):
            if '=' in par:
                k, v = par.split('=', 1)
                params[k] = v

        # ---- API ----
        if ruta == '/__ping':
            return self.texto(200, 'lumbrera')
        if ruta in ('/control', '/control.html'):
            ruta = '/app/control.html'

        if ruta == '/api/estado' and metodo == 'GET':
            # si el celular ya tiene esta misma versión, se contesta corto (más liviano)
            with lock:
                sv, est = S['estado_v'], S['estado']
            if sv and params.get('v') == sv:
                return self.json_resp('{"igual":1}')
            return self.json_resp(est)

        if ruta == '/api/cmd' and metodo == 'POST':
            with lock:
                if len(S['cola']) < 100:
                    S['cola'].append(cuerpo)
            return self.json_resp('{"ok":true}')

        if not local:
            # desde otro aparato solo se permite la página de control (y OBS / letras)
            if not (ruta in ('/app/control.html', '/app/obs.html') or ruta.startswith(('/fuentes/', '/fondos/mini/'))):
                return self.texto(403, 'Solo la pagina de control')

        if ruta == '/api/estado' and metodo == 'POST':
            with lock:
                if cuerpo != '=':
                    S['estado'] = cuerpo
                    m = re.match(r'^\{"v":(\d+),', cuerpo)
                    S['estado_v'] = m.group(1) if m else ''
                seg = int(time.time() - S['cel_hora']) if S['cel_veces'] > 0 else 99999
                lista = '[' + ','.join(S['cola']) + ']'
                S['cola'].clear()
            return self.json_resp(lista, {'X-Cel': str(seg)})

        if ruta == '/api/descargar':
            # descarga una foto o video de internet para guardarlo como fondo
            u = urllib.parse.unquote(params.get('u', ''))
            if not re.match(r'^https?://', u):
                return self.texto(403, 'No')
            try:
                req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (Lumbrera)'})
                with urllib.request.urlopen(req, timeout=60) as r:
                    datos = r.read()
                    ct = r.headers.get('Content-Type') or 'application/octet-stream'
                self.cabeceras(200, {'Content-Type': ct, 'Content-Length': str(len(datos))})
                if self.metodo != 'HEAD':
                    self.wfile.write(datos)
            except Exception:
                return self.texto(404, 'No se pudo descargar')
            return

        if ruta == '/api/ytbuscar':
            # busca en YouTube sin clave: trae la página de resultados y devuelve sus datos (ytInitialData)
            b = urllib.parse.unquote(params.get('q', '').replace('+', ' ')).strip()
            if not b:
                return self.texto(400, 'Falta la busqueda')
            try:
                url = 'https://www.youtube.com/results?hl=es&search_query=' + urllib.parse.quote(b)
                req = urllib.request.Request(url, headers={
                    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
                    'Accept-Language': 'es-419,es;q=0.9',
                    'Cookie': 'CONSENT=YES+1; SOCS=CAI',
                })
                with urllib.request.urlopen(req, timeout=20) as r:
                    html = r.read().decode('utf-8', 'replace')
                i = html.find('var ytInitialData = ')
                if i < 0:
                    i = html.find('window["ytInitialData"] = ')
                if i < 0:
                    raise ValueError('sin datos')
                i = html.find('{', i)
                j = html.find(';</script>', i)
                if j < 0:
                    raise ValueError('sin fin')
                return self.json_resp(html[i:j])
            except Exception:
                return self.texto(404, 'YouTube no respondio')

        if ruta == '/api/celular':
            with lock:
                seg = int(time.time() - S['cel_hora']) if S['cel_veces'] > 0 else -1
                datos = {'ip': S['cel_ip'], 'seg': seg, 'veces': S['cel_veces']}
            return self.json_resp(json.dumps(datos))

        if ruta == '/api/ip':
            return self.json_resp(json.dumps(ip_del_wifi()))

        # ---- archivos del programa ----
        if ruta == '/favicon.ico':
            return self.cabeceras(204, {'Content-Length': '0'})
        if ruta in ('/', ''):
            ruta = '/Lumbrera.html'
        ruta_fs = os.path.realpath(os.path.join(RAIZ, ruta.lstrip('/').replace('/', os.sep)))
        if not (ruta_fs == RAIZ or ruta_fs.startswith(RAIZ + os.sep)):
            return self.texto(403, 'No')
        if not os.path.isfile(ruta_fs):
            return self.texto(404, 'No encontrado')

        ext = os.path.splitext(ruta_fs)[1].lower()
        tipo = TIPOS.get(ext, 'application/octet-stream')
        st = os.stat(ruta_fs)
        marca = '"%x-%x"' % (st.st_mtime_ns // 100, st.st_size)
        rango = self.headers.get('Range')
        if not rango and self.headers.get('If-None-Match') == marca:
            return self.cabeceras(304, {'ETag': marca, 'Content-Length': '0'})

        largo = st.st_size
        desde, hasta, codigo = 0, largo - 1, 200
        extra = {'Accept-Ranges': 'bytes', 'ETag': marca, 'Content-Type': tipo}
        m = re.search(r'bytes=(\d*)-(\d*)', rango) if rango else None
        if m:
            if m.group(1):
                desde = int(m.group(1))
            if m.group(2):
                hasta = int(m.group(2))
            else:
                hasta = min(desde + TROZO - 1, largo - 1)
            if hasta >= largo:
                hasta = largo - 1
            if desde > hasta:
                return self.cabeceras(416, {'Content-Range': 'bytes */%d' % largo, 'Content-Length': '0'})
            codigo = 206
            extra['Content-Range'] = 'bytes %d-%d/%d' % (desde, hasta, largo)
        cuenta = max(0, hasta - desde + 1)
        extra['Content-Length'] = str(cuenta)
        self.cabeceras(codigo, extra)
        if metodo == 'HEAD' or cuenta == 0:
            return
        with open(ruta_fs, 'rb') as f:
            f.seek(desde)
            resta = cuenta
            while resta > 0:
                trozo = f.read(min(65536, resta))
                if not trozo:
                    break
                self.wfile.write(trozo)
                resta -= len(trozo)


class Servidor(ThreadingHTTPServer):
    daemon_threads = True
    # En Mac y Linux se puede reusar el puerto al reiniciar; en Windows no (ya lo maneja servidor.ps1)
    allow_reuse_address = SISTEMA != 'Windows'


def ya_hay_lumbrera():
    try:
        with urllib.request.urlopen('http://127.0.0.1:%d/__ping' % PUERTO, timeout=2) as r:
            return r.read().decode('utf-8', 'replace') == 'lumbrera'
    except Exception:
        return False


def main():
    try:
        srv = Servidor(('0.0.0.0', PUERTO), Manejador)       # 0.0.0.0: el celular de la misma WiFi también llega
    except OSError:
        if ya_hay_lumbrera():                                  # ya hay un Lumbrera abierto: solo se abre la ventana
            abrir_navegador()
            return 0
        try:
            srv = Servidor(('127.0.0.1', PUERTO), Manejador)   # al menos en esta compu
        except OSError:
            abrir_navegador()
            return 2
    abrir_navegador()
    threading.Thread(target=vigilar, args=(srv,), daemon=True).start()
    try:
        srv.serve_forever()
    finally:
        srv.server_close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
