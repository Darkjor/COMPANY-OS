"""Piezas de arquitectura medieval para la ciudad, el mapa y los campos de batalla.

Todo se arma con polígonos sueltos con UV en metros, agrupados por material. La piedra, la teja, la madera y el
encalado son materiales procedurales: el relieve sale de la textura y el bisel del propio sombreador.
"""
import math
from collections import defaultdict

import bpy
import numpy as np

F = np.float32


def hexc(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


def giro(z=0.0, x=0.0, y=0.0):
    a, b, c = (math.radians(v) for v in (x, y, z))
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Z @ Y @ X


class Kit:
    def __init__(s, semilla=1):
        s.pol = defaultdict(list)
        s.fuegos = []
        s.M = [np.eye(4)]
        s.g = np.random.default_rng(semilla)

    # -------------------------------------------------- colocación
    def en(s, x=0.0, y=0.0, z=0.0, g=0.0, e=1.0, inc=0.0):
        k = s

        class _C:
            def __enter__(c):
                T = np.eye(4)
                T[:3, :3] = giro(g, inc) * e
                T[:3, 3] = (x, y, z)
                k.M.append(k.M[-1] @ T)
                return k

            def __exit__(c, *a):
                k.M.pop()
        return _C()

    def _w(s, P):
        P = np.asarray(P, float).reshape(-1, 3)
        M = s.M[-1]
        return P @ M[:3, :3].T + M[:3, 3]

    def cara(s, mat, P, uv=None):
        P = np.asarray(P, float).reshape(-1, 3)
        if uv is None:
            n = np.cross(P[1] - P[0], P[2] - P[0])
            n = n / (np.linalg.norm(n) + 1e-9)
            u = np.cross((0, 0, 1), n)
            u = np.array([1.0, 0, 0]) if np.linalg.norm(u) < 0.05 else u / np.linalg.norm(u)
            v = np.cross(n, u)
            uv = np.column_stack([P @ u, P @ v])
        s.pol[mat].append((s._w(P), np.asarray(uv, float)))

    # -------------------------------------------------- volúmenes
    def caja(s, mat, w, d, h, x=0.0, y=0.0, z=0.0, tapa=None, sin=()):
        a, b, c, e = x - w / 2, x + w / 2, y - d / 2, y + d / 2
        t = z + h
        o = s.g.random() * 9
        Q = {
            "s": ([(a, c, z), (b, c, z), (b, c, t), (a, c, t)], [(a + o, z), (b + o, z), (b + o, t), (a + o, t)]),
            "n": ([(b, e, z), (a, e, z), (a, e, t), (b, e, t)], [(-b + o, z), (-a + o, z), (-a + o, t), (-b + o, t)]),
            "o": ([(a, e, z), (a, c, z), (a, c, t), (a, e, t)], [(-e + o, z), (-c + o, z), (-c + o, t), (-e + o, t)]),
            "e": ([(b, c, z), (b, e, z), (b, e, t), (b, c, t)], [(c + o, z), (e + o, z), (e + o, t), (c + o, t)]),
            "a": ([(a, c, t), (b, c, t), (b, e, t), (a, e, t)], [(a + o, c), (b + o, c), (b + o, e), (a + o, e)]),
            "b": ([(a, e, z), (b, e, z), (b, c, z), (a, c, z)], None),
        }
        for k, (P, uv) in Q.items():
            if k not in sin:
                s.cara(tapa if k == "a" and tapa else mat, P, uv)

    def cil(s, mat, r0, r1, h, x=0.0, y=0.0, z=0.0, n=20, tapa=True, a0=0.0, a1=360.0, dentro=False):
        """Cilindro o tronco de cono; a0..a1 permite dejarlo abierto (ruinas)."""
        A = np.radians(np.linspace(a0, a1, n + 1))
        c, q = np.cos(A), np.sin(A)
        rm = (r0 + r1) / 2
        L = math.hypot(h, r0 - r1)
        for i in range(n):
            P = [(x + r0 * c[i], y + r0 * q[i], z), (x + r0 * c[i + 1], y + r0 * q[i + 1], z), (x + r1 * c[i + 1], y + r1 * q[i + 1], z + h), (x + r1 * c[i], y + r1 * q[i], z + h)]
            U = [(A[i] * rm, 0 + z), (A[i + 1] * rm, z), (A[i + 1] * rm, z + L), (A[i] * rm, z + L)]
            if dentro:
                P, U = P[::-1], U[::-1]
            s.cara(mat, P, U)
        if tapa and r1 > 1e-3 and abs(a1 - a0 - 360) < 1e-6:
            s.cara(tapa if isinstance(tapa, str) else mat, [(x + r1 * c[i], y + r1 * q[i], z + h) for i in range(n)])

    def anillo(s, mat, r0, r1, h, x=0.0, y=0.0, z=0.0, n=20, a0=0.0, a1=360.0):
        """Muro circular con grosor."""
        s.cil(mat, r1, r1, h, x, y, z, n, False, a0, a1)
        s.cil(mat, r0, r0, h, x, y, z, n, False, a0, a1, dentro=True)
        A = np.radians(np.linspace(a0, a1, n + 1))
        for i in range(n):
            p = lambda r, a: (x + r * math.cos(a), y + r * math.sin(a), z + h)
            s.cara(mat, [p(r0, A[i]), p(r1, A[i]), p(r1, A[i + 1]), p(r0, A[i + 1])])
        if a1 - a0 < 359.9:
            for a, inv in ((A[0], False), (A[-1], True)):
                P = [(x + r0 * math.cos(a), y + r0 * math.sin(a), z), (x + r1 * math.cos(a), y + r1 * math.sin(a), z), (x + r1 * math.cos(a), y + r1 * math.sin(a), z + h), (x + r0 * math.cos(a), y + r0 * math.sin(a), z + h)]
                s.cara(mat, P[::-1] if inv else P)

    def viga(s, mat, p, q, w=0.12, h=None):
        """Madero de p a q."""
        p, q = np.asarray(p, float), np.asarray(q, float)
        h = h or w
        d = q - p
        L = np.linalg.norm(d)
        d = d / L
        u = np.cross(d, (0, 0, 1.0))
        u = np.array([1.0, 0, 0]) if np.linalg.norm(u) < 1e-4 else u / np.linalg.norm(u)
        v = np.cross(u, d)
        o = s.g.random() * 5
        C = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        for i in range(4):
            a, b = C[i], C[(i + 1) % 4]
            lw = math.hypot(a[0] - b[0], a[1] - b[1])
            s.cara(mat, [p + u * a[0] + v * a[1], p + u * b[0] + v * b[1], q + u * b[0] + v * b[1], q + u * a[0] + v * a[1]][::-1], [(o, 0), (o + lw, 0), (o + lw, L), (o, L)][::-1])
        for e, inv in ((p, False), (q, True)):
            P = [e + u * a + v * b for a, b in C]
            s.cara(mat, P[::-1] if inv else P)

    def palo(s, mat, p, q, r0=0.06, r1=None, n=8):
        p, q = np.asarray(p, float), np.asarray(q, float)
        r1 = r0 if r1 is None else r1
        d = q - p
        L = np.linalg.norm(d)
        d = d / L
        u = np.cross(d, (0.03, 0.02, 1.0))
        u /= np.linalg.norm(u)
        v = np.cross(d, u)
        A = np.linspace(0, 2 * math.pi, n + 1)
        o = s.g.random() * 5
        for i in range(n):
            a, b = A[i], A[i + 1]
            f = lambda e, r, t: e + (u * math.cos(t) + v * math.sin(t)) * r
            s.cara(mat, [f(p, r0, a), f(p, r0, b), f(q, r1, b), f(q, r1, a)], [(o + a * r0, 0), (o + b * r0, 0), (o + b * r0, L), (o + a * r0, L)])
        s.cara(mat, [q + (u * math.cos(t) + v * math.sin(t)) * r1 for t in A[:-1]])
        s.cara(mat, [p + (u * math.cos(t) + v * math.sin(t)) * r0 for t in A[:-1]][::-1])

    def malla(s, mat, V, T, uv=None):
        """Malla suelta (rocas, copas, montones)."""
        V = s._w(V)
        s.pol[mat].append(("m", V, np.asarray(T, int), None if uv is None else np.asarray(uv, float)))

    # -------------------------------------------------- objetos de Blender
    def luces(s, fuerza=60.0):
        for x, y, z, r, f in s.fuegos:
            d = bpy.data.lights.new("fuego", "POINT")
            d.energy, d.color, d.shadow_soft_size = fuerza * r, ((1.0, 0.42, 0.12) if not f else (0.10, 1.0, 0.62)), r * 0.6
            o = bpy.data.objects.new("fuego", d)
            o.location = (x, y, z + r * 0.4)
            bpy.context.scene.collection.objects.link(o)

    def objetos(s, nombre="k"):
        out = []
        for mat, L in s.pol.items():
            pl = [q for q in L if q[0] is not None and not isinstance(q[0], str)]
            if pl:
                n = [len(p) for p, _ in pl]
                V = np.vstack([p for p, _ in pl]).astype(F)
                U = np.vstack([u for _, u in pl]).astype(F)
                out.append(_malla(f"{nombre}.{mat}", V, np.arange(len(V), dtype=np.int32), np.array(n, np.int32), U, mat, False))
            ml = [q for q in L if isinstance(q[0], str)]
            if ml:
                V, T, U, b = [], [], [], 0
                for _, v, t, u in ml:
                    V.append(v)
                    T.append(t + b)
                    U.append(u if u is not None else v[:, :2])
                    b += len(v)
                V, T, U = np.vstack(V).astype(F), np.vstack(T).astype(np.int32), np.vstack(U).astype(F)
                out.append(_malla(f"{nombre}.{mat}.s", V, T.ravel(), np.full(len(T), 3, np.int32), U[T.ravel()], mat, True))
        return out


def _malla(nombre, V, ix, n, U, mat, suave):
    me = bpy.data.meshes.new(nombre)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.ravel())
    me.loops.add(len(ix))
    me.loops.foreach_set("vertex_index", ix)
    me.polygons.add(len(n))
    me.polygons.foreach_set("loop_start", np.concatenate([[0], np.cumsum(n)[:-1]]).astype(np.int32))
    me.polygons.foreach_set("use_smooth", np.full(len(n), suave))
    me.update(calc_edges=True)
    uv = me.uv_layers.new(name="UV")
    uv.data.foreach_set("uv", U.ravel())
    ob = bpy.data.objects.new(nombre, me)
    ob.data.materials.append(material(mat))
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ------------------------------------------------------------------ materiales
_m = {}


