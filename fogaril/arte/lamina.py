"""Ilustraciones: figura de cuerpo completo sobre un fondo de bruma. Uso: python lamina.py modulo.figura salida.png [ancho] [muestras]"""
import importlib
import sys

import bpy
import numpy as np
from PIL import Image, ImageFilter

from sdf import fbm, noise
from taller import *

F = np.float32


def ruido2(w, h, f, seed, o=4, asp=1.0):
    y, x = np.mgrid[0:h, 0:w].astype(F)
    P = np.column_stack([x.ravel() / w * asp, y.ravel() / w, np.full(w * h, seed * 3.7, F)])
    return fbm(P, f, seed, o).reshape(h, w)


def lin(c):
    return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)], F)


TEMAS = {
    "guarda": dict(cielo=("#1a1426", "#4a2a3f", "#c06a3c"), lejos="#4d3346", cerca="#1d1420", niebla="#c98a6a", suelo="#2a2026", chispa="#ffb060"),
    "bruma": dict(cielo=("#0c1618", "#1b3a3a", "#5a9a86"), lejos="#234441", cerca="#0c1716", niebla="#8fc7b4", suelo="#162220", chispa="#7ff0d0"),
    "piedra": dict(cielo=("#171626", "#3a3a5a", "#9a8fae"), lejos="#3c3a54", cerca="#181622", niebla="#b9b0cc", suelo="#25222e", chispa="#ffb060"),
    "noche": dict(cielo=("#120c16", "#3a1626", "#8f2f2a"), lejos="#3a1a26", cerca="#160c12", niebla="#a8503c", suelo="#20141a", chispa="#ff8a3c"),
}


def fondo(w, h, tema="guarda", piso=0.86, seed=1):
    t = TEMAS[tema]
    a, b, c = (lin(x) for x in t["cielo"])
    y = np.linspace(0, 1, h, dtype=F)[:, None, None]
    k = np.clip(y / piso, 0, 1)
    im = np.where(k < 0.55, a + (b - a) * (k / 0.55), b + (c - b) * ((k - 0.55) / 0.45)) * np.ones((h, w, 1), F)
    x = np.linspace(-1, 1, w, dtype=F)[None, :, None]
    im *= 1 + 0.35 * np.exp(-((x * 1.1) ** 2 + ((y - piso * 0.62) * 2.0) ** 2) * 2.2)
    n = ruido2(w, h, 3.0, seed, 5, 1.6)[..., None]
    im *= 1 + 0.28 * n
    rng = np.random.default_rng(seed)
    X = np.arange(w) / w
    yy = y[..., 0]
    torres = None
    # crestas de basalto: columnas finas que siguen el perfil de la montaña, con castillos lejanos
    for capa, (col, base, alto, mez) in enumerate((("lejos", 0.47, 0.30, 0.50), ("lejos", 0.62, 0.30, 0.85), ("cerca", 0.82, 0.26, 0.80))):
        paso = (0.010, 0.016, 0.026)[capa]
        k = np.floor(X / paso)
        xc = (k + 0.5) * paso
        P = np.column_stack([xc * (3.2 - capa * 0.7), np.full(w, seed * 1.9 + capa * 7.3), np.zeros(w)]).astype(F)
        r = 1 - np.abs(fbm(P, 1.6, seed + capa, 4)) * 2.0
        lado = np.clip(np.abs(X - 0.5) * 2, 0, 1) ** 1.3
        jit = (np.sin(k * 127.1 + seed) * 43758.5) % 1 - 0.5
        top = base - alto * (0.10 + 0.95 * lado) * np.clip(r, 0.15, 1.0) + jit * paso * 0.9
        m = (yy >= top[None, :]).astype(F)
        if capa < 2:
            for cx in ((0.13, 0.86) if capa else (0.24, 0.72)):
                cx += rng.uniform(-0.03, 0.03)
                e = (0.030, 0.046)[capa]
                b0 = top[int(np.clip(cx, 0, 0.999) * w)] + 0.02
                for dx, an, al in ((0, 0.9, 3.4), (-1.5, 0.55, 2.3), (1.45, 0.60, 2.7), (0.75, 0.42, 4.3)):
                    x0, x1 = cx + (dx - an / 2) * e, cx + (dx + an / 2) * e
                    t0 = b0 - al * e * w / h
                    s = (X > x0) & (X < x1)
                    m = np.maximum(m, ((yy >= t0) & (yy < b0 + 0.05) & s[None, :]).astype(F))
                    q = np.abs(X - (x0 + x1) / 2) / ((x1 - x0) * 0.66)
                    cono = t0 - (1 - q) * an * 1.5 * e * w / h
                    m = np.maximum(m, ((yy >= cono[None, :]) & (yy < t0 + 0.002) & (q < 1)[None, :]).astype(F))
                x0, x1 = cx - 2.2 * e, cx + 2.2 * e
                alm = b0 - (1.05 + 0.18 * (np.floor(X / (e * 0.16)) % 2)) * e * w / h
                m = np.maximum(m, ((yy >= alm[None, :]) & (yy < b0 + 0.06) & ((X > x0) & (X < x1))[None, :]).astype(F))
        m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur((1.6 - 0.45 * capa) * w / 640)), F) / 255
        fade = np.clip((piso - yy) / 0.26, 0, 1) ** 0.6
        m = (m * fade * mez)[..., None]
        im = im * (1 - m) + lin(t[col]) * (0.85 + 0.35 * ruido2(w, h, 26, seed + capa, 3, 0.35))[..., None] * m
        f = np.clip(ruido2(w, h, 2.2, seed + capa + 5, 4, 0.7) * 0.9 + 0.42, 0, 1) * np.exp(-((yy - base - 0.10) / 0.11) ** 2)
        f = (f * 0.46)[..., None]
        im = im * (1 - f) + lin(t["niebla"]) * f
    # suelo
    s = np.clip((y - piso + 0.03) / 0.05, 0, 1)
    tex = ruido2(w, h, 9, seed + 20, 5, 0.6)[..., None]
    suelo = lin(t["suelo"]) * (0.9 + 0.8 * tex) * (1.25 - 0.9 * np.clip((y - piso) / (1 - piso + 1e-6), 0, 1))
    im = im * (1 - s) + suelo * s
    return im


