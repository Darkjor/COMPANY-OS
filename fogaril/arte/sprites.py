"""Figuras de batalla: python sprites.py unidad salida. Una tira por unidad con 3 vistas (de espaldas, de lado, de frente)
y 8 cuadros: camina ×4, ataca ×3 y caído. Cámara fija en ortográfico para que las medidas entre unidades sean ciertas."""
import importlib
import json
import math
import os
import sys
import time

import numpy as np
from PIL import Image
from taller import *
from sdf import ik, rot
from adulto import pies

EL = 38
VISTAS = (180, 90, 0)
# unidad: (módulo.función, metros que cubre la celda, píxeles, alto del centro, tipo)
U = {
    "porteador": ("tropas.porteador", 2.7, 96, 0.85, "pie"), "recluta": ("tropas.recluta", 2.7, 96, 0.85, "filo"), "arquero": ("tropas.arquero", 3.1, 110, 0.95, "arco"),
    "alabardero": ("tropas.alabardero", 4.0, 140, 1.15, "asta"), "caballero": ("tropas.caballero", 4.4, 148, 1.35, "caballo"), "mago": ("tropas.mago", 2.9, 104, 0.95, "baston"),
    "minotauro": ("tropas.minotauro", 4.0, 144, 1.20, "bestia"), "golem": ("tropas.golem", 4.0, 160, 1.10, "bestia"), "aguila": ("tropas.jinete", 5.6, 184, 1.35, "vuelo"),
    "ahogado": ("brumarios.ahogado", 2.7, 96, 0.80, "garra"), "arponero": ("brumarios.arponero", 3.9, 136, 1.05, "arpon"), "sabueso": ("brumarios.sabueso", 2.9, 104, 0.65, "perro"),
    "hachero": ("brumarios.hachero", 3.0, 104, 0.95, "filo"), "nigromante": ("brumarios.nigromante", 3.0, 104, 0.95, "baston"), "gargola": ("brumarios.gargola", 4.2, 144, 1.20, "gargola"),
    "gigante": ("brumarios.gigante", 4.6, 168, 1.35, "bestia"), "sargazo": ("brumarios.sargazo", 3.4, 152, 1.05, "asta"), "farera": ("brumarios.farera", 3.4, 152, 1.10, "baston"), "anclas": ("brumarios.anclas", 3.6, 168, 1.10, "bestia"),
}
R = rot


def mas(q, b, x=0, y=0, z=0):
    """Suma un giro a un hueso que puede venir en ángulos o en matriz."""
    p = q.get(b, (0, 0, 0))
    M = p if isinstance(p, np.ndarray) else rot(*(p if np.ndim(p[0]) == 0 else p[0]))
    q[b] = rot(x, y, z).astype(float) @ np.asarray(M, float)
    return q


def paso(f, q, t, largo=0.24, sube=0.13):
    """Piernas de un paso: t de 0 a 1."""
    a = 2 * math.pi * t
    r, l = math.sin(a), math.sin(a + math.pi)
    zr, zl = max(0, math.cos(a)) * sube, max(0, math.cos(a + math.pi)) * sube
    alto = 0.095
    e = {}
    for s, y, z in (("R", -r * largo, zr), ("L", -l * largo, zl)):
        x = -0.13 if s == "R" else 0.13
        ik(f, q, "lU." + s, "lL." + s, "ft." + s, (x, y, alto + z), (0.1 * (1 if s == "L" else -1), -1, 0), rot(-14 * (z / sube) if z else 0, 0, -8 if s == "R" else 8))
        e[s] = y
    return q


