"""Retratos de tropas, enemigos y capitanes con la misma luz, revelado y humo que los dragones.

python retratos.py salida [unidad…]      (PX=640 MUESTRAS=44 por defecto)
"""
import importlib
import os
import sys

import bpy
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

from fino import fbm
from fondo import compon
from foto import camara, cielo, luz
from pelo import manto, pelo_mat
from sdf import aim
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
MIRA = {"sabueso": ((0.07, -0.70, 0.95), 1.18)}
# plano medio de quien sería puro pantalón de cuerpo entero: metros que se ven, aire sobre el cuello, giro, inclinación
BUSTO = {
    "porteador": (1.30, 0.56, -30, 5), "alabardero": (1.22, 0.42, -30, 3), "arponero": (1.30, 0.48, -30, 3), "hachero": (1.36, 0.45, -30, 3),
    "sargazo": (1.66, 0.58, -28, 0), "minotauro": (1.72, 0.70, -30, 1), "gigante": (1.95, 0.66, -28, -3), "gargola": (1.45, 0.56, -30, 3),
}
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
    """Pliegues de tela: crestas largas y filosas que caen con el peso, tirones cruzados y arruga menuda."""
    w = 0.22 * fbm(P, 2.4, 8, 2)[:, None]
    a = np.abs(fbm(P * [1.0, 1.0, 0.26] + w, 10.0, 31, 2))
    b = np.abs(fbm(P @ np.array([[0.82, 0, 0.57], [0, 1, 0], [-0.57, 0, 0.82]]) * [0.42, 0.8, 1.3] + w, 13.0, 47, 2))
    c = np.abs(fbm(P * [1.0, 1.0, 0.6], 31.0, 53, 2))
    return np.maximum((0.70 - 2.7 * a ** 0.85) * 0.85 + (0.45 - 2.0 * b) * 0.38 + (0.30 - 1.2 * c) * 0.16, -0.45)


def carne(P):
    """Piel de muerto o de bestia: tendones y venas a lo largo, poro grueso."""
    w = 0.35 * fbm(P, 3.0, 12, 2)[:, None]
    v = np.abs(fbm(P * [1.0, 1.0, 0.42] + w, 12.0, 61, 2))
    return np.clip(0.55 - 7.0 * v, 0, 1) * 0.9 + 0.55 * fbm(P, 24.0, 63, 3)


def desgasta(fig):
    """Uso y peso: pliegues en la tela, grano en el cuero, golpes en el metal."""
    for p in fig.parts:
        if not hasattr(p, "disp"):
            continue
        if p.mat in ("tela", "lana"):
            p.disp(arruga, -0.010)
        elif p.mat == "cuero":
            p.disp(arruga, -0.0062)
            p.rough(0.0014, 34, 5, 2, True)
        elif p.mat == "metal":
            p.rough(0.0016, 26, 9, 2)
        elif p.mat == "piel":
            p.disp(carne, -0.0042)


def _peina(ref, cae=0.42, loma=None):
    """Dirección del pelaje: se aleja de un punto (el hocico, la frente) y cae; en la loma se eriza."""
    def d(P):
        q = P - ref
        q = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-6)
        q[:, 2] -= cae
        if loma is not None:
            q[:, 2] += loma(P) * (cae + 0.95)
        return q
    return d


