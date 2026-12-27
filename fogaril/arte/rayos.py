"""Piezas chicas dibujadas con rayos sobre campos de distancia, solo con numpy y Pillow (sin Blender):
el huevo, los recursos y la lumbre. Mismas tres luces de LINEA.md: clave cálida arriba a la izquierda,
contraluz fuerte y relleno frío muy bajo.

Uso: python3 arte/rayos.py [huevo huevo_nido com mad pie hie asc] [--prueba]"""
import json
import sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
F = np.float32
T = np.random.default_rng(5).random((64, 64, 64), F)


def nor(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def ruido(p):
    i = np.floor(p).astype(np.int32)
    f = p - i
    f = f * f * (3 - 2 * f)
    a, b = i & 63, (i + 1) & 63
    x, y, z = f[:, 0], f[:, 1], f[:, 2]
    c = lambda q, r, s: T[q[:, 0], r[:, 1], s[:, 2]]
    m = lambda u, v, t: u + (v - u) * t
    return m(m(m(c(a, a, a), c(b, a, a), x), m(c(a, b, a), c(b, b, a), x), y), m(m(c(a, a, b), c(b, a, b), x), m(c(a, b, b), c(b, b, b), x), y), z)


def fbm(p, n=4):
    s, a, t = 0, 0.5, 0
    for _ in range(n):
        s = s + a * ruido(p)
        t += a
        p = p * 2.03 + 17.1
        a *= 0.5
    return s / t


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def azar(i, j, k=0):
    return T[i.astype(np.int32) & 63, j.astype(np.int32) & 63, k]


def caja(p, h, r):
    q = np.abs(p) - (np.array(h, F) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r


def gira(p, z=0.0, x=0.0, y=0.0):
    out = p
    for a, (i, j) in ((z, (0, 1)), (x, (1, 2)), (y, (2, 0))):
        if a:
            c, s = np.cos(a), np.sin(a)
            out = out.copy()
            u, v = out[:, i].copy(), out[:, j].copy()
            out[:, i], out[:, j] = c * u + s * v, -s * u + c * v
    return out


def une(l):
    """Menor distancia y a qué pieza pertenece."""
    d = np.stack([x for x, _ in l])
    k = d.argmin(0)
    return d[k, np.arange(d.shape[1])], np.array([m for _, m in l])[k]


# ------------------------------------------------------------------ escenas

def escamas(p):
    """Relieve de escamas que se traslapan hacia abajo. Regresa altura (0-1) y un número por escama."""
    filas, col = 15.0, 17
    u = (np.arctan2(p[:, 1], p[:, 0]) / (2 * np.pi)) * col
    v = (p[:, 2] + 1.05) * filas / 2.1
    alto = np.zeros(len(p), F)
    cual = np.zeros(len(p), F)
    base = np.floor(v)
    for df in (0, 1, -1):
        i = base + df
        w = u + 0.5 * (i % 2)
        for dc in (0, 1):
            j = np.floor(w) + dc
            du, dv = w - j, v - (i + 0.5)
            s = 1 - np.sqrt((du / 0.6) ** 2 + ((dv + 0.12) / 1.02) ** 2)
            quilla = 1 - np.clip(np.abs(du) / 0.09, 0, 1)
            h = suave(0, 0.3, s) * (0.56 - 0.4 * dv) + 0.09 * quilla * suave(0.15, 0.6, s)
            mejor = h > alto
            alto = np.where(mejor, h, alto)
            cual = np.where(mejor, azar(i + 40, np.mod(j, col), 3), cual)
    return alto, cual


def base_huevo(p):
    z = np.clip(p[:, 2], -1.1, 1.1)
    a = 0.8 * (1 - 0.17 * z)
    return (np.sqrt((p[:, 0] ** 2 + p[:, 1] ** 2) / a**2 + p[:, 2] ** 2 / 1.06**2) - 1) * 0.76


def brasas(p):
    """Lecho de carbones: esferas aplastadas y rotas, repartidas en una rejilla movida."""
    c = 0.36
    g = np.floor(p[:, :2] / c)
    d = np.full(len(p), 9.0, F)
    n = np.zeros(len(p), F)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            i, j = g[:, 0] + dx, g[:, 1] + dy
            r = 0.13 + 0.12 * azar(i, j, 7)
            q = np.stack([p[:, 0] - (i + 0.2 + 0.6 * azar(i, j, 8)) * c, p[:, 1] - (j + 0.2 + 0.6 * azar(i, j, 9)) * c, (p[:, 2] + 1.0 - 0.1 * azar(i, j, 10)) * 1.25], 1)
            e = np.linalg.norm(q, axis=1) - r
            m = e < d
            d, n = np.where(m, e, d), np.where(m, azar(i, j, 11), n)
    return d, n


def huevo(p):
    d0 = base_huevo(p)
    cerca = d0 < 0.12
    d0 = d0.copy()
    if cerca.any():
        h, _ = escamas(p[cerca])
        d0[cerca] -= 0.052 * h - 0.02
    b = np.where(p[:, 2] < -0.45, 0, p[:, 2] + 0.55).astype(F)
    bajo = p[:, 2] < -0.45
    if bajo.any():
        q = p[bajo]
        e, _ = brasas(q)
        b[bajo] = (e - 0.035 * fbm(q * 9, 3)) * 0.75
    return une([(d0, 0), (b, 1)])


def huevo_solo(p):
    d0 = base_huevo(p).copy()
    cerca = d0 < 0.12
    if cerca.any():
        d0[cerca] -= 0.052 * escamas(p[cerca])[0] - 0.02
    return une([(d0, 0)])


def piel_huevo(p, n, m):
    h, k = escamas(p)
    g = fbm(p * 7)
    vino, carbon, cobre = np.array([0.13, 0.022, 0.024]), np.array([0.05, 0.036, 0.042]), np.array([0.36, 0.13, 0.05])
    c = carbon + (vino - carbon) * (0.25 + 0.75 * k)[:, None]
    c = c + (cobre - c) * (suave(0.62, 1.0, h) * 0.55)[:, None]
    c = c * (0.65 + 0.7 * g)[:, None]
    # la lumbre se asoma entre escamas, más fuerte abajo y donde el ruido la deja
    vena = suave(0.4, 0.05, h) * suave(0.4, 0.66, fbm(p * 2.2 + 3) + 0.3 * (0.05 - p[:, 2]))
    luz = np.array([1.0, 0.33, 0.06]) * (vena * 2.8)[:, None]
    rug, esp = np.full(len(p), 0.34), np.full(len(p), 0.55)
    # carbones
    t = m == 1
    _, a = brasas(p)
    w = fbm(p * 8 + 9)
    cc = np.array([0.05, 0.04, 0.045]) * (0.6 + w)[:, None]
    calor = suave(0.5, 0.74, fbm(p * 5 + 31) * 0.62 + a * 0.3 + 0.22 * suave(-0.78, -1.0, p[:, 2])) * (0.12 + 0.88 * suave(1.7, 0.6, np.hypot(p[:, 0], p[:, 1])))
    lc = (np.array([1.0, 0.3, 0.05]) * calor[:, None] + np.array([0.9, 0.6, 0.2]) * (suave(0.75, 1, calor))[:, None] * 0.6) * 1.5
    c, luz = np.where(t[:, None], cc, c), np.where(t[:, None], lc, luz)
    return c, luz, np.where(t, 0.8, rug), np.where(t, 0.12, esp)


def pan(p):
    q = gira(p, 0.5)
    r = np.sqrt((q[:, 0] / 1.28) ** 2 + (q[:, 1] / 0.78) ** 2 + ((q[:, 2] + 0.18) / 0.66) ** 2)
    d = (r - 1) * 0.6
    for x in (-0.62, 0.0, 0.62):
        s = gira(q - np.array([x, 0, 0.42], F), -0.5)
        corte = np.sqrt((s[:, 0] / 0.13) ** 2 + (s[:, 1] / 0.62) ** 2 + (s[:, 2] / 0.17) ** 2) - 1
        d = np.maximum(d, -corte * 0.12)
    return une([(np.maximum(d, -p[:, 2] - 0.55) - 0.012 * fbm(p * 6), 0)])


def piel_pan(p, n, m):
    q = gira(p, 0.5)
    r = np.sqrt((q[:, 0] / 1.28) ** 2 + (q[:, 1] / 0.78) ** 2 + ((q[:, 2] + 0.18) / 0.66) ** 2)
    dentro = suave(0.985, 0.93, r)
    c = np.array([0.44, 0.17, 0.045]) * (0.55 + 0.8 * fbm(p * 4))[:, None]
    c = c + (np.array([0.9, 0.68, 0.36]) - c) * dentro[:, None]
    harina = suave(0.55, 0.75, fbm(p * 11 + 5)) * np.clip(n[:, 2], 0, 1) * 0.35
    return c + (0.85 - c) * harina[:, None], 0 * c, np.full(len(p), 0.55), np.full(len(p), 0.25)


TRONCOS = ((-0.52, -0.42, 0.46, 0), (0.5, -0.42, 0.47, 1), (0.0, 0.38, 0.45, 2))


def lenos(p):
    q = gira(p, -0.62)
    l = []
    for x, z, r, k in TRONCOS:
        s = np.stack([q[:, 0] - x, q[:, 2] - z], 1)
        a = np.arctan2(s[:, 1], s[:, 0])
        bor = 0.035 * fbm(np.stack([a * 3.2 + k * 9, q[:, 1] * 1.3, a * 0 + k], 1), 3)
        rad = np.linalg.norm(s, axis=1) - r - bor
        lar = np.abs(q[:, 1] + 0.12 * (k - 1)) - 0.95
        l.append((np.minimum(np.maximum(rad, lar), 0) + np.linalg.norm(np.maximum(np.stack([rad, lar], 1), 0), axis=1), k))
    d, m = une(l)
    return d * 0.8, m


def piel_lenos(p, n, m):
    q, nq = gira(p, -0.62), gira(n, -0.62)
    x = np.array([t[0] for t in TRONCOS])[m]
    z = np.array([t[1] for t in TRONCOS])[m]
    s = np.stack([q[:, 0] - x, q[:, 2] - z], 1)
    r = np.linalg.norm(s, axis=1)
    a = np.arctan2(s[:, 1], s[:, 0])
    corte = suave(0.6, 0.85, np.abs(nq[:, 1]))
    anillo = 0.5 + 0.5 * np.sin(r * 62 + 3 * fbm(np.stack([s[:, 0] * 3, s[:, 1] * 3, m * 5.0], 1)))
    madera = np.array([0.62, 0.36, 0.16]) * (0.72 + 0.3 * anillo)[:, None] * (1 - 0.35 * suave(0.36, 0.47, r))[:, None]
    veta = fbm(np.stack([a * 7 + m * 9, q[:, 1] * 2.2, 0 * a], 1))
    cort = np.array([0.24, 0.125, 0.065]) * (0.4 + 1.2 * veta)[:, None]
    c = cort + (madera - cort) * corte[:, None]
    return c, 0 * c, np.full(len(p), 0.7), np.full(len(p), 0.15)


def sillares(p):
    g = 0.025 * fbm(p * 5) + 0.012 * fbm(p * 17)
    a = caja(gira(p - np.array([-0.5, 0.1, -0.42], F), 0.25), (0.56, 0.5, 0.36), 0.05)
    b = caja(gira(p - np.array([0.62, -0.12, -0.44], F), -0.35), (0.5, 0.46, 0.34), 0.05)
    c = caja(gira(p - np.array([0.02, 0.02, 0.26], F), 0.62), (0.52, 0.46, 0.33), 0.05)
    return une([((a - g) * 0.85, 0), ((b - g) * 0.85, 1), ((c - g) * 0.85, 2)])


def piel_sillares(p, n, m):
    t = np.array([[0.15, 0.15, 0.185], [0.18, 0.175, 0.205], [0.22, 0.215, 0.245]])[m]
    c = t * (0.5 + 0.9 * fbm(p * 5))[:, None]
    musgo = suave(0.56, 0.72, fbm(p * 3.1 + 8)) * suave(0.3, 0.9, n[:, 2]) * 0.5
    c = c + (np.array([0.2, 0.25, 0.1]) - c) * musgo[:, None]
    return c, 0 * c, np.full(len(p), 0.62), np.full(len(p), 0.22)


def lingotes(p):
    l = []
    for (x, y, z, g), k in (((-0.5, 0.02, -0.4, 0.3), 0), ((0.56, -0.02, -0.4, 0.3), 1), ((0.03, 0.0, 0.16, -0.5), 2)):
        q = gira(p - np.array([x, y, z], F), g)
        f = 1 - 0.42 * np.clip((q[:, 2] + 0.26) / 0.52, 0, 1)
        l.append((caja(np.stack([q[:, 0] / f, q[:, 1] / (0.5 + 0.5 * f), q[:, 2]], 1), (0.47, 0.84, 0.26), 0.045) * 0.55, k))
    return une(l)


def piel_lingotes(p, n, m):
    g = fbm(p * np.array([3, 14, 3], F))
    c = np.array([0.1, 0.155, 0.24]) * (0.75 + 0.45 * g)[:, None]
    oxido = suave(0.6, 0.76, fbm(p * 4 + 2)) * 0.6
    c = c + (np.array([0.3, 0.13, 0.06]) - c) * oxido[:, None]
    return c, 0 * c, np.full(len(p), 0.26) + 0.3 * oxido, np.full(len(p), 1.1) * (1 - 0.7 * oxido)


def ascua(p):
    f = fbm(p * 1.7 + 4, 3)
    q = p * np.array([1, 1.05, 1.12], F)
    d = np.linalg.norm(q, axis=1) - 0.86
    # caras de carbón partido
    for a, b, c, h in ((0.8, 0.3, 0.5, 0.74), (-0.6, -0.5, 0.62, 0.72), (0.1, -0.9, 0.35, 0.7), (-0.8, 0.45, -0.2, 0.76), (0.35, -0.4, -0.85, 0.66), (0.5, -0.75, 0.42, 0.75)):
        v = np.array([a, b, c], F)
        d = np.maximum(d, p @ (v / np.linalg.norm(v)) - h)
    grieta = np.abs(fbm(p * 2.6 + 12, 3) - 0.5)
    return une([((d - 0.12 * (f - 0.5) + 0.05 * suave(0.05, 0.0, grieta)) * 0.62, 0)])


def piel_ascua(p, n, m):
    g = np.abs(fbm(p * 2.6 + 12, 3) - 0.5)
    v = suave(0.075, 0.0, g)
    c = np.array([0.075, 0.05, 0.055]) * (0.5 + fbm(p * 8))[:, None]
    calor = suave(0.4, 0.8, fbm(p * 1.4 + 20)) * 0.2 + 0.22 * suave(0.2, 0.0, g)
    luz = np.array([1.0, 0.2, 0.025]) * (v * 1.9 + calor)[:, None] + np.array([1.0, 0.72, 0.25]) * (suave(0.75, 1, v) * 0.9)[:, None]
    return c, luz, np.full(len(p), 0.5), np.full(len(p), 0.3)


# escena, piel, media altura de lo que se ve, inclinación, centro, luz cálida que viene de abajo
ESCENAS = {
    "huevo": (huevo, piel_huevo, 1.62, 13, (0, 0, 0.02), 0.9),
    "huevo_nido": (huevo_solo, piel_huevo, 1.16, 20, (0, 0, 0), 1.3),
    "com": (pan, piel_pan, 1.3, 36, (0, 0, -0.05), 0),
    "mad": (lenos, piel_lenos, 1.48, 26, (0, 0, -0.08), 0),
    "pie": (sillares, piel_sillares, 1.3, 30, (0.03, 0, -0.1), 0),
    "hie": (lingotes, piel_lingotes, 1.32, 34, (0.03, 0, -0.12), 0),
    "asc": (ascua, piel_ascua, 1.12, 24, (0, 0, 0), 0),
}


# escenas largas: distancia de la cámara, desde y hasta dónde buscar, y altura del piso que recibe sombra
MARCO = {}
# dirección, color, fuerza y si proyecta sombra: clave, contraluz y relleno
LUCES = [((-0.62, -0.55, 0.8), (1.0, 0.86, 0.7), 1.15, True), ((0.5, 0.85, 0.55), (1.0, 0.62, 0.38), 1.5, False), ((0.9, -0.5, 0.05), (0.4, 0.46, 0.75), 0.2, False)]


def penumbra(campo, p, L, n=26, k=9, hasta=0.2):
    som, s = np.ones(len(p), F), np.full(len(p), 0.03, F)
    for _ in range(n):
        d = campo(p + L * s[:, None])[0]
        som = np.minimum(som, np.clip(k * d / s, 0, 1))
        s += np.clip(d, 0.02, hasta)
    return som


def franja(a):
    nombre, w, h, y0, y1 = a
    campo, piel, alto, inc, cen, abajo = ESCENAS[nombre]
    i = np.radians(inc)
    al = np.array([0, np.cos(i), -np.sin(i)], F)
    arr = np.array([0, np.sin(i), np.cos(i)], F)
    yy, xx = np.mgrid[y0:y1, 0:w].astype(F)
    X = ((xx + 0.5) / w * 2 - 1) * alto * w / h
    Y = (1 - (yy + 0.5) / h * 2) * alto
    lejos, desde, hasta, piso = MARCO.get(nombre, (5, 2.6, 8.5, None))
    ro = X.reshape(-1, 1) * np.array([1, 0, 0], F) + Y.reshape(-1, 1) * arr + np.array(cen, F) - al * lejos
    n = len(ro)
    t = np.full(n, desde, F)
    vivo = np.arange(n)
    toca = np.zeros(n, bool)
    for _ in range(130):
        d, _m = campo(ro[vivo] + al * t[vivo, None])
        t[vivo] += d
        fin = d < 0.0012
        toca[vivo[fin]] = True
        vivo = vivo[~fin & (t[vivo] < hasta)]
        if not len(vivo):
            break
    out = np.zeros((n, 4), F)
    k = np.flatnonzero(toca)
    if len(k):
        p = ro[k] + al * t[k, None]
        _, m = campo(p)
        e = 0.0022
        N = np.zeros_like(p)
        for v in ((1, -1, -1), (-1, -1, 1), (-1, 1, -1), (1, 1, 1)):
            v = np.array(v, F)
            N += v * campo(p + v * e)[0][:, None]
        N = nor(N)
        alb, luz, rug, esp = piel(p, N, m)
        ao = np.ones(len(p), F)
        for j, s in enumerate((0.03, 0.08, 0.17, 0.32)):
            ao -= np.clip(s - campo(p + N * s)[0], 0, s) / s * (0.34, 0.26, 0.2, 0.14)[j]
        ao = np.clip(ao, 0.05, 1)
        V = -al
        col = alb * (np.array([0.085, 0.08, 0.125]) * (0.6 + 0.4 * N[:, 2:3])) * ao[:, None]
        for L, c, f, sombra in LUCES:
            L = nor(np.array(L, F))
            nl = np.clip(N @ L, 0, 1)
            som = penumbra(campo, p + N * 0.01, L) if sombra else 1
            H = nor(L + V)
            po = 2 / np.maximum(rug, 0.08) ** 3
            sp = esp * (po + 8) / 25 * np.clip(N @ H, 0, 1) ** po
            fre = (1 - np.clip(N @ V, 0, 1)) ** 4
            col += (alb + (sp + fre * esp * 0.7)[:, None] * (0.4 + alb)) * np.array(c) * (nl * som * f * (0.35 + 0.65 * ao))[:, None]
        if abajo:
            sube = np.clip(-N[:, 2] * 0.6 + 0.4, 0, 1) * np.exp(-1.3 * np.clip(p[:, 2] + 0.95, 0, 9)) * ao
            col += (alb * 2.2 + 0.012) * np.array([1.0, 0.36, 0.1]) * (sube * abajo * 1.7)[:, None]
        out[k, :3] = col + luz
        out[k, 3] = 1
    if piso is not None:
        q = np.flatnonzero(~toca)
        g = ro[q] + al * ((piso - ro[q, 2]) / al[2])[:, None]
        g[:, 2] += 0.004
        som = penumbra(campo, g, nor(np.array((-0.62, -0.55, 0.8), F)), 34, 7, 0.16)
        cerca = np.clip(campo(g)[0] / 0.12, 0, 1)
        out[q, :3] = np.array([0.012, 0.009, 0.016])
        # la sombra se desvanece antes de la orilla de la imagen
        orilla = np.minimum(suave(1, 0.72, np.abs(X.ravel()[q]) / (alto * w / h)), 1) if h > w else suave(1, 0.8, np.abs(Y.ravel()[q]) / alto)
        out[q, 3] = np.clip(0.5 * (1 - som) + 0.4 * (1 - cerca) ** 2, 0, 0.62) * orilla
    return y0, out.reshape(y1 - y0, w, 4)


def tono(c):
    c = np.clip(c, 0, None)
    c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14)
    return np.clip(c, 0, 1) ** (1 / 2.2)


def humo(w, h, cx, cy):
    y, x = np.mgrid[0:h, 0:w].astype(F)
    p = np.stack([x.ravel() / w * 3.4, y.ravel() / h * 4.2, np.full(w * h, 2.5, F)], 1)
    n = fbm(p + 1.6 * fbm(p * 0.8 + 9, 3)[:, None], 5).reshape(h, w)
    r = np.exp(-(((x / w - cx) / 0.42) ** 2 + ((y / h - cy) / 0.4) ** 2))
    return (np.array([0.012, 0.008, 0.016]) + np.array([0.2, 0.045, 0.018]) * (r * (0.25 + 1.5 * suave(0.35, 0.75, n)))[..., None]).astype(F)


def pavesas(im, n, semilla):
    g = np.random.default_rng(semilla)
    w, h = im.size
    from PIL import ImageChops, ImageDraw
    c = Image.new("RGB", im.size)
    d = ImageDraw.Draw(c)
    for _ in range(n):
        x, y, r, k = g.random() * w, h * (1 - g.random() ** 1.4), abs(g.normal(0, w / 620)) + 0.6, g.uniform(0.3, 1)
        d.ellipse((x - r, y - r * 1.5, x + r, y + r * 1.5), fill=(int(255 * k), int(140 * k), int(50 * k)))
    return ImageChops.screen(ImageChops.screen(im, c.filter(ImageFilter.GaussianBlur(w / 160))), c)


def dibuja(nombre, lado, sobra, pool):
    n = lado * sobra
    paso = max(8, n // 32)
    img = np.zeros((n, n, 4), F)
    for y0, f in pool.imap_unordered(franja, [(nombre, n, n, y, min(n, y + paso)) for y in range(0, n, paso)]):
        img[y0 : y0 + len(f)] = f
    c, a = img[..., :3], img[..., 3:]
    if nombre == "huevo":
        c = c * a + humo(n, n, 0.52, 0.62) * (1 - a)
        # halo de lo que arde
        arde = Image.fromarray((np.clip(c - 0.9, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(n / 45))
        c = c + np.asarray(arde, F) / 255 * 0.9
        y, x = np.mgrid[0:n, 0:n].astype(F) / n - 0.5
        c = c * np.clip(1.12 - 1.5 * (x**2 + y**2), 0, 1)[..., None]
        im = Image.fromarray((tono(c * 1.1) * 255).astype(np.uint8)).resize((lado, lado), Image.LANCZOS)
        return pavesas(im, 90, 4)
    im = Image.fromarray((np.concatenate([tono(c * 1.25), a], 2) * 255).astype(np.uint8), "RGBA")
    pre = np.asarray(im, F) / 255
    pre[..., :3] *= pre[..., 3:]
    ch = pre.reshape(lado, sobra, lado, sobra, 4).mean((1, 3))
    ch[..., :3] /= np.maximum(ch[..., 3:], 1e-4)
    im = Image.fromarray((np.clip(ch, 0, 1) * 255).astype(np.uint8), "RGBA")
    # filo oscuro para que se lea sobre cualquier fondo
    som = im.getchannel("A").filter(ImageFilter.GaussianBlur(lado / 48)).point(lambda v: min(255, int(v * 1.6)))
    base = Image.new("RGBA", im.size, (22, 14, 24, 0))
    base.putalpha(som)
    return Image.alpha_composite(base, im)


if __name__ == "__main__":
    prueba = "--prueba" in sys.argv
    pide = [a for a in sys.argv[1:] if a in ESCENAS] or list(ESCENAS)
    piezas = RAIZ / "src/client/piezas.json"
    with Pool(4) as pool:
        for n in pide:
            im = dibuja(n, *((220, 1) if prueba else (800, 2) if n == "huevo" else (256, 3) if n == "huevo_nido" else (112, 5)), pool)
            if prueba:
                im.save(f"/tmp/prueba-{n}.png")
                continue
            grupo = "anexos" if n.startswith("huevo") else "ico"
            d = RAIZ / "public/arte" / grupo
            d.mkdir(parents=True, exist_ok=True)
            im.save(d / f"{n}.webp", quality=88, method=6)
            j = json.loads(piezas.read_text())
            if n not in j[grupo]:
                j[grupo].append(n)
                piezas.write_text(json.dumps(j, ensure_ascii=False, separators=(",", ":")))
            print(n, (d / f"{n}.webp").stat().st_size)
