/* Lumbrera — programa de proyección para la iglesia.
   Se abre con "Abrir Lumbrera.bat" (servidor local para YouTube) o directamente con Lumbrera.html. */
(function () {
'use strict';

const D = window.LUMBRERA_DATOS;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ENSERVIDOR = location.protocol.startsWith('http');

/* ---------- almacenamiento ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('lum.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('lum.' + k, JSON.stringify(v)); } catch (e) { aviso('No se pudo guardar (almacenamiento lleno o bloqueado).'); } }
};
const idb = {
  _db: null,
  abrir() {
    if (!this._db) this._db = new Promise((res, rej) => {
      const r = indexedDB.open('lumbrera', 3);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('fondos')) db.createObjectStore('fondos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('cantos')) db.createObjectStore('cantos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('trad')) db.createObjectStore('trad', { keyPath: 'k' });
        if (!db.objectStoreNames.contains('biblias')) db.createObjectStore('biblias', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('medios')) db.createObjectStore('medios', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return this._db;
  },
  async op(almacen, modo, fn) {
    const db = await this.abrir();
    return new Promise((res, rej) => { const t = db.transaction(almacen, modo); const q = fn(t.objectStore(almacen)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  },
  todos(a) { return this.op(a, 'readonly', s => s.getAll()); },
  poner(a, o) { return this.op(a, 'readwrite', s => s.put(o)); },
  ponerVarios(a, l) { return this.op(a, 'readwrite', s => { l.forEach(o => s.put(o)); }); },
  quitar(a, id) { return this.op(a, 'readwrite', s => s.delete(id)); },
  vaciar(a) { return this.op(a, 'readwrite', s => s.clear()); }
};

/* ---------- configuración ---------- */
// Tipos de letra: los "incluidos" funcionan en cualquier compu (vienen en la carpeta fuentes);
// los "de Windows" ya vienen instalados en Windows 10 y 11.
const FUENTES_INCLUIDAS = ['Quicksand', 'Poppins', 'Inter', 'Lato', 'Roboto', 'Dosis', 'Raleway', 'Carlito', 'Heros', 'Adventor', 'Atami', 'Lora', 'Pagella', 'Termes', 'Bonum', 'Caladea', 'Oregano', 'Kaushan Script', 'Tangerine', 'Chorus'];
const FUENTES_WINDOWS = ['Arial', 'Arial Black', 'Bahnschrift', 'Calibri', 'Cambria', 'Candara', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Franklin Gothic Medium', 'Gabriola', 'Georgia', 'Impact', 'Ink Free', 'Lucida Sans Unicode', 'Palatino Linotype', 'Segoe Print', 'Segoe Script', 'Segoe UI', 'Segoe UI Black', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
const ESTILO_DEF = {
  fuente: 'Quicksand', tam: 11, auto: false, color: '#ffffff', negrita: true, cursiva: false, mayus: false,
  alinear: 'center', vert: 'center', interlineado: 1.18, espaciado: 0,
  sombra: 0.8, contorno: 0, contornoColor: '#000000', caja: false, cajaColor: '#000000', cajaOpacidad: 0.55,
  refTam: 4.5, refColor: '', refPos: 'abajo-der', tituloTam: 50
};
const CFG_DEF = {
  estilos: {
    biblia: Object.assign({}, ESTILO_DEF, { tam: 9.5, auto: true, interlineado: 1.25 }),
    canto: Object.assign({}, ESTILO_DEF, { tam: 11, auto: true }),
    texto: Object.assign({}, ESTILO_DEF, { tam: 12 })
  },
  margen: 5, zonaSegura: 0, oscuro: 0.3, ref: true, version: true, transicion: true, clic: true, colorFondo: true,
  fondo: { tipo: 'video', valor: 'fondos/videos/bokeh-azul.mp4', nombre: 'Bokeh azul' },
  bibVersion: 0, volumen: 1, ytKey: '', bibParalela: '', remotoActivo: false, remotoPin: '',
  logo: { src: 'iglesia/logo.jpg', pos: 'arriba-der', tam: 13, opacidad: 0.92, redondo: true, sombra: true, ocultarVideo: true, siempre: false },
  bienvenida: { modo: 'imagen', src: 'iglesia/bienvenida.jpg', titulo: 'Bienvenidos', texto: 'Iglesia Alianza de Vida\nSirviendo unos a otros en amor', logo: true },
  avisos: { modo: 'pantalla', lista: ['Por favor, silencie su celular', 'Bienvenidos a los visitantes', 'Los niños pasan a su clase', 'Oremos', 'Pónganse de pie para la lectura de la Palabra'] },
  franja: { fuente: 'Poppins', tam: 4.2, fondo: '#0b1a33', opacidad: 0.9, acento: '#f2b84b', texto: '#ffffff', pos: 'izq', altura: 9, segundos: 0 },
  responsiva: { etqL: 'Líder', etqT: 'Todos', colorL: '#ffffff', colorT: '#ffe14d' },
  ofrenda: { titulo: 'Diezmos y ofrendas', cita: '2 Corintios 9:7', datos: '', qr: '' },
  oracion: { modo: 'lista', lista: [] }, cumple: { lista: [] },
  idiomas: { lista: [{ c: 'en', col: '#bfe3ff', bib: '' }, { c: 'fr', col: '#ffe9a8', bib: '' }], modo: 'bloques', tam: 85, colorPar: '#c9f2c7', correo: '', versiculos: false },
  pixabayKey: '',
  afin: { entrada: '', salida: '', canal: 0, tono: -1, escala: 'mayor', fuerza: 'normal', corregir: true, volumen: 1, auto: false },
  cinVel: 5, cinColor: '#b3261e', cinTam: 5, cinAlto: 1.75, cinTextoColor: '#ffffff', cinFuente: 'Poppins', cinNegrita: true,
  cinOpacidad: 1, cinPos: 'abajo', cinSep: '✦', cinEtiqueta: 'ANUNCIOS', cinEtqColor: '#f2b84b'
};
function cargarCfg() {
  const g = store.get('cfg', {});
  const c = Object.assign({}, CFG_DEF, g);
  if (!g.estilos) {   // versión anterior: un solo estilo para todo
    const viejo = {};
    ['fuente', 'tam', 'color', 'alinear', 'vert', 'negrita', 'mayus'].forEach(k => { if (g[k] !== undefined) viejo[k] = g[k]; });
    if (g.sombra !== undefined) viejo.sombra = g.sombra ? 0.8 : 0;
    c.estilos = {};
    for (const t of ['biblia', 'canto', 'texto']) c.estilos[t] = Object.assign({}, CFG_DEF.estilos[t], viejo);
  } else {
    c.estilos = {};
    for (const t of ['biblia', 'canto', 'texto']) c.estilos[t] = Object.assign({}, CFG_DEF.estilos[t], g.estilos[t] || {});
  }
  for (const k of ['logo', 'bienvenida', 'avisos', 'franja', 'responsiva', 'ofrenda', 'oracion', 'cumple', 'idiomas', 'afin']) c[k] = Object.assign({}, CFG_DEF[k], g[k] || {});
  if (g.idiomas && !g.idiomas.lista) {   // versión anterior: inglés y francés fijos
    c.idiomas.lista = [{ c: 'en', col: g.idiomas.colorEn || '#bfe3ff', bib: g.idiomas.bib_en || '' }, { c: 'fr', col: g.idiomas.colorFr || '#ffe9a8', bib: g.idiomas.bib_fr || '' }];
  }
  c.idiomas.lista = (c.idiomas.lista || []).map(l => Object.assign({}, l));
  return c;
}
let cfg = cargarCfg();
if (cfg.fondo && /pantano\.webm$/.test(cfg.fondo.valor || '')) cfg.fondo.valor = 'fondos/videos/pantano.mp4';
if (cfg.fondo && /^fondos\/img\//.test(cfg.fondo.valor || '')) cfg.fondo = Object.assign({}, CFG_DEF.fondo);   // esas imágenes ya no existen
if (cfg.liviano === undefined) {   // primera vez: se decide según la compu
  const nucleos = navigator.hardwareConcurrency || 4, memoria = navigator.deviceMemory || 4;
  cfg.liviano = nucleos <= 4 || memoria <= 4;
}
const guardarCfg = () => store.set('cfg', cfg);

/* ---------- estado en vivo ---------- */
let vivo = { tipo: 'vacio', texto: '', titulo: '', ref: '', etq: '' };
let negro = false;
let nav = { items: [], i: -1, origen: '', alMostrar: null };
const blobs = new Map();          // fondos propios {id -> {blob, tipo, nombre}}
let visores = [];                 // [{id, win, e, modo:'publico'|'escenario', pantalla}]
let monitor = null;               // escena del panel
let ytPausado = false;
let cinta = { activa: false, lineas: [] };   // cinta de anuncios

/* ================= ESCENA (monitor y proyector) ================= */
function crearEscena(cont, doc, esVisor) {
  const r = doc.createElement('div');
  r.className = 'escena';
  r.innerHTML = '<div class="capa-fondo"></div><div class="oscuro"></div><div class="img-capa oculto"></div><div class="caja"><img class="logo-centro" alt=""><div class="texto"></div><div class="ref-in"></div></div><img class="lado" alt=""><div class="ref"></div><div class="media oculto"></div><div class="franja"><div class="fr-in"><b class="fr-nom"></b><span class="fr-car"></span><span class="fr-tema"></span></div></div><div class="cinta oculto"><span></span><b class="cin-etq"></b></div><div class="subt oculto"></div><img class="logo-esq" alt=""><div class="negro"></div>';
  cont.innerHTML = '';
  cont.appendChild(r);
  const q = s => r.querySelector(s);
  return { doc, win: doc.defaultView, r, fondo: q('.capa-fondo'), oscuro: q('.oscuro'), imgCapa: q('.img-capa'), caja: q('.caja'), logoCentro: q('.logo-centro'), texto: q('.texto'), refIn: q('.ref-in'), lado: q('.lado'), ref: q('.ref'), media: q('.media'), franja: q('.franja'), cinta: q('.cinta'), cintaTxt: q('.cinta span'), cintaEtq: q('.cin-etq'), logoEsq: q('.logo-esq'), subt: q('.subt'), cintaKey: null, cintaAnim: null, esVisor, fondoKey: null, fondoUrl: null, mediaKey: null, contKey: null, token: 0, video: null };
}

function fondoActual() { return cfg.fondo || CFG_DEF.fondo; }

function pintarFondo(e) {
  const f = fondoActual();
  const key = f.tipo + '|' + f.valor;
  if (e.fondoKey === key) return;
  e.fondoKey = key;
  if (e.fondoUrl) { try { e.win.URL.revokeObjectURL(e.fondoUrl); } catch (x) {} e.fondoUrl = null; }
  e.fondo.innerHTML = '';
  e.fondo.style.background = '#000';
  let tipo = f.tipo, src = f.valor;
  if (tipo === 'propio') {
    const b = blobs.get(f.valor);
    if (!b) return;
    src = e.fondoUrl = e.win.URL.createObjectURL(b.blob);
    tipo = b.tipo;
  }
  if (tipo === 'color' || tipo === 'gradiente') e.fondo.style.background = src;
  else if (tipo === 'imagen') e.fondo.style.background = '#000 url("' + src + '") center/cover no-repeat';
  else if (tipo === 'video') {
    const fijo = cfg.liviano && !e.esVisor;     // modo liviano: la compu muestra una foto del video, solo la TV lo reproduce
    if (fijo && (f.poster || posterDe(f.valor))) e.fondo.style.background = '#000 url("' + (f.poster || posterDe(f.valor)) + '") center/cover no-repeat';
    else {
      const v = e.doc.createElement('video');
      v.muted = true; v.playsInline = true; v.src = src;
      if (fijo) { v.preload = 'metadata'; v.src = src + '#t=1'; }
      else { v.loop = true; v.autoplay = true; }
      e.fondo.appendChild(v);
      if (!fijo) v.play().catch(() => {});
    }
  }
  if (e === monitor) estudiarFondo();
}

function posterDe(valor) { const f = (D.fondos || []).find(x => x.valor === valor); return f && f.poster; }
// el video de fondo se pausa cuando no se ve (pantalla negra o un video encima): ahorra trabajo a la compu
function pausarFondos() {
  const tapado = negro || vivo.tipo === 'video' || vivo.tipo === 'youtube';
  for (const e of escenas().concat(muestra ? [muestra] : [])) {
    const v = e.fondo && e.fondo.querySelector('video'); if (!v || !v.loop) continue;
    const oculto = e === muestra ? !$('#tab-ajustes').classList.contains('activo') : tapado;
    if (oculto && !v.paused) v.pause(); else if (!oculto && v.paused) v.play().catch(() => {});
  }
}
function conSonido(e) { return e.esVisor && e === escenaPrincipal(); }

function pintarMedia(e) {
  const key = (vivo.tipo === 'video' || vivo.tipo === 'youtube') ? vivo.tipo + '|' + vivo.mediaId : '';
  if (e.mediaKey === key) return;
  e.mediaKey = key;
  if (e.video && e.video._url) { try { e.win.URL.revokeObjectURL(e.video._url); } catch (x) {} }
  e.media.innerHTML = ''; e.video = null;
  if (!key) { e.media.classList.add('oculto'); return; }
  e.media.classList.remove('oculto');
  if (vivo.tipo === 'video') {
    const v = e.doc.createElement('video');
    v._url = e.win.URL.createObjectURL(vivo.blob);
    v.src = v._url; v.playsInline = true;
    v.muted = !conSonido(e); v.volume = cfg.volumen;
    const otro = escenas().find(x => x !== e && x.video);
    if (otro) { v.currentTime = otro.video.currentTime; if (!otro.video.paused) v.autoplay = true; }
    else v.autoplay = true;
    e.media.appendChild(v); e.video = v;
    if (conSonido(e) && v.autoplay) {
      v.play().catch(() => {
        v.muted = true; v.play().catch(() => {});
        aviso('El navegador pidió permiso para el sonido: haga un clic en la pantalla de proyección y el video tendrá sonido.', 8000);
      });
    }
    v.addEventListener('timeupdate', () => { if (e === escenaPrincipal()) actualizarVidUI(); });
  } else {
    if (e.esVisor) {
      // igual que Proyektor: el video va dentro de una página real del programa (http://localhost:7788/app/yt.html)
      const src = ENSERVIDOR
        ? location.origin + '/app/yt.html?v=' + encodeURIComponent(vivo.mediaId) + (conSonido(e) ? '' : '&mute=1')
        : 'https://www.youtube.com/embed/' + esc(vivo.mediaId) + '?autoplay=1&rel=0&playsinline=1&enablejsapi=1' + (conSonido(e) ? '' : '&mute=1');
      e.media.innerHTML = '<iframe allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="' + esc(src) + '"></iframe>';
      const f = e.media.querySelector('iframe');
      if (!ENSERVIDOR) f.addEventListener('load', () => {
        const hola = () => { try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'lumbrera', channel: 'widget' }), '*'); } catch (x) {} };
        hola(); setTimeout(hola, 500); setTimeout(hola, 1500);
      });
    } else {
      e.media.innerHTML = '<div style="position:absolute;inset:0;background:#000 url(https://i.ytimg.com/vi/' + esc(vivo.mediaId) + '/hqdefault.jpg) center/cover;cursor:pointer" title="Clic: reproducir / pausar"></div><div class="yt-estado-mon" style="position:absolute;left:8px;bottom:8px;font:600 12px Lato;background:#000b;padding:3px 8px;border-radius:5px">▶ YouTube en la pantalla</div>';
      e.media.firstChild.addEventListener('click', () => alternarYt());
    }
  }
}

function contenido() {
  if (vivo.tipo === 'cuenta') {
    const rest = Math.max(0, Math.round((vivo.fin - Date.now()) / 1000));
    const mm = Math.floor(rest / 60), ss = rest % 60;
    return { texto: mm + ':' + String(ss).padStart(2, '0'), titulo: vivo.texto || '', ref: '', estilo: 'texto', cuenta: true };
  }
  if (vivo.tipo === 'texto') return { texto: vivo.texto, titulo: vivo.titulo, ref: vivo.ref, estilo: vivo.estilo || 'texto', cita: vivo.cita, color: vivo.color, logo: vivo.logo, lado: vivo.lado, alinear: vivo.alinear };
  return { texto: '', titulo: '', ref: '', estilo: 'texto' };
}

/* ---------- colores y contraste automático ---------- */
function hexRgb(h) { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgba(h, a) { const [r, g, b] = hexRgb(h); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }
function lumRgb(r, g, b) { return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }
function lumHex(h) { return lumRgb(...hexRgb(h)); }
const lumFondos = new Map();      // brillo promedio de cada fondo (0 = negro, 1 = blanco)
function claveFondo(f) { return f.tipo + '|' + f.valor; }
function lumFondoActual() {
  const f = fondoActual(); const k = claveFondo(f);
  if (lumFondos.has(k)) return lumFondos.get(k);
  if (f.tipo === 'color') { const l = lumHex(f.valor); lumFondos.set(k, l); return l; }
  if (f.tipo === 'gradiente') { const hs = f.valor.match(/#[0-9a-f]{6}/gi) || []; const l = hs.length ? hs.reduce((s, h) => s + lumHex(h), 0) / hs.length : 0.1; lumFondos.set(k, l); return l; }
  if (f.letra) return lumHex(f.letra) < 0.5 ? 0.85 : 0.15;
  return null;
}
function medirLuz(fuente, k) {   // mide el brillo de una imagen o un cuadro de video
  try {
    const c = document.createElement('canvas'); c.width = 32; c.height = 18;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(fuente, 0, 0, 32, 18);
    const d = x.getImageData(0, 0, 32, 18).data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += lumRgb(d[i], d[i + 1], d[i + 2]);
    const l = s / (d.length / 4);
    const antes = lumFondos.get(k);
    lumFondos.set(k, l);
    if (antes === undefined || Math.abs(antes - l) > 0.08) refrescarTodo();
  } catch (e) { /* abierto como archivo: el navegador no deja medir; se usa el color elegido */ }
}
function estudiarFondo() {
  const f = fondoActual(); const k = claveFondo(f);
  if (lumFondos.has(k) || f.tipo === 'color' || f.tipo === 'gradiente') return;
  let tipo = f.tipo, src = f.valor;
  if (tipo === 'propio') { const b = blobs.get(f.valor); if (!b) return; tipo = b.tipo; src = URL.createObjectURL(b.blob); }
  const poster = tipo === 'video' && (f.poster || posterDe(f.valor));
  if (poster) { tipo = 'imagen'; src = poster; }   // se mide la foto del video (mucho más liviano)
  if (tipo === 'imagen') { const im = new Image(); im.onload = () => medirLuz(im, k); im.src = src; }
  else if (tipo === 'video') { const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = src; v.addEventListener('loadeddata', () => { v.currentTime = Math.min(1, (v.duration || 2) / 2); }); v.addEventListener('seeked', () => medirLuz(v, k), { once: true }); }
}
// color final del texto: si la letra casi no se ve sobre el fondo, se cambia sola
function colorFinal(est) {
  let c = est.color;
  if (!cfg.colorFondo) return { color: c, auto: false };
  const f = fondoActual();
  if (f.letra && lumHex(c) > 0.5) return { color: f.letra, auto: true };
  const lb = lumFondoActual(); if (lb == null) return { color: c, auto: false };
  const lt = lumHex(c);
  if (lb > 0.6 && lt > 0.5) return { color: '#151515', auto: true };
  if (lb < 0.35 && lt < 0.3) return { color: '#ffffff', auto: true };
  return { color: c, auto: false };
}

/* ---------- dibujar el texto ---------- */
function zona(e, H) { return (e.esMuestra || e.esVisor || e === monitor) ? cfg.zonaSegura * H / 100 : 0; }
function pintarContenido(e, animar, c, cin) {
  c = c || contenido(); cin = cin || cinta;
  const H = e.r.clientHeight || 1;
  const est = cfg.estilos[c.estilo] || cfg.estilos.texto;
  const hayTexto = !!(c.texto || c.titulo);
  e.r.classList.toggle('en-negro', !e.esMuestra && negro);
  let { color, auto } = colorFinal(est);
  if (c.color) { color = c.color; auto = false; }
  const fondoClaro = lumHex(color) < 0.4;
  e.oscuro.style.opacity = hayTexto ? (fondoClaro ? cfg.oscuro * 0.15 : cfg.oscuro) : 0;
  const z = zona(e, H);
  const m = cfg.margen * H / 100 + z;
  const ver = est.vert;
  e.caja.style.justifyContent = ver;
  const t = e.texto;
  const fam = '"' + est.fuente + '", "Quicksand", sans-serif';
  t.style.fontFamily = fam;
  t.style.color = color;
  t.style.fontWeight = est.negrita ? 700 : 400;
  t.style.fontStyle = est.cursiva ? 'italic' : 'normal';
  t.style.textAlign = c.alinear || est.alinear;
  t.style.textTransform = est.mayus ? 'uppercase' : 'none';
  t.style.lineHeight = est.interlineado;
  t.style.letterSpacing = est.espaciado + 'em';
  const s = fondoClaro ? 0 : est.sombra;   // letra oscura: sin sombra (el halo blanco se veía como manchas grises)
  const sc = fondoClaro ? '255,255,255' : '0,0,0';
  t.style.textShadow = s > 0 ? '0 0.04em 0.12em rgba(' + sc + ',' + (0.9 * s).toFixed(2) + '), 0 0 0.5em rgba(' + sc + ',' + (0.5 * s).toFixed(2) + ')' : 'none';
  t.style.webkitTextStroke = est.contorno > 0 ? est.contorno + 'em ' + est.contornoColor : '0';
  t.style.paintOrder = 'stroke fill';
  const conCaja = hayTexto && (est.caja || ver === 'flex-end');
  if (conCaja) {
    t.style.background = rgba(est.cajaColor, est.caja ? est.cajaOpacidad : 0.55);
    t.style.padding = '0.25em 0.55em'; t.style.borderRadius = '0.18em';
    t.style.width = 'fit-content'; t.style.maxWidth = '100%';
    t.style.alignSelf = est.alinear === 'left' ? 'flex-start' : (est.alinear === 'right' ? 'flex-end' : 'center');
  } else { t.style.background = 'none'; t.style.padding = '0'; t.style.width = ''; t.style.alignSelf = ''; }
  // cita / título del canto
  const mostrarRef = cfg.ref && c.ref && hayTexto;
  const refColor = (auto || !est.refColor) ? color : est.refColor;
  const refPx = H * est.refTam / 100;
  const cinOn = cin.activa && cin.lineas && cin.lineas.length;
  const cintaAlto = cinOn ? altoCinta(H) : 0;
  const cinAbajo = cfg.cinPos !== 'arriba';
  const bajoTexto = est.refPos === 'bajo-texto';
  for (const el of [e.ref, e.refIn]) {
    el.style.fontFamily = fam; el.style.color = refColor; el.style.fontSize = refPx + 'px';
    el.style.textShadow = s > 0 ? '0 0.05em 0.15em rgba(' + sc + ',' + (0.8 * s).toFixed(2) + ')' : 'none';
    el.style.fontStyle = est.cursiva ? 'italic' : 'normal';
  }
  let refTxtFinal = refIdiomas(c);
  e.ref.textContent = (mostrarRef && !bajoTexto) ? refTxtFinal : '';
  e.refIn.textContent = (mostrarRef && bajoTexto) ? refTxtFinal : '';
  e.refIn.style.display = (mostrarRef && bajoTexto) ? 'block' : 'none';
  e.refIn.style.textAlign = est.alinear === 'justify' ? 'center' : est.alinear;
  const arriba = est.refPos.startsWith('arriba');
  const lado = est.refPos.split('-')[1] || 'der';
  e.ref.style.left = lado === 'izq' ? (m * 1.4) + 'px' : (lado === 'centro' ? '0' : 'auto');
  e.ref.style.right = lado === 'der' ? (m * 1.4) + 'px' : (lado === 'centro' ? '0' : 'auto');
  e.ref.style.textAlign = lado === 'centro' ? 'center' : 'left';
  const offArriba = m * 0.8 + (cinOn && !cinAbajo ? cintaAlto : 0);
  const offAbajo = m * 0.8 + (cinOn && cinAbajo ? cintaAlto : 0);
  if (arriba) { e.ref.style.top = offArriba + 'px'; e.ref.style.bottom = 'auto'; }
  else { e.ref.style.bottom = offAbajo + 'px'; e.ref.style.top = 'auto'; }
  const extra = (mostrarRef && !bajoTexto) ? refPx * 1.7 : 0;
  const padTop = m + (arriba ? extra : 0) + (cinOn && !cinAbajo ? cintaAlto : 0);
  const padBot = m + (!arriba ? extra : 0) + (cinOn && cinAbajo ? cintaAlto : 0);
  // logo grande arriba del texto (bienvenida) e imagen al costado (QR de la ofrenda)
  const conLogo = !!c.logo && hayTexto && !e.soloTrad;
  e.logoCentro.style.display = conLogo ? 'block' : 'none';
  if (conLogo) { const src = srcDe(e, cfg.logo.src); if (e.logoCentro.getAttribute('src') !== src) e.logoCentro.src = src; e.logoCentro.style.height = (H * 0.3) + 'px'; }
  const conLado = !!c.lado && hayTexto && !e.soloTrad;
  e.lado.style.display = conLado ? 'block' : 'none';
  const W = e.r.clientWidth || 1;
  let padDer = m * 1.4;
  if (conLado) { const src = srcDe(e, c.lado); if (e.lado.getAttribute('src') !== src) e.lado.src = src; e.lado.style.width = (W * 0.27) + 'px'; e.lado.style.right = (m * 1.4) + 'px'; padDer += W * 0.31; }
  e.caja.style.padding = padTop + 'px ' + padDer + 'px ' + padBot + 'px ' + (m * 1.4) + 'px';

  let partes = c.cuenta ? [{ texto: c.texto, lang: 'es' }] : partesDe(c);
  const cuerpo = partes.length > 1 ? htmlPartes(partes, color) : esc(partes[0] ? partes[0].texto : c.texto);
  const key = c.titulo + '\u0001' + (c.cuenta ? 'cuenta' : cuerpo);
  const html = (c.titulo ? '<span class="titulo" style="font-size:' + (est.tituloTam / 100) + 'em">' + esc(c.titulo) + '</span>' : '') + cuerpo;
  const tok = ++e.token;
  const hacer = () => { t.innerHTML = html; ajustar(e, est, c); t.style.opacity = 1; };
  if (animar && cfg.transicion && e.contKey !== null && e.contKey !== key) {
    t.classList.remove('sin-trans');
    t.style.opacity = 0;
    setTimeout(() => { if (tok === e.token) hacer(); }, 170);
  } else { t.classList.add('sin-trans'); hacer(); }
  e.contKey = key;
}

// busca el tamaño de letra más grande que entra en la pantalla (se adapta solo a cada TV)
function ajustarCaja(el, H, max, min) {
  if (!H || !el.textContent) return;
  min = min || H * 0.02;
  const cabe = sz => { el.style.fontSize = sz + 'px'; const tol = Math.max(2, sz * 0.15); return el.scrollHeight <= el.clientHeight + tol && el.scrollWidth <= el.clientWidth + 2; };
  if (cabe(max)) return;
  let lo = min, hi = max;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (cabe(mid)) lo = mid; else hi = mid; }
  el.style.fontSize = lo + 'px';
}
function ajustar(e, est, c) {
  const H = e.r.clientHeight;
  est = est || cfg.estilos[(c || contenido()).estilo] || cfg.estilos.texto;
  const cuenta = c ? c.cuenta : vivo.tipo === 'cuenta';
  const max = (est.auto ? H * 0.26 : est.tam / 100 * H) * (cuenta ? 1.8 : 1);
  const refH = (e.refIn.style.display === 'block' ? e.refIn.offsetHeight * 1.2 : 0) + (e.logoCentro.style.display === 'block' ? H * 0.33 : 0);
  e.texto.style.maxHeight = refH ? 'calc(100% - ' + refH + 'px)' : '100%';
  ajustarCaja(e.texto, H, max);
}

/* ---------- cinta de anuncios ---------- */
function altoCinta(H) { return H * cfg.cinTam / 100 * cfg.cinAlto; }
function textoDeCinta(cin) { return (cin.lineas || []).map(l => cin.muestra ? l : textoCintaIdiomas(l)).join('      ' + (cfg.cinSep || '•') + '      '); }
function pintarCinta(e, cin) {
  cin = cin || cinta;
  const H = e.r.clientHeight || 1, W = e.r.clientWidth || 1;
  const on = cin.activa && cin.lineas && cin.lineas.length;
  const txt = on ? textoDeCinta(cin) : '';
  const z = zona(e, H);
  const key = on ? [txt, cfg.cinVel, cfg.cinTam, cfg.cinAlto, cfg.cinColor, cfg.cinOpacidad, cfg.cinTextoColor, cfg.cinFuente, cfg.cinNegrita, cfg.cinPos, cfg.cinEtiqueta, cfg.cinEtqColor, cfg.zonaSegura, W, H].join('|') : '';
  if (e.cintaKey === key) return;
  e.cintaKey = key;
  if (e.cintaAnim) { try { e.cintaAnim.cancel(); } catch (x) {} e.cintaAnim = null; }
  if (!on) { e.cinta.classList.add('oculto'); return; }
  const cv = e.cinta;
  cv.classList.remove('oculto');
  const alto = altoCinta(H);
  cv.style.height = alto + 'px';
  cv.style.left = z + 'px'; cv.style.right = z + 'px';
  if (cfg.cinPos === 'arriba') { cv.style.top = z + 'px'; cv.style.bottom = 'auto'; }
  else { cv.style.bottom = z + 'px'; cv.style.top = 'auto'; }
  cv.style.background = rgba(cfg.cinColor, cfg.cinOpacidad);
  cv.style.borderTop = 'none'; cv.style.borderBottom = 'none';
  const fam = '"' + (cfg.cinFuente || 'Poppins') + '", "Quicksand", sans-serif';
  const fs = H * cfg.cinTam / 100;
  const s = e.cintaTxt;
  s.textContent = txt;
  s.style.fontSize = fs + 'px'; s.style.lineHeight = alto + 'px'; s.style.fontFamily = fam;
  s.style.color = cfg.cinTextoColor; s.style.fontWeight = cfg.cinNegrita ? 700 : 400;
  const et = e.cintaEtq;
  let etqW = 0;
  if (cfg.cinEtiqueta) {
    et.style.display = 'flex'; et.textContent = cfg.cinEtiqueta;
    et.style.background = cfg.cinEtqColor; et.style.color = lumHex(cfg.cinEtqColor) > 0.55 ? '#141414' : '#ffffff';
    et.style.fontFamily = fam; et.style.fontSize = (fs * 0.85) + 'px'; et.style.padding = '0 ' + (fs * 0.7) + 'px';
    etqW = et.offsetWidth;
  } else et.style.display = 'none';
  const ancho = W - 2 * z;
  const w = s.offsetWidth || ancho;
  const vel = H * 0.028 * cfg.cinVel;               // pixeles por segundo (proporcional a la pantalla)
  const dur = (ancho - etqW + w) / vel * 1000;
  e.cintaAnim = s.animate([{ transform: 'translateX(' + ancho + 'px)' }, { transform: 'translateX(' + (etqW - w) + 'px)' }], { duration: dur, iterations: Infinity });
}
function refrescarTodo() {
  for (const e of escenas()) { e.cintaKey = null; e.contKey = null; try { pintarContenido(e, false); pintarCinta(e); } catch (x) {} }
  for (const v of visoresVivos()) if (v.e && v.e.escenario) pintarEscenario(v.e);
  pintarMuestra();
}

/* ---------- monitor de escenario ---------- */
function crearEscenario(cont, doc) {
  const r = doc.createElement('div');
  r.className = 'escenario';
  r.innerHTML = '<div class="esc-cab"><span class="esc-ref"></span><span class="esc-reloj"></span></div><div class="esc-actual"><div></div></div><div class="esc-sig-et">SIGUIENTE</div><div class="esc-sig"><div></div></div>';
  cont.innerHTML = ''; cont.appendChild(r);
  return { doc, win: doc.defaultView, r, escenario: true, ref: $('.esc-ref', r), reloj: $('.esc-reloj', r), actual: $('.esc-actual>div', r), sig: $('.esc-sig>div', r) };
}
function pintarEscenario(e) {
  const H = e.r.clientHeight || 1;
  const c = contenido();
  let actual = c.texto || '';
  if (vivo.tipo === 'video') actual = '🎬 Video: ' + (vivo.nombre || '');
  if (vivo.tipo === 'youtube') actual = '▶ YouTube: ' + (vivo.nombre || '');
  if (vivo.tipo === 'vacio') actual = '— solo fondo —';
  const s = (vivo.tipo === 'texto' && nav.i >= 0) ? nav.items[nav.i + 1] : null;
  const sig = s ? s.texto : '';
  e.r.classList.toggle('en-negro', negro);
  e.ref.textContent = (negro ? '⬛ PANTALLA NEGRA · ' : '') + (vivo.etq || '') + (vivo.tono ? '   ·   Tono: ' + vivo.tono : '');
  e.actual.textContent = actual;
  e.sig.textContent = sig || '—';
  e.actual.style.maxHeight = '100%'; e.sig.style.maxHeight = '100%';
  ajustarCaja(e.actual, H, H * 0.1);
  ajustarCaja(e.sig, H, H * 0.06);
  relojEscenario(e);
}
function relojEscenario(e) { const d = new Date(); e.reloj.textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
setInterval(() => visoresVivos().forEach(v => { if (v.e && v.e.escenario) relojEscenario(v.e); }), 15000);

function visoresVivos() { visores = visores.filter(v => v.win && !v.win.closed); return visores; }
function escenas() { return [monitor].concat(visoresVivos().filter(v => (v.modo === 'publico' || v.modo === 'traduccion') && v.e && !v.e.escenario).map(v => v.e)); }
function visorTraduccion() { return visoresVivos().find(v => v.modo === 'traduccion' && v.e); }
function visorPrincipal() { return visoresVivos().find(v => v.modo === 'publico' && v.e && !v.e.escenario); }
function escenaPrincipal() { const v = visorPrincipal(); return v ? v.e : monitor; }

function pintar(animar = true) {
  for (const e of escenas()) {
    try { pintarFondo(e); pintarMedia(e); pintarImagen(e); pintarContenido(e, animar); pintarCinta(e); pintarCapas(e); pintarSub(e); } catch (err) { console.error(err); }
  }
  for (const v of visoresVivos()) if (v.e && v.e.escenario) { try { pintarEscenario(v.e); } catch (err) { console.error(err); } }
  pausarFondos();
  $('#vivoInfo').textContent = negro ? 'Pantalla negra' : (vivo.etq || '');
  $('#cNegro').classList.toggle('activo', negro);
}

/* ================= VENTANAS DE LAS TVs ================= */
let contVisor = 0;
function abrirVisor(opc = {}) {
  const bloqueado = () => { aviso('El navegador bloqueó la ventana. Permita las “ventanas emergentes” para Lumbrera (icono a la derecha de la barra de direcciones) y vuelva a intentar.', 8000); return null; };
  const p = opc.pantalla;
  const rasgos = p ? 'popup=yes,left=' + p.availLeft + ',top=' + p.availTop + ',width=' + p.availWidth + ',height=' + p.availHeight : 'popup=yes,width=1280,height=720';
  const nombre = opc.nombre || ('lumbrera_tv_' + (++contVisor) + '_' + Date.now());
  let w = window.open('', nombre, rasgos);
  if (!w) return bloqueado();
  let v;
  try { v = escribirVisor(w, opc.modo || 'publico'); }
  catch (err) { // ventana vieja de otra sesión: se cierra y se abre una nueva
    try { w.close(); } catch (x) {}
    w = window.open('', nombre + '_n', rasgos); if (!w) return bloqueado();
    v = escribirVisor(w, opc.modo || 'publico');
  }
  if (p) { v.pantalla = claveP(p); try { w.moveTo(p.availLeft, p.availTop); w.resizeTo(p.availWidth, p.availHeight); } catch (x) {} }
  estadoVisor();
  return v;
}
function claveP(s) { return s.left + ',' + s.top; }

// Copia los estilos de esta página para escribirlos dentro de la ventana de la TV (más confiable que volver a cargarlos)
let cssCache = null;
function cssEnLinea() {
  if (cssCache !== null) return cssCache;
  try {
    let out = '';
    for (const sh of document.styleSheets) {
      const href = sh.href || location.href;
      for (const r of sh.cssRules) out += r.cssText.replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => /^(data:|blob:|https?:|file:)/.test(u) ? m : 'url("' + new URL(u, href).href + '")') + '\n';
    }
    cssCache = out;
  } catch (e) { cssCache = ''; }   // abierto como archivo: el navegador no deja leer los estilos
  return cssCache;
}
function escribirVisor(w, modo) {
  const tituloV = modo === 'traduccion' ? 'Lumbrera — Pantalla de traducción' : 'Lumbrera — Pantalla de proyección';
  const base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  const css = cssEnLinea();
  const d = w.document;
  d.open();
  d.write('<!doctype html><html lang="es"><head><meta charset="utf-8"><title>' + tituloV + '</title><base href="' + esc(base) + '">' +
    (css ? '<style>' + css.replace(/<\/style/gi, '') + '</style>' : '<link rel="stylesheet" href="fuentes/fuentes.css"><link rel="stylesheet" href="app/estilo.css">') +
    '<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}body.quieto{cursor:none}#tip{position:fixed;left:50%;top:18px;transform:translateX(-50%);font:600 15px Lato,sans-serif;color:#fff;background:#000c;border:1px solid #fff3;padding:8px 16px;border-radius:10px;z-index:9;transition:opacity .5s}</style>' +
    '</head><body><div id="raiz" style="position:fixed;inset:0"></div><div id="tip">' + (modo === 'traduccion' ? 'PANTALLA DE TRADUCCIÓN · ' : '') + 'Arrastre esta ventana a la pantalla que corresponde · Doble clic = pantalla completa</div></body></html>');
  d.close();
  const v = { id: Date.now() + Math.random(), win: w, modo, e: null, pantalla: '' };
  montarEscenaVisor(v);
  visores.push(v);
  let quieto;
  const mover = () => { d.body.classList.remove('quieto'); clearTimeout(quieto); quieto = setTimeout(() => d.body.classList.add('quieto'), 2500); };
  d.addEventListener('mousemove', mover); mover();
  setTimeout(() => { const tip = d.getElementById('tip'); if (tip) tip.style.opacity = 0; }, 12000);
  d.addEventListener('fullscreenchange', () => { const tip = d.getElementById('tip'); if (tip) tip.style.opacity = 0; });
  // mensajes del reproductor de YouTube (estado: reproduciendo, en pausa, terminado)
  w.addEventListener('message', ev => {
    let d2;
    if (ev.data && ev.data.lumYt && (!ENSERVIDOR || ev.origin === location.origin)) d2 = ev.data.d;   // viene de app/yt.html
    else {
      if (!/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(ev.origin || '')) return;
      try { d2 = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch (x) { return; }
    }
    if (d2 && d2.event === 'onError' && v.e === escenaPrincipal()) { errorYt(d2.info); return; }
    let st = null;
    if (d2 && d2.event === 'onStateChange') st = d2.info;
    else if (d2 && d2.event === 'infoDelivery' && d2.info && typeof d2.info.playerState === 'number') st = d2.info.playerState;
    if (st !== null && v.e === escenaPrincipal()) estadoYt(st);
    if (d2 && d2.event === 'infoDelivery' && d2.info && v.e === escenaPrincipal() && vivo.tipo === 'youtube') {
      if (typeof d2.info.currentTime === 'number') ytPos.t = d2.info.currentTime;
      if (typeof d2.info.duration === 'number' && d2.info.duration > 0) ytPos.d = d2.info.duration;
      actualizarVidUI();
    }
  });
  d.addEventListener('dblclick', () => { if (d.fullscreenElement) d.exitFullscreen(); else d.documentElement.requestFullscreen().catch(() => {}); });
  d.addEventListener('keydown', ev => teclas(ev, true));
  d.addEventListener('click', () => { if (v.e && v.e.video && v.e.video.muted && conSonido(v.e)) { v.e.video.muted = false; v.e.video.volume = cfg.volumen; aviso('Sonido activado.'); } });
  w.addEventListener('resize', () => { if (!v.e) return; if (v.e.escenario) pintarEscenario(v.e); else { v.e.contKey = null; pintarContenido(v.e, false); pintarCinta(v.e); } adaptarMonitor(); pintarMuestra(); });
  const listo = () => { if (!v.e || v.win.closed) return; if (!v.e.escenario) { v.e.fondoKey = null; v.e.mediaKey = null; v.e.contKey = null; } pintar(false); };
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => setTimeout(listo, 50));
  setTimeout(listo, 400);
  return v;
}
function montarEscenaVisor(v) {
  const raiz = v.win.document.getElementById('raiz');
  v.e = v.modo === 'escenario' ? crearEscenario(raiz, v.win.document) : crearEscena(raiz, v.win.document, true);
  if (v.modo === 'traduccion') { v.e.soloTrad = true; v.e.r.classList.add('solo-trad'); }
  pintar(false);
}

async function pantallasExtra() {
  if (!('getScreenDetails' in window)) return null;
  try { const sd = await window.getScreenDetails(); return { todas: sd.screens, otras: sd.screens.filter(s => s !== sd.currentScreen), actual: sd.currentScreen }; }
  catch (e) { return null; }
}

async function abrirEnTodas() {
  const info = await pantallasExtra();
  if (!info) {
    if (!visoresVivos().length) abrirVisor();
    aviso('Arrastre la ventana a la TV y haga doble clic sobre ella. Para la segunda TV toque “+ Ventana” y haga lo mismo. (Si el navegador pregunta por “administrar ventanas en todas las pantallas”, acepte para que esto sea automático.)', 11000);
    return;
  }
  if (!info.otras.length) {
    if (!visoresVivos().length) abrirVisor();
    aviso('Windows detecta una sola pantalla. Si las TVs están conectadas, presione Windows + P y elija “Extender”. (Si usa un divisor HDMI, las 2 TVs cuentan como una sola: está bien así.)', 11000);
    return;
  }
  let abiertas = 0, faltan = 0;
  for (const s of info.otras) {
    const ya = visoresVivos().find(v => v.pantalla === claveP(s));
    if (ya) { try { ya.win.moveTo(s.availLeft, s.availTop); ya.win.resizeTo(s.availWidth, s.availHeight); } catch (x) {} continue; }
    const libre = visoresVivos().find(v => !v.pantalla);
    if (libre) { libre.pantalla = claveP(s); try { libre.win.moveTo(s.availLeft, s.availTop); libre.win.resizeTo(s.availWidth, s.availHeight); } catch (x) {} continue; }
    const v = abrirVisor({ pantalla: s });
    if (v) abiertas++; else { faltan++; break; }
  }
  estadoVisor();
  const n = visoresVivos().length;
  if (faltan) aviso('Se abrió ' + n + ' de ' + info.otras.length + ' ventanas. Toque “Abrir en las TVs” otra vez para abrir la siguiente.', 9000);
  else aviso('Listo: ' + n + (n === 1 ? ' TV' : ' TVs') + '. Haga doble clic en cada TV para pantalla completa.', 8000);
}

let firmaVisor = '';
function estadoVisor() {
  const n = visoresVivos().length;
  // solo toca la pantalla si algo cambió (más liviano)
  let tam = ''; const vp = visorPrincipal(); if (vp) { try { tam = vp.win.innerWidth + 'x' + vp.win.innerHeight; } catch (e) {} }
  const firma = n + '|' + !!vp + '|' + !!visorTraduccion() + '|' + tam;
  if (firma === firmaVisor) return;
  const cambioTrad = firmaVisor && firmaVisor.split('|')[2] !== String(!!visorTraduccion());
  firmaVisor = firma;
  if (cambioTrad) setTimeout(() => { refrescarTodo(); pintarSubTodo(); }, 50);   // se abrió o se cerró la pantalla de traducción
  const el = $('#estadoVisor');
  el.className = 'estado ' + (n ? 'on' : 'off');
  el.textContent = n ? 'Proyectando' : 'Pantalla cerrada';
  $('#btnAbrirVisor').textContent = visorPrincipal() ? 'Ver pantalla de proyección' : 'Pantalla de proyección';
  $('#btnTraduccion').classList.toggle('activo', !!visorTraduccion());
  $('#btnVersTrad').classList.toggle('activo', !!cfg.idiomas.versiculos);
  adaptarMonitor();
}
setInterval(estadoVisor, 1500);

function panelPantallas() {
  const l = visoresVivos();
  abrirModal('<h2>Pantallas</h2>' +
    '<p class="nota">Cada TV conectada por HDMI muestra una ventana de Lumbrera. Puede poner una TV para el público y otra como <b>monitor de escenario</b> (para los cantantes o el predicador: letra actual en grande, la siguiente estrofa y la hora, sin fondo).</p>' +
    (l.length ? l.map((v, i) => '<div class="pant" data-i="' + i + '"><b>Ventana ' + (i + 1) + '</b><select class="campo modo"><option value="publico"' + (v.modo === 'publico' ? ' selected' : '') + '>Público (con fondo)</option><option value="escenario"' + (v.modo === 'escenario' ? ' selected' : '') + '>Monitor de escenario</option></select><button class="btn ident-b">Identificar</button><button class="btn cerrar-b">Cerrar</button></div>').join('') : '<p>No hay ventanas abiertas.</p>') +
    '<div class="fila" style="justify-content:space-between;margin-top:16px"><div class="fila" style="margin:0"><button class="btn primario" id="pTodas">Abrir en las TVs</button><button class="btn" id="pOtra">+ Ventana</button></div><button class="btn" data-cerrar>Cerrar</button></div>' +
    '<p class="nota" style="margin-top:16px"><b>Consejo:</b> en Windows presione <b>Windows + P</b> → <b>Extender</b>. Luego en <b>Configuración → Pantalla</b> verá las pantallas numeradas (1 = la compu, 2 y 3 = las TVs). Si las 2 TVs deben mostrar siempre lo mismo, también puede usar un divisor HDMI (splitter) y Lumbrera las ve como una sola.</p>');
  $$('#modalCaja .pant').forEach(div => {
    const v = l[+div.dataset.i];
    $('.modo', div).addEventListener('change', ev => { v.modo = ev.target.value; montarEscenaVisor(v); });
    $('.ident-b', div).addEventListener('click', () => identificar());
    $('.cerrar-b', div).addEventListener('click', () => { try { v.win.close(); } catch (e) {} setTimeout(panelPantallas, 200); });
  });
  $('#pTodas').addEventListener('click', () => { abrirEnTodas().then(() => setTimeout(panelPantallas, 600)); });
  $('#pOtra').addEventListener('click', () => { abrirVisor(); setTimeout(panelPantallas, 300); });
}
function identificar() {
  visoresVivos().forEach((v, i) => {
    const d = v.win.document; const el = d.createElement('div'); el.className = 'ident'; el.textContent = i + 1; d.body.appendChild(el);
    setTimeout(() => el.remove(), 2500);
  });
}

/* ================= PROYECTAR / NAVEGAR ================= */
function proyectarTexto(texto, titulo, ref, etq, hist, estilo, extra) {
  pararCuenta();
  vivo = Object.assign({ tipo: 'texto', texto, titulo: titulo || '', ref: ref || '', etq: etq || '', estilo: estilo || 'texto' }, extra || {});
  if (hist && hist.tipo === 'canto') registrarCanto(hist.key, hist.etq);
  negro = false;
  pintar(true);
  if (hist) agregarHist(hist);
  actualizarSig();
  ocultarReproductor();
}

function fijarNav(items, origen, alMostrar) { nav = { items, i: -1, origen, alMostrar }; if (idiomasOn.length) setTimeout(() => prepararNav(0, origen === 'canto' ? 40 : 6), 60); }

function ir(i) {
  if (!nav.items.length) return;
  if (i < 0 || i >= nav.items.length) return;
  nav.i = i;
  const it = nav.items[i];
  if (it.youtube) proyectarYoutube(it.youtube.id, it.youtube.t);
  else if (it.imagen) proyectarImagen(it.imagen, it.etq, 'contain');
  else proyectarTexto(it.texto, it.titulo, it.ref, it.etq, it.hist, it.estilo, it.extra);
  if (nav.alMostrar) nav.alMostrar(i);
  actualizarSig();
  if (idiomasOn.length) setTimeout(() => prepararNav(i + 1, 3), 80);   // adelanta la traducción de lo que viene
}
function siguiente() {
  if (nav.i < nav.items.length - 1) ir(nav.i + 1);
  else if (nav.origen === 'biblia') bibSiguienteCap(1);
}
function anterior() {
  if (nav.i > 0) ir(nav.i - 1);
  else if (nav.origen === 'biblia' && nav.i === 0) bibSiguienteCap(-1);
}

function limpiar() { pararCuenta(); vivo = { tipo: 'vacio', texto: '', titulo: '', ref: '', etq: 'Solo fondo' }; negro = false; pintar(true); marcarVivo(); actualizarSig(); ocultarReproductor(); }
function alternarNegro() { negro = !negro; pintar(false); }

function marcarVivo() { $$('.verso.vivo,.diapo.vivo').forEach(x => x.classList.remove('vivo')); }

function actualizarSig() {
  const box = $('#sigBox');
  const enCurso = vivo.tipo === 'texto' || vivo.tipo === 'youtube';
  const sig = (enCurso && nav.i >= 0) ? nav.items[nav.i + 1] : null;
  if (sig) box.innerHTML = '<b>Siguiente</b>' + esc(sig.etqCorta || sig.texto).slice(0, 220);
  else if (enCurso && nav.origen === 'biblia' && nav.i >= 0) box.innerHTML = '<b>Siguiente</b>Pasa al próximo capítulo';
  else box.innerHTML = '<b>Siguiente</b>—';
  box.classList.toggle('vacio', !sig && !(enCurso && nav.origen === 'biblia' && nav.i >= 0));
  for (const v of visoresVivos()) if (v.e && v.e.escenario) pintarEscenario(v.e);
}

/* ---------- historial (solo versículos de la Biblia) ---------- */
let hist = store.get('hist', []).filter(h => h.tipo === 'biblia');
function agregarHist(h) {
  if (!h || h.tipo !== 'biblia') return;
  if (hist[0] && hist[0].etq === h.etq) return;
  hist = hist.filter(x => x.etq !== h.etq);
  h = Object.assign({}, h, { t: String((vivo && vivo.texto) || h.t || '').slice(0, 600) });   // guarda también el texto del versículo
  hist.unshift(h);
  hist = hist.slice(0, 80);
  store.set('hist', hist);
  pintarHist();
}
function pintarHist() {
  const el = $('#historial');
  if (!hist.length) { el.innerHTML = '<span class="nota" style="padding:6px 8px">Aquí aparecen los versículos que va proyectando.</span>'; return; }
  el.innerHTML = hist.map((h, i) => '<div data-i="' + i + '" title="' + esc(h.etq + (h.t ? ' — ' + h.t : '')) + '"><b>' + esc(h.etq) + '</b>' + (h.t ? '<span>' + esc(h.t) + '</span>' : '') + '</div>').join('');
}
$('#historial').addEventListener('click', ev => {
  const d = ev.target.closest('[data-i]'); if (!d) return;
  const h = hist[+d.dataset.i];
  activarTab('biblia'); bibIr(h.b, h.c, h.v, true);
});
$('#histBorrar').addEventListener('click', () => { hist = []; store.set('hist', hist); pintarHist(); });

/* ================= BIBLIA ================= */
let bib = D.biblias[cfg.bibVersion] || D.biblias[0];
let bibSel = { b: -1, c: -1 };
let bibUltima = null;                 // última cita elegida {b,c,v,h}
const bibNormCache = new Map();

function iniciarBiblia() {
  const sel = $('#bibVersion');
  sel.innerHTML = D.biblias.map((b, i) => '<option value="' + i + '">' + esc(b.id) + '</option>').join('');
  sel.value = D.biblias.indexOf(bib);
  sel.addEventListener('change', () => { cfg.bibVersion = +sel.value; bib = D.biblias[cfg.bibVersion]; guardarCfg(); pintarLibros(); if (bibSel.b >= 0) bibIr(bibSel.b, bibSel.c, -1); });
  if (D.biblias.length < 2) sel.style.display = 'none';
  pintarLibros();
}
function pintarLibros() {
  if (!bib) { $('#bibLibros').innerHTML = '<div class="vacio">No se encontró la Biblia (datos/biblia-rv1960.js).</div>'; return; }
  const btn = (n, i) => '<button data-b="' + i + '" title="' + esc(n) + '">' + esc(n) + '</button>';
  $('#bibLibros').innerHTML = '<h4>Antiguo Testamento</h4><div class="rejilla">' + bib.libros.slice(0, 39).map(btn).join('') +
    '</div><h4>Nuevo Testamento</h4><div class="rejilla">' + bib.libros.slice(39).map((n, i) => btn(n, i + 39)).join('') + '</div>';
}
$('#bibLibros').addEventListener('click', ev => { const b = ev.target.closest('[data-b]'); if (b) bibIr(+b.dataset.b, 0, -1); });
$('#bibCaps').addEventListener('click', ev => { const b = ev.target.closest('[data-c]'); if (b) bibIr(bibSel.b, +b.dataset.c, -1); });

function refTxt(b, c, v, h) { return bib.libros[b] + ' ' + (c + 1) + ':' + (v + 1) + (h > v ? '-' + (h + 1) : ''); }
function refConVersion(r) { return cfg.version ? r + '  ·  ' + bib.id : r; }
function itemVerso(b, c, v) {
  const r = refTxt(b, c, v), t = bib.texto[b][c][v];
  return { texto: t, titulo: '', ref: refConVersion(r), etq: r, etqCorta: r + ' — ' + t, hist: { tipo: 'biblia', etq: r, b, c, v }, estilo: 'biblia', extra: { cita: { b, c, v, h: -1 } } };
}

function bibIr(b, c, v, proyectar) {
  if (!bib || !bib.texto[b] || !bib.texto[b][c]) return;
  bibSel = { b, c };
  $$('#bibLibros button').forEach(x => x.classList.toggle('activo', +x.dataset.b === b));
  $('#bibTitulo').textContent = bib.libros[b] + ' ' + (c + 1);
  const ncap = bib.texto[b].length;
  $('#bibCaps').innerHTML = ncap > 1 ? Array.from({ length: ncap }, (_, i) => '<button data-c="' + i + '" class="' + (i === c ? 'activo' : '') + '">' + (i + 1) + '</button>').join('') : '';
  const versos = bib.texto[b][c];
  $('#bibVersos').innerHTML = versos.map((t, i) => '<div class="verso" data-v="' + i + '"><span class="num">' + (i + 1) + '</span><span>' + esc(t) + '</span></div>').join('');
  $('#bibVersos').scrollTop = 0;
  fijarNav(versos.map((t, i) => itemVerso(b, c, i)), 'biblia', i => {
    bibUltima = { b, c, v: i, h: -1 };
    marcarVivo();
    const el = $('#bibVersos .verso[data-v="' + i + '"]');
    if (el) { el.classList.add('vivo'); el.scrollIntoView({ block: 'nearest' }); }
  });
  if (v >= 0) {
    const el = $('#bibVersos .verso[data-v="' + v + '"]');
    if (el) el.scrollIntoView({ block: 'center' });
    if (proyectar) ir(v);
  }
}
function bibSiguienteCap(dir) {
  const { b, c } = bibSel; if (b < 0) return;
  let nb = b, nc = c + dir;
  if (nc >= bib.texto[b].length) { nb = b + 1; nc = 0; }
  if (nc < 0) { nb = b - 1; if (nb < 0) return; nc = bib.texto[nb].length - 1; }
  if (nb >= bib.texto.length) return;
  bibIr(nb, nc, -1);
  ir(dir > 0 ? 0 : nav.items.length - 1);
}
$('#bibVersos').addEventListener('click', ev => { const el = ev.target.closest('.verso'); if (el && cfg.clic) bibClicVerso(el); });
$('#bibVersos').addEventListener('dblclick', ev => { const el = ev.target.closest('.verso'); if (el && !cfg.clic) bibClicVerso(el); });
function bibClicVerso(el) { ir(el.dataset.r != null ? +el.dataset.r : +el.dataset.v); }

const ALIAS = { jn: 'juan', jua: 'juan', mt: 'mateo', mat: 'mateo', mr: 'marcos', mc: 'marcos', mar: 'marcos', lc: 'lucas', luc: 'lucas', jon: 'jonas', sal: 'salmos', sl: 'salmos', salmo: 'salmos', pr: 'proverbios', prov: 'proverbios', ap: 'apocalipsis', apoc: 'apocalipsis', gn: 'genesis', gen: 'genesis', ex: 'exodo', lv: 'levitico', nm: 'numeros', dt: 'deuteronomio', jos: 'josue', jue: 'jueces', jc: 'jueces', is: 'isaias', jr: 'jeremias', jer: 'jeremias', ez: 'ezequiel', dn: 'daniel', os: 'oseas', hch: 'hechos', hech: 'hechos', ro: 'romanos', rom: 'romanos', ga: 'galatas', gal: 'galatas', ef: 'efesios', fil: 'filipenses', flp: 'filipenses', col: 'colosenses', he: 'hebreos', heb: 'hebreos', stg: 'santiago', sant: 'santiago', tit: 'tito', flm: 'filemon', jud: 'judas', ec: 'eclesiastes', ecl: 'eclesiastes', cnt: 'cantares', cant: 'cantares', lm: 'lamentaciones', lam: 'lamentaciones', mi: 'miqueas', mal: 'malaquias', zac: 'zacarias', hab: 'habacuc', sof: 'sofonias', hag: 'hageo', abd: 'abdias', nah: 'nahum', est: 'ester', neh: 'nehemias', esd: 'esdras', rt: 'rut', co: 'corintios', cor: 'corintios', ts: 'tesalonicenses', tes: 'tesalonicenses', ti: 'timoteo', tim: 'timoteo', pe: 'pedro', ped: 'pedro', sa: 'samuel', sam: 'samuel', re: 'reyes', rey: 'reyes', cr: 'cronicas', cro: 'cronicas' };
function subseq(a, b) { let j = 0; for (const ch of b) if (ch === a[j]) j++; return j === a.length; }
function normLibro(q) {
  return norm(q).trim().replace(/\s+/g, ' ')
    .replace(/^(el\s+)?(santo\s+)?evangelio\s+(de|segun)\s+(san\s+)?/, '')
    .replace(/^(la\s+)?(carta|epistola)\s+(universal\s+)?(de|a|a\s+los|del\s+apostol)\s+(san\s+)?/, '')
    .replace(/^(el\s+)?cantar\s+de\s+los\s+cantares$/, 'cantares')
    .replace(/\s+de\s+los\s+apostoles$/, '').replace(/^lamentaciones\s+de\s+jeremias$/, 'lamentaciones').replace(/^apocalipsis\s+de\s+(san\s+)?juan$/, 'apocalipsis')
    .replace(/^(san|santo|el\s+libro\s+de|libro\s+de)\s+/, '')
    .replace(/^(primera|primer|1ra|1era|1ro|1a|1o|i)\s+(de\s+)?/, '1').replace(/^(segunda|segundo|2da|2do|2a|2o|ii)\s+(de\s+)?/, '2').replace(/^(tercera|tercer|3ra|3ro|3a|3o|iii)\s+(de\s+)?/, '3')
    .replace(/^([123])\s*de\s+/, '$1').replace(/[\s.]/g, '');
}
// Devuelve los libros que coinciden con lo escrito, el más probable primero.
function librosCoinciden(q, max) {
  q = normLibro(q);
  if (!q || !bib) return [];
  const m = q.match(/^([123])?(.*)$/);
  const num = m[1] || ''; const rest = m[2];
  const nombres = bib.libros.map(n => norm(n).replace(/\s/g, ''));
  const puntos = new Map();
  const dar = (i, p) => { if (!puntos.has(i) || puntos.get(i) > p) puntos.set(i, p); };
  nombres.forEach((n, i) => {
    const nNum = (n.match(/^[123]/) || [''])[0], nRest = n.replace(/^[123]/, '');
    if (!rest) { if (num && nNum === num) dar(i, 3); return; }
    if (n === num + rest) dar(i, 0);                                   // nombre exacto: "juan" -> Juan
    if (num) {
      if (nNum === num && nRest.startsWith(rest)) dar(i, 2);           // "1 co" -> 1 Corintios
    } else {
      if (!nNum && nRest.startsWith(rest)) dar(i, 2);                  // "gal" -> Gálatas
      else if (nNum && nRest.startsWith(rest)) dar(i, 4 + (+nNum) * 0.1); // "juan" también ofrece 1, 2, 3 Juan
    }
  });
  const al = ALIAS[rest];
  if (al) nombres.forEach((n, i) => { if (n === num + al || (!num && n.replace(/^[123]/, '') === al)) dar(i, n === num + al ? 1 : 4.5); });
  if (!puntos.size && rest.length >= 2) nombres.forEach((n, i) => { // tolera letras de menos: "flp" -> Filipenses
    const nNum = (n.match(/^[123]/) || [''])[0], nRest = n.replace(/^[123]/, '');
    if (nNum === num && nRest[0] === rest[0] && subseq(rest, nRest)) dar(i, 6 + nRest.length / 100);
  });
  if (!puntos.size && rest.length >= 3) nombres.forEach((n, i) => {
    const nNum = (n.match(/^[123]/) || [''])[0], nRest = n.replace(/^[123]/, '');
    if (num && nNum !== num) return;
    const d = distancia(rest, nRest.slice(0, Math.max(rest.length, Math.min(nRest.length, rest.length + 1))));
    const dTodo = distancia(rest, nRest);
    if (rest.length <= 4) {   // palabras cortas: solo letras cambiadas de lugar ("jaun" -> Juan), para no confundir "amor" con Amós
      if (rest.length === nRest.length && rest.split('').sort().join('') === nRest.split('').sort().join('')) dar(i, 8 + (nNum ? 0.5 : 0));
      return;
    }
    const lim = rest.length <= 7 ? 1 : 2;
    if (Math.min(d, dTodo) <= lim) dar(i, 8 + Math.min(d, dTodo) + (nNum ? 0.5 : 0));
  });
  return Array.from(puntos.entries()).sort((a, b) => a[1] - b[1] || a[0] - b[0]).slice(0, max || 66).map(x => x[0]);
}
function distancia(a, b) {   // cuántas letras hay que cambiar para pasar de una palabra a otra
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function buscarLibro(q) { const l = librosCoinciden(q, 1); return l.length ? l[0] : -1; }
function parsearCita(s) {
  const m = s.trim().match(/^((?:[123]\s*)?[^\d:]+?)\s*(\d+)(?:\s*[:.,]\s*(\d+)(?:\s*[-–]\s*(\d+))?|\s+(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/);
  if (!m) return null;
  const b = buscarLibro(m[1]); if (b < 0) return null;
  const c = +m[2] - 1; if (!bib.texto[b][c]) return null;
  const v = m[3] || m[5]; const h = m[4] || m[6];
  const nv = bib.texto[b][c].length;
  return { b, c, v: v ? Math.min(+v - 1, nv - 1) : -1, h: h ? Math.min(+h - 1, nv - 1) : -1 };
}
function normBiblia() {
  if (!bibNormCache.has(bib.id)) {
    const l = [];
    bib.texto.forEach((bk, b) => bk.forEach((ch, c) => ch.forEach((t, v) => l.push({ b, c, v, n: norm(t) }))));
    bibNormCache.set(bib.id, l);
  }
  return bibNormCache.get(bib.id);
}
function regexResaltar(palabras) {
  const mapa = { a: '[aáà]', e: '[eéè]', i: '[iíì]', o: '[oóò]', u: '[uúü]', n: '[nñ]' };
  const pats = palabras.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[aeioun]/g, ch => mapa[ch]));
  return new RegExp('(?<![\\p{L}\\d])(' + pats.join('|') + ')', 'giu');
}
function bibBuscarTexto(q) {
  const todas = norm(q).split(/\s+/).filter(Boolean);
  const VACIAS = new Set(['el', 'la', 'los', 'las', 'lo', 'de', 'del', 'y', 'e', 'a', 'al', 'en', 'que', 'es', 'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'un', 'una', 'se', 'no', 'por', 'con', 'para', 'me', 'te', 'le', 'les', 'nos', 'o', 'u']);
  let palabras = todas.filter(w => !VACIAS.has(w) && w.length > 1);
  if (!palabras.length) palabras = todas.filter(w => w.length > 0);
  if (!palabras.length) return;
  const esc2 = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // en la Reina Valera "el Señor" muchas veces está escrito "Jehová"
  const alt = w => (w === 'senor' || w === 'jehova') ? '(?:senor|jehova)' : esc2(w);
  const altLargo = w => (w === 'senor' || w === 'jehova') ? '(?:senor|jehova)' : (w.length >= 4 ? esc2(w) + '[a-z]*' : esc2(w));
  const B = '(?:^|[^a-z0-9])', F = '(?:$|[^a-z0-9])';
  const rxs = palabras.map(w => new RegExp(B + altLargo(w) + F));   // permite "amor" -> "amores", pero no "amorreo" si es corta
  const enteras = palabras.map(w => new RegExp(B + alt(w) + F));
  const sec = todas.slice(); while (sec.length > 1 && VACIAS.has(sec[0])) sec.shift(); while (sec.length > 1 && VACIAS.has(sec[sec.length - 1])) sec.pop();   // "el Señor es mi pastor" -> "Señor es mi pastor"
  const frase = sec.length > 1 ? new RegExp(B + sec.map(alt).join('[^a-z0-9]+') + F) : null;
  const exactos = [], otros = [], parecidos = [];
  for (const it of normBiblia()) {
    if (frase && frase.test(it.n)) { exactos.push(it); continue; }
    if (!rxs.every(r => r.test(it.n))) continue;
    if (enteras.every(r => r.test(it.n))) otros.push(it); else parecidos.push(it);
  }
  if (!frase) { exactos.push(...otros); otros.length = 0; }
  const res = [...exactos, ...otros, ...parecidos].slice(0, 400);
  bibSel = { b: -1, c: -1 };
  $$('#bibLibros button').forEach(x => x.classList.remove('activo'));
  $('#bibTitulo').textContent = res.length ? 'Búsqueda: “' + q + '”' : 'Sin resultados para “' + q + '”';
  $('#bibCaps').innerHTML = '';
  const rx = regexResaltar(palabras.concat(palabras.some(w => w === 'senor' || w === 'jehova') ? ['senor', 'jehova'] : []));
  const nEx = frase ? exactos.length : 0;
  const partes = [];
  if (frase && nEx) partes.push(nEx + ' con la frase exacta (arriba)');
  if (frase && otros.length) partes.push(otros.length + ' con las mismas palabras en otro orden');
  if (parecidos.length && (exactos.length + otros.length)) partes.push(parecidos.length + ' con palabras parecidas (al final)');
  $('#bibVersos').innerHTML = (partes.length > 1 ? '<div class="info">' + partes.join(' · ') + '</div>' : '') + (res.length >= 400 ? '<div class="info">Se muestran los primeros 400 resultados. Agregue más palabras para afinar.</div>' : (res.length ? '<div class="info">' + res.length + ' versículos encontrados</div>' : '<div class="info">Pruebe con otras palabras, o escriba una cita como “Juan 3:16”.</div>')) +
    res.map((it, i) => '<div class="verso" data-r="' + i + '"><span><span class="ref">' + esc(refTxt(it.b, it.c, it.v)) + '</span>' + esc(bib.texto[it.b][it.c][it.v]).replace(rx, '<mark>$1</mark>') + '</span></div>').join('');
  $('#bibVersos').scrollTop = 0;
  fijarNav(res.map(it => itemVerso(it.b, it.c, it.v)), 'busqueda', i => {
    bibUltima = { b: res[i].b, c: res[i].c, v: res[i].v, h: -1 };
    marcarVivo(); const el = $('#bibVersos .verso[data-r="' + i + '"]'); if (el) { el.classList.add('vivo'); el.scrollIntoView({ block: 'nearest' }); }
  });
}
/* ---------- buscador con sugerencias de libros ---------- */
let sugLista = [], sugSel = 0;
function soloLibro(q) { return /^\s*(?:[123]\s*)?[^\d:]+$/.test(q); }
function actualizarSugerencias() {
  const q = $('#bibRef').value;
  const box = $('#bibSug');
  sugLista = []; sugSel = 0;
  $$('#bibLibros button').forEach(x => x.classList.remove('coincide'));
  if (!q.trim() || !bib) { box.classList.add('oculto'); return; }
  if (soloLibro(q)) {
    const l = librosCoinciden(q, 8);
    l.forEach(i => { const b = $('#bibLibros button[data-b="' + i + '"]'); if (b) b.classList.add('coincide'); });
    sugLista = l.map(i => ({ b: i, html: '<b>' + esc(bib.libros[i]) + '</b><small>' + bib.texto[i].length + ' cap.</small>' }));
    if (!l.length) sugLista.push({ buscar: true, html: '🔎 No hay un libro con ese nombre · buscar la palabra “' + esc(q.trim()) + '” en la Biblia' });
  } else {
    const r = parsearCita(q);
    if (r) sugLista = [{ cita: r, html: '<b>' + esc(r.v >= 0 ? refTxt(r.b, r.c, r.v, r.h) : bib.libros[r.b] + ' ' + (r.c + 1)) + '</b><small>Enter para mostrar</small>' }];
    else sugLista = [{ buscar: true, html: '🔎 Buscar “' + esc(q.trim()) + '” en toda la Biblia' }];
  }
  if (!sugLista.length) { box.classList.add('oculto'); return; }
  box.innerHTML = sugLista.map((x, i) => '<div class="sug' + (i === 0 ? ' sel' : '') + '" data-i="' + i + '">' + x.html + '</div>').join('');
  box.classList.remove('oculto');
}
function marcarSug() { $$('#bibSug .sug').forEach((d, i) => d.classList.toggle('sel', i === sugSel)); }
function elegirSug(i) {
  const x = sugLista[i]; const inp = $('#bibRef');
  if (!x) return;
  if (x.b != null) {               // libro elegido: abre el cap. 1 y deja escribir el capítulo
    inp.value = bib.libros[x.b] + ' ';
    bibIr(x.b, 0, -1);
    actualizarSugerencias();
    $('#bibSug').classList.add('oculto');
    inp.focus();
  } else if (x.cita) {
    const r = x.cita;
    bibIr(r.b, r.c, r.v, r.v >= 0);
    $('#bibSug').classList.add('oculto');
    inp.select();
  } else if (x.buscar) {
    bibBuscarTexto(inp.value.trim());
    $('#bibSug').classList.add('oculto');
  }
}
$('#bibRef').addEventListener('input', actualizarSugerencias);
$('#bibRef').addEventListener('focus', () => { if ($('#bibRef').value.trim()) actualizarSugerencias(); });
$('#bibRef').addEventListener('blur', () => setTimeout(() => $('#bibSug').classList.add('oculto'), 150));
$('#bibSug').addEventListener('mousedown', ev => { const d = ev.target.closest('.sug'); if (!d) return; ev.preventDefault(); elegirSug(+d.dataset.i); });
$('#bibRef').addEventListener('keydown', ev => {
  const abierto = !$('#bibSug').classList.contains('oculto') && sugLista.length;
  if (abierto && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
    ev.preventDefault(); ev.stopPropagation();
    sugSel = (sugSel + (ev.key === 'ArrowDown' ? 1 : -1) + sugLista.length) % sugLista.length; marcarSug(); return;
  }
  if (ev.key === 'Tab' && abierto && sugLista[sugSel] && sugLista[sugSel].b != null) { ev.preventDefault(); elegirSug(sugSel); return; }
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  const q = ev.target.value.trim(); if (!q || !bib) return;
  const r = parsearCita(q);
  if (r) { $('#bibSug').classList.add('oculto'); bibIr(r.b, r.c, r.v, r.v >= 0); ev.target.select(); return; }
  if (soloLibro(q)) {
    const b = buscarLibro(q);
    if (b >= 0) { const sel = abierto && sugLista[sugSel]; elegirSug(sel && sel.b != null ? sugSel : 0); return; }
    if (q.trim().split(/\s+/).length < 2) { aviso('No encontré un libro llamado “' + q + '”. Revise cómo está escrito.', 5000); return; }
  }
  if (abierto) { elegirSug(sugSel); return; }
  bibBuscarTexto(q);
});

/* ================= CANTOS ================= */
let mis = [];                              // cantos propios (IndexedDB) [{id,t,l,k,orig,libro}]
let cantos = [];
let cantoActual = null;
async function cargarMis() {
  try {
    const viejos = store.get('mis', null);
    if (viejos && viejos.length) { await idb.ponerVarios('cantos', viejos); localStorage.removeItem('lum.mis'); }
    mis = (await idb.todos('cantos')) || [];
    mis.sort((a, b) => (b.fecha || 0) - (a.fecha || 0));
  } catch (e) { console.warn(e); mis = store.get('mis', []); }
}
async function guardarCanto(m) { try { await idb.poner('cantos', m); } catch (e) { aviso('No se pudo guardar el canto.'); } }
// La letra "normalizada" (para buscar por una línea) se calcula cuando hace falta, no al abrir: abre más rápido.
const CANTO = { get nl() { const v = norm(this.l).replace(/\s+/g, ' '); Object.defineProperty(this, 'nl', { value: v, writable: true, configurable: true }); return v; } };
const nuevoCanto = o => Object.assign(Object.create(CANTO), o);
function prepararLetras() {   // en ratos libres, deja listas las letras para que la primera búsqueda sea instantánea
  let i = 0; const lista = cantos;
  const paso = dl => { while (i < lista.length && (!dl || dl.timeRemaining() > 2)) { void lista[i++].nl; if (!dl && i % 300 === 0) break; } if (i < lista.length && lista === cantos) espera(paso); };
  const espera = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 50);
  espera(paso);
}
function reconstruirCantos() {
  const reemplazados = new Set(mis.filter(m => m.orig).map(m => m.orig));
  cantos = [];
  mis.forEach(m => cantos.push(nuevoCanto({ key: 'm' + m.id, t: m.t, l: m.l, k: m.k, libro: m.libro || 'Mis cantos', propio: true, id: m.id, orig: m.orig })));
  (D.cancioneros || []).forEach((cb, li) => cb.cantos.forEach((s, i) => {
    const key = 'b' + li + '_' + i;
    if (!reemplazados.has(key)) cantos.push(nuevoCanto({ key, t: s.t, l: s.l, k: s.k, libro: cb.nombre }));
  }));
  cantos.forEach(s => { s.nt = norm(s.t); });
  cantosOrden = null;
  prepararLetras();
}
// orden alfabético calculado una sola vez (antes se recalculaba en cada apertura: era lo más lento al abrir Lumbrera)
let cantosOrden = null;
const COLADOR = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator('es', { numeric: true }) : null;
function ordenAlfabetico(base) {
  if (!cantosOrden) {
    const conClave = cantos.map(s => ({ s, c: s.nt.replace(/^[\d.\s]+/, '') }));
    conClave.sort((a, b) => COLADOR ? COLADOR.compare(a.c, b.c) : a.c.localeCompare(b.c));
    cantosOrden = conClave.map(x => x.s);
  }
  if (base === cantos) return cantosOrden;
  const en = new Set(base); return cantosOrden.filter(s => en.has(s));
}
function cantoPorKey(k) { return cantos.find(s => s.key === k) || cantos.find(s => s.orig === k); }
function pintarSelectorLibros() {
  const sel = $('#canLibro');
  const propios = Array.from(new Set(mis.map(m => m.libro || 'Mis cantos'))).filter(n => n !== 'Mis cantos').sort();
  const actual = sel.value || store.get('canLibro', '');
  sel.innerHTML = '<option value="">Todos los cancioneros (' + cantos.length + ')</option><option value="Mis cantos">★ Mis cantos</option>' +
    propios.map(n => '<option>' + esc(n) + '</option>').join('') + (D.cancioneros || []).map(c => '<option>' + esc(c.nombre) + '</option>').join('');
  sel.value = actual; if (sel.value !== actual) sel.value = '';
}
async function iniciarCantos() {
  await cargarMis();
  reconstruirCantos();
  pintarSelectorLibros();
  const sel = $('#canLibro');
  sel.addEventListener('change', () => { store.set('canLibro', sel.value); listarCantos(); });
  let tm; $('#canBuscar').addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(listarCantos, 120); });
  $('#canBuscar').addEventListener('keydown', ev => { if (ev.key === 'Enter') { const p = $('#canLista .can-item'); if (p) p.click(); } });
  if (document.body.classList.contains('tab-cantos')) listarCantos(); else cantosSinDibujar = true;   // más rápido al abrir
}
let cantosSinDibujar = false;
function listarCantos() {
  cantosSinDibujar = false;
  const q = norm($('#canBuscar').value.trim()).replace(/\s+/g, ' ');
  const lib = $('#canLibro').value;
  const base = lib ? cantos.filter(s => s.libro === lib) : cantos;
  let res;
  if (q) {
    const t = [], l = [];
    for (const s of base) { if (s.nt.includes(q)) t.push(s); else if (s.nl.includes(q)) l.push(s); }
    res = t.concat(l).map(s => ({ s, frag: !s.nt.includes(q) ? fragmento(s, q) : '' }));
  } else res = ordenAlfabetico(base).map(s => ({ s, frag: '' }));
  const el = $('#canLista');
  if (!res.length) { el.innerHTML = '<div class="vacio">' + (lib === 'Mis cantos' && !q ? 'Todavía no tiene cantos propios.<br>Use “+ Nuevo”, “Importar cantos” o edite uno existente.' : 'No se encontró ningún canto.<br><small>Puede agregarlo con “+ Nuevo” o “Importar cantos”.</small>') + '</div>'; return; }
  const max = 500;
  el.innerHTML = res.slice(0, max).map(({ s, frag }) => '<div class="can-item' + (cantoActual && cantoActual.key === s.key ? ' activo' : '') + '" data-k="' + s.key + '"><div style="min-width:0"><span class="t">' + esc(s.t) + '</span>' + (frag ? '<span class="frag">…' + esc(frag) + '…</span>' : '') + '</div><span class="l">' + esc(abrevLibro(s.libro)) + '</span></div>').join('') +
    (res.length > max ? '<div class="info nota" style="padding:8px">… y ' + (res.length - max) + ' más. Escriba para buscar.</div>' : '');
}
function abrevLibro(n) { return n === 'Mis cantos' ? '★ Míos' : n.replace(/^Himnario /, '').replace(/^Corario /, '').split(' ').slice(0, 2).join(' '); }
function fragmento(s, q) {
  const ln = s.l.split('\n').find(x => norm(x).replace(/\s+/g, ' ').includes(q.split(' ')[0])) || '';
  return ln.trim().slice(0, 70);
}
$('#canLista').addEventListener('click', ev => {
  const it = ev.target.closest('.can-item'); if (!it) return;
  const s = cantos.find(x => x.key === it.dataset.k); if (!s) return;
  abrirCanto(s);
  $$('#canLista .can-item').forEach(x => x.classList.toggle('activo', x === it));
});

function diapositivas(letra) {
  const estrofas = String(letra || '').replace(/\r/g, '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
  const out = [];
  for (const est of estrofas) {
    const lineas = est.split('\n').map(x => x.trim()).filter(Boolean);
    let etq = '';
    if (lineas.length > 1 && /^(?:[IVXL]+|\d+|coro|estribillo|puente|precoro|pre-coro|final|verso\s*\d*|estrofa\s*\d*)\s*[.:)]?$/i.test(lineas[0])) etq = lineas.shift().replace(/[.:)]$/, '');
    if (lineas.length > 8) {
      const mitad = Math.ceil(lineas.length / 2);
      out.push({ etq, texto: lineas.slice(0, mitad).join('\n') });
      out.push({ etq: etq ? etq + ' (b)' : '', texto: lineas.slice(mitad).join('\n') });
    } else out.push({ etq, texto: lineas.join('\n') });
  }
  return out;
}
function tituloLimpio(t) { return t.replace(/^\d+\s*[.)-]\s*/, ''); }
function itemsCanto(s) {
  const dd = diapositivas(s.l); const titulo = tituloLimpio(s.t);
  return { dd, items: dd.map((d, i) => ({ texto: d.texto, titulo: '', ref: titulo, etq: titulo + ' (' + (i + 1) + '/' + dd.length + ')', etqCorta: d.texto, hist: { tipo: 'canto', etq: titulo, key: s.key, i }, estilo: 'canto', extra: { tono: s.k } })) };
}
function htmlDiapos(dd) {
  return '<div class="diapos">' + dd.map((d, i) => '<div class="diapo" data-i="' + i + '"><span class="n">' + (d.etq ? esc(d.etq) : 'Estrofa ' + (i + 1)) + '</span>' + (i < 9 ? '<kbd>' + (i + 1) + '</kbd>' : '') + esc(d.texto) + '</div>').join('') + '</div>';
}
function alMostrarEn(cont) { return i => { marcarVivo(); const el = $('.diapo[data-i="' + i + '"]', cont); if (el) { el.classList.add('vivo'); el.scrollIntoView({ block: 'nearest' }); } }; }

function abrirCanto(s) {
  cantoActual = s;
  const { dd, items } = itemsCanto(s);
  const det = $('#canDetalle');
  det.innerHTML = '<div class="can-cab"><h2 title="' + esc(s.t) + '">' + esc(s.t) + '</h2>' + (s.k ? '<span class="etiqueta">Tono ' + esc(s.k) + '</span>' : '') +
    '<span class="etiqueta">' + esc(s.libro) + '</span><button class="btn" id="canEditar">Editar</button>' + (s.propio ? '<button class="btn peligro" id="canBorrar">Eliminar</button>' : '') + '</div>' + htmlDiapos(dd);
  fijarNav(items, 'canto', alMostrarEn(det));
  $('#canEditar').addEventListener('click', () => editarCanto(s));
  if (s.propio) $('#canBorrar').addEventListener('click', async () => {
    if (!confirmar('¿Eliminar “' + s.t + '”?' + (s.orig ? ' Volverá a aparecer la versión original del cancionero.' : ''))) return;
    mis = mis.filter(m => m.id !== s.id); try { await idb.quitar('cantos', s.id); } catch (e) {}
    reconstruirCantos(); pintarSelectorLibros(); listarCantos();
    det.innerHTML = '<div class="vacio">Canto eliminado.</div>'; cantoActual = null;
  });
}
$('#canDetalle').addEventListener('click', ev => { const d = ev.target.closest('.diapo'); if (d && cfg.clic) ir(+d.dataset.i); });
$('#canDetalle').addEventListener('dblclick', ev => { const d = ev.target.closest('.diapo'); if (d && !cfg.clic) ir(+d.dataset.i); });
$('#canNuevo').addEventListener('click', () => editarCanto(null));

function editarCanto(s) {
  abrirModal('<h2>' + (s ? 'Editar canto' : 'Nuevo canto') + '</h2>' +
    (s && !s.propio ? '<p class="nota">Se guardará como copia en “Mis cantos” y reemplazará a la original en la lista. El cancionero original no se modifica.</p>' : '') +
    '<label class="nota">Título</label><input id="edT" class="campo" value="' + esc(s ? s.t : '') + '">' +
    '<label class="nota">Tono (opcional)</label><input id="edK" class="campo" style="width:120px" value="' + esc(s ? s.k : '') + '">' +
    '<label class="nota">Letra — deje una <b>línea en blanco</b> entre estrofas: cada estrofa es una diapositiva</label><textarea id="edL" class="campo" rows="16">' + esc(s ? s.l : '') + '</textarea>' +
    '<div class="fila" style="justify-content:flex-end"><button class="btn" data-cerrar>Cancelar</button><button class="btn" id="edGuardar">Guardar</button><button class="btn enviar" id="edProyectar">▶ Guardar y proyectar</button></div>');
  $('#edT').focus();
  const guardar = async (proyectar) => {
    const t = $('#edT').value.trim(), l = $('#edL').value.replace(/\r/g, '').trim(), k = $('#edK').value.trim();
    if (!t || !l) { aviso('Escriba el título y la letra.'); return; }
    let m;
    if (s && s.propio) { m = mis.find(x => x.id === s.id); Object.assign(m, { t, l, k }); }
    else { m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t, l, k, orig: s ? s.key : undefined, libro: 'Mis cantos', fecha: Date.now() }; mis.unshift(m); }
    await guardarCanto(m);
    reconstruirCantos(); pintarSelectorLibros(); listarCantos(); cerrarModal();
    const nuevo = cantos.find(x => x.key === 'm' + m.id); if (nuevo) { abrirCanto(nuevo); if (proyectar) ir(0); }
    aviso(proyectar ? 'Canto guardado y en la pantalla.' : 'Canto guardado.');
  };
  $('#edGuardar').addEventListener('click', () => guardar(false));
  $('#edProyectar').addEventListener('click', () => guardar(true));
}

/* ---------- importar cantos ---------- */
function textoDeXml(el) { return el ? el.textContent.trim() : ''; }
function parsearOpenLyrics(doc) {
  const t = textoDeXml(doc.querySelector('properties > titles > title, titles title'));
  const versos = Array.from(doc.querySelectorAll('lyrics > verse, lyrics verse'));
  const orden = textoDeXml(doc.querySelector('verseOrder'));
  const bloques = {};
  versos.forEach(v => {
    const lines = Array.from(v.querySelectorAll('lines')).map(ln => {
      const c = ln.cloneNode(true);
      c.querySelectorAll('chord, comment').forEach(x => x.remove());
      c.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
      return c.textContent.split('\n').map(x => x.trim()).filter(Boolean).join('\n');
    }).join('\n');
    bloques[v.getAttribute('name') || ('v' + Object.keys(bloques).length)] = lines;
  });
  let partes = orden ? orden.split(/\s+/).map(n => bloques[n]).filter(Boolean) : Object.values(bloques);
  if (!partes.length) partes = Object.values(bloques);
  return t && partes.length ? [{ t, l: partes.join('\n\n') }] : [];
}
function parsearOpenSong(doc) {
  const t = textoDeXml(doc.querySelector('song > title'));
  const ly = textoDeXml(doc.querySelector('song > lyrics'));
  if (!t || !ly) return [];
  const estrofas = []; let actual = [];
  ly.split('\n').forEach(line => {
    if (/^\s*\[.*\]\s*$/.test(line)) { if (actual.length) estrofas.push(actual.join('\n')); actual = []; return; }
    if (/^[.;!]/.test(line)) return; // acordes y comentarios
    const x = line.replace(/^\s?/, '').replace(/\|/g, '').trim();
    if (x === '') { if (actual.length) estrofas.push(actual.join('\n')); actual = []; } else actual.push(x);
  });
  if (actual.length) estrofas.push(actual.join('\n'));
  return [{ t, l: estrofas.join('\n\n'), k: textoDeXml(doc.querySelector('song > key')) }];
}
function parsearProyektor(txt) {
  const cuerpo = txt.replace(/^\s*var\s+\w+\s*=\s*/, '').replace(/;\s*$/, '').replace(/,\s*([\]}])/g, '$1');
  const arr = JSON.parse(cuerpo);
  return arr.filter(Boolean).map(s => ({ t: String(s.ti || '').trim(), l: String(s.le || '').replace(/\r\n?/g, '\n').trim(), k: String(s.tono || '') })).filter(s => s.t && s.l);
}
function parsearFreeShow(obj) {
  const show = Array.isArray(obj) ? obj[1] : obj;
  if (!show || !show.slides) return [];
  const t = show.name || (show.meta && show.meta.title) || 'Sin título';
  const lay = show.layouts && Object.values(show.layouts)[0];
  const ids = lay && lay.slides ? lay.slides.map(s => s.id) : Object.keys(show.slides);
  const partes = ids.map(id => show.slides[id]).filter(Boolean).map(sl => (sl.items || []).map(it => (it.lines || []).map(ln => (ln.text || []).map(x => x.value || '').join('')).join('\n')).join('\n').trim()).filter(Boolean);
  return partes.length ? [{ t, l: partes.join('\n\n') }] : [];
}
function parsearPegado(txt) {
  txt = txt.replace(/\r/g, '').trim();
  if (!txt) return [];
  let bloques;
  if (/^#/m.test(txt)) bloques = txt.split(/^#\s*/m).filter(x => x.trim());
  else bloques = txt.split(/^\s*-{3,}\s*$/m).filter(x => x.trim());
  return bloques.map(b => { const ls = b.trim().split('\n'); return { t: ls[0].trim(), l: ls.slice(1).join('\n').trim() }; }).filter(s => s.t && s.l);
}
async function parsearArchivo(f) {
  const txt = await f.text();
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  const nombre = f.name.replace(/\.[^.]+$/, '');
  try {
    if (ext === 'js') return parsearProyektor(txt);
    if (ext === 'json' || ext === 'show') {
      const o = JSON.parse(txt);
      if (o.app === 'Lumbrera') return (o.mis || []).map(m => ({ t: m.t, l: m.l, k: m.k }));
      if (Array.isArray(o) && o[0] && (o[0].t || o[0].ti)) return o.map(s => ({ t: s.t || s.ti, l: s.l || s.le, k: s.k || s.tono || '' })).filter(s => s.t && s.l);
      return parsearFreeShow(o);
    }
    if (ext === 'xml' || ext === 'xhtml' || txt.trim().startsWith('<')) {
      const doc = new DOMParser().parseFromString(txt, 'application/xml');
      if (doc.querySelector('lyrics > verse, lyrics verse')) return parsearOpenLyrics(doc);
      if (doc.querySelector('song > lyrics')) return parsearOpenSong(doc);
      return [];
    }
    // texto plano: si contiene "#" o "---" son varios cantos; si no, uno con el nombre del archivo
    if (/^#/m.test(txt) || /^\s*-{3,}\s*$/m.test(txt)) return parsearPegado(txt);
    return [{ t: nombre, l: txt.replace(/\r/g, '').trim() }];
  } catch (e) { console.warn('No se pudo leer', f.name, e); return []; }
}
function abrirImportar() {
  abrirModal('<h2>Importar cantos</h2>' +
    '<p class="nota">Traiga cantos de otros programas o páginas. Se guardan en esta computadora dentro del cancionero que elija.</p>' +
    '<label class="nota">Cancionero donde guardarlos</label><input id="imLibro" class="campo" value="Importados" list="imLibros"><datalist id="imLibros">' + Array.from(new Set(mis.map(m => m.libro || 'Mis cantos'))).map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
    '<h3 style="margin:14px 0 6px">1. Desde archivos</h3>' +
    '<p class="nota">Acepta: <b>.txt</b> (uno por archivo, el nombre del archivo es el título), cancioneros de <b>Proyektor (.js)</b>, <b>OpenLP / OpenLyrics (.xml)</b>, <b>OpenSong</b>, <b>FreeShow (.show)</b> y copias de Lumbrera. Puede elegir muchos archivos a la vez.</p>' +
    '<label class="btn">Elegir archivos…<input id="imArchivos" type="file" multiple accept=".txt,.js,.json,.xml,.show,text/plain" hidden></label>' +
    '<h3 style="margin:18px 0 6px">2. Pegar texto</h3>' +
    '<p class="nota">Pegue uno o varios cantos. Ponga <b>#</b> antes de cada título y deje una línea en blanco entre estrofas.</p>' +
    '<textarea id="imTexto" class="campo" rows="9" placeholder="# Título del primer canto\nPrimera línea\nSegunda línea\n\nCoro línea uno\nCoro línea dos\n\n# Título del segundo canto\n…"></textarea>' +
    '<div class="fila" style="justify-content:space-between"><span id="imEstado" class="nota"></span><div class="fila" style="margin:0"><button class="btn" data-cerrar>Cerrar</button><button class="btn primario" id="imPegar">Importar texto pegado</button></div></div>');
  const guardarLote = async (lista) => {
    const libro = $('#imLibro').value.trim() || 'Importados';
    const existentes = new Set(cantos.map(s => norm(s.t).replace(/^[\d.\s]+/, '') + '|' + s.nl.slice(0, 60)));
    const nuevos = []; let rep = 0;
    lista.forEach((s, i) => {
      const k = norm(s.t).replace(/^[\d.\s]+/, '') + '|' + norm(s.l).replace(/\s+/g, ' ').slice(0, 60);
      if (existentes.has(k)) { rep++; return; } existentes.add(k);
      nuevos.push({ id: Date.now().toString(36) + i.toString(36) + Math.random().toString(36).slice(2, 5), t: s.t, l: s.l, k: s.k || '', libro, fecha: Date.now() - i });
    });
    if (nuevos.length) { try { await idb.ponerVarios('cantos', nuevos); } catch (e) { aviso('Error al guardar: ' + e); return; } mis = nuevos.concat(mis); reconstruirCantos(); pintarSelectorLibros(); listarCantos(); }
    $('#imEstado').textContent = nuevos.length + ' cantos importados' + (rep ? ' · ' + rep + ' ya existían' : '') + '.';
    aviso(nuevos.length + ' cantos importados en “' + libro + '”.');
  };
  $('#imArchivos').addEventListener('change', async ev => {
    const files = Array.from(ev.target.files || []); if (!files.length) return;
    $('#imEstado').textContent = 'Leyendo ' + files.length + ' archivos…';
    let todos = [];
    for (const f of files) todos = todos.concat(await parsearArchivo(f));
    if (!todos.length) { $('#imEstado').textContent = 'No se encontraron cantos en esos archivos.'; return; }
    await guardarLote(todos);
  });
  $('#imPegar').addEventListener('click', async () => {
    const l = parsearPegado($('#imTexto').value);
    if (!l.length) { aviso('No se encontró ningún canto. Recuerde poner # antes de cada título.'); return; }
    await guardarLote(l); $('#imTexto').value = '';
  });
}
$('#canImportar').addEventListener('click', abrirImportar);

/* ================= ANUNCIOS (cinta) / TEXTO / CUENTA ================= */
let anuncios = store.get('anuncios', []).map(a => typeof a === 'string' ? { t: a } : a);
const RAPIDOS = [['Bienvenidos', 'Bienvenidos a la casa de Dios'], ['Oración', 'Tiempo de oración'], ['Ofrenda', 'Diezmos y ofrendas'], ['Santa Cena', 'Santa Cena del Señor'], ['Lectura', 'Lectura bíblica'], ['Predicación', 'Predicación de la Palabra'], ['Despedida', 'Dios les bendiga\nLos esperamos pronto']];
function lineasCinta(t) { return String(t || '').split('\n').map(x => x.trim()).filter(Boolean); }
function mostrarCinta(t) {
  const l = lineasCinta(t);
  if (!l.length) { aviso('Escriba el anuncio.'); return; }
  cinta = { activa: true, lineas: l };
  pintar(false); refrescarTodo();
  $('#cinQuitar').classList.add('activo');
  if (!visoresVivos().length) aviso('La cinta ya corre en la vista “En vivo”. Abra la “Pantalla de proyección” para que se vea en las TVs.', 5000);
}
function quitarCinta() { cinta = { activa: false, lineas: [] }; refrescarTodo(); $('#cinQuitar').classList.remove('activo'); }
function refrescarCinta() { refrescarTodo(); }
function iniciarTexto() {
  // cinta
  const salida = () => { $('#cinVelV').textContent = cfg.cinVel; $('#cinTamV').textContent = cfg.cinTam; };
  $('#cinVel').value = cfg.cinVel; $('#cinTam').value = cfg.cinTam; $('#cinColor').value = cfg.cinColor; salida();
  $('#cinMas').addEventListener('click', () => { estTipo = 'cinta'; activarTab('ajustes'); pintarControlesEstilo(); });
  $('#cinVel').addEventListener('input', ev => { cfg.cinVel = +ev.target.value; guardarCfg(); salida(); refrescarCinta(); });
  $('#cinTam').addEventListener('input', ev => { cfg.cinTam = +ev.target.value; guardarCfg(); salida(); refrescarCinta(); });
  $('#cinColor').addEventListener('input', ev => { cfg.cinColor = ev.target.value; guardarCfg(); refrescarCinta(); });
  $('#cinMostrar').addEventListener('click', () => mostrarCinta($('#cinTexto').value));
  $('#cinQuitar').addEventListener('click', quitarCinta);
  $('#cinGuardar').addEventListener('click', () => {
    const t = $('#cinTexto').value.trim(); if (!t) { aviso('Escriba el anuncio.'); return; }
    t.split('\n').map(x => x.trim()).filter(Boolean).forEach(x => { if (!anuncios.some(a => a.t === x)) anuncios.unshift({ t: x }); });
    store.set('anuncios', anuncios); pintarAnuncios(); aviso('Anuncio guardado.');
  });
  $('#txtGuardados').addEventListener('click', ev => {
    const it = ev.target.closest('[data-i]'); if (!it) return;
    const i = +it.dataset.i;
    if (ev.target.closest('.x')) { anuncios.splice(i, 1); store.set('anuncios', anuncios); pintarAnuncios(); return; }
    if (ev.target.closest('input')) return;
    $('#cinTexto').value = anuncios[i].t; mostrarCinta(anuncios[i].t);
  });
  $('#cinVarios').addEventListener('click', () => {
    const marcados = $$('#txtGuardados input:checked').map(c => anuncios[+c.closest('[data-i]').dataset.i].t);
    if (!marcados.length) { aviso('Marque uno o más anuncios de la lista.'); return; }
    $('#cinTexto').value = marcados.join('\n'); mostrarCinta(marcados.join('\n'));
  });
  pintarAnuncios();
  // texto grande y rápidos
  $('#txtRapidos').innerHTML = RAPIDOS.map((r, i) => '<button class="btn" data-r="' + i + '">' + esc(r[0]) + '</button>').join('');
  $('#txtRapidos').addEventListener('click', ev => { const b = ev.target.closest('[data-r]'); if (!b) return; const r = RAPIDOS[+b.dataset.r]; fijarNav([], 'texto'); proyectarTexto(r[1], '', '', r[0]); });
  const enviarTexto = (silencio) => {
    const t = $('#txtCuerpo').value.trim(), ti = $('#txtTitulo').value.trim();
    if (!t && !ti) { if (!silencio) aviso('Escriba algún texto.'); return; }
    fijarNav([], 'texto'); proyectarTexto(t, ti, '', ti || t.split('\n')[0].slice(0, 40));
  };
  $('#txtProyectar').addEventListener('click', () => enviarTexto());
  let tmTxt;
  ['#txtCuerpo', '#txtTitulo'].forEach(id => $(id).addEventListener('input', () => { if ($('#txtVivo').checked) { clearTimeout(tmTxt); tmTxt = setTimeout(() => enviarTexto(true), 250); } }));
  $('#txtCuerpo').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.ctrlKey) { ev.preventDefault(); enviarTexto(); } });
  $('#cinTexto').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.ctrlKey) { ev.preventDefault(); mostrarCinta($('#cinTexto').value); } });
  // cuenta regresiva
  $('#crIniciar').addEventListener('click', () => {
    const min = Math.max(0.1, +$('#crMin').value || 5);
    pararCuenta();
    vivo = { tipo: 'cuenta', texto: $('#crTexto').value.trim(), fin: Date.now() + min * 60000, etq: 'Cuenta regresiva' };
    negro = false; fijarNav([], 'texto'); pintar(true); actualizarSig(); ocultarReproductor();
    cuentaTimer = setInterval(() => {
      if (vivo.tipo !== 'cuenta') return pararCuenta();
      for (const e of escenas()) pintarContenido(e, false);
      for (const v of visoresVivos()) if (v.e && v.e.escenario) pintarEscenario(v.e);
      if (vivo.fin <= Date.now()) pararCuenta();
    }, 1000);
  });
  $('#crParar').addEventListener('click', () => { if (vivo.tipo === 'cuenta') limpiar(); pararCuenta(); });
}
let cuentaTimer = null;
function pararCuenta() { if (cuentaTimer) { clearInterval(cuentaTimer); cuentaTimer = null; } }
function pintarAnuncios() {
  $('#txtGuardados').innerHTML = anuncios.length ? anuncios.map((a, i) => '<div class="it" data-i="' + i + '"><input type="checkbox" title="Marcar para pasar varios juntos"><span title="Poner en la cinta">' + esc((a.ti ? a.ti + ' — ' : '') + a.t.replace(/\n/g, ' ')) + '</span><button class="btn icono x" title="Borrar">×</button></div>').join('') : '<span class="nota">Aún no hay anuncios guardados.</span>';
}

/* ================= FONDOS ================= */
let filtroFondo = '';
async function iniciarFondos() {
  try { const l = await idb.todos('fondos'); l.sort((a, b) => b.fecha - a.fecha).forEach(f => blobs.set(f.id, f)); } catch (e) { console.warn('IndexedDB no disponible', e); }
  pintarFondos();
  pintar(false);
  $('#fonAgregar').addEventListener('change', async ev => {
    const files = Array.from(ev.target.files || []);
    for (const f of files) {
      const tipo = f.type.startsWith('video') ? 'video' : 'imagen';
      const o = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nombre: f.name.replace(/\.[^.]+$/, ''), tipo, blob: f, fecha: Date.now() };
      try { await idb.poner('fondos', o); } catch (e) { aviso('No se pudo guardar ' + f.name + ' de forma permanente; se usará solo en esta sesión.'); }
      blobs.set(o.id, o);
    }
    ev.target.value = '';
    pintarFondos();
    if (files.length) aviso(files.length === 1 ? 'Fondo agregado.' : files.length + ' fondos agregados.');
  });
  $('#fonFiltros').addEventListener('click', ev => { const b = ev.target.closest('[data-f]'); if (!b) return; filtroFondo = b.dataset.f; $$('#fonFiltros .btn').forEach(x => x.classList.toggle('activo', x === b)); pintarFondos(); });
}
let thumbUrls = [];
function pintarFondos() {
  thumbUrls.forEach(u => URL.revokeObjectURL(u)); thumbUrls = [];
  const act = cfg.fondo ? cfg.fondo.tipo + '|' + cfg.fondo.valor : '';
  const propios = Array.from(blobs.values()).map(f => { const u = URL.createObjectURL(f.blob); thumbUrls.push(u); return { nombre: f.nombre, tipo: 'propio', valor: f.id, sub: f.tipo, url: u, credito: f.credito }; });
  let todos;
  if (filtroFondo === 'propio') todos = propios;
  else if (filtroFondo) todos = (D.fondos || []).filter(f => f.cat === filtroFondo);
  else { const vistos = new Set(); todos = propios.concat((D.fondos || []).filter(f => { if (vistos.has(f.valor)) return false; vistos.add(f.valor); return true; })); }
  $('#fonGaleria').innerHTML = todos.length ? todos.map((f, i) => {
    let st = '';
    if (f.tipo === 'color' || f.tipo === 'gradiente') st = 'background:' + f.valor;
    else if (f.mini) st = 'background-image:url(&quot;' + esc(f.mini) + '&quot;)';
    else if (f.tipo === 'imagen') st = 'background-image:url(&quot;' + esc(f.valor) + '&quot;)';
    else if (f.tipo === 'propio' && f.sub === 'imagen') st = 'background-image:url(&quot;' + f.url + '&quot;)';
    const esVideo = f.tipo === 'video' || (f.tipo === 'propio' && f.sub === 'video');
    const vidPropio = f.tipo === 'propio' && f.sub === 'video' ? '<video muted preload="metadata" src="' + f.url + '#t=1"></video>' : '';
    return '<div class="fondo' + (act === f.tipo + '|' + f.valor ? ' activo' : '') + '" data-i="' + i + '" style="' + st + '"' + (f.credito ? ' title="' + esc(f.credito) + '"' : '') + '>' + vidPropio + '<span>' + (esVideo ? '▶ ' : '') + esc(f.nombre) + (f.letra ? ' · letra oscura' : '') + '</span>' + (f.tipo === 'propio' ? '<button class="x" title="Quitar">×</button>' : '') + '</div>';
  }).join('') : '<div class="vacio" style="grid-column:1/-1">' + (filtroFondo === 'propio' ? 'Todavía no tiene fondos descargados. Toque “🔎 Buscar fotos y videos en internet” o “+ Agregar imágenes o videos”.' : 'No hay fondos en esta categoría.') + '</div>';
  $('#fonGaleria')._lista = todos;
}
$('#fonGaleria').addEventListener('click', async ev => {
  const el = ev.target.closest('.fondo'); if (!el) return;
  const f = $('#fonGaleria')._lista[+el.dataset.i];
  if (ev.target.closest('.x')) {
    if (!confirmar('¿Quitar el fondo “' + f.nombre + '”?')) return;
    try { await idb.quitar('fondos', f.valor); } catch (e) {}
    blobs.delete(f.valor); pintarFondos(); return;
  }
  aplicarFondo(f);
  $$('#fonGaleria .fondo').forEach(x => x.classList.toggle('activo', x === el));
});
function aplicarFondo(f) {
  cfg.fondo = { tipo: f.tipo, valor: f.valor, nombre: f.nombre, letra: f.letra, poster: f.poster }; guardarCfg();
  for (const e of escenas()) e.contKey = null;
  pintar(false);
}

/* ================= VIDEOS / YOUTUBE ================= */
function ytId(u) {
  u = String(u || '').trim();
  const m = u.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/) || u.match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}
function decodificar(s) { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; }
let ytLista = [];
function proyectarYoutube(id, titulo) {
  pararCuenta();
  if (mu.id && mu.estado === 1) { muComando('pauseVideo'); aviso('La música de fondo quedó en pausa mientras pasa el video.', 5000); }
  if (!visoresVivos().length) aviso('Abra la “Pantalla de proyección” para que el video se vea en las TVs.', 6000);
  if (!ENSERVIDOR) aviso('YouTube puede dar error si abre Lumbrera directo desde el archivo. Use “Abrir Lumbrera.bat”.', 7000);
  vivo = { tipo: 'youtube', mediaId: id, nombre: titulo || id, etq: '▶ ' + (titulo || 'YouTube') };
  negro = false; ytPausado = false;
  pintar(false);
  agregarVidHist(id, titulo);
  if (!titulo || titulo === 'Video de YouTube') tituloYoutube(id);
  ytEstado = -1; ytPos.t = 0; ytPos.d = 0; ytPos.id = id;
  mostrarReproductor('yt', titulo || 'Video de YouTube', 'Cargando…');
  vigilarArranque(id);
  $$('.yt-item.vivo').forEach(x => x.classList.remove('vivo')); const el = $('.yt-item[data-id="' + id + '"]'); if (el) el.classList.add('vivo'); pintarHistYt();
  actualizarSig();
}
const ytPos = { t: 0, d: 0, id: '' };   // segundo actual y duración del video de YouTube (lo avisa el reproductor)
function ytMarca() { const m = store.get('ytMarcas', {}); return (vivo.tipo === 'youtube' && m[vivo.mediaId] != null) ? m[vivo.mediaId] : null; }
function ytIrA(s) { if (vivo.tipo !== 'youtube') return; s = Math.max(0, ytPos.d ? Math.min(s, ytPos.d - 1) : s); ytPos.t = s; ytComando('seekTo', [s, true]); ytComando('playVideo'); actualizarVidUI(); }
function ytMover(dif) { ytIrA((ytPos.t || 0) + dif); }
function ytMarcarCoro() {
  if (vivo.tipo !== 'youtube') return;
  const m = store.get('ytMarcas', {}); m[vivo.mediaId] = Math.floor(ytPos.t || 0); store.set('ytMarcas', m);
  aviso('Coro marcado en ' + fmt(m[vivo.mediaId]) + '. Cuando quiera volver, toque “Ir al coro”. Queda guardado para este video.', 6000); actualizarVidUI();
}
function ytIrCoro() { const m = ytMarca(); if (m == null) { aviso('Este video todavía no tiene el coro marcado. Cuando llegue al coro, toque “📌 Marcar coro aquí”.', 7000); return; } ytIrA(m); }
let ytEstado = -1;   // -1 sin empezar, 0 terminado, 1 reproduciendo, 2 pausa, 3 cargando, 5 listo
const ESTADOS_YT = { '-1': 'Cargando…', 0: 'Terminó', 1: '▶ Reproduciendo', 2: '⏸ En pausa', 3: 'Cargando…', 5: 'Listo — toque Reproducir' };
function estadoYt(st) {
  ytEstado = st; ytPausado = st !== 1 && st !== 3;
  if (vivo.tipo !== 'youtube') return;
  $('#repDetalle').textContent = ESTADOS_YT[st] || '';
  $('#repPlay').textContent = st === 1 ? '⏸ Pausa' : '▶ Reproducir';
  const m = monitor.media.querySelector('.yt-estado-mon'); if (m) m.textContent = st === 1 ? '▶ Reproduciendo en la pantalla' : '⏸ ' + (ESTADOS_YT[st] || '').replace(/^[▶⏸]\s*/, '') + ' (clic para reproducir)';
}
// cuando un video no se deja ver dentro de otro programa (lo decide el dueño del video)
function errorYt(cod) {
  if (vivo.tipo !== 'youtube') return;
  const msg = (cod === 101 || cod === 150) ? 'El dueño de este video no permite verlo fuera de YouTube.'
    : (cod === 100) ? 'Este video ya no existe o es privado.'
    : (cod === 153 || cod === 152) ? 'YouTube no aceptó la reproducción porque Lumbrera no se abrió con “Abrir Lumbrera.bat”.'
    : 'YouTube no pudo reproducir este video.';
  ytEstado = -2;
  $('#repDetalle').textContent = '⚠ ' + msg;
  $('#repYoutube').classList.add('primario');
  aviso(msg + ' Elija otro video del mismo canto, o toque “Abrir en YouTube” y arrastre esa ventana a las TVs.', 12000);
}
function abrirEnYoutube() {
  if (vivo.tipo !== 'youtube') return;
  const id = vivo.mediaId;
  // se quita de la pantalla de proyección para que no suene dos veces
  for (const e of escenas()) { const f = e.media.querySelector('iframe'); if (f) f.remove(); }
  const w = window.open('https://www.youtube.com/watch?v=' + encodeURIComponent(id), 'lumbreraYoutube', 'width=1280,height=760');
  if (!w) { aviso('El navegador bloqueó la ventana. Permita las ventanas emergentes para Lumbrera.', 8000); return; }
  aviso('Se abrió YouTube en otra ventana: arrástrela a las TVs y toque el botón de pantalla completa del video.', 10000);
}
/* ---------- música de fondo: suena en la compu, no se proyecta ---------- */
const mu = { id: null, t: '', estado: -1, suave: null };
function muFrame() { return $('#muCaja iframe'); }
function muComando(func, args) { const f = muFrame(); if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*'); }
function muVolumen() { muComando('setVolume', [Math.round(cfg.muVol)]); muComando('unMute'); }
function musicaFondo(id, titulo) {
  if (vivo.tipo === 'youtube' && vivo.mediaId === id) limpiar();   // si justo se estaba proyectando, se saca de las TVs
  clearInterval(mu.suave); mu.suave = null;
  mu.id = id; mu.t = titulo || 'Video de YouTube'; mu.estado = -1;
  const src = ENSERVIDOR
    ? location.origin + '/app/yt.html?v=' + encodeURIComponent(id) + '&loop=1'
    : 'https://www.youtube.com/embed/' + encodeURIComponent(id) + '?autoplay=1&enablejsapi=1&loop=1&playlist=' + encodeURIComponent(id);
  $('#muCaja').innerHTML = '<iframe allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" src="' + esc(src) + '"></iframe>';
  if (!ENSERVIDOR) muFrame().addEventListener('load', () => { const hola = () => { try { muFrame().contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'musica', channel: 'widget' }), '*'); } catch (x) {} }; hola(); setTimeout(hola, 800); });
  $('#musica').classList.remove('oculto', 'pausa'); $('#muTitulo').textContent = mu.t; $('#muPlay').textContent = 'Pausa';
  agregarVidHist(id, titulo); if (!titulo || titulo === 'Video de YouTube') tituloYoutube(id);
  aviso('🎵 Música de fondo: suena por los parlantes y no sale en las TVs.', 5000);
  setTimeout(() => { if (mu.id === id && mu.estado !== 1) muComando('playVideo'); }, 2500);
}
function muEstado(st) {
  const antes = mu.estado; mu.estado = st;
  if (st === 1 && antes !== 1 && !mu.suave) muVolumen();
  $('#muPlay').textContent = st === 1 ? 'Pausa' : '▶ Seguir';
  $('#musica').classList.toggle('pausa', st !== 1);
}
function muQuitar() { clearInterval(mu.suave); mu.suave = null; mu.id = null; mu.estado = -1; $('#muCaja').innerHTML = ''; $('#musica').classList.add('oculto'); }
function muApagarSuave() {
  if (!mu.id || mu.suave) return;
  let v = cfg.muVol; const paso = Math.max(1, v / 25);
  mu.suave = setInterval(() => {
    v -= paso;
    if (v <= 0) { clearInterval(mu.suave); mu.suave = null; muComando('pauseVideo'); return; }
    muComando('setVolume', [Math.round(v)]);
  }, 160);   // unos 4 segundos
}
function iniciarMusica() {
  if (cfg.muVol == null) cfg.muVol = 35;
  const pintarVol = () => { $('#muVol').value = cfg.muVol; $('#muVolTxt').textContent = Math.round(cfg.muVol) + '%'; };
  pintarVol();
  $('#muVol').addEventListener('input', ev => { cfg.muVol = +ev.target.value; pintarVol(); guardarCfg(); if (!mu.suave) muVolumen(); });
  $('#muPlay').addEventListener('click', () => { if (mu.estado === 1) muComando('pauseVideo'); else { clearInterval(mu.suave); mu.suave = null; muVolumen(); muComando('playVideo'); } });
  $('#muSuave').addEventListener('click', muApagarSuave);
  $('#muQuitar').addEventListener('click', muQuitar);
  window.addEventListener('message', ev => {
    const f = muFrame(); if (!f || ev.source !== f.contentWindow) return;
    let d = null;
    if (ev.data && ev.data.lumYt) d = ev.data.d;
    else { try { d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch (x) { return; } }
    if (!d) return;
    if (d.event === 'onError') { aviso('Ese video no se deja reproducir fuera de YouTube. Elija otro para la música de fondo.', 8000); muQuitar(); return; }
    if (d.event === 'onReady') muVolumen();
    let st = null;
    if (d.event === 'onStateChange') st = d.info;
    else if (d.event === 'infoDelivery' && d.info && typeof d.info.playerState === 'number') st = d.info.playerState;
    if (st !== null) muEstado(st);
  });
}
function alternarYt() {
  if (vivo.tipo !== 'youtube') return;
  if (ytEstado === 1) ytComando('pauseVideo'); else ytComando('playVideo');
}
function vigilarArranque(id) {
  // si el navegador no deja empezar solo al video, se lo pide de nuevo y luego avisa
  setTimeout(() => { if (vivo.tipo === 'youtube' && vivo.mediaId === id && ytEstado !== 1 && ytEstado !== -2) ytComando('playVideo'); }, 2500);
  setTimeout(() => {
    if (vivo.tipo === 'youtube' && vivo.mediaId === id && ytEstado !== 1 && ytEstado !== -2 && visoresVivos().length)
      aviso('El navegador no dejó empezar el video solo. Toque “▶ Reproducir”, o haga un clic sobre el video en la pantalla de proyección.', 9000);
  }, 6000);
}
function ytComando(func, args) {
  for (const e of escenas()) { const f = e.media.querySelector('iframe'); if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*'); }
}
// Busca en YouTube SIN clave: el servidor de Lumbrera trae la página de resultados de YouTube
// y aquí se sacan los videos. Si alguna vez falla, usa la clave (si hay) o abre YouTube en el navegador.
function videosDePagina(d) {
  const out = [], vistos = new Set();
  const txt = x => !x ? '' : (x.simpleText || (x.runs || []).map(r => r.text).join(''));
  (function rec(o, n) {
    if (!o || typeof o !== 'object' || n > 40 || out.length >= 30) return;
    if (Array.isArray(o)) { for (const x of o) rec(x, n + 1); return; }
    const v = o.videoRenderer;
    if (v && v.videoId && !vistos.has(v.videoId)) {
      vistos.add(v.videoId);
      out.push({ id: v.videoId, t: txt(v.title) || 'Video de YouTube', c: [txt(v.ownerText || v.longBylineText), txt(v.lengthText)].filter(Boolean).join(' · '), img: 'https://i.ytimg.com/vi/' + v.videoId + '/hqdefault.jpg' });
      return;
    }
    for (const k in o) rec(o[k], n + 1);
  })(d, 0);
  return out;
}
async function buscarSinClave(q) {
  const r = await fetch('/api/ytbuscar?q=' + encodeURIComponent(q), { cache: 'no-store' });
  if (!r.ok) throw new Error('sin respuesta');
  return videosDePagina(await r.json());
}
async function buscarConClave(q) {
  const url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=24&safeSearch=strict&relevanceLanguage=es&q=' + encodeURIComponent(q) + '&key=' + encodeURIComponent(cfg.ytKey);
  const d = await (await fetch(url)).json();
  if (d.error) throw new Error(d.error.message || 'error');
  return (d.items || []).filter(x => x.id && x.id.videoId).map(x => ({ id: x.id.videoId, t: decodificar(x.snippet.title), c: decodificar(x.snippet.channelTitle), img: (x.snippet.thumbnails.high || x.snippet.thumbnails.medium || x.snippet.thumbnails.default).url }));
}
async function ytBuscar() {
  const q = $('#ytBuscar').value.trim(); if (!q) return;
  const id = ytId(q);
  if (id) { mostrarPegado(id); return; }
  $('#ytResultados').innerHTML = '<div class="yt-vacio">Buscando…</div>';
  let l = null;
  if (ENSERVIDOR) { try { l = await buscarSinClave(q); } catch (e) {} }
  if ((!l || !l.length) && cfg.ytKey) { try { l = await buscarConClave(q); } catch (e) {} }
  if (l && l.length) { pintarResultados(l); return; }
  const sinRed = !navigator.onLine;
  $('#ytResultados').innerHTML = '<div class="yt-vacio">' + (sinRed ? 'No hay conexión a internet.' : (ENSERVIDOR ? 'YouTube no respondió a la búsqueda.' : 'Para buscar, abra Lumbrera con <b>“Abrir Lumbrera”</b>.')) +
    '<br><button class="btn" id="ytEnNavegador" style="margin-top:10px">Buscar en YouTube y pegar el enlace aquí</button></div>';
  $('#ytEnNavegador').addEventListener('click', () => window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), '_blank'));
}
function mostrarPegado(id) {
  const v = { id, t: 'Video de YouTube', c: 'Toque la imagen para reproducirlo', img: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' };
  pintarResultados([v], 'Video pegado — toque la imagen para reproducirlo en la pantalla');
  // intenta traer el título real del video
  fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id))
    .then(r => r.ok ? r.json() : null).then(d => { if (d && d.title && ytLista[0] && ytLista[0].id === id) { ytLista[0].t = d.title; ytLista[0].c = d.author_name || ''; const t = $('.yt-item[data-id="' + id + '"] .yt-t'); if (t) t.textContent = d.title; } }).catch(() => {});
}
/* ---------- historial de YouTube (siempre a la vista) ---------- */
// busca el nombre real del video para que el historial sea fácil de reconocer
function tituloYoutube(id) {
  fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id))
    .then(r => r.ok ? r.json() : null).then(d => {
      if (!d || !d.title) return;
      if (mu.id === id) { mu.t = d.title; $('#muTitulo').textContent = d.title; }
      const v = vidHist.find(x => x.id === id); if (v) { v.t = d.title; v.c = d.author_name || v.c; store.set('vidHist', vidHist); pintarHistYt(); }
      if (vivo.tipo === 'youtube' && vivo.mediaId === id) { vivo.nombre = d.title; vivo.etq = '▶ ' + d.title; $('#repTitulo').textContent = d.title; $('#vivoInfo').textContent = vivo.etq; }
    }).catch(() => {});
}
let vidHist = store.get('vidHist', []).map(v => Object.assign({ veces: 1, fecha: 0, fav: false }, v));
let yhFiltro = 'todos';
function agregarVidHist(id, t) {
  const v = (ytLista.find(x => x.id === id)) || {};
  const antes = vidHist.find(x => x.id === id) || {};
  vidHist = vidHist.filter(x => x.id !== id);
  const tit = (t && t !== 'Video de YouTube') ? t : (antes.t || v.t || t || 'Video de YouTube');
  vidHist.unshift({ id, t: tit, c: v.c || antes.c || '', img: v.img || antes.img || ('https://i.ytimg.com/vi/' + id + '/mqdefault.jpg'), fecha: Date.now(), veces: (antes.veces || 0) + 1, fav: !!antes.fav });
  vidHist = vidHist.slice(0, 300); store.set('vidHist', vidHist); pintarHistYt();
}
function haceCuanto(ms) {
  if (!ms) return '';
  const d = Math.floor((Date.now() - ms) / 86400000);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : d < 7 ? 'hace ' + d + ' días' : new Date(ms).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}
function pintarHistYt() {
  const el = $('#yhLista'); if (!el) return;
  const q = norm($('#yhBuscar').value.trim());
  let l = vidHist.filter(v => (yhFiltro !== 'fav' || v.fav) && (!q || norm(v.t + ' ' + v.c).includes(q)));
  l = l.filter(v => v.fav).concat(l.filter(v => !v.fav));
  $('#yhCuenta').textContent = vidHist.length ? vidHist.length + ' videos' : '';
  el.innerHTML = l.length ? l.map(v => '<div class="yh-item' + (vivo.tipo === 'youtube' && vivo.mediaId === v.id ? ' vivo' : '') + '" data-id="' + esc(v.id) + '" title="Tocar para reproducir">' +
    '<div class="yh-img" style="background-image:url(&quot;' + esc(v.img) + '&quot;)"></div><div class="yh-txt"><b>' + esc(v.t) + '</b><small>' + esc(haceCuanto(v.fecha)) + (v.veces > 1 ? ' · ' + v.veces + ' veces' : '') + '</small></div>' +
    '<button class="yh-mu" title="Música de fondo: suena sin proyectar">🎵</button><button class="yh-fav' + (v.fav ? ' on' : '') + '" title="Favorito">★</button><button class="yh-del" title="Quitar del historial">×</button></div>').join('')
    : '<div class="nota" style="padding:10px">' + (vidHist.length ? 'Nada coincide.' : 'Aquí quedan guardados los videos que presente, para volver a usarlos con un toque.') + '</div>';
}
function iniciarHistYt() {
  $('#yhBuscar').addEventListener('input', pintarHistYt);
  segmento($('#yhFiltro'), 'todos', v => { yhFiltro = v; pintarHistYt(); });
  $('#yhLista').addEventListener('click', ev => {
    const it = ev.target.closest('.yh-item'); if (!it) return;
    const v = vidHist.find(x => x.id === it.dataset.id); if (!v) return;
    if (ev.target.closest('.yh-mu')) { musicaFondo(v.id, v.t); return; }
    if (ev.target.closest('.yh-fav')) { v.fav = !v.fav; store.set('vidHist', vidHist); pintarHistYt(); return; }
    if (ev.target.closest('.yh-del')) { vidHist = vidHist.filter(x => x.id !== v.id); store.set('vidHist', vidHist); pintarHistYt(); return; }
    if (vivo.tipo === 'youtube' && vivo.mediaId === v.id) { alternarYt(); return; }
    fijarNav([], 'video'); proyectarYoutube(v.id, v.t);
  });
  pintarHistYt();
}
function mostrarVistos() { $('#yhBuscar').focus(); $('#ytResultados').innerHTML = '<div class="yt-vacio">Busque un video de YouTube (alabanza, prédica, video para niños…) o pegue un enlace.<br>Toque la imagen y sale en las TVs. A la derecha queda el historial de lo que ya presentó: tóquelo para usarlo otra vez.</div>'; }
function pintarResultados(l, titulo) {
  ytLista = l;
  $('#ytResultados').innerHTML = (titulo ? '<div class="yt-titulo">' + titulo + '</div>' : '') + (l.length ? l.map((v, i) => '<div class="yt-item' + (vivo.tipo === 'youtube' && vivo.mediaId === v.id ? ' vivo' : '') + '" data-i="' + i + '" data-id="' + esc(v.id) + '" title="' + esc(v.t) + '"><div class="mini-img" style="background-image:url(&quot;' + esc(v.img) + '&quot;)"><b class="play">▶</b></div><div class="yt-t">' + esc(v.t) + '</div><div class="yt-c"><span>' + esc(v.c) + '</span><button class="yt-mu" title="Que suene solo en los parlantes, sin proyectar (para cuando predican)">🎵 De fondo</button></div></div>').join('') : '<div class="yt-vacio">Sin resultados.</div>');
}
$('#ytResultados').addEventListener('click', ev => {
  const it = ev.target.closest('.yt-item'); if (!it) return;
  const v = ytLista[+it.dataset.i];
  if (ev.target.closest('.yt-mu')) { musicaFondo(v.id, v.t); return; }
  if (vivo.tipo === 'youtube' && vivo.mediaId === v.id) { alternarYt(); return; }   // el mismo video: pausa / sigue
  fijarNav([], 'video'); proyectarYoutube(v.id, v.t);
});
function mostrarReproductor(tipo, titulo, detalle) {
  const r = $('#ytControles'); r.classList.remove('oculto'); r.classList.toggle('yt', tipo === 'yt');
  $('#repTitulo').textContent = titulo; $('#repDetalle').textContent = detalle || '';
  $('#repYoutube').classList.toggle('oculto', tipo !== 'yt'); $('#repYoutube').classList.remove('primario');
}
function ocultarReproductor() { $('#ytControles').classList.add('oculto'); }
function iniciarVideo() {
  if (!ENSERVIDOR) $('#avisoArchivo').classList.remove('oculto');
  $('#ytBtnBuscar').addEventListener('click', ytBuscar);
  $('#ytBuscar').addEventListener('keydown', ev => { if (ev.key === 'Enter') ytBuscar(); });
  $('#ytBuscar').addEventListener('paste', () => setTimeout(() => { const id = ytId($('#ytBuscar').value); if (id) mostrarPegado(id); }, 0));
  mostrarVistos(); iniciarHistYt(); iniciarMusica();
  $('#ytRecientes').addEventListener('click', mostrarVistos);
  $('#vidArchivo').addEventListener('change', ev => {
    const f = ev.target.files[0]; if (!f) return;
    pararCuenta();
    if (!visoresVivos().length) aviso('Consejo: abra la “Pantalla de proyección” para que el video salga allí con sonido.', 6000);
    vivo = { tipo: 'video', blob: f, mediaId: f.name + f.size + Date.now(), nombre: f.name, etq: '🎬 ' + f.name };
    negro = false; fijarNav([], 'video'); pintar(false); actualizarSig();
    mostrarReproductor('local', f.name, 'Video de la compu');
    ev.target.value = '';
  });
  const locales = () => escenas().map(e => e.video).filter(Boolean);
  $('#repPlay').addEventListener('click', () => {
    if (vivo.tipo === 'youtube') { alternarYt(); return; }
    const p = escenaPrincipal().video; if (!p) return; const pausa = !p.paused; locales().forEach(v => { pausa ? v.pause() : v.play().catch(() => {}); });
  });
  $('#repInicio').addEventListener('click', () => {
    if (vivo.tipo === 'youtube') { ytComando('seekTo', [0, true]); ytComando('playVideo'); return; }
    locales().forEach(v => { v.currentTime = 0; v.play().catch(() => {}); });
  });
  $('#vidBarra').addEventListener('input', ev => {
    if (vivo.tipo === 'youtube') { if (ytPos.d) { ytIrA(ev.target.value / 1000 * ytPos.d); } return; }
    const p = escenaPrincipal().video; if (!p || !p.duration) return; const t = ev.target.value / 1000 * p.duration; locales().forEach(v => v.currentTime = t); });
  $('#vidVol').value = cfg.volumen;
  $('#vidVol').addEventListener('input', ev => { cfg.volumen = +ev.target.value; guardarCfg(); const p = escenaPrincipal(); if (p.esVisor && p.video) p.video.volume = cfg.volumen; });
  $('#repAtras').addEventListener('click', () => (vivo.tipo === 'youtube' ? ytMover(-10) : locales().forEach(v => { v.currentTime = Math.max(0, v.currentTime - 10); })));
  $('#repAdelante').addEventListener('click', () => (vivo.tipo === 'youtube' ? ytMover(10) : locales().forEach(v => { v.currentTime = Math.min(v.duration || 1e9, v.currentTime + 10); })));
  $('#repMarcar').addEventListener('click', ytMarcarCoro);
  $('#repCoro').addEventListener('click', ytIrCoro);
  $('#repQuitar').addEventListener('click', () => limpiar());
  $('#repYoutube').addEventListener('click', abrirEnYoutube);
}
function fmt(t) { t = Math.floor(t || 0); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
function actualizarVidUI() {
  const esYt = vivo.tipo === 'youtube';
  $('#repMarcar').classList.toggle('oculto', !esYt); $('#repCoro').classList.toggle('oculto', !esYt);
  if (esYt) {
    const m = ytMarca();
    $('#repCoro').textContent = m == null ? '↩ Ir al coro' : '↩ Ir al coro (' + fmt(m) + ')';
    $('#repCoro').classList.toggle('apagado', m == null);
    if (ytPos.d) { if (document.activeElement !== $('#vidBarra')) $('#vidBarra').value = Math.round(ytPos.t / ytPos.d * 1000); $('#vidTiempo').textContent = fmt(ytPos.t) + ' / ' + fmt(ytPos.d); }
    else $('#vidTiempo').textContent = '';
    return;
  }
  const v = escenaPrincipal().video; if (!v) return;
  if (v.duration) $('#vidBarra').value = Math.round(v.currentTime / v.duration * 1000);
  $('#vidTiempo').textContent = fmt(v.currentTime) + ' / ' + fmt(v.duration);
  for (const e of escenas()) { const m = e.video; if (m && m !== v && Math.abs(m.currentTime - v.currentTime) > 0.6) m.currentTime = v.currentTime; }
}
function ayudaClave() {
  abrirModal('<h2>Clave de YouTube (gratis)</h2>' +
    '<p class="nota">Se hace una sola vez, con cualquier cuenta de Google (Gmail). Tarda unos 5 minutos.</p><ol style="line-height:1.8">' +
    '<li>Entre a <b>console.cloud.google.com</b> con su cuenta de Google.</li>' +
    '<li>Arriba, cree un proyecto nuevo (por ejemplo “Lumbrera Iglesia”).</li>' +
    '<li>En el buscador de arriba escriba <b>YouTube Data API v3</b>, ábrala y toque <b>Habilitar</b>.</li>' +
    '<li>Vaya a <b>Credenciales</b> → <b>Crear credenciales</b> → <b>Clave de API</b>.</li>' +
    '<li>Copie la clave (empieza con <b>AIza</b>…) y péguela en <b>Estilo → YouTube</b> aquí en Lumbrera.</li></ol>' +
    '<p class="nota">Es gratis: alcanza para unas 100 búsquedas por día, más que suficiente para la iglesia. No hace falta tarjeta.</p>' +
    '<div class="fila" style="justify-content:flex-end"><button class="btn" id="ajAbrirConsola">Abrir la página de Google</button><button class="btn primario" data-cerrar>Entendido</button></div>');
  $('#ajAbrirConsola').addEventListener('click', () => window.open('https://console.cloud.google.com/apis/library/youtube.googleapis.com', '_blank'));
}

/* ================= AJUSTES ================= */
/* ================= ESTILO (todas las opciones) ================= */
const PALETA = ['#ffffff', '#fff4d6', '#ffe14d', '#f2b84b', '#ff9f43', '#ff5a5a', '#ff8fb1', '#c9a7ff', '#7cc4ff', '#9cf0c0', '#2ecc71', '#1e90ff', '#b3261e', '#0b3d91', '#6b21a8', '#151515'];
const TEMAS = [
  { n: 'Clásico', e: { fuente: 'Quicksand', negrita: true, cursiva: false, mayus: false, color: '#ffffff', sombra: 0.8, contorno: 0, caja: false, alinear: 'center', vert: 'center', interlineado: 1.18, espaciado: 0 } },
  { n: 'Moderno', e: { fuente: 'Poppins', negrita: true, cursiva: false, mayus: false, color: '#ffffff', sombra: 0.6, contorno: 0, caja: false, alinear: 'center', vert: 'center', interlineado: 1.2, espaciado: 0.01 } },
  { n: 'Lectura', e: { fuente: 'Lora', negrita: false, cursiva: false, mayus: false, color: '#fff8e7', sombra: 0.7, contorno: 0, caja: false, alinear: 'left', vert: 'center', interlineado: 1.35, espaciado: 0 } },
  { n: 'Elegante', e: { fuente: 'Pagella', negrita: false, cursiva: true, mayus: false, color: '#fff4d6', sombra: 0.7, contorno: 0, caja: false, alinear: 'center', vert: 'center', interlineado: 1.25, espaciado: 0.01 } },
  { n: 'Mayúsculas', e: { fuente: 'Inter', negrita: true, cursiva: false, mayus: true, color: '#ffffff', sombra: 0.7, contorno: 0, caja: false, alinear: 'center', vert: 'center', interlineado: 1.12, espaciado: 0.03 } },
  { n: 'Subtítulo', e: { fuente: 'Poppins', negrita: true, cursiva: false, mayus: false, color: '#ffffff', sombra: 0.3, contorno: 0, caja: true, cajaColor: '#000000', cajaOpacidad: 0.6, alinear: 'center', vert: 'flex-end', interlineado: 1.15, espaciado: 0, tam: 7, auto: false } },
  { n: 'Alto contraste', e: { fuente: 'Arial Black', negrita: true, cursiva: false, mayus: false, color: '#ffe14d', sombra: 0.4, contorno: 0.06, contornoColor: '#000000', caja: false, alinear: 'center', vert: 'center', interlineado: 1.12, espaciado: 0 } },
  { n: 'Caja oscura', e: { fuente: 'Quicksand', negrita: true, cursiva: false, mayus: false, color: '#ffffff', sombra: 0, contorno: 0, caja: true, cajaColor: '#000000', cajaOpacidad: 0.5, alinear: 'center', vert: 'center', interlineado: 1.2, espaciado: 0 } },
  { n: 'Fondo claro', e: { fuente: 'Lora', negrita: true, cursiva: false, mayus: false, color: '#1b1b1b', sombra: 0, contorno: 0, caja: false, alinear: 'center', vert: 'center', interlineado: 1.25, espaciado: 0 } }
];
const CTRL_TEXTO = [
  { g: 'Letra' },
  { k: 'fuente', t: 'fuente', l: 'Tipo de letra' },
  { k: 'tam', t: 'rango', l: 'Tamaño', min: 4, max: 26, step: 0.5, f: v => v },
  { k: 'auto', t: 'check', l: 'Automático: usar el tamaño más grande que entre en cada pantalla' },
  { k: ['negrita', 'cursiva', 'mayus'], t: 'toggles', l: 'Estilo', n: ['<b>Negrita</b>', '<i>Cursiva</i>', 'MAYÚSCULAS'] },
  { k: 'interlineado', t: 'rango', l: 'Espacio entre líneas', min: 0.9, max: 1.9, step: 0.05, f: v => (+v).toFixed(2) },
  { k: 'espaciado', t: 'rango', l: 'Espacio entre letras', min: -0.05, max: 0.3, step: 0.01, f: v => (+v).toFixed(2) },
  { g: 'Color' },
  { k: 'color', t: 'color', l: 'Color de la letra' },
  { g: 'Efectos' },
  { k: 'sombra', t: 'rango', l: 'Sombra', min: 0, max: 1, step: 0.05, f: v => Math.round(v * 100) + '%' },
  { k: 'contorno', t: 'rango', l: 'Contorno (borde de la letra)', min: 0, max: 0.12, step: 0.005, f: v => v > 0 ? (v * 100).toFixed(1) : 'no' },
  { k: 'contornoColor', t: 'color', l: 'Color del contorno', mini: true },
  { k: 'caja', t: 'check', l: 'Caja de color detrás del texto' },
  { k: 'cajaColor', t: 'color', l: 'Color de la caja', mini: true },
  { k: 'cajaOpacidad', t: 'rango', l: 'Transparencia de la caja', min: 0.1, max: 1, step: 0.05, f: v => Math.round(v * 100) + '%' },
  { g: 'Posición' },
  { k: 'alinear', t: 'botones', l: 'Alineación', o: [['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha'], ['justify', 'Justificado']] },
  { k: 'vert', t: 'botones', l: 'Altura', o: [['flex-start', 'Arriba'], ['center', 'Medio'], ['flex-end', 'Abajo']] },
  { g: 'Cita bíblica / título del canto' },
  { k: 'refTam', t: 'rango', l: 'Tamaño de la cita', min: 2, max: 9, step: 0.25, f: v => v },
  { k: 'refColor', t: 'color', l: 'Color de la cita', vacio: 'Igual que la letra' },
  { k: 'refPos', t: 'select', l: 'Dónde va la cita', o: [['abajo-der', 'Abajo a la derecha'], ['abajo-izq', 'Abajo a la izquierda'], ['abajo-centro', 'Abajo al centro'], ['arriba-der', 'Arriba a la derecha'], ['arriba-izq', 'Arriba a la izquierda'], ['arriba-centro', 'Arriba al centro'], ['bajo-texto', 'Justo debajo del texto']] },
  { k: 'tituloTam', t: 'rango', l: 'Tamaño del título pequeño (anuncios)', min: 30, max: 100, step: 5, f: v => v + '%' }
];
const CTRL_CINTA = [
  { g: 'Cinta de anuncios' },
  { k: 'cinTam', t: 'rango', l: 'Tamaño de la letra', min: 2.5, max: 12, step: 0.5, f: v => v },
  { k: 'cinAlto', t: 'rango', l: 'Alto de la cinta', min: 1.2, max: 3, step: 0.05, f: v => Math.round(v * 100) + '%' },
  { k: 'cinVel', t: 'rango', l: 'Velocidad', min: 1, max: 12, step: 1, f: v => v },
  { k: 'cinFuente', t: 'fuente', l: 'Tipo de letra' },
  { k: ['cinNegrita'], t: 'toggles', l: 'Estilo', n: ['<b>Negrita</b>'] },
  { k: 'cinTextoColor', t: 'color', l: 'Color de la letra' },
  { k: 'cinColor', t: 'color', l: 'Color de la cinta' },
  { k: 'cinOpacidad', t: 'rango', l: 'Transparencia de la cinta', min: 0.2, max: 1, step: 0.05, f: v => Math.round(v * 100) + '%' },
  { k: 'cinPos', t: 'botones', l: 'Posición', o: [['abajo', 'Abajo'], ['arriba', 'Arriba']] },
  { k: 'cinSep', t: 'botones', l: 'Separador entre anuncios', o: [['✦', '✦'], ['•', '•'], ['★', '★'], ['✝', '✝'], ['❖', '❖'], ['|', '|'], ['—', '—']] },
  { k: 'cinEtiqueta', t: 'texto', l: 'Etiqueta fija a la izquierda', ph: 'ANUNCIOS (vacío = sin etiqueta)' },
  { k: 'cinEtqColor', t: 'color', l: 'Color de la etiqueta' }
];
const CTRL_PANTALLA = [
  { k: 'liviano', t: 'check', l: 'Modo liviano (para compus lentas)', ayuda: 'La vista de su compu muestra una foto fija del fondo en movimiento; solo la pantalla de proyección reproduce el video. Se activa solo en compus de pocos recursos.' },
  { k: 'zonaSegura', t: 'rango', l: 'Zona segura para TV', min: 0, max: 8, step: 0.5, f: v => v > 0 ? v + '%' : 'no', ayuda: 'Súbalo si la TV corta los bordes (letras o cinta que no se ven completas).' },
  { k: 'margen', t: 'rango', l: 'Márgenes del texto', min: 0, max: 15, step: 1, f: v => v + '%' },
  { k: 'oscuro', t: 'rango', l: 'Oscurecer el fondo', min: 0, max: 0.85, step: 0.05, f: v => Math.round(v * 100) + '%' },
  { k: 'colorFondo', t: 'check', l: 'Contraste automático: si la letra no se ve sobre el fondo, cambia de color sola' },
  { k: 'ref', t: 'check', l: 'Mostrar la cita bíblica y el título del canto' },
  { k: 'version', t: 'check', l: 'Mostrar la versión (RV1960) junto a la cita' },
  { k: 'transicion', t: 'check', l: 'Transición suave entre diapositivas' },
  { k: 'clic', t: 'check', l: 'Proyectar con un solo clic (si lo apaga: doble clic)' }
];

function opcionesFuente(sel) {
  const o = l => l.map(f => '<option value="' + esc(f) + '" style="font-family:\'' + esc(f) + '\'"' + (f === sel ? ' selected' : '') + '>' + esc(f) + '</option>').join('');
  return '<optgroup label="Incluidas (funcionan en cualquier compu)">' + o(FUENTES_INCLUIDAS) + '</optgroup><optgroup label="De Windows">' + o(FUENTES_WINDOWS) + '</optgroup>';
}
// Construye controles a partir de una lista; obj() devuelve el objeto a modificar
function construirControles(cont, lista, obj, alCambiar) {
  let html = '';
  lista.forEach((c, i) => {
    if (c.g) { html += '<h4 class="grupo">' + esc(c.g) + '</h4>'; return; }
    const o = obj(); const v = Array.isArray(c.k) ? null : o[c.k];
    html += '<div class="ctl' + (c.mini ? ' mini' : '') + '" data-i="' + i + '"><label>' + esc(c.l) + '</label><div class="ctl-v">';
    if (c.t === 'rango') html += '<input type="range" min="' + c.min + '" max="' + c.max + '" step="' + c.step + '" value="' + v + '"><output>' + c.f(v) + '</output>';
    else if (c.t === 'check') html += '<input type="checkbox"' + (v ? ' checked' : '') + '>';
    else if (c.t === 'fuente') html += '<select class="campo">' + opcionesFuente(v) + '</select>';
    else if (c.t === 'select') html += '<select class="campo">' + c.o.map(x => '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>';
    else if (c.t === 'texto') html += '<input class="campo" value="' + esc(v) + '" placeholder="' + esc(c.ph || '') + '">';
    else if (c.t === 'botones') html += '<div class="seg chico">' + c.o.map(x => '<button data-v="' + esc(x[0]) + '" class="' + (x[0] === v ? 'activo' : '') + '">' + esc(x[1]) + '</button>').join('') + '</div>';
    else if (c.t === 'toggles') html += '<div class="seg chico">' + c.k.map((k, j) => '<button data-k="' + k + '" class="' + (o[k] ? 'activo' : '') + '">' + c.n[j] + '</button>').join('') + '</div>';
    else if (c.t === 'color') {
      html += (c.vacio ? '<button class="btn mini sin-color' + (!v ? ' activo' : '') + '">' + esc(c.vacio) + '</button>' : '') + '<input type="color" value="' + (v || '#ffffff') + '">';
      if (!c.mini) html += '<div class="paleta">' + PALETA.map(p => '<button data-c="' + p + '" style="background:' + p + '" title="' + p + '"></button>').join('') + '</div>';
    }
    html += '</div>' + (c.ayuda ? '<p class="nota">' + esc(c.ayuda) + '</p>' : '') + '</div>';
  });
  cont.innerHTML = html;
  const fijar = (c, k, val, div) => {
    obj()[k] = val; guardarCfg();
    if (c.t === 'rango') $('output', div).textContent = c.f(val);
    alCambiar(k);
  };
  $$('.ctl', cont).forEach(div => {
    const c = lista[+div.dataset.i];
    if (c.t === 'rango') $('input', div).addEventListener('input', ev => fijar(c, c.k, +ev.target.value, div));
    else if (c.t === 'check') $('input', div).addEventListener('change', ev => fijar(c, c.k, ev.target.checked, div));
    else if (c.t === 'fuente' || c.t === 'select') $('select', div).addEventListener('change', ev => fijar(c, c.k, ev.target.value, div));
    else if (c.t === 'texto') $('input', div).addEventListener('input', ev => fijar(c, c.k, ev.target.value.trim(), div));
    else if (c.t === 'botones') div.addEventListener('click', ev => { const b = ev.target.closest('[data-v]'); if (!b) return; $$('[data-v]', div).forEach(x => x.classList.toggle('activo', x === b)); fijar(c, c.k, b.dataset.v, div); });
    else if (c.t === 'toggles') div.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (!b) return; const nv = !obj()[b.dataset.k]; b.classList.toggle('activo', nv); fijar(c, b.dataset.k, nv, div); });
    else if (c.t === 'color') {
      const inp = $('input[type=color]', div); const sin = $('.sin-color', div);
      inp.addEventListener('input', ev => { if (sin) sin.classList.remove('activo'); fijar(c, c.k, ev.target.value, div); });
      if (sin) sin.addEventListener('click', () => { sin.classList.add('activo'); fijar(c, c.k, '', div); });
      div.addEventListener('click', ev => { const b = ev.target.closest('[data-c]'); if (!b) return; inp.value = b.dataset.c; if (sin) sin.classList.remove('activo'); fijar(c, c.k, b.dataset.c, div); });
    }
  });
}

let estTipo = 'biblia';
let muestra = null;
const MUESTRAS = {
  biblia: () => { const t = bib && bib.texto[42] && bib.texto[42][2] ? bib.texto[42][2][15] : 'Porque de tal manera amó Dios al mundo…'; return { texto: t, titulo: '', ref: refConVersion('Juan 3:16'), estilo: 'biblia' }; },
  canto: () => ({ texto: 'Santo es el Señor\ny digno de adoración\nmi corazón entrego a ti\nSanto es el Señor', titulo: '', ref: 'Santo es el Señor', estilo: 'canto' }),
  texto: () => ({ texto: 'Bienvenidos a la casa de Dios', titulo: 'Anuncio', ref: '', estilo: 'texto' })
};
function pintarMuestra() {
  if (!muestra || !$('#tab-ajustes').classList.contains('activo')) return;
  const tipo = ['biblia', 'canto', 'texto'].includes(estTipo) ? estTipo : (estTipo === 'cinta' ? 'texto' : 'biblia');
  const cin = $('#muestraCinta').checked || estTipo === 'cinta' ? { activa: true, muestra: true, lineas: ['Reunión de jóvenes el sábado a las 6 pm', 'Ayuno congregacional el viernes', 'Bienvenidos a los visitantes'] } : { activa: false, lineas: [] };
  pintarFondo(muestra);
  muestra.contKey = null; muestra.cintaKey = null;
  pintarContenido(muestra, false, MUESTRAS[tipo](), cin);
  pintarCinta(muestra, cin);
  const v = visorPrincipal();
  $('#muestraRes').textContent = v ? 'como en su pantalla: ' + resolucion(v.win) : '';
}
function ctrlIdiomas() {
  return [
    { g: 'Cómo se ven' },
    { k: 'modo', t: 'botones', l: 'Forma', o: [['bloques', 'Un idioma debajo del otro'], ['lineas', 'Línea por línea']] },
    { k: 'tam', t: 'rango', l: 'Tamaño de las traducciones', min: 50, max: 100, step: 5, f: v => v + '%' },
    { k: 'colorPar', t: 'color', l: 'Color de la versión paralela', mini: true },
    { g: 'Traducción automática (cantos, anuncios, textos)' },
    { k: 'correo', t: 'texto', l: 'Su correo (opcional)', ph: 'nombre@gmail.com', ayuda: 'Necesita internet. Sin correo se pueden traducir unas 5.000 letras por día; con correo, 50.000. Todo lo traducido queda guardado y después funciona sin internet.' }
  ];
}
function htmlListaIdiomas() {
  const opsBib = c => '<option value="">Traducción automática</option>' + D.biblias.filter(b => b.idioma === c).map(b => '<option value="' + esc(b.id) + '">' + esc(b.id + ' · ' + b.nombre) + '</option>').join('');
  const libres = Object.keys(IDIOMAS_DISP).filter(c => !cfg.idiomas.lista.some(l => l.c === c));
  return '<h4 class="grupo">Idiomas (cada uno tiene su propio botón en “En vivo”)</h4>' +
    cfg.idiomas.lista.map((l, i) => '<div class="idioma-fila" data-i="' + i + '"><b>' + banderaIdioma(l.c) + ' ' + esc(nombreIdioma(l.c)) + '</b>' +
      '<label class="nota">Color <input type="color" class="id-col" value="' + l.col + '"></label>' +
      '<label class="nota">Biblia <select class="campo id-bib">' + opsBib(l.c).replace('value="' + esc(l.bib) + '"', 'value="' + esc(l.bib) + '" selected') + '</select></label>' +
      '<span class="id-acc"><button class="btn mini id-sub" title="Subir">↑</button><button class="btn mini id-baj" title="Bajar">↓</button><button class="btn mini peligro id-del" title="Quitar idioma">×</button></span></div>').join('') +
    '<div class="fila"><select class="campo" id="idNuevo" style="max-width:240px">' + libres.map(c => '<option value="' + c + '">' + banderaIdioma(c) + ' ' + esc(nombreIdioma(c)) + '</option>').join('') + '</select><button class="btn primario" id="idAgregar">+ Agregar idioma</button></div>' +
    '<p class="nota">Para que los versículos salgan exactos en otro idioma, agregue esa Biblia en Biblia → Versiones… (por ejemplo King James en inglés o Louis Segond en francés) y elíjala aquí.</p>';
}
function pintarControlesEstilo() {
  $$('#estTipo button').forEach(b => b.classList.toggle('activo', b.dataset.t === estTipo));
  if (estTipo === 'idiomas') {
    $('#estTemas').innerHTML = '<span class="nota">En el panel “En vivo” cada idioma tiene su botón: tóquelos uno por uno para ir agregando idiomas (se muestran en ese orden). La tecla <b>I</b> los apaga todos.</span>';
    $('#estAcciones').style.display = 'none';
    construirControles($('#estControles'), ctrlIdiomas(), () => cfg.idiomas, () => refrescarTodo());
    $('#estControles').insertAdjacentHTML('afterbegin', htmlListaIdiomas());
    const L = cfg.idiomas.lista, rehacer = () => { guardarCfg(); pintarBotonesIdioma(); refrescarTodo(); pintarControlesEstilo(); };
    $$('#estControles .idioma-fila').forEach(f => {
      const i = +f.dataset.i;
      $('.id-col', f).addEventListener('input', ev => { L[i].col = ev.target.value; guardarCfg(); pintarBotonesIdioma(); refrescarTodo(); });
      $('.id-bib', f).addEventListener('change', ev => { L[i].bib = ev.target.value; guardarCfg(); refrescarTodo(); });
      $('.id-sub', f).addEventListener('click', () => { if (i > 0) { [L[i - 1], L[i]] = [L[i], L[i - 1]]; rehacer(); } });
      $('.id-baj', f).addEventListener('click', () => { if (i < L.length - 1) { [L[i + 1], L[i]] = [L[i], L[i + 1]]; rehacer(); } });
      $('.id-del', f).addEventListener('click', () => { idiomasOn = idiomasOn.filter(c => c !== L[i].c); L.splice(i, 1); rehacer(); });
    });
    const add = $('#idAgregar'); if (add) add.addEventListener('click', () => { const c = $('#idNuevo').value; if (!c) return; const col = ['#c9f2c7', '#ffc9de', '#d6c9ff', '#c9ecff', '#ffd9b3'][L.length % 5]; L.push({ c, col, bib: (D.biblias.find(b => b.idioma === c) || {}).id || '' }); rehacer(); aviso(nombreIdioma(c) + ' agregado: ya tiene su botón en “En vivo”.'); });
    $('#estControles').insertAdjacentHTML('beforeend', '<div class="fila"><button class="btn" id="idPreparar">Traducir ahora lo que está en la lista</button><button class="btn" id="idCorregir">Corregir traducciones de lo que está en pantalla</button></div>');
    $('#idPreparar').addEventListener('click', () => { const n = prepararNav(); aviso(n ? 'Traduciendo ' + n + ' líneas… quedan guardadas para usar sin internet.' : 'Todo lo de la lista ya está traducido.'); });
    $('#idCorregir').addEventListener('click', editarTraducciones);
    pintarMuestra(); return;
  }
  const esCinta = estTipo === 'cinta';
  $('#estTemas').innerHTML = esCinta ? '' : '<span class="nota">Temas rápidos:</span>' + TEMAS.map((t, i) => '<button class="btn mini tema" data-i="' + i + '" style="font-family:\'' + t.e.fuente + '\'">' + esc(t.n) + '</button>').join('');
  $('#estAcciones').style.display = esCinta ? 'none' : '';
  construirControles($('#estControles'), esCinta ? CTRL_CINTA : CTRL_TEXTO, () => esCinta ? cfg : cfg.estilos[estTipo], () => refrescarTodo());
  pintarMuestra();
}
function iniciarAjustes() {
  // vista previa con su propio fondo y texto de ejemplo
  muestra = crearEscena($('#muestra'), document, false);
  muestra.esMuestra = true;
  new ResizeObserver(() => pintarMuestra()).observe($('#muestra'));
  $('#muestraCinta').addEventListener('change', pintarMuestra);
  $('#estTipo').addEventListener('click', ev => { const b = ev.target.closest('[data-t]'); if (!b) return; estTipo = b.dataset.t; pintarControlesEstilo(); });
  $('#estTemas').addEventListener('click', ev => {
    const b = ev.target.closest('.tema'); if (!b) return;
    Object.assign(cfg.estilos[estTipo], TEMAS[+b.dataset.i].e); guardarCfg(); pintarControlesEstilo(); refrescarTodo();
    aviso('Tema “' + TEMAS[+b.dataset.i].n + '” aplicado a ' + { biblia: 'la Biblia', canto: 'los cantos', texto: 'los textos' }[estTipo] + '.');
  });
  $('#estTodos').addEventListener('click', () => {
    if (!confirmar('¿Usar este mismo estilo para la Biblia, los cantos y los textos?')) return;
    for (const t of ['biblia', 'canto', 'texto']) cfg.estilos[t] = Object.assign({}, cfg.estilos[estTipo]);
    guardarCfg(); refrescarTodo(); aviso('Listo: los tres usan el mismo estilo.');
  });
  $('#estReset').addEventListener('click', () => {
    if (!confirmar('¿Volver al estilo original de ' + { biblia: 'la Biblia', canto: 'los cantos', texto: 'los textos' }[estTipo] + '?')) return;
    cfg.estilos[estTipo] = Object.assign({}, CFG_DEF.estilos[estTipo]); guardarCfg(); pintarControlesEstilo(); refrescarTodo();
  });
  construirControles($('#pantControles'), CTRL_PANTALLA, () => cfg, k => {
    if (k === 'liviano') { for (const e of escenas().concat([muestra])) e.fondoKey = null; pintar(false); }
    if (k === 'version' && bibSel.b >= 0) { const i = nav.i, o = nav.origen; bibIr(bibSel.b, bibSel.c, -1); if (i >= 0 && o === 'biblia') { nav.i = i; nav.alMostrar(i); } }
    refrescarTodo();
  });
  pintarControlesEstilo();
  $('#ajYtKey').value = cfg.ytKey || '';
  $('#ajYtKey').addEventListener('input', ev => { cfg.ytKey = ev.target.value.trim(); guardarCfg(); });
  $('#ajYtAyuda').addEventListener('click', ayudaClave);
  $('#ajExportar').addEventListener('click', () => {
    const datos = { app: 'Lumbrera', version: 7, fecha: new Date().toISOString(), cfg, mis, anuncios, predicadores, bosquejos, cantosHist };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(datos)], { type: 'application/json' }));
    a.download = 'lumbrera-copia-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  });
  $('#ajImportar').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'Lumbrera') throw new Error('archivo');
      if (!confirmar('Esto reemplaza sus cantos propios, anuncios y estilos por los de la copia. ¿Continuar?')) return;
      store.set('cfg', d.cfg || {}); store.set('anuncios', d.anuncios || []);
      if (d.predicadores) store.set('predicadores', d.predicadores); if (d.bosquejos) store.set('bosquejos', d.bosquejos); if (d.cantosHist) store.set('cantosHist', d.cantosHist);
      await idb.vaciar('cantos'); await idb.ponerVarios('cantos', d.mis || []);
      location.reload();
    } catch (e) { aviso('Ese archivo no es una copia de Lumbrera.'); }
    ev.target.value = '';
  });
}

/* ---------- se adapta al tamaño de la pantalla de proyección ---------- */
function resolucion(w) { try { const r = w.devicePixelRatio || 1; return Math.round(w.innerWidth * r) + '×' + Math.round(w.innerHeight * r); } catch (e) { return ''; } }
function adaptarMonitor() {
  const v = visorPrincipal();
  let ratio = 16 / 9, txt = '';
  if (v) { try { const W = v.win.innerWidth, H = v.win.innerHeight; if (W > 50 && H > 50) { ratio = W / H; txt = resolucion(v.win); } } catch (e) {} }
  ratio = Math.min(Math.max(ratio, 1.2), 2.4);
  $('#monitor').style.aspectRatio = ratio.toFixed(4);
  $('#muestra').style.aspectRatio = ratio.toFixed(4);
  $('#vivoRes').textContent = txt;
  $('#vivoRes').style.display = txt ? '' : 'none';
}

/* ================= UI general ================= */
function activarTab(t) {
  $$('#menu button').forEach(b => b.classList.toggle('activo', b.dataset.tab === t));
  $$('.tab').forEach(x => x.classList.toggle('activo', x.id === 'tab-' + t));
  [...document.body.classList].filter(c => c.startsWith('tab-')).forEach(c => document.body.classList.remove(c)); document.body.classList.add('tab-' + t);
  store.set('tab', t);
  if (t === 'biblia') setTimeout(() => $('#bibRef').focus(), 0);
  if (t === 'cantos') { if (cantosSinDibujar) listarCantos(); setTimeout(() => $('#canBuscar').focus(), 0); }
  if (t === 'video') setTimeout(() => $('#ytBuscar').focus(), 0);
  if (t === 'ajustes') setTimeout(pintarMuestra, 0);
  if (t === 'afinador') setTimeout(afAlAbrir, 0);
  setTimeout(pausarFondos, 0);
}
// "Más controles" recuerda si quedó abierto; los menús "Más" se cierran al tocar afuera o al elegir algo
(function () {
  const m = $('#masVivo'); if (m) { m.open = !!store.get('masVivo', false); m.addEventListener('toggle', () => store.set('masVivo', m.open)); }
  document.addEventListener('click', ev => { $$('details.menu-mas[open]').forEach(d => { if (!d.contains(ev.target) || ev.target.closest('.menu-lista .btn')) d.open = false; }); });
})();
$('#menu').addEventListener('click', ev => { const b = ev.target.closest('[data-tab]'); if (b) activarTab(b.dataset.tab); });
function abrirManual() { const w = window.open('Manual/Manual%20de%20Lumbrera.html', 'lumbrera_manual'); if (!w) aviso('Abra la carpeta “Manual” y haga doble clic en “Manual de Lumbrera”.', 7000); }
$('#pieManual').addEventListener('click', abrirManual);
$('#pieAcerca').addEventListener('click', () => acercaDe(UI && UI.lang && ACERCA[UI.lang] ? UI.lang : 'es'));

function abrirModal(html) { $('#modalCaja').innerHTML = html; $('#modal').classList.remove('oculto'); }
function cerrarModal() { $('#modal').classList.add('oculto'); $('#modalCaja').innerHTML = ''; $('#modalCaja').classList.remove('ancho'); }
$('#modal').addEventListener('click', ev => { if (ev.target.id === 'modal' || ev.target.closest('[data-cerrar]')) cerrarModal(); });
function confirmar(msg) { return window.confirm(msg); }
let avisoT;
function aviso(msg, ms = 3500) { const a = $('#aviso'); a.textContent = msg; a.classList.remove('oculto'); clearTimeout(avisoT); avisoT = setTimeout(() => a.classList.add('oculto'), ms); }

/* ================= ACERCA DE LUMBRERA (creador) ================= */
const ACERCA = {
  es: { tab: 'Español', h: 'Acerca de Lumbrera', ver: 'Versión', cerrar: 'Cerrar',
    lema: '«Lámpara es a mis pies tu palabra, y lumbrera a mi camino.»', lemaRef: 'Salmo 119:105',
    intro: '<b>Lumbrera</b> es un programa de proyección para la iglesia, creado para servir al pueblo de Dios en cada momento del culto: la lectura de las Escrituras, la alabanza, los anuncios, los videos y la predicación. Reúne en un solo lugar todo lo que la congregación necesita ver y oír, para que nada distraiga de lo esencial: la Palabra de Dios y la adoración.',
    secciones: [
      ['El nombre', 'Su nombre nace del Salmo 119:105. Una lumbrera no brilla para sí misma: existe para que otros puedan ver. Esa es la vocación de este programa: ser una luz discreta al servicio de la Palabra, que alumbre el camino de cada persona que entra al templo, sin importar su idioma ni su edad.'],
      ['Cómo nació', 'Lumbrera nació de una necesidad concreta: el programa de proyección que usaba nuestra iglesia había quedado atrás frente a las nuevas tecnologías. Lo que comenzó como el deseo de actualizarlo se convirtió en una visión más grande: construir desde cero una herramienta moderna, sencilla y liviana, que cualquier servidor pueda usar con confianza, aun en la computadora más humilde y sin depender de internet.'],
      ['Lo que hace', 'Proyecta al instante versículos y cantos; muestra la Palabra en varios idiomas; traduce en vivo lo que se predica, para que nadie quede fuera del mensaje; acompaña la prédica con música; se maneja desde un celular; y lleva el culto más allá de las paredes del templo por medio de la transmisión en vivo. Cada función fue pensada con un mismo propósito: que la tecnología sirva al Evangelio, y no al revés.'],
      ['Un programa para bendecir', 'Lumbrera no se hizo para competir ni para vender, sino para bendecir. Es una ofrenda para la iglesia, entregada con gratitud a Dios, con el anhelo de que en cada congregación donde se use la Palabra brille con claridad y las vidas sean alcanzadas.'],
      ['Con gratitud', 'Antes de ser un programa, Lumbrera es una historia de gracia. Gracias, primero, a Dios, porque de Su mano llegó la luz que sacó mi vida del camino del pecado y me llamó a Su servicio. Gracias a mi madre, cuyas oraciones nunca dejaron de buscarme, aun cuando yo me había alejado; su fe fue una lámpara que nunca se apagó. Gracias a mi familia, que con paciencia, perdón y amor me sostuvo hasta que pude levantar la mirada y volver a casa.'],
      ['Un testimonio de gracia', 'Hoy soy un servidor de Dios, y esta obra es mi manera de devolver lo recibido. Cada versículo que se proyecta, cada canto que se eleva y cada palabra traducida para un hermano que no habla nuestro idioma son un paso para que la voluntad de Dios siga manifestándose en la vida de cada uno. Que Lumbrera sea también una prueba de lo que somos capaces cuando caminamos en los caminos de Dios: si Él pudo transformar mi vida, puede hacer grandes cosas en cualquiera que se le entregue. Y si alguien en esta lectura siente que necesita ese cambio, que sepa que nunca es tarde para volver.']
    ],
    verso: '«Así alumbre vuestra luz delante de los hombres, para que vean vuestras buenas obras, y glorifiquen a vuestro Padre que está en los cielos.»', ref: 'Mateo 5:16',
    creador: 'Creador', origen: 'Nicaragüense por gracia de Dios',
    creadorTxt: 'Lumbrera es un desarrollo personal, realizado con dedicación, muchas horas de trabajo y amor por la obra del Señor. Cada detalle fue pensado en los hermanos que sirven detrás de la pantalla y en quienes la miran desde las bancas.',
    contacto: 'Si desea proponer una mejora, pedir una nueva función o contar cómo Lumbrera ha sido de bendición en su iglesia, escriba a', contacto2: 'Toda sugerencia es bienvenida y se tiene en cuenta para las próximas actualizaciones. Si algo le ofende, con todo respeto le pido que me escriba; lo recibiré con un corazón humilde.',
    gloria: 'A Dios sea toda la gloria.' },
  en: { tab: 'English', h: 'About Lumbrera', ver: 'Version', cerrar: 'Close',
    lema: '“Thy word is a lamp unto my feet, and a light unto my path.”', lemaRef: 'Psalm 119:105',
    intro: '<b>Lumbrera</b> is church presentation software created to serve God’s people in every moment of worship: the reading of Scripture, praise, announcements, videos and preaching. It brings together in one place everything the congregation needs to see and hear, so that nothing distracts from what matters most: the Word of God and worship.',
    secciones: [
      ['The name', '“Lumbrera” is the Spanish word for the light in Psalm 119:105. A light does not shine for itself; it exists so that others may see. That is the calling of this program: to be a quiet light in the service of the Word, lighting the way for everyone who walks into the sanctuary, whatever their language or age.'],
      ['How it began', 'Lumbrera was born out of a real need: the projection software our church relied on had fallen behind today’s technology. What started as a wish to update it grew into a larger vision: to build, from the ground up, a modern, simple and lightweight tool that any volunteer can use with confidence, even on the most modest computer and without depending on the internet.'],
      ['What it does', 'It projects verses and songs instantly; displays the Word in several languages; translates the sermon live, so that no one is left out of the message; supports the preaching with background music; can be operated from a phone; and carries the service beyond the walls of the church through live streaming. Every feature was designed with one purpose: that technology should serve the Gospel, and not the other way around.'],
      ['A program to bless', 'Lumbrera was not made to compete or to sell, but to bless. It is an offering to the Church, given with gratitude to God, in the hope that in every congregation where it is used, the Word will shine clearly and lives will be reached.'],
      ['With gratitude', 'Before it was a program, Lumbrera was a story of grace. First, thanks to God, whose hand brought the light that lifted my life out of the path of sin and called me into His service. Thanks to my mother, whose prayers never stopped searching for me, even when I had wandered away; her faith was a lamp that never went out. Thanks to my family, who held me with patience, forgiveness and love until I could lift my eyes and come home.'],
      ['A testimony of grace', 'Today I am a servant of God, and this work is my way of giving back what I have received. Every verse projected, every song lifted and every word translated for a brother who does not speak our language is a step toward God’s will being made known in each life. May Lumbrera also be proof of what we are capable of when we walk in God’s ways: if He could transform my life, He can do great things in anyone who surrenders to Him. And if someone reading this feels they need that change, may they know it is never too late to return.']
    ],
    verso: '“Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.”', ref: 'Matthew 5:16',
    creador: 'Created by', origen: 'Nicaraguan by the grace of God',
    creadorTxt: 'Lumbrera is a personal project, built with dedication, many hours of work and love for the Lord’s work. Every detail was designed with two groups in mind: the volunteers who serve behind the screen, and the people who watch it from the pews.',
    contacto: 'To suggest an improvement, request a new feature, or share how Lumbrera has been a blessing to your church, please write to', contacto2: 'Every suggestion is welcome and is taken into account for future updates. If something offends you, I respectfully ask you to write to me; I will receive it with a humble heart.',
    gloria: 'To God be all the glory.' },
  fr: { tab: 'Français', h: 'À propos de Lumbrera', ver: 'Version', cerrar: 'Fermer',
    lema: '« Ta parole est une lampe à mes pieds, et une lumière sur mon sentier. »', lemaRef: 'Psaume 119.105',
    intro: '<b>Lumbrera</b> est un logiciel de projection créé pour servir le peuple de Dieu à chaque moment du culte : la lecture des Écritures, la louange, les annonces, les vidéos et la prédication. Il réunit en un seul endroit tout ce que l’assemblée a besoin de voir et d’entendre, afin que rien ne détourne de l’essentiel : la Parole de Dieu et l’adoration.',
    secciones: [
      ['Le nom', '« Lumbrera » est le mot espagnol pour la lumière du Psaume 119.105. Une lumière ne brille pas pour elle-même : elle existe pour que d’autres puissent voir. C’est la vocation de ce logiciel : être une lumière discrète au service de la Parole, qui éclaire le chemin de chaque personne qui entre dans l’église, quelle que soit sa langue ou son âge.'],
      ['Comment il est né', 'Lumbrera est né d’un besoin concret : le logiciel de projection qu’utilisait notre église n’était plus à la hauteur des nouvelles technologies. Ce qui a commencé comme le désir de le moderniser est devenu une vision plus grande : bâtir, à partir de zéro, un outil moderne, simple et léger, que tout serviteur peut utiliser avec confiance, même sur l’ordinateur le plus modeste et sans dépendre d’Internet.'],
      ['Ce qu’il fait', 'Il projette instantanément versets et chants ; affiche la Parole en plusieurs langues ; traduit la prédication en direct, pour que personne ne reste en dehors du message ; accompagne la prédication en musique ; se pilote depuis un téléphone ; et porte le culte au-delà des murs de l’église grâce à la diffusion en direct. Chaque fonction a été pensée dans un seul but : que la technologie serve l’Évangile, et non l’inverse.'],
      ['Un logiciel pour bénir', 'Lumbrera n’a pas été fait pour concurrencer ni pour vendre, mais pour bénir. C’est une offrande pour l’Église, donnée avec reconnaissance à Dieu, dans l’espoir que, dans chaque assemblée où il sera utilisé, la Parole brille avec clarté et que des vies soient touchées.'],
      ['Avec reconnaissance', 'Avant d’être un logiciel, Lumbrera est une histoire de grâce. Merci, d’abord, à Dieu, dont la main a apporté la lumière qui a sorti ma vie du chemin du péché et m’a appelé à Son service. Merci à ma mère, dont les prières n’ont jamais cessé de me chercher, même lorsque je m’étais éloigné ; sa foi a été une lampe qui ne s’est jamais éteinte. Merci à ma famille, qui m’a soutenu avec patience, pardon et amour jusqu’à ce que je puisse relever les yeux et rentrer à la maison.'],
      ['Un témoignage de grâce', 'Aujourd’hui je suis serviteur de Dieu, et cette œuvre est ma manière de rendre ce que j’ai reçu. Chaque verset projeté, chaque chant élevé et chaque parole traduite pour un frère qui ne parle pas notre langue sont un pas vers la manifestation de la volonté de Dieu dans chaque vie. Que Lumbrera soit aussi la preuve de ce que nous pouvons accomplir lorsque nous marchons dans les voies de Dieu : s’Il a pu transformer ma vie, Il peut accomplir de grandes choses en quiconque se remet à Lui. Et si quelqu’un qui lit ceci sent qu’il a besoin de ce changement, qu’il sache qu’il n’est jamais trop tard pour revenir.']
    ],
    verso: '« Que votre lumière luise ainsi devant les hommes, afin qu’ils voient vos bonnes œuvres, et qu’ils glorifient votre Père qui est dans les cieux. »', ref: 'Matthieu 5.16',
    creador: 'Créateur', origen: 'Nicaraguayen par la grâce de Dieu',
    creadorTxt: 'Lumbrera est un projet personnel, réalisé avec dévouement, de nombreuses heures de travail et un profond amour pour l’œuvre du Seigneur. Chaque détail a été pensé pour les frères et sœurs qui servent derrière l’écran, et pour ceux qui le regardent depuis les bancs.',
    contacto: 'Pour proposer une amélioration, demander une nouvelle fonction ou raconter comment Lumbrera a été une bénédiction pour votre église, écrivez à', contacto2: 'Toute suggestion est la bienvenue et sera prise en compte pour les prochaines mises à jour. Si quelque chose vous offense, je vous prie avec respect de m’écrire ; je le recevrai avec un cœur humble.',
    gloria: 'À Dieu soit toute la gloire.' }
};
const CREADOR = 'Kenani Habacuc Abraham Castellon', CORREO = 'khcaste@gmail.com';
function acercaDe(lang) {
  lang = lang || 'es'; const A = ACERCA[lang];
  const ver = ($('.marca .ver') || {}).textContent || '';
  abrirModal('<div class="acerca">' +
    '<div class="ac-tabs">' + Object.keys(ACERCA).map(k => '<button class="btn mini' + (k === lang ? ' activo' : '') + '" data-ac="' + k + '">' + ACERCA[k].tab + '</button>').join('') + '</div>' +
    '<div class="ac-cab"><svg viewBox="0 0 24 24" class="ac-logo"><path d="M12 2c2.5 3 4 5.2 4 7.3A4 4 0 0 1 12 13.5a4 4 0 0 1-4-4.2C8 7.2 9.5 5 12 2z" fill="currentColor"/><path d="M6 15h12l-1.2 3.5a2 2 0 0 1-1.9 1.5H9.1a2 2 0 0 1-1.9-1.5L6 15z" fill="currentColor" opacity=".55"/><rect x="9" y="20.6" width="6" height="1.4" rx=".7" fill="currentColor" opacity=".55"/></svg><div><h2>' + A.h + '</h2><small>' + esc(ver.replace(/^[·\s]*versión/i, A.ver)) + '</small></div></div>' +
    '<blockquote class="ac-lema">' + A.lema + '<cite>' + A.lemaRef + '</cite></blockquote>' +
    '<p>' + A.intro + '</p>' +
    A.secciones.map(x => '<h4>' + x[0] + '</h4><p>' + x[1] + '</p>').join('') +
    '<blockquote>' + A.verso + '<cite>' + A.ref + '</cite></blockquote>' +
    '<div class="ac-creador"><small>' + A.creador + '</small><b>' + CREADOR + '</b><i>' + A.origen + '</i></div>' +
    '<p>' + A.creadorTxt + '</p>' +
    '<p>' + A.contacto + ' <a href="mailto:' + CORREO + '?subject=Lumbrera">' + CORREO + '</a>. ' + A.contacto2 + '</p>' +
    '<p class="ac-gloria">' + A.gloria + '</p>' +
    '<div class="fila" style="justify-content:flex-end"><button class="btn primario" data-cerrar>' + A.cerrar + '</button></div></div>');
  $$('[data-ac]').forEach(b => b.addEventListener('click', () => acercaDe(b.dataset.ac)));
}
function ayuda() {
  const pasos = (lista) => '<ol class="nota" style="margin:6px 0 0 18px;padding:0;line-height:1.5">' + lista.map(x => '<li>' + x + '</li>').join('') + '</ol>';
  const seccion = (t, cuerpo) => '<h3 style="margin:16px 0 4px;font-size:15px">' + t + '</h3>' + cuerpo;
  const atajos = [['→  ↓  Espacio  AvPág', 'Siguiente versículo o estrofa'], ['←  ↑  RePág', 'Anterior'], ['1 … 9', 'Ir a la estrofa número (en cantos)'], ['N', 'Pantalla negra (y volver)'], ['C  o  Esc', 'Quitar el texto (deja el fondo)'], ['F2', 'Ir a la Biblia y escribir cita'], ['F3', 'Ir a buscar canto'], ['F4', 'Ir a buscar en YouTube'], ['I', 'Quitar todos los idiomas'], ['L', 'Logo en la esquina'], ['W', 'Pantalla de bienvenida'], ['S', 'Traducción en vivo (encender / apagar)'], ['Doble clic en la pantalla de proyección', 'Pantalla completa']];
  abrirModal('<h2>Cómo usar Lumbrera</h2>' +
    '<p class="nota">Esta es una guía corta. El <b>Manual</b> (botón con libro, abajo de la barra izquierda) tiene todo con imágenes, paso a paso, en 18 capítulos.</p>' +
    seccion('Antes del culto', pasos([
      'Abra Lumbrera con <b>“Abrir Lumbrera”</b> (Windows) o <b>“Abrir Lumbrera (Mac o Linux)”</b> (Mac). Revise que arriba diga la versión nueva.',
      'Conecte la TV y toque <b>Pantalla de proyección</b>. Arrástrela a la TV y haga doble clic (o F11) para pantalla completa.',
      'En Windows: <b>Windows + P → Extender</b>. En Mac: Ajustes del Sistema → Pantallas → <b>Extender</b>.'])) +
    seccion('Durante el culto', pasos([
      '<b>Biblia:</b> escriba la cita (Juan 3:16) o unas palabras, toque el versículo y use Siguiente.',
      '<b>Cantos:</b> busque el canto y toque la estrofa. Los números 1 a 9 van directo a una estrofa.',
      '<b>Videos:</b> busque en YouTube y toque la imagen para proyectarlo, o 🎵 <b>De fondo</b> para que solo suene. Con el video en pantalla tiene barra de avance, ⏪ 10 s / 10 s ⏩ y 📌 <b>Marcar coro</b> / ↩ <b>Ir al coro</b> (también desde el celular).',
      '<b>Anuncios:</b> escriba en la cinta, o un texto grande con cuenta regresiva.',
      '<b>Traducción:</b> encienda EN o FR y 🎙 <b>Traducción en vivo</b> para que se traduzca lo que dice el predicador.',
      '<b>Versículos y cantos:</b> toque 📖 <b>Traducir versículos</b> para que también salgan en los idiomas encendidos, en la pantalla de proyección. Es independiente de la traducción en vivo; vuelva a tocarlo para dejarlos solo en español.',
      '<b>Fondos y Estilo:</b> cambie el fondo con un toque, y la letra, colores y temas en Estilo.'])) +
    seccion('Otras funciones', pasos([
      '<b>📱 Celular:</b> maneje Lumbrera desde el celular, tablet u otra computadora con el mismo WiFi (código QR y PIN).',
      '<b>🎤 Auto-tune:</b> corrige la afinación de la voz de los cantantes (conexión a la consola en el manual, capítulo 16).',
      '<b>🎵 Músicos:</b> pantalla para los músicos con la estrofa, la siguiente, el tono y la hora.',
      '<b>🔴 Transmitir:</b> transmisión en vivo a Facebook o YouTube, con OBS.'])) +
    seccion('Atajos del teclado', '<table>' +
      atajos.map(r => '<tr><td>' + r[0].split('  ').map(k => '<kbd>' + esc(k) + '</kbd>').join(' ') + '</td><td>' + esc(r[1]) + '</td></tr>').join('') +
      '</table>') +
    '<p class="nota" style="margin-top:12px">En la Biblia puede escribir citas abreviadas: <b>jn 3 16</b>, <b>1 co 13:4-7</b>, <b>sal 23</b>. Para buscar palabras use la segunda línea (ej.: <b>la paga del pecado</b>). Los atajos también funcionan con la pantalla de proyección seleccionada.</p>' +
    '<div class="fila" style="justify-content:flex-end"><button class="btn primario" data-cerrar>Entendido</button></div>');
}
$('.marca').addEventListener('click', () => acercaDe('es'));
$('#btnAyuda').addEventListener('click', ayuda);
$('#btnAbrirVisor').addEventListener('click', () => {
  const v = visorPrincipal();
  if (v) { try { v.win.focus(); } catch (e) {} aviso('La pantalla de proyección ya está abierta. Arrástrela a la pantalla del público y haga doble clic para pantalla completa.', 6000); return; }
  if (abrirVisor()) aviso('Arrastre la ventana nueva a la pantalla del público y haga doble clic sobre ella (o F11) para pantalla completa.', 8000);
});
$('#btnTraduccion').addEventListener('click', () => {
  const v = visorTraduccion();
  prepararTraductores();
  if (v) { try { v.win.focus(); } catch (e) {} aviso('La pantalla de traducción ya está abierta.', 4000); return; }
  if (!hayIdiomas() && cfg.idiomas.lista[0]) alternarIdioma(cfg.idiomas.lista[0].c);   // sin idioma no hay nada que mostrar
  if (abrirVisor({ modo: 'traduccion', nombre: 'lumbrera_traduccion_' + Date.now() })) {
    setTimeout(refrescarTodo, 300);
    aviso(hayIdiomas() ? 'Pantalla de traducción abierta: muestra solo lo que predica el pastor, traducido a ' + idiomasActivos().map(l => l.toUpperCase()).join(' y ') + '. Versículos y cantos siguen en la pantalla de proyección. Arrástrela a su TV y doble clic = pantalla completa.' : 'Pantalla de traducción abierta. Toque 🇬🇧 EN o 🇫🇷 FR para elegir el idioma (mientras tanto no muestra nada).', 9000);
  }
});
$('#btnVersTrad').addEventListener('click', () => {
  if (!cfg.idiomas.versiculos && !hayIdiomas() && cfg.idiomas.lista[0]) alternarIdioma(cfg.idiomas.lista[0].c);   // hace falta un idioma encendido
  cfg.idiomas.versiculos = !cfg.idiomas.versiculos;
  guardarCfg(); prepararTraductores(); pintarBotonesIdioma(); refrescarTodo();
  aviso(cfg.idiomas.versiculos ? 'Versículos y cantos: se muestran también en los idiomas encendidos, en la pantalla de proyección. La pantalla de traducción no cambia.' : 'Versículos y cantos: vuelven a salir solo en español.', 6000);
});
$('#cSig').addEventListener('click', siguiente);
$('#cAnt').addEventListener('click', anterior);
$('#cLimpiar').addEventListener('click', limpiar);
$('#cNegro').addEventListener('click', alternarNegro);

function teclas(ev, desdeVisor) {
  const t = ev.target;
  const escribiendo = !desdeVisor && t && (t.tagName === 'INPUT' && !['range', 'checkbox', 'color', 'file'].includes(t.type) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  if (!$('#modal').classList.contains('oculto')) { if (ev.key === 'Escape') cerrarModal(); return; }
  if (ev.key === 'F2') { ev.preventDefault(); activarTab('biblia'); $('#bibRef').select(); return; }
  if (ev.key === 'F3') { ev.preventDefault(); activarTab('cantos'); $('#canBuscar').select(); return; }
  if (ev.key === 'F4') { ev.preventDefault(); activarTab('video'); $('#ytBuscar').select(); return; }
  if (escribiendo) {
    if (ev.key === 'Escape') t.blur();
    if (t.id === 'bibRef' && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && nav.items.length && $('#bibSug').classList.contains('oculto')) { ev.preventDefault(); t.blur(); }
    return;
  }
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const k = ev.key;
  if (k === 'ArrowRight' || k === 'ArrowDown' || k === ' ' || k === 'PageDown') { ev.preventDefault(); siguiente(); }
  else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { ev.preventDefault(); anterior(); }
  else if (k === 'n' || k === 'N' || k === 'b' || k === 'B') alternarNegro();
  else if (k === 'c' || k === 'C' || k === 'Escape') limpiar();
  else if (k === 'i' || k === 'I') alternarIdiomas();
  else if (k === 'l' || k === 'L') alternarLogo();
  else if (k === 'w' || k === 'W') mostrarBienvenida();
  else if (k === 's' || k === 'S') alternarSub();
  else if (/^[1-9]$/.test(k) && nav.origen === 'canto') ir(+k - 1);
  else if (k === 'Home' && nav.items.length) { ev.preventDefault(); ir(0); }
  else if (k === 'End' && nav.items.length) { ev.preventDefault(); ir(nav.items.length - 1); }
}
document.addEventListener('keydown', ev => teclas(ev, false));

/* ================= CAPAS EXTRA (imagen, logo, franja) ================= */
const medios = new Map();        // imágenes guardadas en la compu: id -> blob (logo, bienvenida, QR, diapositivas)
function srcDe(e, ref) {
  if (!ref) return '';
  if (!String(ref).startsWith('idb:')) return ref;
  const id = ref.slice(4); const b = medios.get(id); if (!b) return '';
  e.urls = e.urls || new Map();
  if (!e.urls.has(id)) e.urls.set(id, e.win.URL.createObjectURL(b));
  return e.urls.get(id);
}
function pintarImagen(e) {
  const on = vivo.tipo === 'imagen';
  const key = on ? vivo.src + '|' + vivo.ajuste : '';
  if (e.imgKey === key) return; e.imgKey = key;
  e.imgCapa.classList.toggle('oculto', !on);
  if (on) { e.imgCapa.style.backgroundImage = 'url("' + srcDe(e, vivo.src) + '")'; e.imgCapa.style.backgroundSize = vivo.ajuste || 'contain'; }
}
let logoVivo = false;
let franjaVivo = { activa: false, nombre: '', cargo: '', tema: '' };
let franjaTimer = null;
function pintarCapas(e) {
  const H = e.r.clientHeight || 1, W = e.r.clientWidth || 1;
  const z = zona(e, H);
  // logo en la esquina
  const L = cfg.logo;
  const tapado = (vivo.tipo === 'video' || vivo.tipo === 'youtube' || vivo.tipo === 'imagen') && L.ocultarVideo;
  const verLogo = logoVivo && !tapado;
  const lg = e.logoEsq;
  lg.style.display = verLogo ? 'block' : 'none';
  if (verLogo) {
    const src = srcDe(e, L.src); if (lg.getAttribute('src') !== src) lg.src = src;
    const m = H * 0.03 + z;
    lg.style.height = (H * L.tam / 100) + 'px';
    lg.style.opacity = L.opacidad;
    lg.style.borderRadius = L.redondo ? (H * 0.015) + 'px' : '0';
    lg.style.boxShadow = L.sombra ? '0 0.4vh 1.6vh rgba(0,0,0,.45)' : 'none';
    const cinOn = cinta.activa && cinta.lineas && cinta.lineas.length;
    const extraAbajo = cinOn && cfg.cinPos !== 'arriba' ? altoCinta(H) : 0;
    const extraArriba = cinOn && cfg.cinPos === 'arriba' ? altoCinta(H) : 0;
    lg.style.top = L.pos.startsWith('arriba') ? (m + extraArriba) + 'px' : 'auto';
    lg.style.bottom = L.pos.startsWith('abajo') ? (m + extraAbajo) + 'px' : 'auto';
    lg.style.left = L.pos.endsWith('izq') ? m + 'px' : 'auto';
    lg.style.right = L.pos.endsWith('der') ? m + 'px' : 'auto';
  }
  // franja del predicador
  const F = cfg.franja, fr = e.franja;
  const on = franjaVivo.activa && !!franjaVivo.nombre && !negro;
  fr.classList.toggle('visible', on);
  if (franjaVivo.nombre) {
    $('.fr-nom', fr).textContent = franjaVivo.nombre;
    $('.fr-car', fr).textContent = franjaVivo.cargo || '';
    $('.fr-tema', fr).textContent = franjaVivo.tema || '';
    $('.fr-car', fr).style.display = franjaVivo.cargo ? '' : 'none';
    $('.fr-tema', fr).style.display = franjaVivo.tema ? '' : 'none';
    const fs = H * F.tam / 100;
    fr.style.fontFamily = '"' + F.fuente + '", "Poppins", sans-serif';
    fr.style.fontSize = fs + 'px';
    const cinOn = cinta.activa && cinta.lineas && cinta.lineas.length;
    fr.style.bottom = (H * F.altura / 100 + z + (cinOn && cfg.cinPos !== 'arriba' ? altoCinta(H) : 0)) + 'px';
    fr.style.left = F.pos === 'der' ? 'auto' : (F.pos === 'centro' ? '50%' : (W * 0.04 + z) + 'px');
    fr.style.right = F.pos === 'der' ? (W * 0.04 + z) + 'px' : 'auto';
    fr.style.setProperty('--x0', F.pos === 'centro' ? '-50%' : '0');
    const fin = $('.fr-in', fr);
    fin.style.background = rgba(F.fondo, F.opacidad);
    fin.style.borderLeft = F.pos === 'der' ? 'none' : (fs * 0.22) + 'px solid ' + F.acento;
    fin.style.borderRight = F.pos === 'der' ? (fs * 0.22) + 'px solid ' + F.acento : 'none';
    fin.style.textAlign = F.pos === 'der' ? 'right' : (F.pos === 'centro' ? 'center' : 'left');
    $('.fr-nom', fr).style.color = F.texto;
    $('.fr-car', fr).style.color = F.acento;
    $('.fr-tema', fr).style.color = F.texto;
  }
}
function alternarLogo() { logoVivo = !logoVivo; pintar(false); $('#cLogo').classList.toggle('activo', logoVivo); }
function mostrarFranja(nombre, cargo, tema) {
  franjaVivo = { activa: true, nombre, cargo, tema };
  clearTimeout(franjaTimer);
  if (cfg.franja.segundos > 0) franjaTimer = setTimeout(() => { franjaVivo.activa = false; pintar(false); $('#cFranja').classList.remove('activo'); }, cfg.franja.segundos * 1000);
  pintar(false); $('#cFranja').classList.add('activo');
}
function alternarFranja() {
  if (franjaVivo.activa) { franjaVivo.activa = false; clearTimeout(franjaTimer); pintar(false); $('#cFranja').classList.remove('activo'); return; }
  const n = $('#frNombre').value.trim() || franjaVivo.nombre;
  if (!n) { aviso('Escriba el nombre del predicador en Palabra → Franja del predicador.'); activarTab('palabra'); return; }
  mostrarFranja(n, $('#frCargo').value.trim(), $('#frTema').value.trim());
}
function proyectarImagen(src, etq, ajuste) {
  pararCuenta();
  vivo = { tipo: 'imagen', src, ajuste: ajuste || 'contain', etq: etq || 'Imagen' };
  negro = false; pintar(false); actualizarSig(); ocultarReproductor();
}

/* ================= IDIOMAS (español · inglés · francés) ================= */
const LIBROS_EN = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth', '1 Samuel', '2 Samuel', '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther', 'Job', 'Psalms', 'Proverbs', 'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah', 'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah', 'Haggai', 'Zechariah', 'Malachi', 'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians', '2 Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians', '2 Thessalonians', '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews', 'James', '1 Peter', '2 Peter', '1 John', '2 John', '3 John', 'Jude', 'Revelation'];
const LIBROS_FR = ['Genèse', 'Exode', 'Lévitique', 'Nombres', 'Deutéronome', 'Josué', 'Juges', 'Ruth', '1 Samuel', '2 Samuel', '1 Rois', '2 Rois', '1 Chroniques', '2 Chroniques', 'Esdras', 'Néhémie', 'Esther', 'Job', 'Psaumes', 'Proverbes', 'Ecclésiaste', 'Cantique des cantiques', 'Ésaïe', 'Jérémie', 'Lamentations', 'Ézéchiel', 'Daniel', 'Osée', 'Joël', 'Amos', 'Abdias', 'Jonas', 'Michée', 'Nahum', 'Habacuc', 'Sophonie', 'Aggée', 'Zacharie', 'Malachie', 'Matthieu', 'Marc', 'Luc', 'Jean', 'Actes', 'Romains', '1 Corinthiens', '2 Corinthiens', 'Galates', 'Éphésiens', 'Philippiens', 'Colossiens', '1 Thessaloniciens', '2 Thessaloniciens', '1 Timothée', '2 Timothée', 'Tite', 'Philémon', 'Hébreux', 'Jacques', '1 Pierre', '2 Pierre', '1 Jean', '2 Jean', '3 Jean', 'Jude', 'Apocalypse'];
const LIBROS_ES = (D.biblias[0] && D.biblias[0].libros) || [];
const IDIOMAS_DISP = { en: ['Inglés', '🇬🇧'], fr: ['Francés', '🇫🇷'], pt: ['Portugués', '🇧🇷'], it: ['Italiano', '🇮🇹'], de: ['Alemán', '🇩🇪'], ht: ['Criollo haitiano', '🇭🇹'], nl: ['Neerlandés', '🇳🇱'], ro: ['Rumano', '🇷🇴'], pl: ['Polaco', '🇵🇱'], uk: ['Ucraniano', '🇺🇦'], ru: ['Ruso', '🇷🇺'], zh: ['Chino', '🇨🇳'], ko: ['Coreano', '🇰🇷'], ja: ['Japonés', '🇯🇵'], ar: ['Árabe', '🇸🇦'], he: ['Hebreo', '🇮🇱'], tl: ['Tagalo', '🇵🇭'], sw: ['Suajili', '🇰🇪'], qu: ['Quechua', '🇵🇪'] };
let idiomasOn = [];        // idiomas encendidos, en el orden en que se fueron agregando
function nombreIdioma(c) { return (IDIOMAS_DISP[c] || [c.toUpperCase()])[0]; }
function banderaIdioma(c) { return (IDIOMAS_DISP[c] || ['', '🌐'])[1]; }
function datosIdioma(c) { return cfg.idiomas.lista.find(l => l.c === c) || { c, col: '#ffffff', bib: '' }; }
function hayIdiomas() { return idiomasActivos().length > 0; }
function verTraduccion() { return !!cfg.idiomas.versiculos && hayIdiomas(); }   // versículos y cantos en los idiomas encendidos (botón 📖)
const tradMem = new Map();      // 'en|línea' -> traducción (guardadas en la compu, sirven sin internet)
const tradPend = new Set();
let colaTrad = [], trabajando = 0, avisoSinRed = 0;
async function cargarTraducciones() { try { (await idb.todos('trad')).forEach(t => tradMem.set(t.k, t.v)); } catch (e) {} }
function idiomasActivos() { return idiomasOn.filter(c => cfg.idiomas.lista.some(l => l.c === c)); }
function pedirTraduccion(linea, lang, despues) {
  const k = lang + '|' + linea;
  if (!linea.trim() || tradMem.has(k)) return;
  if (tradPend.has(k)) {   // ya estaba en la fila: si ahora es lo que está en pantalla, pasa adelante
    if (!despues) { const i = colaTrad.findIndex(x => x.k === k); if (i > 0) colaTrad.unshift(colaTrad.splice(i, 1)[0]); }
    return;
  }
  tradPend.add(k);
  if (despues) colaTrad.push({ linea, lang, k }); else colaTrad.unshift({ linea, lang, k });   // lo de la pantalla primero
  procesarColaTrad();
}
function procesarColaTrad() {
  while (colaTrad.length && trabajando < 3) {
    const it = colaTrad.shift(); trabajando++;
    traducirLinea(it.linea, it.lang)
      .then(t => { if (t) { tradMem.set(it.k, t); idb.poner('trad', { k: it.k, v: t }).catch(() => {}); programarRefresco(); } })
      .catch(err => { tradError = err.message; if (Date.now() - avisoSinRed > 60000) { avisoSinRed = Date.now(); aviso(explicarErrorTrad(err.message), 12000); } })
      .finally(() => { tradPend.delete(it.k); trabajando--; procesarColaTrad(); });
  }
}
const tradLocal = { mapa: new Map(), no: new Set(), creando: new Map() };
async function traductorLocal(lang, crear) {
  if (!('Translator' in self)) return null;
  if (tradLocal.mapa.has(lang)) return tradLocal.mapa.get(lang);
  if (tradLocal.no.has(lang)) return null;
  if (tradLocal.creando.has(lang)) return tradLocal.creando.get(lang);
  const p = (async () => {
    try {
      const conTiempo = (pr, ms) => Promise.race([pr, new Promise((_, mal) => setTimeout(() => mal(new Error('tarda')), ms))]);
      const a = await conTiempo(Translator.availability({ sourceLanguage: 'es', targetLanguage: lang }), 800);
      if (a === 'unavailable') { tradLocal.no.add(lang); return null; }
      if (a !== 'available' && !crear) return null;   // hay que bajarlo: solo al tocar un botón
      const t = await conTiempo(Translator.create({ sourceLanguage: 'es', targetLanguage: lang, monitor(m) { m.addEventListener('downloadprogress', ev => { if (ev.loaded < 1) aviso('Preparando el traductor rápido (' + lang.toUpperCase() + '): ' + Math.round(ev.loaded * 100) + '%', 2500); }); } }), crear ? 120000 : 3000);
      tradLocal.mapa.set(lang, t); return t;
    } catch (e) { if (!crear) tradLocal.no.add(lang); return null; } finally { tradLocal.creando.delete(lang); }
  })();
  tradLocal.creando.set(lang, p); return p;
}
function prepararTraductores(langs) { (langs || idiomasActivos()).forEach(l => traductorLocal(l, true)); }
let tradError = '', tradMotor = '';
function explicarErrorTrad(m) {
  if (!navigator.onLine) return 'Sin internet: solo se muestran las traducciones que ya estaban guardadas.';
  if (/LIMIT|QUOTA|WARNING|429/i.test(m)) return 'Se terminó la traducción gratis por internet de hoy. Abra Lumbrera con “Abrir Lumbrera” teniendo Google Chrome instalado (traductor rápido y sin límite), o ponga su correo en “⚙ Ajustes de traducción en vivo”.';
  return 'No se pudo traducir: ' + m;
}
async function traducirLinea(linea, lang) {
  const tl = await traductorLocal(lang, false);
  if (tl) { try { const r = await Promise.race([tl.translate(linea), new Promise(ok => setTimeout(() => ok(null), 4000))]); if (r) { tradMotor = 'rapido'; tradError = ''; return r; } } catch (e) {} }
  let q = linea; const enc = new TextEncoder();
  while (enc.encode(q).length > 480) q = q.slice(0, -8);
  const url = 'https://api.mymemory.translated.net/get?langpair=es|' + lang + '&q=' + encodeURIComponent(q) + (cfg.idiomas.correo ? '&de=' + encodeURIComponent(cfg.idiomas.correo) : '');
  const r = await fetch(url); const d = await r.json();
  const t = d && d.responseData && d.responseData.translatedText;
  if (!t || (d.responseStatus && +d.responseStatus !== 200) || /MYMEMORY WARNING|LIMIT/i.test(t)) throw new Error((d && d.responseDetails) || t || 'sin respuesta');
  tradMotor = 'internet'; tradError = '';
  return decodificar(t);
}
let refrescoT = null;
function programarRefresco() { clearTimeout(refrescoT); refrescoT = setTimeout(refrescarTodo, 40); }
function traduccion(texto, lang) {   // usa lo guardado y pide lo que falte (línea por línea)
  let falta = false;
  const out = String(texto).split('\n').map(l => {
    const s = l.trim(); if (!s) return l;
    const k = lang + '|' + s;
    if (tradMem.has(k)) return tradMem.get(k);
    pedirTraduccion(s, lang); falta = true; return '…';
  });
  return { texto: out.join('\n'), completo: !falta };
}
function versionDeIdioma(lang) { const id = datosIdioma(lang).bib; return id ? D.biblias.find(b => b.id === id) : null; }
function verso(vb, cita) {
  const ch = vb && vb.texto[cita.b] && vb.texto[cita.b][cita.c]; if (!ch) return null;
  const h = cita.h > cita.v ? cita.h : cita.v; const vs = [];
  for (let v = cita.v; v <= h; v++) if (ch[v]) vs.push(ch[v]);
  return vs.length ? vs.join(' ') : null;
}
function partesDe(c) {
  const partes = [{ texto: c.texto, lang: 'es' }];
  if (c.cita && cfg.bibParalela && (!bib || cfg.bibParalela !== bib.id)) {
    const vb = D.biblias.find(b => b.id === cfg.bibParalela); const t = verso(vb, c.cita);
    if (t) partes.push({ texto: t, lang: 'par' });
  }
  if (!verTraduccion() || !c.texto) return partes;
  for (const lang of idiomasActivos()) {
    let t = null;
    if (c.cita) { const vb = versionDeIdioma(lang); if (vb) t = verso(vb, c.cita); }
    if (t == null) t = traduccion(c.texto, lang).texto;
    partes.push({ texto: t, lang });
  }
  return partes;
}
function refIdiomas(c) {
  if (!verTraduccion() || !c.cita || !c.ref) return c.ref;
  const r = cc => ' ' + (c.cita.c + 1) + ':' + (c.cita.v + 1) + (c.cita.h > c.cita.v ? '-' + (c.cita.h + 1) : '');
  const extra = idiomasActivos().map(l => { const vb = versionDeIdioma(l); const n = l === 'en' ? LIBROS_EN[c.cita.b] : l === 'fr' ? LIBROS_FR[c.cita.b] : (vb && vb.libros !== LIBROS_ES ? vb.libros[c.cita.b] : null); return n ? n + r() : null; }).filter(Boolean);
  return [c.ref].concat(extra).join('  ·  ');
}
function oscurecer(h, k) { const [r, g, b] = hexRgb(h); const f = x => Math.round(x * k).toString(16).padStart(2, '0'); return '#' + f(r) + f(g) + f(b); }
function colorParte(p, base) {
  if (p.lang === 'es') return base;
  const col = p.lang === 'par' ? cfg.idiomas.colorPar : datosIdioma(p.lang).col;
  // sobre fondos claros (letra oscura) los colores claros de los idiomas se oscurecen para que se lean
  return (lumHex(base) < 0.4 && lumHex(col) > 0.5) ? oscurecer(col, 0.42) : col;
}
function htmlPartes(partes, base) {
  const tam = cfg.idiomas.tam / 100;
  const sp = (p, txt, i, bloque) => '<span class="parte" style="color:' + colorParte(p, base) + ';' + (p.lang !== 'es' ? 'font-size:' + tam + 'em;' : '') + (bloque ? 'display:block;' + (i ? 'margin-top:.45em;' : '') : '') + '">' + esc(txt) + '</span>';
  if (cfg.idiomas.modo === 'lineas') {
    const ls = partes.map(p => String(p.texto).split('\n'));
    if (ls.every(l => l.length === ls[0].length) && ls[0].length > 1) {
      return ls[0].map((_, j) => partes.map((p, i) => sp(p, ls[i][j], i, true)).join('')).join('<span style="display:block;height:.35em"></span>');
    }
  }
  return partes.map((p, i) => sp(p, p.texto, i, true)).join('');
}
function textoCintaIdiomas(l) {
  if (!hayIdiomas()) return l;
  return [l].concat(idiomasActivos().map(lang => traduccion(l, lang).texto)).join('  /  ');
}
function alternarIdioma(c) {
  if (idiomasOn.includes(c)) idiomasOn = idiomasOn.filter(x => x !== c);
  else { idiomasOn.push(c); prepararTraductores([c]); prepararNav(Math.max(0, nav.i), 6); }
  pintarBotonesIdioma(); refrescarTodo();
}
function apagarIdiomas() { idiomasOn = []; pintarBotonesIdioma(); refrescarTodo(); }
function alternarIdiomas() { if (hayIdiomas()) apagarIdiomas(); else if (cfg.idiomas.lista[0]) alternarIdioma(cfg.idiomas.lista[0].c); }
function pintarBotonesIdioma() {
  const caja = $('#cIdiomasCaja'); if (!caja) return;
  caja.innerHTML = cfg.idiomas.lista.map(l => { const i = idiomasOn.indexOf(l.c); return '<button class="btn idioma' + (i >= 0 ? ' activo' : '') + '" data-c="' + l.c + '" title="' + (i >= 0 ? 'Quitar ' : 'Agregar ') + esc(nombreIdioma(l.c)) + '" style="' + (i >= 0 ? 'border-color:' + l.col + ';color:' + l.col : '') + '">' + banderaIdioma(l.c) + ' ' + l.c.toUpperCase() + (i >= 0 ? ' <small style="background:' + l.col + '">' + (i + 1) + '</small>' : '') + '</button>'; }).join('') || '<span class="nota">Sin idiomas</span>';
  $('#cIdiomasApagar').style.display = idiomasOn.length ? '' : 'none';
}
function prepararNav(desde, cuantos) {
  const l = idiomasActivos(); let n = 0;
  const ini = Math.max(0, desde == null ? 0 : desde), fin = cuantos == null ? nav.items.length : Math.min(nav.items.length, ini + cuantos);
  for (const it of nav.items.slice(ini, fin)) for (const lang of l) {
    if (it.cita && versionDeIdioma(lang)) continue;
    String(it.texto || '').split('\n').forEach(s => { s = s.trim(); if (s && !tradMem.has(lang + '|' + s)) { pedirTraduccion(s, lang, true); n++; } });
  }
  for (const s of (cinta.lineas || [])) for (const lang of l) { pedirTraduccion(s, lang); n++; }
  return n;
}
function editarTraducciones() {
  const c = contenido();
  const lineas = Array.from(new Set(String(c.texto || '').split('\n').map(s => s.trim()).filter(Boolean).concat((cinta.lineas || []))));
  if (!lineas.length) { aviso('Primero proyecte algo (un canto, un anuncio…) para corregir su traducción.'); return; }
  abrirModal('<h2>Corregir traducciones</h2><p class="nota">Lo que corrija queda guardado y se usa siempre (también sin internet).</p>' +
    lineas.map((s, i) => '<div class="trad-fila"><div class="trad-es">' + esc(s) + '</div>' +
      (idiomasActivos().length ? idiomasActivos() : cfg.idiomas.lista.map(x => x.c)).map(l => '<label class="nota">' + esc(nombreIdioma(l)) + '</label><input class="campo" data-i="' + i + '" data-l="' + l + '" value="' + esc(tradMem.get(l + '|' + s) || '') + '">').join('') + '</div>').join('') +
    '<div class="fila" style="justify-content:flex-end"><button class="btn" data-cerrar>Cancelar</button><button class="btn primario" id="trGuardar">Guardar</button></div>');
  $('#trGuardar').addEventListener('click', () => {
    $$('#modalCaja input[data-l]').forEach(inp => {
      const s = lineas[+inp.dataset.i], k = inp.dataset.l + '|' + s, v = inp.value.trim();
      if (v) { tradMem.set(k, v); idb.poner('trad', { k, v }).catch(() => {}); }
    });
    cerrarModal(); refrescarTodo(); aviso('Traducciones guardadas.');
  });
}

/* ================= IMÁGENES GUARDADAS (logo, bienvenida, QR, diapositivas) ================= */
async function cargarMedios() { try { (await idb.todos('medios')).forEach(m => medios.set(m.id, m.blob)); } catch (e) {} }
async function guardarMedio(id, blob) { medios.set(id, blob); for (const e of escenas().concat(muestra ? [muestra] : [])) if (e.urls && e.urls.has(id)) { try { e.win.URL.revokeObjectURL(e.urls.get(id)); } catch (x) {} e.urls.delete(id); } try { await idb.poner('medios', { id, blob }); } catch (e) { aviso('No se pudo guardar la imagen.'); } }
function urlLocal(ref) { if (!ref) return ''; if (!String(ref).startsWith('idb:')) return ref; const b = medios.get(ref.slice(4)); return b ? URL.createObjectURL(b) : ''; }
function prevImg(el, ref) { const u = urlLocal(ref); el.style.backgroundImage = u ? 'url("' + u + '")' : 'none'; el.classList.toggle('vacia', !u); }
function segmento(el, valor, alCambiar) {
  $$('[data-v]', el).forEach(b => b.classList.toggle('activo', b.dataset.v === valor));
  el.addEventListener('click', ev => { const b = ev.target.closest('[data-v]'); if (!b) return; $$('[data-v]', el).forEach(x => x.classList.toggle('activo', x === b)); alCambiar(b.dataset.v); });
}

/* ================= INICIO: bienvenida, logo, avisos ================= */
function mostrarBienvenida() {
  const B = cfg.bienvenida;
  if (B.modo === 'imagen') proyectarImagen(B.src, 'Bienvenida', 'cover');
  else { fijarNav([], 'texto'); proyectarTexto(B.texto, B.titulo, '', 'Bienvenida', null, 'texto', { logo: B.logo }); }
}
function iniciarInicio() {
  const B = cfg.bienvenida;
  const verModo = () => { $('#bvImagenOps').style.display = B.modo === 'imagen' ? '' : 'none'; $('#bvDisenoOps').style.display = B.modo === 'imagen' ? 'none' : ''; };
  segmento($('#bvModo'), B.modo, v => { B.modo = v; guardarCfg(); verModo(); });
  verModo(); prevImg($('#bvPrev'), B.src);
  $('#bvTitulo').value = B.titulo; $('#bvTexto').value = B.texto; $('#bvLogo').checked = B.logo;
  $('#bvTitulo').addEventListener('input', ev => { B.titulo = ev.target.value; guardarCfg(); });
  $('#bvTexto').addEventListener('input', ev => { B.texto = ev.target.value; guardarCfg(); });
  $('#bvLogo').addEventListener('change', ev => { B.logo = ev.target.checked; guardarCfg(); });
  $('#bvArchivo').addEventListener('change', async ev => { const f = ev.target.files[0]; if (!f) return; await guardarMedio('bienvenida', f); B.src = 'idb:bienvenida'; guardarCfg(); prevImg($('#bvPrev'), B.src); ev.target.value = ''; aviso('Imagen de bienvenida cambiada.'); });
  $('#bvOriginal').addEventListener('click', () => { B.src = CFG_DEF.bienvenida.src; guardarCfg(); prevImg($('#bvPrev'), B.src); });
  $('#bvEnviar').addEventListener('click', mostrarBienvenida);
  // logo
  const L = cfg.logo;
  prevImg($('#lgPrev'), L.src);
  construirControles($('#lgControles'), [
    { k: 'pos', t: 'select', l: 'Esquina', o: [['arriba-der', 'Arriba a la derecha'], ['arriba-izq', 'Arriba a la izquierda'], ['abajo-der', 'Abajo a la derecha'], ['abajo-izq', 'Abajo a la izquierda']] },
    { k: 'tam', t: 'rango', l: 'Tamaño', min: 5, max: 35, step: 1, f: v => v + '%' },
    { k: 'opacidad', t: 'rango', l: 'Transparencia', min: 0.2, max: 1, step: 0.05, f: v => Math.round(v * 100) + '%' },
    { k: 'redondo', t: 'check', l: 'Bordes redondeados' },
    { k: 'sombra', t: 'check', l: 'Sombra' },
    { k: 'ocultarVideo', t: 'check', l: 'Ocultarlo cuando hay video o imagen a pantalla completa' },
    { k: 'siempre', t: 'check', l: 'Mostrarlo siempre al abrir Lumbrera' }
  ], () => L, () => pintar(false));
  $('#lgArchivo').addEventListener('change', async ev => { const f = ev.target.files[0]; if (!f) return; await guardarMedio('logo', f); L.src = 'idb:logo'; guardarCfg(); prevImg($('#lgPrev'), L.src); for (const e of escenas()) e.logoEsq.removeAttribute('src'); pintar(false); ev.target.value = ''; aviso('Logo cambiado.'); });
  $('#lgOriginal').addEventListener('click', () => { L.src = CFG_DEF.logo.src; guardarCfg(); prevImg($('#lgPrev'), L.src); pintar(false); });
  $('#lgEnviar').addEventListener('click', alternarLogo);
  if (L.siempre) { logoVivo = true; $('#cLogo').classList.add('activo'); }
  // avisos de cortesía
  const A = cfg.avisos;
  segmento($('#avModo'), A.modo, v => { A.modo = v; guardarCfg(); });
  const pintarAvisos = () => {
    $('#avLista').innerHTML = A.lista.map((t, i) => '<div class="it" data-i="' + i + '"><button class="btn enviar mini" title="Enviar a la pantalla">▶</button><span contenteditable="true" spellcheck="false">' + esc(t) + '</span><button class="btn icono x" title="Quitar">×</button></div>').join('') || '<span class="nota">No hay avisos.</span>';
  };
  pintarAvisos();
  $('#avLista').addEventListener('click', ev => {
    const it = ev.target.closest('[data-i]'); if (!it) return; const i = +it.dataset.i;
    if (ev.target.closest('.x')) { A.lista.splice(i, 1); guardarCfg(); pintarAvisos(); return; }
    if (ev.target.closest('.enviar')) { const t = A.lista[i]; if (A.modo === 'cinta') mostrarCinta(t); else { fijarNav([], 'texto'); proyectarTexto(t, '', '', t.slice(0, 40)); } }
  });
  $('#avLista').addEventListener('input', ev => { const it = ev.target.closest('[data-i]'); if (!it) return; A.lista[+it.dataset.i] = ev.target.textContent.trim(); guardarCfg(); });
  $('#avAgregar').addEventListener('click', () => { const t = $('#avNuevo').value.trim(); if (!t) return; A.lista.push(t); guardarCfg(); $('#avNuevo').value = ''; pintarAvisos(); });
  $('#avNuevo').addEventListener('keydown', ev => { if (ev.key === 'Enter') $('#avAgregar').click(); });
}

/* ================= PALABRA: franja, bosquejo, lectura responsiva ================= */
let predicadores = store.get('predicadores', []);
function iniciarPalabra() {
  segmento($('#paSec'), 'franja', v => { $$('.pa-sec').forEach(s => s.classList.toggle('oculto', s.id !== 'pa-' + v)); });
  // franja
  const pintarPred = () => { $('#frLista').innerHTML = predicadores.map(p => '<option value="' + esc(p.n) + '">' + esc(p.c || '') + '</option>').join(''); };
  pintarPred();
  const ult = store.get('franjaUltima', {}); $('#frNombre').value = ult.n || ''; $('#frCargo').value = ult.c || ''; $('#frTema').value = ult.t || '';
  const recordar = () => store.set('franjaUltima', { n: $('#frNombre').value, c: $('#frCargo').value, t: $('#frTema').value });
  ['#frNombre', '#frCargo', '#frTema'].forEach(id => $(id).addEventListener('input', () => { recordar(); if (franjaVivo.activa) mostrarFranja($('#frNombre').value.trim(), $('#frCargo').value.trim(), $('#frTema').value.trim()); }));
  $('#frNombre').addEventListener('change', () => { const p = predicadores.find(x => x.n === $('#frNombre').value); if (p && !$('#frCargo').value) $('#frCargo').value = p.c || ''; recordar(); });
  $('#frEnviar').addEventListener('click', () => { const n = $('#frNombre').value.trim(); if (!n) { aviso('Escriba el nombre.'); return; } mostrarFranja(n, $('#frCargo').value.trim(), $('#frTema').value.trim()); });
  $('#frQuitar').addEventListener('click', () => { franjaVivo.activa = false; pintar(false); $('#cFranja').classList.remove('activo'); });
  $('#frGuardar').addEventListener('click', () => { const n = $('#frNombre').value.trim(); if (!n) return; predicadores = predicadores.filter(p => p.n !== n); predicadores.unshift({ n, c: $('#frCargo').value.trim() }); store.set('predicadores', predicadores); pintarPred(); aviso('Predicador guardado: aparecerá al escribir el nombre.'); });
  construirControles($('#frControles'), [
    { k: 'fuente', t: 'fuente', l: 'Tipo de letra' },
    { k: 'tam', t: 'rango', l: 'Tamaño', min: 2.5, max: 8, step: 0.1, f: v => (+v).toFixed(1) },
    { k: 'fondo', t: 'color', l: 'Color de fondo' },
    { k: 'opacidad', t: 'rango', l: 'Transparencia', min: 0.3, max: 1, step: 0.05, f: v => Math.round(v * 100) + '%' },
    { k: 'acento', t: 'color', l: 'Color del cargo y la barra' },
    { k: 'texto', t: 'color', l: 'Color del nombre' },
    { k: 'pos', t: 'botones', l: 'Posición', o: [['izq', 'Izquierda'], ['centro', 'Centro'], ['der', 'Derecha']] },
    { k: 'altura', t: 'rango', l: 'Distancia desde abajo', min: 2, max: 40, step: 1, f: v => v + '%' },
    { k: 'segundos', t: 'rango', l: 'Ocultar sola después de', min: 0, max: 60, step: 5, f: v => v > 0 ? v + ' s' : 'no' }
  ], () => cfg.franja, () => pintar(false));
  iniciarBosquejo(); iniciarResponsiva();
}
// --- bosquejo ---
let bosquejos = store.get('bosquejos', []);
let bqImgs = [];          // diapositivas de imagen del bosquejo actual (ids en medios)
function itemsBosquejo() {
  const items = [], dd = [];
  const bloques = $('#bqTexto').value.replace(/\r/g, '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
  const titulo = $('#bqTitulo').value.trim();
  for (const bl of bloques) {
    const r = bl.split('\n').length === 1 && !/^#/.test(bl) ? parsearCita(bl) : null;
    if (r && r.v >= 0) {
      const h = r.h > r.v ? r.h : r.v; const vs = [];
      for (let v = r.v; v <= h; v++) vs.push(bib.texto[r.b][r.c][v]);
      const ref = refTxt(r.b, r.c, r.v, r.h);
      items.push({ texto: vs.join(' '), ref: refConVersion(ref), etq: ref, etqCorta: ref, hist: { tipo: 'biblia', etq: ref, b: r.b, c: r.c, v: r.v }, estilo: 'biblia', extra: { cita: { b: r.b, c: r.c, v: r.v, h: r.h } } });
      dd.push({ etq: '📖 ' + ref, texto: vs.join(' ').slice(0, 160) });
    } else if (/^#/.test(bl)) {
      const t = bl.replace(/^#+\s*/, '');
      items.push({ texto: t, titulo: '', ref: titulo !== t ? titulo : '', etq: t.slice(0, 40), etqCorta: t, estilo: 'texto' });
      dd.push({ etq: 'Título', texto: t });
    } else {
      items.push({ texto: bl, titulo: '', ref: titulo, etq: bl.split('\n')[0].slice(0, 40), etqCorta: bl, estilo: 'texto' });
      dd.push({ etq: 'Punto', texto: bl });
    }
  }
  bqImgs.forEach((id, i) => { items.push({ imagen: 'idb:' + id, etq: 'Diapositiva ' + (i + 1), etqCorta: 'Imagen ' + (i + 1) }); dd.push({ etq: 'Imagen ' + (i + 1), img: 'idb:' + id }); });
  return { items, dd };
}
function pintarBosquejo(activar) {
  const { items, dd } = itemsBosquejo();
  const det = $('#bqDiapos');
  if (!items.length) { det.innerHTML = '<div class="vacio">Escriba el bosquejo y aquí aparecen las diapositivas.</div>'; return items; }
  det.innerHTML = '<div class="diapos">' + dd.map((d, i) => '<div class="diapo' + (d.img ? ' con-img' : '') + '" data-i="' + i + '"' + (d.img ? ' style="background-image:url(&quot;' + urlLocal(d.img) + '&quot;)"' : '') + '><span class="n">' + esc(d.etq) + '</span>' + (i < 9 ? '<kbd>' + (i + 1) + '</kbd>' : '') + (d.img ? '' : esc(d.texto)) + (d.img ? '<button class="x" data-quitar="' + (i - (dd.length - bqImgs.length)) + '">×</button>' : '') + '</div>').join('') + '</div>';
  if (activar) fijarNav(items, 'canto', alMostrarEn(det));
  return items;
}
function iniciarBosquejo() {
  const pintarLista = () => { $('#bqGuardados').innerHTML = '<option value="">Bosquejos guardados…</option>' + bosquejos.map((b, i) => '<option value="' + i + '">' + esc(b.t || 'Sin título') + ' · ' + esc(b.f || '') + '</option>').join(''); };
  pintarLista();
  const actual = store.get('bosquejoActual', null);
  if (actual) { $('#bqTitulo').value = actual.t || ''; $('#bqTexto').value = actual.x || ''; bqImgs = actual.imgs || []; }
  const recordar = () => store.set('bosquejoActual', { t: $('#bqTitulo').value, x: $('#bqTexto').value, imgs: bqImgs });
  let tm; ['#bqTitulo', '#bqTexto'].forEach(id => $(id).addEventListener('input', () => { recordar(); clearTimeout(tm); tm = setTimeout(() => pintarBosquejo(nav.origen === 'canto' && nav.esBosquejo), 300); }));
  $('#bqImagenes').addEventListener('change', async ev => {
    for (const f of Array.from(ev.target.files || [])) { const id = 'bq' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); await guardarMedio(id, f); bqImgs.push(id); }
    ev.target.value = ''; recordar(); pintarBosquejo(false);
  });
  $('#bqDiapos').addEventListener('click', ev => {
    const q = ev.target.closest('[data-quitar]'); if (q) { ev.stopPropagation(); bqImgs.splice(+q.dataset.quitar, 1); recordar(); pintarBosquejo(false); return; }
    const d = ev.target.closest('.diapo'); if (!d) return;
    if (!(nav.esBosquejo)) { pintarBosquejo(true); nav.esBosquejo = true; }
    if (cfg.clic) ir(+d.dataset.i);
  });
  $('#bqDiapos').addEventListener('dblclick', ev => { const d = ev.target.closest('.diapo'); if (d && !cfg.clic) { pintarBosquejo(true); nav.esBosquejo = true; ir(+d.dataset.i); } });
  $('#bqEnviar').addEventListener('click', () => { const it = pintarBosquejo(true); nav.esBosquejo = true; if (it.length) ir(0); else aviso('El bosquejo está vacío.'); });
  $('#bqGuardar').addEventListener('click', () => {
    const t = $('#bqTitulo').value.trim() || 'Sin título';
    bosquejos = bosquejos.filter(b => b.t !== t); bosquejos.unshift({ t, x: $('#bqTexto').value, imgs: bqImgs.slice(), f: new Date().toLocaleDateString('es') });
    store.set('bosquejos', bosquejos); pintarLista(); aviso('Bosquejo guardado.');
  });
  $('#bqGuardados').addEventListener('change', ev => { const b = bosquejos[+ev.target.value]; if (!b) return; $('#bqTitulo').value = b.t; $('#bqTexto').value = b.x; bqImgs = (b.imgs || []).slice(); recordar(); pintarBosquejo(false); ev.target.value = ''; });
  $('#bqBorrar').addEventListener('click', () => { const t = $('#bqTitulo').value.trim(); if (!confirmar('¿Borrar el bosquejo' + (t ? ' “' + t + '”' : '') + '?')) return; bosquejos = bosquejos.filter(b => b.t !== t); store.set('bosquejos', bosquejos); $('#bqTitulo').value = ''; $('#bqTexto').value = ''; bqImgs = []; recordar(); pintarLista(); pintarBosquejo(false); });
  pintarBosquejo(false);
}
// --- lectura responsiva ---
let rsItems = [];
function prepararResponsiva(partes) {   // partes: [{rol:'L'|'T', texto, ref}]
  const R = cfg.responsiva;
  rsItems = partes.map((p, i) => ({ texto: p.texto, titulo: p.rol === 'L' ? R.etqL : R.etqT, ref: p.ref || '', etq: (p.rol === 'L' ? R.etqL : R.etqT) + ' ' + (i + 1), etqCorta: (p.rol === 'L' ? R.etqL : R.etqT) + ': ' + p.texto, estilo: 'biblia', extra: { color: p.rol === 'L' ? R.colorL : R.colorT, cita: p.cita } }));
  const det = $('#rsDiapos');
  det.innerHTML = rsItems.length ? '<div class="diapos">' + rsItems.map((it, i) => '<div class="diapo" data-i="' + i + '" style="border-left:4px solid ' + it.extra.color + '"><span class="n" style="color:' + it.extra.color + '">' + esc(it.titulo) + '</span>' + (i < 9 ? '<kbd>' + (i + 1) + '</kbd>' : '') + esc(it.texto) + '</div>').join('') + '</div>' : '<div class="vacio">No se encontró texto.</div>';
}
function iniciarResponsiva() {
  $('#rsDesdeCita').addEventListener('click', () => {
    const r = parsearCita($('#rsCita').value.trim()); if (!r) { aviso('Escriba una cita como Salmo 136 o Salmo 136:1-9'); return; }
    const vs = bib.texto[r.b][r.c]; const d = r.v >= 0 ? r.v : 0; const h = r.h > r.v ? r.h : (r.v >= 0 ? r.v : vs.length - 1);
    const partes = []; for (let v = d; v <= h; v++) partes.push({ rol: (v - d) % 2 === 0 ? 'L' : 'T', texto: vs[v], ref: refConVersion(refTxt(r.b, r.c, v)), cita: { b: r.b, c: r.c, v, h: -1 } });
    prepararResponsiva(partes);
  });
  $('#rsDesdeTexto').addEventListener('click', () => {
    const partes = []; let rol = 'L';
    $('#rsTexto').value.replace(/\r/g, '').split('\n').forEach(l => { l = l.trim(); if (!l) return; const m = l.match(/^([LTlt])\s*[:.-]\s*(.*)$/); if (m) { rol = m[1].toUpperCase(); l = m[2]; } else rol = partes.length && partes[partes.length - 1].rol === 'L' ? 'T' : 'L'; partes.push({ rol, texto: l }); });
    prepararResponsiva(partes);
  });
  $('#rsDiapos').addEventListener('click', ev => { const d = ev.target.closest('.diapo'); if (!d || !cfg.clic) return; fijarNav(rsItems, 'canto', alMostrarEn($('#rsDiapos'))); ir(+d.dataset.i); });
  $('#rsEnviar').addEventListener('click', () => { if (!rsItems.length) { aviso('Primero prepare la lectura.'); return; } fijarNav(rsItems, 'canto', alMostrarEn($('#rsDiapos'))); ir(0); });
  construirControles($('#rsControles'), [
    { g: 'Apariencia' },
    { k: 'etqL', t: 'texto', l: 'Nombre de quien dirige', ph: 'Líder' },
    { k: 'colorL', t: 'color', l: 'Color de quien dirige' },
    { k: 'etqT', t: 'texto', l: 'Nombre de la congregación', ph: 'Todos' },
    { k: 'colorT', t: 'color', l: 'Color de la congregación' }
  ], () => cfg.responsiva, () => {});
}

/* ================= OFRENDA, ORACIÓN Y CUMPLEAÑOS ================= */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function textoCita(s) {   // si es una cita devuelve el versículo, si no el mismo texto
  const r = parsearCita(s || ''); if (!r || r.v < 0) return { texto: s || '', ref: '' };
  const h = r.h > r.v ? r.h : r.v; const vs = []; for (let v = r.v; v <= h; v++) vs.push(bib.texto[r.b][r.c][v]);
  return { texto: vs.join(' '), ref: refConVersion(refTxt(r.b, r.c, r.v, r.h)), cita: { b: r.b, c: r.c, v: r.v, h: r.h } };
}
function iniciarOfrenda() {
  const O = cfg.ofrenda;
  $('#ofTitulo').value = O.titulo; $('#ofCita').value = O.cita; $('#ofDatos').value = O.datos;
  [['#ofTitulo', 'titulo'], ['#ofCita', 'cita'], ['#ofDatos', 'datos']].forEach(([id, k]) => $(id).addEventListener('input', ev => { O[k] = ev.target.value; guardarCfg(); }));
  prevImg($('#ofQrPrev'), O.qr);
  $('#ofQr').addEventListener('change', async ev => { const f = ev.target.files[0]; if (!f) return; await guardarMedio('qr', f); O.qr = 'idb:qr'; guardarCfg(); prevImg($('#ofQrPrev'), O.qr); ev.target.value = ''; });
  $('#ofQrQuitar').addEventListener('click', () => { O.qr = ''; guardarCfg(); prevImg($('#ofQrPrev'), ''); });
  $('#ofEnviar').addEventListener('click', () => {
    const v = textoCita(O.cita);
    const texto = [v.texto ? '“' + v.texto + '”' + (v.ref ? '' : '') : '', O.datos].filter(Boolean).join('\n\n');
    fijarNav([], 'texto'); proyectarTexto(texto, O.titulo, v.ref, O.titulo || 'Ofrenda', null, 'texto', { lado: O.qr || '' });
  });
  $('#ofSoloVers').addEventListener('click', () => { const v = textoCita(O.cita); if (!v.texto) { aviso('Escriba la cita del versículo.'); return; } fijarNav([], 'texto'); proyectarTexto(v.texto, O.titulo, v.ref, O.titulo || 'Ofrenda', null, 'biblia', { cita: v.cita }); });
  // oración
  const Or = cfg.oracion;
  segmento($('#orModo'), Or.modo, v => { Or.modo = v; guardarCfg(); });
  const pintarOr = () => { $('#orLista').innerHTML = Or.lista.map((t, i) => '<div class="it" data-i="' + i + '"><span contenteditable="true" spellcheck="false">' + esc(t) + '</span><button class="btn icono x" title="Quitar">×</button></div>').join('') || '<span class="nota">Agregue los motivos de oración.</span>'; };
  pintarOr();
  $('#orLista').addEventListener('click', ev => { const it = ev.target.closest('[data-i]'); if (it && ev.target.closest('.x')) { Or.lista.splice(+it.dataset.i, 1); guardarCfg(); pintarOr(); } });
  $('#orLista').addEventListener('input', ev => { const it = ev.target.closest('[data-i]'); if (!it) return; Or.lista[+it.dataset.i] = ev.target.textContent.trim(); guardarCfg(); });
  $('#orAgregar').addEventListener('click', () => { const t = $('#orNuevo').value.trim(); if (!t) return; Or.lista.push(t); guardarCfg(); $('#orNuevo').value = ''; pintarOr(); });
  $('#orNuevo').addEventListener('keydown', ev => { if (ev.key === 'Enter') $('#orAgregar').click(); });
  $('#orEnviar').addEventListener('click', () => {
    if (!Or.lista.length) { aviso('No hay motivos de oración.'); return; }
    if (Or.modo === 'lista') { fijarNav([], 'texto'); proyectarTexto(Or.lista.map(t => '• ' + t).join('\n'), 'Motivos de oración', '', 'Motivos de oración', null, 'texto', { alinear: 'left' }); }
    else { fijarNav(Or.lista.map((t, i) => ({ texto: t, titulo: 'Oremos', ref: (i + 1) + ' / ' + Or.lista.length, etq: 'Oración ' + (i + 1), etqCorta: t, estilo: 'texto' })), 'texto'); ir(0); }
  });
  // cumpleaños
  const C = cfg.cumple;
  const hoy = new Date();
  $('#cuMes').innerHTML = MESES.map((m, i) => '<option value="' + (i + 1) + '"' + (i === hoy.getMonth() ? ' selected' : '') + '>Cumpleañeros de ' + m + '</option>').join('');
  const delMes = () => { const m = +$('#cuMes').value; return C.lista.filter(p => +p.f.split('/')[1] === m).sort((a, b) => +a.f.split('/')[0] - +b.f.split('/')[0]); };
  const pintarCu = () => { const m = +$('#cuMes').value; $('#cuLista').innerHTML = C.lista.length ? C.lista.slice().sort((a, b) => (+a.f.split('/')[1] * 40 + +a.f.split('/')[0]) - (+b.f.split('/')[1] * 40 + +b.f.split('/')[0])).map(p => '<div class="it' + (+p.f.split('/')[1] === m ? ' resalta' : '') + '" data-n="' + esc(p.n) + '"><span>🎂 ' + esc(p.n) + ' · ' + esc(p.f) + '</span><button class="btn icono x">×</button></div>').join('') : '<span class="nota">Agregue nombre y fecha (día/mes).</span>'; };
  pintarCu();
  $('#cuMes').addEventListener('change', pintarCu);
  $('#cuAgregar').addEventListener('click', () => {
    const n = $('#cuNombre').value.trim(), f = $('#cuFecha').value.trim().replace(/[-.]/g, '/');
    const m = f.match(/^(\d{1,2})\/(\d{1,2})$/); if (!n || !m || +m[2] < 1 || +m[2] > 12) { aviso('Escriba el nombre y la fecha como día/mes, por ejemplo 15/03.'); return; }
    C.lista.push({ n, f: (+m[1]) + '/' + (+m[2]) }); guardarCfg(); $('#cuNombre').value = ''; $('#cuFecha').value = ''; pintarCu();
  });
  $('#cuLista').addEventListener('click', ev => { const it = ev.target.closest('[data-n]'); if (it && ev.target.closest('.x')) { C.lista = C.lista.filter(p => p.n !== it.dataset.n); guardarCfg(); pintarCu(); } });
  $('#cuEnviar').addEventListener('click', () => { const l = delMes(); if (!l.length) { aviso('No hay cumpleañeros en ese mes.'); return; } fijarNav([], 'texto'); proyectarTexto(l.map(p => '🎂 ' + p.n + '  ·  ' + p.f.split('/')[0] + ' de ' + MESES[+p.f.split('/')[1] - 1]).join('\n'), '¡Feliz cumpleaños!', '', 'Cumpleañeros', null, 'texto'); });
  $('#cuCinta').addEventListener('click', () => { const l = delMes(); if (!l.length) { aviso('No hay cumpleañeros en ese mes.'); return; } mostrarCinta('¡Feliz cumpleaños! ' + l.map(p => p.n + ' (' + p.f.split('/')[0] + ' de ' + MESES[+p.f.split('/')[1] - 1] + ')').join(', ')); });
}

/* ================= HISTORIAL DE CANTOS POR FECHA ================= */
let cantosHist = store.get('cantosHist', {});     // { '2026-10-29': [{k, t}] }
function registrarCanto(key, titulo) {
  const d = new Date(); const f = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const l = cantosHist[f] = cantosHist[f] || [];
  if (!l.some(x => x.k === key)) { l.push({ k: key, t: titulo }); store.set('cantosHist', cantosHist); }
}
function verHistorialCantos() {
  const fechas = Object.keys(cantosHist).sort().reverse();
  abrirModal('<h2>Historial de cantos</h2>' + (fechas.length ? fechas.map(f => { const d = new Date(f + 'T12:00'); return '<h4 class="grupo">' + esc(d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + ' · ' + cantosHist[f].length + ' cantos</h4><div class="nota" style="line-height:1.7">' + cantosHist[f].map(x => esc(x.t)).join(' · ') + '</div>'; }).join('') : '<p class="nota">Todavía no se ha proyectado ningún canto.</p>') +
    '<div class="fila" style="justify-content:space-between;margin-top:16px"><div class="fila" style="margin:0"><button class="btn" id="chCsv">Descargar lista (Excel)</button><button class="btn peligro" id="chBorrar">Borrar historial</button></div><button class="btn primario" data-cerrar>Cerrar</button></div>');
  $('#chCsv').addEventListener('click', () => {
    const filas = [['Fecha', 'Canto']]; Object.keys(cantosHist).sort().forEach(f => cantosHist[f].forEach(x => filas.push([f, x.t])));
    const csv = '﻿' + filas.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'cantos-usados.csv'; document.body.appendChild(a); a.click(); a.remove();
  });
  $('#chBorrar').addEventListener('click', () => { if (!confirmar('¿Borrar todo el historial de cantos?')) return; cantosHist = {}; store.set('cantosHist', cantosHist); cerrarModal(); });
}

/* ================= CONTROL DESDE EL CELULAR ================= */
let remotoT = null, pinMal = '', pinResp = [], remDatos = null;   // pinResp: respuesta a cada orden del celular ({t, ok}) para que sepa al instante si el PIN es bueno
function estadoParaCelular() {
  const c = contenido();
  const sig = (vivo.tipo === 'texto' && nav.i >= 0 && nav.items[nav.i + 1]) ? (nav.items[nav.i + 1].etqCorta || nav.items[nav.i + 1].texto || '') : '';
  return { activo: !!cfg.remotoActivo, etq: vivo.etq || '', titulo: c.titulo || '', texto: c.texto || (vivo.tipo === 'imagen' ? '🖼 ' + (vivo.etq || 'Imagen') : vivo.tipo === 'youtube' ? '▶ ' + (vivo.nombre || 'YouTube') : vivo.tipo === 'video' ? '🎬 ' + (vivo.nombre || 'Video') : ''), sig: String(sig).slice(0, 140), negro, logo: logoVivo, cinta: !!(cinta.activa && cinta.lineas.length), sub: !!(sub && sub.on), textoPlano: vivo.tipo === 'texto' && !c.cuenta, ref: c.ref || '', partes: (vivo.tipo === 'texto' ? partesDe(c).filter(p => p.lang !== 'es' && p.lang !== 'par').map(p => ({ t: p.texto, col: datosIdioma(p.lang).col })) : []), subHtml: (sub && sub.on) ? htmlSub(null) : '', idiomas: hayIdiomas(), langs: cfg.idiomas.lista.map(l => ({ c: l.c, n: banderaIdioma(l.c) + ' ' + l.c.toUpperCase(), on: idiomasOn.includes(l.c) })), i: nav.i, items: nav.items.slice(0, 80).map(it => String(it.etqCorta || it.texto || it.etq || '').slice(0, 90)), pinMal, resp: pinResp,
    yt: vivo.tipo === 'youtube' ? { t: vivo.nombre || '', st: ytEstado, p: Math.floor(ytPos.t || 0), d: Math.floor(ytPos.d || 0), c: ytMarca() } : null, mu: mu.id ? { t: mu.t, st: mu.estado, vol: Math.round(cfg.muVol) } : null,
    fondo: (cfg.fondo && cfg.fondo.nombre) || '', origen: nav.origen || '', datos: (remDatos && Date.now() - remDatos.hora < 8000) ? remDatos : null };
}
function ejecutarRemoto(c) {
  if (!c || typeof c !== 'object') return;
  const bueno = String(c.pin || '').replace(/\D/g, '') === String(cfg.remotoPin);
  if (c.t) { pinResp.push({ t: c.t, ok: bueno }); if (pinResp.length > 12) pinResp.shift(); }
  if (!bueno) { pinMal = String(c.pin); return; }
  pinMal = '';
  switch (c.cmd) {
    case 'sig': siguiente(); break; case 'ant': anterior(); break;
    case 'negro': alternarNegro(); break; case 'limpiar': limpiar(); break;
    case 'bienvenida': mostrarBienvenida(); break; case 'logo': alternarLogo(); break;
    case 'cinta': if (cinta.activa && cinta.lineas.length) quitarCinta(); else if ($('#cinTexto').value.trim()) mostrarCinta($('#cinTexto').value); break;
    case 'idiomas': alternarIdiomas(); break;
    case 'idioma': if (typeof c.arg === 'string') alternarIdioma(c.arg); break;
    case 'ir': if (typeof c.arg === 'number') ir(c.arg); break;
    case 'subtitulos': alternarSub(); break;
    default: remotoMas(c);
  }
}
// Lo que el celular puede hacer además de los botones básicos: Biblia, cantos, videos, anuncios, textos y fondos.
// La respuesta (listas) va en el estado como "datos" con el mismo número de pedido (t).
function remResponder(c, d) { remDatos = { t: c.t, hora: Date.now(), d }; ultimoEstado = ''; cicloRemoto(); }
function remotoMas(c) {
  const a = c.arg, txt = v => String(v == null ? '' : v).slice(0, 300);
  switch (c.cmd) {
    case 'libros': if (bib) remResponder(c, { libros: bib.libros, caps: bib.texto.map(x => x.length) }); break;
    case 'cap': if (bib && a && bib.texto[a.b] && bib.texto[a.b][a.c]) { bibIr(+a.b, +a.c, -1); if (a.v >= 0) ir(+a.v); remResponder(c, { ok: 1 }); } break;
    case 'cita': {
      const q = txt(a).trim(); if (!q || !bib) break;
      const r = parsearCita(q);
      if (r) { bibIr(r.b, r.c, r.v, r.v >= 0); remResponder(c, { ok: 1, ref: r.v >= 0 ? refTxt(r.b, r.c, r.v) : bib.libros[r.b] + ' ' + (r.c + 1) }); break; }
      if (soloLibro(q)) { const b = buscarLibro(q); if (b >= 0) { bibIr(b, 0, -1); remResponder(c, { ok: 1, ref: bib.libros[b] + ' 1' }); break; } }
      bibBuscarTexto(q); remResponder(c, { ok: 1, busqueda: q, n: nav.items.length }); break;
    }
    case 'libSug': {   // sugerencias de libros mientras el celular escribe (misma lógica que la compu)
      const q = txt(a).trim();
      const l = (q && bib && soloLibro(q)) ? librosCoinciden(q, 8) : [];
      remResponder(c, { sug: l.map(i => ({ b: i, n: bib.libros[i] })) }); break;
    }
    case 'canBuscar': {
      const q = norm(txt(a).trim()).replace(/\s+/g, ' ');
      let l = q ? cantos.filter(s => s.nt.includes(q)).concat(cantos.filter(s => !s.nt.includes(q) && s.nl.includes(q))) : recientes();
      function recientes() { const ks = []; Object.keys(cantosHist).sort().reverse().forEach(f => cantosHist[f].slice().reverse().forEach(x => { if (!ks.includes(x.k)) ks.push(x.k); })); return ks.map(cantoPorKey).filter(Boolean); }
      remResponder(c, { l: l.slice(0, 40).map(s => ({ k: s.key, t: s.t, l: abrevLibro(s.libro), f: q && !s.nt.includes(q) ? fragmento(s, q) : '' })) }); break;
    }
    case 'canAbrir': { const s = cantoPorKey(a); if (s) { abrirCanto(s); if (c.ir) ir(0); remResponder(c, { ok: 1, t: s.t }); } break; }
    case 'ytBuscar': {
      const q = txt(a).trim(); if (!q) break;
      const id = ytId(q); if (id) { remResponder(c, { l: [{ id, t: 'Video de YouTube', c: '' }] }); break; }
      (async () => {
        let l = null;
        if (ENSERVIDOR) { try { l = await buscarSinClave(q); } catch (e) {} }
        if ((!l || !l.length) && cfg.ytKey) { try { l = await buscarConClave(q); } catch (e) {} }
        remResponder(c, { l: (l || []).slice(0, 20).map(v => ({ id: v.id, t: v.t, c: v.c })), error: l && l.length ? '' : 'YouTube no respondió.' });
      })(); break;
    }
    case 'ytHist': remResponder(c, { l: vidHist.slice().sort((x, y) => (y.fav ? 1 : 0) - (x.fav ? 1 : 0)).slice(0, 30).map(v => ({ id: v.id, t: v.t, c: v.c || '', fav: !!v.fav })) }); break;
    case 'ytVer': if (a && a.id) proyectarYoutube(String(a.id).replace(/[^\w-]/g, ''), txt(a.t)); break;
    case 'ytFondo': if (a && a.id) musicaFondo(String(a.id).replace(/[^\w-]/g, ''), txt(a.t)); break;
    case 'ytPausa': alternarYt(); break;
    case 'ytAtras': ytMover(-10); break; case 'ytAdelante': ytMover(10); break;
    case 'ytMarcar': ytMarcarCoro(); break; case 'ytCoro': ytIrCoro(); break;
    case 'ytIr': if (typeof a === 'number' && ytPos.d) ytIrA(Math.max(0, Math.min(1000, a)) / 1000 * ytPos.d); break;
    case 'muPausa': if (mu.id) { if (mu.estado === 1) muComando('pauseVideo'); else { clearInterval(mu.suave); mu.suave = null; muVolumen(); muComando('playVideo'); } } break;
    case 'muSuave': muApagarSuave(); break;
    case 'muQuitar': muQuitar(); break;
    case 'muVol': if (typeof a === 'number') { cfg.muVol = Math.max(0, Math.min(100, a)); guardarCfg(); if (!mu.suave) muVolumen(); if ($('#muVol')) { $('#muVol').value = cfg.muVol; $('#muVolTxt').textContent = Math.round(cfg.muVol) + '%'; } } break;
    case 'anuncios': remResponder(c, { l: anuncios.slice(0, 60).map(x => (x.ti ? x.ti + ' — ' : '') + x.t), rapidos: RAPIDOS.map(r => r[0]) }); break;
    case 'anuncio': if (anuncios[a]) { $('#cinTexto').value = anuncios[a].t; mostrarCinta(anuncios[a].t); } break;
    case 'cintaTexto': { const t = txt(a).trim(); if (t) { $('#cinTexto').value = t; mostrarCinta(t); } break; }
    case 'quitarCinta': quitarCinta(); break;
    case 'rapido': { const r = RAPIDOS[a]; if (r) { fijarNav([], 'texto'); proyectarTexto(r[1], '', '', r[0]); } break; }
    case 'texto': if (a && (a.t || a.ti)) { const t = txt(a.t).trim(), ti = txt(a.ti).trim(); fijarNav([], 'texto'); proyectarTexto(t, ti, '', ti || t.split('\n')[0].slice(0, 40)); } break;
    case 'fondos': remResponder(c, { l: listaFondosRemoto().map(f => ({ n: f.nombre, v: f.tipo === 'video' || f.sub === 'video', css: (f.tipo === 'color' || f.tipo === 'gradiente') ? f.valor : '', img: f.mini || (f.tipo === 'imagen' && /^fondos\//.test(f.valor) ? f.valor : '') })) }); break;
    case 'fondo': { const f = listaFondosRemoto()[a]; if (f) { aplicarFondo(f); if ($('#fonGaleria')) pintarFondos(); } break; }
  }
}
function listaFondosRemoto() {
  const propios = Array.from(blobs.values()).map(f => ({ nombre: f.nombre, tipo: 'propio', valor: f.id, sub: f.tipo }));
  const vistos = new Set();
  return propios.concat((D.fondos || []).filter(f => { if (vistos.has(f.valor)) return false; vistos.add(f.valor); return true; }));
}
// Más liviano: el estado solo se manda completo cuando cambia (si no, "=" y el servidor guarda el anterior),
// y si ningún celular está conectado la compu pregunta cada 1,2 s en vez de cada 0,6 s.
let estadoV = 0, celVisto = 0;
function cicloRemoto() {
  const capa = !!(cfg.trans && cfg.trans.capa);
  if ((!cfg.remotoActivo && !capa) || !ENSERVIDOR) return;
  const firma = JSON.stringify(estadoParaCelular());
  const cambio = firma !== ultimoEstado;
  // si nada cambió y el celular está apagado, no hace falta mandar nada (más liviano)
  if (!cfg.remotoActivo && !cambio && Date.now() - ultimoEnvio < 5000) return;
  if (cambio) { estadoV++; ultimoEstado = firma; }
  ultimoEnvio = Date.now();
  fetch('/api/estado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cambio ? '{"v":' + estadoV + ',' + firma.slice(1) : '=' })
    .then(r => { const s = r.headers.get('X-Cel'); if (s !== null && +s < 90) celVisto = Date.now(); return r.json(); })
    .then(l => { if (cfg.remotoActivo) (Array.isArray(l) ? l : []).forEach(ejecutarRemoto); }).catch(() => {});
}
let ultimoEstado = '', ultimoEnvio = 0;
function iniciarRemoto() {
  if (!cfg.remotoPin) { cfg.remotoPin = String(Math.floor(1000 + Math.random() * 9000)); guardarCfg(); }
  clearTimeout(remotoT); remotoT = null;
  const vuelta = () => {
    if (!((cfg.remotoActivo || (cfg.trans && cfg.trans.capa)) && ENSERVIDOR)) { remotoT = null; return; }
    cicloRemoto();
    const rapido = (cfg.trans && cfg.trans.capa) || Date.now() - celVisto < 90000 || !!$('#rmDiag');
    remotoT = setTimeout(vuelta, rapido ? 350 : 1200);
  };
  if ((cfg.remotoActivo || (cfg.trans && cfg.trans.capa)) && ENSERVIDOR) remotoT = setTimeout(vuelta, 350);
  $('#btnCelular').classList.toggle('activo', !!(cfg.remotoActivo && ENSERVIDOR));
}
function qrSvg(texto, px) {
  try {
    const q = new window.LumQR(-1, window.LumQRNivel.M); q.addData(texto); q.make();
    const n = q.getModuleCount(), m = 4, t = n + m * 2; let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += 'M' + (x + m) + ' ' + (y + m) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + ' ' + t + '" width="' + px + '" height="' + px + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  } catch (e) { return ''; }
}
function cargarQR() {
  if (window.LumQR) return Promise.resolve();
  return new Promise(ok => { const sc = document.createElement('script'); sc.src = 'app/qr.js'; sc.onload = ok; sc.onerror = ok; document.head.appendChild(sc); });
}
async function panelCelular() {
  await cargarQR();
  if (!ENSERVIDOR) { abrirModal('<h2>📱 Control desde celular o tablet</h2><p>Para usar el celular o la tablet, abra Lumbrera con <b>“Abrir Lumbrera”</b> (el del engranaje ⚙): así se enciende el servidor de la compu.</p><div class="fila" style="justify-content:flex-end"><button class="btn primario" data-cerrar>Entendido</button></div>'); return; }
  let ips = []; try { ips = await (await fetch('/api/ip', { cache: 'no-store' })).json(); } catch (e) {}
  const puerto = location.port || 80;
  const urls = ips.map(ip => 'http://' + ip + ':' + puerto + '/control');
  let principal = urls[0];
  abrirModal('<h2>📱 Control desde celular, tablet o computadora</h2>' +
    '<label class="interruptor" style="font-size:16px"><input type="checkbox" id="rmActivo"' + (cfg.remotoActivo ? ' checked' : '') + '> Permitir que un celular, tablet u otra computadora maneje Lumbrera</label>' +
    '<div class="cel-cuerpo">' +
      (principal ? '<div class="cel-qr"><span id="rmQr"></span><small>Apunte la cámara del celular o tablet aquí</small><small>Con el código entra sin escribir el PIN</small></div>' : '') +
      '<ol class="cel-pasos"><li>El celular, la tablet o la otra computadora tiene que estar en el <b>mismo WiFi</b> que esta compu (no con datos móviles).</li>' +
      '<li>Escanee el código con la cámara, o escriba en el navegador (Chrome, Safari, Edge…) <b>exactamente</b>:<div class="url-grande" id="rmUrl">' + (principal ? esc(principal) : 'No se pudo saber la dirección de esta compu') + '</div>' +
        (urls.length > 1 ? '<div class="cel-otras"><small class="nota">¿Se queda cargando? Pruebe otra dirección de esta compu:</small> ' + urls.map((u, k) => '<button class="btn mini' + (k ? '' : ' activo') + '" data-url="' + esc(u) + '">' + esc(ips[k]) + '</button>').join(' ') + '</div>' : '') + '</li>' +
      '<li>Escriba el PIN: <span class="pin-grande">' + esc(cfg.remotoPin) + '</span> <button class="btn mini" id="rmNuevo">Cambiar PIN</button></li></ol>' +
    '</div>' +
    '<div class="cel-diag" id="rmDiag">⏳ Esperando al celular…</div>' +
    '<details class="mas-vivo" id="rmAyuda"><summary>¿En el celular la página se queda cargando?</summary><ol class="cel-ayuda">' +
      '<li>Eso quiere decir que el celular <b>no llega</b> a esta compu (el cuadro de arriba sigue diciendo “Esperando al celular”).</li>' +
      '<li><b>Windows lo bloquea.</b> En la carpeta de Lumbrera haga doble clic en <b>“Permitir el celular (una sola vez)”</b> y toque <b>Sí</b>. Hágalo otra vez con esta versión: ahora también quita los bloqueos que Windows deja escondidos cuando alguna vez se tocó “Cancelar”.</li>' +
      '<li><b>Antivirus con su propio firewall</b> (Norton, McAfee, Avast, AVG, ESET, Kaspersky, Bitdefender): ábralo y permita el <b>puerto ' + puerto + '</b> o el programa <b>PowerShell</b>.</li>' +
      '<li>El celular y la compu en el <b>mismo WiFi</b>, no en datos. Los WiFi de <b>invitados</b> no dejan que los aparatos se vean entre sí: use el WiFi principal.</li>' +
      (urls.length > 1 ? '<li>Pruebe las <b>otras direcciones</b> de arriba: a veces la primera es de un adaptador que no es el WiFi.</li>' : '') +
      '<li>Escriba la dirección con <b>http://</b> y con <b>:' + puerto + '</b>, en la barra de direcciones (no en el buscador de Google).</li></ol></details>' +
    '<div class="fila" style="justify-content:flex-end;margin-top:10px"><button class="btn primario" data-cerrar>Listo</button></div>');
  const pintarQR = () => { const q = $('#rmQr'); if (q && principal) q.innerHTML = qrSvg(principal + '#p=' + cfg.remotoPin, 190); const u = $('#rmUrl'); if (u && principal) u.textContent = principal; };
  pintarQR();
  $$('.cel-otras [data-url]').forEach(b => b.addEventListener('click', () => { principal = b.dataset.url; $$('.cel-otras [data-url]').forEach(x => x.classList.toggle('activo', x === b)); pintarQR(); }));
  $('#rmActivo').addEventListener('change', ev => { cfg.remotoActivo = ev.target.checked; guardarCfg(); iniciarRemoto(); cicloRemoto(); if (!cfg.remotoActivo) fetch('/api/estado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(estadoParaCelular()) }).catch(() => {}); });   // al apagar, el celular se entera
  $('#rmNuevo').addEventListener('click', () => { cfg.remotoPin = String(Math.floor(1000 + Math.random() * 9000)); guardarCfg(); $('.pin-grande').textContent = cfg.remotoPin; pintarQR(); });
  if (!cfg.remotoActivo) { cfg.remotoActivo = true; guardarCfg(); iniciarRemoto(); cicloRemoto(); $('#rmActivo').checked = true; }   // al abrir este panel se enciende solo
  // Aviso en vivo: ¿el celular llega a esta compu? (solo mientras este panel está abierto)
  const inicio = Date.now(); let antes = -1;
  const diag = async () => {
    const d = $('#rmDiag'); if (!d) return;
    try {
      const c = await (await fetch('/api/celular', { cache: 'no-store' })).json();
      if (antes < 0) antes = c.veces;
      if (c.veces > 0 && c.seg >= 0 && c.seg <= 4) { d.className = 'cel-diag ok'; d.textContent = '✅ El celular llegó a esta compu (' + c.ip + '). Si no se mueve nada, revise el PIN.'; }
      else if (Date.now() - inicio > 20000 && c.veces === antes) { d.className = 'cel-diag mal'; d.textContent = '⚠ Ningún celular ha llegado a esta compu. Si en el celular se queda cargando, lea “¿En el celular la página se queda cargando?” aquí abajo.'; const a = $('#rmAyuda'); if (a && !a.dataset.abierto) { a.open = true; a.dataset.abierto = 1; } }
      else if (c.veces > antes) { d.className = 'cel-diag'; d.textContent = '📱 El celular estuvo conectado hace ' + (c.seg < 120 ? c.seg + ' segundos' : Math.round(c.seg / 60) + ' minutos') + '.'; }
      else { d.className = 'cel-diag'; d.textContent = '⏳ Esperando al celular… escanee el código.'; }
    } catch (e) {}
    setTimeout(diag, 1000);
  };
  diag();
}

/* ================= VERSIONES DE LA BIBLIA ================= */
const USFM = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
const OSIS = 'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(' ');
async function descomprimir(buf) {   // abre archivos .zip y .bi sin programas extra
  const dv = new DataView(buf); let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('No es un archivo zip válido');
  const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = [];
  for (let k = 0; k < n; k++) {
    const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true), ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const nombre = new TextDecoder().decode(new Uint8Array(buf, p + 46, ln));
    const ini = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const datos = new Uint8Array(buf, ini, tam);
    let bytes;
    if (metodo === 0) bytes = datos;
    else if (metodo === 8) bytes = new Uint8Array(await new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else bytes = null;
    if (bytes) out.push({ nombre, texto: new TextDecoder('utf-8').decode(bytes) });
    p += 46 + ln + le + lc;
  }
  return out;
}
function vacia() { return Array.from({ length: 66 }, () => []); }
function poner(T, b, c, v, t) { if (b < 0 || b > 65 || c < 0 || v < 0) return; (T[b][c] = T[b][c] || [])[v] = String(t).replace(/\s+/g, ' ').trim(); }
function leerBibliaTexto(txt) {
  txt = txt.replace(/^﻿/, '');
  const T = vacia(); let n = 0;
  if (/^\s*</.test(txt)) {
    const doc = new DOMParser().parseFromString(txt, 'application/xml');
    const libros = doc.getElementsByTagName('BIBLEBOOK');
    if (libros.length) {   // Zefania
      for (const L of libros) { const b = +L.getAttribute('bnumber') - 1; for (const C of L.getElementsByTagName('CHAPTER')) { const c = +C.getAttribute('cnumber') - 1; for (const V of C.getElementsByTagName('VERS')) { poner(T, b, c, +V.getAttribute('vnumber') - 1, V.textContent); n++; } } }
    } else {               // OSIS (versículos con osisID)
      for (const V of doc.getElementsByTagName('verse')) { const id = V.getAttribute('osisID'); if (!id || !V.textContent.trim()) continue; const [lb, c, v] = id.split(' ')[0].split('.'); const b = OSIS.indexOf(lb); if (b >= 0) { poner(T, b, +c - 1, +v - 1, V.textContent); n++; } }
    }
  } else if (/^\s*[\[{]/.test(txt)) {
    let j = JSON.parse(txt); if (j.books) j = j.books;
    if (Array.isArray(j)) j.slice(0, 66).forEach((L, b) => (L.chapters || []).forEach((C, c) => (Array.isArray(C) ? C : (C.verses || [])).forEach((V, v) => { poner(T, b, c, v, typeof V === 'string' ? V : (V.text || '')); n++; })));
  } else {
    for (const linea of txt.split(/\r?\n/)) {
      let m = linea.match(/^(\d{1,2})\|(\d+)\|(\d+)\|(.*)$/);
      if (m) { poner(T, +m[1] - 1, +m[2] - 1, +m[3] - 1, m[4]); n++; continue; }
      m = linea.match(/^([1-3]?[A-Z]{2,3})\s+(\d+):(\d+)\s+(.*)$/);
      if (m) { const b = USFM.indexOf(m[1]); if (b >= 0) { poner(T, b, +m[2] - 1, +m[3] - 1, m[4]); n++; } }
    }
  }
  T.forEach(L => L.forEach(C => { for (let i = 0; i < C.length; i++) if (C[i] == null) C[i] = ''; }));
  for (let b = 0; b < 66; b++) for (let c = 0; c < T[b].length; c++) if (!T[b][c]) T[b][c] = [];
  return { texto: T, versos: n };
}
async function cargarBibliasGuardadas() {
  try { const l = await idb.todos('biblias'); l.forEach(b => { if (!D.biblias.some(x => x.id === b.id)) D.biblias.push(b); }); } catch (e) {}
  const sel = $('#bibVersion'); const v = sel.value;
  sel.innerHTML = D.biblias.map((b, i) => '<option value="' + i + '">' + esc(b.id) + '</option>').join(''); sel.value = v || 0;
  sel.style.display = D.biblias.length > 1 ? '' : 'none';
}
function panelVersiones() {
  const idiomaNom = new Proxy({ es: 'Español' }, { get: (o, k) => o[k] || nombreIdioma(String(k)) });
  abrirModal('<h2>Versiones de la Biblia</h2>' +
    '<div class="lista-simple">' + D.biblias.map((b, i) => '<div class="it"><span><b>' + esc(b.id) + '</b> · ' + esc(b.nombre) + ' · ' + idiomaNom[b.idioma || 'es'] + '</span>' + (i ? '<button class="btn mini peligro" data-borrar="' + esc(b.id) + '">Quitar</button>' : '<span class="nota">incluida</span>') + '</div>').join('') + '</div>' +
    '<h3 style="margin:16px 0 6px">Versión paralela</h3><p class="nota">Se muestra debajo del versículo, en otro color (por ejemplo RV1960 y otra versión).</p>' +
    '<select class="campo" id="vrParalela"><option value="">Ninguna</option>' + D.biblias.map(b => '<option value="' + esc(b.id) + '"' + (cfg.bibParalela === b.id ? ' selected' : '') + '>' + esc(b.id + ' · ' + b.nombre) + '</option>').join('') + '</select>' +
    '<h3 style="margin:16px 0 6px">Agregar una versión</h3>' +
    '<p class="nota">Versiones libres recomendadas: <b>Reina Valera 1909</b> (español), <b>King James</b> (inglés) y <b>Louis Segond 1910</b> (francés). Se descargan gratis de <b>ebible.org</b> en el formato “VPL” (archivo .zip). También acepta archivos Zefania (.xml), OSIS (.xml), JSON y Biblias de Proyektor (.bi).</p>' +
    '<div class="fila"><input class="campo" id="vrId" placeholder="Nombre corto (ej.: KJV)" style="width:150px"><input class="campo" id="vrNombre" placeholder="Nombre completo (ej.: King James)"><select class="campo" id="vrIdioma" style="width:170px"><option value="es">Español</option>' + Object.keys(IDIOMAS_DISP).map(c => '<option value="' + c + '">' + esc(nombreIdioma(c)) + '</option>').join('') + '</select></div>' +
    '<div class="fila"><label class="btn primario">Elegir archivo…<input type="file" id="vrArchivo" accept=".zip,.bi,.txt,.xml,.json" hidden></label><span class="nota" id="vrEstado"></span></div>' +
    '<div class="fila" style="justify-content:flex-end"><button class="btn" data-cerrar>Cerrar</button></div>');
  $('#vrParalela').addEventListener('change', ev => { cfg.bibParalela = ev.target.value; guardarCfg(); refrescarTodo(); });
  $$('#modalCaja [data-borrar]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.borrar; if (!confirmar('¿Quitar la versión ' + id + '?')) return;
    try { await idb.quitar('biblias', id); } catch (e) {}
    D.biblias = D.biblias.filter(x => x.id !== id); if (cfg.bibParalela === id) cfg.bibParalela = '';
    cfg.idiomas.lista.forEach(l => { if (l.bib === id) l.bib = ''; }); guardarCfg();
    if (!D.biblias.includes(bib)) { bib = D.biblias[0]; cfg.bibVersion = 0; pintarLibros(); }
    await cargarBibliasGuardadas(); panelVersiones();
  }));
  $('#vrArchivo').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    const est = $('#vrEstado'); est.textContent = 'Leyendo…';
    try {
      let txt;
      if (/\.(zip|bi)$/i.test(f.name)) {
        const arch = await descomprimir(await f.arrayBuffer());
        const elegido = arch.find(a => /vpl\.txt$/i.test(a.nombre)) || arch.find(a => /\.(txt|xml|json|bi)$/i.test(a.nombre)) || arch[0];
        if (!elegido) throw new Error('El zip está vacío');
        txt = elegido.texto;
      } else txt = await f.text();
      const r = leerBibliaTexto(txt);
      if (r.versos < 1000) throw new Error('no se reconocieron versículos (' + r.versos + ')');
      const idioma = $('#vrIdioma').value;
      const id = ($('#vrId').value.trim() || f.name.replace(/\.[^.]+$/, '').slice(0, 10)).toUpperCase();
      const nombre = $('#vrNombre').value.trim() || id;
      const libros = idioma === 'en' ? LIBROS_EN : idioma === 'fr' ? LIBROS_FR : LIBROS_ES;
      const v = { id, nombre, idioma, libros, texto: r.texto };
      await idb.poner('biblias', v);
      D.biblias = D.biblias.filter(x => x.id !== id); D.biblias.push(v);
      const ent = cfg.idiomas.lista.find(l => l.c === idioma); if (ent && !ent.bib) ent.bib = id;
      guardarCfg(); await cargarBibliasGuardadas();
      aviso('Versión ' + id + ' agregada (' + r.versos.toLocaleString('es') + ' versículos).'); panelVersiones();
    } catch (e) { est.textContent = 'No se pudo leer: ' + e.message; }
  });
}

/* ================= BUSCAR FOTOS Y VIDEOS REALES EN INTERNET ================= */
// Fuentes gratuitas: Openverse y Wikimedia (sin clave) y Pixabay (fotos y videos, con clave gratuita).
// Lo que se agrega se descarga y queda guardado en esta compu: después funciona sin internet.
const BUSQ_ES_EN = { cruz: 'cross', cruces: 'crosses', atardecer: 'sunset', amanecer: 'sunrise', cielo: 'sky', nubes: 'clouds', nube: 'cloud', montaña: 'mountain', montanas: 'mountains', montañas: 'mountains', mar: 'sea', oceano: 'ocean', océano: 'ocean', playa: 'beach', naturaleza: 'nature', flores: 'flowers', flor: 'flower', biblia: 'bible', adoracion: 'worship', adoración: 'worship', luz: 'light', navidad: 'christmas', pascua: 'easter', iglesia: 'church', bosque: 'forest', lluvia: 'rain', estrellas: 'stars', noche: 'night', lago: 'lake', rio: 'river', río: 'river', campo: 'field', trigo: 'wheat', paloma: 'dove', oracion: 'prayer', oración: 'prayer', manos: 'hands', agua: 'water', fuego: 'fire', velas: 'candles', vela: 'candle', pan: 'bread', vino: 'wine', cascada: 'waterfall', arcoiris: 'rainbow', 'arco iris': 'rainbow', sol: 'sun', paisaje: 'landscape', paisajes: 'landscape', invierno: 'winter', otoño: 'autumn', primavera: 'spring', verde: 'green', azul: 'blue', dorado: 'golden', camino: 'path', desierto: 'desert', jerusalen: 'jerusalem', jerusalén: 'jerusalem', cordero: 'lamb', corona: 'crown', bautismo: 'baptism', familia: 'family', niños: 'children', ninos: 'children', fondo: 'background', abstracto: 'abstract', bokeh: 'bokeh', volcan: 'volcano', volcán: 'volcano', ciudad: 'city', puente: 'bridge', valle: 'valley' };
function aIngles(q) {
  let t = ' ' + norm(q) + ' ';
  Object.keys(BUSQ_ES_EN).sort((a, b) => b.length - a.length).forEach(k => { t = t.replace(new RegExp(' ' + norm(k) + ' ', 'g'), ' ' + BUSQ_ES_EN[k] + ' '); });
  return t.trim();
}
const SUGERIDAS = ['Cruz', 'Atardecer', 'Cielo y nubes', 'Montañas', 'Mar', 'Naturaleza', 'Flores', 'Biblia', 'Adoración', 'Luz', 'Lago', 'Bosque', 'Estrellas', 'Navidad', 'Pascua', 'Iglesia', 'Cascada', 'Trigo', 'Paloma', 'Velas', 'Bokeh', 'Agua', 'Fuego', 'Abstracto'];
let busq = { fuente: 'openverse', q: '', pagina: 1, res: [] };
async function buscarOpenverse(q, pagina) {
  const u = 'https://api.openverse.org/v1/images/?q=' + encodeURIComponent(aIngles(q)) + '&page_size=30&page=' + pagina + '&mature=false&aspect_ratio=wide&license_type=commercial';
  const d = await (await fetch(u)).json();
  if (!d.results) throw new Error(d.detail || 'sin respuesta');
  return d.results.map(r => ({ id: 'ov' + r.id, tipo: 'imagen', mini: r.thumbnail || r.url, url: r.url, nombre: r.title || q, credito: (r.creator ? r.creator + ' · ' : '') + (r.license ? 'CC ' + String(r.license).toUpperCase() + (r.license_version ? ' ' + r.license_version : '') : '') + (r.source ? ' · ' + r.source : ''), w: r.width, h: r.height }));
}
async function buscarWikimedia(q, pagina) {
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=30&gsroffset=' + ((pagina - 1) * 30) + '&gsrsearch=' + encodeURIComponent(aIngles(q) + ' filetype:bitmap') + '&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1920';
  const d = await (await fetch(u)).json();
  const pages = d.query && d.query.pages ? Object.values(d.query.pages) : [];
  return pages.filter(p => p.imageinfo && p.imageinfo[0] && p.imageinfo[0].width >= 1000 && p.imageinfo[0].width >= p.imageinfo[0].height).map(p => {
    const ii = p.imageinfo[0], m = ii.extmetadata || {};
    const autor = m.Artist ? decodificar(String(m.Artist.value).replace(/<[^>]+>/g, '')).trim() : '';
    return { id: 'wm' + p.pageid, tipo: 'imagen', mini: ii.thumburl || ii.url, url: ii.thumburl || ii.url, nombre: p.title.replace(/^File:|\.[a-z]+$/gi, ''), credito: (autor ? autor.slice(0, 60) + ' · ' : '') + (m.LicenseShortName ? m.LicenseShortName.value : 'Wikimedia') + ' · Wikimedia Commons' };
  });
}
async function buscarPixabay(q, pagina, videos) {
  if (!cfg.pixabayKey) throw new Error('falta la clave de Pixabay');
  const base = videos ? 'https://pixabay.com/api/videos/' : 'https://pixabay.com/api/';
  const u = base + '?key=' + encodeURIComponent(cfg.pixabayKey) + '&q=' + encodeURIComponent(q) + '&lang=es&safesearch=true&per_page=30&page=' + pagina + (videos ? '' : '&image_type=photo&orientation=horizontal&min_width=1600');
  const r = await fetch(u); if (!r.ok) throw new Error(r.status === 400 || r.status === 401 ? 'clave de Pixabay no válida' : 'error ' + r.status);
  const d = await r.json();
  return (d.hits || []).map(h => videos
    ? { id: 'pxv' + h.id, tipo: 'video', mini: (h.videos.medium && h.videos.medium.thumbnail) || (h.videos.tiny && h.videos.tiny.thumbnail) || ('https://i.vimeocdn.com/video/' + h.picture_id + '_640x360.jpg'), url: (h.videos.medium || h.videos.small || h.videos.large).url, nombre: (h.tags || q).split(',')[0], credito: (h.user || '') + ' · Pixabay', dur: h.duration }
    : { id: 'px' + h.id, tipo: 'imagen', mini: h.webformatURL, url: h.largeImageURL || h.webformatURL, nombre: (h.tags || q).split(',')[0], credito: (h.user || '') + ' · Pixabay' });
}
async function bajarBlob(url) {
  try { const r = await fetch(url, { mode: 'cors' }); if (r.ok) return await r.blob(); } catch (e) {}
  if (ENSERVIDOR) { const r = await fetch('/api/descargar?u=' + encodeURIComponent(url)); if (r.ok) return await r.blob(); }
  throw new Error('no se pudo descargar');
}
async function achicarImagen(blob) {   // fotos enormes se guardan a 1920 px para no llenar la compu
  try {
    const bmp = await createImageBitmap(blob);
    if (bmp.width <= 1920 && blob.size < 1.5e6) return blob;
    const k = Math.min(1, 1920 / bmp.width);
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(res => c.toBlob(b => res(b || blob), 'image/jpeg', 0.88));
  } catch (e) { return blob; }
}
async function agregarDeInternet(r, usar, boton) {
  if (boton) { boton.disabled = true; boton.textContent = 'Descargando…'; }
  try {
    let blob = await bajarBlob(r.url);
    if (r.tipo === 'imagen') blob = await achicarImagen(blob);
    const o = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nombre: String(r.nombre || 'Foto').slice(0, 50), tipo: r.tipo, blob, fecha: Date.now(), credito: r.credito || '' };
    try { await idb.poner('fondos', o); } catch (e) { aviso('No se pudo guardar de forma permanente (¿poco espacio?).'); }
    blobs.set(o.id, o); pintarFondos();
    if (usar) { cfg.fondo = { tipo: 'propio', valor: o.id, nombre: o.nombre }; guardarCfg(); for (const e of escenas()) e.contKey = null; pintar(false); }
    if (boton) { boton.textContent = '✓ Agregado'; boton.classList.add('activo'); }
    aviso(usar ? 'Fondo agregado y en la pantalla.' : 'Agregado a “Descargados y míos”.');
  } catch (e) {
    if (boton) { boton.disabled = false; boton.textContent = 'Agregar'; }
    aviso('No se pudo descargar esta ' + (r.tipo === 'video' ? 'video' : 'foto') + '. Pruebe con otra.' + (ENSERVIDOR ? '' : ' (Abra Lumbrera con el .bat para que descargue mejor.)'), 7000);
  }
}
function panelBuscarFondos() {
  abrirModal('<h2>🔎 Fotos y videos reales para fondos</h2>' +
    '<div class="seg chico" id="bfFuente"><button data-v="openverse">Fotos · Openverse</button><button data-v="wikimedia">Fotos · Wikimedia</button><button data-v="pixabay">Fotos · Pixabay</button><button data-v="pixabayv">Videos · Pixabay</button></div>' +
    '<div id="bfClave" class="fila oculto"><input class="campo" id="bfKey" placeholder="Pegue su clave de Pixabay" style="flex:1" value="' + esc(cfg.pixabayKey) + '"><button class="btn" id="bfKeyAyuda">¿Cómo la saco? (gratis)</button></div>' +
    '<div class="fila"><input class="campo grande" id="bfQ" placeholder="Qué busca: cruz, atardecer, montañas, cielo, flores…" value="' + esc(busq.q) + '"><button class="btn primario" id="bfIr">Buscar</button></div>' +
    '<div class="chips" id="bfChips">' + SUGERIDAS.map(s => '<button class="btn mini">' + esc(s) + '</button>').join('') + '</div>' +
    '<div class="bf-res" id="bfRes"><div class="yt-vacio">Elija un tema o escriba qué busca. Necesita internet.<br><small>Lo que agregue queda guardado en esta compu y después funciona sin internet.</small></div></div>' +
    '<div class="fila" style="justify-content:space-between"><span class="nota">Openverse y Wikimedia: fotos libres (algunas piden mencionar al autor, que queda anotado). Pixabay: libres sin mencionar al autor.</span><div class="fila" style="margin:0"><button class="btn" id="bfMas" disabled>Más resultados</button><button class="btn primario" data-cerrar>Listo</button></div></div>');
  $('#modalCaja').classList.add('ancho');
  const verClave = () => $('#bfClave').classList.toggle('oculto', !busq.fuente.startsWith('pixabay'));
  segmento($('#bfFuente'), busq.fuente, v => { busq.fuente = v; verClave(); if (busq.q) correr(true); });
  verClave();
  $('#bfKey').addEventListener('input', ev => { cfg.pixabayKey = ev.target.value.trim(); guardarCfg(); });
  $('#bfKeyAyuda').addEventListener('click', () => { window.open('https://pixabay.com/api/docs/', '_blank'); aviso('Cree una cuenta gratis en pixabay.com; en la página de la API aparece su clave (Your API key). Cópiela y péguela aquí.', 9000); });
  const correr = async (nueva) => {
    const q = $('#bfQ').value.trim(); if (!q) return;
    if (nueva) { busq.pagina = 1; busq.res = []; }
    busq.q = q;
    const res = $('#bfRes');
    if (nueva) res.innerHTML = '<div class="yt-vacio">Buscando…</div>';
    try {
      const f = busq.fuente;
      const l = f === 'openverse' ? await buscarOpenverse(q, busq.pagina) : f === 'wikimedia' ? await buscarWikimedia(q, busq.pagina) : await buscarPixabay(q, busq.pagina, f === 'pixabayv');
      busq.res = busq.res.concat(l);
      res.innerHTML = busq.res.length ? busq.res.map((r, i) => '<div class="bf-item" data-i="' + i + '"><div class="bf-img" style="background-image:url(&quot;' + esc(r.mini) + '&quot;)">' + (r.tipo === 'video' ? '<span>▶ ' + (r.dur ? r.dur + ' s' : 'video') + '</span>' : '') + '</div><div class="bf-cred" title="' + esc(r.credito) + '">' + esc(r.credito || r.nombre) + '</div><div class="bf-acc"><button class="btn mini" data-a="agregar">Agregar</button><button class="btn mini enviar" data-a="usar">Usar ahora</button></div></div>').join('') : '<div class="yt-vacio">No se encontró nada. Pruebe con otra palabra (por ejemplo en inglés: “sunset”, “mountains”).</div>';
      $('#bfMas').disabled = !l.length;
    } catch (e) {
      res.innerHTML = '<div class="yt-vacio">' + (navigator.onLine ? 'No se pudo buscar: ' + esc(e.message) : 'No hay conexión a internet.') + '</div>';
    }
  };
  $('#bfIr').addEventListener('click', () => correr(true));
  $('#bfQ').addEventListener('keydown', ev => { if (ev.key === 'Enter') correr(true); });
  $('#bfChips').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; $('#bfQ').value = b.textContent; correr(true); });
  $('#bfMas').addEventListener('click', () => { busq.pagina++; correr(false); });
  $('#bfRes').addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const r = busq.res[+b.closest('.bf-item').dataset.i];
    agregarDeInternet(r, b.dataset.a === 'usar', b);
  });
  if (busq.q) correr(true);
}

/* ================= BOTONES DEL PANEL ================= */
$('#fonBuscar').addEventListener('click', panelBuscarFondos);
$('#cIdiomasCaja').addEventListener('click', ev => { const b = ev.target.closest('[data-c]'); if (b) alternarIdioma(b.dataset.c); });
$('#cIdiomasApagar').addEventListener('click', apagarIdiomas);
$('#cIdiomasCfg').addEventListener('click', () => { estTipo = 'idiomas'; activarTab('ajustes'); pintarControlesEstilo(); });
pintarBotonesIdioma();
$('#cLogo').addEventListener('click', alternarLogo);
$('#cBienvenida').addEventListener('click', mostrarBienvenida);
$('#cFranja').addEventListener('click', alternarFranja);
$('#btnMusicos').addEventListener('click', () => { const v = abrirVisor({ modo: 'escenario' }); if (v) aviso('Pantalla para músicos abierta: arrástrela a la TV o monitor de los músicos y haga doble clic para pantalla completa.', 8000); });
$('#btnCelular').addEventListener('click', panelCelular);
$('#bibVersiones').addEventListener('click', panelVersiones);
$('#canHistorial').addEventListener('click', verHistorialCantos);

/* ================= BOTONES "ENVIAR A LA PANTALLA" ================= */
// Biblia: proyecta lo escrito (cita, capítulo o libro) o busca las palabras
function buscarFrase() {
  const q = $('#bibFrase').value.trim(); if (!q) return;
  $('#bibSug').classList.add('oculto');
  bibBuscarTexto(q); $('#bibFraseX').classList.remove('oculto');
}
$('#bibFrase').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); buscarFrase(); } else if (ev.key === 'Escape') { ev.target.value = ''; } ev.stopPropagation(); });
$('#bibFraseBtn').addEventListener('click', buscarFrase);
$('#bibFraseX').addEventListener('click', () => { $('#bibFrase').value = ''; $('#bibFraseX').classList.add('oculto'); $('#bibTitulo').textContent = 'Elija un libro'; $('#bibVersos').innerHTML = ''; $('#bibFrase').focus(); });
$('#bibEnviar').addEventListener('click', () => {
  const q = $('#bibRef').value.trim();
  if (!q) { if (nav.origen === 'biblia' && nav.items.length) ir(Math.max(0, nav.i)); else aviso('Escriba una cita, por ejemplo Juan 3:16'); return; }
  $('#bibSug').classList.add('oculto');
  const r = parsearCita(q);
  if (r) { bibIr(r.b, r.c, Math.max(0, r.v), true); return; }
  if (soloLibro(q) && buscarLibro(q) >= 0) { const b = buscarLibro(q); $('#bibRef').value = bib.libros[b] + ' '; bibIr(b, 0, 0, true); return; }
  if (soloLibro(q) && q.trim().split(/\s+/).length < 2) { aviso('No encontré un libro llamado “' + q + '”.', 5000); return; }
  bibBuscarTexto(q); if (nav.items.length) ir(0);
});
// Cantos: proyecta la primera estrofa del primer canto encontrado
$('#canEnviar').addEventListener('click', () => {
  const p = $('#canLista .can-item');
  if (!p) { aviso('No hay ningún canto con ese nombre.'); return; }
  if (!cantoActual || cantoActual.key !== p.dataset.k) p.click();
  ir(nav.origen === 'canto' && nav.i >= 0 ? nav.i : 0);
});
// Videos: reproduce el enlace pegado o el primer resultado
$('#ytEnviar').addEventListener('click', async () => {
  const q = $('#ytBuscar').value.trim();
  const id = ytId(q);
  if (id) { fijarNav([], 'video'); proyectarYoutube(id, (ytLista[0] && ytLista[0].id === id && ytLista[0].t) || 'Video de YouTube'); return; }
  if (q && (!ytLista.length || ytLista.ultimaBusqueda !== q)) { await ytBuscar(); ytLista.ultimaBusqueda = q; }
  if (ytLista.length) { fijarNav([], 'video'); proyectarYoutube(ytLista[0].id, ytLista[0].t); }
  else if (!q) aviso('Pegue un enlace de YouTube o escriba qué buscar.');
});
// Texto rápido del panel “En vivo”: lo que escriba sale en la pantalla
function enviarRapido() {
  const t = $('#rapTexto').value.trim();
  if (!t) { aviso('Escriba algo para enviar a la pantalla.'); return; }
  fijarNav([], 'texto'); proyectarTexto(t, '', '', t.slice(0, 40));
  $('#rapTexto').select();
}
$('#rapEnviar').addEventListener('click', enviarRapido);
$('#rapTexto').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); enviarRapido(); } });

/* ================= INICIO ================= */
monitor = crearEscena($('#monitor'), document, false);
new ResizeObserver(() => { monitor.contKey = null; pintarContenido(monitor, false); pintarCinta(monitor); }).observe($('#monitor'));
iniciarBiblia(); iniciarTexto(); iniciarVideo(); iniciarAjustes(); iniciarFondos();
iniciarCantos();
iniciarInicio(); iniciarPalabra(); iniciarOfrenda(); iniciarRemoto();
Promise.all([cargarMedios(), cargarTraducciones(), cargarBibliasGuardadas()]).then(() => {
  for (const e of escenas()) { e.imgKey = null; e.logoEsq.removeAttribute('src'); }
  prevImg($('#lgPrev'), cfg.logo.src); prevImg($('#bvPrev'), cfg.bienvenida.src); prevImg($('#ofQrPrev'), cfg.ofrenda.qr);
  pintar(false); pintarBosquejo(false);
});
pintarHist(); actualizarSig(); estadoVisor();
activarTab(['ofrenda', 'palabra', 'inicio'].includes(store.get('tab', 'biblia')) ? 'biblia' : store.get('tab', 'biblia'));
if (document.fonts) document.fonts.ready.then(() => { monitor.contKey = null; pintar(false); });
if (ENSERVIDOR) { const ping = () => fetch('/__ping', { cache: 'no-store' }).catch(() => {}); ping(); setInterval(ping, 30000); }
window.addEventListener('beforeunload', () => { visoresVivos().forEach(v => { try { v.win.close(); } catch (e) {} }); });
pintar(false);
/* ================= SUBTÍTULOS EN VIVO (lo que dice el pastor, escrito y traducido) ================= */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
var sub = { on: false, items: [], parcial: '', ultimo: 0, rec: null, reintentos: 0, avisoT: 0 };   // var: se puede consultar antes de llegar aquí
function subIdiomas() { return idiomasActivos ? idiomasActivos().map(l => l.c || l) : []; }
function subAviso(msg, ms) { if (Date.now() - sub.avisoT > 20000) { sub.avisoT = Date.now(); aviso(msg, ms || 8000); } }
/* estado de los subtítulos a la vista: permiso, nivel del micrófono y lo que escucha */
const medidor = { stream: null, ctx: null, raf: 0 };
function subEstado(txt, tipo) {
  const box = $('#subEstado'); if (!box) return;
  box.classList.toggle('oculto', !sub.on && tipo !== 'error');
  $('#seTxt').textContent = txt; box.dataset.tipo = tipo || '';
}
function subOido(t) { const o = $('#seOido'); if (o) o.textContent = t ? '“' + t + '”' : ''; }
async function iniciarMedidor() {
  pararMedidor();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!sub.on) { st.getTracks().forEach(t => t.stop()); return; }
    medidor.stream = st;
    const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC(); medidor.ctx = ctx;
    const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(st).connect(an);
    const buf = new Uint8Array(an.fftSize); let silencioDesde = Date.now();
    const nombre = (st.getAudioTracks()[0] || {}).label || 'micrófono';
    $('#seMic').textContent = nombre;
    const paso = () => {
      an.getByteTimeDomainData(buf); let max = 0; for (const v of buf) max = Math.max(max, Math.abs(v - 128));
      const nivel = Math.min(1, max / 90);
      $('#seNivel').style.width = Math.round(nivel * 100) + '%';
      $('#seNivel').classList.toggle('alto', nivel > 0.95);
      if (nivel > 0.06) silencioDesde = Date.now();
      else if (Date.now() - silencioDesde > 15000 && sub.on) subEstado('🎙 No llega sonido del micrófono (revise el cable o la entrada en Windows)', 'aviso');
      medidor.raf = requestAnimationFrame(paso);
    };
    paso();
  } catch (e) {
    if (e.name === 'NotAllowedError') subEstado('⛔ El navegador no deja usar el micrófono: toque el candado (o el ícono 🎙 tachado) arriba → Permitir', 'error');
    else if (e.name === 'NotFoundError') subEstado('⛔ La compu no tiene ningún micrófono o entrada de sonido conectada', 'error');
    else subEstado('⛔ No se pudo abrir el micrófono: ' + e.message, 'error');
  }
}
function pararMedidor() {
  cancelAnimationFrame(medidor.raf);
  if (medidor.stream) medidor.stream.getTracks().forEach(t => t.stop());
  if (medidor.ctx) medidor.ctx.close().catch(() => {});
  medidor.stream = null; medidor.ctx = null;
  const n = $('#seNivel'); if (n) n.style.width = '0';
}
function subEncender() {
  if (!SR) { aviso('Este navegador no puede escuchar la voz. Instale Google Chrome y abra Lumbrera de nuevo con “Abrir Lumbrera”.', 10000); return; }
  if (!navigator.onLine) aviso('Los subtítulos en vivo necesitan internet.', 7000);
  sub.on = true; sub.items = []; sub.parcial = ''; sub.ultimo = Date.now(); sub.reintentos = 0;
  prepararTraductores(subIdiomas());
  subEstado('🎙 Encendiendo…', ''); subOido('');
  iniciarMedidor();
  arrancarEscucha();
  pintarBotonSub(); pintarSubTodo();
  const l = subIdiomas();
  aviso('🎙 Traducción en vivo encendida: hable al micrófono' + (l.length ? ' · traduciendo a ' + l.map(x => x.toUpperCase()).join(', ') : ' · por ahora solo en español: toque EN o FR para traducir') + '.', 7000);
}
function subApagar() {
  sub.on = false; sub.items = []; sub.parcial = '';
  try { if (sub.rec) { sub.rec.onend = null; sub.rec.abort(); } } catch (e) {}
  sub.rec = null; pintarBotonSub(); pintarSubTodo(); pararMedidor(); subEstado('', '');
}
function alternarSub() { if (sub.on) subApagar(); else subEncender(); }
function arrancarEscucha() {
  const r = new SR();
  r.lang = cfg.sub.voz || 'es-US'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
  r.onstart = () => { if (sub.on) subEstado('🎙 Escuchando… hable cerca del micrófono', 'ok'); };
  r.onresult = ev => {
    let parc = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const t = (ev.results[i][0].transcript || '').trim();
      if (ev.results[i].isFinal) { if (t) agregarFrase(t); } else parc += t + ' ';
    }
    sub.parcial = parc.trim(); sub.ultimo = Date.now(); sub.reintentos = 0;
    if (sub.parcial) traducirParcial();
    subEstado('🎙 Escuchando y escribiendo', 'ok'); const mo = $('#seMotor'); if (mo) mo.textContent = tradMotor === 'rapido' ? '⚡ traductor rápido' : tradMotor === 'internet' ? '🌐 traductor por internet' : ''; subOido(sub.parcial || (sub.items.length ? sub.items[sub.items.length - 1].es : ''));
    pintarSubTodo();
  };
  r.onerror = ev => {
    const EXPL = { 'not-allowed': '⛔ Sin permiso para el micrófono: toque el candado arriba → Micrófono → Permitir', 'service-not-allowed': '⛔ Este navegador no permite reconocer la voz aquí. Pruebe con Google Chrome.', 'audio-capture': '⛔ No hay micrófono o entrada de sonido conectada', 'network': '⛔ Sin conexión con el servicio de voz (revise internet; en Edge a veces falla: pruebe Google Chrome)', 'language-not-supported': '⛔ El navegador no reconoce ese tipo de español: cambie “Español del que habla” en Ajustes de subtítulos' };
    if (EXPL[ev.error]) subEstado(EXPL[ev.error], 'error');
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { aviso('Lumbrera no tiene permiso para usar el micrófono. Toque el candado o el ícono del micrófono arriba y elija “Permitir”.', 12000); subApagar(); }
    else if (ev.error === 'audio-capture') { aviso('No se encontró ningún micrófono. Conecte la salida de la consola o un micrófono a la compu.', 10000); subApagar(); }
    else if (ev.error === 'network') subAviso('Sin internet: los subtítulos se pausan hasta que vuelva la conexión.');
  };
  r.onend = () => {   // el navegador corta la escucha cada tanto: se vuelve a encender sola
    if (!sub.on) return;
    sub.reintentos++;
    setTimeout(() => { if (sub.on) { try { arrancarEscucha(); } catch (e) {} } }, Math.min(5000, 250 * sub.reintentos));
  };
  sub.rec = r;
  try { r.start(); } catch (e) {}
}
async function traducirTrozos(texto, lang) {
  // el traductor gratis acepta frases cortas: se corta en pedazos
  const partes = []; let resto = texto;
  while (resto.length > 420) { let i = resto.lastIndexOf(' ', 420); if (i < 200) i = 420; partes.push(resto.slice(0, i)); resto = resto.slice(i).trim(); }
  if (resto) partes.push(resto);
  const out = []; for (const p of partes) out.push(await traducirLinea(p, lang));
  return out.join(' ');
}
/* traducción mientras habla: se corta lo dicho en pedazos cortos que se traducen una sola vez;
   solo la “cola” (las últimas palabras, que todavía cambian) se vuelve a traducir. Así es rápido y gasta poco. */
const vivoTr = { fijas: [], fijasN: 0, colaTxt: '', colaTr: {}, t: 0, pidiendo: false, timer: 0 };
const TROZO = 8;
function palabrasDe(t) { return String(t || '').split(/\s+/).filter(Boolean); }
function reiniciarVivoTr() { vivoTr.fijas = []; vivoTr.fijasN = 0; vivoTr.colaTxt = ''; vivoTr.colaTr = {}; }
function traducirParcial() {
  clearTimeout(vivoTr.timer);
  const langs = subIdiomas(); if (!langs.length || !sub.parcial) return;
  const w = palabrasDe(sub.parcial);
  if (w.length < vivoTr.fijasN) reiniciarVivoTr();   // el reconocimiento rehízo la frase
  // cerrar pedazos completos (con 3 palabras de margen: las últimas todavía se corrigen)
  while (w.length - vivoTr.fijasN >= TROZO + 3) {
    const seg = { es: w.slice(vivoTr.fijasN, vivoTr.fijasN + TROZO).join(' '), tr: {} };
    vivoTr.fijas.push(seg); vivoTr.fijasN += TROZO; vivoTr.colaTxt = ''; vivoTr.colaTr = {};
    langs.forEach(l => traducirLinea(seg.es, l).then(r => { seg.tr[l] = r; pintarSubTodo(); }).catch(() => {}));
  }
  const cola = w.slice(vivoTr.fijasN).join(' ');
  if (!cola || cola === vivoTr.colaTxt || vivoTr.pidiendo) return;
  const rapido = langs.every(l => tradLocal.mapa.has(l));
  // traductor de Chrome: casi al instante. Por internet: cada 0,9 s y con 3 palabras nuevas (cuida el límite diario gratis)
  const espera = rapido ? 200 : 900;
  if (!rapido && palabrasDe(cola).length - palabrasDe(vivoTr.colaTxt).length < 3 && vivoTr.colaTxt && Date.now() - vivoTr.t < 1500) { vivoTr.timer = setTimeout(traducirParcial, 1500 - (Date.now() - vivoTr.t)); return; }
  if (Date.now() - vivoTr.t < espera) { vivoTr.timer = setTimeout(traducirParcial, espera); return; }
  vivoTr.pidiendo = true; vivoTr.t = Date.now();
  const pedido = cola, base = vivoTr.fijasN;
  Promise.all(langs.map(l => traducirLinea(pedido, l).then(r => [l, r]).catch(() => [l, null])))
    .then(rs => { if (vivoTr.fijasN === base) { vivoTr.colaTxt = pedido; rs.forEach(([l, r]) => { if (r) vivoTr.colaTr[l] = r; }); pintarSubTodo(); } })
    .finally(() => { vivoTr.pidiendo = false; if (sub.parcial && palabrasDe(sub.parcial).slice(vivoTr.fijasN).join(' ') !== vivoTr.colaTxt) vivoTr.timer = setTimeout(traducirParcial, 30); });
}
function trParcial(l) {   // lo que se está diciendo, ya traducido (pedazos + cola)
  return vivoTr.fijas.map(x => x.tr[l] || '…').concat(vivoTr.colaTr[l] ? [vivoTr.colaTr[l]] : []).join(' ').trim();
}
function agregarFrase(t) {
  const w = palabrasDe(t);
  const usarPedazos = vivoTr.fijasN > 0 && w.length >= vivoTr.fijasN && w.slice(0, vivoTr.fijasN).join(' ').toLowerCase() === vivoTr.fijas.map(x => x.es).join(' ').toLowerCase();
  const fijas = usarPedazos ? vivoTr.fijas.slice() : [], resto = usarPedazos ? w.slice(vivoTr.fijasN).join(' ') : t;
  const previa = {}; for (const l of subIdiomas()) previa[l] = trParcial(l);
  reiniciarVivoTr(); clearTimeout(vivoTr.timer);
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (!/[.!?¿¡…]$/.test(t)) t += '.';
  const it = { es: t, tr: {} };
  sub.items.push(it); if (sub.items.length > 12) sub.items.shift();
  sub.ultimo = Date.now();
  for (const lang of subIdiomas()) {
    it.tr[lang] = previa[lang] || '…';   // mientras llega la final, queda la que ya se veía
    const pide = resto.trim() ? traducirTrozos(resto, lang) : Promise.resolve('');
    pide.then(x => {
      const partes = fijas.map(f => f.tr[lang] || '').concat([x]).join(' ').trim();
      let r = partes || x; r = r.charAt(0).toUpperCase() + r.slice(1); if (!/[.!?…]$/.test(r)) r += '.';
      it.tr[lang] = r; pintarSubTodo();
    })
      .catch(err => { it.tr[lang] = ''; tradError = err.message; subAviso(explicarErrorTrad(err.message)); subEstado('⛔ ' + explicarErrorTrad(err.message), 'error'); pintarSubTodo(); });
  }
}
function htmlSub(e) {
  if (!sub.on) return '';
  if (e && !e.soloTrad && visorTraduccion()) return '';   // con pantalla de traducción abierta, lo hablado solo sale ahí
  const S = cfg.sub, langs = subIdiomas();
  const silencio = (Date.now() - sub.ultimo) / 1000 > S.ocultar;
  if (silencio && !sub.parcial) return '';
  const ult = sub.items.slice(-(e && e.soloTrad ? Math.max(3, S.frases) : S.frases));
  const bloques = [];
  const conEs = (S.espanol && !(e && e.soloTrad)) || !langs.length;
  for (const it of ult) {
    if (conEs) bloques.push('<div class="st-es">' + esc(it.es) + '</div>');
    for (const l of langs) if (it.tr[l]) bloques.push('<div class="st-tr" style="color:' + (datosIdioma(l).col || '#bfe3ff') + '">' + esc(it.tr[l]) + '</div>');
  }
  if (e && e.soloTrad && langs.length && sub.parcial) {
    for (const l of langs) { const tp = trParcial(l); if (tp) bloques.push('<div class="st-tr st-parcial" style="color:' + (datosIdioma(l).col || '#bfe3ff') + '">' + esc(tp) + '</div>'); }
  }
  if (sub.parcial && conEs && !(e && e.soloTrad && langs.length)) { const p = sub.parcial.length > 160 ? '…' + sub.parcial.slice(-160) : sub.parcial; bloques.push('<div class="st-es st-parcial">' + esc(p) + '</div>'); }
  return bloques.join('');
}
function pintarSub(e) {
  if (!e.subt || !sub) return;
  const html = negro ? '' : htmlSub(e);
  if (e.soloTrad) { e.caja.style.visibility = 'hidden'; e.ref.style.visibility = 'hidden'; }   // esta pantalla es solo para la prédica traducida
  if (!html) { e.subt.classList.add('oculto'); return; }
  if (e.soloTrad) {
    const H2 = e.r.clientHeight || 1, s2 = e.subt;
    s2.classList.remove('oculto'); s2.classList.add('subt-full');
    s2.style.top = s2.style.bottom = (H2 * 0.05 + zona(e, H2)) + 'px';
    s2.style.background = 'none'; s2.style.maxHeight = 'none';
    if (s2._html !== html) { s2.innerHTML = html; s2._html = html; ajustarCaja(s2, H2, H2 * 0.13, H2 * 0.035); }
    return;
  }
  const S = cfg.sub, H = e.r.clientHeight || 1;
  const cinOn = cinta.activa && cinta.lineas && cinta.lineas.length;
  const cinAbajo = cfg.cinPos !== 'arriba';
  const extra = (S.pos === 'abajo' ? (cinOn && cinAbajo) : (cinOn && !cinAbajo)) ? altoCinta(H) : 0;
  const s = e.subt;
  s.classList.remove('oculto');
  s.style.fontSize = (H * S.tam / 100) + 'px';
  s.style.top = S.pos === 'arriba' ? (H * 0.03 + extra) + 'px' : 'auto';
  s.style.bottom = S.pos === 'abajo' ? (H * 0.04 + extra + zona(e, H)) + 'px' : 'auto';
  s.style.background = 'rgba(0,0,0,' + S.opacidad + ')';
  s.style.maxHeight = (H * 0.36) + 'px';
  if (s._html !== html) { s.innerHTML = html; s._html = html; }
}
function pintarSubTodo() { for (const e of escenas()) { try { pintarSub(e); } catch (x) {} } }
function pintarBotonSub() {
  const b = $('#cSub'); if (!b) return;
  b.classList.toggle('activo', sub.on); b.classList.toggle('escuchando', sub.on);
  b.textContent = sub.on ? '🎙 Traduciendo…' : '🎙 Traducción en vivo';
}
function ajustesSub() {
  abrirModal('<h2>🎙 Traducción en vivo</h2><p class="nota">No hay que escribir nada: Lumbrera escucha al pastor por el micrófono de la compu (lo mejor: un cable desde la consola de sonido) y pone en las pantallas lo que dice, como subtítulos. Traduce a los idiomas que estén encendidos con los botones 🌐 (EN, FR…). Necesita internet y funciona mejor en Google Chrome.</p><div id="subCtl"></div><div class="fila" style="justify-content:flex-end;margin-top:12px"><button class="btn primario" data-cerrar>Listo</button></div>');
  construirControles($('#subCtl'), [
    { k: 'espanol', t: 'check', l: 'Mostrar también el español' },
    { k: 'tam', t: 'rango', l: 'Tamaño de letra', min: 2.5, max: 9, step: 0.5, f: v => v },
    { k: 'frases', t: 'rango', l: 'Frases a la vista', min: 1, max: 3, step: 1, f: v => v },
    { k: 'pos', t: 'botones', l: 'Lugar en la pantalla', o: [['abajo', 'Abajo'], ['arriba', 'Arriba']] },
    { k: 'opacidad', t: 'rango', l: 'Fondo detrás de los subtítulos', min: 0, max: 0.95, step: 0.05, f: v => Math.round(v * 100) + '%' },
    { k: 'ocultar', t: 'rango', l: 'Esconder si hay silencio (segundos)', min: 3, max: 30, step: 1, f: v => v + ' s' },
    { k: 'voz', t: 'select', l: 'Español del que habla', o: [['es-US', 'Latinoamérica'], ['es-MX', 'México y Centroamérica'], ['es-CO', 'Colombia'], ['es-AR', 'Argentina'], ['es-ES', 'España']] }
  ], () => cfg.sub, () => pintarSubTodo());
  const c = document.createElement('div'); c.className = 'ctl'; c.innerHTML = '<label>Correo (opcional: el traductor gratis permite muchas más palabras por día)</label><div class="ctl-v"><input class="campo" id="subCorreo" placeholder="su correo" value="' + esc(cfg.idiomas.correo || '') + '"></div>';
  $('#subCtl').appendChild(c);
  $('#subCorreo').addEventListener('input', ev => { cfg.idiomas.correo = ev.target.value.trim(); guardarCfg(); });
}
function iniciarSub() {
  cfg.sub = Object.assign({ espanol: true, tam: 4.5, frases: 2, pos: 'abajo', opacidad: 0.6, ocultar: 8, voz: 'es-US' }, cfg.sub || {});
  $('#cSub').addEventListener('click', alternarSub);
  $('#cSubCfg').addEventListener('click', ajustesSub);
  setInterval(() => { if (sub.on) pintarSubTodo(); }, 1000);   // esconde los subtítulos en el silencio
  pintarBotonSub();
}

/* ================= TAMAÑO DE LOS CUADROS (arrastrar bordes y letra A− A+) ================= */
const TAM_DEF = { vivo: 0, vivoBib: 0, libros: 0, monitor: 0, zl: 1, zv: 1, zh: 1 };
let tam = Object.assign({}, TAM_DEF, store.get('tam', {}));
function aplicarTam() {
  const r = document.documentElement.style;
  const px = v => v ? v + 'px' : '';
  r.setProperty('--vivo', tam.vivo ? tam.vivo + 'px' : 'minmax(360px,32vw)');
  r.setProperty('--vivoBib', tam.vivoBib ? tam.vivoBib + 'px' : 'minmax(460px,52vw)');
  r.setProperty('--libros', tam.libros ? tam.libros + 'px' : 'minmax(200px,41%)');
  r.setProperty('--monitor', tam.monitor ? tam.monitor + '%' : '');
  r.setProperty('--zl', tam.zl); r.setProperty('--zv', tam.zv); r.setProperty('--zh', tam.zh);
  document.body.classList.toggle('mon-propio', !!tam.monitor);
  void px;
}
function guardarTam() { store.set('tam', tam); aplicarTam(); setTimeout(() => { try { adaptarMonitor(); pintar(false); } catch (e) {} }, 0); }
// arrastrar un borde: fn recibe cuánto se movió el mouse (dx, dy) desde que se apretó
function tirador(el, alMover, alReiniciar) {
  el.addEventListener('pointerdown', ev => {
    ev.preventDefault(); el.setPointerCapture(ev.pointerId); el.classList.add('arrastrando'); document.body.classList.add('arrastrando');
    const x0 = ev.clientX, y0 = ev.clientY; const fin = alMover(0, 0, true);
    const mover = e => { alMover(e.clientX - x0, e.clientY - y0, false, fin); aplicarTam(); };
    const soltar = () => { el.removeEventListener('pointermove', mover); el.removeEventListener('pointerup', soltar); el.classList.remove('arrastrando'); document.body.classList.remove('arrastrando'); guardarTam(); };
    el.addEventListener('pointermove', mover); el.addEventListener('pointerup', soltar);
  });
  el.addEventListener('dblclick', () => { alReiniciar(); guardarTam(); aviso('Tamaño original.', 2000); });
}
function botonesZoom(clave, titulo) {
  const d = document.createElement('div'); d.className = 'zoom-ctl'; d.title = titulo + ' (también: Ctrl + rueda del mouse)';
  d.innerHTML = '<button data-z="-1" title="Letra más chica">A−</button><button data-z="1" title="Letra más grande">A+</button>';
  d.addEventListener('mousedown', ev => ev.preventDefault());
  d.addEventListener('click', ev => { const b = ev.target.closest('[data-z]'); if (!b) return; ev.stopPropagation(); zoomCaja(clave, +b.dataset.z); });
  return d;
}
function zoomCaja(clave, dir) {
  tam[clave] = Math.round(Math.min(2.2, Math.max(0.6, (tam[clave] || 1) + dir * 0.1)) * 10) / 10;
  guardarTam(); aviso('Tamaño de letra: ' + Math.round(tam[clave] * 100) + '%', 1200);
}
function ruedaZoom(el, clave) {
  el.addEventListener('wheel', ev => { if (!ev.ctrlKey) return; ev.preventDefault(); zoomCaja(clave, ev.deltaY < 0 ? 1 : -1); }, { passive: false });
}
function iniciarTam() {
  aplicarTam();
  const panel = $('.panel-vivo'), app = $('.app');
  // 1) borde entre el centro y el panel "En vivo"
  const t1 = document.createElement('div'); t1.className = 'tirador vert'; t1.title = 'Arrastre para agrandar o achicar · doble clic = tamaño original';
  panel.appendChild(t1);
  tirador(t1, (dx, dy, ini, w0) => {
    if (ini) return panel.getBoundingClientRect().width;
    const k = document.body.classList.contains('tab-biblia') ? 'vivoBib' : 'vivo';
    tam[k] = Math.round(Math.min(window.innerWidth - 420, Math.max(300, w0 - dx)));
  }, () => { tam.vivo = 0; tam.vivoBib = 0; });
  // 2) borde entre los libros y los versículos
  const der = $('.bib-derecha');
  const t2 = document.createElement('div'); t2.className = 'tirador vert lib'; t2.title = 'Arrastre para cambiar el ancho de la lista de libros · doble clic = original';
  der.appendChild(t2);
  tirador(t2, (dx, dy, ini, w0) => {
    if (ini) return $('#bibLibros').getBoundingClientRect().width;
    tam.libros = Math.round(Math.min($('.bib-cuerpo').getBoundingClientRect().width - 220, Math.max(110, w0 + dx)));
  }, () => { tam.libros = 0; });
  // 3) borde arriba del historial: más historial = vista en vivo más chica
  const t3 = document.createElement('div'); t3.className = 'tirador horiz solo-biblia'; t3.title = 'Arrastre hacia arriba para agrandar el historial · doble clic = original';
  panel.insertBefore(t3, $('.hist-cab'));
  tirador(t3, (dx, dy, ini, p0) => {
    if (ini) return $('#monitor').getBoundingClientRect().width / panel.clientWidth * 100;
    const dPct = (dy * 16 / 9) / panel.clientWidth * 100;
    tam.monitor = Math.round(Math.min(100, Math.max(20, p0 + dPct)));
  }, () => { tam.monitor = 0; });
  // letra: A− A+ al pasar el mouse, y Ctrl + rueda
  const libros = $('#bibLibros');
  const zl = botonesZoom('zl', 'Letra de la lista de libros');
  const ponerZl = () => { if (!libros.contains(zl)) libros.insertBefore(zl, libros.firstChild); };
  new MutationObserver(ponerZl).observe(libros, { childList: true }); ponerZl();
  ruedaZoom(libros, 'zl');
  $('.bib-titulo').appendChild(botonesZoom('zv', 'Letra de los versículos'));
  ruedaZoom($('.bib-derecha'), 'zv');
  $('.hist-cab').insertBefore(botonesZoom('zh', 'Letra del historial'), $('#histBorrar'));
  ruedaZoom($('#historial'), 'zh');
}

/* ================= TRANSMITIR (Facebook, YouTube… con OBS Studio) ================= */
// Lumbrera no transmite sola (un navegador no puede enviar video a Facebook/YouTube):
// usa OBS Studio (gratis), lo maneja desde aquí y le da una “capa” con versículos, cantos y traducción.
const obs = { ws: null, ok: false, vivo: false, grabando: false, inicio: 0, escenas: [], escena: '', pid: 0, esperas: new Map(), reloj: 0 };
function transCfg() { const d = { url: 'ws://localhost:4455', clave: '', capa: false, modo: 'abajo', idiomas: true }; if (!cfg.trans) cfg.trans = {}; for (const k in d) if (cfg.trans[k] === undefined) cfg.trans[k] = d[k]; return cfg.trans; }
function obsEnviar(op, d) { if (obs.ws && obs.ws.readyState === 1) obs.ws.send(JSON.stringify({ op, d })); }
function obsPedir(tipo, datos) {
  return new Promise((ok, mal) => {
    if (!obs.ok) { mal(new Error('OBS no está conectado')); return; }
    const id = 'l' + (++obs.pid); obs.esperas.set(id, { ok, mal });
    obsEnviar(6, { requestType: tipo, requestId: id, requestData: datos || {} });
    setTimeout(() => { if (obs.esperas.has(id)) { obs.esperas.delete(id); mal(new Error('OBS no respondió')); } }, 8000);
  });
}
async function sha256b64(txt) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return btoa(String.fromCharCode(...new Uint8Array(h)));
}
function obsConectar(silencioso) {
  const T = transCfg();
  try { if (obs.ws) obs.ws.close(); } catch (e) {}
  obs.ok = false; pintarTrans();
  let ws; try { ws = new WebSocket(T.url); } catch (e) { if (!silencioso) aviso('Dirección de OBS no válida.', 5000); return; }
  obs.ws = ws;
  transEstado('Conectando con OBS…', '');
  ws.onmessage = async ev => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.op === 0) {   // Hello
      const d = { rpcVersion: 1, eventSubscriptions: 64 | 4 };   // salidas (transmitir/grabar) y escenas
      if (m.d.authentication) {
        if (!T.clave) { transEstado('⛔ OBS pide contraseña: escríbala abajo y toque Conectar.', 'error'); ws.close(); return; }
        d.authentication = await sha256b64(await sha256b64(T.clave + m.d.authentication.salt) + m.d.authentication.challenge);
      }
      obsEnviar(1, d);
    } else if (m.op === 2) {   // Identified
      obs.ok = true; transEstado('✅ Conectado con OBS', 'ok'); obsLeerTodo(); if (!T.usado) { T.usado = true; guardarCfg(); }
    } else if (m.op === 7) {   // respuesta
      const p = obs.esperas.get(m.d.requestId); if (!p) return; obs.esperas.delete(m.d.requestId);
      if (m.d.requestStatus && m.d.requestStatus.result) p.ok(m.d.responseData || {}); else p.mal(new Error((m.d.requestStatus && m.d.requestStatus.comment) || 'OBS no pudo hacerlo'));
    } else if (m.op === 5) {   // eventos
      const t = m.d.eventType, x = m.d.eventData || {};
      if (t === 'StreamStateChanged') { obs.vivo = !!x.outputActive; if (obs.vivo && !obs.inicio) obs.inicio = Date.now(); if (!obs.vivo) obs.inicio = 0; pintarTrans(); }
      if (t === 'RecordStateChanged') { obs.grabando = !!x.outputActive; pintarTrans(); }
      if (t === 'CurrentProgramSceneChanged') { obs.escena = x.sceneName; pintarTrans(); }
      if (t === 'SceneListChanged') obsLeerTodo();
    }
  };
  ws.onclose = ev => {
    const antes = obs.ok; obs.ok = false; obs.ws = null; pintarTrans();
    if (ev.code === 4009) transEstado('⛔ Contraseña de OBS incorrecta.', 'error');
    else transEstado('OBS no está abierto todavía. Ábralo y Lumbrera se conecta sola (si no, revise en OBS: Herramientas → Ajustes del servidor WebSocket → Activar).', silencioso && !antes ? '' : 'aviso');
  };
  ws.onerror = () => {};
}
async function obsLeerTodo() {
  try {
    const s = await obsPedir('GetStreamStatus'); obs.vivo = !!s.outputActive; obs.inicio = obs.vivo ? Date.now() - (s.outputDuration || 0) : 0;
    const r = await obsPedir('GetRecordStatus'); obs.grabando = !!r.outputActive;
    const e = await obsPedir('GetSceneList'); obs.escenas = (e.scenes || []).map(x => x.sceneName).reverse(); obs.escena = e.currentProgramSceneName || '';
  } catch (err) {}
  pintarTrans();
}
async function obsAccion(tipo, msg) { try { await obsPedir(tipo); if (msg) aviso(msg, 4000); } catch (e) { aviso('OBS: ' + e.message, 7000); } }
function transEstado(txt, tipo) { const el = $('#trEstado'); if (el) { el.textContent = txt; el.dataset.tipo = tipo || ''; } }
function duracion(ms) { const s = Math.floor(ms / 1000); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
function pintarTrans() {
  const T = transCfg();
  const bTx = $('#trTransmitir'); if (!bTx) return;
  bTx.disabled = !obs.ok; $('#trGrabar').disabled = !obs.ok;
  bTx.textContent = obs.vivo ? '⏹ Terminar transmisión' : '🔴 Empezar a transmitir';
  bTx.classList.toggle('peligro', obs.vivo); bTx.classList.toggle('enviar', !obs.vivo);
  $('#trGrabar').textContent = obs.grabando ? '⏹ Parar grabación' : '⏺ Grabar en la compu';
  $('#trEscenas').innerHTML = obs.ok && obs.escenas.length ? obs.escenas.map(n => '<button class="btn' + (n === obs.escena ? ' activo' : '') + '" data-esc="' + esc(n) + '">' + esc(n) + '</button>').join('') : '<span class="nota">' + (obs.ok ? 'OBS no tiene escenas.' : 'Conecte OBS para ver sus escenas.') + '</span>';
  const vivoTxt = obs.vivo ? '🔴 EN VIVO ' + duracion(Date.now() - obs.inicio) : '';
  $('#trReloj').textContent = vivoTxt;
  const ind = $('#indVivo'); ind.textContent = vivoTxt; ind.classList.toggle('oculto', !obs.vivo);
  $('#trCapa').checked = !!T.capa;
  const base = location.origin + '/app/obs.html';
  $('#trUrl').textContent = base + '?modo=' + T.modo + (T.idiomas ? '' : '&idiomas=0');
  $$('#trModo [data-v]').forEach(b => b.classList.toggle('activo', b.dataset.v === T.modo));
  $('#trIdiomas').checked = !!T.idiomas;
}
function iniciarTrans() {
  const T = transCfg();
  $('#trObsUrl').value = T.url; $('#trObsClave').value = T.clave;
  $('#trObsUrl').addEventListener('change', ev => { T.url = ev.target.value.trim() || 'ws://localhost:4455'; guardarCfg(); });
  $('#trObsClave').addEventListener('change', ev => { T.clave = ev.target.value; guardarCfg(); });
  $('#trConectar').addEventListener('click', () => obsConectar(false));
  $('#trTransmitir').addEventListener('click', () => {
    if (obs.vivo) {   // para no cortar sin querer: hay que tocar dos veces
      if (obs.seguro && Date.now() - obs.seguro < 4000) { obs.seguro = 0; obsAccion('StopStream', 'Transmisión terminada.'); }
      else { obs.seguro = Date.now(); $('#trTransmitir').textContent = '¿Terminar? Toque otra vez'; setTimeout(pintarTrans, 4000); }
    }
    else obsAccion('StartStream', '🔴 Empezando la transmisión…');
  });
  $('#trGrabar').addEventListener('click', () => obsAccion(obs.grabando ? 'StopRecord' : 'StartRecord', obs.grabando ? 'Grabación guardada en la carpeta de videos de OBS.' : '⏺ Grabando…'));
  $('#trEscenas').addEventListener('click', ev => { const b = ev.target.closest('[data-esc]'); if (b) obsPedir('SetCurrentProgramScene', { sceneName: b.dataset.esc }).catch(e => aviso('OBS: ' + e.message, 5000)); });
  $('#trCapa').addEventListener('change', ev => { T.capa = ev.target.checked; guardarCfg(); iniciarRemoto(); pintarTrans(); });
  $('#trModo').addEventListener('click', ev => { const b = ev.target.closest('[data-v]'); if (!b) return; T.modo = b.dataset.v; guardarCfg(); pintarTrans(); });
  $('#trIdiomas').addEventListener('change', ev => { T.idiomas = ev.target.checked; guardarCfg(); pintarTrans(); });
  $('#trCopiar').addEventListener('click', () => { const u = $('#trUrl').textContent; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => aviso('Dirección copiada. Péguela en OBS.', 3000)).catch(() => aviso('Seleccione la dirección y cópiela con Ctrl + C.', 4000)); });
  $('#trAbrirCapa').addEventListener('click', () => window.open($('#trUrl').textContent, 'lumbrera_capa', 'width=960,height=540'));
  if (!ENSERVIDOR) $('#trCapaAviso').classList.remove('oculto');
  setInterval(() => { if (obs.vivo) pintarTrans(); }, 1000);
  // mientras la pestaña Transmitir está abierta, intenta conectarse sola cada 15 s
  setInterval(() => { if (!obs.ok && !obs.ws && document.body.classList.contains('tab-transmitir')) obsConectar(true); }, 15000);
  pintarTrans();
  if (T.usado) obsConectar(true);   // si ya se usó OBS antes y está abierto, se conecta solo (si no, no gasta nada)
  else transEstado('Sin conectar. Abra OBS y toque “Conectar” (en “Conexión con OBS”).', '');
}

/* ---------- grabar solo el audio de la prédica (sin OBS) ---------- */
const grab = { rec: null, partes: [], inicio: 0, t: 0 };
async function grabarAudio() {
  if (grab.rec) { grab.rec.stop(); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) { aviso('Este navegador no puede grabar audio.', 6000); return; }
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const tipo = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
    const r = new MediaRecorder(st, tipo ? { mimeType: tipo, audioBitsPerSecond: 64000 } : undefined);
    grab.rec = r; grab.partes = []; grab.inicio = Date.now();
    r.ondataavailable = ev => { if (ev.data && ev.data.size) grab.partes.push(ev.data); };
    r.onstop = () => {
      st.getTracks().forEach(t => t.stop()); clearInterval(grab.t);
      const blob = new Blob(grab.partes, { type: r.mimeType || 'audio/webm' });
      const d = new Date(), f = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + 'h' + String(d.getMinutes()).padStart(2, '0');
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Predica ' + f + '.webm'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      grab.rec = null; pintarGrab(); aviso('Grabación guardada en Descargas (' + Math.round(blob.size / 1048576 * 10) / 10 + ' MB).', 8000);
    };
    r.start(10000);   // guarda un pedazo cada 10 s (si algo falla, no se pierde todo)
    grab.t = setInterval(pintarGrab, 1000); pintarGrab();
    aviso('⏺ Grabando el audio de la prédica.', 4000);
  } catch (e) { aviso(e.name === 'NotAllowedError' ? 'Permita el micrófono para grabar (candado arriba → Micrófono → Permitir).' : 'No se pudo grabar: ' + e.message, 8000); }
}
function pintarGrab() {
  const b = $('#trAudio'); if (!b) return;
  b.textContent = grab.rec ? '⏹ Parar y guardar (' + duracion(Date.now() - grab.inicio) + ')' : '⏺ Grabar audio de la prédica';
  b.classList.toggle('peligro', !!grab.rec);
}

/* ================= AUTO-TUNE (corrige la afinación de los cantantes en vivo) ================= */
// La voz entra por una entrada de sonido (cable desde la consola), se corrige y sale por una salida (de vuelta a la consola).
// El procesador está en app/afinador.js: solo se carga al encender y corre en el hilo de audio del navegador.
const NOTAS_ES = ['Do', 'Do#', 'Re', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si'];
const NOTAS_LET = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const AF_FUERZA_NOTA = {
  suave: 'Corrige despacio: casi no se nota y respeta el vibrato. Para voces que ya cantan bastante bien.',
  normal: 'Corrige firme pero natural. La recomendada para el culto.',
  robot: 'Lleva cada nota justo al centro, al instante: suena “robótico”, como el efecto de la radio.'
};
const afin = { ctx: null, nodo: null, stream: null, fuente: null, on: false, cargando: false, silencioDesde: 0, avisoSilencio: false };
const afParams = () => { const a = cfg.afin; return { canal: a.canal, tono: a.tono, escala: a.escala, fuerza: a.fuerza, corregir: a.corregir, ganancia: a.volumen }; };
function afEnviar() { if (afin.nodo) afin.nodo.port.postMessage({ p: afParams() }); }
function afEstado(txt, tipo) { $('#afEstadoTxt').textContent = txt; $('#afEstado').dataset.tipo = tipo || ''; if (tipo !== 'ok') $('#afAtraso').textContent = ''; }
function cargarAfinador() {
  if (window.LUM_AFINADOR) return Promise.resolve(true);
  return new Promise(ok => { const sc = document.createElement('script'); sc.src = 'app/afinador.js'; sc.onload = () => ok(!!window.LUM_AFINADOR); sc.onerror = () => ok(false); document.head.appendChild(sc); });
}
async function afEncender(solo) {
  if (afin.on || afin.cargando) return;
  if (!window.AudioWorkletNode || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { afEstado('⛔ Este navegador no puede hacer Auto-tune. Instale Google Chrome y abra Lumbrera con “Abrir Lumbrera”.', 'error'); return; }
  afin.cargando = true; afEstado('Encendiendo…', ''); pintarAfin();
  let ctx = null, st = null;
  try {
    if (!(await cargarAfinador())) throw new Error('falta el archivo app/afinador.js');
    ctx = new AudioContext({ latencyHint: 'interactive' });
    const codigo = '(' + window.LUM_AFINADOR.toString() + ')()';
    const url = URL.createObjectURL(new Blob([codigo], { type: 'application/javascript' }));
    try { await ctx.audioWorklet.addModule(url); }
    catch (e) { await ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(codigo)); }   // abierto desde el archivo (sin servidor)
    finally { URL.revokeObjectURL(url); }
    const a = cfg.afin;
    const pedir = id => navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, latency: { ideal: 0.003 } }, id ? { deviceId: { exact: id } } : {}) });
    try { st = await pedir(a.entrada); }
    catch (e) {
      if (!a.entrada || !['OverconstrainedError', 'NotFoundError', 'NotReadableError'].includes(e.name)) throw e;
      st = await pedir(''); aviso('No se encontró la entrada elegida: se usa la de Windows.', 7000); solo = true;
    }
    if (a.salida && ctx.setSinkId) { try { await ctx.setSinkId(a.salida); } catch (e) { aviso('No se encontró la salida elegida: se usa la de Windows.', 7000); solo = true; } }
    const fuente = ctx.createMediaStreamSource(st);
    const nodo = new AudioWorkletNode(ctx, 'lumbrera-afinador', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'discrete' });
    nodo.port.onmessage = ev => afMedidor(ev.data);
    nodo.port.postMessage({ p: afParams() });
    fuente.connect(nodo); nodo.connect(ctx.destination);
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 800))]).catch(() => {});
    Object.assign(afin, { ctx, nodo, stream: st, fuente, on: true, silencioDesde: Date.now(), avisoSilencio: false });
    const pista = st.getAudioTracks()[0];
    if (pista) pista.onended = () => { if (afin.stream !== st) return; afApagar(); afEstado('⛔ Se desconectó la entrada de sonido (¿se desenchufó la interfaz?). Revise el cable USB y toque Encender.', 'error'); };
    ctx.onstatechange = () => { if (afin.ctx === ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
    afEstado('Encendido', 'ok');
    if (ctx.state !== 'running') {   // el navegador espera un toque antes de dejar sonar
      afEstado('Toque cualquier botón de Lumbrera para que empiece a sonar el Auto-tune.', 'aviso');
      const seguir = () => { if (afin.ctx === ctx) ctx.resume().then(() => afEstado('Encendido', 'ok')).catch(() => {}); };
      document.addEventListener('pointerdown', seguir, { once: true, capture: true });
    }
    afListar();
    if (!solo) aviso('🎤 Auto-tune encendido.', 3000);
  } catch (e) {
    if (st) st.getTracks().forEach(t => t.stop());
    if (ctx) ctx.close().catch(() => {});
    if (e.name === 'NotAllowedError') afEstado('⛔ El navegador no deja usar la entrada de sonido: toque el candado arriba → Micrófono → Permitir, y vuelva a tocar Encender.', 'error');
    else if (e.name === 'NotFoundError') afEstado('⛔ La compu no tiene ninguna entrada de sonido (conecte la interfaz de audio).', 'error');
    else if (e.name === 'NotReadableError') afEstado('⛔ Otro programa está usando la entrada de sonido. Ciérrelo y vuelva a tocar Encender.', 'error');
    else afEstado('⛔ No se pudo encender el Auto-tune: ' + e.message, 'error');
  } finally { afin.cargando = false; pintarAfin(); }
}
function afApagar() {
  const { ctx, nodo, stream, fuente } = afin;
  try { if (nodo) { nodo.port.postMessage({ fin: true }); nodo.disconnect(); } if (fuente) fuente.disconnect(); } catch (e) {}
  if (stream) stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
  if (ctx) ctx.close().catch(() => {});
  Object.assign(afin, { ctx: null, nodo: null, stream: null, fuente: null, on: false });
  afEstado('Apagado', ''); pintarAfin(); afVocesPintar([]);
}
function afReiniciar() { if (afin.on) { afApagar(); afEncender(true); } }
// ~12 veces por segundo llega lo que el procesador escucha
function afMedidor(d) {
  if (!afin.on || !d || !d.voces) return;
  if (d.voces.some(v => v.nivel > 0.003)) {
    afin.silencioDesde = Date.now();
    if (afin.avisoSilencio) { afin.avisoSilencio = false; afEstado('Encendido', 'ok'); }
  } else if (!afin.avisoSilencio && Date.now() - afin.silencioDesde > 20000) {
    afin.avisoSilencio = true; afEstado('🎤 No llega la voz: revise el cable DIRECT, la entrada elegida y la ganancia de la interfaz.', 'aviso');
  }
  if (!afin.avisoSilencio) {
    const ctx = afin.ctx, pista = afin.stream && afin.stream.getAudioTracks()[0];
    const ent = (pista && pista.getSettings && pista.getSettings().latency) || 0.01;
    const seg = (ctx.baseLatency || 0.01) + (ctx.outputLatency || 0.01) + ent + (d.voces[0] ? d.voces[0].atraso : 0.005);
    $('#afAtraso').textContent = '≈ ' + Math.round(seg * 1000) + ' ms';
  }
  if (document.body.classList.contains('tab-afinador')) afVocesPintar(d.voces);
}
function afCajas() {
  const n = cfg.afin.canal === 2 ? [0, 1] : [cfg.afin.canal === 1 ? 1 : 0], caja = $('#afVoces');
  if (caja.dataset.n === n.join()) return;
  caja.dataset.n = n.join();
  caja.innerHTML = n.map(c => '<div class="af-voz" id="afVoz' + c + '"><div class="af-cab"><b>' + (c ? 'Entrada 2' : 'Entrada 1') + '</b><span class="se-medidor" title="Nivel de la voz que llega"><i></i></span></div>' +
    '<div class="af-medio"><div class="af-nota"><span class="af-n">—</span><small></small></div><div class="af-escala" title="Cuánto se desvió la voz: el centro es la nota exacta"><i class="af-aguja"></i><span style="left:4%">−50</span><span style="left:50%">0</span><span style="left:96%">+50</span></div></div>' +
    '<div class="af-txt nota"><span class="af-est">Apagado</span> <span class="af-cents"></span></div></div>').join('');
}
function afVocesPintar(voces) {
  afCajas();
  if (!voces.length) $$('#afVoces .af-voz').forEach(box => { box.dataset.e = ''; $('.af-n', box).textContent = '—'; $('.af-nota small', box).textContent = ''; $('.af-aguja', box).classList.remove('ve'); $('.se-medidor i', box).style.width = '0'; $('.af-est', box).textContent = afin.on ? 'Esperando la voz…' : 'Apagado'; $('.af-cents', box).textContent = ''; });
  for (const v of voces) {
    const box = $('#afVoz' + v.canal); if (!box) continue;
    const db = v.nivel > 0 ? 20 * Math.log10(v.nivel) : -100;
    const niv = $('.se-medidor i', box); niv.style.width = Math.max(0, Math.min(100, (db + 60) / 60 * 100)) + '%'; niv.classList.toggle('alto', db > -1.5);
    const n = $('.af-n', box), sm = $('.af-nota small', box), ag = $('.af-aguja', box), est = $('.af-est', box), ce = $('.af-cents', box);
    if (db > -1.5) { est.textContent = 'Muy fuerte: baje la ganancia de la interfaz'; }
    if (v.nota == null || v.midi == null) {
      box.dataset.e = ''; n.textContent = '—'; sm.textContent = ''; ag.classList.remove('ve'); ce.textContent = '';
      if (db <= -1.5) est.textContent = db > -50 ? 'Sin nota clara (habla, consonantes o respiración)' : 'Esperando la voz…';
      continue;
    }
    const pc = ((v.nota % 12) + 12) % 12, cents = Math.round((v.midi - v.nota) * 100), ab = Math.abs(cents);
    n.textContent = NOTAS_ES[pc]; sm.textContent = NOTAS_LET[pc];
    ag.style.left = (50 + Math.max(-48, Math.min(48, cents))) + '%'; ag.classList.add('ve');
    box.dataset.e = ab <= 10 ? 'ok' : ab <= 25 ? 'cerca' : 'lejos';
    ce.textContent = ab <= 10 ? '' : '(' + (cents > 0 ? '+' : '−') + ab + '¢)';
    if (db <= -1.5) est.textContent = ab <= 10 ? 'Afinado' : cfg.afin.corregir ? (cents < 0 ? 'Un poco bajo: se corrige' : 'Un poco alto: se corrige') : (cents < 0 ? 'Un poco bajo (sin corregir)' : 'Un poco alto (sin corregir)');
  }
}
async function afListar() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  let ds = []; try { ds = await navigator.mediaDevices.enumerateDevices(); } catch (e) {}
  const llenar = (sel, tipo, actual) => {
    const lista = ds.filter(d => d.kind === tipo && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
    const sinNombres = lista.length && lista.every(d => !d.label);
    sel.innerHTML = '<option value="">' + (sinNombres ? 'La de Windows (toque Encender una vez para ver la lista)' : 'La de Windows (predeterminada)') + '</option>' +
      lista.map((d, i) => '<option value="' + esc(d.deviceId) + '">' + esc(d.label || ((tipo === 'audioinput' ? 'Entrada ' : 'Salida ') + (i + 1))) + '</option>').join('');
    if (actual && !lista.some(d => d.deviceId === actual)) sel.insertAdjacentHTML('beforeend', '<option value="' + esc(actual) + '">(la elegida antes: no está conectada)</option>');
    sel.value = actual || '';
  };
  llenar($('#afEntrada'), 'audioinput', cfg.afin.entrada);
  if (window.AudioContext && 'setSinkId' in AudioContext.prototype) llenar($('#afSalida'), 'audiooutput', cfg.afin.salida);
  else { $('#afSalida').closest('.ctl').classList.add('oculto'); $('#afSalidaNota').classList.remove('oculto'); }
}
// "G", "Dm", "F#", "Bb", "Sol", "Re menor", "Mib"… → { tono: 0-11, escala }
function afLeerTono(t) {
  const n = norm(t).replace(/\s+/g, ' ').trim(); if (!n) return null;
  let q = n.match(/^(sol|do|re|mi|fa|la|si) ?(#|♯|♭|sostenido|bemol|b)? ?(menor|min|m)?\b/);
  if (q) { let pc = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 }[q[1]]; if (q[2]) pc += /#|♯|sost/.test(q[2]) ? 1 : -1; return { tono: (pc + 12) % 12, escala: q[3] ? 'menor' : 'mayor' }; }
  q = n.match(/^([a-g]) ?(#|♯|b|♭)? ?(m(?!aj)|min|menor|-)?/);
  if (q) { let pc = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[q[1]]; if (q[2]) pc += /#|♯/.test(q[2]) ? 1 : -1; return { tono: (pc + 12) % 12, escala: q[3] ? 'menor' : 'mayor' }; }
  return null;
}
function afTonoCanto() {
  const b = $('#afTonoCanto'); if (!b) return;
  const k = vivo && vivo.tono ? afLeerTono(vivo.tono) : null;
  b.classList.toggle('oculto', !k);
  if (k) { $('#afTonoCantoN').textContent = NOTAS_ES[k.tono] + (k.escala === 'menor' ? ' m' : '') + ' (' + vivo.tono + ')'; b.dataset.tono = k.tono; b.dataset.escala = k.escala; }
}
function pintarAfin() {
  const a = cfg.afin, b = $('#afEncender');
  b.textContent = afin.cargando ? '⏳ Encendiendo…' : afin.on ? '⏹ Apagar Auto-tune' : '🎤 Encender Auto-tune';
  b.classList.toggle('enviar', !afin.on); b.classList.toggle('peligro', afin.on); b.disabled = afin.cargando;
  $('#indAfin').classList.toggle('oculto', !afin.on);
  $('#afCorregir').checked = a.corregir; $('#afAuto').checked = a.auto;
  const marcar = (sel, v) => $$(sel + ' button').forEach(x => x.classList.toggle('activo', x.dataset.v === String(v)));
  marcar('#afFuerza', a.fuerza); marcar('#afTono', a.tono); marcar('#afEscala', a.escala); marcar('#afCanal', a.canal);
  $('#afEscala').classList.toggle('oculto', a.tono < 0);
  $('#afFuerzaNota').textContent = AF_FUERZA_NOTA[a.fuerza] || '';
  $('#afVolumen').value = a.volumen; $('#afVolTxt').textContent = Math.round(a.volumen * 100) + ' %';
  afCajas(); if (!afin.on) afVocesPintar([]);
}
function afAlAbrir() { afListar(); afTonoCanto(); pintarAfin(); }
function iniciarAfinador() {
  $('#afTono').innerHTML = '<button data-v="-1" class="todas">Todas las notas</button>' + NOTAS_ES.map((x, i) => '<button data-v="' + i + '" class="af-k">' + x + '<small>' + NOTAS_LET[i] + '</small></button>').join('');
  const guardar = () => { guardarCfg(); afEnviar(); pintarAfin(); };
  $('#afEncender').addEventListener('click', () => { if (afin.on) { afApagar(); aviso('Auto-tune apagado. Si soltó MIX en el canal del cantante, vuelva a presionarlo.', 7000); } else afEncender(); });
  $('#indAfin').addEventListener('click', () => activarTab('afinador'));
  $('#afCorregir').addEventListener('change', ev => { cfg.afin.corregir = ev.target.checked; guardar(); });
  $('#afAuto').addEventListener('change', ev => { cfg.afin.auto = ev.target.checked; guardar(); });
  $('#afFuerza').addEventListener('click', ev => { const x = ev.target.closest('[data-v]'); if (x) { cfg.afin.fuerza = x.dataset.v; guardar(); } });
  $('#afTono').addEventListener('click', ev => { const x = ev.target.closest('[data-v]'); if (x) { cfg.afin.tono = +x.dataset.v; guardar(); } });
  $('#afEscala').addEventListener('click', ev => { const x = ev.target.closest('[data-v]'); if (x) { cfg.afin.escala = x.dataset.v; guardar(); } });
  $('#afCanal').addEventListener('click', ev => { const x = ev.target.closest('[data-v]'); if (x) { cfg.afin.canal = +x.dataset.v; guardar(); } });
  $('#afTonoCanto').addEventListener('click', ev => { const x = ev.currentTarget; cfg.afin.tono = +x.dataset.tono; cfg.afin.escala = x.dataset.escala; guardar(); aviso('Tono del Auto-tune: ' + $('#afTonoCantoN').textContent, 3000); });
  $('#afVolumen').addEventListener('input', ev => { cfg.afin.volumen = +ev.target.value; afEnviar(); $('#afVolTxt').textContent = Math.round(cfg.afin.volumen * 100) + ' %'; });
  $('#afVolumen').addEventListener('change', guardarCfg);
  $('#afEntrada').addEventListener('change', ev => { cfg.afin.entrada = ev.target.value; guardarCfg(); afReiniciar(); });
  $('#afSalida').addEventListener('change', ev => {
    cfg.afin.salida = ev.target.value; guardarCfg();
    if (afin.ctx && afin.ctx.setSinkId) afin.ctx.setSinkId(cfg.afin.salida || '').catch(() => aviso('No se pudo usar esa salida.', 5000));
  });
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => { if (document.body.classList.contains('tab-afinador')) afListar(); });
  setInterval(() => { if (document.body.classList.contains('tab-afinador')) afTonoCanto(); }, 1000);
  pintarAfin();
  if (cfg.afin.auto) setTimeout(() => afEncender(true), 1200);
}

/* ================= IDIOMA DE LA INTERFAZ (español, English, Français) ================= */
// El español va en el código; inglés y francés están en app/ui-idiomas.js, que solo se carga si se eligen.
const UI = { lang: 'es', dic: null, obs: null };
const UI_FUERA = '.escena,#monitor,#muestra,#bibLibros,#bibVersos,#bibSug,#canLista,#canDetalle,#historial,#ytResultados,#yhLista,#fonGaleria,.diapos,textarea,script,style,.acerca,#trUrl,.url-grande,.pin-grande,kbd,#avLista,#muTitulo,#seOido,#seMic,.yt-hist .yh-item,option,.af-n,.af-nota small,.af-k,#afAtraso,#afTonoCantoN,.af-cents';
const UI_NOMBRES = { es: 'Español', en: 'English', fr: 'Français' };
function uiTrad(t) {
  const k = t.trim(); if (!k || !UI.dic) return null;
  const mv = k.match(/^· versión (\d+)$/); if (mv) return t.replace(k, '· version ' + mv[1]);
  const v = UI.dic[k]; if (!v) return null;
  const r = v[UI.lang === 'en' ? 0 : 1]; return r ? t.replace(k, r) : null;
}
function uiTexto(n) {
  if (n.__tr === undefined || n.nodeValue !== n.__tr) n.__es = n.nodeValue;   // texto nuevo puesto por el programa
  const nv = UI.lang === 'es' ? n.__es : (uiTrad(n.__es) || n.__es);
  n.__tr = nv; if (n.nodeValue !== nv) n.nodeValue = nv;
}
function uiAtributos(el) {
  for (const a of ['title', 'placeholder']) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a);
    el.__es = el.__es || {}; el.__tr = el.__tr || {};
    if (el.__tr[a] === undefined || cur !== el.__tr[a]) el.__es[a] = cur;
    const nv = UI.lang === 'es' ? el.__es[a] : (uiTrad(el.__es[a]) || el.__es[a]);
    el.__tr[a] = nv; if (cur !== nv) el.setAttribute(a, nv);
  }
}
function uiFuera(el) { return !el || (el.closest && el.closest(UI_FUERA)); }
function uiAplicar(raiz) {
  if (!raiz || (raiz.nodeType === 1 && uiFuera(raiz))) return;
  if (raiz.nodeType === 3) { if (!uiFuera(raiz.parentElement)) uiTexto(raiz); return; }
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.nodeValue.trim() && !uiFuera(n.parentElement)) ? 1 : 2 });
  let n; while ((n = w.nextNode())) uiTexto(n);
  if (raiz.matches && raiz.matches('[title],[placeholder]')) uiAtributos(raiz);
  raiz.querySelectorAll && raiz.querySelectorAll('[title],[placeholder]').forEach(el => { if (!uiFuera(el)) uiAtributos(el); });
}
function cargarDicUI() {
  if (window.LUM_UI) return Promise.resolve(window.LUM_UI);
  return new Promise(ok => { const sc = document.createElement('script'); sc.src = 'app/ui-idiomas.js'; sc.onload = () => ok(window.LUM_UI); sc.onerror = () => ok(null); document.head.appendChild(sc); });
}
async function idiomaUI(lang, guardar) {
  if (lang !== 'es') { UI.dic = await cargarDicUI(); if (!UI.dic) { aviso('No se encontró el archivo de idiomas (app/ui-idiomas.js).', 6000); return; } }
  UI.lang = lang; document.documentElement.lang = lang;
  uiAplicar(document.body);
  if (lang !== 'es' && !UI.obs) {
    UI.obs = new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'childList') m.addedNodes.forEach(uiAplicar);
        else if (m.type === 'characterData') { if (!uiFuera(m.target.parentElement)) uiTexto(m.target); }
        else if (m.type === 'attributes' && !uiFuera(m.target)) uiAtributos(m.target);
      }
    });
    UI.obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  }
  if (lang === 'es' && UI.obs) { UI.obs.disconnect(); UI.obs = null; }
  $('#btnIdiomaUI').textContent = '🌐 ' + lang.toUpperCase();
  if (guardar) { cfg.uiLang = lang; guardarCfg(); }
}
function elegirIdiomaUI() {
  abrirModal('<h2>🌐 Idioma de Lumbrera · Language · Langue</h2><p class="nota">Cambia los botones y menús del programa. Lo que se proyecta no cambia: para traducir lo que ve el público use los botones EN / FR del panel “En vivo”.<br>Changes the program’s buttons and menus. · Change les boutons et menus du logiciel.</p>' +
    '<div class="ui-langs">' + Object.keys(UI_NOMBRES).map(k => '<button class="btn grande' + (k === UI.lang ? ' activo' : '') + '" data-ui="' + k + '">' + ({ es: '🇪🇸', en: '🇬🇧', fr: '🇫🇷' })[k] + ' ' + UI_NOMBRES[k] + '</button>').join('') + '</div>');
  $$('[data-ui]').forEach(b => b.addEventListener('click', async () => { await idiomaUI(b.dataset.ui, true); cerrarModal(); }));
}
function iniciarIdiomaUI() {
  $('#btnIdiomaUI').addEventListener('click', elegirIdiomaUI);
  if (cfg.uiLang && cfg.uiLang !== 'es') idiomaUI(cfg.uiLang, false);
}

iniciarSub();
iniciarTam();
iniciarTrans();
iniciarAfinador();
$('#trAudio').addEventListener('click', grabarAudio);
iniciarIdiomaUI();
window.LUM_DEBUG = { proyectarYoutube, ytPos, ytMarca, ejecutarRemoto, get vivo() { return vivo; }, get nav() { return nav; }, get visores() { return visores; }, get cinta() { return cinta; }, get cfg() { return cfg; }, parsearCita, buscarLibro, parsearPegado, abrirVisor, get mis() { return mis; }, sub, agregarFrase, alternarSub, get tam() { return tam; } };
})();
