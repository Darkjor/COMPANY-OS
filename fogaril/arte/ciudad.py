"""La ciudad: risco con terrazas y los 13 edificios en sus tres aspectos. Una sola cámara para todo, así cada
edificio encaja en su lugar.

python ciudad.py base salida [px]            el risco vacío
python ciudad.py edificio:nivel salida [px]  un edificio recortado, con su sombra
python ciudad.py sombras salida casas:1,…    repasa la orilla de la sombra de los que ya están dibujados
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image

import kit
from kit import *  # noqa: F403
from taller import quiet, reset, tiras

EL = 42.0
SE, CE = math.sin(math.radians(EL)), math.cos(math.radians(EL))
ANCHO, ALTO = 60.0, 75.0       # unidades de pantalla que cubre la escena
CY = 4.0                       # centro vertical en pantalla
PX = 2048

# edificio: x, y, z del suelo, radio del solar
LUGAR = {
    "fortaleza": (0.0, 21.0, 7.0, 9.0), "nido": (18.5, 17.5, 8.0, 7.2), "academia": (-17.0, 18.0, 6.0, 6.0),
    "mina": (-24.0, 5.0, 3.6, 4.6), "almacen": (-9.5, 5.5, 3.6, 4.6), "cuartel": (6.5, 4.5, 3.6, 6.4), "cantera": (22.0, 2.5, 3.0, 5.4),
    "casas": (-14.0, -7.0, 1.8, 6.4), "enfermeria": (0.5, -8.0, 1.8, 4.8), "atalaya": (21.5, -11.0, 1.8, 4.2),
    "aserradero": (-19.5, -20.0, 0.6, 5.4), "granja": (12.0, -19.0, 0.6, 7.0), "muralla": (0.0, -29.5, 0.0, 5.0),
}
CAMINOS = [
    [(0, -36), (0, -29), (0.5, -21), (-5, -15.5), (-6.5, -8), (-3.2, -1.5), (-1.8, 4), (-1.2, 11.5)],
    [(0.5, -21), (5, -18)], [(0.5, -21), (-8, -21.5), (-14.5, -20.5)], [(-6.5, -8), (-9.5, -8.5)], [(-3.2, -1.5), (0.5, -4.6)],
    [(-1.8, 4), (2.5, 2)], [(-1.8, 3.4), (-6, 3)], [(-9.5, 1.5), (-15, 3), (-20, 3.6)], [(9, -2), (13, -5.5), (18, -9.5)], [(-3.2, -1.5), (4, -3), (9, -2.4), (17, 0.2)],
    [(-1.2, 11.5), (-8, 13.6), (-13, 15.2)], [(-1.2, 11.5), (7, 12.2), (13, 13.8)],
]


PICOS = [(-26.5, 27.0, 13.0, 7.0), (-20.0, 31.5, 9.0, 5.5), (28.0, 28.0, 14.0, 7.5), (22.0, 32.5, 9.5, 5.5), (-30.5, 18.0, 7.5, 5.0), (31.0, 13.0, 7.0, 5.0), (-9.5, 33.5, 4.5, 4.5), (10.5, 34.0, 5.0, 4.5)]


def _celdas(X, Y, t):
    """Celda de Voronoi (panal movido) de cada punto: centro y un número al azar por celda."""
    X, Y = np.asarray(X, float) / t, np.asarray(Y, float) / t
    I, J = np.floor(X).astype(np.int64), np.floor(Y).astype(np.int64)
    best = np.full(X.shape, 1e9)
    cx, cy, cr = np.zeros(X.shape), np.zeros(X.shape), np.zeros(X.shape)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i, j = I + a, J + b
            x = i + 0.5 + 0.5 * (j % 2) * 0.9 + 0.55 * (kit._h(i, j, i * 0 + 3) - 0.5)
            y = j + 0.5 + 0.55 * (kit._h(i, j, i * 0 + 9) - 0.5)
            d = (X - x) ** 2 + (Y - y) ** 2
            m = d < best
            best = np.where(m, d, best)
            cx, cy, cr = np.where(m, x, cx), np.where(m, y, cy), np.where(m, kit._h(i, j, i * 0 + 21), cr)
    return cx * t, cy * t, cr


def _suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _seg(P, a, b):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - a - t[:, None] * d, axis=1), t


def altura(X, Y):
    """Altura del terreno, con lo que hace falta para pintarlo: camino, roca y borde."""
    P = np.column_stack([X, Y])
    N = np.column_stack([X * 0.11, Y * 0.11, np.zeros_like(X)])
    w = fbm(N, 4)
    w2 = fbm(N * 3.1 + 5, 4)
    # terrazas: cada franja sube hacia el fondo, con bordes quebrados
    yy = Y + 2.6 * w + 0.9 * w2 - 0.012 * X * X * np.sign(8 - Y) * 0.35
    # los escalones son del mismo basalto: columnas pequeñas que dejan el filo dentado
    cx, cy, cr = _celdas(X, Y, 0.62)
    yc = cy + (yy - Y) + 0.9 * (cr - 0.5)
    esc = [(0.6, -26.1), (1.2, -13.9), (1.8, -1.0), (2.8, 11.4), (1.0, 14.1)]
    z, filo = 0.0, 0.0
    for h, y0 in esc:
        z = z + h * _suave(yc, y0 - 0.55, y0 + 0.55)
        filo = np.maximum(filo, 1 - _suave(np.abs(yc - y0), 0.35, 1.0))
    # solares planos
    for n, (x, y, h, r) in LUGAR.items():
        if n == "muralla":
            continue
        d = np.hypot(X - x, (Y - y) * 1.05) + 0.5 * w2
        k = 1 - _suave(d, r * 0.92, r * 1.16)
        z = z * (1 - k) + h * k
    cam = np.full(len(X), 99.0)
    for L in CAMINOS:
        for a, b in zip(L, L[1:]):
            d, _ = _seg(P, a, b)
            cam = np.minimum(cam, d)
    camino = 1 - _suave(cam + 0.35 * w2, 0.75, 1.35)
    z = z + (0.22 * w2 + 0.35 * w) * (1 - camino * 0.8) * 0.35
    # contorno del risco
    ang = np.arctan2(Y, X)
    q = np.column_stack([np.cos(ang) * 1.7, np.sin(ang) * 1.7, np.zeros_like(ang)])
    borde = 1 + 0.13 * fbm(q + 3, 4) + 0.035 * fbm(q * 5, 3)
    cz = _celdas(X, Y, 1.05)
    Xc, Yc = cz[0], cz[1]

    def borde_e(x, y):
        R = np.sqrt((x / 28.6) ** 2 + ((y + 0.5) / 32.0) ** 2)
        sq = np.maximum(np.abs(x) / 29.5, np.abs(y + 0.5) / 34.0)
        pta = np.maximum(0, 1 - np.abs(x) / 6.5) * _suave(-y, 24, 30)
        return (0.62 * R + 0.38 * sq) / borde - 0.13 * pta
    e = borde_e(X, Y)
    ec = borde_e(Xc, Yc)
    # el risco es de basalto: columnas que se rompen a distinta altura
    f = _suave(e, 0.965, 1.0)
    fc = np.maximum(0, ec - 0.985)
    rot = cz[2]
    col = 78 * fc ** 0.92 * (0.55 + 0.9 * rot) + 3.2 * (fc > 0) * rot
    grande = 6.0 * _suave(ec, 1.0, 1.10) * (0.5 + 0.5 * cresta(np.column_stack([Xc * 0.09, Yc * 0.09, np.zeros_like(X)]), 4))
    z = z - np.where(fc > 0, np.minimum(col + grande, 34), 0) - 0.5 * f
    # agujas de roca al fondo, a los lados de la fortaleza
    for (px, py, ph, pr) in PICOS:
        d = np.hypot(Xc - px, (Yc - py) * 1.15) + 0.9 * rot + 0.5 * w2
        z = np.maximum(z, np.where(d < pr, 5.0 + ph * np.maximum(0, 1 - d / pr) ** 0.85 + 0.9 * rot, -99))
        # faldas: las columnas se van quebrando hacia la Bruma en vez de cortarse a plomo
        z = np.maximum(z, np.where((d >= pr) & (d < pr + 5.5), 5.0 - 27 * (np.maximum(0, d - pr) / 5.5) ** 0.8 * (0.60 + 0.80 * rot) + 0.9 * rot, -99))
    return z, camino, np.maximum(f, filo * (1 - camino) * 0.99), e, w, w2


def suelo_mat(frio=False):
    m, q = kit._base("suelo")
    at = lambda n: q.n("ShaderNodeAttribute", attribute_name=n).outputs["Fac"]
    nz = q.n("ShaderNodeSeparateXYZ")
    q.pon(q.Nm, nz.inputs[0])
    n1, n2, n3 = q.ruido(q.P, 0.22, 6, 0.6), q.ruido(q.P, 1.3, 6, 0.62), q.ruido(q.P, 6.0, 5, 0.7)
    hierba = q.mez(q.rampa(n1, (0.30, 0.0), (0.68, 1.0)), hexc("#5b6b34"), hexc("#7b7f42"))
    hierba = q.mez(q.rampa(n2, (0.35, 0.0), (0.70, 1.0)), q.mez(1.0, hierba, (0.50, 0.56, 0.42), "MULTIPLY"), hierba)
    hierba = q.mez(q.rampa(n3, (0.40, 0.0), (0.66, 1.0)), q.mez(1.0, hierba, (0.58, 0.60, 0.50), "MULTIPLY"), hierba)
    tierra = q.mez(q.rampa(n2, (0.3, 0.0), (0.7, 1.0)), hexc("#80694c"), hexc("#a08a68"))
    v = q.n("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
    q.pon(q.P, v.inputs["Vector"])
    v.inputs["Scale"].default_value = 2.3
    losa = q.rampa(v.outputs[0], (0.02, 0.0), (0.10, 1.0))
    tierra = q.mez(q.mat("MULTIPLY", q.rampa(n1, (0.40, 0.0), (0.60, 1.0)), 0.7), tierra, q.mez(losa, hexc("#4d4238"), hexc("#9b8f80")))
    roca_ = q.mez(q.rampa(q.ruido(q.esc(q.P, (1, 1, 1.9)), 0.55, 8, 0.62), (0.30, 0.0), (0.70, 1.0)), hexc("#3f3a41"), hexc("#7a7072"))
    roca_ = q.mez(q.rampa(n3, (0.35, 0.0), (0.68, 1.0)), q.mez(1.0, roca_, (0.55, 0.52, 0.55), "MULTIPLY"), roca_)
    # la roca asoma donde el suelo se empina, y en el borde
    pend = q.mat("ADD", q.rampa(nz.outputs[2], (0.72, 1.0), (0.90, 0.0)), q.mat("MULTIPLY", q.mat("SUBTRACT", n2, 0.5), 0.9))
    fr = q.rampa(q.mat("MAXIMUM", pend, at("borde")), (0.42, 0.0), (0.60, 1.0))
    fc = q.rampa(q.mat("ADD", at("camino"), q.mat("MULTIPLY", q.mat("SUBTRACT", n2, 0.5), 0.8)), (0.40, 0.0), (0.62, 1.0))
    fs = q.rampa(q.mat("ADD", at("solar"), q.mat("MULTIPLY", q.mat("SUBTRACT", n2, 0.5), 1.0)), (0.45, 0.0), (0.72, 1.0))
    if frio:
        # tierra anegada: limo oscuro, verdín y sal
        hierba = q.mez(q.rampa(n1, (0.30, 0.0), (0.68, 1.0)), hexc("#36473d"), hexc("#66755c"))
        hierba = q.mez(q.rampa(n3, (0.40, 0.0), (0.66, 1.0)), q.mez(1.0, hierba, (0.5, 0.55, 0.55), "MULTIPLY"), hierba)
        tierra = q.mez(q.rampa(n2, (0.3, 0.0), (0.7, 1.0)), hexc("#46413a"), hexc("#7d7566"))
        roca_ = q.mez(1.0, roca_, (0.62, 0.74, 0.74), "MULTIPLY")
    col = q.mez(q.mat("MULTIPLY", fs, 0.75), hierba, tierra)
    col = q.mez(fc, col, tierra)
    col = q.mez(fr, col, roca_)
    # hacia abajo se enfría y se oscurece: ahí empieza la Bruma
    z = q.n("ShaderNodeSeparateXYZ")
    q.pon(q.P, z.inputs[0])
    hondo = q.rampa(q.mat("DIVIDE", q.mat("ADD", z.outputs[2], 26.0), 30.0), (0.0, 1.0), (0.85, 0.0))
    col = q.mez(q.mat("MULTIPLY", hondo, 0.65), col, hexc("#6d6a86"))
    alt = q.mat("ADD", q.mat("MULTIPLY", n3, 0.5), q.mat("ADD", q.mat("MULTIPLY", n2, 0.7), q.mat("MULTIPLY", q.mat("MULTIPLY", losa, fc), 0.35)))
    kit._fin(q, col, 0.95, alt, 0.75, 0.10, 0.0)
    return m


def terreno(paso=0.16):
    xs = np.arange(-41, 41 + paso, paso)
    ys = np.arange(-50, 42 + paso, paso)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    x, y = X.ravel(), Y.ravel()
    z, cam, bor, e, w, w2 = altura(x, y)
    V = np.column_stack([x, y, z]).astype(F)
    nx, ny = len(xs), len(ys)
    i, j = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), indexing="ij")
    a = (i * ny + j).ravel()
    ok = (z[a] > -33.5) | (z[a + 1] > -33.5) | (z[a + ny] > -33.5)
    a = a[ok]
    T = np.concatenate([np.column_stack([a, a + ny, a + 1]), np.column_stack([a + 1, a + ny, a + ny + 1])]).astype(np.int32)
    me = bpy.data.meshes.new("suelo")
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.ravel())
    me.loops.add(len(T) * 3)
    me.loops.foreach_set("vertex_index", T.ravel())
    me.polygons.add(len(T))
    me.polygons.foreach_set("loop_start", np.arange(0, len(T) * 3, 3, dtype=np.int32))
    alto_ = np.ptp(z[T], axis=1)
    me.polygons.foreach_set("use_smooth", alto_ < 0.5)
    me.update(calc_edges=True)
    sol = np.zeros(len(V))
    for n, (sx, sy, h, r) in LUGAR.items():
        if n != "muralla":
            sol = np.maximum(sol, 1 - _suave(np.hypot(x - sx, y - sy), r * 0.45, r * 0.95))
    for n, v in (("camino", cam), ("borde", np.maximum(_suave(e, 0.955, 0.985), bor)), ("solar", sol)):
        at = me.attributes.new(n, "FLOAT", "POINT")
        at.data.foreach_set("value", v.astype(F))
    ob = bpy.data.objects.new("suelo", me)
    me.materials.append(suelo_mat())
    bpy.context.scene.collection.objects.link(ob)
    return ob


def z_en(x, y):
    return float(altura(np.array([float(x)]), np.array([float(y)]))[0][0])


def adornos():
    """Árboles, matas y piedras que no estorban a ningún solar ni camino."""
    k = Kit(7)
    g = np.random.default_rng(11)
    puestos = []

    def libre(x, y, r):
        for n, (sx, sy, h, sr) in LUGAR.items():
            if n != "muralla" and math.hypot(x - sx, y - sy) < sr * 0.98 + r:
                return False
        if y < -26.0:
            return False
        P = np.array([[x, y]])
        for L in CAMINOS:
            for a, b in zip(L, L[1:]):
                if _seg(P, a, b)[0][0] < 1.15 + r:
                    return False
        return all(math.hypot(x - a, y - b) > (r + c) * 0.9 for a, b, c in puestos)
    for tipo, n, r in (("pino", 95, 0.8), ("arbol", 30, 1.0), ("seto", 70, 0.4), ("piedra", 90, 0.35)):
        for _ in range(n * 14):
            if n <= 0:
                break
            x, y = g.uniform(-28, 28), g.uniform(-27, 31)
            if not libre(x, y, r):
                continue
            z, _, bor, e, *_ = altura(np.array([x]), np.array([y]))
            if e[0] > (0.985 if tipo == "pino" else 0.95):
                continue
            if tipo == "pino" and not (y > 9 or abs(x) > 17) and g.random() < 0.8:
                continue
            z = float(z[0])
            n -= 1
            puestos.append((x, y, r))
            if tipo == "pino":
                pino(k, x, y, z, 2.6 + 2.0 * g.random())
            elif tipo == "arbol":
                arbol(k, x, y, z, 2.5 + 1.3 * g.random(), "hoja" if g.random() < 0.7 else "hoja2")
            elif tipo == "seto":
                copa(k, 0.32 + 0.25 * g.random(), x, y, z + 0.12, "seto", 0.7, 2)
            else:
                roca(k, 0.25 + 0.45 * g.random() ** 2, x, y, z + 0.05, "roca", 0.7, n=2)
    # rocas grandes al filo del risco
    for a in np.linspace(0, 2 * math.pi, 46):
        x, y = 28.6 * math.cos(a) * (0.96 + 0.06 * g.random()), 32 * math.sin(a) * (0.96 + 0.05 * g.random()) - 0.5
        if y < -20 or any(math.hypot(x - a, y - b) < r + 1.6 for n, (a, b, h, r) in LUGAR.items() if n != "muralla"):
            continue
        roca(k, 0.9 + 1.5 * g.random(), x, y, z_en(x, y) + 0.1, "roca", 0.9, n=3)
    k.objetos("adorno")


def camara_ciudad(px=PX):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("c")
    cd.type = "ORTHO"
    cd.ortho_scale = ALTO
    cd.sensor_fit = "VERTICAL"
    cd.clip_end = 400
    co = bpy.data.objects.new("c", cd)
    e = math.radians(EL)
    d = np.array([0, -math.cos(e), math.sin(e)])
    up = np.array([0, math.sin(e), math.cos(e)])
    co.location = up * CY + d * 120
    co.rotation_euler = (math.radians(90 - EL), 0, 0)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = px, int(px * ALTO / ANCHO)
    sc.render.film_transparent = True
    return co


def a_px(x, y, z, px=PX):
    s = px / ANCHO
    return (x + ANCHO / 2) * s, (ALTO / 2 - (y * SE + z * CE - CY)) * s


def sol(noche=False):
    from mathutils import Vector
    d = bpy.data.lights.new("sol", "SUN")
    d.energy, d.angle, d.color = 4.9, math.radians(2.2), (1.0, 0.86, 0.68)
    o = bpy.data.objects.new("sol", d)
    o.rotation_euler = Vector((0.62, 0.50, -0.72)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    from taller import dome
    dome([(0, (0.30, 0.27, 0.36)), (0.48, (0.50, 0.46, 0.58)), (0.60, (0.66, 0.64, 0.78)), (1, (0.52, 0.60, 0.86))], 0.95)


def ajusta(muestras):
    sc = bpy.context.scene
    sc.cycles.samples = muestras
    sc.cycles.max_bounces = 5
    sc.view_settings.look = "AgX - Punchy"
    sc.view_settings.exposure = 0.95
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    return sc


def dispara(ruta, franjas=1):
    sc = bpy.context.scene
    if franjas > 1:
        tiras(ruta, franjas)
        return Image.open(ruta).convert("RGBA")
    sc.render.filepath = ruta
    with quiet():
        bpy.ops.render.render(write_still=True)
    return Image.open(ruta).convert("RGBA")


def main_base(sal, px, tmp, muestras=48):
    reset()
    limpia_materiales()
    terreno(0.16 if px > 1200 else 0.24)
    adornos()
    camara_ciudad(px)
    sol()
    ajusta(muestras)
    im = dispara(os.path.join(tmp, "base.png"), 20 if px > 1200 else 1)
    A = np.asarray(im).astype(F)
    # el risco se deshace en la Bruma hacia abajo y a los lados
    H, W = A.shape[:2]
    Y, X = np.mgrid[0:H, 0:W].astype(F)
    n = fbm(np.column_stack([X.ravel() / W * 7, Y.ravel() / W * 7, np.zeros(H * W)]), 4).reshape(H, W)
    yy = Y / H + 0.035 * n + 0.10 * (np.abs(X / W - 0.5) * 2) ** 2.2
    al = 1 - _suave(yy, 0.845, 0.985)
    lat = np.minimum(X, W - X) / W
    al *= _suave(lat, 0.0, 0.03)
    A[..., 3] *= al
    im = Image.fromarray(A.clip(0, 255).astype(np.uint8))
    im.save(os.path.join(sal, "base.png"))
    return im


def cerco(nivel=0.905):
    """Puntos de la muralla: siguen el filo del risco por el frente, sobre suelo firme. Relativos a su lugar."""
    lx, ly = LUGAR["muralla"][:2]
    out = []
    for a in (-160, -146, -131, -117, -105, -96.2):
        t = math.radians(a)
        rr = np.linspace(10, 40, 700)
        e = altura(rr * math.cos(t), rr * math.sin(t))[3]
        i = int(np.argmax(e > nivel)) if (e > nivel).any() else len(rr) - 1
        out.append((rr[i] * math.cos(t), rr[i] * math.sin(t)))
    for a in (-83.8, -75, -63, -49, -34, -20):
        t = math.radians(a)
        rr = np.linspace(10, 40, 700)
        e = altura(rr * math.cos(t), rr * math.sin(t))[3]
        i = int(np.argmax(e > nivel)) if (e > nivel).any() else len(rr) - 1
        out.append((rr[i] * math.cos(t), rr[i] * math.sin(t)))
    y0 = min(out[5][1], out[6][1])
    out[5], out[6] = (-2.6, y0), (2.6, y0)
    return [(x - lx, y - ly) for x, y in out]


def suelo_liso(x0, x1, y0, y1, paso=0.2):
    """Solo el pedazo de terreno que hace falta para recibir sombras."""
    xs, ys = np.arange(x0, x1, paso), np.arange(y0, y1, paso)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    x, y = X.ravel(), Y.ravel()
    z, _, _, e, *_ = altura(x, y)
    V = np.column_stack([x, y, z]).astype(F)
    nx, ny = len(xs), len(ys)
    i, j = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), indexing="ij")
    a = (i * ny + j).ravel()
    lim = np.max([np.abs(z[a] - z[a + 1]), np.abs(z[a] - z[a + ny]), np.abs(z[a] - z[a + ny + 1])], axis=0)
    a = a[(lim < 0.42) & (e[a] < 0.955)]
    T = np.concatenate([np.column_stack([a, a + ny, a + 1]), np.column_stack([a + 1, a + ny, a + ny + 1])]).astype(np.int32)
    ob = kit._malla("suelo", V, T.ravel(), np.full(len(T), 3, np.int32), V[T.ravel(), :2], "tierra", True)
    ob.is_shadow_catcher = True
    ob.visible_shadow = False
    return ob


def limpia_sombra(im, obra, borde=26):
    """La sombra suave y lejana estorba: se quita la penumbra floja y se desvanece hacia la orilla del recorte."""
    A = np.asarray(im).astype(F)
    a = A[..., 3] / 255
    solo = obra < 0.02
    b = np.where(solo, np.clip((a - 0.16) / 0.84, 0, 1) * 0.92, a)
    H, W = a.shape
    Y, X = np.mgrid[0:H, 0:W]
    d = np.minimum(np.minimum(X, W - 1 - X), np.minimum(Y, H - 1 - Y)) / borde
    b = np.where(solo, b * np.clip(d, 0, 1), b)
    A[..., 3] = b * 255
    return Image.fromarray(A.clip(0, 255).astype(np.uint8))


def orilla_sombra(im, obra, suelo, px, lejos=0.0):
    """La sombra se corta donde se acaba el pedazo de terreno que la recibe y deja escalones: ahí se desvanece.
    También se van las manchas sueltas que el terreno se hace a sí mismo. La obra no se toca.
    lejos: hasta dónde llega la sombra alrededor de la obra (la muralla corre junto al precipicio y la suya va pegada)."""
    from scipy import ndimage as nd
    A = np.asarray(im).astype(F)
    a = A[..., 3] / 255
    solo = obra < 0.02
    fuera = (suelo < 0.5) & solo
    f = _suave(nd.distance_transform_edt(~fuera), 0.0, px * 0.008)
    s = np.where(solo, a, 0) * f
    if lejos:
        s *= 1 - _suave(nd.distance_transform_edt(solo), lejos * 0.28, lejos)
    # manchas que no tocan la obra
    n, k = nd.label((s > 0.05) | (obra > 0.3))
    toca = np.zeros(k + 1, bool)
    toca[np.unique(n[nd.binary_dilation(obra > 0.3, iterations=3)])] = True
    s = np.where(toca[n], s, 0)
    # se suaviza sin contar la obra, para que no quede un filo claro alrededor
    g = px * 0.0007
    s = nd.gaussian_filter(s, g) / np.maximum(nd.gaussian_filter(solo.astype(F), g), 0.05)
    A[..., 3] = np.where(solo, s, a) * 255
    A[solo, :3] = (18, 12, 24)
    return Image.fromarray(A.clip(0, 255).astype(np.uint8))


def recorta(im, m=3):
    b = im.getchannel("A").point(lambda v: 255 if v > 5 else 0).getbbox()
    return (max(0, b[0] - m), max(0, b[1] - m), min(im.width, b[2] + m), min(im.height, b[3] + m))


def arma(b, t):
    """Monta un edificio en su lugar, con el terreno que recibe su sombra."""
    import edificios as Ed
    x, y, z, r = LUGAR[b if b != "andamio" else "cuartel"]
    reset()
    limpia_materiales()
    k = Kit(sum(map(ord, b)) + t)
    if b == "muralla":
        with k.en(x, y, 0):
            Ed.muralla(k, t, cerco(), lambda a, c: z_en(a + x, c + y))
        caja = (-31, 31, -38, -8)
    else:
        if b == "andamio":
            x = y = z = 0.0
        with k.en(x, y, z):
            (Ed.andamio if b == "andamio" else Ed.EDIFICIOS[b])(k, 4.0 if b == "andamio" else t)
        caja = (x - r * 1.0, x + r * 1.9, y - r * 1.05, y + r * 1.7)
    obs = k.objetos(b)
    if b != "andamio":
        piso = suelo_liso(*caja)
    else:
        piso = kit._malla("suelo", np.array([(-12, -12, 0), (12, -12, 0), (12, 12, 0), (-12, 12, 0)], F), np.arange(4, dtype=np.int32), np.array([4], np.int32), np.zeros((4, 2), F), "tierra", False)
        piso.is_shadow_catcher = True
    return k, obs, piso, (x, y, z)


def encuadra(sc, obs, px):
    """Solo se dibuja el pedazo que ocupa la obra."""
    P = np.vstack([np.array([v.co[:] for v in o.data.vertices][:: max(1, len(o.data.vertices) // 6000)]) for o in obs])
    H = px * ALTO / ANCHO
    u, v = a_px(P[:, 0], P[:, 1], P[:, 2], px)
    m = px * 0.035
    sc.render.use_border = True
    sc.render.border_min_x, sc.render.border_max_x = max(0, (u.min() - m) / px), min(1, (u.max() + m * 1.6) / px)
    sc.render.border_min_y, sc.render.border_max_y = max(0, 1 - (v.max() + m) / H), min(1, 1 - (v.min() - m) / H)


def mascaras(obs, piso, ruta):
    """Dos pasadas rápidas sin color: qué tapa la obra (lo que el terreno no esconde) y hasta dónde llega el suelo."""
    cy = bpy.context.scene.cycles
    antes = cy.samples, cy.use_denoising, cy.max_bounces
    cy.samples, cy.use_denoising, cy.max_bounces = 6, False, 0
    piso.is_shadow_catcher, piso.is_holdout = False, True
    obra = np.asarray(dispara(ruta).getchannel("A")).astype(F) / 255
    piso.is_holdout = False
    for o in obs:
        o.hide_render = True
    suelo = np.asarray(dispara(ruta).getchannel("A")).astype(F) / 255
    for o in obs:
        o.hide_render = False
    piso.is_shadow_catcher = True
    cy.samples, cy.use_denoising, cy.max_bounces = antes
    return obra, suelo


def main_edificio(que, sal, px, tmp, muestras=40):
    """Un edificio con su sombra, recortado; apunta en el .json dónde va dentro de la escena."""
    b, t = que.split(":")
    t = int(t)
    k, obs, piso, (x, y, z) = arma(b, t)
    k.luces()
    camara_ciudad(px)
    sol()
    sc = ajusta(muestras)
    encuadra(sc, obs, px)
    nom = f"{b}{t}" if b != "andamio" else "andamio"
    im = dispara(os.path.join(tmp, f"{b}{t}.png"))
    obra, suelo = mascaras(obs, piso, os.path.join(tmp, f"{b}{t}.m.png"))
    bx = recorta(im, 0)
    lim_ = limpia_sombra(im.crop(bx), obra[bx[1]:bx[3], bx[0]:bx[2]], px * 0.02)
    im.paste(Image.new("RGBA", im.size, (0, 0, 0, 0)))
    im.paste(lim_, bx[:2])
    im = orilla_sombra(im, obra, suelo, px, px * 0.03 if b == "muralla" else 0)
    bx = recorta(im)
    im = im.crop(bx)
    im.save(os.path.join(sal, nom + ".png"))
    ox, oy = a_px(x, y, z, px)
    fu = [[round(float(c), 1) for c in a_px(q[0], q[1], q[2], px)] + [round(q[3] * px / ANCHO, 1), q[4]] for q in k.fuegos]
    fu = [[round(a - bx[0], 1), round(c - bx[1], 1), r_, f_] for a, c, r_, f_ in fu]
    json.dump(dict(x=bx[0], y=bx[1], w=im.width, h=im.height, ox=round(ox - bx[0], 1), oy=round(oy - bx[1], 1), px=px, fuego=fu, limpia=1), open(os.path.join(sal, nom + ".json"), "w"))
    print(nom, im.size, flush=True)
    return im


def main_sombras(que, sal, tmp):
    """Repasa la sombra de un edificio ya dibujado sin volver a dibujarlo: basta montar la escena para saber qué es obra y qué es suelo."""
    b, t = que.split(":")
    nom = f"{b}{t}" if b != "andamio" else "andamio"
    j = json.load(open(os.path.join(sal, nom + ".json")))
    if j.get("limpia"):
        return
    px = j["px"]
    _, obs, piso, _ = arma(b, int(t))
    camara_ciudad(px)
    encuadra(ajusta(1), obs, px)
    obra, suelo = mascaras(obs, piso, os.path.join(tmp, f"{b}{t}.m.png"))
    im = Image.new("RGBA", (px, int(px * ALTO / ANCHO)), (0, 0, 0, 0))
    im.paste(Image.open(os.path.join(sal, nom + ".png")).convert("RGBA"), (j["x"], j["y"]))
    im = orilla_sombra(im, obra, suelo, px, px * 0.03 if b == "muralla" else 0)
    bx = recorta(im)
    im.crop(bx).save(os.path.join(sal, nom + ".png"))
    dx, dy = bx[0] - j["x"], bx[1] - j["y"]
    j.update(x=bx[0], y=bx[1], w=bx[2] - bx[0], h=bx[3] - bx[1], ox=round(j["ox"] - dx, 1), oy=round(j["oy"] - dy, 1), limpia=1)
    j["fuego"] = [[round(q[0] - dx, 1), round(q[1] - dy, 1), *q[2:]] for q in j["fuego"]]
    json.dump(j, open(os.path.join(sal, nom + ".json"), "w"))
    print("sombra", nom, flush=True)


if __name__ == "__main__":
    que, sal = sys.argv[1], sys.argv[2]
    px = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3].isdigit() else PX
    tmp = os.environ.get("ARTE_TMP", "/tmp/arte")
    os.makedirs(tmp, exist_ok=True)
    os.makedirs(sal, exist_ok=True)
    mu = int(os.environ.get("MUESTRAS", 48))
    if que == "base":
        main_base(sal, px, tmp, mu)
    elif que == "sombras":
        for q in sys.argv[3].split(","):
            main_sombras(q, sal, tmp)
    else:
        for q in que.split(","):
            main_edificio(q, sal, px, tmp, mu)
