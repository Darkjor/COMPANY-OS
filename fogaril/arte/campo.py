"""Campos de batalla vistos desde arriba en diagonal. Una sola imagen cuadrada sirve de pie y acostada: la cruz central
queda limpia y el paisaje se reparte en las esquinas. La puerta es la excepción: tiene camino y muralla, así que lleva una
versión acostada (puerta_l) con la ciudad a la izquierda. python campo.py nombre salida [px]"""
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image

import kit
import mapa as Mp
from ciudad import _celdas, _suave, ajusta, dispara, sol, suelo_mat
from kit import *  # noqa: F403
from taller import reset

EL = 51.3   # sen = 0.78: lo mismo que usa el juego para acortar el avance
LADO = 104.0


def fuera(x, y, m=0.0):
    """Distancia a la cruz despejada: negativa dentro de la zona de pelea."""
    a = np.maximum(np.abs(x) - 20 - m, np.abs(y) - 38 - m)
    b = np.maximum(np.abs(x) - 38 - m, np.abs(y) - 20 - m)
    return np.minimum(a, b)


def orilla(x, y, w):
    """Lo mismo, pero con contorno natural: la zona de pelea siempre queda adentro."""
    X, Y = np.abs(x), np.abs(y)
    a = ((X / 25.5) ** 4 + (Y / 43.5) ** 4) ** 0.25
    b = ((X / 43.5) ** 4 + (Y / 25.5) ** 4) ** 0.25
    return np.maximum((np.minimum(a, b) - 1) * 25 + 7.0 * w, fuera(x, y) - 14) * _suave(fuera(x, y), -0.5, 3.0) - 0.01


def suelo(nombre, paso=0.28):
    R = LADO * 0.62
    xs = np.arange(-R, R + paso, paso)
    ys = np.arange(-R, R + paso, paso)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    x, y = X.ravel(), Y.ravel()
    s = sum(map(ord, nombre))
    N = np.column_stack([x * 0.06, y * 0.06, np.full_like(x, s * 0.37)])
    w, w2 = fbm(N, 5), fbm(N * 4.3 + 3, 4)
    d = fuera(x, y)
    z = 0.55 * w * _suave(d, -8, 2) + 0.10 * w2
    cam, bor = np.zeros_like(x), np.zeros_like(x)
    frio = nombre in ("campamento", "garganta")
    if nombre == "puerta":
        cam = 1 - _suave(np.abs(x + 2.2 * np.sin(y * 0.09) + 1.4 * w2), 2.0, 3.6)
        cam = np.maximum(cam, 0.8 * (1 - _suave(np.hypot(x, y) + 3 * w2, 7, 12)))
    elif nombre == "puerta_l":
        cam = 1 - _suave(np.abs(y + 1.7 * np.sin(x * 0.09) * _suave(x, -36, -20) + 1.2 * w2), 1.9, 3.4)
        cam = np.maximum(cam, 0.8 * (1 - _suave(np.hypot(x, y) + 3 * w2, 7, 12)))
        cam = np.maximum(cam, 0.7 * (1 - _suave(np.hypot((x + 35) * 1.1, y * 0.8) + 2 * w2, 3, 7)))
    elif nombre == "cumbre":
        cam = 0.75 * _suave(w + 0.35 * w2, 0.05, 0.35)
    else:
        cam = 0.8 * _suave(w + 0.3 * w2, -0.05, 0.3)
    cx, cy, cr = _celdas(x, y, 1.5)
    dc = orilla(cx, cy, fbm(np.column_stack([cx * 0.045, cy * 0.045, np.full_like(x, s * 0.21)]), 4))
    q = 0.5 + 0.5 * cresta(np.column_stack([cx * 0.07, cy * 0.07, np.full_like(x, s * 0.1)]), 4)
    sube = _suave(dc, 0, 14) * (0.35 + 0.9 * q)
    al = {"puerta": 5.0, "puerta_l": 5.0, "cumbre": 7.5, "campamento": 6.0, "garganta": 13.0}[nombre]
    roca_ = (sube > 0.22)
    z = z + np.where(roca_, al * (sube - 0.22) + 1.2 * cr, 0)
    bor = np.maximum(bor, roca_ * 1.0)
    V = np.column_stack([x, y, z]).astype(F)
    n = len(xs)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing="ij")
    c = (i * n + j).ravel()
    T = np.concatenate([np.column_stack([c, c + n, c + 1]), np.column_stack([c + 1, c + n, c + n + 1])]).astype(np.int32)
    ob = kit._malla("suelo", V, T.ravel(), np.full(len(T), 3, np.int32), V[T.ravel(), :2], "roca", True)
    me = ob.data
    me.polygons.foreach_set("use_smooth", np.ptp(V[:, 2][T], axis=1) < 0.5)
    for nom, v in (("camino", cam), ("borde", bor), ("solar", np.zeros_like(x))):
        at = me.attributes.new(nom, "FLOAT", "POINT")
        at.data.foreach_set("value", v.astype(F))
    me.materials.clear()
    me.materials.append(suelo_mat(frio))
    zz = z.reshape(X.shape)

    def alt(a, b):
        return float(zz[int(np.clip((a + R) / paso, 0, n - 1)), int(np.clip((b + R) / paso, 0, n - 1))])
    if frio:
        # charcos: agua quieta a la altura de los bajos
        m = "agua_n"
        kit._malla("agua", np.array([(-R, -R, -0.16), (R, -R, -0.16), (R, R, -0.16), (-R, R, -0.16)], F), np.arange(4, dtype=np.int32), np.array([4], np.int32), np.zeros((4, 2), F), m, False)
    return alt