def cuadros(f, tipo):
    base = f.poses["retrato"]
    out = []

    def cop(**k):
        q = {a: (b.copy() if isinstance(b, np.ndarray) else b) for a, b in base.items()}
        q.update(k)
        return q
    hum = "lU.R" in f.bones
    if tipo in ("caballo", "perro"):
        for i in range(4):
            q = cop()
            a = i * math.pi / 2
            g = 0.36 if tipo == "caballo" else 0.27
            up = 0.17 if tipo == "caballo" else 0.12
            z0 = 0.10 if tipo == "caballo" else 0.09
            Y = (-0.52, 0.62) if tipo == "caballo" else (-0.42, 0.42)
            X = 0.16 if tipo == "caballo" else 0.12
            for pre, y0, ph in (("f", Y[0], 0.0), ("b", Y[1], 2.2)):
                for s, ds in (("L", 0.0), ("R", 0.75)):
                    p = a + ph + ds
                    try:
                        ik(f, q, f"{pre}U.{s}", f"{pre}L.{s}", f"{pre}F.{s}", ((X if s == "L" else -X), y0 - math.sin(p) * g, z0 + max(0, math.cos(p)) * up), (0, -1 if (pre == "f") == (tipo == "caballo") else 1, 0.2), rot(20 * max(0, math.cos(p)), 0, 0))
                    except Exception:
                        pass
            mas(q, "body", x=5 * math.sin(a))
            mas(q, "tail", x=14 * math.sin(a))
            out.append(q)
        for k in ((-14, 10), (12, -16), (4, -4)):
            q = cop()
            mas(q, "body", x=k[0] * 0.5)
            mas(q, "neck", x=k[0])
            if tipo == "caballo":
                mas(q, "chest", x=-k[1] * 0.8)
                mas(q, "aU.R", x=k[1] * 1.6)
            else:
                mas(q, "gh", x=k[1])
            out.append(q)
    elif tipo in ("vuelo", "gargola"):
        alas = ("wU", "wF", "wT") if tipo == "vuelo" else ("al",)
        for i in range(4):
            q = cop()
            a = i * math.pi / 2
            for j, b in enumerate(alas):
                g = (30, 16, 12)[j] * math.sin(a - j * 0.8) if tipo == "vuelo" else 34 * math.sin(a)
                mas(q, b + ".L", y=-g)
                mas(q, b + ".R", y=g)
            out.append(q)
        for k in (-16, 22, 6):
            q = cop()
            mas(q, "chest", x=k)
            mas(q, "aU.R", x=-k * 2.4)
            if tipo == "gargola":
                mas(q, "aU.L", x=-k * 2.4)
            for b in alas[:1]:
                mas(q, b + ".L", y=-18)
                mas(q, b + ".R", y=18)
            out.append(q)
    else:
        big = tipo == "bestia"
        for i in range(4):
            q = cop()
            if tipo == "arco":
                q["hips"] = (6, 0, 0)
                q["chest"] = (4, 0, 0)
                q["head"] = (-4, 0, 0)
                q["_tensa"] = 0
                ik(f, q, "aU.L", "aF.L", "h.L", (0.34, -0.26, 1.02), (1, 0.5, -0.4), rot(-20, 20, 10))
                ik(f, q, "aU.R", "aF.R", "h.R", (-0.30, -0.12 - 0.12 * math.sin(i * math.pi / 2), 0.98), (-1, 0.6, -0.3), rot(10, 0, 0))
            s = math.sin(i * math.pi / 2)
            if not big:
                paso(f, q, i / 4, sube=0.13 if tipo != "garra" else 0.07, largo=0.24 if tipo != "garra" else 0.19)
            else:
                for l, sg in (("R", 1), ("L", -1)):
                    y = -s * sg * 0.28
                    z = max(0, math.cos(i * math.pi / 2) * sg) * 0.14
                    try:
                        ik(f, q, "lU." + l, "lL." + l, "ft." + l, (-0.28 * sg, y, 0.13 + z), (-0.2 * sg, 1 if f.name == "minotauro" else -1, 0), rot(0, 0, -14 * sg))
                    except Exception:
                        pass
            mas(q, "chest", z=9 * s)
            mas(q, "head", z=-6 * s)
            out.append(q)
        golpe = {"filo": (-62, 52), "asta": (-34, 40), "arpon": (-46, 40), "garra": (-48, 40), "baston": (-34, 16), "bestia": (-46, 46), "pie": (-10, 10), "arco": (0, 0)}[tipo]
        for i, k in enumerate((golpe[0], golpe[1], golpe[1] * 0.3)):
            q = cop()
            if tipo == "arco":
                if i == 1:
                    q["_tensa"] = 0
                    mas(q, "aF.R", z=-18)
                if i == 2:
                    q["_tensa"] = 0
                    mas(q, "aU.R", x=-60)
            else:
                mas(q, "chest", x=(-10, 16, 6)[i], z=(-14, 18, 5)[i])
                mas(q, "aU.R", x=k)
                if tipo in ("garra", "asta", "bestia", "arpon"):
                    mas(q, "aU.L", x=k * (0.9 if tipo == "garra" else 0.55))
                if not big:
                    pies(f, q, (-0.17, 0.20 if i == 0 else 0.26), (0.15, -0.14 if i == 0 else -0.30), -24, 10)
            out.append(q)
    # caído: de espaldas en el suelo
    q = cop()
    z = 0.16 if hum and tipo not in ("bestia", "caballo", "vuelo") else 0.32
    if tipo == "perro":
        q["root"] = ((0, 86, 0), (-0.42, 0, 0.18))
    elif tipo == "caballo":
        q["root"] = ((0, 80, 0), (-1.0, 0, 0.34))
    else:
        q["root"] = ((-84, 0, 18), (0.2, {"bestia": -1.2, "vuelo": -1.0, "gargola": -0.9}.get(tipo, -0.82), z))
    out.append(q)
    return out


