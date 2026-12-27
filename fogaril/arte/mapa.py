"""Piezas del mapa: cada sitio es un risco que asoma de la Bruma, con lo suyo encima. python mapa.py salida [nombre…]"""
import json
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image

import kit
import edificios as Ed
from ciudad import _celdas, _suave, ajusta, dispara, sol, suelo_mat, EL
from kit import *  # noqa: F403
from taller import reset


def risco(r=3.0, alto=0.0, sem=1, frio=False, plano=0.72, hondo=9.0, aguja=0.0, paso=0.055):
    """Isla de columnas de basalto de radio r, con la cima en z≈0."""
    R = r * 1.55
    xs = np.arange(-R, R + paso, paso)
    X, Y = np.meshgrid(xs, xs, indexing="ij")
    x, y = X.ravel(), Y.ravel()
    cx, cy, cr = _celdas(x + sem * 13.7, y + sem * 5.1, 0.36)
    cx, cy = cx - sem * 13.7, cy - sem * 5.1
    a = np.arctan2(cy, cx)
    q = np.column_stack([np.cos(a) * 1.4, np.sin(a) * 1.4, np.full_like(a, sem * 3.3)])
    b = r * (1 + 0.26 * fbm(q, 4))
    d = np.hypot(cx, cy) / b
    w = fbm(np.column_stack([x * 0.8, y * 0.8, np.full_like(x, sem)]), 4)
    top = 0.10 * w
    f = np.maximum(0, d - plano)
    fil = 0.5 + 0.5 * cresta(np.column_stack([cx * 0.35, cy * 0.35, np.full_like(x, sem * 1.0)]), 4)
    z = np.where(f > 0, -(hondo * 1.5) * f ** 1.12 * (0.45 + 0.75 * cr + 0.5 * fil) - 0.28 * cr, top)
    if aguja:
        dd = np.hypot(cx - r * 0.42, cy - r * 0.42) / (r * 0.52)
        z = np.maximum(z, np.where(dd < 1, aguja * np.maximum(0, 1 - dd) ** 0.8 + 0.25 * cr, -99))
    ok = z > -hondo
    V = np.column_stack([x, y, np.maximum(z, -hondo)]).astype(F)
    n = len(xs)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing="ij")
    c = (i * n + j).ravel()
    c = c[ok[c] | ok[c + 1] | ok[c + n]]
    T = np.concatenate([np.column_stack([c, c + n, c + 1]), np.column_stack([c + 1, c + n, c + n + 1])]).astype(np.int32)
    ob = kit._malla("risco", V, T.ravel(), np.full(len(T), 3, np.int32), V[T.ravel(), :2], "roca", True)
    me = ob.data
    me.polygons.foreach_set("use_smooth", np.ptp(V[:, 2][T], axis=1) < 0.18)
    for nom, v in (("camino", np.zeros(len(V))), ("borde", _suave(d, plano - 0.10, plano + 0.02)), ("solar", 1 - _suave(np.hypot(x, y) / r, 0.25, 0.62))):
        at = me.attributes.new(nom, "FLOAT", "POINT")
        at.data.foreach_set("value", v.astype(F))
    me.materials.clear()
    me.materials.append(suelo_mat(frio))
    return ob


