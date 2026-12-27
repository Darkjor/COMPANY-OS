"""Gente realista: cuerpo base de MakeHuman/MPFB (datos CC0), pose, piel, pelo y barba para retratos con Cycles.

MPFB_DATA apunta a src/mpfb/data de https://github.com/makehumancommunity/mpfb2 (solo se usan sus datos, que son CC0).
"""
import gzip
import json
import math
import os

import numpy as np
from scipy.spatial import cKDTree

from pelo import hebras, manto, mechon, pelo_mat, raices, tri  # noqa: F401
from sdf import Fig, fbm, hexc, ik, mixc, noise, rot, step  # noqa: F401

F = np.float32
DATA = os.environ.get("MPFB_DATA", "/home/user/makehumancommunity/mpfb2/src/mpfb/data")
_base = None


def base():
    global _base
    if _base:
        return _base
    V, faces, group = [], {}, None
    uv, fuv = [], {}
    for l in open(DATA + "/3dobjs/base.obj"):
        p = l.split()
        if not p:
            continue
        if p[0] == "v":
            V.append([float(x) for x in p[1:4]])
        elif p[0] == "vt":
            uv.append([float(x) for x in p[1:3]])
        elif p[0] == "g":
            group = p[1]
        elif p[0] == "f":
            q = [x.split("/") for x in p[1:]]
            faces.setdefault(group, []).append([int(x[0]) - 1 for x in q])
            fuv.setdefault(group, []).append([int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in q])
    _base = dict(V=np.array(V), F=faces, uv=np.array(uv), fuv=fuv)
    return _base


_tc = {}


def target(path):
    if path not in _tc:
        I, D = [], []
        with gzip.open(f"{DATA}/targets/{path}.target.gz", "rt") as f:
            for l in f:
                if l[0] == "#" or not l.strip():
                    continue
                p = l.split()
                I.append(int(p[0]))
                D.append([float(x) for x in p[1:4]])
        _tc[path] = (np.array(I, int), np.array(D).reshape(-1, 3))
    return _tc[path]


def exists(path):
    return os.path.exists(f"{DATA}/targets/{path}.target.gz")


JOINT = {
    "hips": "joint-pelvis", "spine": "joint-spine-3", "chest": "joint-spine-2", "neck": "joint-neck", "head": "joint-head",
    "cl.L": "joint-l-clavicle", "aU.L": "joint-l-shoulder", "aF.L": "joint-l-elbow", "h.L": "joint-l-hand",
    "lU.L": "joint-l-upper-leg", "lL.L": "joint-l-knee", "ft.L": "joint-l-ankle", "toe.L": "joint-l-foot-1",
}
PARENT = {"hips": "root", "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck", "cl.L": "chest", "aU.L": "cl.L", "aF.L": "aU.L", "h.L": "aF.L", "lU.L": "hips", "lL.L": "lU.L", "ft.L": "lL.L", "toe.L": "ft.L"}
GE = {"pelvis": "hips", "spine_01": "spine", "spine_02": "spine", "spine_03": "chest", "neck_01": "neck", "head": "head", "clavicle": "cl", "upperarm": "aU", "lowerarm": "aF", "hand": "h", "thigh": "lU", "calf": "lL", "foot": "ft", "ball": "toe"}
FING = ["thumb", "index", "middle", "ring", "pinky"]


