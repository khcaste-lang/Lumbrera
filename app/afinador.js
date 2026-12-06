/* Lumbrera — Auto-tune en vivo (corrige la afinación de la voz de los cantantes).
   Este archivo solo se carga cuando se enciende el Auto-tune (pestaña "Auto-tune").
   LUM_AFINADOR es el procesador que corre en el hilo de audio del navegador (AudioWorklet):
   1) escucha la voz y detecta su nota (método YIN, sobre una copia filtrada y reducida a ~12 kHz),
   2) calcula cuánto le falta para llegar a la nota correcta (todas las notas, o solo las del tono elegido),
   3) corrige la voz leyéndola un poquito más rápido o más lento; cuando hace falta "saltar",
      salta exactamente un ciclo de la voz y mezcla los dos puntos, así no se oyen clics.
   Atraso propio del procesador: entre 2 y 15 ms (más el de la tarjeta de sonido y Windows). */
window.LUM_AFINADOR = function () {
'use strict';

const ESCALAS = {
  cromatica: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  mayor: [0, 2, 4, 5, 7, 9, 11],
  menor: [0, 2, 3, 5, 7, 8, 10, 11]      // menor natural + la sensible (7.ª mayor), muy usada en los cantos
};
const FUERZAS = { suave: 0.14, normal: 0.05, robot: 0 };   // tiempo (s) que tarda en llevar la voz a la nota
const HOP = 256;            // cada cuántas muestras se vuelve a medir la nota (~5 ms)
const UMBRAL_YIN = 0.2;     // menor = más exigente para decidir que hay una nota cantada
const PUERTA = 0.0008;      // nivel mínimo (≈ -62 dBFS) para intentar detectar la nota
const HISTERESIS = 0.5;     // semitonos: evita que salte entre dos notas con el vibrato o cuando se canta "en medio"

function pasaBajos(fc, q, sr) {
  const w = 2 * Math.PI * fc / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  return { b0: (1 - cs) / 2 / a0, b1: (1 - cs) / a0, b2: (1 - cs) / 2 / a0, a1: -2 * cs / a0, a2: (1 - al) / a0, z1: 0, z2: 0 };
}
function filtrar(f, x) { const y = f.b0 * x + f.z1; f.z1 = f.b1 * x - f.a1 * y + f.z2; f.z2 = f.b2 * x - f.a2 * y; return y; }

// lectura entre dos muestras (interpolación de Hermite, 4 puntos)
function leer(b, m, pos) {
  const i = Math.floor(pos), f = pos - i;
  const xm1 = b[(i - 1) & m], x0 = b[i & m], x1 = b[(i + 1) & m], x2 = b[(i + 2) & m];
  const c1 = 0.5 * (x1 - xm1), c2 = xm1 - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm1) + 1.5 * (x0 - x1);
  return ((c3 * f + c2) * f + c1) * f + x0;
}

class Voz {
  constructor(sr) {
    this.sr = sr;
    this.N = 16384; this.m = this.N - 1; this.buf = new Float32Array(this.N); this.w = 0;
    // copia filtrada y reducida para detectar la nota
    this.D = Math.max(1, Math.round(sr / 12000)); this.srD = sr / this.D; this.cd = 0;
    this.lp1 = pasaBajos(1800, 0.5412, sr); this.lp2 = pasaBajos(1800, 1.3066, sr);
    this.ND = 2048; this.dec = new Float32Array(this.ND); this.wd = 0;
    this.tMin = Math.max(2, Math.floor(this.srD / 1100));   // nota más aguda: ~1100 Hz
    this.tMax = Math.ceil(this.srD / 65);                   // nota más grave: ~65 Hz
    this.W = Math.ceil(this.srD * 0.024);                   // ventana de ~24 ms (voces graves)
    this.Wmin = Math.ceil(this.srD * 0.008);                // ventana mínima ~8 ms (voces agudas)
    this.x = new Float32Array(this.W + this.tMax + 2); this.dif = new Float32Array(this.tMax + 2); this.vref = new Float64Array(8);
    // estado de la nota
    this.sonora = false; this.P = sr / 200; this.hist = [0, 0, 0]; this.nh = 0; this.sinVoz = 0;
    this.midi = 0; this.nota = null; this.c = 0; this.cand = 0; this.candNota = null; this.ancla = 0;
    // lector con atraso variable
    this.dMin = Math.round(sr * 0.002); this.d = this.dMin + Math.round(sr * 0.003);
    this.xf = 0; this.xfLen = 1; this.dOld = 0;
    this.k = 0; this.rA = 1; this.rB = 1;
    this.pico = 0;
  }