def barco(k, L=6.0, x=0.0, y=0.0, z=0.0, g=0.0, inc=14.0, roto=0.35, palos=2, vela=True, casco="podrida"):
    """Casco de galeón varado, con costillas al aire donde se rompió."""
    with k.en(x, y, z, g, 1.0, inc):
        n = 26
        B = L * 0.17
        H = L * 0.26

        def sec(t):
            # t de popa (0) a proa (1)
            w = B * (math.sin(math.pi * min(1, 0.16 + t * 0.86)) ** 0.55) * (1 - 0.55 * max(0, t - 0.72) / 0.28)
            h = H * (1 + 0.42 * (1 - t) ** 3 + 0.34 * max(0, t - 0.6) / 0.4)
            q0 = 0.10 * L * max(0, t - 0.78) / 0.22
            return w, h, q0
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            roto_ = roto > 0 and 0.42 < (t0 + t1) / 2 < 0.42 + roto
            for s in (-1, 1):
                m = 7
                for j in range(m):
                    if roto_ and s > 0 and j > 1 + (i * 7) % 3:
                        continue
                    P = []
                    for t, u in ((t0, j / m), (t1, j / m), (t1, (j + 1) / m), (t0, (j + 1) / m)):
                        w, h, q0 = sec(t)
                        a = u * math.pi / 2
                        P.append((-L / 2 + t * L + q0 * u, s * w * math.sin(a) ** 0.62, h * (1 - math.cos(a)) if u < 1 else h))
                    o = [(q[0], q[2] * 1.0 + abs(q[1]) * 0.6) for q in P]
                    o = [(b, a) for a, b in o]
                    k.cara(casco, P if s < 0 else P[::-1], o if s < 0 else o[::-1])
                    k.cara("viga", P[::-1] if s < 0 else P)
            if i % 2 == 0:
                w, h, q0 = sec(t0)
                for s in (-1, 1):
                    pts = [(-L / 2 + t0 * L + q0 * u, s * (w * math.sin(u * math.pi / 2) ** 0.62 + 0.02), h * (1 - math.cos(u * math.pi / 2))) for u in np.linspace(0, 1, 6)]
                    for p, q in zip(pts, pts[1:]):
                        k.viga("viga", p, q, 0.07 * L / 6, 0.09 * L / 6)
        # cubierta y castillo de popa
        for i in range(n):
            t = i / n
            if 0.44 < t < 0.44 + roto:
                continue
            w, h, _ = sec(t)
            k.caja("tabla2", L / n + 0.01, w * 1.8, 0.05, -L / 2 + (t + 0.5 / n) * L, 0, h * 0.72)
        w, h, _ = sec(0.1)
        k.caja(casco, L * 0.20, w * 1.75, h * 0.42, -L * 0.40, 0, h * 0.78)
        k.caja("tabla2", L * 0.22, w * 1.95, 0.07, -L * 0.40, 0, h * 1.2)
        with k.en(-L * 0.5 - 0.02, 0, h * 0.5, -90):
            for a in (-0.5, 0, 0.5):
                vano(k, 0.20 * L / 6, 0.30 * L / 6, "frio", "viga", x=a * w * 1.1, gr=0.05, reja=False, arco=False)
        for j in range(palos):
            px = -L * 0.16 + j * L * 0.34
            hh = L * (0.72 - 0.14 * j)
            a = 0.16 * (-1) ** j
            top = np.array([px + a * hh, 0.05 * hh, H * 0.7 + hh])
            k.palo("tronco", (px, 0, H * 0.3), top, 0.075 * L / 6, 0.04 * L / 6)
            for f, wv in ((0.52, 0.30), (0.80, 0.21)):
                c = np.array([px, 0, H * 0.7]) + (top - (px, 0, H * 0.7)) * f
                k.palo("tronco", c + [0.02, -L * wv, 0.10], c + [0.02, L * wv, -0.10], 0.045 * L / 6)
                if vela and (j == 0 or f < 0.6):
                    _vela(k, c, L * wv * 0.92, L * 0.20)
        k.palo("tronco", (L * 0.46, 0, H * 1.05), (L * 0.74, 0, H * 1.45), 0.06 * L / 6, 0.03 * L / 6)


def _vela(k, c, w, h):
    n, m = 9, 6
    V, T, U = [], [], []
    g = k.g
    des = g.random(n + 1)
    for i in range(n + 1):
        for j in range(m + 1):
            u, v = i / n * 2 - 1, j / m
            largo = h * (0.55 + 0.45 * des[i])
            V.append(c + [0.10 + 0.28 * h * math.sin(v * 2.2) * (1 - u * u * 0.5), u * w, -v * largo])
            U.append((u * w, v * h))
    for i in range(n):
        for j in range(m):
            if g.random() < 0.10:
                continue
            a = i * (m + 1) + j
            T += [(a, a + 1, a + m + 1), (a + 1, a + m + 2, a + m + 1)]
    T = np.array(T)
    k.malla("vela", V, T, np.array(U))
    k.malla("vela", np.array(V) + [0.006, 0, 0], T[:, ::-1], np.array(U))


def ancla(k, x, y, z, e=1.0, g=0.0, inc=0.0):
    with k.en(x, y, z, g, e, inc):
        k.palo("hierro", (0, 0, 0), (0, 0, 1.6), 0.07)
        k.palo("hierro", (-0.45, 0, 1.35), (0.45, 0, 1.35), 0.055)
        A = np.radians(np.linspace(200, 340, 9))
        P = [(0.75 * math.cos(a), 0, 0.78 + 0.75 * math.sin(a)) for a in A]
        for p, q in zip(P, P[1:]):
            k.palo("hierro", p, q, 0.07)
        k.anillo("hierro", 0.12, 0.18, 0.06, 0, 0, 1.62, 10)