def limpia_materiales():
    _m.clear()


class _N:
    """Atajo para enlazar nodos."""

    def __init__(s, m):
        m.use_nodes = True
        s.t = m.node_tree
        s.bsdf = s.t.nodes["Principled BSDF"]

    def n(s, tipo, **k):
        x = s.t.nodes.new(tipo)
        for a, v in k.items():
            if a[0] == "i" and a[1:].isdigit():
                s.pon(v, x.inputs[int(a[1:])])
            else:
                setattr(x, a, v)
        return x

    def pon(s, v, ent):
        if hasattr(v, "is_output") or isinstance(v, bpy.types.NodeSocket):
            s.t.links.new(v, ent)
        elif isinstance(v, bpy.types.Node):
            s.t.links.new(v.outputs[0], ent)
        else:
            if isinstance(v, (tuple, list)) and len(v) == 3 and ent.type == "RGBA":
                v = (*v, 1.0)
            ent.default_value = v

    def mat(s, op, a, b=0.0, c=0.0, clamp=False):
        x = s.t.nodes.new("ShaderNodeMath")
        x.operation, x.use_clamp = op, clamp
        for v, e in zip((a, b, c), x.inputs):
            s.pon(v, e)
        return x.outputs[0]

    def mez(s, f, a, b, modo="MIX"):
        x = s.t.nodes.new("ShaderNodeMix")
        x.data_type, x.blend_type = "RGBA", modo
        s.pon(f, x.inputs[0])
        s.pon(a, x.inputs[6])
        s.pon(b, x.inputs[7])
        return x.outputs[2]

    def rampa(s, f, *st):
        x = s.t.nodes.new("ShaderNodeValToRGB")
        s.pon(f, x.inputs[0])
        e = x.color_ramp.elements
        while len(e) > 1:
            e.remove(e[0])
        for i, (p, c) in enumerate(st):
            c = (c, c, c) if np.isscalar(c) else c
            k = e[0] if i == 0 else e.new(p)
            k.position, k.color = p, (*c, 1.0)
        return x.outputs[0]

    def ruido(s, co, esc, det=4.0, rug=0.55, dis=0.0):
        x = s.n("ShaderNodeTexNoise")
        s.pon(co, x.inputs["Vector"])
        for k, v in (("Scale", esc), ("Detail", det), ("Roughness", rug), ("Distortion", dis)):
            x.inputs[k].default_value = v
        return x.outputs["Fac"]

    def esc(s, co, v):
        x = s.n("ShaderNodeVectorMath", operation="MULTIPLY")
        s.pon(co, x.inputs[0])
        x.inputs[1].default_value = v
        return x.outputs[0]


def _base(nombre):
    m = bpy.data.materials.new(nombre)
    q = _N(m)
    q.uv = q.n("ShaderNodeTexCoord").outputs["UV"]
    g = q.n("ShaderNodeNewGeometry")
    q.P, q.Nm = g.outputs["Position"], g.outputs["Normal"]
    return m, q


def _fin(q, col, rug, alt, fuerza=0.5, dist=0.05, bisel=0.05, metal=0.0):
    b = q.bsdf
    q.pon(col, b.inputs["Base Color"])
    q.pon(rug, b.inputs["Roughness"])
    q.pon(metal, b.inputs["Metallic"])
    b.inputs["Specular IOR Level"].default_value = 0.35
    bu = q.n("ShaderNodeBump")
    bu.inputs["Strength"].default_value, bu.inputs["Distance"].default_value = fuerza, dist
    if alt is not None:
        q.pon(alt, bu.inputs["Height"])
    if bisel:
        bv = q.n("ShaderNodeBevel", samples=4)
        bv.inputs["Radius"].default_value = bisel
        q.pon(bv.outputs[0], bu.inputs["Normal"])
    q.pon(bu.outputs[0], b.inputs["Normal"])


def _sucio(q, col, musgo=0.35, base=0.0):
    """Manchas grandes, escurrimientos y musgo en lo que mira al cielo."""
    a = q.ruido(q.P, 0.35, 5, 0.6)
    col = q.mez(q.rampa(a, (0.32, 0.0), (0.72, 1.0)), col, q.mez(1.0, col, (0.50, 0.46, 0.44), "MULTIPLY"))
    r = q.ruido(q.esc(q.P, (2.2, 2.2, 0.22)), 1.2, 4, 0.6)
    col = q.mez(q.mat("MULTIPLY", q.rampa(r, (0.52, 0.0), (0.74, 1.0)), 0.55), col, q.mez(1.0, col, (0.36, 0.33, 0.32), "MULTIPLY"))
    if musgo:
        z = q.n("ShaderNodeSeparateXYZ")
        q.pon(q.Nm, z.inputs[0])
        f = q.mat("MULTIPLY", q.rampa(z.outputs[2], (0.35, 0.0), (0.9, 1.0)), q.rampa(q.ruido(q.P, 1.7, 5, 0.65), (0.45, 0.0), (0.62, 1.0)))
        col = q.mez(q.mat("MULTIPLY", f, musgo), col, hexc("#4c5230"))
    return col


def _piedra(nombre, c1, c2, junta, an=0.72, al=0.34, musgo=0.4, tosco=0.6):
    m, q = _base(nombre)
    d = q.n("ShaderNodeVectorMath", operation="ADD")
    q.pon(q.uv, d.inputs[0])
    nn = q.n("ShaderNodeTexNoise")
    q.pon(q.uv, nn.inputs["Vector"])
    nn.inputs["Scale"].default_value = 3.0
    q.pon(q.esc(nn.outputs["Color"], (0.05, 0.05, 0)), d.inputs[1])
    br = q.n("ShaderNodeTexBrick", offset=0.5, squash=1.35, squash_frequency=3)
    q.pon(d.outputs[0], br.inputs["Vector"])
    for k, v in (("Color1", (0, 0, 0)), ("Color2", (1, 1, 1)), ("Mortar", (0.5, 0.5, 0.5))):
        q.pon(v, br.inputs[k])
    for k, v in (("Scale", 1.0), ("Mortar Size", 0.028), ("Mortar Smooth", 0.55), ("Bias", 0.0), ("Brick Width", an), ("Row Height", al)):
        br.inputs[k].default_value = v
    fino = q.ruido(q.P, 7.0, 6, 0.65)
    col = q.mez(br.outputs["Color"], c1, c2)
    col = q.mez(q.rampa(fino, (0.35, 0.0), (0.7, 1.0)), q.mez(1.0, col, (0.72, 0.70, 0.70), "MULTIPLY"), col)
    col = q.mez(br.outputs["Fac"], col, junta)
    col = _sucio(q, col, musgo)
    alt = q.mat("ADD", q.mat("MULTIPLY", q.mat("SUBTRACT", 1.0, br.outputs["Fac"]), 1.0), q.mat("MULTIPLY", fino, tosco))
    _fin(q, col, 0.88, alt, 0.75, 0.055, 0.045)
    return m


