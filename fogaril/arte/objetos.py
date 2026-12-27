"""Los objetos que se ganan: llave, velas marcadas, mejoras, cofre hundido y el timón de Yesca. Blender (Cycles), sin fondo.

ARTE_TMP=<carpeta> python objetos.py <salida> [llave v5 v15 v60 v180 v480 cosecha viento filo temple tregua cofre cofre_abierto timon una]

Deja <salida>/ico/fin/*.png (192 px) y <salida>/anexos/*.png; publica.py los pasa al juego. PX y MUESTRAS cambian la
calidad (con PX=0.5 sale una prueba). Las tres luces son las de LINEA.md, salvo el timón: como gira, su luz es pareja
alrededor del eje para que no se le vea dar vueltas.
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from PIL import Image, ImageChops, ImageFilter

from kit import _N, hexc
from taller import area, bounds, dome, quiet, reset

F = np.float32
ESC = float(os.environ.get("PX", "1"))
MUE = int(os.environ.get("MUESTRAS", "200"))
g = np.random.default_rng(7)

# ---------------------------------------------------------------- materiales
_mt = {}


def mat(n):
    if n not in _mt:
        _mt[n] = MATS[n](n)
    return _mt[n]


def _nuevo(n):
    m = bpy.data.materials.new(n)
    q = _N(m)
    tc = q.n("ShaderNodeTexCoord")
    q.o = tc.outputs["Object"]
    q.az = q.n("ShaderNodeObjectInfo").outputs["Random"]
    ge = q.n("ShaderNodeNewGeometry")
    q.P, q.Nm = ge.outputs["Position"], ge.outputs["Normal"]
    # cada pieza saca su textura de otro lugar: dos tablas nunca tienen la misma veta
    s = q.n("ShaderNodeCombineXYZ")
    for i in range(3):
        q.pon(q.mat("MULTIPLY", q.az, 37.0 + 11 * i), s.inputs[i])
    v = q.n("ShaderNodeVectorMath", operation="ADD")
    q.pon(q.o, v.inputs[0])
    q.pon(s.outputs[0], v.inputs[1])
    q.c = v.outputs[0]
    return m, q


def _hueco(q, dist=0.10, a=0.45, b=0.95):
    """1 en lo hundido, 0 en lo expuesto: ahí se junta la mugre."""
    x = q.n("ShaderNodeAmbientOcclusion", samples=8)
    x.inputs["Distance"].default_value = dist
    return q.mat("SUBTRACT", 1.0, q.rampa(x.outputs["AO"], (a, 0.0), (b, 1.0)))


def _filo(q, r=0.018):
    """1 en las aristas: ahí se gasta."""
    bv = q.n("ShaderNodeBevel", samples=6)
    bv.inputs["Radius"].default_value = r
    d = q.n("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    q.pon(bv.outputs[0], d.inputs[0])
    q.pon(q.Nm, d.inputs[1])
    return q.rampa(q.mat("SUBTRACT", 1.0, d.outputs["Value"]), (0.01, 0.0), (0.10, 1.0))


def _pon(q, col, rug, metal, alturas=(), **kw):
    b = q.bsdf
    q.pon(col, b.inputs["Base Color"])
    q.pon(rug, b.inputs["Roughness"])
    q.pon(metal, b.inputs["Metallic"])
    n = None
    for h, f, d in alturas:
        bu = q.n("ShaderNodeBump")
        bu.inputs["Strength"].default_value, bu.inputs["Distance"].default_value = f, d
        q.pon(h, bu.inputs["Height"])
        if n is not None:
            q.pon(n, bu.inputs["Normal"])
        n = bu.outputs[0]
    if n is not None:
        q.pon(n, b.inputs["Normal"])
    for k, v in kw.items():
        q.pon(v, b.inputs[k.replace("_", " ")])


def m_metal(claro, oscuro, rug=0.30, oxido=0.0, cox=hexc("#5a2a12"), golpes=0.35, esc=1.0, patina=None):
    def f(n):
        m, q = _nuevo(n)
        nu = q.ruido(q.c, 3.2 * esc, 7, 0.62)
        col = q.mez(q.rampa(nu, (0.30, 0.0), (0.72, 1.0)), tuple(v * 0.62 for v in claro), claro)
        hu = _hueco(q)
        col = q.mez(q.mat("MULTIPLY", hu, 0.92), col, oscuro)
        if patina:
            col = q.mez(q.mat("MULTIPLY", hu, q.rampa(q.ruido(q.c, 5 * esc, 6, 0.6), (0.44, 0.0), (0.60, 0.85))), col, patina)
        ed = _filo(q)
        col = q.mez(q.mat("MULTIPLY", ed, 0.55), col, tuple(min(1, v * 1.5 + 0.06) for v in claro))
        r = q.mat("ADD", rug, q.mat("MULTIPLY", q.rampa(q.ruido(q.c, 11 * esc, 6, 0.65), (0.35, 0.0), (0.70, 1.0)), 0.22))
        me = 1.0
        al = [(q.ruido(q.c, 7 * esc, 3, 0.5), golpes, 0.03), (q.ruido(q.c, 42 * esc, 4, 0.6), 0.10, 0.006)]
        if oxido:
            k = q.mat("MULTIPLY", q.rampa(q.ruido(q.c, 4.6 * esc, 9, 0.70, 0.5), (0.62 - 0.30 * oxido, 0.0), (0.72 - 0.20 * oxido, 1.0)), q.mat("SUBTRACT", 1.0, q.mat("MULTIPLY", ed, 0.7)))
            col = q.mez(k, col, q.mez(q.ruido(q.c, 21 * esc, 5, 0.7), cox, tuple(v * 2.3 for v in cox)))
            r = q.mat("ADD", q.mat("MULTIPLY", r, q.mat("SUBTRACT", 1.0, k)), q.mat("MULTIPLY", k, 0.86))
            me = q.mat("SUBTRACT", 1.0, q.mat("MULTIPLY", k, 0.85))
            al.append((q.mat("MULTIPLY", k, q.ruido(q.c, 60 * esc, 4, 0.7)), 0.5, 0.012))
        _pon(q, col, r, me, al)
        return m
    return f


def m_roble(c1, c2, mojado=0.6, verde=0.0, seco=0.0):
    """Tabla con la veta a lo largo de su eje X. Mojada brilla a parches; abajo le crece lama."""
    def f(n):
        m, q = _nuevo(n)
        v = q.ruido(q.esc(q.c, (0.9, 7.5, 7.5)), 2.0, 8, 0.66, 0.9)
        poro = q.ruido(q.esc(q.c, (2.6, 46, 46)), 1.5, 4, 0.7)
        col = q.mez(q.rampa(v, (0.30, 0.0), (0.70, 1.0)), c1, c2)
        col = q.mez(q.rampa(poro, (0.55, 0.0), (0.68, 0.75)), col, tuple(x * 0.25 for x in c1))
        tono = q.mat("ADD", 0.72, q.mat("MULTIPLY", q.az, 0.55))
        w = q.n("ShaderNodeVectorMath", operation="SCALE")
        q.pon(col, w.inputs[0])
        q.pon(tono, w.inputs["Scale"])
        col = w.outputs[0]
        raja = q.rampa(q.mat("ABSOLUTE", q.mat("SUBTRACT", q.ruido(q.esc(q.c, (0.55, 5.0, 5.0)), 1.7, 3, 0.5, 0.4), 0.5)), (0.0, 1.0), (0.012, 0.0))
        col = q.mez(q.mat("MULTIPLY", raja, 0.8), col, (0.006, 0.004, 0.003))
        col = q.mez(q.mat("MULTIPLY", _hueco(q, 0.13), 0.85), col, (0.010, 0.007, 0.005))
        ed = _filo(q, 0.022)
        col = q.mez(q.mat("MULTIPLY", ed, 0.5 + 0.3 * seco), col, tuple(min(1, x * 1.9 + 0.03) for x in c2))
        if verde:
            z = q.n("ShaderNodeSeparateXYZ")
            q.pon(q.P, z.inputs[0])
            k = q.mat("MULTIPLY", q.rampa(z.outputs[2], (0.0, 1.0), (0.42, 0.0)), q.rampa(q.ruido(q.P, 5.0, 6, 0.65), (0.40, 0.0), (0.62, 1.0)))
            col = q.mez(q.mat("MULTIPLY", k, verde), col, hexc("#3c4a2a"))
        hum = q.rampa(q.ruido(q.P, 2.4, 5, 0.6), (0.38, 0.0), (0.60, 1.0))
        r = q.mat("SUBTRACT", 0.66, q.mat("MULTIPLY", hum, 0.40 * mojado))
        _pon(q, col, r, 0.0, [(v, 0.42, 0.030), (poro, 0.22, 0.010), (q.mat("SUBTRACT", 0.0, raja), 0.6, 0.02)], Coat_Weight=q.mat("MULTIPLY", hum, 0.55 * mojado), Coat_Roughness=0.16, Specular_IOR_Level=0.4)
        return m
    return f


def m_cera(n):
    m, q = _nuevo(n)
    at = q.n("ShaderNodeAttribute", attribute_name="Col")
    c = at.outputs["Color"]
    col = q.mez(q.rampa(q.ruido(q.c, 5, 5, 0.6), (0.3, 0.0), (0.7, 0.35)), c, q.mez(1.0, c, (0.80, 0.66, 0.48), "MULTIPLY"))
    col = q.mez(q.mat("MULTIPLY", _hueco(q, 0.12), 0.45), col, q.mez(1.0, c, (0.42, 0.24, 0.12), "MULTIPLY"))
    _pon(q, col, 0.40, 0.0, [(q.ruido(q.c, 9, 5, 0.6), 0.25, 0.03)], Subsurface_Weight=0.85, Subsurface_Scale=0.16, Coat_Weight=0.35, Coat_Roughness=0.22)
    q.bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.42, 0.16)
    # la cera se enciende por dentro cerca del pabilo
    q.pon(q.mez(1.0, c, (1.0, 0.44, 0.13), "MULTIPLY"), q.bsdf.inputs["Emission Color"])
    q.pon(at.outputs["Alpha"], q.bsdf.inputs["Emission Strength"])
    return m


def m_llama(n):
    m, q = _nuevo(n)
    z = q.n("ShaderNodeSeparateXYZ")
    q.pon(q.o, z.inputs[0])
    lw = q.n("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35
    cen = q.mat("SUBTRACT", 1.0, lw.outputs["Facing"])
    alt = z.outputs[2]
    fuera = q.rampa(alt, (0.02, hexc("#2c48d8")), (0.13, hexc("#f0480a")), (0.50, hexc("#ff6a0c")), (1.0, hexc("#ee3a06")))
    col = q.mez(q.rampa(q.mat("MULTIPLY", cen, q.rampa(alt, (0.05, 0.0), (0.22, 1.0), (0.62, 0.85), (0.95, 0.0))), (0.35, 0.0), (0.88, 1.0)), fuera, hexc("#ffb52e"))
    e = q.n("ShaderNodeEmission")
    q.pon(col, e.inputs[0])
    q.pon(q.mat("ADD", 1.25, q.mat("MULTIPLY", q.mat("POWER", cen, 2.6), 2.1)), e.inputs[1])
    t = q.n("ShaderNodeBsdfTransparent")
    x = q.n("ShaderNodeMixShader")
    q.pon(q.mat("MULTIPLY", q.rampa(cen, (0.0, 0.0), (0.42, 1.0)), q.rampa(alt, (0.0, 0.0), (0.16, 1.0))), x.inputs[0])
    q.pon(t.outputs[0], x.inputs[1])
    q.pon(e.outputs[0], x.inputs[2])
    q.pon(x.outputs[0], q.t.nodes["Material Output"].inputs["Surface"])
    return m


def m_brasa(f=2.4):
    """Carbón casi negro con la lumbre viva en las grietas."""
    def h(n):
        m, q = _nuevo(n)
        x = q.n("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        x.inputs["Scale"].default_value = 2.1
        q.pon(q.n("ShaderNodeVectorMath", operation="ADD", i0=q.c, i1=q.esc(q.n("ShaderNodeTexNoise").outputs["Color"], (0.3, 0.3, 0.3))), x.inputs["Vector"])
        gr = q.rampa(x.outputs["Distance"], (0.0, 1.0), (0.05, 0.55), (0.16, 0.0))
        vivo = q.rampa(q.ruido(q.c, 1.3, 4, 0.6), (0.34, 0.10), (0.66, 1.0))
        _pon(q, q.mez(q.ruido(q.c, 7, 5, 0.6), (0.010, 0.007, 0.006), (0.050, 0.038, 0.034)), 0.88, 0.0, [(q.mat("SUBTRACT", 0.0, gr), 0.8, 0.10), (q.ruido(q.c, 9, 5, 0.6), 0.5, 0.05)])
        q.pon(q.mez(gr, (0.60, 0.018, 0.002), (1.0, 0.24, 0.018)), q.bsdf.inputs["Emission Color"])
        q.pon(q.mat("MULTIPLY", q.mat("ADD", 0.05, gr), q.mat("MULTIPLY", vivo, f)), q.bsdf.inputs["Emission Strength"])
        return m
    return h


def m_tela(c, brillo=0.25, trama=70, trans=0.25, sucio=0.35):
    def f(n):
        m, q = _nuevo(n)
        uv = q.n("ShaderNodeTexCoord").outputs["UV"]
        a = q.n("ShaderNodeTexWave", bands_direction="X")
        b = q.n("ShaderNodeTexWave", bands_direction="Y")
        for w in (a, b):
            w.inputs["Scale"].default_value = trama
            w.inputs["Distortion"].default_value = 0.5
            q.pon(uv, w.inputs["Vector"])
        col = q.mez(q.rampa(q.ruido(q.P, 2.6, 6, 0.65), (0.42, 0.0), (0.74, sucio)), c, q.mez(1.0, c, (0.52, 0.42, 0.33), "MULTIPLY"))
        col = q.mez(q.mat("MULTIPLY", _hueco(q, 0.20), 0.55), col, q.mez(1.0, c, (0.40, 0.32, 0.34), "MULTIPLY"))
        _pon(q, col, 0.80, 0.0, [(a.outputs["Fac"], 0.12, 0.004), (b.outputs["Fac"], 0.12, 0.004), (q.ruido(q.P, 6, 5, 0.6), 0.25, 0.02)], Sheen_Weight=brillo)
        if trans:
            t = q.n("ShaderNodeBsdfTranslucent")
            q.pon(col, t.inputs[0])
            x = q.n("ShaderNodeMixShader")
            x.inputs[0].default_value = trans
            q.pon(q.bsdf.outputs[0], x.inputs[1])
            q.pon(t.outputs[0], x.inputs[2])
            q.pon(x.outputs[0], q.t.nodes["Material Output"].inputs["Surface"])
        return m
    return f


def m_org(c1, c2, rug=0.6, esc=8.0, sss=0.12, brillo=0.0, relieve=0.4, dist=0.02, est=(1, 1, 1)):
    """Lo que creció solo: trigo, pluma, cuerno, percebe, alga."""
    def f(n):
        m, q = _nuevo(n)
        v = q.ruido(q.esc(q.c, est), esc, 6, 0.62, 0.3)
        col = q.mez(q.rampa(v, (0.32, 0.0), (0.70, 1.0)), c1, c2)
        col = q.mez(q.mat("MULTIPLY", _hueco(q, 0.09), 0.70), col, tuple(x * 0.16 for x in c1))
        _pon(q, col, rug, 0.0, [(v, relieve, dist)], Subsurface_Weight=sss, Subsurface_Scale=0.05, Coat_Weight=brillo, Coat_Roughness=0.15)
        return m
    return f


def m_atributo(rug=0.55, sss=0.15, brillo=0.0, relieve=0.25):
    """El color viene pintado en la malla."""
    def f(n):
        m, q = _nuevo(n)
        c = q.n("ShaderNodeAttribute", attribute_name="Col").outputs["Color"]
        col = q.mez(q.mat("MULTIPLY", _hueco(q, 0.07), 0.6), c, q.mez(1.0, c, (0.24, 0.19, 0.20), "MULTIPLY"))
        _pon(q, col, rug, 0.0, [(q.ruido(q.c, 24, 5, 0.6), relieve, 0.01)], Subsurface_Weight=sss, Subsurface_Scale=0.05, Coat_Weight=brillo, Coat_Roughness=0.14)
        return m
    return f


def m_gema(c, e=0.0):
    def f(n):
        m, q = _nuevo(n)
        _pon(q, c, 0.06, 0.0, [], Coat_Weight=1.0, Coat_Roughness=0.03, Transmission_Weight=0.35, IOR=1.6)
        q.pon((*c, 1.0), q.bsdf.inputs["Emission Color"])
        q.bsdf.inputs["Emission Strength"].default_value = e
        return m
    return f


def m_negro(n):
    m, q = _nuevo(n)
    _pon(q, (0.004, 0.003, 0.003), 0.9, 0.0)
    return m


ORO, ORO_O = (0.86, 0.56, 0.20), (0.085, 0.036, 0.012)
MATS = dict(
    oro=m_metal(ORO, ORO_O, 0.19, golpes=0.14),
    bronce=m_metal((0.60, 0.34, 0.13), (0.040, 0.020, 0.009), 0.24, golpes=0.20, patina=hexc("#35685c")),
    hierro=m_metal((0.30, 0.29, 0.30), (0.018, 0.014, 0.013), 0.42, oxido=0.55, golpes=0.7),
    hierro_limpio=m_metal((0.36, 0.35, 0.37), (0.020, 0.016, 0.016), 0.38, oxido=0.16, golpes=0.6),
    acero=m_metal((0.74, 0.77, 0.83), (0.040, 0.040, 0.052), 0.12, golpes=0.05),
    acero_viejo=m_metal((0.50, 0.51, 0.56), (0.024, 0.022, 0.026), 0.25, oxido=0.12, golpes=0.40),
    roble=m_roble(hexc("#2c1a10"), hexc("#7a4c2a"), 0.75, 0.75),
    roble_dentro=m_roble(hexc("#2a180e"), hexc("#6e4223"), 0.2),
    timon=m_roble(hexc("#23110a"), hexc("#74411f"), 0.45, seco=0.5),
    cera=m_cera, llama=m_llama, negro=m_negro, brasa=m_brasa(),
    grana=m_tela(hexc("#a3182c"), 0.4, 60, 0.15), cinta=m_tela(hexc("#b01c30"), 0.7, 90, 0.10, 0.15),
    lino=m_tela(hexc("#efe8da"), 0.30, 75, 0.22, 0.30),
    cuero=m_org(hexc("#2a120c"), hexc("#5c2a1a"), 0.50, 16, 0.0, 0.15, 0.6),
    pintado=m_tela(hexc("#8f1628"), 0.1, 40, 0.0, 0.6),
    trigo=m_org(hexc("#c98a2c"), hexc("#f0c768"), 0.50, 11, 0.25, 0.10, 0.4, 0.02, (4, 4, 0.7)),
    paja=m_org(hexc("#a87630"), hexc("#dcb25c"), 0.55, 9, 0.15, 0.05, 0.4, 0.01, (6, 6, 0.5)),
    pluma=m_atributo(0.62, 0.20, 0.0, 0.10), cuerno=m_atributo(0.26, 0.10, 0.65, 0.18),
    percebe=m_org(hexc("#8d8577"), hexc("#d8d0bd"), 0.72, 14, 0.10, 0.10, 0.8, 0.02),
    alga=m_org(hexc("#141d0e"), hexc("#3c4a20"), 0.42, 6, 0.10, 0.22, 0.5, 0.03),
    olivo=m_org(hexc("#33502a"), hexc("#7d9a55"), 0.42, 9, 0.15, 0.25, 0.4),
    ambar=m_gema((0.80, 0.17, 0.008), 0.30), rubi=m_gema((0.55, 0.012, 0.030), 0.25),
)


# ---------------------------------------------------------------- geometría
def enlaza(n, me, m):
    o = bpy.data.objects.new(n, me)
    o.data.materials.append(mat(m))
    bpy.context.scene.collection.objects.link(o)
    return o


def malla(n, V, C, m, suave=True, col=None, uv=None):
    me = bpy.data.meshes.new(n)
    me.from_pydata(np.asarray(V, float).tolist(), [], [list(map(int, c)) for c in C])
    if suave:
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    if col is not None:
        a = me.attributes.new("Col", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.asarray(col, F).ravel())
    if uv is not None:
        ix = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get("vertex_index", ix)
        me.uv_layers.new(name="UV").data.foreach_set("uv", np.asarray(uv, F)[ix].ravel())
    me.update()
    return enlaza(n, me, m)


def caras(nu, nv, cu=False, cv=False):
    """Cuadros de una rejilla nu × nv; cu y cv la cierran."""
    i, j = np.meshgrid(np.arange(nu if cu else nu - 1), np.arange(nv if cv else nv - 1), indexing="ij")
    i, j = i.ravel(), j.ravel()
    a, b = (i + 1) % nu, (j + 1) % nv
    return np.column_stack([i * nv + j, a * nv + j, a * nv + b, i * nv + b])


def torno(n, perfil, m, seg=72, f=None, tapas=True):
    """Gira un perfil [(radio, z)] alrededor de Z. f(ángulo, radio, z) → radio deforma. tapas=False deja un aro abierto."""
    P = np.asarray(perfil, float)
    A = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    R, Z = np.repeat(P[:, :1], seg, 1), np.repeat(P[:, 1:], seg, 1)
    T = np.repeat(A[None], len(P), 0)
    if f:
        R = f(T, R, Z)
    V = np.stack([R * np.cos(T), R * np.sin(T), Z], -1).reshape(-1, 3)
    C = caras(len(P), seg, False, True)[:, ::-1].tolist()
    if tapas and P[0, 0] > 1e-6:
        C.append(list(range(seg))[::-1])
    if tapas and P[-1, 0] > 1e-6:
        C.append([(len(P) - 1) * seg + k for k in range(seg)])
    return malla(n, V, C, m)


def suaviza(p, k=6):
    """Curva que pasa por los puntos (Catmull-Rom)."""
    p = np.asarray(p, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = q[i:i + 4]
        for t in np.linspace(0, 1, k, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])


def marcos(P, arriba=(0.02, 0.03, 1.0), cerrado=False):
    """Ejes a lo largo de un camino, sin torceduras."""
    P = np.asarray(P, float)
    T = np.gradient(P, axis=0) if not cerrado else np.roll(P, -1, 0) - np.roll(P, 1, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    u = np.cross(T[0], arriba)
    if np.linalg.norm(u) < 1e-3:
        u = np.cross(T[0], (1.0, 0, 0))
    U = []
    for t in T:
        u = u - t * (u @ t)
        u /= np.linalg.norm(u)
        U.append(u)
    U = np.array(U)
    return T, U, np.cross(T, U)


def barre(n, P, sec, m, esc=None, cerrado=False, arriba=(0.02, 0.03, 1.0), giro=None):
    """Lleva una sección 2D [(a, b)] por un camino."""
    P, S = np.asarray(P, float), np.asarray(sec, float)
    _, U, W = marcos(P, arriba, cerrado)
    e = np.ones(len(P)) if esc is None else np.broadcast_to(esc, len(P))
    if giro is not None:
        c, s = np.cos(giro)[:, None], np.sin(giro)[:, None]
        U, W = U * c + W * s, W * c - U * s
    V = P[:, None] + (U[:, None] * S[None, :, :1] + W[:, None] * S[None, :, 1:]) * e[:, None, None]
    k = len(S)
    C = caras(len(P), k, cerrado, True).tolist()
    if not cerrado:
        C += [list(range(k)), [(len(P) - 1) * k + i for i in range(k)][::-1]]
    return malla(n, V.reshape(-1, 3), C, m)


def tubo(n, P, r, m, lados=14, cerrado=False):
    a = np.linspace(0, 2 * math.pi, lados, endpoint=False)
    r = np.asarray(r, float)
    e = r if r.ndim else np.full(len(P), float(r))
    return barre(n, P, np.column_stack([np.cos(a), np.sin(a)]), m, e, cerrado)


def bisela(o, w, seg=3, ang=35):
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit, b.harden_normals = w, seg, "ANGLE", math.radians(ang), True
    return o


def tabla(n, l, a, e, m="roble", bis=0.016, tosco=0.007, nx=22, sem=0):
    """Tabla de largo l (X), alto a (Z) y grueso e (Y), con los cantos vivos comidos por el uso."""
    X, Z = np.linspace(-l / 2, l / 2, nx), np.linspace(-a / 2, a / 2, 5)
    V, ix = [], {}

    def v(i, j, k):
        if (i, j, k) not in ix:
            p = Vector((X[i], (-e / 2, e / 2)[j], Z[k]))
            w = Vector((p.x * 1.6 + sem * 3.1, p.y * 4 + sem * 1.7, p.z * 4 - sem))
            p = p + noise.noise_vector(w) * tosco * 2 + noise.noise_vector(w * 4) * tosco * 0.7
            ix[(i, j, k)] = len(V)
            V.append(p)
        return ix[(i, j, k)]
    C = []
    for i in range(nx - 1):
        for k in range(4):
            C.append([v(i, 0, k), v(i + 1, 0, k), v(i + 1, 0, k + 1), v(i, 0, k + 1)])
            C.append([v(i, 1, k), v(i, 1, k + 1), v(i + 1, 1, k + 1), v(i + 1, 1, k)])
        C.append([v(i, 0, 4), v(i + 1, 0, 4), v(i + 1, 1, 4), v(i, 1, 4)])
        C.append([v(i, 0, 0), v(i, 1, 0), v(i + 1, 1, 0), v(i + 1, 0, 0)])
    for k in range(4):
        C.append([v(0, 0, k), v(0, 0, k + 1), v(0, 1, k + 1), v(0, 1, k)])
        C.append([v(nx - 1, 0, k), v(nx - 1, 1, k), v(nx - 1, 1, k + 1), v(nx - 1, 0, k + 1)])
    return bisela(malla(n, V, C, m), bis, 3, 50)


def placa(n, contornos, grueso, m, bis=0.012, res=2):
    """Lámina recortada en el plano XY, con agujeros: el primer contorno es el de afuera."""
    cu = bpy.data.curves.new(n, "CURVE")
    cu.dimensions, cu.fill_mode = "2D", "BOTH"
    cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset = max(1e-4, grueso / 2 - bis), bis, res, -bis
    for c in contornos:
        sp = cu.splines.new("POLY")
        sp.points.add(len(c) - 1)
        for p, (x, y) in zip(sp.points, c):
            p.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    t = bpy.data.objects.new(n, cu)
    bpy.context.scene.collection.objects.link(t)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(t)
    me.materials.clear()
    return enlaza(n, me, m)


def bola(n, r, m, seg=32, esc=(1, 1, 1)):
    a = np.linspace(0, math.pi, seg // 2 + 1)
    o = torno(n, [(max(1e-7, math.sin(t)) * r, -math.cos(t) * r) for t in a], m, seg)
    o.matrix_world = Matrix.Diagonal((*esc, 1))
    return o


def pone(o, loc=(0, 0, 0), rot=(0, 0, 0), esc=None, padre=None):
    """rot en grados, orden XYZ."""
    M = Matrix.Translation(loc) @ (Matrix.Rotation(math.radians(rot[2]), 4, "Z") @ Matrix.Rotation(math.radians(rot[1]), 4, "Y") @ Matrix.Rotation(math.radians(rot[0]), 4, "X"))
    if esc is not None:
        M = M @ Matrix.Diagonal((*((esc,) * 3 if np.isscalar(esc) else esc), 1))
    o.matrix_world = (padre @ M if padre is not None else M) @ o.matrix_world
    return o


def mueve(L, loc=(0, 0, 0), rot=(0, 0, 0), esc=None):
    """Mueve un grupo entero."""
    for o in L:
        pone(o, loc, rot, esc)
    return L


def orienta(o, p, n, giro=0.0):
    """Pone el Z del objeto a lo largo de n, en p."""
    q = Vector(n).to_track_quat("Z", "Y").to_matrix().to_4x4()
    o.matrix_world = Matrix.Translation(p) @ q @ Matrix.Rotation(giro, 4, "Z") @ o.matrix_world
    return o


def clavo(p, n=(0, -1, 0), r=0.042, m="hierro"):
    return orienta(torno("clavo", [(r * 1.12, 0), (r * 1.10, r * 0.16), (r * 0.94, r * 0.46), (r * 0.62, r * 0.72), (r * 0.24, r * 0.84), (1e-6, r * 0.86)], m, 14), p, n, g.uniform(0, 6))


# ---------------------------------------------------------------- piezas que se repiten
def llama(p, h=0.55, r=0.13, lado=0.0):
    z = np.linspace(0, 1, 34)
    w = (np.sin(np.clip(z * 1.02, 0, 1) ** 0.62 * math.pi) ** 0.92) * (1 - 0.42 * z) * 1.12
    o = torno("llama", [(max(1e-6, r / h * a), b) for a, b in zip(w, z)], "llama", 40)
    me = o.data
    for v in me.vertices:
        v.co.x += lado * v.co.z ** 2.2 + 0.018 * math.sin(v.co.z * 9)
    return pone(o, p, (0, 0, 0), h)


CERA, MARCA = hexc("#e6cd97"), hexc("#97142a")


def vela(h, r, marcas=(), gotas=9, sem=1, enc=1.0, llamar=True, base=0.0, fh=0.55):
    """Vela marcada: cada raya es una hora de guardia. Escurre cera y brilla por dentro."""
    k = np.random.default_rng(sem)
    nz, na = 150, 120
    z = np.linspace(0, h, nz)
    a = np.linspace(0, 2 * math.pi, na, endpoint=False)
    A, Z = np.meshgrid(a, z)
    R = np.full(A.shape, r) * (1 + 0.012 * np.sin(A * 2 + sem) + 0.010 * np.sin(Z * 5 + A))
    borde = h * (1 + 0.0 * A)
    for _ in range(gotas):
        t, w = k.uniform(0, 2 * math.pi), k.uniform(0.10, 0.20) * 0.32 / r
        largo = k.uniform(0.18, 0.95) * min(h, 1.5)
        fin = h - largo
        d = np.angle(np.exp(1j * (A - t)))
        s = np.exp(-(d / w) ** 2)
        cae = 1 / (1 + np.exp(-(Z - fin) / 0.018))
        gota = np.exp(-((Z - fin - 0.045) / 0.055) ** 2) * 0.55
        R += s * (cae * (0.50 + 0.5 * (Z - fin) / largo) + gota) * r * 0.17
    col = np.ones((nz, na, 4), F)
    col[..., :3] = CERA
    for zm in marcas:
        f = np.exp(-((Z - zm * h) / 0.017) ** 4)
        R -= f * 0.022
        col[..., :3] = col[..., :3] * (1 - f[..., None]) + np.array(MARCA) * f[..., None]
    col[..., 3] = 0.02 + enc * 0.62 * np.exp(-((h - Z) / (0.30 + 0.17 * h)) ** 1.25)
    V = [np.stack([R * np.cos(A), R * np.sin(A), Z], -1).reshape(-1, 3)]
    # borde fundido y poza de cera alrededor del pabilo
    cie = [(0.93, 0.028), (0.82, 0.030), (0.70, -0.012), (0.52, -0.070), (0.30, -0.092), (0.10, -0.094)]
    for e, dz in cie:
        V.append(np.column_stack([R[-1] * e * np.cos(a), R[-1] * e * np.sin(a), np.full(na, h + dz * r / 0.32)]))
    cc = np.ones((na * len(cie), 4), F)
    cc[:, :3] = CERA
    cc[:, 3] = 0.25 + 0.85 * enc
    V = np.vstack([*V, [(0, 0, h - 0.094 * r / 0.32)]])
    col = np.vstack([col.reshape(-1, 4), cc, cc[-1:]])
    n = nz + len(cie)
    C = caras(n, na, False, True)[:, ::-1].tolist() + [[(n - 1) * na + i, n * na, (n - 1) * na + (i + 1) % na][::-1] for i in range(na)] + [list(range(na))]
    out = [malla("vela", V, C, "cera", col=col)]
    p = suaviza([(0, 0, h - 0.10), (0.004, 0, h + 0.05), (0.022, 0.0, h + 0.13)], 5)
    out.append(tubo("pabilo", p, np.linspace(0.024, 0.016, len(p)), "negro", 8))
    if llamar:
        out.append(llama((0.015, 0, h + 0.045), fh, fh * 0.25, 0.10))
    return mueve(out, (0, 0, base))


def luz(p, w, r=0.10, c=(1.0, 0.50, 0.17)):
    d = bpy.data.lights.new("lumbre", "POINT")
    d.energy, d.color, d.shadow_soft_size = w, c, r
    o = bpy.data.objects.new("lumbre", d)
    o.location = p
    bpy.context.scene.collection.objects.link(o)
    return o


def cinta(P, ancho, m="cinta", grueso=0.012, arriba=(0, 0, 1.0), giro=None, uv=2.0):
    """Listón que sigue un camino."""
    s = [(-ancho / 2, -grueso / 2), (ancho / 2, -grueso / 2), (ancho / 2, grueso / 2), (-ancho / 2, grueso / 2)]
    o = barre("cinta", P, s, m, None, False, arriba, giro)
    return o


# ---------------------------------------------------------------- objetos
def llave():
    t = np.linspace(0, 2 * math.pi, 96, endpoint=False)
    L = []
    # el anillo es una lumbre: gota de oro con su flama adentro
    ar = np.column_stack([np.sin(t) * 0.55, 0 * t, np.cos(t) * 0.58])
    L.append(tubo("anillo", ar, 0.088 + 0.006 * np.cos(t * 8), "bronce", 24, True))
    for a in (0, 90, -90):
        r = math.radians(a)
        L.append(pone(bola("bola", 0.080, "oro"), (math.sin(r) * 0.70, 0, math.cos(r) * 0.73)))
    f = suaviza([(0.06, 0.53), (0.075, 0.34), (0.19, 0.17), (0.27, -0.02), (0.25, -0.22), (0.13, -0.37), (0.06, -0.42), (0.06, -0.56), (-0.06, -0.56), (-0.06, -0.42), (-0.14, -0.36), (-0.26, -0.20), (-0.26, 0.0), (-0.17, 0.17), (-0.04, 0.31), (0.06, 0.53)], 7)[:-1]
    hu = suaviza([(0.02, 0.17), (0.075, 0.03), (0.115, -0.09), (0.075, -0.22), (0.0, -0.26), (-0.075, -0.22), (-0.115, -0.09), (-0.055, 0.04), (0.02, 0.17)], 5)[:-1]
    L.append(pone(placa("flama", [f, hu], 0.13, "oro", 0.034), (0, 0, 0.0), (90, 0, 0)))
    # cuello, caña y remates torneados
    def anillos(z, r):
        return [(r, z - 0.07), (r * 1.55, z - 0.055), (r * 1.75, z - 0.02), (r * 1.55, z + 0.015), (r * 1.15, z + 0.028), (r * 1.45, z + 0.05), (r * 1.45, z + 0.075), (r, z + 0.09)]
    c = 0.082
    perfil = [(1e-6, -2.34), (0.045, -2.33), (0.062, -2.28), (c, -2.22), *anillos(-2.12, c), *anillos(-1.48, c), *anillos(-0.92, c), (c * 1.1, -0.74), (0.135, -0.68), (0.16, -0.62), (0.13, -0.55), (0.09, -0.50)]
    L.append(torno("cana", perfil, "bronce", 40))
    # la guarda copia unas almenas
    d = [(0.05, -1.60), (0.62, -1.60), (0.62, -1.74), (0.47, -1.74), (0.47, -1.81), (0.62, -1.81), (0.62, -1.96), (0.47, -1.96), (0.47, -2.02), (0.62, -2.02), (0.62, -2.09), (0.05, -2.09)]
    cr = [(0.20, -1.72), (0.27, -1.72), (0.27, -1.80), (0.35, -1.80), (0.35, -1.87), (0.27, -1.87), (0.27, -1.96), (0.20, -1.96), (0.20, -1.87), (0.13, -1.87), (0.13, -1.80), (0.20, -1.80)]
    L.append(pone(placa("guarda", [d, cr], 0.13, "bronce", 0.018), (0, 0, 0), (90, 0, 0)))
    # hilo rojo, como el de las cartas de las ruinas
    a = np.linspace(0, 2 * math.pi * 4.6, 150)
    P = np.column_stack([np.cos(a) * 0.112, np.sin(a) * 0.112, -0.80 + a / a[-1] * 0.085 - 0.03])
    L.append(tubo("hilo", P, 0.017, "cinta", 8))
    for s, dx in ((1, 0.34), (-1, 0.22)):
        q = suaviza([(0.09 * s, -0.09, -0.80), (0.17 * s, -0.17, -0.90), (0.15 * s + 0.05, -0.16, -1.10), (dx * s, -0.13, -1.30)], 8)
        L.append(tubo("cabo", q, 0.017, "cinta", 8))
    return dict(L=mueve(L, (0, 0, 0.9), (0, 0, 0)), giro=(0, 45, 0), az=-20, el=8)


def cadena(P, r, m, n):
    """Eslabones a lo largo de una curva."""
    P = np.asarray(P, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    out = []
    t = np.linspace(0, 2 * math.pi, 24, endpoint=False)
    el = np.column_stack([np.cos(t) * r * 0.62, 0 * t, np.sin(t) * r])
    for i in range(n):
        u = (i + 0.5) / n * s[-1]
        p = np.array([np.interp(u, s, P[:, k]) for k in range(3)])
        d = np.array([np.interp(min(u + 0.01, s[-1]), s, P[:, k]) - np.interp(max(u - 0.01, 0), s, P[:, k]) for k in range(3)])
        out.append(orienta(tubo("eslabon", el, r * 0.20, m, 8, True), p, d, math.pi / 2 * (i % 2)))
    return out


def plato(r, m="bronce", h=0.12):
    return torno("plato", [(1e-6, 0), (r * 0.62, 0), (r * 0.66, 0.02), (r * 0.80, 0.035), (r * 0.96, h * 0.8), (r, h), (r * 0.985, h + 0.028), (r * 0.94, h + 0.018), (r * 0.80, 0.085), (r * 0.60, 0.060), (1e-6, 0.055)], m, 80)


def charco(r, z, sem=3):
    """Cera que se derramó alrededor del pie."""
    f = lambda t, R, Z: R * (1 + 0.16 * np.sin(t * 3 + sem) + 0.10 * np.sin(t * 5 - sem) + 0.06 * np.sin(t * 9))
    o = torno("charco", [(r, 0), (r * 1.01, 0.018), (r * 0.94, 0.040), (r * 0.70, 0.052), (1e-6, 0.056)], "cera", 90, f)
    a = o.data.attributes.new("Col", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.tile(np.array([*CERA, 0.22], F), len(o.data.vertices)))
    return pone(o, (0, 0, z))


def v5():
    L = [plato(0.86), charco(0.60, 0.056)]
    L += vela(0.40, 0.40, (), 7, 3, 1.2, base=0.07, fh=0.62)
    return dict(L=L, az=-20, el=20, luces=[((0, -0.1, 0.95), 9)], halo=0.5)


def v15():
    L = [plato(0.74, "hierro_limpio"), charco(0.44, 0.056, 5)]
    t = np.linspace(-0.62 * math.pi, 0.62 * math.pi, 40)
    L.append(barre("asa", np.column_stack([0.86 + np.cos(t) * 0.25, 0 * t, 0.20 + np.sin(t) * 0.20]), [(-0.055, -0.016), (0.055, -0.016), (0.055, 0.016), (-0.055, 0.016)], "hierro_limpio", arriba=(0, 1, 0)))
    L += vela(0.98, 0.315, (), 9, 5, 1.0, base=0.07, fh=0.60)
    return dict(L=L, az=-24, el=14, luces=[((0, -0.1, 1.5), 9)], halo=0.5)


def pie_hierro(r=0.62, h=0.30):
    """Candelero de barco: plato alto sobre tres patas forjadas."""
    L = [pone(plato(r * 0.86, "hierro_limpio", 0.10), (0, 0, h)), torno("nudo", [(0.05, h * 0.30), (0.12, h * 0.42), (0.14, h * 0.60), (0.09, h * 0.85), (0.20, h), (0.20, h + 0.03)], "hierro_limpio", 32)]
    for i in range(3):
        a = math.radians(90 + 120 * i + 30)
        c, s = math.cos(a), math.sin(a)
        p = suaviza([(0.03 * c, 0.03 * s, h * 0.72), (0.30 * c, 0.30 * s, h * 0.72), (r * 0.82 * c, r * 0.82 * s, 0.05), (r * 1.02 * c, r * 1.02 * s, 0.045), (r * 1.05 * c, r * 1.05 * s, 0.12)], 7)
        L.append(tubo("pata", p, np.linspace(0.055, 0.034, len(p)), "hierro_limpio", 10))
    return L


def v60():
    L = pie_hierro(0.60, 0.26) + [charco(0.38, 0.315, 2)]
    L += vela(1.40, 0.27, (0.52,), 9, 11, 1.0, base=0.32, fh=0.60)
    return dict(L=L, az=-24, el=10, luces=[((0, -0.1, 2.2), 10)], halo=0.5)


def v180():
    base = [(0.62, 0), (0.64, 0.05), (0.60, 0.10), (0.40, 0.15), (0.22, 0.20), (0.16, 0.27), (0.24, 0.33), (0.26, 0.38), (0.16, 0.44), (0.14, 0.50), (0.30, 0.56), (0.50, 0.60), (0.54, 0.66), (0.50, 0.67), (0.30, 0.62), (1e-6, 0.62)]
    L = [torno("pie", base, "bronce", 80), charco(0.34, 0.63, 4)]
    L += vela(1.72, 0.27, (0.24, 0.48, 0.72), 10, 21, 1.0, base=0.64, fh=0.62)
    return dict(L=L, az=-24, el=8, luces=[((0, -0.1, 2.9), 11)], halo=0.5)


def v480():
    L = [torno("aro", [(0.66, 0), (0.74, 0.02), (0.74, 0.16), (0.66, 0.19), (0.56, 0.19), (0.56, 0.0)], "hierro_limpio", 80), charco(0.62, 0.05, 1)]
    for i in range(6):
        a = math.radians(60 * i + 10)
        c, s = math.cos(a), math.sin(a)
        p = suaviza([(0.71 * c, 0.71 * s, 0.10), (0.75 * c, 0.75 * s, 0.42), (0.62 * c, 0.62 * s, 0.62), (0.555 * c, 0.555 * s, 0.80)], 7)
        L.append(tubo("garra", p, np.linspace(0.050, 0.022, len(p)), "hierro_limpio", 10))
        L.append(clavo((0.745 * c, 0.745 * s, 0.10), (c, s, 0), 0.05, "oro"))
    ma = [0.17 + 0.098 * i for i in range(8)]
    L += vela(2.15, 0.50, ma, 13, 31, 1.0, base=0.05, fh=0.86)
    for i, z in enumerate(ma):
        for a in (-118, -62):
            t = math.radians(a)
            L.append(clavo((0.505 * math.cos(t), 0.505 * math.sin(t), 0.05 + z * 2.15), (math.cos(t), math.sin(t), 0), 0.034, "oro"))
    return dict(L=L, az=-22, el=9, luces=[((0, -0.12, 2.75), 16)], halo=0.5)


def cosecha():
    """Gavilla de trigo maduro amarrada con listón."""
    L = []
    k = np.random.default_rng(12)
    grano = bola("grano", 1, "trigo", 14)
    grano.scale = (1, 1, 1)
    me = grano.data
    bpy.data.objects.remove(grano)
    n = 74
    for i in range(n):
        rr, a = math.sqrt((i + 0.5) / n), i * 2.39996
        dx, dy = rr * math.cos(a), rr * math.sin(a)
        alto = 1.02 + 0.34 * (1 - rr ** 1.5) + k.uniform(-0.08, 0.08)
        P = suaviza([(dx * 0.40, dy * 0.30, -0.98 + 0.10 * rr + k.uniform(-0.05, 0.05)), (dx * 0.15, dy * 0.13, -0.12), (dx * 0.17, dy * 0.14, 0.10), (dx * 0.52, dy * 0.42, 0.70 * alto), (dx * 0.86, dy * 0.66, alto - 0.10 * rr)], 6)
        L.append(tubo("cana", P, 0.0135, "paja", 6))
        # la espiga se dobla hacia afuera con su propio peso
        T = P[-1] - P[-2]
        T /= np.linalg.norm(T)
        dob = np.array([dx, dy, -0.5 * rr]) * 0.5
        Q = suaviza([P[-1], P[-1] + T * 0.17 + dob * 0.02, P[-1] + T * 0.32 + dob * 0.09, P[-1] + T * 0.45 + dob * 0.19], 5)
        D, U, W = marcos(Q)
        gi = k.uniform(0, 3.1)
        u, w = U * math.cos(gi) + W * math.sin(gi), W * math.cos(gi) - U * math.sin(gi)
        for j in range(0, len(Q)):
            for s in (-1, 1):
                for s2 in ((-0.6, 0.6) if j % 2 else (0,)):
                    e = 1 - 0.45 * (j / len(Q)) ** 2
                    c = Q[j] + (u[j] * s * 0.036 + w[j] * s2 * 0.036) * e
                    d = D[j] + u[j] * s * 0.42 + w[j] * s2 * 0.35
                    o = bpy.data.objects.new("g", me)
                    bpy.context.scene.collection.objects.link(o)
                    o.scale = (0.026 * e, 0.030 * e, 0.054 * e)
                    o.rotation_mode = "QUATERNION"
                    o.rotation_quaternion = Vector(d).to_track_quat("Z", "Y")
                    o.location = c
                    if (j + (s > 0)) % 2 == 0 and s2 == 0:
                        d = d / np.linalg.norm(d)
                        b = suaviza([c + d * 0.04, c + d * 0.20 + T * 0.03, c + d * 0.30 + T * 0.13], 4)
                        L.append(tubo("barba", b, np.linspace(0.0052, 0.0018, len(b)), "trigo", 5))
    t = np.linspace(0, 2 * math.pi, 60, endpoint=False)
    for z, r in ((-0.075, 0.172), (0.0, 0.163), (0.072, 0.170)):
        o = barre("liston", np.column_stack([np.cos(t) * r, np.sin(t) * r * 0.88, z + 0.012 * np.sin(t * 2 + z * 40)]), [(-0.046, -0.010), (0.046, -0.010), (0.046, 0.010), (-0.046, 0.010)], "cinta", None, True, (1.0, 0, 0))
        L.append(o)
    L.append(pone(bola("nudo", 0.072, "cinta", 24, (1.1, 0.8, 1.0)), (0.03, -0.17, 0.0)))
    for s, x, z in ((1, 0.34, -0.52), (-1, -0.24, -0.62)):
        P = suaviza([(0.03, -0.20, 0.0), (0.03 + 0.12 * s, -0.27, -0.10), (0.03 + 0.10 * s, -0.27, -0.30), (x, -0.25, z)], 8)
        L.append(cinta(P, 0.105, "cinta", 0.010, (0, -1, 0.1), np.linspace(0, 0.9 * s, len(P))))
    for s in (1, -1):
        P = suaviza([(0.03, -0.20, 0.0), (0.03 + 0.16 * s, -0.27, 0.13), (0.03 + 0.27 * s, -0.24, 0.10), (0.03 + 0.20 * s, -0.22, -0.02), (0.03, -0.21, 0.0)], 7)
        L.append(cinta(P, 0.095, "cinta", 0.010, (0, -1, 0.0)))
    return dict(L=L, az=-14, el=10)


def pluma(l, a, comba=0.10, punta=0.6, sem=0, punta_c=0.70, claro=hexc("#e9dfcf"), osc=hexc("#6e5c50"), oro=hexc("#3a2a24")):
    """Una pluma a lo largo de X, plana en XY, con su cañón y las barbas en diagonal."""
    k = np.random.default_rng(sem)
    nu, nv = 46, 17
    u, v = np.linspace(0, 1, nu), np.linspace(-1, 1, nv)
    U, W = np.meshgrid(u, v, indexing="ij")
    an = a * np.minimum(1, (U / 0.16) ** 0.7) * np.sqrt(np.clip(1 - np.clip((U - punta) / (1 - punta), 0, 1) ** 2.3, 0, 1))
    an = np.maximum(an, 0.003) * np.where(W > 0, 1.0, 0.72)
    muesca = 1 - 0.34 * np.exp(-((U - k.uniform(0.55, 0.8)) / 0.022) ** 2) * (np.abs(W) > 0.5) * (W * k.choice([-1, 1]) > 0)
    X = U * l
    Y = W * an * muesca + comba * l * U ** 2
    Z = 0.022 * (1 - W ** 2) + 0.05 * l * np.sin(U * math.pi) - 0.02 * np.abs(W)
    barba = 0.5 + 0.5 * np.sin((U * l - np.abs(W) * an * 1.2) * 150)
    c = np.array(claro) * (1 - (U[..., None] ** 3) * 0.0)
    ba = np.clip(1 - U / 0.35, 0, 1)[..., None]
    pu = np.clip((U - punta_c) / 0.20, 0, 1)[..., None]
    c = c * (1 - ba * 0.75) + np.array(osc) * ba * 0.75
    c = c * (1 - pu) + np.array(oro) * pu
    c = c * (0.80 + 0.20 * barba[..., None])
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    o = malla("pluma", V, caras(nu, nv), "pluma", col=np.column_stack([c.reshape(-1, 3), np.ones(nu * nv)]))
    s = o.modifiers.new("s", "SOLIDIFY")
    s.thickness = 0.010
    r = np.column_stack([u * l, comba * l * u ** 2, 0.030 + 0.05 * l * np.sin(u * math.pi)])
    q = tubo("canon", r[:-2], np.linspace(0.016, 0.004, nu - 2), "pluma", 6)
    a_ = q.data.attributes.new("Col", "FLOAT_COLOR", "POINT")
    a_.data.foreach_set("color", np.tile(np.array([*hexc("#e8d9b4"), 1], F), len(q.data.vertices)))
    return [o, q]


def ala(lado):
    """Ala abierta: remeras largas, secundarias y tres hileras de cobertoras que se enciman."""
    L = []
    hil = [(8, 1.30, 0.60, 14, 100, 0.150, 0.00), (8, 0.88, 0.42, 10, 106, 0.130, 0.045), (8, 0.56, 0.30, 8, 110, 0.110, 0.085), (7, 0.32, 0.20, 6, 112, 0.088, 0.120)]
    for f, (n, l0, l1, a0, a1, an, dz) in enumerate(hil):
        for i in range(n):
            t = i / (n - 1)
            # el hombro avanza por el hueso del ala: del cuerpo a la muñeca
            x, y = 0.05 + 0.50 * (1 - t) ** 0.8, 0.02 + 0.44 * (1 - t) ** 0.9
            ang = a0 + (a1 - a0) * (1 - t) ** 1.0
            l = l1 + (l0 - l1) * (1 - t) ** 0.75
            P = pluma(l, an * (0.75 + 0.25 * (1 - t)), -0.06, 0.55, f * 20 + i, (0.66, 0.74, 0.80, 0.84)[f])
            mueve(P, (x, y, dz + 0.012 * (n - i)), (6, 0, ang - 26))
            L += P
    h = tubo("hueso", suaviza([(0.0, -0.05, 0.10), (0.22, 0.10, 0.13), (0.45, 0.36, 0.13), (0.60, 0.52, 0.11)], 8), np.linspace(0.075, 0.040, 25), "pluma", 14)
    a_ = h.data.attributes.new("Col", "FLOAT_COLOR", "POINT")
    a_.data.foreach_set("color", np.tile(np.array([*hexc("#efe4cf"), 1], F), len(h.data.vertices)))
    L.append(h)
    if lado < 0:
        mueve(L, esc=(-1, 1, 1))
    return L


def viento():
    """Herradura con alas: camino rápido."""
    t = np.radians(np.linspace(-146, 146, 90))
    P = np.column_stack([np.sin(t) * 0.64, -np.cos(t) * 0.70, 0 * t])
    an = 0.172 * (1 - 0.38 * np.abs(t / t.max()) ** 2.2)
    s = np.array([(-1, -0.052), (-0.92, -0.062), (0.92, -0.062), (1, -0.052), (1, 0.045), (0.90, 0.062), (0.42, 0.062), (0.32, 0.030), (0.10, 0.030), (0.0, 0.062), (-0.90, 0.062), (-1, 0.045)])
    T, U, W = marcos(P, (0, 0, 1.0))
    V = P[:, None] + U[:, None] * (s[None, :, :1] * an[:, None, None]) + np.array([0, 0, 1.0])[None, None] * s[None, :, 1:]
    C = caras(len(P), len(s), False, True).tolist() + [list(range(len(s))), [(len(P) - 1) * len(s) + i for i in range(len(s))][::-1]]
    L = [bisela(malla("herradura", V.reshape(-1, 3), C, "acero_viejo", True), 0.010, 2, 30)]
    for a in (-112, -84, -56, -28, 28, 56, 84, 112):
        r = math.radians(a)
        i = int(np.argmin(abs(t - r)))
        c = P[i] + U[i] * 0.21 * an[i]
        L.append(pone(tabla("agujero", 0.058, 0.03, 0.036, "negro", 0.004, 0, 3), (c[0], c[1], 0.028), (90, 0, a)))
        L.append(orienta(torno("clavo", [(0.030, 0), (0.030, 0.012), (0.018, 0.024), (1e-6, 0.026)], "hierro_limpio", 4), (c[0], c[1], 0.034), (0, 0, 1), r + 0.78))
    for x in (1, -1):
        A = ala(x)
        mueve(A, (0.44 * x, -0.10, -0.17))
        L += A
    mueve(L, rot=(90, 0, 0))
    return dict(L=L, az=0, el=4)


def hoja_espada(l, a, e):
    """Hoja de dos filos con canal al centro. A lo largo de Z."""
    z = np.r_[np.linspace(0, l * 0.86, 40), l * 0.86 + (l * 0.14) * (1 - (1 - np.linspace(0.04, 1, 18)) ** 1.6)]
    w = a * (1 - 0.30 * z / l) * np.where(z > l * 0.86, np.sqrt(np.clip(1 - np.clip((z - l * 0.86) / (l * 0.14), 0, 1) ** 1.7, 1e-5, 1)), 1)
    can = np.clip(1 - (z / (l * 0.66)) ** 8, 0, 1)
    S = []
    for zz, ww, cc in zip(z, w, can):
        q = [(-1, 0), (-0.80, 0.30), (-0.34, 0.92), (-0.24, 1 - 0.62 * cc), (0.0, 1 - 0.72 * cc), (0.24, 1 - 0.62 * cc), (0.34, 0.92), (0.80, 0.30), (1, 0), (0.80, -0.30), (0.34, -0.92), (0.24, -1 + 0.62 * cc), (0.0, -1 + 0.72 * cc), (-0.24, -1 + 0.62 * cc), (-0.34, -0.92), (-0.80, -0.30)]
        S.append([(x * ww, y * e * (0.35 + 0.65 * ww / a), zz) for x, y in q])
    V = np.array(S)
    n = V.shape[1]
    return malla("hoja", V.reshape(-1, 3), caras(len(z), n, False, True)[:, ::-1].tolist() + [list(range(n)), [(len(z) - 1) * n + i for i in range(n)][::-1]], "acero", False)


def filo():
    """Espada recién afilada."""
    L = [hoja_espada(2.45, 0.165, 0.040)]
    t = np.linspace(-1, 1, 41)
    P = np.column_stack([t * 0.60, 0 * t, 0.10 * np.abs(t) ** 2.4 - 0.06])
    a = np.linspace(0, 2 * math.pi, 18, endpoint=False)
    L.append(barre("cruz", P, np.column_stack([np.cos(a) * 0.070, np.sin(a) * 0.062]), "oro", 1.25 - 0.45 * np.abs(t) + 0.35 * np.abs(t) ** 10, False, (0, 1, 0)))
    for s in (-1, 1):
        L.append(pone(bola("remate", 0.092, "oro", 28), (0.635 * s, 0, 0.052)))
    L.append(pone(tabla("escudete", 0.30, 0.20, 0.20, "oro", 0.03, 0, 4), (0, 0, -0.05)))
    for s in (-1, 1):
        L.append(pone(bola("ojo", 0.058, "rubi", 24, (1, 0.6, 1)), (0, 0.104 * s, -0.05)))
    # puño de cuero con alambre
    z = np.linspace(-0.13, -0.76, 60)
    L.append(torno("puno", [(0.078 + 0.016 * math.sin((zz + 0.13) / -0.63 * math.pi) + 0.006 * math.sin(zz * 95), zz) for zz in z[::-1]], "cuero", 36))
    b = np.linspace(0, 2 * math.pi * 8, 220)
    q = b / b[-1]
    L.append(tubo("alambre", np.column_stack([np.cos(b) * (0.087 + 0.016 * np.sin(q * math.pi)), np.sin(b) * (0.087 + 0.016 * np.sin(q * math.pi)), -0.15 - q * 0.59]), 0.0085, "oro", 6))
    for zz in (-0.13, -0.77):
        L.append(torno("virola", [(0.092, zz - 0.022), (0.108, zz - 0.010), (0.108, zz + 0.010), (0.092, zz + 0.022)], "oro", 36))
    L.append(pone(torno("pomo", [(1e-6, -0.075), (0.09, -0.075), (0.165, -0.045), (0.185, 0), (0.165, 0.045), (0.09, 0.075), (1e-6, 0.075)], "oro", 48), (0, 0, -0.92), (90, 0, 0)))
    for s in (-1, 1):
        L.append(pone(bola("piedra", 0.075, "rubi", 28, (1, 0.45, 1)), (0, 0.075 * s, -0.92)))
    return dict(L=mueve(L, rot=(0, 0, 24)), giro=(0, 45, 0), az=-8, el=6, destello=(0.655, 0.345))


def contorno_escudo(w, h, n=26):
    """Escudo de caballero: hombros rectos y punta."""
    t = np.linspace(0, 1, n)
    der = np.column_stack([w * np.cos(t * math.pi / 2) ** 0.62, h * 0.30 - (h * 1.0) * t ** 1.10])
    arr = [(-w * 0.985, h * 0.62), (-w * 0.5, h * 0.655), (0, h * 0.70), (w * 0.5, h * 0.655), (w * 0.985, h * 0.62)]
    return np.vstack([arr, der[:-1], der[::-1] * [-1, 1]])


def comba(L, r=2.3):
    """Dobla lo plano (XY) sobre un cilindro vertical y un poco a lo alto."""
    for o in L:
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            p.z -= (p.x ** 2) / r * 0.85 + (p.y ** 2) / r * 0.16
            v.co = p
        o.matrix_world = Matrix.Identity(4)
        o.data.update()
    return L


def subdivide(o, corte=0.07):
    """Afina las caras grandes para poder combarlas."""
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.triangulate(b, faces=b.faces)
    for _ in range(6):
        e = [x for x in b.edges if x.calc_length() > corte]
        if not e:
            break
        bmesh.ops.subdivide_edges(b, edges=e, cuts=1)
        bmesh.ops.triangulate(b, faces=[f for f in b.faces if len(f.verts) > 3])
    b.to_mesh(o.data)
    b.free()
    return o


def temple():
    """Escudo templado: campo grana con la lumbre de oro y el filo todavía caliente."""
    E = contorno_escudo(0.95, 1.18)
    I = contorno_escudo(0.82, 1.03) + [0, 0.012]
    campo = subdivide(placa("campo", [E * 0.965], 0.10, "pintado", 0.012))
    aro = subdivide(placa("aro", [E, I], 0.17, "acero_viejo", 0.030))
    f = suaviza([(0.02, 0.62), (0.07, 0.36), (0.30, 0.13), (0.37, -0.12), (0.27, -0.36), (0.0, -0.50), (-0.28, -0.36), (-0.37, -0.10), (-0.27, 0.10), (-0.22, 0.27), (-0.11, 0.12), (-0.05, 0.30), (0.02, 0.62)], 8)[:-1]
    h = suaviza([(0.03, 0.14), (0.13, -0.04), (0.16, -0.18), (0.09, -0.32), (0.0, -0.37), (-0.10, -0.32), (-0.15, -0.17), (-0.09, -0.05), (-0.04, -0.12), (0.03, 0.14)], 6)[:-1]
    lum = subdivide(pone(placa("lumbre", [f, h], 0.10, "oro", 0.026), (0, 0.10, 0.075)), 0.06)
    L = comba([campo, aro, lum])
    n = 26
    M = (E + I) / 2
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([M, M[:1]]), axis=0), axis=1))]
    C = np.vstack([M, M[:1]])
    for i in range(n):
        u = i / n * s[-1]
        x, y = np.interp(u, s, C[:, 0]), np.interp(u, s, C[:, 1])
        z = 0.085 - (x * x) / 2.3 * 0.85 - (y * y) / 2.3 * 0.16
        L.append(clavo((x, y, z), (0.7 * x, 0.12 * y, 1), 0.046, "oro"))
    mueve(L, rot=(90, 0, 0))
    return dict(L=L, az=-15, el=6)


def tregua():
    """Bandera blanca en asta de lanza, con su ramo de olivo."""
    L = [tubo("asta", suaviza([(0, 0, -1.12), (0.012, 0, 0), (0, 0, 1.12)], 12), 0.050, "timon", 18)]
    L.append(torno("casquillo", [(0.048, 1.06), (0.066, 1.08), (0.066, 1.13), (0.050, 1.15), (0.060, 1.20), (0.040, 1.24)], "oro", 28))
    p = [(0, 1.62), (0.055, 1.46), (0.115, 1.34), (0.085, 1.26), (0.035, 1.22), (-0.035, 1.22), (-0.085, 1.26), (-0.115, 1.34), (-0.055, 1.46)]
    L.append(pone(placa("punta", [p], 0.05, "oro", 0.020), rot=(90, 0, 0)))
    nu, nv = 110, 60
    u, v = np.linspace(0, 1, nu), np.linspace(0, 1, nv)
    U, W = np.meshgrid(u, v, indexing="ij")
    X = 0.050 + 1.66 * U - 0.07 * W * U
    Z = 1.04 - 1.26 * W * (1 - 0.05 * U) - 0.22 * U ** 1.4 + 0.060 * np.sin(U * 9 + W * 1.5) * U
    Y = 0.25 * np.sin(U * 11.5 - 0.9 + 1.5 * W) * U ** 0.6 + 0.085 * np.sin(U * 23 + W * 3.6) * U ** 0.8 + 0.05 * np.sin(W * 8 + U * 4) * U
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    o = malla("lienzo", V, caras(nu, nv), "lino", uv=np.column_stack([U.ravel() * 1.4, W.ravel()]))
    s = o.modifiers.new("s", "SOLIDIFY")
    s.thickness = 0.014
    L.append(o)
    G = V.reshape(nu, nv, 3)
    L.append(tubo("orla", G[-1], 0.017, "oro", 8))
    for i in range(0, nv, 2):
        q = G[-1, i]
        L.append(tubo("fleco", suaviza([q, q + [0.05, 0.004, -0.035], q + [0.085 + g.uniform(-0.01, 0.01), g.uniform(-0.02, 0.02), -0.085]], 4), np.linspace(0.012, 0.007, 9), "oro", 6))
    for z in (0.98, 0.42, -0.16):
        t = np.linspace(0, 2 * math.pi, 28, endpoint=False)
        L.append(tubo("lazo", np.column_stack([0.02 + np.cos(t) * 0.066, np.sin(t) * 0.066, z + 0.01 * np.sin(t)]), 0.015, "cinta", 8, True))
    # el ramo
    R = suaviza([(0.0, -0.07, -0.30), (0.16, -0.13, -0.50), (0.42, -0.16, -0.66), (0.80, -0.14, -0.72)], 9)
    L.append(tubo("rama", R, np.linspace(0.020, 0.008, len(R)), "timon", 8))
    k = np.random.default_rng(4)
    for i in range(3, len(R) - 1, 1):
        for sg in (-1, 1):
            l = 0.34 * (1 - 0.35 * i / len(R))
            a = np.linspace(0, 1, 12)
            sec = np.sin(a ** 0.8 * math.pi) * 0.060
            H = np.array([[(x * l, y * w, 0.02 * math.sin(x * 3) - abs(y) * 0.012) for y in (-1, -0.5, 0, 0.5, 1)] for x, w in zip(a, sec)])
            h = malla("hoja", H.reshape(-1, 3), caras(12, 5), "olivo")
            h.modifiers.new("s", "SOLIDIFY").thickness = 0.008
            T = R[i + 1] - R[i - 1]
            ang = math.degrees(math.atan2(T[2], T[0]))
            pone(h, R[i], (k.uniform(50, 120), -(ang + sg * k.uniform(38, 58)), 0))
            L.append(h)
        if i % 5 == 1:
            L.append(pone(bola("aceituna", 0.048, "alga", 20, (1, 1, 1.35)), tuple(R[i] + [0.02, -0.05, -0.06])))
    return dict(L=mueve(L, rot=(0, -9, 0)), az=-16, el=5)


# ---------------------------------------------------------------- el cofre
AN, FO, AL = 2.70, 1.56, 0.98          # ancho, fondo y alto de la caja
TA = 0.62                              # alto de la tapa


def arco_tapa(n, r=0.0, y0=-FO / 2, y1=FO / 2):
    """Medio óvalo de la tapa, de adelante hacia atrás; r lo engorda."""
    t = np.linspace(math.pi, 0, n)
    a = FO / 2 + r
    return np.column_stack([np.cos(t) * a, np.sin(t) * (TA + r)])


def percebes(L, sitios):
    """Racimos de percebes pegados a la madera: (centro, normal, cuántos, radio del racimo)."""
    k = np.random.default_rng(8)
    for c, n, m, rr in sitios:
        n = np.array(n, float) / np.linalg.norm(n)
        u = np.cross(n, (0.3, 0.2, 1.0))
        u /= np.linalg.norm(u)
        w = np.cross(n, u)
        puestos = []
        for _ in range(m * 12):
            a, d = k.uniform(0, 6.28), rr * math.sqrt(k.random())
            r = k.uniform(0.030, 0.078) * (1 - 0.45 * d / rr)
            p = np.array(c) + (u * math.cos(a) + w * math.sin(a)) * d
            fuera = p[2] < 0.05 + r or abs(p[0]) > AN / 2 + 0.03 or abs(p[1]) > FO / 2 + 0.03 or (abs(n[0]) < 0.5 and abs(p[0]) > AN / 2 - r) or (abs(n[0]) > 0.5 and abs(p[1]) > FO / 2 - r)
            if not fuera and all(np.linalg.norm(p - q) > (r + s) * 0.86 for q, s in puestos):
                puestos.append((p, r))
            if len(puestos) >= m:
                break
        for p, r in puestos:
            h = r * k.uniform(0.75, 1.15)
            f = lambda T, R, Z, s=k.uniform(0, 6), j=k.integers(5, 8): R * (1 + 0.13 * np.abs(np.sin(T * j / 2 + s)) - 0.05)
            o = torno("percebe", [(r, 0), (r * 0.93, h * 0.25), (r * 0.72, h * 0.70), (r * 0.56, h), (r * 0.46, h * 1.03), (r * 0.36, h * 0.88), (r * 0.22, h * 0.52), (1e-6, h * 0.48)], "percebe", 26, f)
            q = n + (u * k.uniform(-1, 1) + w * k.uniform(-1, 1)) * 0.22
            L.append(orienta(o, p, q, k.uniform(0, 6)))


def alga(P, ancho, sem=0):
    """Tira de alga con la orilla rizada."""
    P = suaviza(P, 12)
    k = np.random.default_rng(sem)
    T, U, W = marcos(P, (0.0, -1.0, 0.2))
    n = len(P)
    v = np.linspace(-1, 1, 9)
    t = np.linspace(0, 1, n)
    an = ancho * (0.35 + 0.65 * np.sin(np.clip(t * 1.05 + 0.05, 0, 1) * math.pi) ** 0.6)
    f = k.uniform(0, 6)
    V = np.array([[P[i] + U[i] * v[j] * an[i] + W[i] * (0.030 * abs(v[j]) ** 1.5 * math.sin(t[i] * 38 + f + (v[j] > 0) * 1.7) + 0.012) for j in range(9)] for i in range(n)])
    o = malla("alga", V.reshape(-1, 3), caras(n, 9), "alga")
    o.modifiers.new("s", "SOLIDIFY").thickness = 0.012
    return o


def cofre(abierto=False):
    L, tapa = [], []
    e = 0.095
    gr = 0.012
    # cuatro costados de tabla corrida
    alto = (AL - 0.04) / 4
    for i in range(4):
        z = 0.06 + alto * (i + 0.5)
        L.append(pone(tabla("frente", AN, alto - gr, e, sem=i), (0, -FO / 2 + e / 2, z)))
        L.append(pone(tabla("fondo", AN, alto - gr, e, sem=i + 9), (0, FO / 2 - e / 2, z)))
        for s in (-1, 1):
            L.append(pone(tabla("lado", FO - 2 * e - 0.01, alto - gr, e, sem=i + 20 + s), (s * (AN / 2 - e / 2), 0, z), (0, 0, 90)))
    L.append(pone(tabla("piso", AN - 0.1, FO - 0.1, 0.08, "roble_dentro", sem=40), (0, 0, 0.10), (90, 0, 0)))
    for s in (-1, 1):
        L.append(pone(tabla("patin", FO + 0.05, 0.10, 0.17, sem=50 + s), (s * AN * 0.36, 0, 0.03), (0, 0, 90)))
    # tapa de duelas
    H = Vector((0, FO / 2 - 0.02, AL + 0.04))
    n = 9
    A = arco_tapa(n + 1, -e / 2)
    for i in range(n):
        p, q = A[i], A[i + 1]
        d = q - p
        c = (p + q) / 2
        tapa.append(pone(tabla("duela", AN, np.linalg.norm(d) - gr * 0.6, e, sem=60 + i), (0, c[0], AL + 0.05 + c[1]), (math.degrees(math.atan2(d[1], d[0])) - 90, 0, 0)))
    me = arco_tapa(40, -e - 0.004)
    cont = np.vstack([me, [(me[-1][0], 0.0), (me[0][0], 0.0)]])
    for s in (-1, 1):
        o = placa("testero", [cont], 0.085, "roble", 0.012)
        # la placa nace en XY: su X es el fondo y su Y lo alto
        o.matrix_world = Matrix(((0, 0, 1, s * (AN / 2 - 0.05)), (1, 0, 0, 0), (0, 1, 0, AL + 0.045), (0, 0, 0, 1))) @ o.matrix_world
        tapa.append(o)
    # herrajes: dos cinchos, esquinas, orilla y testeros
    s4 = lambda w, h: [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    for x in (-0.80, 0.80):
        Q = arco_tapa(40, 0.022)
        P = np.column_stack([np.full(40, x), Q[:, 0], AL + 0.05 + Q[:, 1]])
        tapa.append(bisela(barre("cincho", P, s4(0.19, 0.040), "hierro", arriba=(1, 0, 0), giro=np.full(40, math.pi / 2)), 0.010, 2))
        for i in (3, 9, 15, 21, 27):
            d = np.array([0, Q[i][0] / (FO / 2) ** 2, Q[i][1] / TA ** 2])
            tapa.append(clavo(P[i] + d / np.linalg.norm(d) * 0.018, d, 0.044))
        L.append(bisela(barre("cincho", [(x, -FO / 2 - 0.016, 0.02), (x, -FO / 2 - 0.016, 0.5), (x, -FO / 2 - 0.016, AL - 0.0)], s4(0.19, 0.040), "hierro", arriba=(1, 0, 0), giro=np.full(3, math.pi / 2)), 0.010, 2))
        for z in (0.16, 0.42, 0.70, 0.90):
            L.append(clavo((x, -FO / 2 - 0.034, z), (0, -1, 0), 0.044))
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * AN / 2, sy * FO / 2
            for w, d, px, py in ((0.21, 0.038, x - sx * 0.090, y + sy * 0.014), (0.038, 0.21, x + sx * 0.014, y - sy * 0.090)):
                o = tabla("esquina", w if w > d else d, AL + 0.02, min(w, d), "hierro", 0.010, 0.004, 6, sem=80)
                L.append(pone(o, (px, py, AL / 2 + 0.02), (0, 0, 0 if w > d else 90)))
            for z in (0.12, 0.46, 0.86):
                L.append(clavo((x - sx * 0.10, y + sy * 0.032, z), (0, sy, 0), 0.036))
                L.append(clavo((x + sx * 0.032, y - sy * 0.10, z), (sx, 0, 0), 0.036))
        Q = arco_tapa(40, 0.020)
        P = np.column_stack([np.full(40, sx * (AN / 2 - 0.055)), Q[:, 0], AL + 0.05 + Q[:, 1]])
        tapa.append(bisela(barre("canto", P, s4(0.15, 0.036), "hierro", arriba=(1, 0, 0), giro=np.full(40, math.pi / 2)), 0.009, 2))
        for i in range(3, 38, 5):
            d = np.array([0, Q[i][0] / (FO / 2) ** 2, Q[i][1] / TA ** 2])
            tapa.append(clavo(P[i] + d / np.linalg.norm(d) * 0.016, d, 0.034))
        # asas
        L.append(pone(tabla("placa", 0.46, 0.20, 0.03, "hierro", 0.012, 0.003, 6), (sx * (AN / 2 + 0.012), 0, 0.66), (0, 0, 90)))
        t = np.linspace(0, math.pi, 30)
        P = np.column_stack([np.full(30, sx * (AN / 2 + 0.07)) + sx * 0.05 * np.sin(t), np.cos(t) * 0.19, 0.66 - np.sin(t) * 0.24])
        L.append(tubo("asa", P, 0.034 + 0.012 * np.sin(t), "hierro", 12))
        for y in (-0.19, 0.19):
            L.append(pone(torno("ojal", [(0.030, -0.03), (0.058, -0.03), (0.062, 0), (0.058, 0.03), (0.030, 0.03)], "hierro", 20), (sx * (AN / 2 + 0.055), y, 0.66), (90, 0, 0)))
    for y, z in ((-FO / 2 - 0.012, AL - 0.03),):
        L.append(pone(tabla("borde", AN + 0.02, 0.085, 0.034, "hierro", 0.010, 0.004, 24, sem=90), (0, y, z)))
        tapa.append(pone(tabla("bordetapa", AN + 0.02, 0.085, 0.034, "hierro", 0.010, 0.004, 24, sem=91), (0, y, AL + 0.095)))
    # chapa con el ojo de la dragona por bocallave
    ch = suaviza([(0, 0.32), (0.13, 0.27), (0.27, 0.29), (0.25, 0.10), (0.29, -0.06), (0.18, -0.20), (0.0, -0.38), (-0.18, -0.20), (-0.29, -0.06), (-0.25, 0.10), (-0.27, 0.29), (-0.13, 0.27), (0, 0.32)], 6)[:-1]
    fy = -FO / 2 - 0.036
    L.append(pone(placa("chapa", [ch], 0.060, "bronce", 0.016), (0, fy, 0.60), (90, 0, 0)))
    for x, z in ((-0.20, 0.82), (0.20, 0.82), (-0.21, 0.56), (0.21, 0.56), (0, 0.29)):
        L.append(clavo((x, fy - 0.026, z), (0, -1, 0), 0.030, "oro"))
    L.append(pone(torno("boca", [(0.095, 0), (0.135, 0.0), (0.145, 0.022), (0.128, 0.046), (0.100, 0.050), (0.092, 0.030)], "oro", 40), (0, fy - 0.026, 0.58), (90, 0, 0)))
    L.append(pone(bola("ambar", 0.10, "ambar", 32, (1, 0.40, 1)), (0, fy - 0.022, 0.58)))
    L.append(pone(placa("ranura", [suaviza([(0, 0.086), (0.026, 0.0), (0, -0.086), (-0.026, 0.0), (0, 0.086)], 8)[:-1]], 0.05, "negro", 0.004), (0, fy - 0.052, 0.58), (90, 0, 0)))
    al = suaviza([(-0.11, 0.18), (0.11, 0.18), (0.12, 0.02), (0.085, -0.15), (0.0, -0.20), (-0.085, -0.15), (-0.12, 0.02), (-0.11, 0.18)], 5)[:-1]
    tapa.append(pone(placa("aldaba", [al], 0.055, "bronce", 0.016), (0, fy - 0.045, AL + 0.02), (90, 0, 0)))
    tapa.append(clavo((0, fy - 0.070, AL + 0.10), (0, -1, 0), 0.040, "oro"))
    # lo que trajo del fondo
    percebes(L, [((-1.12, -FO / 2 - 0.01, 0.17), (0, -1, 0), 15, 0.24), ((-0.40, -FO / 2 - 0.0, 0.13), (0, -1, 0), 8, 0.15), ((1.16, -FO / 2 - 0.02, 0.30), (0, -1, 0), 11, 0.20), ((AN / 2 + 0.02, 0.42, 0.24), (1, 0, 0), 10, 0.20), ((-AN / 2 - 0.02, -0.40, 0.26), (-1, 0, 0), 14, 0.26)])
    a = math.radians(118)
    percebes(tapa, [((0.34, math.cos(a) * FO / 2, AL + 0.05 + math.sin(a) * TA), (0, math.cos(a), math.sin(a) * 1.2), 9, 0.17)])
    q = [arco_tapa(40, 0.052)[i] for i in (26, 20, 14, 8, 3)]
    if not abierto:
        P = [(-0.42 - 0.03 * i, y, AL + 0.05 + z) for i, (y, z) in enumerate(q)] + [(-0.50, -FO / 2 - 0.085, AL - 0.12), (-0.44, -FO / 2 - 0.075, 0.55), (-0.52, -FO / 2 - 0.08, 0.30)]
        L.append(alga(P, 0.075, 1))
        P = [(-0.55 - 0.05 * i, y, AL + 0.06 + z) for i, (y, z) in enumerate(q[1:])] + [(-0.62, -FO / 2 - 0.09, AL - 0.05), (-0.60, -FO / 2 - 0.09, 0.66)]
        L.append(alga(P, 0.055, 2))
    else:
        P = [(-0.98, -FO / 2 + 0.16, AL + 0.02), (-1.0, -FO / 2 - 0.02, AL + 0.045), (-1.04, -FO / 2 - 0.085, AL - 0.10), (-0.98, -FO / 2 - 0.075, 0.55), (-1.06, -FO / 2 - 0.08, 0.32)]
        L.append(alga(P, 0.070, 1))
    luces = []
    if abierto:
        R = Matrix.Translation(H) @ Matrix.Rotation(math.radians(-104), 4, "X") @ Matrix.Translation(-H)
        for o in tapa:
            o.matrix_world = R @ o.matrix_world
        # adentro: velas, brasas y lingotes entre luz
        L += dentro()
        luces = [((0.05, 0.10, AL + 0.24), 9), ((-0.60, -0.10, AL + 0.10), 3), ((0.70, 0.05, AL + 0.18), 4)]
    else:
        # por la rendija se le escapa la luz
        o = pone(tabla("rendija", AN - 0.20, 0.10, FO - 0.20, "brillo", 0.002, 0, 3), (0, 0, AL + 0.02))
        L.append(o)
    return L + tapa, luces


def dentro():
    k = np.random.default_rng(3)
    L = [pone(tabla("lecho", AN - 0.25, 0.12, FO - 0.25, "brillo", 0.01, 0, 4), (0, 0, 0.52))]
    # velas nuevas, de pie y acostadas
    for x, y, h, r, inc, az in ((-0.92, 0.28, 0.86, 0.105, 7, 40), (-0.70, 0.40, 1.02, 0.095, -5, 10), (-0.50, 0.24, 0.78, 0.10, 9, 200), (0.95, 0.34, 0.92, 0.105, -8, 0), (0.72, 0.42, 0.74, 0.095, 6, 100), (-0.98, -0.10, 0.62, 0.10, 12, 140)):
        V = vela(h, r, [0.3, 0.55, 0.8], 5, int(k.integers(99)), 0.0, False)
        L += mueve(V, (x, y, 0.42), (inc, inc * 0.6, az))
    for x, y, z, a in ((-0.42, -0.30, 0.98, 12), (-0.12, -0.42, 0.95, -20), (0.36, 0.10, 1.03, 35)):
        V = vela(0.74, 0.098, [0.3, 0.6], 4, int(k.integers(99)), 0.0, False)
        L += mueve(V, (x, y, z), (0, 82, a))
    # ascuas
    for i in range(15):
        o = bola("ascua", 1, "brasa", 16)
        for v in o.data.vertices:
            v.co *= 1 + 0.34 * noise.noise(v.co * 1.4 + Vector((i * 3.1, 0, 0)))
            v.co *= 1 - 0.10 * abs(noise.noise(v.co * 4 + Vector((0, i, 0))))
        r = k.uniform(0.10, 0.17)
        L.append(pone(o, (0.20 + k.uniform(-0.42, 0.75), k.uniform(-0.50, 0.30), 0.90 + k.uniform(-0.03, 0.12)), tuple(k.uniform(0, 360, 3)), r))
    # lingotes
    for x, y, z, a in ((0.70, -0.38, 0.92, -14), (0.98, -0.20, 0.94, 30), (0.80, -0.30, 1.07, 12)):
        t = np.array([(-0.24, -0.085, 0), (0.24, -0.085, 0), (0.24, 0.085, 0), (-0.24, 0.085, 0), (-0.20, -0.055, 0.11), (0.20, -0.055, 0.11), (0.20, 0.055, 0.11), (-0.20, 0.055, 0.11)])
        o = bisela(malla("lingote", t, [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], "acero_viejo"), 0.014, 3)
        L.append(pone(o, (x, y, z), (4, 5, a)))
    return L


def m_brillo(n):
    m, q = _nuevo(n)
    q.bsdf.inputs["Base Color"].default_value = (0, 0, 0, 1)
    q.bsdf.inputs["Emission Color"].default_value = (1.0, 0.27, 0.035, 1)
    q.bsdf.inputs["Emission Strength"].default_value = 2.0
    return m


MATS["brillo"] = m_brillo


# ---------------------------------------------------------------- el timón y su uña
def timon():
    """Aro, cabillas y cubo vistos de frente; el centro queda abierto para los premios. Un metro son cien puntos de la pantalla."""
    L = []
    n = 8
    # el aro: ocho piezas de roble ensambladas
    for i in range(n):
        a = np.radians(np.linspace(i * 45 + 22.5 + 0.08, (i + 1) * 45 + 22.5 - 0.08, 30))
        P = np.column_stack([np.sin(a) * 1.51, np.cos(a) * 1.51, 0 * a])
        s = np.array([(-0.115, -0.10), (0.115, -0.10), (0.122, -0.02), (0.112, 0.055), (0.085, 0.082), (0.060, 0.086), (-0.060, 0.086), (-0.085, 0.082), (-0.112, 0.055), (-0.122, -0.02)])
        T = np.column_stack([np.cos(a), -np.sin(a), 0 * a])
        R = np.column_stack([np.sin(a), np.cos(a), 0 * a])
        V = P[:, None] + R[:, None] * s[None, :, :1] + np.array([0, 0, 1.0]) * s[None, :, 1:]
        C = caras(30, 10, False, True).tolist() + [list(range(10)), [290 + j for j in range(10)][::-1]]
        o = malla("pina", V.reshape(-1, 3), C, "timon")
        # la veta de cada pieza corre con ella: su X mira a lo largo
        m = math.radians(i * 45 + 45)
        G = Matrix.Rotation(-m, 4, "Z")
        o.data.transform(G.inverted())
        o.matrix_world = G
        L.append(o)
    for r in (1.412, 1.608):
        L.append(torno("filete", [(r - 0.022, -0.05), (r - 0.024, 0.068), (r - 0.010, 0.088), (r + 0.010, 0.088), (r + 0.024, 0.068), (r + 0.022, -0.05)], "oro", 220, None, False))
    for i in range(n):
        m = math.radians(i * 45)
        c, s = math.sin(m), math.cos(m)
        # cabilla torneada
        z = [(0.0, 0.050), (0.03, 0.070), (0.055, 0.050), (0.075, 0.042), (0.105, 0.056), (0.16, 0.070), (0.22, 0.066), (0.27, 0.050), (0.295, 0.044), (0.315, 0.056), (0.335, 0.058), (0.355, 0.048), (0.366, 0.022), (0.368, 1e-6)]
        o = torno("cabilla", [(r, h) for h, r in z], "timon", 32)
        L.append(orienta(o, (c * 1.615, s * 1.615, 0.0), (c, s, 0)))
        o = torno("casquillo", [(0.060, 0), (0.082, 0.006), (0.084, 0.030), (0.062, 0.042)], "oro", 32)
        L.append(orienta(o, (c * 1.612, s * 1.612, 0.0), (c, s, 0)))
        # grapa sobre cada junta, con sus clavos
        b = math.radians(i * 45 + 22.5)
        c, s = math.sin(b), math.cos(b)
        o = placa("grapa", [suaviza([(-0.085, 0.052), (0, 0.040), (0.085, 0.052), (0.098, 0.0), (0.085, -0.052), (0, -0.040), (-0.085, -0.052), (-0.098, 0), (-0.085, 0.052)], 5)[:-1]], 0.024, "bronce", 0.007)
        L.append(pone(o, (c * 1.51, s * 1.51, 0.092), (0, 0, -(i * 45 + 22.5))))
        for d in (-0.062, 0.062):
            p = (c * 1.51 + s * d, s * 1.51 - c * d, 0.103)
            L.append(clavo(p, (0, 0, 1), 0.020, "oro"))
        c, s = math.sin(m), math.cos(m)
        L.append(clavo((c * 1.51, s * 1.51, 0.084), (0, 0, 1), 0.040, "oro"))
    # el cubo: escama de bronce con el ojo de la dragona
    L.append(torno("cubo", [(0.300, -0.08), (0.318, 0.0), (0.312, 0.050), (0.286, 0.078), (0.262, 0.070), (0.246, 0.086), (0.214, 0.112), (0.190, 0.108), (0.178, 0.090), (1e-6, 0.090)], "bronce", 120))
    for i in range(16):
        a = math.radians(i * 22.5 + 11.25)
        L.append(clavo((math.sin(a) * 0.276, math.cos(a) * 0.276, 0.070), (0, 0, 1), 0.019, "oro"))
    L.append(pone(bola("ambar", 0.172, "ambar", 64, (1, 1, 0.55)), (0, 0, 0.085)))
    L.append(pone(placa("pupila", [suaviza([(0, 0.150), (0.036, 0.0), (0, -0.150), (-0.036, 0.0), (0, 0.150)], 10)[:-1]], 0.05, "negro", 0.004), (0, 0, 0.162)))
    return L


def una():
    """Uña de la dragona engastada en oro: la punta marca el premio. Un metro son cien puntos de la pantalla."""
    n, k = 120, 48
    t = np.linspace(0, 1, n)
    # sale del engaste hacia la izquierda y regresa: la punta cae justo en el centro
    P = np.column_stack([-0.062 * np.sin(t * math.pi) ** 1.1 * (1 - 0.25 * t), -0.05 * np.sin(t * math.pi * 0.8), 0.185 - 0.475 * t])
    r = 0.112 * (1 - t ** 1.45) ** 0.80 + 0.0012
    a = np.linspace(0, 2 * math.pi, k, endpoint=False)
    T, U, W = marcos(P, (0, 1, 0))
    capas = 0.0032 * np.sin(t ** 0.8 * 58) * np.exp(-t * 3.0)
    V = np.array([[P[i] + (U[i] * math.cos(b) * (1.0 + 0.05 * math.cos(b * 3)) + W[i] * math.sin(b) * 1.05) * (r[i] + capas[i] + 0.0011 * math.sin(b * 11 + 2)) for b in a] for i in range(n)])
    f = t[:, None] ** 1.5
    c = np.array(hexc("#0d0a0c"))[None] * (1 - f) + np.array(hexc("#8a5427"))[None] * f
    c = c * (1.0 + 0.30 * np.sin(t ** 0.8 * 58) * np.exp(-t * 2.2))[:, None]
    veta = 1 + 0.22 * np.sin(a * 11 + 2)[None, :, None] * (0.35 + 0.65 * f[:, None])
    col = np.concatenate([np.clip(c[:, None] * veta, 0, 1), np.ones((n, k, 1))], -1)
    L = [malla("una", V.reshape(-1, 3), caras(n, k, False, True)[:, ::-1].tolist() + [list(range(k)), [(n - 1) * k + i for i in range(k)][::-1]], "cuerno", col=col.reshape(-1, 4))]
    L.append(torno("engaste", [(0.112, 0.150), (0.128, 0.158), (0.132, 0.178), (0.120, 0.192), (0.114, 0.206), (0.126, 0.220), (0.134, 0.236), (0.126, 0.254), (0.098, 0.268), (0.050, 0.276), (1e-6, 0.278)], "oro", 72))
    for i in range(5):
        b = math.radians(i * 72 - 90)
        o = placa("garra", [suaviza([(-0.030, 0.035), (0.030, 0.035), (0.018, -0.030), (0, -0.070), (-0.018, -0.030), (-0.030, 0.035)], 6)[:-1]], 0.016, "oro", 0.006)
        pone(o, (0, 0, 0), (90, 0, 0))
        L.append(pone(o, (math.cos(b) * 0.112 - 0.006, math.sin(b) * 0.116, 0.135), (0, 0, math.degrees(b) + 90)))
    L.append(pone(bola("rubi", 0.034, "rubi", 28, (1, 0.6, 1)), (0, -0.126, 0.206)))
    return L


# ---------------------------------------------------------------- cámara, luz y toma
def eje_camara(az, el):
    a, e = math.radians(az), math.radians(el)
    return np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])


def puntos(L):
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in L:
        if o.type != "MESH":
            continue
        n = len(o.data.vertices)
        v = np.empty(n * 3, F)
        o.data.vertices.foreach_get("co", v)
        M = np.array(o.matrix_world)
        out.append(v.reshape(-1, 3)[:: max(1, n // 1500)] @ M[:3, :3].T + M[:3, 3])
    return np.vstack(out)


def camara(P, az, el, asp=1.0, pad=1.05, lente=85):
    """Encuadra los puntos y centra la figura en la toma."""
    d = eje_camara(az, el)
    q = Vector(-d).to_track_quat("-Z", "Y")
    R = np.array(q.to_matrix())
    Q = P @ R
    tx = 18 / lente if asp >= 1 else 18 / lente * asp
    ty = tx / asp if asp >= 1 else 18 / lente
    cx, cy = (Q[:, 0].min() + Q[:, 0].max()) / 2, (Q[:, 1].min() + Q[:, 1].max()) / 2
    for _ in range(25):
        D = max((np.abs(Q[:, 0] - cx) / tx + Q[:, 2]).max(), (np.abs(Q[:, 1] - cy) / ty + Q[:, 2]).max())
        z = D - Q[:, 2]
        sx, sy = (Q[:, 0] - cx) / z, (Q[:, 1] - cy) / z
        cx += (sx.max() + sx.min()) / 2 * D * 0.7
        cy += (sy.max() + sy.min()) / 2 * D * 0.7
    cd = bpy.data.cameras.new("c")
    cd.lens, cd.sensor_width, cd.clip_end = lente, 36, 500
    co = bpy.data.objects.new("c", cd)
    co.location = R @ np.array([cx, cy, 0]) + R[:, 2] * D * pad
    co.rotation_euler = q.to_euler()
    bpy.context.scene.collection.objects.link(co)
    bpy.context.scene.camera = co
    return co


def luces(P, az, fuerza=1.0):
    """Clave cálida arriba a la izquierda, contraluz frío, filo cálido y un relleno bajo."""
    lo, hi = P.min(0), P.max(0)
    c, s = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2

    def at(da, el, r):
        return c + eje_camara(az + da, el) * r * s
    k = s * s * fuerza
    area(at(-48, 46, 3.4), c, 1.5 * s, 215 * k, (1.0, 0.86, 0.68))
    area(at(142, 38, 3.2), c, 1.3 * s, 250 * k, (0.62, 0.74, 1.0))
    area(at(-138, 22, 3.4), c, 1.0 * s, 110 * k, (1.0, 0.56, 0.32))
    area(at(38, 8, 4.2), c, 2.6 * s, 34 * k, (0.72, 0.70, 0.95))
    dome([(0, (0.030, 0.024, 0.036)), (0.44, (0.060, 0.050, 0.075)), (0.51, (0.36, 0.31, 0.35)), (0.66, (0.74, 0.67, 0.68)), (1, (0.30, 0.31, 0.40))], 0.80)


def toma(ruta, w, h, orto=None):
    sc = bpy.context.scene
    R = sc.render
    R.resolution_x, R.resolution_y, R.resolution_percentage = round(w), round(h), 100
    R.film_transparent = True
    R.image_settings.file_format, R.image_settings.color_mode = "PNG", "RGBA"
    sc.cycles.samples = MUE
    sc.cycles.transparent_max_bounces = 24
    sc.cycles.sample_clamp_indirect = 6
    R.filepath = ruta
    with quiet():
        bpy.ops.render.render(write_still=True)
    return Image.open(ruta).convert("RGBA")


def halo(im, fuerza, radio=0.05, umbral=0.80):
    """Lo que brilla se derrama un poco alrededor, también sobre lo transparente."""
    if not fuerza:
        return im
    a = np.asarray(im, F) / 255
    pm = a[..., :3] * a[..., 3:]
    b = np.clip(pm.max(-1, keepdims=True) - umbral, 0, 1) / (1 - umbral) * np.clip((a[..., :1] - a[..., 2:3]) * 2.2, 0, 1)
    luz_ = np.zeros_like(pm)
    for r, w in ((radio * 0.4, 0.9), (radio, 0.8), (radio * 2.4, 0.7)):
        x = Image.fromarray((np.clip(pm * b, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * im.width))
        luz_ += np.asarray(x, F) / 255 * w
    luz_ *= fuerza * np.array([1.0, 0.62, 0.30])
    al = 1 - (1 - a[..., 3:]) * (1 - np.clip(luz_.max(-1, keepdims=True), 0, 1))
    c = 1 - (1 - pm) * (1 - np.clip(luz_, 0, 1))
    c = np.where(al > 1e-4, c / np.maximum(al, 1e-4), 0)
    return Image.fromarray((np.dstack([c.clip(0, 1), al]) * 255 + 0.5).astype(np.uint8))


def destello(im, x, y, r=0.16):
    """Reflejo en el filo: cruz fina de luz."""
    a = np.asarray(im, F) / 255
    H, W = a.shape[:2]
    Y, X = np.mgrid[0:H, 0:W].astype(F)
    dx, dy = (X / W - x) / r, (Y / H - y) / r
    c, s = math.cos(math.radians(20)), math.sin(math.radians(20))
    u, v = np.abs(dx * c + dy * s), np.abs(dy * c - dx * s)
    f = np.exp(-u * 3.2) * np.exp(-(v * 24) ** 1.2) + np.exp(-v * 3.2) * np.exp(-(u * 24) ** 1.2) + 0.9 * np.exp(-((u * u + v * v) * 70))
    f = np.clip(f, 0, 1)[..., None]
    pm = a[..., :3] * a[..., 3:]
    al = 1 - (1 - a[..., 3:]) * (1 - f)
    q = 1 - (1 - pm) * (1 - f * np.array([1.0, 0.97, 0.88]))
    q = np.where(al > 1e-4, q / np.maximum(al, 1e-4), 0)
    return Image.fromarray((np.dstack([q.clip(0, 1), al]) * 255 + 0.5).astype(np.uint8))


def reduce(im, w, h):
    """Achica en alfa premultiplicada: sin orillas negras."""
    a = np.asarray(im, F) / 255
    a = np.dstack([a[..., :3] * a[..., 3:], a[..., 3]])
    c = [np.asarray(Image.fromarray(a[..., i]).resize((w, h), Image.LANCZOS), F) for i in range(4)]
    al = np.clip(c[3], 0, 1)
    rgb = np.stack(c[:3], -1) / np.maximum(al, 1e-4)[..., None]
    return Image.fromarray((np.dstack([np.where(al[..., None] > 1e-3, rgb, 0).clip(0, 1), al]) * 255 + 0.5).astype(np.uint8))


ICONOS = dict(llave=llave, v5=v5, v15=v15, v60=v60, v180=v180, v480=v480, cosecha=cosecha, viento=viento, filo=filo, temple=temple, tregua=tregua)
GRANDES = ("cofre", "cofre_abierto", "timon", "una")


def hace(n, sal, tmp):
    _mt.clear()
    reset()
    t = time.time()
    if n in ICONOS:
        d = ICONOS[n]()
        if d.get("giro"):
            mueve(d["L"], rot=d["giro"])
        bpy.context.view_layer.update()
        P = puntos(d["L"])
        for p, w in d.get("luces", ()):
            luz(p, w)
        luces(P, d["az"])
        camara(P, d["az"], d["el"], 1.0, 1.10 if d.get("halo") else 1.03)
        px = round(576 * ESC)
        im = toma(f"{tmp}/{n}.png", px, px)
        im = halo(im, d.get("halo", 0))
        if d.get("destello"):
            im = destello(im, *d["destello"])
        im = reduce(im, 192, 192)
        f = f"{sal}/ico/fin/{n}.png"
    elif n.startswith("cofre"):
        # las dos tomas usan la misma cámara: al abrirse, la caja no se mueve ni un punto
        A, _ = cofre(True)
        bpy.context.view_layer.update()
        P = puntos(A)
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o)
        L, lu = cofre(n == "cofre_abierto")
        bpy.context.view_layer.update()
        for p, w in lu:
            luz(p, w, 0.22)
        luces(puntos(L), -27, 1.0)
        camara(P, -27, 19, 11 / 9, 1.02, 80)
        im = toma(f"{tmp}/{n}.png", 1320 * ESC, 1080 * ESC)
        im = halo(im, 0.75 if n == "cofre_abierto" else 0.0, 0.03, 0.80)
        im = reduce(im, 880, 720)
        f = f"{sal}/anexos/{n}.png"
    elif n == "timon":
        L = timon()
        # luz pareja alrededor del eje: al girar no cambia
        c = np.zeros(3)
        for i in range(8):
            a = math.radians(i * 45 + 22.5)
            area(np.array([math.sin(a) * 5.6, math.cos(a) * 5.6, 2.6]), c, 1.1, 78, (1.0, 0.86, 0.68))
        area(np.array([0, 0, 9.0]), c, 2.2, 70, (0.88, 0.90, 1.0))
        dome([(0, (0.04, 0.03, 0.05)), (0.55, (0.10, 0.09, 0.13)), (0.70, (0.55, 0.50, 0.52)), (0.86, (0.30, 0.29, 0.36)), (1, (0.06, 0.06, 0.09))], 0.62)
        cd = bpy.data.cameras.new("c")
        cd.type, cd.ortho_scale = "ORTHO", 4.0
        co = bpy.data.objects.new("c", cd)
        co.location = (0, 0, 20)
        bpy.context.scene.collection.objects.link(co)
        bpy.context.scene.camera = co
        px = round(1200 * ESC)
        im = reduce(toma(f"{tmp}/{n}.png", px, px), 800, 800)
        f = f"{sal}/anexos/timon.png"
    else:
        L = una()
        bpy.context.view_layer.update()
        luces(puntos(L), 0, 1.0)
        cd = bpy.data.cameras.new("c")
        cd.type, cd.ortho_scale = "ORTHO", 0.60
        co = bpy.data.objects.new("c", cd)
        co.location = (0, -10, 0.005)
        co.rotation_euler = (math.radians(90), 0, 0)
        bpy.context.scene.collection.objects.link(co)
        bpy.context.scene.camera = co
        im = reduce(toma(f"{tmp}/{n}.png", 480 * ESC, 720 * ESC), 160, 240)
        f = f"{sal}/anexos/una.png"
    os.makedirs(os.path.dirname(f), exist_ok=True)
    im.save(f)
    print(n, round(time.time() - t), "s", im.size, flush=True)


if __name__ == "__main__":
    sal = sys.argv[1]
    tmp = os.environ.get("ARTE_TMP", "/tmp/arte")
    os.makedirs(tmp, exist_ok=True)
    for n in sys.argv[2:] or [*ICONOS, *GRANDES]:
        hace(n, sal, tmp)