def bruma_frente(im, tema, piso, seed=3):
    h, w = im.shape[:2]
    t = TEMAS[tema]
    y = np.linspace(0, 1, h, dtype=F)[:, None]
    f = np.clip(ruido2(w, h, 2.4, seed, 4, 0.55) + 0.35, 0, 1) * np.exp(-((y - piso - 0.05) / 0.07) ** 2) * 0.55
    im = im * (1 - f[..., None]) + lin(t["niebla"]) * 0.85 * f[..., None]
    rng = np.random.default_rng(seed)
    ch = np.zeros((h, w), F)
    for _ in range(26):
        x, yy, r = rng.random() * w, rng.random() * h * 0.92, rng.uniform(0.7, 2.0) * w / 500
        j, i = np.mgrid[int(max(0, yy - 6 * r)):int(min(h, yy + 6 * r)), int(max(0, x - 6 * r)):int(min(w, x + 6 * r))]
        ch[j, i] += np.exp(-((i - x) ** 2 + (j - yy) ** 2) / (r * r)) * rng.uniform(0.4, 1.0)
    im = im + lin(t["chispa"]) * ch[..., None]
    x = np.linspace(-1, 1, w, dtype=F)[None, :]
    v = 1 - 0.55 * np.clip((x ** 2 * 0.8 + (y * 2 - 1) ** 2 * 0.7) - 0.45, 0, 1)
    return im * v[..., None]


def ilustra(fig, out, w=640, h=None, samples=48, tema=None, az=-28, el=7, pose="retrato", fino=0.0125, lente=62, pad=1.10, seed=None, piso=0.90, sombra=True):
    h = h or int(w * 1.3)
    tema = tema or ("bruma" if getattr(fig, "frio", False) else "guarda")
    sc = reset()
    objs = [o for _, o, *_ in sculpt(fig, fig.poses.get(pose), fino)]
    studio(objs, az, frio=getattr(fig, "frio", False))
    lo, hi = bounds(objs)
    camera(objs, az, el, (w, h), pad=pad, lens=lente)
    if sombra:
        me = bpy.data.meshes.new("piso")
        me.from_pydata([(-9, -9, lo[2]), (9, -9, lo[2]), (9, 9, lo[2]), (-9, 9, lo[2])], [], [(0, 1, 2, 3)])
        o = bpy.data.objects.new("piso", me)
        sc.collection.objects.link(o)
        o.is_shadow_catcher = True
    shoot(out + ".tmp.png", (w, h), samples)
    a = np.asarray(Image.open(out + ".tmp.png").convert("RGBA"), F) / 255
    os.remove(out + ".tmp.png")
    # la figura baja hasta el piso del fondo
    filas = np.where(a[..., 3].max(1) > 0.5)[0]
    im = fondo(w, h, tema, piso - 0.045, seed or (sum(map(ord, fig.name)) % 97))
    al = a[..., 3:4]
    im = im * (1 - al) + a[..., :3] * al
    im = bruma_frente(im, tema, piso + 0.02, (seed or 3) + 2)
    Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(out)


if __name__ == "__main__":
    mod, name = sys.argv[1].split(".")
    f = getattr(importlib.import_module(mod), name)()
    ilustra(f, sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 480, samples=int(sys.argv[4]) if len(sys.argv) > 4 else 32)