  // muestra por muestra: guarda, corrige y devuelve la voz afinada
  paso(xin, p) {
    const b = this.buf, m = this.m;
    b[this.w & m] = xin; this.w++;
    const z = filtrar(this.lp2, filtrar(this.lp1, xin));
    if (++this.cd >= this.D) { this.cd = 0; this.dec[this.wd & (this.ND - 1)] = z; this.wd++; }
    const a = Math.abs(xin); if (a > this.pico) this.pico = a;

    const rate = this.rA + (this.rB - this.rA) * (this.k / HOP);
    const ult = this.w - 1;
    let y = leer(b, m, ult - this.d);
    if (this.xf > 0) {
      const g = this.xf / this.xfLen;
      y = y * (1 - g) + leer(b, m, ult - this.dOld) * g;
      this.dOld -= rate - 1; this.xf--;
    }
    this.d -= rate - 1;
    if (this.xf === 0) this.revisarSalto(rate);

    if (++this.k >= HOP) { this.k = 0; this.analizar(p); this.rA = this.rB; this.rB = Math.pow(2, this.c / 12); }
    return y;
  }

  // el lector se acerca demasiado (o se aleja demasiado): salta un ciclo exacto de la voz
  revisarSalto(rate) {
    const sr = this.sr;
    if (this.d < this.dMin) {
      const J = this.mejorSalto(+1);
      this.cruzar(this.d + J, J);
    } else if ((rate < 0.99995 && this.d > this.dMin + this.P + 2) || this.d > this.dMin + sr * 0.03) {
      const J = this.d > this.dMin + sr * 0.03 && !this.sonora ? this.d - this.dMin - sr * 0.003 : this.mejorSalto(-1);
      if (this.d - J >= this.dMin - 1) this.cruzar(this.d - J, J);
    }
  }
  cruzar(nuevo, J) {
    this.dOld = this.d; this.d = nuevo;
    this.xfLen = this.xf = Math.max(48, Math.min(Math.round(this.sr * 0.012), Math.round(J)));
  }
  // busca, cerca de un período, el salto en el que la voz se parece más (para que la mezcla no se note)
  mejorSalto(dir) {
    const P = this.P;
    if (!this.sonora) return Math.round(P);
    const b = this.buf, m = this.m, ult = this.w - 1;
    const posA = Math.round(ult - this.d);
    const Wc = Math.max(32, Math.min(Math.round(P), Math.round(this.sr * 0.008)));
    const prueba = (L0, L1) => {
      let mejor = -1, mv = Infinity, v = [];
      for (let L = L0; L <= L1; L++) {
        const posB = posA - dir * L;
        if (posB > ult - 3) { v.push(Infinity); continue; }
        let s = 0, ea = 0, eb = 0;
        for (let k = 0; k < Wc; k++) { const xa = b[(posA - k) & m], xb = b[(posB - k) & m], q = xa - xb; s += q * q; ea += xa * xa; eb += xb * xb; }
        const n = s / (ea + eb + 1e-12); v.push(n);
        if (n < mv) { mv = n; mejor = L; }
      }
      if (mejor < 0) return null;
      const i = mejor - L0; let frac = mejor;
      if (i > 0 && i < v.length - 1 && isFinite(v[i - 1]) && isFinite(v[i + 1])) {
        const den = v[i - 1] - 2 * v[i] + v[i + 1]; if (den > 0) frac = mejor + Math.max(-0.5, Math.min(0.5, 0.5 * (v[i - 1] - v[i + 1]) / den));
      }
      return { L: frac, n: mv };
    };
    const r = prueba(Math.max(8, Math.floor(P * 0.94) - 1), Math.ceil(P * 1.06) + 1);
    if (dir > 0 && (!r || r.n > 0.35)) {   // ¿se detectó una octava de más? probar con dos ciclos
      const r2 = prueba(Math.floor(2 * P * 0.97) - 1, Math.ceil(2 * P * 1.03) + 1);
      if (r2 && (!r || r2.n < r.n * 0.6)) return r2.L;
    }
    return r ? r.L : Math.round(P);
  }