def esculpe(f, q, h):
    """Como sculpt, pero las piezas muy finas (una cuerda, una uña) se vuelven a intentar con malla más cerrada."""
    for p in f.parts:
        if p.ver and not p.ver(q):
            continue
        for k in (1, 0.5, 0.28):
            try:
                v, t = p.mesh(q, h * k)
                break
            except RuntimeError:
                v = None
        if v is None:
            continue
        col, glow, *_ = p.paint(v, q)
        to_obj(f"{f.name}.{p.name}", v, t, col, glow, p.mat)


def camara(m, px, cz):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("c")
    cd.type = "ORTHO"
    cd.ortho_scale = m
    co = bpy.data.objects.new("c", cd)
    sc.collection.objects.link(co)
    sc.camera = co
    return co


def apunta(co, az, cz):
    from mathutils import Vector
    a, e = math.radians(az), math.radians(EL)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    c = Vector((0, 0, cz))
    co.location = c + d * 14
    co.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()


def luces(az, m, frio):
    """La luz gira con la cámara: siempre llega de arriba a la izquierda de la pantalla."""
    a = math.radians(az)

    def at(da, el, r):
        t, e = a + math.radians(da), math.radians(el)
        return (math.sin(t) * math.cos(e) * r, -math.cos(t) * math.cos(e) * r, math.sin(e) * r + 0.8)
    k = (m / 2.7) ** 2
    out = [area(at(-60, 52, 5), (0, 0, 0.8), 2.0, 620 * k, (1.0, 0.90, 0.76) if not frio else (0.86, 1.0, 0.96)), area(at(135, 38, 5), (0, 0, 0.8), 1.6, 520 * k, (0.66, 0.76, 1.0) if not frio else (0.45, 1.0, 0.86)), area(at(40, 20, 6), (0, 0, 0.8), 3.0, 120 * k, (0.80, 0.78, 0.95))]
    return out


def hoja_de(nombre, salida, fig=None, muestras=14):
    from brumarios import BRUMARIOS  # noqa: F401  (comprueba que cargue)
    mod, m, px, cz, tipo = U[nombre]
    mo, fn = mod.split(".")
    f = fig or getattr(importlib.import_module(mo), fn)()
    qs = cuadros(f, tipo)
    W = Image.new("RGBA", (px * len(qs), px * 3))
    ss = 2
    frio = mo == "brumarios"
    for i, q in enumerate(qs):
        reset()
        esculpe(f, q, 0.020 if m < 3.2 else 0.026)
        dome([(0, (0.16, 0.13, 0.17)), (0.5, (0.40, 0.38, 0.46)), (1, (0.72, 0.74, 0.84))], 0.9)
        co = camara(m, px, cz)
        for j, az in enumerate(VISTAS):
            for o in [o for o in bpy.data.objects if o.type == "LIGHT"]:
                bpy.data.objects.remove(o)
            luces(az, m, frio)
            apunta(co, az, cz)
            p = f"{TMP}/sp_{nombre}.png"
            shoot(p, (px * ss, px * ss), muestras)
            a = Image.open(p).convert("RGBA").resize((px, px), Image.LANCZOS)
            A = np.asarray(a)[..., 3]
            if max(A[0].max(), A[-1].max(), A[:, 0].max(), A[:, -1].max()) > 40:
                print(nombre, "toca el borde: cuadro", i, "vista", az, flush=True)
            W.paste(a, (i * px, j * px))
    W.save(f"{salida}/{nombre}.png")
    return W


if __name__ == "__main__":
    salida = sys.argv[1]
    for n in sys.argv[2:]:
        t = time.time()
        if os.path.exists(f"{salida}/{n}.png"):
            continue
        hoja_de(n, salida)
        print(n, round(time.time() - t, 1), "s", flush=True)