def pelo_sabueso(fig, pz):
    """Pelaje mojado, en mechas, con el costillar y el hocico pelados."""
    B = fig.mats(fig.poses["retrato"])
    pon = lambda b, p: B[b][:3, :3] @ np.asarray(p, float) + B[b][:3, 3]
    nariz, frente, hombro, cos = pon("gh", (0, -0.98, 1.06)), pon("gh", (0, -0.70, 1.10)), pon("body", (0, -0.30, 0.86)), pon("body", (0, -0.06, 0.80))
    ojos = [pon("gh", (0.054 * s, -0.818, 1.10)) for s in (-1, 1)]
    boca = pon("gh", (0, -0.90, 0.985))
    d = lambda P, c: np.linalg.norm(P - c, axis=1)
    ralo = lambda P: 0.45 + 0.55 * np.clip(0.5 + 2.2 * fbm(P, 11.0, 5, 3), 0, 1)
    limpio = lambda P: np.minimum(1, np.minimum(d(P, ojos[0]), d(P, ojos[1])) / 0.030) ** 3
    crin = [pon(b, p) for b, p in (("gh", (0, -0.62, 1.17)), ("neck", (0, -0.52, 1.10)), ("neck", (0, -0.42, 1.04)), ("body", (0, -0.30, 1.00)), ("body", (0, -0.12, 0.97)), ("body", (0, 0.10, 0.95)))]
    linea = np.concatenate([np.linspace(a, b, 8) for a, b in zip(crin, crin[1:])])
    loma = lambda P: np.exp(-(cKDTree(linea).query(P)[0] / 0.055) ** 2)
    pecho = pon("neck", (0, -0.50, 0.86))
    M = aim((0, -0.88, 0.42))
    aro = np.array([pon("neck", np.array([0, -0.47, 0.955]) + 0.135 * (M[:, 0] * np.cos(a) + M[:, 1] * np.sin(a))) for a in np.linspace(0, 6.28, 40)])
    libre = lambda P: 0.22 + 0.78 * np.clip((cKDTree(aro).query(P)[0] - 0.020) / 0.075, 0, 1)
    largo = lambda P: libre(P) * largo_(P)
    largo_ = lambda P: 0.034 + 0.080 * loma(P) + 0.075 * np.exp(-(d(P, pecho) / 0.19) ** 2) + 0.045 * np.exp(-(d(P, hombro) / 0.24) ** 2)
    oscuro = pelo_mat((0.0085, 0.0105, 0.0110), 0.035, 0.24)
    v, f = pz["cuerpo"]
    hueco = lambda P: 1 - np.exp(-((np.abs(P[:, 1] - cos[1]) / 0.19) ** 4 + (np.abs(P[:, 2] - cos[2]) / 0.10) ** 4))
    manto("manto", v, f, lambda P: ralo(P) * hueco(P), _peina(frente, 0.42, loma), largo, oscuro, 120000, 0.0011, pts=9, junta=0.62, nm=3000, pega=0.55, seed=3, caos=0.18)
    v, f = pz["cabeza"]
    manto("cara", v, f, lambda P: limpio(P) * np.clip((d(P, nariz) - 0.050) / 0.06, 0, 1), _peina(nariz, 0.30, loma), lambda P: 0.010 + 0.10 * np.clip(d(P, nariz) - 0.09, 0, 0.6) * libre(P) + 0.05 * loma(P) * libre(P), oscuro, 90000, 0.0007, pts=6, junta=0.50, nm=3200, pega=0.80, seed=5, caos=0.14)
    v, f = pz["quijada"]
    manto("barbas", v, f, lambda P: np.clip((boca[2] - 0.028 - P[:, 2]) / 0.02, 0, 1), _peina(nariz), lambda P: np.full(len(P), 0.030), oscuro, 14000, 0.0007, pts=6, junta=0.60, nm=500, pega=0.6, seed=6)