def costillas(k, x, y, z, L=2.4, r=0.8, g=0.0, mat="hueso"):
    with k.en(x, y, z, g):
        for i in range(6):
            t = i / 5
            rr = r * (0.55 + 0.45 * math.sin(math.pi * (0.2 + 0.7 * t)))
            for s in (-1, 1):
                A = np.linspace(0.05, 1.9, 7)
                P = [(-L / 2 + t * L + 0.12 * a, s * rr * math.sin(a), rr * (1.0 + math.cos(a)) - 0.4 * rr) for a in A]
                for j, (p, q) in enumerate(zip(P, P[1:])):
                    k.palo(mat, p, q, 0.055 * (1 - 0.10 * j), 0.05 * (1 - 0.12 * j), 6)
        k.palo(mat, (-L / 2 - 0.3, 0, r * 1.62), (L / 2 + 0.5, 0, r * 1.45), 0.08, 0.05, 7)


def fanal(k, x, y, z, h=1.2, r=0.18):
    k.palo("viga", (x, y, z), (x, y, z + h), 0.045)
    k.viga("viga", (x, y, z + h), (x + 0.3, y, z + h + 0.05), 0.06)
    k.cil("hierro", 0.10, 0.10, 0.06, x + 0.28, y, z + h - 0.12, 8)
    llama(k, x + 0.28, y, z + h - 0.24, r, True)


def m_cumbre(k, n):
    risco(2.1 + 0.2 * n, sem=n * 3 + 1, aguja=(0, 2.6, 1.6)[n - 1])
    for i in range((6, 4, 3)[n - 1]):
        a = k.g.random() * 6.28
        pino(k, 1.0 * math.cos(a) * k.g.random() ** 0.5 - 0.3, 1.0 * math.sin(a) * k.g.random() ** 0.5, 0, 1.0 + 0.7 * k.g.random())
    for i in range(4):
        roca(k, 0.12 + 0.18 * k.g.random(), k.g.uniform(-1.1, 1.1), k.g.uniform(-1.2, 0.4), 0.05, "roca", n=2)
    if n == 3:
        for i, r in enumerate((0.26, 0.21, 0.16, 0.11)):
            roca(k, r, -0.3, -0.6, 0.12 + 0.27 * i, "roca_c", 0.62, n=2)


def m_camp(k, n):
    risco((2.6, 2.9, 3.3)[n - 1], sem=20 + n, frio=True)
    if n == 1:
        barco(k, 3.4, -0.2, 0.75, -0.18, 18, 26, 0.45, 1, True)
        for x, y, r in ((-1.1, -0.65, 0.55), (0.9, -0.85, 0.5)):
            tienda2(k, x, y, 0, r * 2.0, r * 2.2, r * 1.5, "harapo", 26 * x)
        fanal(k, -0.15, -1.15, 0, 0.9, 0.15)
        fanal(k, 1.55, 0.05, 0, 0.9, 0.13)
        ancla(k, -1.7, 0.1, 0.05, 0.55, 30, -20)
    elif n == 2:
        barco(k, 4.4, 0.0, 1.05, -0.2, -14, 18, 0.35, 2, True)
        for x, y, r in ((-1.4, -0.75, 0.6), (0.1, -1.25, 0.55), (1.45, -0.7, 0.6)):
            tienda2(k, x, y, 0, r * 2.0, r * 2.2, r * 1.5, "harapo", 26 * x)
        for i in range(14):
            a = math.radians(200 + 140 * i / 13)
            k.palo("podrida", (2.0 * math.cos(a), 1.9 * math.sin(a), -0.2), (2.12 * math.cos(a), 2.02 * math.sin(a), 0.62 + 0.15 * k.g.random()), 0.07, 0.01, 6)
        for x, y in ((-0.7, -0.35), (0.85, -0.25), (-2.0, 0.6)):
            fanal(k, x, y, 0, 1.0, 0.15)
        ancla(k, 2.0, 0.4, 0.0, 0.7, -30, -14)
    else:
        barco(k, 5.4, -0.3, 1.3, -0.2, 12, 10, 0.28, 2, True)
        costillas(k, 1.55, -0.55, 0.0, 1.7, 0.62, -58)
        torre(k, 0.55, 2.5, -2.1, -0.1, 0, "ahogada", None, n=14, ventanas=1)
        torre(k, 0.5, 2.0, 2.3, 0.6, 0, "ahogada", None, n=14, ventanas=1)
        for x, y, r in ((-1.2, -1.2, 0.6), (0.1, -1.55, 0.6)):
            tienda2(k, x, y, 0, r * 2.0, r * 2.2, r * 1.5, "harapo", 26 * x)
        for i in range(18):
            a = math.radians(195 + 150 * i / 17)
            k.palo("podrida", (2.4 * math.cos(a), 2.25 * math.sin(a), -0.2), (2.52 * math.cos(a), 2.37 * math.sin(a), 0.70 + 0.2 * k.g.random()), 0.08, 0.01, 6)
        for x, y in ((-0.55, -0.6), (0.8, -1.3), (-2.0, -1.0), (2.2, -0.6)):
            fanal(k, x, y, 0, 1.1, 0.17)
        ancla(k, 0.4, -0.2, 0.0, 0.95, 20, -16)