def pozo(k, x, y, z):
    """Pozo de piedra con su tejadito."""
    with k.en(x, y, z, 14, 1.5):
        k.anillo("sillar", 1.0, 1.35, 0.95, 0, 0, -0.1, 14, 20)
        k.cil("sombra", 1.0, 1.0, 0.1, 0, 0, 0.35, 16)
        for s in (-1, 1):
            k.palo("viga", (s * 1.2, 0, 0.6), (s * 1.2, 0, 2.5), 0.10, 0.09, 7)
        k.palo("tronco", (-1.25, 0, 1.75), (1.25, 0, 1.75), 0.11, 0.11, 8)
        for s in (-1, 1):
            k.cara("tabla2", [(-1.6, s * 1.05, 2.2), (1.6, s * 1.05, 2.2), (1.6, 0, 2.95), (-1.6, 0, 2.95)][::s])


def puebla(k, nombre, alt):
    g = np.random.default_rng(sum(map(ord, nombre)))

    def lugar(m0, m1):
        for _ in range(400):
            x, y = g.uniform(-52, 52), g.uniform(-60, 60)
            if m0 < fuera(x, y) < m1:
                return x, y, alt(x, y)
        return 45.0, 45.0, alt(45, 45)
    prado = nombre.startswith("puerta")
    if prado or nombre == "cumbre":
        for _ in range(150 if prado else 70):
            x, y, z = lugar(1.5, 40)
            pino(k, x, y, z, 5.0 + 4.0 * g.random())
        for _ in range(34 if prado else 10):
            x, y, z = lugar(0.5, 14)
            arbol(k, x, y, z, 4.6 + 2.2 * g.random(), "hoja" if g.random() < 0.7 else "hoja2")
        for _ in range(60):
            x, y, z = lugar(-1.5, 8)
            copa(k, 0.5 + 0.5 * g.random(), x, y, z + 0.2, "seto", 0.7, 2)
    for _ in range(80):
        x, y, z = lugar(-1.0, 30)
        roca(k, 0.5 + 1.4 * g.random() ** 2, x, y, z, "roca" if nombre != "garganta" else "roca_n", 0.8, n=3)
    # piedras chicas y mechones también dentro del campo: dan escala sin estorbar
    for _ in range(170):
        x, y = g.uniform(-37, 37), g.uniform(-37, 37)
        if fuera(x, y) < 0:
            roca(k, 0.10 + 0.16 * g.random(), x, y, alt(x, y), "roca", 0.6, n=1, cortes=5)
    if nombre == "puerta":
        for s in (-1, 1):
            with k.en(s * 17.0, -44.0, alt(s * 17.0, -44), 0, 1.5):
                torre(k, 2.2, 7.0, 0, 0, 0, ventanas=2)
        cerca(k, [(24, -8), (27, 4), (25, 16)], alt(25, 4), 1.2, 1.4)
        with k.en(-27, 27, alt(-27, 27), 20, 1.7):
            casa(k, 3.0, 2.4, 1.7, techo="paja", cal="cal2")
        carreta(k, 26, -26, alt(26, -26), 30)
        for x, y in ((-26, -9), (25, 27)):
            pozo(k, x, y, alt(x, y))
    elif nombre == "puerta_l":
        x0 = -39.0
        for s in (-1, 1):
            z = alt(x0, s * 14.0) - 0.4
            with k.en(x0, s * 15.0, z, 90):
                k.caja("sillar", 20.0, 2.6, 5.4)
                k.caja("sillar2", 20.2, 2.9, 0.4, z=2.5)
                k.caja("losa", 20.2, 3.0, 0.3, z=5.4)
            for q in (-1.2, 1.2):
                almenas(k, "sillar", (x0 + q, s * 5.6, z + 5.7), (x0 + q, s * 25.0, z + 5.7), 0.95, 0.95, 0.75, 0.5)
            with k.en(x0 + 0.3, s * 6.2, alt(x0, s * 6.2) - 0.3, 0, 1.55):
                torre(k, 1.9, 6.2, 0, 0, 0, ventanas=1)
            with k.en(x0 + 0.1, s * 25.0, alt(x0, s * 25.0) - 0.5, 0, 1.4):
                torre(k, 1.8, 5.6, 0, 0, 0, ventanas=1)
            bandera(k, x0 + 3.6, s * 4.4, alt(x0 + 3.6, s * 4.4), 5.0, 2.4, 1.5, "grana")
        z = alt(x0, 0) - 0.2
        with k.en(x0, 0, z, 90):
            k.caja("sillar", 8.6, 2.4, 1.9, z=4.0)
            k.caja("losa", 8.8, 2.8, 0.3, z=5.9)
        almenas(k, "sillar", (x0 + 1.1, -4.0, z + 6.2), (x0 + 1.1, 4.0, z + 6.2), 0.95, 0.95, 0.75, 0.5)
        with k.en(15, 26.5, alt(15, 26.5), 12, 1.7):
            casa(k, 3.0, 2.4, 1.7, techo="paja", cal="cal2")
        carreta(k, -15, 24.5, alt(-15, 24.5), 24)
        cerca(k, [(19, 23.5), (25, 22.6), (31, 24)], alt(25, 23), 1.2, 1.4)
        pozo(k, -24, 23.5, alt(-24, 23.5))
    elif nombre == "campamento":
        with k.en(29, 29, alt(29, 29) - 0.6, 24, 3.0):
            Mp.barco(k, 7.0, 0, 0, 0, 0, 16, 0.3, 2, True)
        with k.en(-30, 30, alt(-30, 30) - 0.4, -30, 2.2):
            Mp.barco(k, 5.4, 0, 0, 0, 0, 24, 0.45, 1, True)
        with k.en(30, -29, alt(30, -29), 60, 3.2):
            Mp.costillas(k, 0, 0, 0, 3.0, 1.0)
        for i in range(12):
            x, y, z = lugar(0.8, 7)
            tienda2(k, x, y, z, 3.4, 4.0, 2.6, "harapo", g.uniform(-40, 40))
        for i in range(16):
            x, y, z = lugar(-0.6, 3)
            with k.en(x, y, z, g.random() * 360, 2.0):
                Mp.fanal(k, 0, 0, 0, 1.2, 0.18)
        for x, y in ((-26, -25), (25, 8), (-23, 21), (22, -22)):
            Mp.ancla(k, x, y, alt(x, y), 2.4, g.random() * 360, -18)
        for i in range(60):
            x, y, z = lugar(-0.4, 5)
            k.palo("podrida", (x, y, z - 0.3), (x + g.uniform(-0.4, 0.4), y + g.uniform(-0.4, 0.4), z + 1.2 + g.random()), 0.13, 0.03, 6)
    elif nombre == "cumbre":
        for x, y, h in ((-27, 27, 9.0), (28, -27, 8.0), (27, 29, 6.5)):
            with k.en(x, y, alt(x, y), 0, 1.4):
                torre(k, 1.7, h, techo="cobre", ventanas=2)
        pozo(k, -25, 24, alt(-25, 24))
        for x, y in ((21.5, 16), (-21.5, 16), (21.5, -16), (-21.5, -16)):
            bandera(k, x, y, alt(x, y), 7.5, 4.2, 2.4, "azul")
    else:
        for i in range(90):
            x, y, z = lugar(1.0, 34)
            a = math.atan2(-y, -x)
            h = 6 + 12 * g.random()
            p = np.array([x, y, z - 1.0])
            k.palo("roca_n", p, p + [math.cos(a) * h * 0.35, math.sin(a) * h * 0.35, h], 1.0 + 0.9 * g.random(), 0.08, 7)
        for i in range(60):
            x, y, z = lugar(-1.0, 8)
            k.malla("nacar", esfera(2)[0] * (0.25 + 0.5 * g.random()) + [x, y, z + 0.1], esfera(2)[1])
        for x, y, r in ((29, 29, 50), (-30, 27, -40), (28, -30, 120)):
            with k.en(x, y, alt(x, y), r, 3.4):
                Mp.costillas(k, 0, 0, 0, 3.0, 1.0, 0, "nacar")
        for i in range(14):
            x, y, z = lugar(-0.5, 4)
            llama(k, x, y, z + 0.4, 0.7, True)


