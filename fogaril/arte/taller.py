"""Taller: convierte las esculturas en retratos (Cycles) y en modelos ligeros con la pintura horneada.

Se corre con Blender como módulo de Python (pip install bpy==4.5.9, Python 3.11). El juego no lo necesita: usa los
archivos ya generados en public/arte.
"""
import json
import math
import os
import struct
import sys
import time

import bpy
import numpy as np
from PIL import Image

from sdf import Prim, _poly2, hexc, rot

F = np.float32
TMP = os.environ.get("ARTE_TMP", "/tmp/arte")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "arte")
os.makedirs(TMP, exist_ok=True)


class quiet:
    """Blender escribe mucho en la salida estándar; esto lo calla."""

    def __enter__(s):
        sys.stdout.flush()
        s.o = os.dup(1)
        n = os.open(os.devnull, os.O_WRONLY)
        os.dup2(n, 1)
        os.close(n)

    def __exit__(s, *a):
        sys.stdout.flush()
        os.dup2(s.o, 1)
        os.close(s.o)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.device = "CPU"
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.max_bounces = 6
    c.diffuse_bounces = 3
    c.glossy_bounces = 3
    c.transparent_max_bounces = 8
    c.caustics_reflective = c.caustics_refractive = False
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.35
    sc.render.use_persistent_data = True
    if os.environ.get("HILOS"):
        sc.render.threads_mode = "FIXED"
        sc.render.threads = int(os.environ["HILOS"])
    _mats.clear()
    return sc


# ---------------------------------------------------------------- materiales
_mats = {}


def material(kind):
    if kind not in _mats:
        from materiales import crea
        _mats[kind] = crea(kind)
    return _mats[kind]