def _corte(nombre, c1, c2):
    """Piedra recién cortada: cara plana con surcos de cincel, vetas y polvo claro."""
    m, q = _base(nombre)
    a = q.ruido(q.esc(q.P, (0.7, 0.7, 2.6)), 0.8, 6, 0.6, 0.6)
    fino = q.ruido(q.P, 9.0, 6, 0.65)
    col = q.mez(q.rampa(a, (0.30, 0.0), (0.72, 1.0)), c1, c2)
    col = q.mez(q.rampa(fino, (0.38, 0.0), (0.66, 1.0)), q.mez(1.0, col, (0.80, 0.77, 0.75), "MULTIPLY"), col)
    on = q.n("ShaderNodeTexWave", wave_type="BANDS", bands_direction="Z")
    q.pon(q.esc(q.P, (0.10, 0.16, 1.0)), on.inputs["Vector"])
    for k, v in (("Scale", 2.3), ("Distortion", 2.4), ("Detail", 4.0), ("Detail Scale", 1.3)):
        on.inputs[k].default_value = v
    s = q.rampa(on.outputs["Fac"], (0.04, 0.0), (0.30, 1.0))
    col = q.mez(q.mat("MULTIPLY", q.mat("SUBTRACT", 1.0, s), 0.22), col, q.mez(1.0, col, (0.62, 0.56, 0.52), "MULTIPLY"))
    col = _sucio(q, col, 0.10)
    alt = q.mat("ADD", q.mat("MULTIPLY", s, 0.45), q.mat("MULTIPLY", fino, 0.55))
    _fin(q, col, 0.9, alt, 0.55, 0.05, 0.06)
    return m


def _teja(nombre, c1, c2, fila=0.34, an=0.30, musgo=0.3):
    m, q = _base(nombre)
    s = q.n("ShaderNodeSeparateXYZ")
    q.pon(q.uv, s.inputs[0])
    br = q.n("ShaderNodeTexBrick", offset=0.5, squash=1.0)
    q.pon(q.uv, br.inputs["Vector"])
    for k, v in (("Color1", (0, 0, 0)), ("Color2", (1, 1, 1)), ("Mortar", (0.0, 0.0, 0.0))):
        q.pon(v, br.inputs[k])
    for k, v in (("Scale", 1.0), ("Mortar Size", 0.020), ("Mortar Smooth", 0.3), ("Bias", 0.0), ("Brick Width", an), ("Row Height", fila)):
        br.inputs[k].default_value = v
    # cada hilera es más gruesa abajo: se encima sobre la de abajo
    saw = q.mat("FRACT", q.mat("DIVIDE", s.outputs[1], fila))
    lomo = q.mat("SUBTRACT", 1.0, saw)
    n = q.ruido(q.P, 5.0, 5, 0.6)
    col = q.mez(br.outputs["Color"], c1, c2)
    col = q.mez(q.rampa(n, (0.35, 0.0), (0.7, 1.0)), q.mez(1.0, col, (0.62, 0.60, 0.62), "MULTIPLY"), col)
    col = q.mez(q.rampa(lomo, (0.0, 1.0), (0.22, 0.0)), col, q.mez(1.0, col, (0.25, 0.22, 0.24), "MULTIPLY"))
    col = _sucio(q, col, musgo)
    alt = q.mat("ADD", q.mat("MULTIPLY", lomo, 1.4), q.mat("ADD", q.mat("MULTIPLY", q.mat("SUBTRACT", 1.0, br.outputs["Fac"]), 0.5), q.mat("MULTIPLY", n, 0.35)))
    _fin(q, col, 0.72, alt, 0.85, 0.06, 0.03)
    return m


def _madera(nombre, c1, c2, tabla=0.0, viejo=0.5):
    m, q = _base(nombre)
    v = q.esc(q.uv, (9.0, 0.9, 1.0))
    n = q.ruido(v, 1.6, 6, 0.65, 0.6)
    col = q.mez(q.rampa(n, (0.30, 0.0), (0.72, 1.0)), c1, c2)
    alt = n
    if tabla:
        s = q.n("ShaderNodeSeparateXYZ")
        q.pon(q.uv, s.inputs[0])
        fr = q.mat("FRACT", q.mat("DIVIDE", s.outputs[0], tabla))
        j = q.rampa(q.mat("ABSOLUTE", q.mat("SUBTRACT", fr, 0.5)), (0.40, 0.0), (0.49, 1.0))
        id_ = q.mat("FLOOR", q.mat("DIVIDE", s.outputs[0], tabla))
        w = q.n("ShaderNodeTexWhiteNoise", noise_dimensions="1D")
        q.pon(id_, w.inputs["W"])
        col = q.mez(q.mat("MULTIPLY", w.outputs["Value"], 0.55), col, q.mez(1.0, col, (0.55, 0.52, 0.50), "MULTIPLY"))
        col = q.mez(j, col, (0.01, 0.008, 0.006))
        alt = q.mat("SUBTRACT", n, q.mat("MULTIPLY", j, 2.4))
    col = _sucio(q, col, 0.12 * viejo)
    _fin(q, col, 0.8, alt, 0.55, 0.03, 0.02)
    return m


def _liso(nombre, c1, c2, esc=2.0, rug=0.9, fuerza=0.3, musgo=0.0, metal=0.0, sucio=True, bisel=0.03, det=5):
    m, q = _base(nombre)
    n = q.ruido(q.P, esc, det, 0.6)
    col = q.mez(q.rampa(n, (0.32, 0.0), (0.70, 1.0)), c1, c2)
    if sucio:
        col = _sucio(q, col, musgo)
    _fin(q, col, rug, q.ruido(q.P, esc * 4, 5, 0.65), fuerza, 0.03, bisel, metal)
    return m


def _paja(nombre, c1, c2, capas=True):
    m, q = _base(nombre)
    n = q.ruido(q.esc(q.uv, (16.0, 1.2, 1.0)), 1.5, 6, 0.7, 0.4)
    s = q.n("ShaderNodeSeparateXYZ")
    q.pon(q.uv, s.inputs[0])
    col = q.mez(q.rampa(n, (0.25, 0.0), (0.75, 1.0)), c1, c2)
    if capas:
        capa = q.mat("SUBTRACT", 1.0, q.mat("FRACT", q.mat("DIVIDE", s.outputs[1], 0.62)))
        col = q.mez(q.rampa(capa, (0.0, 0.8), (0.18, 0.0)), col, q.mez(1.0, col, (0.35, 0.30, 0.26), "MULTIPLY"))
    else:
        # brizna suelta: fibras cruzadas en todas direcciones
        d = q.ruido(q.P, 2.2, 3, 0.6)
        r = q.n("ShaderNodeVectorRotate", rotation_type="Z_AXIS")
        q.pon(q.P, r.inputs["Vector"])
        q.pon(q.mat("MULTIPLY", d, 9.0), r.inputs["Angle"])
        f = q.ruido(q.esc(r.outputs[0], (22.0, 2.0, 6.0)), 1.0, 5, 0.7)
        capa = q.rampa(f, (0.30, 0.0), (0.70, 1.0))
        col = q.mez(capa, q.mez(1.0, col, (0.42, 0.36, 0.28), "MULTIPLY"), col)
    col = _sucio(q, col, 0.25)
    _fin(q, col, 0.95, q.mat("ADD", n, q.mat("MULTIPLY", capa, 0.8)), 0.9, 0.06, 0.0)
    return m