def main(nombre, sal, px, tmp, muestras):
    reset()
    limpia_materiales()
    alt = suelo(nombre)
    k = Kit(sum(map(ord, nombre)))
    puebla(k, nombre, alt)
    k.objetos(nombre)
    k.luces(240)
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("c")
    cd.type, cd.ortho_scale, cd.clip_end = "ORTHO", LADO, 500
    co = bpy.data.objects.new("c", cd)
    e = math.radians(EL)
    co.location = np.array([0, -math.cos(e), math.sin(e)]) * 180
    co.rotation_euler = (math.radians(90 - EL), 0, 0)
    sc.collection.objects.link(co)
    sc.camera = co
    # el juego estira la imagen a LADO × LADO pasos con el avance acortado, así que se retrata a esa proporción
    sc.render.resolution_x, sc.render.resolution_y = px, int(round(px * math.sin(e)))
    sol()
    if nombre in ("campamento", "garganta"):
        for o in bpy.data.objects:
            if o.type == "LIGHT" and o.data.type == "SUN":
                o.data.energy, o.data.color = 4.3 if nombre == "campamento" else 2.5, (0.80, 0.94, 1.0)
    ajusta(muestras)
    im = dispara(os.path.join(tmp, nombre + ".png")).convert("RGB")
    im.save(os.path.join(sal, nombre + ".webp"), quality=78, method=6)
    im.save(os.path.join(sal, nombre + ".png"))
    print(nombre, im.size, flush=True)


if __name__ == "__main__":
    tmp = os.environ.get("ARTE_TMP", "/tmp/arte")
    os.makedirs(tmp, exist_ok=True)
    os.makedirs(sys.argv[2], exist_ok=True)
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 2048, tmp, int(os.environ.get("MUESTRAS", 32)))
