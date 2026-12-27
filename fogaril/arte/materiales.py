"""Materiales de fantasía medieval. El color base viene del atributo Col de cada pieza; aquí va el uso: mugre, filo y relieve."""
import bpy
import numpy as np


class N:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name)
        s.m.use_nodes = True
        s.T = s.m.node_tree
        s.b = s.T.nodes["Principled BSDF"]
        s.o = s.n("TexCoord").outputs["Object"]
        s.col = s.n("Attribute", attribute_name="Col").outputs["Color"]
        s.p = s.n("NewGeometry").outputs["Pointiness"]

    def n(s, t, **kw):
        x = s.T.nodes.new("ShaderNode" + t)
        for k, v in kw.items():
            setattr(x, k, v)
        return x

    def l(s, a, b):
        s.T.links.new(a, b)

    def ruido(s, esc, det=5, dis=0.0, vec=None):
        x = s.n("TexNoise")
        for k, v in (("Scale", esc), ("Detail", det), ("Distortion", dis)):
            x.inputs[k].default_value = v
        s.l(vec or s.o, x.inputs["Vector"])
        return x.outputs["Fac"]

    def voro(s, esc, feat="F1", rnd=1.0, vec=None):
        x = s.n("TexVoronoi")
        x.feature = feat
        x.inputs["Scale"].default_value = esc
        x.inputs["Randomness"].default_value = rnd
        s.l(vec or s.o, x.inputs["Vector"])
        return x.outputs["Distance"]

    def esc(s, v):
        x = s.n("Mapping")
        x.inputs["Scale"].default_value = v
        s.l(s.o, x.inputs[0])
        return x.outputs[0]

    def r(s, fac, *stops):
        """Rampa de grises: (pos, valor)..."""
        x = s.n("ValToRGB")
        e = x.color_ramp.elements
        while len(e) > 1:
            e.remove(e[-1])
        for i, (p, c) in enumerate(stops):
            k = e[0] if i == 0 else e.new(p)
            k.position = p
            k.color = (c, c, c, 1) if np.ndim(c) == 0 else (*c, 1)
        s.l(fac, x.inputs[0])
        return x.outputs[0]

    def por(s, c, f):
        """Color por escalar."""
        x = s.n("VectorMath", operation="SCALE")
        s.l(c, x.inputs[0])
        if hasattr(f, "is_linked"):
            s.l(f, x.inputs["Scale"])
        else:
            x.inputs["Scale"].default_value = f
        return x.outputs[0]

    def mul(s, a, b):
        x = s.n("Math", operation="MULTIPLY")
        for i, v in enumerate((a, b)):
            if hasattr(v, "is_linked"):
                s.l(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v
        return x.outputs[0]

    def mez(s, f, a, b):
        x = s.n("Mix", data_type="RGBA")
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, "is_linked"):
                s.l(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v if np.ndim(v) == 0 else (*v, 1)
        return x.outputs[2]

    def bump(s, h, f, d, prev=None):
        x = s.n("Bump")
        x.inputs["Strength"].default_value = f
        x.inputs["Distance"].default_value = d
        s.l(h, x.inputs["Height"])
        if prev is not None:
            s.l(prev, x.inputs["Normal"])
        return x.outputs[0]

    def pon(s, **kw):
        for k, v in kw.items():
            i = s.b.inputs[k.replace("_", " ")]
            if hasattr(v, "is_linked"):
                s.l(v, i)
            else:
                i.default_value = v


def crea(kind):
    M = N(kind)
    c = M.col
    P = dict(  # rugosidad, metal, variación, mugre, filo, hueco
        metal=(0.34, 1.0, 0.30, 0.30, 1.1, 0.75), malla=(0.36, 0.95, 0.25, 0.35, 0.5, 0.7), tela=(0.93, 0, 0.22, 0.32, 0.45, 0.70),
        lana=(0.95, 0, 0.30, 0.30, 0.5, 0.7), cuero=(0.50, 0, 0.35, 0.30, 1.2, 0.75), madera=(0.62, 0, 0.35, 0.30, 0.9, 0.7), roca=(0.82, 0, 0.40, 0.20, 1.5, 0.75),
        piel=(0.66, 0, 0.24, 0.30, 0.5, 0.65), hueso=(0.58, 0, 0.25, 0.35, 0.8, 0.8), pelo=(0.62, 0, 0.35, 0.15, 0.7, 0.75), pluma=(0.68, 0, 0.22, 0.12, 0.6, 0.6),
        escama=(0.40, 0, 0.22, 0.18, 1.2, 0.8), membrana=(0.50, 0, 0.25, 0.10, 0.4, 0.5), esmalte=(0.30, 0, 0.20, 0.30, 0.9, 0.7), nacar=(0.28, 0.1, 0.15, 0.12, 0.7, 0.7),
        bruma=(0.55, 0, 0.20, 0.05, 0.4, 0.5), ojo=(0.08, 0, 0, 0, 0, 0), brillo=(0.8, 0, 0, 0, 0, 0))
    rough, metal, var, mugre, filo, hueco = P[kind]
    if var:
        c = M.por(c, M.r(M.ruido(6, 8, 0.4), (0.30, 1 - var), (0.70, 1 + var)))
    if filo:
        k = M.r(M.p, (0.505, 0.0), (0.56, 1.0))
        cl = M.por(M.col, 1.0 + filo)
        c = M.mez(M.mul(k, 0.75), c, cl)
    if hueco:
        c = M.por(c, M.r(M.p, (0.42, 1 - hueco), (0.497, 1.0)))
    if mugre:
        k = M.mul(M.r(M.ruido(8, 9, 0.7), (0.50, 0.0), (0.68, 1.0)), mugre * 1.6)
        c = M.mez(k, c, (0.085, 0.036, 0.016) if kind in ("metal", "malla") else (0.030, 0.021, 0.017))
    b = None
    if kind == "metal":
        b = M.bump(M.voro(26, "SMOOTH_F1"), 0.25, 0.0030)
        b = M.bump(M.ruido(60, 3, 0, M.esc((1, 1, 0.06))), 0.10, 0.0010, b)
        rg = M.r(M.ruido(9, 8), (0.30, rough - 0.10), (0.70, rough + 0.20))
        M.pon(Roughness=rg)
    elif kind == "malla":
        d = M.voro(110, "F1", 0.14, M.esc((1, 1, 1.2)))
        a = M.r(d, (0.0, 0.0), (0.14, 0.05), (0.30, 1.0), (0.45, 0.7), (0.60, 0.0))
        c = M.por(c, M.r(a, (0.0, 0.05), (1.0, 1.15)))
        b = M.bump(a, 1.0, 0.0055)
        M.pon(Roughness=rough)
    elif kind in ("tela", "lana"):
        w = M.n("TexWave", bands_direction="Z")
        w.inputs["Scale"].default_value = 130
        w.inputs["Distortion"].default_value = 0.8
        M.l(M.o, w.inputs["Vector"])
        w2 = M.n("TexWave", bands_direction="X")
        w2.inputs["Scale"].default_value = 130
        w2.inputs["Distortion"].default_value = 0.8
        M.l(M.o, w2.inputs["Vector"])
        b = M.bump(w.outputs["Fac"], 0.22, 0.0016)
        b = M.bump(w2.outputs["Fac"], 0.22, 0.0016, b)
        b = M.bump(M.ruido(28 if kind == "tela" else 70, 7, 0.7), 0.42 if kind == "tela" else 0.85, 0.006, b)
        c = M.por(c, M.r(M.ruido(55, 6, 0.4), (0.34, 0.72), (0.66, 1.22)))
        M.pon(Roughness=rough, Sheen_Weight=0.12, Specular_IOR_Level=0.2)
        M.l(M.col, M.b.inputs["Sheen Tint"])
    elif kind == "cuero":
        b = M.bump(M.voro(120, "DISTANCE_TO_EDGE"), 0.22, 0.0018)
        b = M.bump(M.ruido(34, 6, 0.8), 0.38, 0.004, b)
        M.pon(Roughness=M.r(M.ruido(18, 5), (0.3, 0.36), (0.7, 0.62)))
    elif kind in ("madera", "pelo"):
        v = M.ruido(75, 6, 1.0, M.esc((1, 1, 0.07)))
        c = M.por(c, M.r(v, (0.32, 0.50), (0.68, 1.30)))
        b = M.bump(v, 0.55 if kind == "madera" else 1.0, 0.0045)
        M.pon(Roughness=rough)
    elif kind == "roca":
        b = M.bump(M.ruido(16, 11, 0.3), 0.60, 0.016)
        b = M.bump(M.voro(9, "DISTANCE_TO_EDGE"), 0.35, 0.010, b)
        c = M.por(c, M.r(M.ruido(70, 3), (0.42, 0.85), (0.64, 1.25)))
        M.pon(Roughness=M.r(M.ruido(10, 6), (0.3, 0.62), (0.7, 0.95)))
    elif kind == "escama":
        b = M.bump(M.voro(46, "DISTANCE_TO_EDGE"), 0.55, 0.006)
        b = M.bump(M.ruido(130, 4), 0.20, 0.002, b)
        M.pon(Roughness=M.r(M.ruido(14, 6), (0.3, 0.42), (0.7, 0.68)), Specular_IOR_Level=0.40)
    elif kind in ("piel", "hueso", "nacar", "bruma", "membrana", "pluma", "esmalte"):
        b = M.bump(M.ruido({"piel": 70, "hueso": 34, "pluma": 90}.get(kind, 40), 6, 0.6), 0.32, 0.004)
        if kind == "membrana":
            b = M.bump(M.voro(7, "DISTANCE_TO_EDGE"), 0.4, 0.010, b)
        M.pon(Roughness=rough)
        if kind in ("piel", "hueso", "nacar", "bruma"):
            M.pon(Subsurface_Weight=0.10, Subsurface_Scale=0.03, Subsurface_Radius=(1, 0.4, 0.25))
        if kind in ("nacar", "esmalte"):
            M.pon(Coat_Weight=0.4, Coat_Roughness=0.15)
    else:
        M.pon(Roughness=rough)
        if kind == "ojo":
            M.pon(Coat_Weight=1.0)
    M.pon(Metallic=metal, Base_Color=c)
    if b is not None:
        M.pon(Normal=b)
    M.l(M.col, M.b.inputs["Emission Color"])
    g = M.n("Attribute", attribute_name="Glow").outputs["Fac"]
    M.l(g, M.b.inputs["Emission Strength"])
    if kind == "membrana":
        t = M.n("BsdfTranslucent")
        M.l(c, t.inputs["Color"])
        x = M.n("MixShader")
        x.inputs[0].default_value = 0.35
        M.l(M.b.outputs[0], x.inputs[1])
        M.l(t.outputs[0], x.inputs[2])
        M.l(x.outputs[0], M.T.nodes["Material Output"].inputs["Surface"])
    return M.m
