"""Fotografía de la dragona: materiales de piel, queratina, ojo y membrana; luces de estudio y cámara (Cycles)."""
import math

import bpy
import numpy as np
from mathutils import Vector

from fino import F, norm
from taller import area, quiet, reset, shoot  # noqa: F401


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

    def attr(s, name, sal="Fac"):
        return s.n("Attribute", attribute_name=name).outputs[sal]

    def ruido(s, vec, esc, det=4, r=0.55, dist=0.0):
        x = s.n("TexNoise")
        for k, v in (("Scale", esc), ("Detail", det), ("Roughness", r), ("Distortion", dist)):
            x.inputs[k].default_value = v
        s.l(vec, x.inputs["Vector"])
        return x.outputs["Fac"]

    def voro(s, vec, esc, feat="F1", sal="Distance"):
        x = s.n("TexVoronoi")
        x.feature = feat
        x.inputs["Scale"].default_value = esc
        s.l(vec, x.inputs["Vector"])
        return x.outputs[sal]

    def estira(s, vec, v):
        x = s.n("Mapping")
        x.inputs["Scale"].default_value = v
        s.l(vec, x.inputs[0])
        return x.outputs[0]

    def mate(s, op, a, b=0.0):
        x = s.n("Math", operation=op)
        for i, v in ((0, a), (1, b)):
            if hasattr(v, "is_linked"):
                s.l(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v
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
            if hasattr(v, "is_linked"):
                s.l(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v if np.ndim(v) == 0 else (*v, 1)
        return x.outputs[2]

    def relieve(s, h, fuerza, dist, prev=None):
        x = s.n("Bump")
        x.inputs["Strength"].default_value = fuerza
        x.inputs["Distance"].default_value = dist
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
                i.default_value = v if np.ndim(v) == 0 else ((*v, 1) if len(v) == 3 and i.type == "RGBA" else v)
        return s


def objeto(name, V, T, at, mat):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", np.asarray(V, F).ravel())
    me.loops.add(len(T) * 3)
    me.loops.foreach_set("vertex_index", np.asarray(T, np.int32).ravel())
    me.polygons.add(len(T))
    me.polygons.foreach_set("loop_start", np.arange(0, len(T) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(T), bool))
    me.update(calc_edges=True)
    for k, v in at.items():
        v = np.asarray(v, F)
        if k == "Col":
            a = me.attributes.new(k, "FLOAT_COLOR", "POINT")
            a.data.foreach_set("color", np.column_stack([v, np.ones(len(V), F)]).astype(F).ravel())
        elif v.ndim == 2:
            a = me.attributes.new(k, "FLOAT_VECTOR", "POINT")
            a.data.foreach_set("vector", v.ravel())
        else:
            a = me.attributes.new(k, "FLOAT", "POINT")
            a.data.foreach_set("value", v)
    o = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    bpy.context.scene.collection.objects.link(o)
    return o


def m_piel(k=1.0, sss=0.10, brasa=(1.0, 0.22, 0.03)):
    """Escama: color por vértice, grano fino, humedad donde toca y un poco de luz que atraviesa la piel."""
    N = Nodos("piel")
    p = N.attr("P0", "Vector")
    col = N.attr("Col", "Color")
    hum = N.attr("Hum")
    g1 = N.ruido(p, 190 * k, 5, 0.62)
    g2 = N.ruido(N.estira(p, (1, 0.35, 1)), 420 * k, 3, 0.5)
    c = N.mezcla(0.55, col, N.rampa(g1, [(0.28, 0.30), (0.5, 0.50), (0.74, 0.72)]), "OVERLAY")
    r = N.mate("ADD", N.attr("Rug"), N.mate("MULTIPLY", N.mate("SUBTRACT", g1, 0.5), 0.42))
    b = N.relieve(g2, 0.20, 0.0012 / k)
    b = N.relieve(g1, 0.42, 0.0022 / k, b)
    N.pon(Base_Color=c, Roughness=r, Normal=b, Subsurface_Weight=sss, Subsurface_Radius=(1.0, 0.24, 0.12), Subsurface_Scale=0.014 / k, Specular_IOR_Level=0.46, Coat_Weight=N.mate("MULTIPLY", hum, 0.85), Coat_Roughness=0.07, Emission_Color=brasa, Emission_Strength=N.attr("Bri"))
    return N.m


def m_queratina(k=1.0):
    N = Nodos("queratina")
    p = N.attr("P0", "Vector")
    g = N.ruido(p, 95 * k, 6, 0.65)
    v = N.ruido(p, 330 * k, 3, 0.5)
    c = N.mezcla(0.6, N.attr("Col", "Color"), N.rampa(g, [(0.30, 0.28), (0.5, 0.5), (0.72, 0.74)]), "OVERLAY")
    N.pon(Base_Color=c, Roughness=N.mate("ADD", N.attr("Rug"), N.mate("MULTIPLY", N.mate("SUBTRACT", g, 0.5), 0.5)), Normal=N.relieve(v, 0.18, 0.0010 / k, N.relieve(g, 0.35, 0.0030 / k)), Subsurface_Weight=0.06, Subsurface_Radius=(1.0, 0.6, 0.35), Subsurface_Scale=0.010 / k, Specular_IOR_Level=0.5, Coat_Weight=N.mate("MULTIPLY", N.attr("Hum"), 0.6), Coat_Roughness=0.10)
    return N.m


def m_diente(k=1.0):
    N = Nodos("diente")
    p = N.attr("P0", "Vector")
    N.pon(Base_Color=N.attr("Col", "Color"), Roughness=N.attr("Rug"), Normal=N.relieve(N.ruido(p, 260 * k, 4), 0.15, 0.0010 / k), Subsurface_Weight=0.28, Subsurface_Radius=(1.0, 0.72, 0.45), Subsurface_Scale=0.008 / k, Coat_Weight=0.55, Coat_Roughness=0.06)
    return N.m


def m_membrana(k=1.0, luz=0.36):
    """Piel de ala: deja pasar la luz donde es delgada (Gro: 0 delgada, 1 gruesa)."""
    N = Nodos("membrana")
    p = N.attr("P0", "Vector")
    col = N.attr("Col", "Color")
    g = N.ruido(p, 26 * k, 5, 0.6)
    c = N.mezcla(0.5, col, N.rampa(g, [(0.28, 0.32), (0.5, 0.5), (0.74, 0.70)]), "OVERLAY")
    N.pon(Base_Color=c, Roughness=N.attr("Rug"), Normal=N.relieve(N.ruido(N.estira(p, (1, 0.3, 1)), 60 * k, 4), 0.35, 0.006), Specular_IOR_Level=0.40)
    t = N.n("BsdfTranslucent")
    N.l(N.mezcla(1.0, N.mezcla(0.0, c, c), (1.9, 1.5, 1.25), "MULTIPLY"), t.inputs["Color"])
    mx = N.n("MixShader")
    N.l(N.mate("MULTIPLY", N.mate("SUBTRACT", 1.0, N.attr("Gro")), luz), mx.inputs[0])
    N.l(N.b.outputs[0], mx.inputs[1])
    N.l(t.outputs[0], mx.inputs[2])
    N.l(mx.outputs[0], N.T.nodes["Material Output"].inputs["Surface"])
    return N.m


def ojo(centro, r, mira, cols, name="ojo", brillo=0.0, pupila=0.20, giro=0.0):
    """Ojo de reptil: iris hundido con fibras y pupila de rendija, córnea abombada encima. Devuelve los objetos."""
    a = norm(np.asarray(mira, float))
    t = norm(np.cross([0, 0, 1.0], a))
    u = np.cross(a, t)
    g = math.radians(giro)
    t, u = t * math.cos(g) + u * math.sin(g), -t * math.sin(g) + u * math.cos(g)
    c = np.asarray(centro, float)
    n, m = 90, 220
    # iris: cuenco que se hunde hacia la pupila
    ro, th = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 2 * np.pi, m, endpoint=False), indexing="ij")
    amp = 0.93
    R = r * 0.985
    x, y = ro * np.cos(th), ro * np.sin(th)
    an = ro * amp * np.pi / 2
    zi = np.where(ro < 0.80, np.cos(0.80 * amp * np.pi / 2) + 0.10 * (0.80 - ro) - 0.03, np.cos(an))
    ri = np.where(ro < 0.80, np.sin(0.80 * amp * np.pi / 2) * ro / 0.80, np.sin(an))
    V = c + R * ((ri * np.cos(th))[..., None] * t + (ri * np.sin(th))[..., None] * u + zi[..., None] * a)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m), indexing="ij")
    k = (j + 1) % m
    q = [(i * m + j).ravel(), ((i + 1) * m + j).ravel(), ((i + 1) * m + k).ravel(), (i * m + k).ravel()]
    T = np.vstack([np.column_stack([q[0], q[1], q[2]]), np.column_stack([q[0], q[2], q[3]])])
    from fino import fbm, suave
    P = np.column_stack([x.ravel(), y.ravel(), np.zeros(x.size)]).astype(F)
    ro_, th_ = ro.ravel(), th.ravel()
    D = np.column_stack([np.cos(th_) * 7, np.sin(th_) * 7, ro_ * 1.1]).astype(F)
    fib = fbm(D, 1.6, 3, 4)
    fib2 = fbm(D * [3, 3, 1], 1.8, 13, 3)
    ret = fbm(P, 9, 23, 4)
    c0, c1, c2 = (np.array(q, F) for q in cols)
    dp = np.abs(P[:, 0]) / (pupila * np.sqrt(np.clip(1 - (P[:, 1] / 0.70) ** 2, 1e-4, 1)) * (1 + 0.06 * fbm(P * [0, 9, 0], 1, 2, 2)))
    dp = np.where(np.abs(P[:, 1]) > 0.70, 9, dp)
    dist = np.minimum(ro_, 1)
    C = c0 + (c1 - c0) * suave(dist + 0.25 * fib, 0.18, 0.72)[:, None]
    C = C * (0.70 + 1.1 * np.clip(fib + 0.25, 0, 1) + 0.35 * fib2)[:, None]
    C = C + (c2 - C) * (0.75 * suave(ret, 0.02, 0.28) * suave(dist, 0.20, 0.55))[:, None]
    C = C + (c0 * 1.25 - C) * (0.65 * suave(dp, 1.9, 1.05))[:, None]
    C = C + (c2 * 0.35 - C) * suave(dist, 0.70, 0.82)[:, None]
    pup = suave(dp, 1.06, 0.97)
    C = C * (1 - pup)[:, None] + 0.0015 * pup[:, None]
    N = Nodos("iris")
    N.pon(Base_Color=N.attr("Col", "Color"), Roughness=0.42, Specular_IOR_Level=0.3, Emission_Color=N.attr("Col", "Color"), Emission_Strength=brillo)
    o1 = objeto(name, V.reshape(-1, 3) - a * (0.10 * r * pup)[:, None], T, dict(Col=np.clip(C, 0, 1)), N.m)
    # córnea
    M = Nodos("cornea")
    T2 = M.T.nodes
    T2.remove(M.b)
    tr, gl, mx, fr = T2.new("ShaderNodeBsdfTransparent"), T2.new("ShaderNodeBsdfGlossy"), T2.new("ShaderNodeMixShader"), T2.new("ShaderNodeFresnel")
    gl.inputs["Roughness"].default_value = 0.025
    fr.inputs["IOR"].default_value = 1.42
    M.l(fr.outputs[0], mx.inputs[0])
    M.l(tr.outputs[0], mx.inputs[1])
    M.l(gl.outputs[0], mx.inputs[2])
    M.l(mx.outputs[0], T2["Material Output"].inputs["Surface"])
    an = np.linspace(0, np.pi * 0.62, 70)
    ab = 1 + 0.085 * np.exp(-(an / 0.62) ** 2)
    A, H = np.meshgrid(an, np.linspace(0, 2 * np.pi, 120, endpoint=False), indexing="ij")
    rr = r * 1.003 * ab[:, None]
    V = c + (rr * np.sin(A) * np.cos(H))[..., None] * t + (rr * np.sin(A) * np.sin(H))[..., None] * u + (rr * np.cos(A))[..., None] * a
    i, j = np.meshgrid(np.arange(69), np.arange(120), indexing="ij")
    k = (j + 1) % 120
    q = [(i * 120 + j).ravel(), ((i + 1) * 120 + j).ravel(), ((i + 1) * 120 + k).ravel(), (i * 120 + k).ravel()]
    T = np.vstack([np.column_stack([q[0], q[1], q[2]]), np.column_stack([q[0], q[2], q[3]])])
    o2 = objeto(name + "_c", V.reshape(-1, 3), T, {}, M.m)
    o2.visible_shadow = False
    return [o1, o2]