def _luz(nombre, c, e):
    m, q = _base(nombre)
    q.bsdf.inputs["Base Color"].default_value = (*[v * 0.4 for v in c], 1)
    n = q.ruido(q.P, 1.6, 2, 0.5)
    q.pon(q.mez(q.rampa(n, (0.3, 0.0), (0.7, 1.0)), tuple(v * 0.5 for v in c), c), q.bsdf.inputs["Emission Color"])
    q.bsdf.inputs["Emission Strength"].default_value = e
    return m


def _agua(nombre, c):
    m, q = _base(nombre)
    b = q.bsdf
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Roughness"].default_value = 0.12
    bu = q.n("ShaderNodeBump")
    bu.inputs["Strength"].default_value, bu.inputs["Distance"].default_value = 0.35, 0.06
    q.pon(q.ruido(q.P, 3.4, 4, 0.55, 0.5), bu.inputs["Height"])
    q.pon(bu.outputs[0], b.inputs["Normal"])
    return m


def _tela(nombre, c1, c2):
    m, q = _base(nombre)
    n = q.ruido(q.P, 3.0, 4, 0.6)
    _fin(q, q.mez(q.rampa(n, (0.3, 0.0), (0.7, 1.0)), c1, c2), 0.85, q.ruido(q.uv, 40, 2, 0.5), 0.15, 0.01, 0.0)
    q.bsdf.inputs["Sheen Weight"].default_value = 0.3
    return m


def _hoja(nombre, c1, c2):
    m, q = _base(nombre)
    v = q.n("ShaderNodeTexVoronoi")
    q.pon(q.P, v.inputs["Vector"])
    v.inputs["Scale"].default_value = 7.0
    n = q.ruido(q.P, 1.4, 4, 0.6)
    col = q.mez(q.rampa(n, (0.3, 0.0), (0.7, 1.0)), c1, c2)
    col = q.mez(q.rampa(v.outputs["Distance"], (0.1, 0.0), (0.62, 1.0)), col, q.mez(1.0, col, (0.30, 0.34, 0.28), "MULTIPLY"))
    _fin(q, col, 0.85, q.mat("SUBTRACT", 1.0, v.outputs["Distance"]), 1.0, 0.10, 0.0)
    q.bsdf.inputs["Subsurface Weight"].default_value = 0.0
    return m


HACE = {
    # piedra clara de los nuestros, basalto de la montaña, piedra ahogada del enemigo
    "sillar": lambda n: _piedra(n, hexc("#b8ab99"), hexc("#998d80"), hexc("#665d54")),
    "sillar2": lambda n: _piedra(n, hexc("#cabda8"), hexc("#ada08c"), hexc("#74695e"), 0.9, 0.42, 0.2),
    "basalto": lambda n: _piedra(n, hexc("#5d5660"), hexc("#4a444d"), hexc("#2f2a31"), 0.8, 0.38, 0.5),
    "ahogada": lambda n: _piedra(n, hexc("#4b5653"), hexc("#3a4543"), hexc("#222927"), 0.8, 0.38, 0.8),
    "losa": lambda n: _piedra(n, hexc("#8a8074"), hexc("#756b61"), hexc("#4a433c"), 1.0, 0.9, 0.35, 0.4),
    "teja": lambda n: _teja(n, hexc("#8c3a2a"), hexc("#6d2a22")),
    "pizarra": lambda n: _teja(n, hexc("#565a70"), hexc("#41445a"), 0.30, 0.26),
    "pizarra_v": lambda n: _teja(n, hexc("#44605a"), hexc("#334b47"), 0.30, 0.26, 0.6),
    "cobre": lambda n: _teja(n, hexc("#4f8d7d"), hexc("#3d7468"), 0.55, 0.45, 0.0),
    "oro_t": lambda n: _teja(n, hexc("#c99b3e"), hexc("#a97b2b"), 0.40, 0.36, 0.0),
    "paja": lambda n: _paja(n, hexc("#8e7443"), hexc("#b99a5c")),
    "heno": lambda n: _paja(n, hexc("#a98738"), hexc("#d9ba66"), False),
    "viga": lambda n: _madera(n, hexc("#3a2820"), hexc("#5a4030")),
    "tabla": lambda n: _madera(n, hexc("#5f4531"), hexc("#80603f"), 0.26),
    "tabla2": lambda n: _madera(n, hexc("#4a3528"), hexc("#634a35"), 0.24),
    "tronco": lambda n: _madera(n, hexc("#4d392a"), hexc("#6d5239")),
    "corte": lambda n: _liso(n, hexc("#c69a62"), hexc("#a97e4c"), 5.0, sucio=False),
    "podrida": lambda n: _madera(n, hexc("#2c312c"), hexc("#454b41"), 0.28, 2.0),
    "cal": lambda n: _liso(n, hexc("#d8ccb2"), hexc("#c3b495"), 1.2, 0.92, 0.35),
    "cal2": lambda n: _liso(n, hexc("#c99f74"), hexc("#b58a60"), 1.2, 0.92, 0.35),
    "barro": lambda n: _liso(n, hexc("#6b553d"), hexc("#574330"), 1.6, 0.95, 0.6),
    "tierra": lambda n: _liso(n, hexc("#8b7354"), hexc("#735d43"), 1.5, 0.95, 0.5),
    "roca": lambda n: _liso(n, hexc("#6b6468"), hexc("#4a454c"), 0.9, 0.92, 1.0, 0.5, det=8),
    "corte": lambda n: _corte(n, hexc("#d3c7b2"), hexc("#b1a490")),
    "roca_c": lambda n: _liso(n, hexc("#9a9085"), hexc("#7b7169"), 0.9, 0.92, 1.0, 0.15, det=8),
    "roca_n": lambda n: _liso(n, hexc("#3a3f42"), hexc("#23282c"), 0.9, 0.55, 1.0, 0.3, det=8),
    "carbon": lambda n: _liso(n, hexc("#2a2628"), hexc("#17151a"), 6.0, 0.8, 0.8),
    "mineral": lambda n: _liso(n, hexc("#6d5148"), hexc("#494048"), 5.0, 0.6, 1.0),
    "hierro": lambda n: _liso(n, hexc("#5c5e66"), hexc("#3c3d44"), 4.0, 0.45, 0.2, metal=0.85, bisel=0.02),
    "oro": lambda n: _liso(n, hexc("#d9a441"), hexc("#b57f28"), 5.0, 0.32, 0.12, metal=1.0, sucio=False, bisel=0.02),
    "grana": lambda n: _tela(n, hexc("#a3202c"), hexc("#7d1522")),
    "lona": lambda n: _tela(n, hexc("#cdbd98"), hexc("#b09e78")),
    "azul": lambda n: _tela(n, hexc("#3f4f86"), hexc("#2f3b68")),
    "harapo": lambda n: _tela(n, hexc("#3f5a53"), hexc("#28403c")),
    "vela": lambda n: _tela(n, hexc("#7f8a80"), hexc("#5a665f")),
    "hoja": lambda n: _hoja(n, hexc("#4f6a2c"), hexc("#6d8138")),
    "hoja2": lambda n: _hoja(n, hexc("#7d7a34"), hexc("#9a8a3e")),
    "pino": lambda n: _hoja(n, hexc("#46683f"), hexc("#5d7d48")),
    "seto": lambda n: _hoja(n, hexc("#3f5a2c"), hexc("#566f34")),
    "trigo": lambda n: _paja(n, hexc("#c79a3c"), hexc("#e0bd63")),
    "huerta": lambda n: _hoja(n, hexc("#5f7f33"), hexc("#7f9a42")),
    "surco": lambda n: _liso(n, hexc("#5f4430"), hexc("#4a3424"), 3.0, 0.98, 0.9),
    "ventana": lambda n: _luz(n, (1.0, 0.40, 0.07), 1.15),
    "fuego": lambda n: _luz(n, (1.0, 0.26, 0.03), 5.5),
    "frio": lambda n: _luz(n, (0.05, 1.0, 0.62), 3.0),
    "magia": lambda n: _luz(n, (0.28, 0.45, 1.0), 3.0),
    "ascua": lambda n: _luz(n, (1.0, 0.16, 0.01), 2.4),
    "ascua_f": lambda n: _luz(n, (0.02, 0.9, 0.5), 2.0),
    "sombra": lambda n: _liso(n, (0.006, 0.005, 0.007), (0.012, 0.010, 0.012), 2.0, 1.0, 0.0, sucio=False, bisel=0.0),
    "agua": lambda n: _agua(n, hexc("#22474c")),
    "agua_n": lambda n: _agua(n, hexc("#12302e")),
    "nacar": lambda n: _liso(n, hexc("#cfe3dc"), hexc("#a9c9cf"), 1.5, 0.22, 0.2, sucio=False),
    "hueso": lambda n: _liso(n, hexc("#cfc4a8"), hexc("#a89a7c"), 2.5, 0.7, 0.4),
}