def to_obj(name, v, f, col, glow, kind, smooth=True):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", np.asarray(v, F).ravel())
    me.loops.add(len(f) * 3)
    me.loops.foreach_set("vertex_index", np.asarray(f, np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, len(f) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.full(len(f), smooth))
    me.update(calc_edges=True)
    a = me.attributes.new("Col", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.column_stack([col, np.ones(len(v), F)]).astype(F).ravel())
    a = me.attributes.new("Glow", "FLOAT", "POINT")
    a.data.foreach_set("value", np.asarray(glow, F))
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(material(kind))
    bpy.context.scene.collection.objects.link(o)
    return o


def sculpt(fig, pose=None, h=0.012):
    """Lista de (pieza, objeto, v, f)."""
    out = []
    for p in fig.parts:
        if p.ver and not p.ver(pose):
            continue
        v, f = p.mesh(pose, h)
        col, glow, *_ = p.paint(v, pose)
        out.append((p, to_obj(f"{fig.name}.{p.name}", v, f, col, glow, p.mat), v, f))
    return out


# ---------------------------------------------------------------- luz y cámara
def area(loc, target, size, power, color):
    d = bpy.data.lights.new("l", "AREA")
    d.energy, d.size, d.color = power, size, color
    o = bpy.data.objects.new("l", d)
    o.location = loc
    from mathutils import Vector
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def dome(stops, power=1.0):
    """Cielo por altura: lista de (posición 0..1 de abajo a arriba, color)."""
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    tc = N.new("ShaderNodeTexCoord")
    sp = N.new("ShaderNodeSeparateXYZ")
    L.new(tc.outputs["Generated"], sp.inputs[0])
    mr = N.new("ShaderNodeMapRange")
    mr.inputs[1].default_value, mr.inputs[2].default_value = -1, 1
    L.new(sp.outputs["Z"], mr.inputs[0])
    cr = N.new("ShaderNodeValToRGB")
    e = cr.color_ramp.elements
    while len(e) > 1:
        e.remove(e[0])
    e[0].position, e[0].color = stops[0][0], (*stops[0][1], 1)
    for p, c in stops[1:]:
        k = e.new(p)
        k.color = (*c, 1)
    L.new(mr.outputs[0], cr.inputs[0])
    bg = N["Background"]
    L.new(cr.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = power


def bounds(objs):
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for o in objs:
        n = len(o.data.vertices)
        a = np.empty(n * 3, F)
        o.data.vertices.foreach_get("co", a)
        a = a.reshape(-1, 3)
        M = np.array(o.matrix_world)
        a = a @ M[:3, :3].T + M[:3, 3]
        lo, hi = np.minimum(lo, a.min(0)), np.maximum(hi, a.max(0))
    return lo, hi


def camera(objs, az=-28, el=8, size=(700, 700), pad=1.06, lens=70, focus=None, span=None):
    """Encuadra los objetos. az>0 rodea hacia la izquierda de la figura."""
    sc = bpy.context.scene
    pts = []
    for o in objs:
        n = len(o.data.vertices)
        a = np.empty(n * 3, F)
        o.data.vertices.foreach_get("co", a)
        a = a.reshape(-1, 3)[:: max(1, n // 4000)]
        M = np.array(o.matrix_world)
        pts.append(a @ M[:3, :3].T + M[:3, 3])
    P = np.vstack(pts)
    a, e = math.radians(az), math.radians(el)
    d = np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
    from mathutils import Vector
    q = Vector(-d).to_track_quat("-Z", "Y")
    R = np.array(q.to_matrix())
    Q = P @ R
    asp = size[0] / size[1]
    fov = 2 * math.atan(36 / 2 / lens)
    tx = math.tan(fov / 2) * (1 if asp >= 1 else asp)
    ty = math.tan(fov / 2) / (asp if asp >= 1 else 1)
    if focus is None:
        # distancia mínima que contiene todos los puntos
        cx, cy = (Q[:, 0].min() + Q[:, 0].max()) / 2, (Q[:, 1].min() + Q[:, 1].max()) / 2
        for _ in range(12):
            dist = max((np.abs(Q[:, 0] - cx) / tx + Q[:, 2]).max(), (np.abs(Q[:, 1] - cy) / ty + Q[:, 2]).max()) * 1.0
            z = dist - Q[:, 2]
            sx, sy = (Q[:, 0] - cx) / z, (Q[:, 1] - cy) / z
            cx += (sx.max() + sx.min()) / 2 * dist * 0.8
            cy += (sy.max() + sy.min()) / 2 * dist * 0.8
        c = R @ np.array([cx, cy, 0])
        dist *= pad
        loc = c + R[:, 2] * dist
    else:
        dist = span / 2 / min(tx, ty)
        loc = np.asarray(focus, float) + R[:, 2] * dist
    cd = bpy.data.cameras.new("c")
    cd.lens = lens
    cd.sensor_width = 36
    co = bpy.data.objects.new("c", cd)
    co.location = loc
    co.rotation_euler = q.to_euler()
    sc.collection.objects.link(co)
    sc.camera = co
    return co


def studio(objs, az=-28, frio=False):
    """Luz dramática: clave lateral, contraluz fuerte y relleno bajo."""
    lo, hi = bounds(objs)
    c = (lo + hi) / 2
    s = float(np.linalg.norm(hi - lo)) / 2
    a = math.radians(az)

    def at(da, el, r):
        t = a + math.radians(da)
        e = math.radians(el)
        return c + np.array([math.sin(t) * math.cos(e), -math.cos(t) * math.cos(e), math.sin(e)]) * r * s
    k = s * s
    area(at(-55, 48, 3.4), c, 1.3 * s, 185 * k, (1.0, 0.84, 0.66) if not frio else (0.78, 0.95, 0.92))
    area(at(140, 40, 3.2), c, 1.2 * s, 210 * k, (0.60, 0.72, 1.0) if not frio else (0.35, 0.95, 0.80))
    area(at(-150, 25, 3.4), c, 1.0 * s, 90 * k, (1.0, 0.50, 0.28) if not frio else (0.45, 0.75, 1.0))
    dome([(0, (0.10, 0.08, 0.12)), (0.45, (0.26, 0.24, 0.32)), (0.6, (0.42, 0.40, 0.48)), (1, (0.55, 0.56, 0.64))], 0.62)


def tiras(ruta, n, margen=40):
    """Toma la imagen por franjas y guarda cada una en cuanto sale: si la máquina se apaga, la siguiente vez sigue donde se quedó.

    Las franjas se enciman un poco y se funden, para que no se note dónde quitó el ruido cada una.
    """
    sc = bpy.context.scene
    R = sc.render
    W, H = R.resolution_x, R.resolution_y
    R.use_border = R.use_crop_to_border = True
    R.border_min_x, R.border_max_x = 0, 1
    corte = [round(H * i / n) for i in range(n + 1)]
    suma = np.zeros((H, W, 4), np.float64)
    hechas = []
    for i in range(n):
        y0, y1 = max(0, corte[i] - margen), min(H, corte[i + 1] + margen)
        f = f"{ruta[:-4]}.{W}x{H}.{sc.cycles.samples}.{i + 1}de{n}.png"
        hechas.append(f)
        if not os.path.exists(f):
            t = time.time()
            R.border_min_y, R.border_max_y = (H - y1 + 0.25) / H, min(1, (H - y0 + 0.25) / H)
            R.filepath = f[:-4] + ".aun.png"
            with quiet():
                bpy.ops.render.render(write_still=True)
            os.replace(R.filepath, f)
            print(f"franja {i + 1} de {n}", round(time.time() - t), "s", flush=True)
        a = np.asarray(Image.open(f).convert("RGBA")).astype(np.float64)
        assert a.shape[:2] == (y1 - y0, W), (a.shape, y1 - y0, W)
        y = np.arange(y0, y1) + 0.5
        p = np.ones(y1 - y0)
        if i:
            p = np.minimum(p, (y - corte[i] + margen) / (2 * margen))
        if i < n - 1:
            p = np.minimum(p, (corte[i + 1] + margen - y) / (2 * margen))
        a[..., :3] *= a[..., 3:] / 255
        suma[y0:y1] += a * np.clip(p, 0, 1)[:, None, None]
    R.use_border = R.use_crop_to_border = False
    suma[..., :3] /= np.maximum(suma[..., 3:], 1e-6) / 255
    Image.fromarray(suma.round().clip(0, 255).astype(np.uint8)).save(ruta)
    for f in hechas:
        os.remove(f)


def shoot(path, size=(700, 700), samples=64, transparent=True, franjas=1):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.cycles.samples = samples
    if franjas > 1:
        return tiras(path, franjas)
    sc.render.filepath = path
    with quiet():
        bpy.ops.render.render(write_still=True)


def clear_rig():
    for o in list(bpy.data.objects):
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o)


def sheet(fig, poses, path, h=0.011, size=640, samples=40, bg=(92, 88, 104), views=((-30, 8), (62, 6), (165, 10))):
    """Lámina de revisión: varios ángulos y un acercamiento a la cara."""
    ims = []
    for pose in poses:
        reset()
        objs = [o for _, o, *_ in sculpt(fig, pose, h)]
        for az, el in views:
            clear_rig()
            studio(objs, az, frio=getattr(fig, "frio", False))
            camera(objs, az, el, (size, size))
            shoot(TMP + "/v.png", (size, size), samples)
            ims.append(Image.open(TMP + "/v.png").convert("RGBA").copy())
        if fig.face is not None:
            clear_rig()
            studio(objs, -22)
            B = fig.mats(pose)["head" if "head" in fig.bones else "gh"]
            c = B[:3, :3] @ np.asarray(fig.face[0]) + B[:3, 3]
            camera(objs, fig.face[2] if len(fig.face) > 2 else -22, 4, (size, size), focus=c, span=fig.face[1])
            shoot(TMP + "/v.png", (size, size), samples)
            ims.append(Image.open(TMP + "/v.png").convert("RGBA").copy())
    n = len(views) + (1 if fig.face is not None else 0)
    W = Image.new("RGBA", (size * n, size * len(poses)), (*bg, 255))
    for i, im in enumerate(ims):
        W.alpha_composite(im, ((i % n) * size, (i // n) * size))
    W.convert("RGB").save(path)