class Humano(Fig):
    def __init__(s, name, sexo="male", edad=0.35, musculo=0.6, peso=0.5, alto=0.5, raza=(0.4, 0.3, 0.3), det=None, talla=None):
        """edad 0 joven … 1 viejo; musculo y peso 0…1; raza (africana, asiática, caucásica); det: objetivo→peso."""
        super().__init__(name)
        B = base()
        V = B["V"].copy()

        def add(p, w):
            if w > 1e-4 and exists(p):
                i, d = target(p)
                V[i] += d * w
        ages = [("young", 1 - edad), ("old", edad)]

        def tri(x, a, b, c):
            return [(a, max(0, 1 - 2 * x)), (b, 1 - abs(2 * x - 1)), (c, max(0, 2 * x - 1))]
        ms = tri(musculo, "minmuscle", "averagemuscle", "maxmuscle")
        ws = tri(peso, "minweight", "averageweight", "maxweight")
        for a, wa in ages:
            for r, wr in zip(("african", "asian", "caucasian"), raza):
                add(f"macrodetails/{r}-{sexo}-{a}", wa * wr / sum(raza))
            for m, wm in ms:
                for w, ww in ws:
                    add(f"macrodetails/universal-{sexo}-{a}-{m}-{w}", wa * wm * ww)
                    h = "maxheight" if alto > 0.5 else "minheight"
                    add(f"macrodetails/height/{sexo}-{a}-{m}-{w}-{h}", wa * wm * ww * abs(alto - 0.5) * 2)
        for k, w in (det or {}).items():
            ks = [k.replace("*", q) for q in ("l", "r")] if "*" in k else [k]
            if "%" in k:
                ks = [k.replace("%", q) for q in ("left", "right")]
            for q in ks:
                if not exists(q):
                    raise KeyError(q)
                add(q, w)
        V = np.column_stack([V[:, 0], -V[:, 2], V[:, 1]]) * 0.1
        body = np.unique(np.concatenate([np.ravel(f) for f in B["F"]["body"]]))
        z0 = V[body, 2].min()
        V[:, 2] -= z0
        k = 1.0 if talla is None else talla / V[body, 2].max()
        V *= k
        s.V = V
        s.body = body
        s.B = B
        cube = lambda g: V[np.unique(np.concatenate([np.ravel(f) for f in B["F"][g]]))].mean(0)
        s.joint = cube
        for b, g in JOINT.items():
            s.bone(b, PARENT[b], cube(g), mir=b.endswith(".L"))
        for b, g in JOINT.items():
            if b.endswith(".L"):
                s.bones[b[:-1] + "R"] = (s.bones[b[:-1] + "R"][0], cube(g.replace("-l-", "-r-")))
        for l, q in (("L", "l"), ("R", "r")):
            for fi, fn in enumerate(FING):
                for j in range(1, 4):
                    s.bones[f"{fn}{j}.{l}"] = (f"h.{l}" if j == 1 else f"{fn}{j - 1}.{l}", cube(f"joint-{q}-finger-{fi + 1}-{j}"))
        # pesos
        W = json.load(open(DATA + "/rigs/standard/weights.game_engine.json"))
        W = W.get("weights", W)
        names = list(s.bones)
        idx = {n: i for i, n in enumerate(names)}
        M = np.zeros((len(V), len(names)), F)
        for g, lst in W.items():
            b = g
            side = ""
            if g[-2:] in ("_l", "_r"):
                b, side = g[:-2], "." + g[-1].upper()
            if b in GE:
                t = GE[b] + side
            elif b[:-3] in FING:
                t = f"{b[:-3]}{int(b[-1])}{side}"
            else:
                continue
            if t not in idx:
                continue
            a = np.array(lst, float).reshape(-1, 2)
            np.add.at(M, (a[:, 0].astype(int), idx[t]), a[:, 1].astype(F))
        sm = M.sum(1, keepdims=True)
        s.W = np.where(sm > 0, M / np.maximum(sm, 1e-6), 0)
        s.names = names
        s.face = None

    def skin(s, pose, V=None, W=None):
        """Aplica la pose a los vértices del cuerpo (o a otros con sus pesos)."""
        V = s.V if V is None else V
        W = s.W if W is None else W
        B = s.mats(pose)
        out = np.zeros((len(V), 3))
        for i, n in enumerate(s.names):
            w = W[:, i]
            m = w > 0
            if m.any():
                M = B[n]
                out[m] += w[m, None] * (V[m] @ M[:3, :3].T + M[:3, 3])
        z = W.sum(1) <= 0
        out[z] = V[z]
        return out

    def group(s, *gs):
        """Caras (quads) y vértices de uno o más grupos del modelo base."""
        fs = [f for g in gs for f in s.B["F"][g]]
        return fs

    def puno(s, pose, lado, c=1.0, pulgar=1.0):
        """Cierra la mano. Los dedos giran sobre el eje de los nudillos."""
        J = lambda n: s.bones[n][1]
        ax = J(f"index1.{lado}") - J(f"pinky1.{lado}")
        ax /= np.linalg.norm(ax)
        k = 1 if lado == "L" else -1
        for fn in FING[1:]:
            for j, a in ((1, 62), (2, 78), (3, 48)):
                pose[f"{fn}{j}.{lado}"] = giro(ax, a * c * k)
        d = J(f"thumb2.{lado}") - J(f"thumb1.{lado}")
        p = np.cross(d, ax)
        p /= np.linalg.norm(p)
        pose[f"thumb1.{lado}"] = giro(p, -18 * k * pulgar) @ giro(ax, 22 * k * pulgar)
        pose[f"thumb2.{lado}"] = giro(ax, 30 * k * pulgar)
        pose[f"thumb3.{lado}"] = giro(ax, 34 * k * pulgar)
        return pose