  // cada ~5 ms: ¿qué nota está cantando? ¿cuánto corregir?
  analizar(p) {
    // la ventana se ajusta a la voz (≈ 2 ciclos): así la nota se mide con muy poco atraso
    const tMax = this.tMax, x = this.x, d = this.dif, L = this.W + tMax, M = this.ND - 1;
    const W = this.sonora ? Math.max(this.Wmin, Math.min(this.W, Math.ceil(2.2 * this.P / this.D))) : this.W;
    for (let i = 0; i < L; i++) x[i] = this.dec[(this.wd - L + i) & M];
    let e = 0; for (let j = L - W; j < L; j++) e += x[j] * x[j];
    let tau = -1;
    if (Math.sqrt(e / W) > PUERTA) {
      let suma = 0;
      for (let t = 1; t <= tMax; t++) {   // compara lo más reciente con lo de un ciclo antes (YIN)
        let s = 0; for (let j = L - W; j < L; j++) { const q = x[j] - x[j - t]; s += q * q; }
        suma += s; d[t] = suma > 0 ? s * t / suma : 1;
      }
      for (let t = this.tMin; t < tMax; t++) {
        if (d[t] < UMBRAL_YIN) { while (t + 1 < tMax && d[t + 1] < d[t]) t++; tau = t; break; }
      }
      if (tau > 1) {
        const a = d[tau - 1], bb = d[tau], c = d[tau + 1], den = a - 2 * bb + c;
        tau += den > 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den)) : 0;
      }
    }
    const ref = p.ref || 440;
    if (tau > 1) {
      // afina la medida con el sonido completo, solo alrededor del ciclo encontrado
      let per = tau * this.D;
      if (this.D > 1) {
        const b = this.buf, m = this.m, ult = this.w - 1, Wf = W * this.D, v = this.vref;
        const t0 = Math.max(2, Math.floor(per) - 2), t1 = t0 + 6;
        let mejor = -1, mv = Infinity;
        for (let t = t0; t <= t1; t++) {
          let s = 0; for (let j = ult - Wf + 1; j <= ult; j++) { const q = b[j & m] - b[(j - t) & m]; s += q * q; }
          v[t - t0] = s; if (s < mv) { mv = s; mejor = t; }
        }
        const i = mejor - t0;
        if (i > 0 && i < 6) { const den = v[i - 1] - 2 * v[i] + v[i + 1]; per = mejor + (den > 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (v[i - 1] - v[i + 1]) / den)) : 0); }
      }
      const f0 = this.sr / per, midi = 69 + 12 * Math.log2(f0 / ref);
      this.hist[this.nh++ % 3] = midi;
      const h = this.hist, med = this.nh >= 3 ? Math.max(Math.min(h[0], h[1]), Math.min(Math.max(h[0], h[1]), h[2])) : midi;
      this.midi = Math.abs(med - midi) < 1 ? midi : med;   // ignora saltos sueltos (errores de un instante)
      this.P = this.sr / (ref * Math.pow(2, (this.midi - 69) / 12));
      this.sonora = true; this.sinVoz = 0;
    } else {
      this.sinVoz++;
      if (this.sinVoz > 2) { this.sonora = false; this.nh = 0; }
      if (this.sinVoz > 20) this.nota = null;
    }
    // nota objetivo
    let error = 0;
    if (this.sonora) {
      const esc = p.mascara, tono = p.tono >= 0 ? p.tono : 0, mi = this.midi;
      const vale = n => esc[(((n - tono) % 12) + 12) % 12];
      let mejor = null;
      for (let n = Math.floor(mi) - 3; n <= Math.ceil(mi) + 3; n++) if (vale(n) && (mejor === null || Math.abs(mi - n) < Math.abs(mi - mejor))) mejor = n;
      if (this.nota === null || !vale(this.nota)) { this.nota = mejor; this.ancla = mi; this.cand = 0; }
      else if (mejor !== this.nota) {
        // cambia enseguida si la otra nota está claramente más cerca o si la voz se movió mucho (pasó a otra nota);
        // si está apenas más cerca (vibrato, voz que se va bajando), solo cambia si se queda ahí ~130 ms
        const margen = Math.abs(mi - this.nota) - Math.abs(mi - mejor);
        if (margen > HISTERESIS || Math.abs(mi - this.ancla) > 0.75) { this.nota = mejor; this.ancla = mi; this.cand = 0; }
        else if (margen > 0.04) {
          if (this.candNota === mejor) this.cand++; else { this.candNota = mejor; this.cand = 1; }
          if (this.cand >= 24) { this.nota = mejor; this.ancla = mi; this.cand = 0; }
        } else this.cand = 0;
      } else { this.cand = 0; this.ancla += (mi - this.ancla) * 0.05; }
      error = Math.max(-2, Math.min(2, this.nota - mi));
    }
    const obj = p.corregir && this.sonora ? error : 0;
    const t = this.sonora ? (FUERZAS[p.fuerza] !== undefined ? FUERZAS[p.fuerza] : FUERZAS.normal) : 0.03;
    const a = t <= 0 ? 1 : 1 - Math.exp(-HOP / (t * this.sr));
    this.c += (obj - this.c) * a;
  }
}