# piezas esculpidas que el pelo de verdad reemplaza
SOBRA = {"sabueso": {"crin"}, "minotauro": {"pelambre"}, "sargazo": {"algas"}}
def pelo_minotauro(fig, pz):
    """Pelo corto en la cabeza de toro, flequillo entre los cuernos y crin por la nuca y los hombros."""
    B = fig.mats(fig.poses["retrato"])
    pon = lambda b, p: B[b][:3, :3] @ np.asarray(p, float) + B[b][:3, 3]
    hocico, testuz, nuca = pon("head", (0, -0.62, 1.95)), pon("head", (0, -0.36, 2.20)), pon("chest", (0, 0.02, 2.00))
    ojos = [pon("head", (0.090 * s, -0.392, 2.103)) for s in (-1, 1)]
    d = lambda P, c: np.linalg.norm(P - c, axis=1)
    limpio = lambda P: np.minimum(1, np.minimum(d(P, ojos[0]), d(P, ojos[1])) / 0.034) ** 3
    pardo = pelo_mat((0.030, 0.014, 0.008), 0.02, 0.28)
    v, f = pz["cabeza"]
    fleco = lambda P: np.exp(-(d(P, testuz) / 0.095) ** 2)
    manto("cara", v, f, lambda P: limpio(P) * np.clip((d(P, hocico) - 0.075) / 0.05, 0, 1), _peina(hocico, 0.34), lambda P: 0.012 + 0.045 * np.clip(d(P, hocico) - 0.15, 0, 0.6) + 0.085 * fleco(P), pardo, 110000, 0.0009, pts=7, junta=0.46, nm=3400, pega=0.62, seed=5, caos=0.16)
    v, f = pz["cuerpo"]
    lomo = lambda P: np.clip((P[:, 2] + 0.9 * np.maximum(P[:, 1], -0.05) + 0.10 * fbm(P, 7, 9, 3) - (nuca[2] - 0.05)) / 0.12, 0, 1)
    manto("crin", v, f, lomo, _peina(pon("head", (0, -0.45, 2.30)), 0.55), lambda P: 0.035 + 0.125 * lomo(P), pardo, 70000, 0.0013, pts=9, junta=0.55, nm=1800, pega=0.35, seed=7, caos=0.20)


def _ribete(fig, pz, mat, largo=0.032, n=16000):
    """Orla de piel alrededor de la cara, en la boca de la capucha."""
    v, f = pz["borde_cap"]
    M = fig.mats(fig.poses["retrato"])["head"]
    c = M[:3, :3] @ (fig.bones["head"][1] + [0, -0.02, 0.10]) + M[:3, 3]
    al = lambda P: (P - c) / np.maximum(np.linalg.norm(P - c, axis=1, keepdims=True), 1e-6) + [0, -0.55, -0.1]
    manto("ribete", v, f, lambda P: np.ones(len(P)), al, lambda P: np.full(len(P), largo), mat, n, 0.0009, pts=7, rizo=0.0015, junta=0.5, nm=520, pega=0.1, seed=8, caos=0.35)


def pelo_arponero(fig, pz):
    """Algas que cuelgan del sueste y de la esclavina."""
    cae_ = lambda P: np.column_stack([0.14 * np.sin(P[:, 2] * 25 + P[:, 0] * 40), -0.10 + 0 * P[:, 1], np.full(len(P), -1.0)])
    for k, (pieza, n, L, sd) in enumerate((("cuello", 1500, 0.17, 3), ("sueste", 900, 0.13, 4))):
        v, f = pz[pieza]
        z = np.asarray(v)[:, 2]
        borde = np.percentile(z, 30 if pieza == "cuello" else 24)
        mancha = lambda P, b=borde, q=sd: (P[:, 2] < b) * np.clip(fbm(P, 12.0, q, 2) * 4 - 0.2, 0, 1)
        manto(f"algas{k}", v, f, mancha, cae_, lambda P, L=L, q=sd: L * (0.5 + 0.9 * np.clip(fbm(P, 9.0, q, 2) + 0.4, 0, 1)), pelo_mat((0.0050, 0.0085, 0.0030), 0.0, 0.16), n, 0.0026, pts=12, rizo=0.004, junta=0.62, nm=60, pega=0.30, seed=sd, caos=0.12)