def giro(ax, deg):
    a = math.radians(deg)
    x, y, z = np.asarray(ax, float) / np.linalg.norm(ax)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


# ---------------------------------------------------------------- Blender
import bpy  # noqa: E402
import taller  # noqa: E402


def malla(name, V, faces, mat=None, col=None, sub=0, attrs=None, smooth=True):
    """Objeto a partir de caras de cualquier tamaño; quita los vértices sin usar."""
    if isinstance(faces, np.ndarray):
        faces = faces.tolist()
    u, inv = np.unique(np.concatenate([np.asarray(f) for f in faces]), return_inverse=True)
    fs, k = [], 0
    for f in faces:
        fs.append(inv[k:k + len(f)].tolist())
        k += len(f)
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(V)[u].tolist(), [], fs)
    me.polygons.foreach_set("use_smooth", np.full(len(fs), smooth))
    if col is not None:
        c = np.asarray(col, F)
        c = np.tile(c, (len(u), 1)) if c.ndim == 1 else c[u]
        a = me.attributes.new("Col", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.column_stack([c, np.ones(len(u), F)]).astype(F).ravel())
    for n, v in (attrs or {}).items():
        a = me.attributes.new(n, "FLOAT", "POINT")
        a.data.foreach_set("value", np.asarray(v, F)[u])
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if mat is not None:
        me.materials.append(mat)
    if sub:
        m = o.modifiers.new("sub", "SUBSURF")
        m.levels = m.render_levels = sub
    o["u"] = 0
    return o, u