class Afinador extends AudioWorkletProcessor {
  constructor() {
    super();
    this.voces = [new Voz(sampleRate), new Voz(sampleRate)];
    this.p = { canal: 0, tono: -1, escala: 'mayor', fuerza: 'normal', corregir: true, ganancia: 1, ref: 440, mascara: ESCALAS.cromatica.map(() => true) };
    this.g = 1; this.vivo = true; this.cuenta = 0;
    this.port.onmessage = ev => {
      const dd = ev.data || {};
      if (dd.p) {
        Object.assign(this.p, dd.p);
        const esc = this.p.tono < 0 ? ESCALAS.cromatica : (ESCALAS[this.p.escala] || ESCALAS.mayor);
        const mk = new Array(12).fill(false); esc.forEach(i => { mk[i] = true; }); this.p.mascara = mk;
      }
      if (dd.fin) this.vivo = false;
    };
  }
  process(inputs, outputs) {
    const ent = inputs[0] || [], sal = outputs[0], n = sal[0].length, p = this.p;
    const usar = p.canal === 2 ? [0, 1] : [p.canal === 1 ? 1 : 0];
    const o = sal[0]; o.fill(0);
    for (const c of usar) {
      const v = this.voces[c], src = ent[c];
      for (let i = 0; i < n; i++) o[i] += v.paso(src ? src[i] : 0, p);
    }
    const gObj = p.ganancia;
    for (let i = 0; i < n; i++) {
      this.g += (gObj - this.g) * 0.002;
      let y = o[i] * this.g;
      const a = Math.abs(y);
      if (a > 0.8) y = Math.sign(y) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2));   // evita saturar la consola
      o[i] = y;
    }
    for (let c = 1; c < sal.length; c++) sal[c].set(o);
    // medidor para la pantalla (~12 veces por segundo)
    this.cuenta += n;
    if (this.cuenta >= sampleRate / 12) {
      this.cuenta = 0;
      this.port.postMessage({ voces: usar.map(c => {
        const v = this.voces[c], r = { canal: c, nivel: v.pico, sonora: v.sonora, midi: v.sonora ? v.midi : null, nota: v.sonora ? v.nota : null, corr: v.c, atraso: v.d / sampleRate };
        v.pico = 0; return r;
      }) });
    }
    return this.vivo;
  }
}
registerProcessor('lumbrera-afinador', Afinador);
};