def camara(foco, az, el, ancho, lente=85, size=(1000, 1000), nitido=None, f=None, giro=0.0):
    """Cámara que mira a foco; ancho: tamaño del cuadro a esa distancia. nitido/f: profundidad de campo."""
    sc = bpy.context.scene
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    fov = 2 * math.atan(18 / lente)
    dist = ancho / 2 / math.tan(fov / 2)
    c = bpy.data.cameras.new("c")
    c.lens, c.sensor_width = lente, 36
    c.clip_start, c.clip_end = 0.01, 500
    o = bpy.data.objects.new("c", c)
    o.location = Vector(foco) + d * dist
    q = (-d).to_track_quat("-Z", "Y")
    o.rotation_euler = q.to_euler()
    if giro:
        o.rotation_euler.rotate_axis("Z", math.radians(giro))
    if f:
        c.dof.use_dof = True
        c.dof.aperture_fstop = f
        c.dof.focus_distance = (o.location - Vector(nitido if nitido is not None else foco)).length
    sc.collection.objects.link(o)
    sc.camera = o
    return o


def luz(foco, az, el, r, size, fuerza, color, forma=None):
    a, e = math.radians(az), math.radians(el)
    p = np.asarray(foco, float) + np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)]) * r
    o = area(p, foco, size, fuerza * r * r, color)
    if forma:
        o.data.shape = "RECTANGLE"
        o.data.size_y = size * forma
    return o


def cielo(abajo, medio, arriba, fuerza=1.0):
    from taller import dome
    dome([(0.0, abajo), (0.46, abajo), (0.52, medio), (0.75, arriba), (1.0, arriba)], fuerza)