def material(n):
    if n not in _m:
        _m[n] = HACE[n](n)
    return _m[n]


# ------------------------------------------------------------------ ruido para mallas
def _h(ix, iy, iz):
    n = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + iz.astype(np.int64) * 2147483647) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def ruido3(P):
    P = np.asarray(P, float)
    I = np.floor(P).astype(np.int64)
    f = P - I
    f = f * f * (3 - 2 * f)
    r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
                r = r + w * _h(I[..., 0] + a, I[..., 1] + b, I[..., 2] + c)
    return r * 2 - 1


def fbm(P, oct=5, lac=2.03, gan=0.5):
    P = np.asarray(P, float)
    a, r, t = 1.0, 0, 0
    for i in range(oct):
        r = r + a * ruido3(P + 17.3 * i)
        t += a
        a *= gan
        P = P * lac
    return r / t


def cresta(P, oct=5):
    """Ruido de filos, para roca."""
    P = np.asarray(P, float)
    a, r, t = 1.0, 0, 0
    for i in range(oct):
        r = r + a * (1 - np.abs(ruido3(P + 31.7 * i)) * 2)
        t += a
        a *= 0.5
        P = P * 2.07
    return r / t


_ico = {}


def esfera(n):
    """Esfera de caras parejas (icosaedro partido n veces)."""
    if n in _ico:
        return _ico[n]
    t = (1 + 5 ** 0.5) / 2
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    T = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    V = [np.array(v) / np.linalg.norm(v) for v in V]
    for _ in range(n):
        ca, N = {}, []

        def med(a, b):
            k = (min(a, b), max(a, b))
            if k not in ca:
                m = V[a] + V[b]
                V.append(m / np.linalg.norm(m))
                ca[k] = len(V) - 1
            return ca[k]
        for a, b, c in T:
            x, y, z = med(a, b), med(b, c), med(c, a)
            N += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        T = N
    _ico[n] = np.array(V), np.array(T)
    return _ico[n]


# ------------------------------------------------------------------ piezas
def roca(k, r, x=0.0, y=0.0, z=0.0, mat="roca", alto=0.8, sem=0, n=4, cortes=13):
    """Peñasco: una esfera rebanada por planos al azar, con filos gastados."""
    g = k.g
    V, T = esfera(min(n, 4))
    P = V * [1.0, 0.75 + 0.4 * g.random(), alto]
    s = g.random() * 50 + sem
    for _ in range(cortes):
        d = g.normal(size=3)
        d[2] = abs(d[2]) * 0.8 if g.random() < 0.7 else d[2]
        d /= np.linalg.norm(d)
        c = 0.52 + 0.30 * g.random()
        e = P @ d
        P = P - np.where(e > c, e - c, 0)[:, None] * d * 0.96
    P = P * (1 + 0.10 * fbm(V * 2.2 + s, 4) + 0.045 * cresta(V * 5 + s, 3))[:, None]
    P = P @ giro(g.random() * 360).T * r * 1.18
    k.malla(mat, P + [x, y, z], T)


def copa(k, r, x, y, z, mat="hoja", ap=0.85, n=3):
    V, T = esfera(n)
    s = k.g.random() * 90
    d = 1 + 0.35 * fbm(V * 1.6 + s, 3) + 0.22 * fbm(V * 5 + s, 3)
    k.malla(mat, V * d[:, None] * [r, r, r * ap] + [x, y, z], T)


def pino(k, x, y, z, h=4.0, mat="pino"):
    g = k.g
    k.palo("tronco", (x, y, z - 0.3), (x, y, z + h * 0.5), h * 0.032, h * 0.018, 6)
    m = 7
    for i in range(m):
        t = i / (m - 1)
        zz = z + h * (0.16 + 0.70 * t)
        r = h * (0.225 * (1 - t) ** 0.85 + 0.035)
        q = 15
        a0 = g.random() * 6
        L = r * (0.72 + 0.42 * g.random(q * 2)) * np.where(np.arange(q * 2) % 2, 0.62, 1.0)
        A = a0 + np.arange(q * 2) * math.pi / q
        borde = np.column_stack([x + np.cos(A) * L, y + np.sin(A) * L, zz - 0.30 * L - 0.05 * g.random(q * 2)])
        V = np.vstack([[(x, y, zz + h * 0.155)], borde, [(x, y, zz - 0.02 * h)]])
        T = [(0, 1 + j, 1 + (j + 1) % (q * 2)) for j in range(q * 2)] + [(2 * q + 1, 1 + (j + 1) % (q * 2), 1 + j) for j in range(q * 2)]
        k.malla(mat, V, T)


def arbol(k, x, y, z, h=3.2, mat="hoja"):
    g = k.g
    k.palo("tronco", (x, y, z - 0.3), (x + 0.08 * h * (g.random() - 0.5), y, z + h * 0.55), h * 0.050, h * 0.030, 7)
    for i in range(5):
        a = i * 1.26 + g.random()
        r = h * (0.16 + 0.05 * g.random())
        q = 0.17 * h if i else 0
        copa(k, r * (1.25 if not i else 1), x + math.cos(a) * q, y + math.sin(a) * q, z + h * (0.62 + 0.16 * g.random() + (0.12 if not i else 0)), mat)