def m_fogaril(k, on):
    risco(1.9, sem=41, hondo=9)
    mat = "sillar" if on else "basalto"
    k.cil(mat, 1.0, 0.86, 0.35, n=18)
    k.cil(mat, 0.72, 0.55, 2.5, 0, 0, 0.3, 18)
    for z in (1.1, 2.0):
        k.cil("sillar2" if on else mat, 0.70 - z * 0.05, 0.70 - z * 0.05, 0.10, 0, 0, z, 18)
    for i in range(10):
        a = i * math.pi / 5
        with k.en(0.60 * math.cos(a), 0.60 * math.sin(a), 2.55, math.degrees(a) + 90):
            k.caja(mat, 0.12, 0.22, 0.28)
    k.cil(mat, 0.80, 0.84, 0.22, 0, 0, 2.8, 18)
    k.cil("hierro", 0.42, 0.74, 0.42, 0, 0, 3.05, 14, False)
    k.cil("carbon", 0.62, 0.66, 0.10, 0, 0, 3.28, 14)
    for i in range(6):
        a = i * math.pi / 3 + 0.3
        k.palo("hierro", (0.72 * math.cos(a), 0.72 * math.sin(a), 3.0), (0.82 * math.cos(a), 0.82 * math.sin(a), 3.85), 0.05, 0.01, 6)
    with k.en(0, -0.72, 0.32):
        puerta(k, 0.42, 0.8, gr=0.08)
    if on:
        llama(k, 0, 0, 3.75, 0.62)
        with k.en(0, -0.66, 0):
            pendon(k, 0.34, 0.75, z=2.45, punta=0.14)
        for x, y in ((-1.1, -0.6), (1.05, -0.7)):
            copa(k, 0.2, x, y, 0.1, "seto", 0.8, 2)
        pino(k, -1.0, 0.7, 0, 1.3)
        pino(k, 1.15, 0.5, 0, 1.0)
    else:
        for i in range(7):
            a = k.g.random() * 6.28
            roca(k, 0.16, 1.15 * math.cos(a), 1.0 * math.sin(a), 0.03, "roca_n", n=2)


def m_ruina(k):
    risco(2.1, sem=55)
    n = 16
    for i in range(n):
        a0 = 360 * i / n
        u = 0.5 + 0.5 * math.cos(math.radians(a0 - 70))
        k.anillo("basalto", 0.78, 1.0, 0.3 + 2.4 * u ** 1.4 * (0.75 + 0.5 * k.g.random()), 0.1, 0.45, 0, 2, a0, a0 + 360 / n)
    for x in (-1.25, -0.45):
        k.cil("sillar2", 0.13, 0.12, (1.3, 0.8)[x > -1], x, -0.7, 0, 10)
    for i in range(9):
        with k.en(k.g.uniform(-1.4, 1.4), k.g.uniform(-1.3, 0.2), 0.02, k.g.random() * 90, 1, 14):
            k.caja("basalto", 0.3, 0.22, 0.18)
    copa(k, 0.3, 0.95, -0.55, 0.15, "seto", 0.8, 2)
    arbol(k, -0.1, 0.4, 0, 1.6, "hoja2")