def pelo_porteador(fig, pz):
    """Chaleco de borrega."""
    v, f = pz["chaleco"]
    cae_ = lambda P: np.column_stack([0.35 * np.sin(P[:, 2] * 60), 0 * P[:, 1], -0.8 + 0.5 * np.sin(P[:, 0] * 70 + P[:, 2] * 40)])
    lana = pelo_mat((0.36, 0.29, 0.21), 0.0, 0.5)
    _ribete(fig, pz, pelo_mat((0.11, 0.075, 0.045), 0.05, 0.4))
    manto("borrega", v, f, lambda P: np.ones(len(P)), cae_, lambda P: np.full(len(P), 0.034), lana, 90000, 0.0010, pts=10, rizo=0.0050, junta=0.60, nm=2600, pega=0.25, seed=2, caos=0.5)


def pelo_sargazo(fig, pz):
    """La capucha es un matorral de algas que escurre."""
    v, f = pz["capucha"]
    M = fig.mats(fig.poses["retrato"])["head"]
    c = M[:3, :3] @ fig.bones["head"][1] + M[:3, 3]
    cae_ = lambda P: np.column_stack([(P[:, 0] - c[0]) * 1.6, (P[:, 1] - c[1]) * 1.6, np.full(len(P), -0.9)])
    cara = lambda P: 1 - np.exp(-(np.linalg.norm((P - c - [0.02, -0.16, 0.10]) / [0.11, 0.12, 0.13], axis=1)) ** 4)
    for col, n, r, sd in (((0.0050, 0.0085, 0.0030), 15000, 0.0026, 3), ((0.0022, 0.0045, 0.0026), 15000, 0.0030, 4), ((0.020, 0.016, 0.005), 1600, 0.0036, 5)):
        manto(f"algas{sd}", v, f, cara, cae_, lambda P: 0.11 + 0.16 * np.clip(fbm(P, 9.0, sd, 2) + 0.4, 0, 1), pelo_mat(col, 0.0, 0.16), n, r, pts=12, rizo=0.004, junta=0.60, nm=460, pega=0.35, seed=sd, caos=0.16)


PELAJE = {"arponero": pelo_arponero, "sabueso": pelo_sabueso, "minotauro": pelo_minotauro, "porteador": pelo_porteador, "sargazo": pelo_sargazo}


# lumbre que se lleva en la mano, en el báculo o en la corona
FLAMAS = {"mago": {"ascua", "llama_mano"}, "nigromante": {"llama_b", "llama_m"}, "farera": {"faro", "llama_m"}}