def almenas(k, mat, p, q, alto=0.55, an=0.55, hueco=0.42, gr=0.32, z=None):
    """Almenas a lo largo de una línea."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = q - p
    L = np.linalg.norm(d[:2])
    a = math.degrees(math.atan2(d[1], d[0]))
    n = max(2, int(round((L + hueco) / (an + hueco))))
    paso = L / n
    for i in range(n):
        c = p + d * ((i + 0.5) / n)
        with k.en(c[0], c[1], c[2], a):
            k.caja(mat, paso * an / (an + hueco), gr, alto)
            k.caja(mat, paso * an / (an + hueco) + 0.08, gr + 0.08, 0.09, z=alto)


def almenas_c(k, mat, r, x, y, z, n=10, alto=0.55, gr=0.30, a0=0.0, a1=360.0):
    for i in range(n):
        a = a0 + (a1 - a0) * (i + 0.5) / n
        w = 2 * math.pi * r * (a1 - a0) / 360 / n * 0.58
        with k.en(x + r * math.cos(math.radians(a)), y + r * math.sin(math.radians(a)), z, a + 90):
            k.caja(mat, w, gr, alto)
            k.caja(mat, w + 0.07, gr + 0.07, 0.08, z=alto)


def arcada(n, w, h):
    """Contorno de un vano con arco de medio punto, de abajo a la izquierda en adelante."""
    r = w / 2
    P = [(-r, 0), (r, 0), (r, h - r)]
    P += [(r * math.cos(t), h - r + r * math.sin(t)) for t in np.linspace(0, math.pi, n)[1:-1]]
    return P + [(-r, h - r)]


def vano(k, w, h, mat="ventana", marco="sillar2", x=0.0, z=0.0, prof=0.10, reja=True, gr=0.11, arco=True):
    """Ventana o puerta pegada a una pared que mira a −y (en y = 0)."""
    P = arcada(9, w, h) if arco else [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    k.cara(mat, [(x + a, -0.02, z + b) for a, b in P])
    E = P[1:] + P[:1] if arco else P
    n = len(P)
    for i in range(1 if arco else 0, n):
        a, b = P[i], P[(i + 1) % n]
        c = np.array([0, h * 0.45])
        o = lambda p: np.array(p) + (np.array(p) - c) / (np.linalg.norm(np.array(p) - c) + 1e-6) * gr
        A, B = o(a), o(b)
        q = lambda p, y: (x + p[0], y, z + p[1])
        k.cara(marco, [q(a, -prof), q(A, -prof), q(B, -prof), q(b, -prof)][::-1])
        k.cara(marco, [q(A, -prof), q(A, 0.0), q(B, 0.0), q(B, -prof)][::-1])
        k.cara(marco, [q(b, -prof), q(b, 0.0), q(a, 0.0), q(a, -prof)][::-1])
    if marco:
        k.caja(marco, w + 2 * gr + 0.08, prof + 0.05, 0.09, x, -(prof + 0.05) / 2, z - 0.09)
    if reja and mat != "sombra":
        k.caja("viga", 0.045, 0.05, h, x, -0.05, z)
        k.caja("viga", w, 0.05, 0.045, x, -0.05, z + h * 0.52)


def puerta(k, w, h, x=0.0, z=0.0, marco="sillar2", hoja="tabla2", gr=0.16):
    P = arcada(9, w, h)
    k.cara(hoja, [(x + a, -0.05, z + b) for a, b in P], [(a, b) for a, b in P])
    vano(k, w, h, "sombra", marco, x, z, 0.14, False, gr)
    k.cara(hoja, [(x + a * 0.98, -0.04, z + b * 0.99) for a, b in P], [(a, b) for a, b in P])
    for f in (0.22, 0.62):
        k.caja("hierro", w * 0.9, 0.05, 0.07, x, -0.06, z + h * f)


def bandera(k, x, y, z, h=1.6, w=0.95, al=0.55, mat="grana", g=20.0, dos=True):
    """Asta con estandarte ondeando."""
    k.palo("viga", (x, y, z), (x, y, z + h), 0.035, 0.022, 6)
    k.malla("oro", esfera(1)[0] * 0.065 + [x, y, z + h + 0.03], esfera(1)[1])
    n = 9
    a = math.radians(g)
    f = k.g.random() * 6
    V, T, U = [], [], []
    for i in range(n + 1):
        t = i / n
        o = 0.13 * t * math.sin(t * 6.5 + f)
        lx, ly = math.cos(a) * w * t - math.sin(a) * o, math.sin(a) * w * t + math.cos(a) * o
        caida = 0.10 * t * t
        corte = al * (1 - 0.25 * t)
        for j in range(4):
            V.append((x + lx, y + ly, z + h - 0.05 - caida - corte * j / 3 - 0.02 * math.sin(j + t * 5)))
            U.append((t * w, j / 3 * al))
    for i in range(n):
        for j in range(3):
            p = i * 4 + j
            T += [(p, p + 4, p + 1), (p + 1, p + 4, p + 5)]
    V = np.array(V)
    k.malla(mat, V, T, np.array(U))
    if dos:
        k.malla(mat, V + [0.004, 0.004, 0], np.array(T)[:, ::-1], np.array(U))


def pendon(k, w, h, x=0.0, y=-0.05, z=0.0, mat="grana", punta=0.28, oro=True):
    """Pendón colgado de una pared que mira a −y; z es el borde de arriba."""
    P = [(-w / 2, 0), (-w / 2, -h), (0, -h - punta), (w / 2, -h), (w / 2, 0)]
    k.cara(mat, [(x + a, y, z + b) for a, b in P][::1])
    k.cara(mat, [(x + a, y + 0.004, z + b) for a, b in P][::-1])
    if oro:
        g = 0.045
        k.caja("oro", w + 0.12, 0.06, 0.06, x, y, z)
        for s in (-1, 1):
            k.caja("oro", g, 0.012, h, x + s * (w / 2 - g), y - 0.006, z - h)
        c = (x, z - h * 0.48)
        R = w * 0.20
        k.cara("oro", [(c[0] + R * math.cos(t), y - 0.012, c[1] + R * 1.25 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 5)[:-1] + math.pi / 2][::-1])


def tejado(k, mat, w, d, h, x=0.0, y=0.0, z=0.0, vuelo=0.28, gr=0.14, muro="cal", viga=True):
    """Tejado a dos aguas con la cumbrera a lo largo de x y los piñones cerrados."""
    a, b = w / 2 + vuelo, d / 2
    m = h / b
    e = b + vuelo
    zl = z - vuelo * m
    L = math.hypot(e, h + vuelo * m)
    o = k.g.random() * 5
    for s in (-1, 1):
        A, B, C, D = (x - a, y + s * e, zl), (x + a, y + s * e, zl), (x + a, y, z + h), (x - a, y, z + h)
        up = np.array([0, 0, gr])
        P = [np.array(p) + up for p in (A, B, C, D)]
        U = [(o, 0), (o + 2 * a, 0), (o + 2 * a, L), (o, L)]
        k.cara(mat, P if s < 0 else P[::-1], U if s < 0 else U[::-1])
        Q = [np.array(p) for p in (A, B, C, D)]
        k.cara("viga", Q[::-1] if s < 0 else Q)
        k.cara("viga", ([Q[0], Q[1], P[1], P[0]] if s < 0 else [Q[1], Q[0], P[0], P[1]]))
        for ex, t in ((1, -1), (2, 1)):
            i, j = (0, 3) if t < 0 else (1, 2)
            R = [Q[i], P[i], P[j], Q[j]]
            k.cara("viga", R if (t < 0) == (s < 0) else R[::-1])
            k.viga("viga", np.array(Q[i]) + (t * -0.05, 0, 0.0), np.array(Q[j]) + (t * -0.05, 0, 0.0), 0.10, 0.20)
    for s in (-1, 1):
        P = [(x + s * w / 2, y - b, z), (x + s * w / 2, y + b, z), (x + s * w / 2, y, z + h)]
        k.cara(muro, P if s > 0 else P[::-1])
    k.palo(mat if mat != "paja" else "paja", (x - a - 0.02, y, z + h + gr * 0.9), (x + a + 0.02, y, z + h + gr * 0.9), 0.10, n=7)


def cubierta(k, mat, w, d, h, x=0.0, y=0.0, z=0.0, vuelo=0.25, cumb=0.35, gr=0.12):
    """Tejado a cuatro aguas; cumb es el largo de la cumbrera respecto al ancho."""
    a, b, c = w / 2 + vuelo, d / 2 + vuelo, w * cumb / 2
    z0 = z - 0.06
    for P in ([(-a, -b, 0), (a, -b, 0), (c, 0, h), (-c, 0, h)], [(a, b, 0), (-a, b, 0), (-c, 0, h), (c, 0, h)], [(a, -b, 0), (a, b, 0), (c, 0, h)], [(-a, b, 0), (-a, -b, 0), (-c, 0, h)]):
        P = [(x + p[0], y + p[1], z0 + gr + p[2]) for p in P]
        k.cara(mat, P if len({tuple(p) for p in P}) == len(P) else [p for i, p in enumerate(P) if p not in P[:i]])
    k.caja("viga", 2 * a, 2 * b, gr, x, y, z0, sin=("a",))
    if c > 0.05:
        k.palo(mat, (x - c, y, z0 + gr + h), (x + c, y, z0 + gr + h), 0.09, n=7)


def cono(k, mat, r, h, x=0.0, y=0.0, z=0.0, vuelo=0.3, n=20, remate=True):
    """Techo de aguja de una torre, con la falda un poco abierta."""
    R = r + vuelo
    k.cil("viga", R * 0.98, R, 0.10, x, y, z - 0.08, n, False)
    k.cil(mat, R, r * 0.72, h * 0.30, x, y, z, n, False)
    k.cil(mat, r * 0.72, 0.03, h * 0.70, x, y, z + h * 0.30, n, False)
    if remate:
        k.palo("oro", (x, y, z + h - 0.15), (x, y, z + h + 0.45), 0.045, 0.012, 6)
        k.malla("oro", esfera(1)[0] * 0.10 + [x, y, z + h + 0.12], esfera(1)[1])


def torre(k, r, h, x=0.0, y=0.0, z=0.0, mat="sillar", techo="pizarra", ht=None, n=20, ventanas=2, corona=True, remate=True, base=0.25, az=(-90,), luz=None):
    """Torre redonda: talud, cuerpo, matacanes, almenas o aguja."""
    k.cil(mat, r + base, r, 0.9, x, y, z, n, False)
    k.cil(mat, r, r * 0.97, h - 0.9, x, y, z + 0.9, n, False)
    k.cil("sillar2" if mat == "sillar" else mat, r + 0.06, r + 0.06, 0.13, x, y, z + h * 0.52, n)
    if corona:
        m = max(10, int(r * 9))
        for i in range(m):
            a = 2 * math.pi * i / m
            with k.en(x + math.cos(a) * (r + 0.09), y + math.sin(a) * (r + 0.09), z + h - 0.42, math.degrees(a) + 90):
                k.caja(mat, 0.14, 0.28, 0.34)
        k.cil(mat, r + 0.24, r + 0.24, 0.42, x, y, z + h - 0.10, n, tapa="losa")
        almenas_c(k, mat, r + 0.12, x, y, z + h + 0.32, max(7, int(r * 6)), 0.46, 0.24)
        if techo:
            k.cil(mat, r * 0.66, r * 0.66, 0.9, x, y, z + h + 0.3, n, False)
            cono(k, techo, r * 0.66, ht or r * 2.2, x, y, z + h + 1.15, 0.30, n, remate)
    elif techo:
        cono(k, techo, r, ht or r * 2.3, x, y, z + h, 0.32, n, remate)
    else:
        k.cara("losa", [(x + r * math.cos(t), y + r * math.sin(t), z + h) for t in np.linspace(0, 2 * math.pi, n + 1)[:-1]])
    for j, a in enumerate(az):
        for i in range(ventanas):
            zz = z + 1.5 + (h - 2.6) * (i + 0.35) / max(1, ventanas)
            t = math.radians(a + (14 if i % 2 else -10))
            with k.en(x + math.cos(t) * r * 0.99, y + math.sin(t) * r * 0.99, zz, math.degrees(t) + 90):
                vano(k, 0.26, 0.72, luz or ("frio" if mat == "ahogada" else "ventana"), prof=0.07, gr=0.08, reja=False)


def torre4(k, w, h, x=0.0, y=0.0, z=0.0, mat="sillar", techo=None, ht=2.0, g=0.0, corona=True, ventanas=2, d=None):
    """Torre cuadrada."""
    d = d or w
    with k.en(x, y, z, g):
        k.caja(mat, w + 0.36, d + 0.36, 0.55)
        k.caja(mat, w, d, h)
        k.caja("sillar2" if mat == "sillar" else mat, w + 0.12, d + 0.12, 0.13, z=h * 0.55)
        if corona:
            k.caja(mat, w + 0.42, d + 0.42, 0.40, z=h - 0.05, tapa="losa")
            for s in (-1, 1):
                n = max(3, int(w / 0.42))
                for i in range(n):
                    k.caja(mat, 0.15, 0.24, 0.30, (i + 0.5) / n * w - w / 2, s * (d / 2 + 0.10), h - 0.34)
                    k.caja(mat, 0.24, 0.15, 0.30, s * (w / 2 + 0.10), (i + 0.5) / n * d - d / 2, h - 0.34)
            a, b = w / 2 + 0.08, d / 2 + 0.08
            for p, q in (((-a, -b), (a, -b)), ((a, -b), (a, b)), ((a, b), (-a, b)), ((-a, b), (-a, -b))):
                almenas(k, mat, (*p, h + 0.35), (*q, h + 0.35), 0.46, 0.44, 0.34, 0.24)
        if techo:
            e = 0.74 if corona else 1.0
            if corona:
                k.caja(mat, w * e, d * e, 0.95, z=h + 0.3)
            cubierta(k, techo, w * e, d * e, ht, z=h + (1.2 if corona else 0.0), cumb=0.12)
        for i in range(ventanas):
            with k.en(0, -d / 2, 1.5 + (h - 2.4) * (i + 0.3) / max(1, ventanas)):
                vano(k, 0.34, 0.85, x=(-0.22 if i % 2 else 0.20) * w * 0.8, gr=0.09)
            with k.en(w / 2, 0, 1.5 + (h - 2.4) * (i + 0.5) / max(1, ventanas), 90):
                vano(k, 0.34, 0.85, x=(0.2 if i % 2 else -0.15) * d, gr=0.09)


def entramado(k, w, d, h, z=0.0, cal="cal", n=3):
    """Paredes de entramado de madera: postes, soleras y riostras sobre las cuatro caras."""
    k.caja(cal, w, d, h, z=z)
    e = 0.05
    for g, L, D in ((0, w, d), (180, w, d), (90, d, w), (270, d, w)):
        with k.en(0, 0, z, g):
            y = -D / 2 - e / 2
            for zz in (0.06, h - 0.06, h * 0.5):
                k.caja("viga", L + 0.06, e, 0.12, 0, y, zz - 0.06)
            m = max(2, int(round(L / 0.95)))
            for i in range(m + 1):
                k.caja("viga", 0.12, e * 1.3, h, -L / 2 + L * i / m, y, 0)
            for i in range(m):
                a, b = -L / 2 + L * i / m, -L / 2 + L * (i + 1) / m
                if (i + int(g)) % 2 == 0:
                    k.viga("viga", (a, y, h * 0.03), (b, y, h * 0.47), 0.09, 0.05)
                else:
                    k.viga("viga", (b, y, h * 0.03), (a, y, h * 0.47), 0.09, 0.05)


def casa(k, w=3.0, d=2.4, h=1.7, x=0.0, y=0.0, z=0.0, g=0.0, techo="teja", cal="cal", pisos=1, ht=1.5, chimenea=True, vuelo=0.28, puerta_en="s"):
    """Casa de planta baja de piedra y pisos de entramado que vuelan un poco."""
    with k.en(x, y, z, g):
        k.caja("sillar", w, d, h * 0.62 if pisos == 1 else h)
        zz = h * 0.62 if pisos == 1 else h
        W, D = w, d
        for p in range(pisos if pisos > 1 else 1):
            alt = h * 0.55 if pisos == 1 else h * 0.92
            if pisos > 1:
                W, D = W + 0.24, D + 0.24
                k.caja("viga", W, D, 0.14, z=zz)
                zz += 0.14
            with k.en(0, 0, 0):
                entramado(k, W, D, alt, zz, cal)
            m = max(1, int(W / 1.5))
            for i in range(m):
                with k.en(0, -D / 2 - 0.05, zz + alt * (0.18 if pisos > 1 else 0.02)):
                    if pisos > 1:
                        vano(k, 0.42, 0.62, x=(i + 0.5) / m * W - W / 2, marco="viga", gr=0.07, arco=False)
            with k.en(W / 2 + 0.05, 0, zz + alt * 0.2, 90):
                vano(k, 0.40, 0.56, marco="viga", gr=0.07, arco=False)
            zz += alt
        tejado(k, techo, W, D, ht, z=zz, vuelo=vuelo, muro=cal)
        with k.en(W / 2, 0, zz, 90):
            vano(k, 0.30, 0.42, z=0.15, marco="viga", gr=0.06, arco=False)
        with k.en(-w * 0.18, -d / 2, 0):
            puerta(k, 0.72, 1.18, hoja="tabla2", gr=0.12)
        with k.en(w * 0.27, -d / 2, 0.42):
            vano(k, 0.42, 0.52, marco="sillar2", gr=0.08, arco=False)
        if chimenea:
            k.caja("sillar", 0.46, 0.46, ht + 0.95, W * 0.30, D * 0.18, zz - 0.2)
            k.caja("sillar2", 0.58, 0.58, 0.12, W * 0.30, D * 0.18, zz + ht + 0.68)


def barril(k, x, y, z, r=0.24, h=0.62):
    for z0, z1, r0, r1 in ((0, 0.5, 0.86, 1.0), (0.5, 1, 1.0, 0.86)):
        k.cil("tabla", r * r0, r * r1, h * 0.5, x, y, z + h * z0, 12, z1 == 1)
    for t in (0.14, 0.42, 0.62, 0.90):
        k.cil("hierro", r * (1.02 if 0.3 < t < 0.7 else 0.95), r * (1.02 if 0.3 < t < 0.7 else 0.95), 0.045, x, y, z + h * t - 0.02, 12, False)


def cajon(k, x, y, z, a=0.55, g=0.0):
    with k.en(x, y, z, g):
        k.caja("tabla", a, a, a)
        for s in (-1, 1):
            for t in (-1, 1):
                k.caja("viga", 0.07, 0.07, a + 0.02, s * a / 2, t * a / 2)
            k.caja("viga", a + 0.06, 0.05, 0.08, 0, s * a / 2, 0.02)
            k.caja("viga", a + 0.06, 0.05, 0.08, 0, s * a / 2, a - 0.08)


def saco(k, x, y, z, r=0.26):
    V, T = esfera(2)
    k.malla("lona", V * [r, r * 0.8, r * 0.95] * (1 + 0.10 * fbm(V * 2 + k.g.random() * 9, 2))[:, None] + [x, y, z + r * 0.8], T)


def lenos(k, x, y, z, n=5, r=0.16, L=1.7, g=0.0, mat="tronco"):
    """Pila de troncos."""
    with k.en(x, y, z, g):
        for f in range(n):
            for i in range(n - f):
                a = (i - (n - f - 1) / 2) * 2 * r
                j = 0.12 * (k.g.random() - 0.5)
                k.palo(mat, (-L / 2 + j, a, r + f * r * 1.74), (L / 2 + j, a, r + f * r * 1.74), r * 0.98, n=9)
                for s in (-1, 1):
                    e = s * L / 2 + j + s * 0.005
                    P = [(e, a + r * 0.86 * math.cos(t), r + f * r * 1.74 + r * 0.86 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 10)[:-1]]
                    k.cara("corte", P if s > 0 else P[::-1])


def cerca(k, pts, z=0.0, h=0.62, paso=0.8):
    pts = [np.asarray(p, float) for p in pts]
    for a, b in zip(pts, pts[1:]):
        L = np.linalg.norm(b - a)
        n = max(1, int(round(L / paso)))
        for i in range(n + 1):
            p = a + (b - a) * i / n
            k.palo("tronco", (p[0], p[1], z - 0.15), (p[0], p[1], z + h * (0.95 + 0.12 * k.g.random())), 0.055, 0.045, 6)
        for f in (0.42, 0.80):
            k.viga("tronco", (*a, z + h * f), (*b, z + h * f), 0.06, 0.08)


def rueda(k, x, y, z, r=0.42, g=0.0, eje="tronco", an=0.09, rayos=8, llanta="hierro"):
    """Rueda vertical en el plano xz local."""
    with k.en(x, y, z, g):
        n = 18
        A = np.linspace(0, 2 * math.pi, n + 1)
        for i in range(n):
            for (r0, r1, m, w) in ((r * 0.84, r, eje, an), (r, r * 1.05, llanta, an * 1.05)):
                p = lambda rr, a, yy: (rr * math.cos(a), yy, rr * math.sin(a))
                k.cara(m, [p(r0, A[i], -w / 2), p(r1, A[i], -w / 2), p(r1, A[i + 1], -w / 2), p(r0, A[i + 1], -w / 2)][::-1])
                k.cara(m, [p(r0, A[i], w / 2), p(r1, A[i], w / 2), p(r1, A[i + 1], w / 2), p(r0, A[i + 1], w / 2)])
                k.cara(m, [p(r1, A[i], -w / 2), p(r1, A[i], w / 2), p(r1, A[i + 1], w / 2), p(r1, A[i + 1], -w / 2)])
        for i in range(rayos):
            a = 2 * math.pi * i / rayos
            k.viga(eje, (0, 0, 0), (r * 0.88 * math.cos(a), 0, r * 0.88 * math.sin(a)), 0.055)
        k.palo(eje, (0, -an, 0), (0, an, 0), 0.10, n=8)


def carreta(k, x, y, z, g=0.0, carga="heno"):
    with k.en(x, y, z, g):
        k.caja("tabla", 1.7, 0.95, 0.10, z=0.46)
        for s in (-1, 1):
            k.caja("tabla", 1.7, 0.06, 0.34, 0, s * 0.45, 0.5)
            rueda(k, -0.1, s * 0.58, 0.44, 0.44)
        k.viga("viga", (0.8, 0.25, 0.5), (1.9, 0.25, 0.25), 0.08)
        k.viga("viga", (0.8, -0.25, 0.5), (1.9, -0.25, 0.25), 0.08)
        if carga == "heno":
            monton(k, -0.05, 0, 0.55, 0.72, 0.55)
        elif carga == "piedra":
            for i in range(5):
                roca(k, 0.24, -0.55 + 0.27 * i, 0.15 * (-1) ** i, 0.68, "roca_c", n=2)
        elif carga == "mineral":
            for i in range(6):
                roca(k, 0.20, -0.55 + 0.23 * i, 0.16 * (-1) ** i, 0.68, "mineral", n=2)


def monton(k, x, y, z, r=0.8, alto=0.7, mat="heno"):
    V, T = esfera(3)
    V = V[:, :] * [1, 1, 1]
    d = 1 + 0.16 * fbm(V * 2.2 + k.g.random() * 9, 3)
    P = V * d[:, None] * [r, r * 0.8, r * alto]
    P[:, 2] = np.maximum(P[:, 2], -0.02)
    k.malla(mat, P + [x, y, z], T, np.column_stack([np.arctan2(V[:, 1], V[:, 0]) * r, V[:, 2] * r]))


def llama(k, x, y, z, r=0.4, frio=False):
    """Fuego: el juego lo dibuja animado encima; aquí solo queda la brasa y la luz que echa alrededor."""
    k.fuegos.append((*k._w((x, y, z))[0], r, int(frio)))
    copa(k, r * 0.62, x, y, z - r * 0.45, "ascua_f" if frio else "ascua", 0.5, 2)


def antorcha(k, x, y, z, h=1.3, frio=False):
    k.palo("viga", (x, y, z), (x, y, z + h), 0.05, 0.045, 6)
    k.cil("hierro", 0.07, 0.15, 0.20, x, y, z + h, 8, False)
    llama(k, x, y, z + h + 0.22, 0.17, frio)


def escalera(k, p, q, w=1.2, mat="losa", n=None, muro="sillar"):
    """Escalinata de p (abajo) a q (arriba)."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = q - p
    L = np.linalg.norm(d[:2])
    a = math.degrees(math.atan2(d[1], d[0]))
    n = n or max(2, int(round(d[2] / 0.24)))
    with k.en(*p, a):
        for i in range(n):
            k.caja(muro, L / n + 0.03, w, d[2] * (i + 1) / n + 0.6, L * (i + 0.5) / n, 0, -0.6, tapa=mat)