class Nodos:
    """Atajos para armar materiales."""

    def __init__(s, name):
        s.m = bpy.data.materials.new(name)
        s.m.use_nodes = True
        s.T = s.m.node_tree
        s.b = s.T.nodes["Principled BSDF"]

    def n(s, t, **kw):
        x = s.T.nodes.new("ShaderNode" + t)
        for k, v in kw.items():
            if hasattr(x, k):
                setattr(x, k, v)
            else:
                x.inputs[k.replace("_", " ")].default_value = v
        return x

    def l(s, a, b):
        s.T.links.new(a, b)

    def attr(s, name, vec=False):
        return s.n("Attribute", attribute_name=name).outputs["Color" if vec else "Fac"]

    def ruido(s, esc, det=4, dist=0.0, vec=None, r=0.55):
        x = s.n("TexNoise")
        x.inputs["Scale"].default_value, x.inputs["Detail"].default_value, x.inputs["Distortion"].default_value, x.inputs["Roughness"].default_value = esc, det, dist, r
        s.l(vec or s.obj(), x.inputs["Vector"])
        return x.outputs["Fac"]

    def voro(s, esc, feat="F1", out="Distance", vec=None, rnd=1.0):
        x = s.n("TexVoronoi")
        x.feature = feat
        x.inputs["Scale"].default_value = esc
        x.inputs["Randomness"].default_value = rnd
        s.l(vec or s.obj(), x.inputs["Vector"])
        return x.outputs[out]

    def obj(s):
        if not hasattr(s, "_o"):
            s._o = s.n("TexCoord").outputs["Object"]
        return s._o

    def esc(s, v, vec=None):
        x = s.n("Mapping")
        x.inputs["Scale"].default_value = v
        s.l(vec or s.obj(), x.inputs[0])
        return x.outputs[0]

    def rampa(s, fac, stops):
        x = s.n("ValToRGB")
        e = x.color_ramp.elements
        while len(e) > 1:
            e.remove(e[-1])
        for i, (p, c) in enumerate(stops):
            c = (c, c, c) if np.ndim(c) == 0 else tuple(c)
            k = e[0] if i == 0 else e.new(p)
            k.position = p
            k.color = (*c, 1)
        s.l(fac, x.inputs[0])
        return x.outputs[0]

    def mezcla(s, f, a, b, modo="MIX"):
        x = s.n("Mix")
        x.data_type = "RGBA"
        x.blend_type = modo
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, "links") or hasattr(v, "is_linked"):
                s.l(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v if np.ndim(v) == 0 else (*v, 1)
        return x.outputs[2]

    def mate(s, op, a, b=0.0):
        x = s.n("Math")
        x.operation = op
        for i, v in ((0, a), (1, b)):
            if hasattr(v, "is_linked"):
                s.l(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v
        return x.outputs[0]

    def punta(s):
        return s.n("NewGeometry").outputs["Pointiness"]

    def relieve(s, h, fuerza, dist=0.004, prev=None):
        x = s.n("Bump")
        x.inputs["Strength"].default_value = fuerza
        x.inputs["Distance"].default_value = dist
        s.l(h, x.inputs["Height"])
        if prev is not None:
            s.l(prev, x.inputs["Normal"])
        return x.outputs[0]

    def set(s, **kw):
        for k, v in kw.items():
            i = s.b.inputs[k.replace("_", " ")]
            if hasattr(v, "is_linked"):
                s.l(v, i)
            else:
                i.default_value = v if np.ndim(v) == 0 else ((*v, 1) if len(v) == 3 and i.type == "RGBA" else v)
        return s


def piel_mat(tono, rojo=0.5, vieja=0.0, mugre=0.35, muerta=False):
    """Piel con poros, zonas rojizas, sombra de barba y suciedad. Usa los atributos rojo, barba y labio."""
    N = Nodos("piel")
    t = np.asarray(tono)
    base_c = N.mezcla(N.ruido(9, 5), tuple(t * 0.86), tuple(np.minimum(1, t * 1.12)))
    base_c = N.mezcla(N.mate("MULTIPLY", N.rampa(N.ruido(60, 3), [(0.55, 0), (0.72, 1)]), 0.35), base_c, tuple(t * np.array([0.62, 0.45, 0.40])))
    sangre = tuple(t * np.array([0.95, 0.52, 0.46])) if not muerta else tuple(t * np.array([0.45, 0.55, 0.60]))
    base_c = N.mezcla(N.mate("MULTIPLY", N.attr("rojo"), rojo), base_c, sangre)
    base_c = N.mezcla(N.mate("MULTIPLY", N.attr("labio"), 0.75), base_c, tuple(t * np.array([0.72, 0.36, 0.34])) if not muerta else tuple(t * np.array([0.35, 0.40, 0.46])))
    base_c = N.mezcla(N.mate("MULTIPLY", N.attr("barba"), 0.45), base_c, tuple(t * np.array([0.40, 0.36, 0.38])))
    if mugre:
        base_c = N.mezcla(N.mate("MULTIPLY", N.rampa(N.ruido(7, 8, 0.6), [(0.48, 0), (0.66, 1)]), mugre), base_c, (0.055, 0.038, 0.030))
    cav = N.rampa(N.punta(), [(0.42, 0.45), (0.5, 1.0), (0.58, 1.12)])
    base_c = N.mezcla(1.0, base_c, cav, "MULTIPLY")
    poros = N.voro(420, "F1")
    b = N.relieve(poros, 0.22, 0.0009)
    b = N.relieve(N.ruido(110, 5), 0.30 + vieja * 0.5, 0.0016, b)
    b = N.relieve(N.ruido(26, 4, 1.2, N.esc((1, 1, 2.4))), 0.16 + vieja * 0.6, 0.004, b)
    N.set(Base_Color=base_c, Roughness=N.rampa(N.ruido(30, 4), [(0.3, 0.40), (0.7, 0.58)]), Normal=b, Subsurface_Weight=0.16 if not muerta else 0.10, Subsurface_Radius=(1.0, 0.32, 0.16) if not muerta else (0.5, 0.7, 0.6), Subsurface_Scale=0.012, Specular_IOR_Level=0.42)
    return N.m


def mascaras(h):
    """Zonas de la cara a partir de distancias a puntos de referencia, en reposo."""
    V = h.V
    J = h.joint
    ojoL, ojoR = J("joint-l-eye"), J("joint-r-eye")
    m = (ojoL + ojoR) / 2
    u = np.linalg.norm(ojoL - ojoR) / 0.065
    cab = h.W[:, h.names.index("head")] > 0.5
    fr = V[:, 1] < h.bones["head"][1][1]
    mouth = np.unique(np.concatenate([np.ravel(f) for f in h.B["F"]["helper-upper-teeth"]] + [np.ravel(f) for f in h.B["F"]["helper-lower-teeth"]]))
    bz = V[mouth, 2].mean()
    by = V[mouth, 1].min()
    boca = np.array([0, by - 0.006 * u, bz])
    nariz_i = np.where(cab & (np.abs(V[:, 0]) < 0.012 * u) & (V[:, 2] < m[2]) & (V[:, 2] > bz))[0]
    nariz = V[nariz_i[np.argmin(V[nariz_i, 1])]]
    g = lambda c, r, e=(1, 1, 1): np.exp(-(((V - c) / (np.asarray(r) * u * np.asarray(e))) ** 2).sum(1))
    rojo = g(nariz + [0, 0.008, 0], 0.017) * 1.0
    for s_, o in ((1, ojoL), (-1, ojoR)):
        rojo = np.maximum(rojo, 0.75 * g(o + np.array([0.012 * s_, 0.0, -0.040]) * u, (0.022, 0.03, 0.018)))
        rojo = np.maximum(rojo, 0.55 * g(o + np.array([0.0, -0.012, -0.013]) * u, (0.02, 0.02, 0.007)))
        rojo = np.maximum(rojo, 0.8 * (np.abs(V[:, 0]) > 0.066 * u) * g(np.array([0.078 * s_ * u, m[1] + 0.085 * u, m[2] - 0.018 * u]), (0.02, 0.03, 0.04)))
    lab = g(boca, (0.026, 0.014, 0.0085))
    lab = step(lab, 0.30, 0.62) * (V[:, 1] < by + 0.004 * u)
    # zona de barba: mandíbula, mentón y bigote
    z = V[:, 2]
    y = V[:, 1]
    ment = bz - 0.050 * u
    lat = np.abs(V[:, 0]) / u
    linea = bz + 0.004 * u + np.clip(lat - 0.030, 0, 1) * 0.62 * u
    d = step(-(z - linea), -0.004 * u, 0.012 * u) * (z > ment - 0.030 * u) * (y < m[1] + 0.062 * u)
    big = (z < nariz[2] - 0.008 * u) * (z > bz) * (lat < 0.036) * (y < by + 0.02 * u)
    bar = np.clip(np.maximum(d, big), 0, 1) * cab * (1 - lab) * (1 - step(np.exp(-(((V - boca) / (np.array([0.024, 0.02, 0.0075]) * u)) ** 2).sum(1)), 0.25, 0.5))
    cue = step(-(z), -(m[2] + 0.055 * u) - 10, 0)  # sin uso
    # cuero cabelludo
    front = m[2] + (0.062 * u)
    ang = (y - m[1]) / u
    lim = front - np.clip(ang - 0.030, 0, 0.08) * 0.62 * u - np.clip(ang - 0.085, 0, 1) * 1.55 * u
    cas = step(z, lim - 0.004 * u, lim + 0.008 * u) * cab * ((lat < 0.0745) | (z > m[2] + 0.02 * u) | (ang > 0.11))
    cej = 0
    for s_, o in ((1, ojoL), (-1, ojoR)):
        px = (V[:, 0] - o[0]) * s_ / u
        arco = o[2] + (0.0195 + 0.005 * np.sin((px + 0.018) / 0.045 * 2.4)) * u
        cej = np.maximum(cej, np.exp(-((z - arco) / (0.0042 * u)) ** 2) * step(px, -0.024, -0.016) * (1 - step(px, 0.020, 0.030)) * (y < m[1] + 0.02 * u))
    return dict(rojo=rojo * cab, labio=lab * cab, barba=bar, casco=cas, ceja=cej * cab, u=u, ojos=(ojoL, ojoR), boca=boca, nariz=nariz, medio=m)


def ojo_mat(iris=(0.10, 0.055, 0.02), eje=None, centro=None, r=0.012, brillo=0.0, blanco=1.0):
    """Globo del ojo: iris y pupila por ángulo respecto al eje de la mirada."""
    N = Nodos("ojo")
    vm = N.n("VectorMath", operation="SUBTRACT")
    N.l(N.obj(), vm.inputs[0])
    vm.inputs[1].default_value = tuple(centro)
    nz = N.n("VectorMath", operation="NORMALIZE")
    N.l(vm.outputs[0], nz.inputs[0])
    dt = N.n("VectorMath", operation="DOT_PRODUCT")
    N.l(nz.outputs[0], dt.inputs[0])
    dt.inputs[1].default_value = tuple(eje)
    ang = N.mate("ARCCOSINE", dt.outputs["Value"])
    i = np.asarray(iris)
    fib = N.ruido(300, 3)
    col = N.rampa(ang, [(0.0, 0.004), (0.150, 0.004), (0.165, tuple(i * 1.5)), (0.30, tuple(i)), (0.40, tuple(i * 0.35)), (0.44, tuple(i * 0.2)), (0.47, tuple(blanco * np.array((0.62, 0.55, 0.52)))), (0.75, tuple(blanco * np.array((0.70, 0.62, 0.58)))), (1.0, tuple(blanco * np.array((0.60, 0.36, 0.32))))])
    N.set(Base_Color=N.mezcla(0.25, col, fib, "OVERLAY"), Roughness=0.08, Coat_Weight=1.0, Coat_Roughness=0.02, Subsurface_Weight=0.05, Subsurface_Scale=0.004)
    if brillo:
        N.set(Emission_Color=N.rampa(ang, [(0.0, (0.55, 1.0, 0.92)), (0.35, (0.12, 0.75, 0.62)), (0.55, (0.0, 0.05, 0.05)), (1, 0.0)]), Emission_Strength=brillo)
    return N.m


class Cara:
    """Cara subdividida en la que se esculpen pliegues. Los puntos van en (x, z) respecto al punto medio de los ojos."""

    def __init__(s, h, k, mat, zmin=0.42, sub=3, semilla=7):
        s.h, s.k, s.u, s.M = h, k, k["u"], k["medio"]
        s.V = h.skin(None)
        s.caras = [f for f in h.group("body") if s.V[f, 2].mean() > s.M[2] - zmin]
        s.rng = np.random.default_rng(semilla)
        o, _ = malla("cara", s.V, s.caras, mat, sub=sub, attrs={a: k[a] for a in ("rojo", "labio", "barba")})
        dg = bpy.context.evaluated_depsgraph_get()
        s.me = me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        o.modifiers.clear()
        o.data = me
        s.n = n = len(me.vertices)
        s.P, s.N = np.empty(n * 3, F), np.empty(n * 3, F)
        me.vertices.foreach_get("co", s.P)
        me.vertices.foreach_get("normal", s.N)
        s.P, s.N = s.P.reshape(-1, 3).astype(float), s.N.reshape(-1, 3).astype(float)
        M, P = s.M, s.P
        s.frente = np.where((s.N[:, 1] < -0.12) & (P[:, 2] > M[2] - 0.16) & (P[:, 2] < M[2] + 0.12) & (P[:, 1] < M[1] + 0.10))[0]
        s.kd = cKDTree(P[s.frente][:, [0, 2]])
        s.D, s.AR = np.zeros(n), np.zeros(n)
        s.bz, s.nz = k["boca"][2] - M[2], k["nariz"][2] - M[2]

    def sobre(s, xz):
        """Lleva puntos (x, z) a la superficie de la cara."""
        q = np.asarray(xz, float) + [s.M[0], s.M[2]]
        _, i = s.kd.query(q, k=6)
        j = i[np.arange(len(q)), np.argmin(s.P[s.frente][i][:, :, 1], axis=1)]
        return s.P[s.frente][j]

    def surco(s, pts, hondo, ancho, muestras=48, punta=0.28, realce=0.45):
        """Un pliegue: canal con bordes que se levantan y puntas que se desvanecen."""
        from scipy.interpolate import PchipInterpolator
        p = np.asarray(pts, float)
        a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        t = np.linspace(0, a[-1], muestras)
        q = np.column_stack([PchipInterpolator(a, p[:, i])(t) for i in (0, 1)])
        q += np.cumsum(s.rng.normal(size=q.shape), 0) * 0.00012
        S = s.sobre(q)
        S = np.apply_along_axis(lambda c: np.convolve(np.r_[[c[0]] * 2, c, [c[-1]] * 2], np.ones(5) / 5, "valid"), 0, S)
        f = np.clip(np.minimum(t / a[-1], 1 - t / a[-1]) / punta, 0, 1) ** 0.7
        cerca = np.where((np.abs(s.P - S.mean(0)) < np.ptp(S, 0) / 2 + ancho * 5).all(1))[0]
        d, i = cKDTree(S).query(s.P[cerca], distance_upper_bound=ancho * 5)
        ok = np.isfinite(d)
        d, i, c = d[ok], i[ok], cerca[ok]
        s.D[c] -= hondo * f[i] * (np.exp(-(d / ancho) ** 2) - realce * np.exp(-((d - 2.0 * ancho) / (1.1 * ancho)) ** 2))
        s.AR[c] = np.maximum(s.AR[c], np.exp(-(d / ancho) ** 2) * f[i] * min(1, hondo / 0.0012))

    def vejez(s, frente=1.0, patas=1.0, boca=1.0, mejilla=1.0):
        """Las líneas de una cara vivida: frente, entrecejo, patas de gallo, ojeras, boca, mejillas."""
        S, bz, nz = s.surco, s.bz, s.nz
        for z0, w, dz in ((0.041, 0.040, 0.004), (0.050, 0.046, 0.005), (0.0595, 0.043, 0.005), (0.069, 0.034, 0.004)):
            x = np.linspace(-w, w, 9)
            S(np.column_stack([x, z0 + dz * np.cos(x / 0.05 * 1.57) + s.rng.normal(size=9) * 0.0009]), 0.00105 * frente, 0.0017)
        for l in (-1, 1):
            S([(0.0065 * l, 0.010), (0.0085 * l, 0.022), (0.0075 * l, 0.036)], 0.0009 * frente, 0.0018)
            for a, L, hh in ((42, 0.020, 0.0008), (20, 0.027, 0.0011), (0, 0.030, 0.0012), (-20, 0.029, 0.0011), (-42, 0.025, 0.0009)):
                r = math.radians(a)
                c, d = np.array([0.0495 * l, 0.001 + 0.004 * math.sin(r)]), np.array([math.cos(r) * l, math.sin(r)])
                S([c, c + d * L * 0.5 + [0, 0.0012], c + d * L], hh * patas, 0.0013)
            for dz, hh in ((0.0, 0.0012), (0.0055, 0.0011), (0.011, 0.0008)):
                S([(0.015 * l, -0.011 - dz * 0.6), (0.024 * l, -0.0165 - dz), (0.036 * l, -0.0175 - dz), (0.049 * l, -0.0105 - dz * 1.1)], hh * patas, 0.0014)
            S([(0.0175 * l, nz + 0.007), (0.0225 * l, nz - 0.004), (0.0290 * l, bz + 0.009), (0.0335 * l, bz - 0.006), (0.0345 * l, bz - 0.017)], 0.0027 * boca, 0.0030, punta=0.2)
            S([(0.0275 * l, bz - 0.002), (0.0300 * l, bz - 0.013), (0.0280 * l, bz - 0.027)], 0.0017 * boca, 0.0022)
            for x0, z0, L in ((0.040, -0.034, 0.024), (0.0475, -0.036, 0.034), (0.0545, -0.033, 0.040)):
                S([(x0 * l, z0), ((x0 - 0.0015) * l, z0 - L * 0.5), ((x0 - 0.0075) * l, z0 - L)], 0.00048 * mejilla, 0.0021, punta=0.45, realce=0.25)
            S([(0.040 * l, bz - 0.004), (0.042 * l, bz - 0.020), (0.036 * l, bz - 0.036)], 0.0008 * mejilla, 0.0018)
        for x in np.linspace(-0.019, 0.019, 9):
            S([(x, bz + 0.0055), (x * 0.96, bz + 0.0145)], 0.00060 * boca, 0.0008, 24)
        for x in np.linspace(-0.015, 0.015, 6):
            S([(x, bz - 0.0075), (x * 1.04, bz - 0.0150)], 0.00045 * boca, 0.0008, 24)
        S([(-0.014, bz - 0.0215), (0, bz - 0.0195), (0.014, bz - 0.0215)], 0.0011 * boca, 0.0021)

    def grano(s, fuerza=1.0):
        """Arruguitas cruzadas donde la piel es delgada, y pliegues del cuello."""
        q, M = s.P / s.u, s.M
        gr = np.abs(fbm(q * [1, 1, 2.6], 95, 5, 3)) + np.abs(fbm(q * [2.4, 1, 1], 80, 9, 3))
        s.D -= (0.40 - gr).clip(0, 1) * 0.0010 * fuerza * (s.P[:, 2] > M[2] - 0.13)
        c = s.P - [M[0], 0, M[2]]
        cu = (c[:, 2] < -0.105) & (c[:, 2] > -0.24)
        for z0 in (-0.128, -0.146, -0.163):
            s.D -= cu * 0.0013 * fuerza * np.exp(-((c[:, 2] - z0 - 0.006 * np.cos(c[:, 0] * 30)) / 0.0021) ** 2)

    def aplica(s, rojo=None):
        """Mueve la malla y enrojece (o amorata) el fondo de los pliegues. rojo(P) suma color por zonas."""
        s.me.vertices.foreach_set("co", (s.P + s.N * (s.D * s.u)[:, None]).astype(F).ravel())
        a, r = s.me.attributes.get("rojo"), np.empty(s.n, F)
        a.data.foreach_get("value", r)
        r = r + s.AR * 0.55
        if rojo is not None:
            r = r + rojo(s.P)
        a.data.foreach_set("value", np.clip(r, 0, 1).astype(F))
        s.me.update()

    def ojos(s, mira, iris, brillo=0.0, blanco=1.0):
        m = np.asarray(mira, float) / np.linalg.norm(mira)
        for g, e in (("helper-l-eye", s.k["ojos"][0]), ("helper-r-eye", s.k["ojos"][1])):
            malla(g, s.V, s.h.group(g), ojo_mat(iris, m, e, brillo=brillo, blanco=blanco), sub=2)