def lumbre(o, v, frio):
    """Convierte una llama esculpida en fuego: el centro ciega, la orilla se deshace en el aire y alumbra lo que tiene cerca."""
    z0, z1 = float(v[:, 2].min()), float(v[:, 2].max())
    m = bpy.data.materials.new("lumbre")
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()

    def op(t, a, b=0.0, c=None):
        n = N.new("ShaderNodeMath")
        n.operation = t
        for i, x in enumerate((a, b) if c is None else (a, b, c)):
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                L.new(x, n.inputs[i])
        return n.outputs[0]

    def paso(x, a, b):
        n = N.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        n.inputs[1].default_value, n.inputs[2].default_value = a, b
        L.new(x, n.inputs[0])
        return n.outputs[0]
    pos = N.new("ShaderNodeNewGeometry").outputs["Position"]
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(pos, sep.inputs[0])
    alto = op("DIVIDE", op("SUBTRACT", sep.outputs["Z"], z0), z1 - z0)
    mp = N.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1, 1, 0.32)
    L.new(pos, mp.inputs[0])
    ru = N.new("ShaderNodeTexNoise")
    ru.inputs["Scale"].default_value, ru.inputs["Detail"].default_value = 34, 3
    L.new(mp.outputs[0], ru.inputs[0])
    aire = op("SUBTRACT", ru.outputs[0], 0.5)
    lw = N.new("ShaderNodeLayerWeight")
    lw.inputs[0].default_value = 0.5
    dentro = op("SUBTRACT", 1.0, lw.outputs["Facing"])
    calor = op("SUBTRACT", op("ADD", dentro, op("MULTIPLY", aire, 0.9)), op("MULTIPLY", alto, 0.42))
    cr = N.new("ShaderNodeValToRGB")
    cr.color_ramp.interpolation = "B_SPLINE"
    tonos = ((0, (0.30, 0.012, 0.0)), (0.30, (0.95, 0.10, 0.004)), (0.62, (1.0, 0.30, 0.02)), (1.0, (1.0, 0.68, 0.20))) if not frio else ((0, (0.0, 0.05, 0.06)), (0.30, (0.0, 0.42, 0.34)), (0.62, (0.02, 0.80, 0.52)), (1.0, (0.45, 1.0, 0.80)))
    e = cr.color_ramp.elements
    while len(e) > 1:
        e.remove(e[0])
    e[0].position, e[0].color = tonos[0][0], (*tonos[0][1], 1)
    for p, c in tonos[1:]:
        e.new(p).color = (*c, 1)
    L.new(calor, cr.inputs[0])
    em = N.new("ShaderNodeEmission")
    L.new(cr.outputs[0], em.inputs[0])
    L.new(op("ADD", 0.45, op("MULTIPLY", paso(calor, 0.10, 0.95), 1.35)), em.inputs[1])
    # abajo nace delgada; arriba y en la orilla se deshace
    al = op("MULTIPLY", paso(op("SUBTRACT", op("ADD", dentro, aire), op("MULTIPLY", alto, 0.30)), 0.02, 0.62), paso(alto, -0.02, 0.16))
    mx = N.new("ShaderNodeMixShader")
    L.new(al, mx.inputs[0])
    L.new(N.new("ShaderNodeBsdfTransparent").outputs[0], mx.inputs[1])
    L.new(em.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], N.new("ShaderNodeOutputMaterial").inputs[0])
    o.data.materials.clear()
    o.data.materials.append(m)
    o.visible_shadow = False
    d = bpy.data.lights.new("lumbre", "POINT")
    d.energy, d.shadow_soft_size, d.color = 5.5 * (z1 - z0) / 0.3, 0.03, (1.0, 0.45, 0.12) if not frio else (0.12, 1.0, 0.72)
    q = bpy.data.objects.new("lumbre", d)
    q.location = (float(v[:, 0].mean()), float(v[:, 1].mean()), z0 + (z1 - z0) * 0.42)
    bpy.context.scene.collection.objects.link(q)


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
    fig.parts = [p for p in fig.parts if p.name not in SOBRA.get(u, ())]
    piezas = sculpt(fig, fig.poses.get("retrato"), 0.0085)
    objs = [o for _, o, *_ in piezas]
    lo, hi = bounds(objs)
    for p, o, v, _ in piezas:
        if p.name in FLAMAS.get(u, ()):
            lumbre(o, np.asarray(v), u in FRIOS)
    alto = hi[2] - lo[2]
    k, zc, az, el = ENCUADRE[u]
    c = np.array([(lo[0] + hi[0]) / 2 * 0.6, (lo[1] + hi[1]) / 2 * 0.6, lo[2] + alto * zc])
    luces(c, az, alto * 1.9, u in FRIOS)
    if u in PELAJE:
        PELAJE[u](fig, {p.name: (v, f) for p, _, v, f in piezas})
    cara = c + np.array([0, -0.15, alto * 0.16])
    ancho = alto * k / 1.25
    if u in MIRA:
        c, ancho = np.array(MIRA[u][0]), MIRA[u][1] / 1.25
        cara = c
    if u in BUSTO:
        alto_, aire, az, el = BUSTO[u]
        M = fig.mats(fig.poses["retrato"])["head"]
        q = M[:3, :3] @ fig.bones["head"][1] + M[:3, 3]
        c, ancho = np.array([q[0] * 0.75, q[1] * 0.75, q[2] + aire - alto_ / 2]), alto_ / 1.25
        cara = q + [0, 0, 0.1]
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