def tienda(k, x, y, z, r=1.1, h=1.7, mat="lona", g=0.0, franja="grana"):
    """Tienda de campaña cónica con faldón."""
    with k.en(x, y, z, g):
        n = 12
        A = np.linspace(0, 2 * math.pi, n + 1)
        for i in range(n):
            m = franja if franja and i % 3 == 0 else mat
            a, b = A[i], A[i + 1]
            p = lambda rr, t, zz: (rr * math.cos(t), rr * math.sin(t), zz)
            k.cara(m, [p(r, a, 0), p(r, b, 0), p(r * 0.94, b, h * 0.42), p(r * 0.94, a, h * 0.42)])
            k.cara(m, [p(r * 1.05, a, h * 0.38), p(r * 1.05, b, h * 0.38), (0, 0, h)])
        k.palo("viga", (0, 0, h - 0.1), (0, 0, h + 0.4), 0.04, 0.03, 6)
        k.cara("sombra", [(-0.24, -r * 0.985, 0), (0.24, -r * 0.985, 0), (0.05, -r * 0.955, h * 0.40), (-0.05, -r * 0.955, h * 0.40)])


def tienda2(k, x, y, z, w=1.2, L=1.6, h=1.0, mat="harapo", g=0.0):
    """Tienda baja a dos aguas, de tela vieja y con las varas al aire."""
    with k.en(x, y, z, g):
        n = 7
        for s in (-1, 1):
            V, T, U = [], [], []
            for i in range(n + 1):
                for j in range(5):
                    t, v = i / n, j / 4
                    cae = 0.10 * h * math.sin(math.pi * t) * (1 - v) + 0.05 * h * math.sin(9 * t + 3 * v)
                    V.append((s * w / 2 * v, -L / 2 + L * t, h * (1 - v) - cae * (1 - v * 0.5) + 0.02))
                    U.append((t * L, v * h))
            for i in range(n):
                for j in range(4):
                    if j == 3 and k.g.random() < 0.18:
                        continue
                    a = i * 5 + j
                    T += [(a, a + 1, a + 5), (a + 1, a + 6, a + 5)]
            T = np.array(T)
            k.malla(mat, V, T, np.array(U))
            k.malla(mat, np.array(V) + [0, 0, 0.008], T[:, ::-1], np.array(U))
        for y0 in (-L / 2, L / 2):
            for s in (-1, 1):
                k.palo("podrida", (s * w * 0.52, y0, 0), (-s * w * 0.10, y0, h * 1.18), 0.035, 0.025, 6)
        k.palo("podrida", (0, -L / 2 - 0.12, h), (0, L / 2 + 0.12, h), 0.03, n=6)
        k.cara("sombra", [(-w * 0.40, -L / 2 + 0.12, 0), (w * 0.40, -L / 2 + 0.12, 0), (0, -L / 2 + 0.12, h * 0.86)])