def m_senorio(k, n):
    risco((2.7, 3.2)[n - 1], sem=60 + n)
    with k.en(0, 0.25, 0, 0, 0.40 if n == 1 else 0.36):
        tela = "azul"
        k.caja("sillar", 5.2, 4.2, 4.6, 0, 2.0)
        cubierta(k, "pizarra_v", 5.2, 4.2, 2.6, 0, 2.0, 4.6, cumb=0.4)
        for x, y, h in ((-2.9, -0.1, 6.4), (2.9, -0.1, 6.4), (-2.9, 4.1, 7.4), (2.9, 4.1, 7.4)):
            torre(k, 1.05, h + (n - 1) * 1.6, x, y, techo="cobre", ventanas=3)
        if n == 2:
            torre(k, 1.5, 12.0, 0, 3.4, techo="cobre", ventanas=5)
        P = [(-6.4, 3.8), (-6.2, -3.4), (-2.6, -5.6), (2.6, -5.6), (6.2, -3.4), (6.4, 3.8)]
        for a, b in zip(P, P[1:]):
            if a[0] == -2.6:
                Ed._muro(k, a, (-1.4, -5.6), 2.4)
                Ed._muro(k, (1.4, -5.6), b, 2.4)
            else:
                Ed._muro(k, a, b, 2.4)
        for x, y in P[1:-1]:
            torre(k, 1.0, 3.9, x, y, techo="cobre" if n == 2 else None, ventanas=1)
        Ed._entrada(k, 1.8, 2.2, 1.8, 0, -5.6, pend=False)
        pendon(k, 1.0, 2.0, 0, -0.16, 4.2, tela)
        for x, y, z in ((-2.9, -0.1, 10.8 + (n - 1) * 1.6), (2.9, -0.1, 10.8 + (n - 1) * 1.6)):
            bandera(k, x, y, z, 1.6, 1.6, 0.9, tela)


def m_galeon(k):
    risco(3.0, sem=71, frio=True, hondo=9)
    barco(k, 6.6, 0.0, 0.5, 0.05, 16, 12, 0.24, 3, True)
    for x, y in ((-1.5, -1.0), (0.4, -1.4), (2.0, -0.7)):
        fanal(k, x, y, 0, 1.0, 0.18)
    ancla(k, -2.3, -0.6, 0, 0.9, 40, -18)
    costillas(k, 1.1, -1.0, 0, 1.3, 0.42, 24)


def m_nacar(k):
    """La Garganta: agujas negras en espiral alrededor de un pozo de luz fría."""
    n = 46
    for i in range(n):
        t = i / n
        a = t * 2 * math.pi * 1.55
        r = 4.6 - 2.3 * t
        h = 2.0 + 3.4 * math.sin(math.pi * min(1, t * 1.05)) * (0.7 + 0.5 * k.g.random())
        x, y = r * math.cos(a), r * 0.95 * math.sin(a)
        if y < -1.6:
            h *= 0.45
        q = np.array([x * 0.72, y * 0.72, h])
        k.palo("roca_n", (x, y, -5), (x, y, 0), 0.62, 0.55, 7)
        k.palo("roca_n", (x, y, 0), q, 0.55, 0.05, 7)
    for i in range(26):
        a = k.g.random() * 6.28
        d = 2.0 + 2.8 * k.g.random()
        roca(k, 0.35 + 0.4 * k.g.random(), d * math.cos(a), d * math.sin(a), -0.6, "roca_n", 1.1, n=2)
    k.cil("agua_n", 2.3, 2.3, 0.1, 0, 0, -0.7, 32)
    for i in range(9):
        a = i * 0.7
        k.malla("nacar", esfera(2)[0] * (0.16 + 0.12 * k.g.random()) + [1.5 * math.cos(a) * (0.4 + 0.1 * i), 1.3 * math.sin(a) * (0.4 + 0.08 * i), -0.5], esfera(2)[1])
    costillas(k, -1.9, -2.4, -0.4, 2.2, 0.8, 24, "nacar")
    for x, y in ((0, 0.2), (0.9, -0.5), (-0.8, -0.3)):
        llama(k, x, y, -0.3, 0.5, True)


def m_ciudad(k, t):
    risco((2.6, 3.0, 3.4)[t - 1], sem=80 + t)
    e = 0.29
    with k.en(0, 0.55, 0, 0, e):
        Ed.fortaleza(k, t)
    r = (2.05, 2.45, 2.75)[t - 1]
    g = k.g
    casas_ = ((-1.6, -1.05, 14), (1.55, -1.0, -16)) if t == 1 else ((-2.05, -0.9, 14), (2.0, -0.85, -16), (-1.2, -1.75, 8), (1.25, -1.75, -8)) if t == 2 else ((-2.5, -0.9, 14), (2.5, -0.85, -16), (-1.75, -1.9, 8), (1.75, -1.9, -8), (-0.75, -2.2, 0), (2.7, 0.3, -30), (-2.7, 0.3, 30))
    for x, y, a in casas_:
        with k.en(x, y, 0, a, 0.26):
            casa(k, 2.6, 2.1, 1.6, techo="teja", cal="cal" if g.random() < 0.6 else "cal2", pisos=1 if t == 1 else 2)
    for i in range(7):
        a = g.random() * 6.28
        x, y = r * 0.95 * math.cos(a), r * 0.9 * math.sin(a)
        if y > -0.4:
            pino(k, x, y, 0, 0.8 + 0.4 * g.random())
    # la torre rota de la dragona
    if t > 1:
        with k.en(r * 0.62, 0.95, 0, 0, 0.13):
            Ed.nido(k, t)


