"""Retratos de tropas, enemigos y capitanes con la misma luz, revelado y humo que los dragones.

python retratos.py salida [unidad…]      (PX=640 MUESTRAS=44 por defecto)
"""
import importlib
import os
import sys

import numpy as np
from PIL import Image

from fino import fbm
from fondo import compon
from foto import camara, cielo, luz
from sprites import U
from taller import bounds, reset, sculpt, shoot

# unidad: (alto del encuadre respecto a la figura, centro del encuadre de 0 a 1, giro de cámara, inclinación)
ENCUADRE = {
    "porteador": (1.00, 0.52, -30, 5), "recluta": (1.06, 0.56, -34, 4), "arquero": (1.00, 0.53, -62, 4), "alabardero": (0.80, 0.42, -30, 4), "caballero": (1.12, 0.47, -46, 5),
    "mago": (0.92, 0.55, -28, 3), "minotauro": (1.02, 0.52, -30, 1), "golem": (1.34, 0.50, -28, 1), "aguila": (1.16, 0.50, -40, 8),
    "ahogado": (1.02, 0.52, -28, 3), "arponero": (0.86, 0.45, -30, 4), "sabueso": (1.50, 0.48, -38, 2), "hachero": (1.00, 0.52, -30, 3), "nigromante": (0.94, 0.54, -26, 2),
    "gargola": (1.10, 0.50, -30, 3), "gigante": (1.08, 0.52, -28, -2), "sargazo": (0.98, 0.54, -28, 0), "farera": (0.98, 0.54, -28, 0), "anclas": (1.10, 0.52, -26, -2),
}
# cuando la cabeza no está arriba al centro: a dónde mirar (metros) y qué alto encuadrar
MIRA = {"sabueso": ((0.02, -0.66, 0.96), 1.12)}
FRIOS = {"ahogado", "arponero", "sabueso", "hachero", "nigromante", "gargola", "gigante", "sargazo", "farera", "anclas"}
LUZ = {"vivo": (150, 74, 34), "frio": (40, 118, 104), "mago": (126, 60, 120), "golem": (150, 60, 22)}


def luces(c, az, r, frio):
    """Las tres de los dragones: clave cálida a la izquierda, contraluz fuerte y relleno frío muy bajo."""
    clave, contra = ((1.0, 0.88, 0.74), (1.0, 0.66, 0.40)) if not frio else ((0.86, 0.98, 0.94), (0.42, 1.0, 0.82))
    luz(c, az - 72, 46, r, r * .16, 34, clave)
    luz(c, az + 155, 36, r, r * .28, 60, contra)
    luz(c, az - 145, 30, r, r * .24, 34, contra)
    luz(c, az + 110, 20, r, r * .3, 10, (0.55, 0.72, 1.0))
    luz(c, az + 20, 10, r, r * .5, 2.4, (0.8, 0.75, 0.95))
    cielo((0.012, 0.010, 0.014), (0.10, 0.085, 0.10), (0.14, 0.15, 0.20), 0.6)


def arruga(P):
    """Pliegues de tela: crestas largas que caen con el peso, cruzadas por otras cortas de tensión."""
    a = fbm(P * [1.0, 1.0, 0.34] + 0.25 * fbm(P, 2.2, 8, 2)[:, None], 9.0, 31, 3)
    b = fbm(P * [0.7, 0.7, 1.5], 13.0, 47, 3)
    return (0.75 - 2.4 * np.abs(a)) * 0.8 + (0.4 - 1.6 * np.abs(b)) * 0.35


def desgasta(fig):
    """Uso y peso: pliegues en la tela, grano en el cuero, golpes en el metal."""
    for p in fig.parts:
        if not hasattr(p, "disp"):
            continue
        if p.mat in ("tela", "lana"):
            p.disp(arruga, -0.010)
        elif p.mat == "cuero":
            p.rough(0.0035, 21, 5, 3, True)
        elif p.mat == "metal":
            p.rough(0.0016, 26, 9, 2)
        elif p.mat == "piel":
            p.rough(0.0030, 16, 4, 4)


def retrato(u, sal, tmp, w, muestras):
    ruta = os.path.join(sal, u + ".webp")
    if os.path.exists(ruta):
        return
    h = int(w * 1.25)
    mod, fn = ("tropas", "golem") if u == "golem" else U[u][0].split(".")
    fig = getattr(importlib.import_module(mod), fn)()
    desgasta(fig)
    sc = reset()
    sc.cycles.max_bounces = 5
    sc.view_settings.look = "AgX - Punchy"
    sc.view_settings.exposure = 0.45
    objs = [o for _, o, *_ in sculpt(fig, fig.poses.get("retrato"), 0.0085)]
    lo, hi = bounds(objs)
    alto = hi[2] - lo[2]
    k, zc, az, el = ENCUADRE[u]
    c = np.array([(lo[0] + hi[0]) / 2 * 0.6, (lo[1] + hi[1]) / 2 * 0.6, lo[2] + alto * zc])
    luces(c, az, alto * 1.9, u in FRIOS)
    cara = c + np.array([0, -0.15, alto * 0.16])
    ancho = alto * k / 1.25
    if u in MIRA:
        c, ancho = np.array(MIRA[u][0]), MIRA[u][1] / 1.25
        cara = c
    camara(c, az, el, ancho, 80, (w, h), nitido=cara, f=2.2)
    png = os.path.join(tmp, u + ".png")
    shoot(png, (w, h), muestras)
    compon(png, ruta, luz=LUZ.get(u, LUZ["frio" if u in FRIOS else "vivo"]), chispas=(44, 16), seed=sum(map(ord, u)) % 50, calidad=84)
    print(u, "listo", flush=True)


if __name__ == "__main__":
    sal = sys.argv[1]
    tmp = os.environ.get("ARTE_TMP", "/tmp/arte")
    os.makedirs(sal, exist_ok=True)
    os.makedirs(tmp, exist_ok=True)
    for n in sys.argv[2:] or ENCUADRE:
        retrato(n, sal, tmp, int(os.environ.get("PX", 640)), int(os.environ.get("MUESTRAS", 44)))