PIEZAS = {
    "cumbre1": (lambda k: m_cumbre(k, 1), 7.0, -0.6), "cumbre2": (lambda k: m_cumbre(k, 2), 7.0, -0.2), "cumbre3": (lambda k: m_cumbre(k, 3), 7.0, -0.4),
    "camp1": (lambda k: m_camp(k, 1), 8.6, -0.4), "camp2": (lambda k: m_camp(k, 2), 9.4, -0.1), "camp3": (lambda k: m_camp(k, 3), 10.6, 0.1),
    "fogaril0": (lambda k: m_fogaril(k, False), 7.6, 0.4), "fogaril1": (lambda k: m_fogaril(k, True), 7.6, 0.4), "ruina": (m_ruina, 7.6, -0.2),
    "senorio1": (lambda k: m_senorio(k, 1), 9.0, 0.2), "senorio2": (lambda k: m_senorio(k, 2), 10.6, 0.8), "galeon": (m_galeon, 10.8, 0.7), "nacar": (m_nacar, 13.5, 0.2),
    "ciudad1": (lambda k: m_ciudad(k, 1), 8.8, 0.0), "ciudad2": (lambda k: m_ciudad(k, 2), 10.0, 0.4), "ciudad3": (lambda k: m_ciudad(k, 3), 11.4, 1.0),
}


def pieza(nombre, sal, tmp, px=512, muestras=48):
    fn, an, cy = PIEZAS[nombre]
    reset()
    limpia_materiales()
    k = Kit(sum(map(ord, nombre)))
    fn(k)
    k.objetos(nombre)
    k.luces(26)
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("c")
    cd.type, cd.ortho_scale = "ORTHO", an
    co = bpy.data.objects.new("c", cd)
    e = math.radians(EL)
    co.location = np.array([0, math.sin(e), math.cos(e)]) * cy + np.array([0, -math.cos(e), math.sin(e)]) * 60
    co.rotation_euler = (math.radians(90 - EL), 0, 0)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.resolution_x = sc.render.resolution_y = px
    sc.render.film_transparent = True
    sol()
    ajusta(muestras)
    im = dispara(os.path.join(tmp, nombre + ".png"))
    A = np.asarray(im).astype(F)
    Y, X = np.mgrid[0:px, 0:px].astype(F) / px
    n = fbm(np.column_stack([X.ravel() * 5, Y.ravel() * 5, np.zeros(px * px)]), 4).reshape(px, px)
    # el pie del risco se pierde en la niebla
    s = px / an
    y0 = (px / 2 - (0 - cy) * s) / px
    fin = min(0.97, y0 + 0.36 * (7.5 / an) + 0.10)
    A[..., 3] *= 1 - _suave(Y + 0.05 * n, fin - 0.22, fin)
    im = Image.fromarray(A.clip(0, 255).astype(np.uint8))
    im.save(os.path.join(sal, nombre + ".png"))
    fu = [[round((q[0] * s + px / 2) / px, 4), round((px / 2 - (q[1] * math.sin(e) + q[2] * math.cos(e) - cy) * s) / px, 4), round(q[3] * s / px, 4), q[4]] for q in k.fuegos]
    json.dump(dict(an=an, oy=round(y0, 4), fuego=fu), open(os.path.join(sal, nombre + ".json"), "w"))
    print(nombre, "listo", flush=True)


if __name__ == "__main__":
    sal = sys.argv[1]
    tmp = os.environ.get("ARTE_TMP", "/tmp/arte")
    os.makedirs(sal, exist_ok=True)
    os.makedirs(tmp, exist_ok=True)
    for n in sys.argv[2:] or PIEZAS:
        pieza(n, sal, tmp, int(os.environ.get("PX", 512)), int(os.environ.get("MUESTRAS", 48)))
