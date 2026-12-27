"""Ropa y armadura realistas: se cortan a la medida del cuerpo posado y la tela cae con física."""
import math

import bpy
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

import taller
from gente import F, Nodos, giro, malla, tri  # noqa: F401
from sdf import aim, fbm, hexc, mixc, noise, spline, step


def normales(V, T):
    n = np.zeros_like(V)
    a = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for i in range(3):
        np.add.at(n, T[:, i], a)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


ZONA = {
    "torso": ("hips", "spine", "chest", "cl.L", "cl.R", "neck"),
    "cabeza": ("head", "neck"),
}
for l in "LR":
    ZONA["brazo" + l] = (f"aU.{l}", f"aF.{l}")
    ZONA["mano" + l] = (f"h.{l}",) + tuple(f"{q}{j}.{l}" for q in ("thumb", "index", "middle", "ring", "pinky") for j in (1, 2, 3))
    ZONA["pierna" + l] = (f"lU.{l}", f"lL.{l}")
    ZONA["pie" + l] = (f"ft.{l}", f"toe.{l}")


class Vestidor:
    def __init__(s, h, pose):
        s.h, s.pose = h, pose
        s.V = h.skin(pose)
        s.T = tri(h.group("body"))
        s.N = normales(s.V, s.T)
        s.M = h.mats(pose)
        s.lab = np.array(h.names)[h.W.argmax(1)]
        s.usado = np.zeros(len(s.V), bool)
        s.usado[h.body] = True
        s._k = {}

    def J(s, b, local=(0, 0, 0)):
        """Hueso en pose; local suma un desplazamiento en ejes de reposo."""
        M = s.M[b]
        return M[:3, :3] @ (s.h.bones[b][1] + np.asarray(local, float)) + M[:3, 3]

    def R(s, b):
        return s.M[b][:3, :3]

    def dist(s, P, *zonas):
        """Distancia con signo a una parte del cuerpo, suave."""
        k = tuple(sorted(zonas))
        if k not in s._k:
            bs = sum((ZONA[z] for z in zonas), ())
            i = np.where(s.usado & np.isin(s.lab, bs))[0]
            s._k[k] = (cKDTree(s.V[i]), i)
        t, i = s._k[k]
        d, j = t.query(P, k=5, workers=-1)
        q = i[j]
        w = 1 / (d + 0.004) ** 2
        w /= w.sum(1, keepdims=True)
        pl = ((P[:, None, :] - s.V[q]) * s.N[q]).sum(2)
        pd = (pl * w).sum(1)
        e = d[:, 0]
        # lejos de la superficie manda la distancia real
        m = np.clip((e - 0.03) / 0.05, 0, 1)
        return (pd * (1 - m) + np.sign(pd + 1e-9) * e * m).astype(F)

    def tela(s, fn, lo, hi, paso=0.011, suave=1.2, corte=None):
        """Superficie de un campo cualquiera: fn(P)->distancia. corte(c)->True donde se quita (aberturas)."""
        lo, hi = np.asarray(lo, float), np.asarray(hi, float)
        n = np.ceil((hi - lo) / paso).astype(int) + 1
        ax = [lo[i] + np.arange(n[i]) * paso for i in range(3)]
        g = np.meshgrid(*ax, indexing="ij")
        P = np.column_stack([a.ravel() for a in g])
        D = fn(P).reshape(n)
        if suave:
            D = gaussian_filter(D, suave)
        v, f, _, _ = marching_cubes(np.pad(D, 1, constant_values=0.3).astype(F), 0.0, spacing=(paso,) * 3)
        v = v + lo - paso
        f = f[:, ::-1]
        if corte is not None:
            c = v[f].mean(1)
            f = f[~corte(c)]
        return v, limpia(v, f)


def limpia(v, f, minimo=0.02):
    """Quita islas sueltas pequeñas."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n = len(v)
    e = np.vstack([f[:, :2], f[:, 1:]])
    _, l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)
    c = np.bincount(l[f[:, 0]], minlength=l.max() + 1)
    return f[c[l[f[:, 0]]] >= max(20, c.max() * minimo)]


def smin(a, b, k):
    e = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - e * e * k * 0.25


def evalua(o):
    """Malla con modificadores aplicados: (v, caras)."""
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    e = o.evaluated_get(dg)
    m = e.to_mesh()
    v = np.empty(len(m.vertices) * 3, F)
    m.vertices.foreach_get("co", v)
    m.calc_loop_triangles()
    t = np.empty(len(m.loop_triangles) * 3, np.int32)
    m.loop_triangles.foreach_get("vertices", t)
    e.to_mesh_clear()
    return v.reshape(-1, 3).astype(float), t.reshape(-1, 3)


def cae(name, v, f, solidos, fijo=None, cuadros=24, masa=0.35, rigidez=14, dobla=0.6, encoge=0.0, viento=None, dist=0.004):
    """Deja caer la tela sobre los sólidos. fijo: peso 0..1 por vértice que se queda en su lugar."""
    sc = bpy.context.scene
    o, u = malla(name, v, f)
    if fijo is not None:
        g = o.vertex_groups.new(name="fijo")
        w = np.asarray(fijo)[u]
        for lv in np.unique(np.round(w, 1)):
            if lv > 0:
                g.add(np.where(np.round(w, 1) == lv)[0].tolist(), float(lv), "REPLACE")
    for b in solidos:
        if not any(m.type == "COLLISION" for m in b.modifiers):
            b.modifiers.new("col", "COLLISION")
        b.collision.thickness_outer = 0.004
        b.collision.cloth_friction = 12
    m = o.modifiers.new("tela", "CLOTH")
    c = m.settings
    c.quality = 5
    c.mass = masa
    c.air_damping = 2
    c.tension_stiffness = c.compression_stiffness = rigidez
    c.shear_stiffness = rigidez * 0.5
    c.bending_stiffness = dobla
    c.shrink_min = encoge
    if fijo is not None:
        c.vertex_group_mass = "fijo"
        c.pin_stiffness = 1
    m.collision_settings.distance_min = dist
    m.collision_settings.collision_quality = 2
    m.point_cache.frame_start, m.point_cache.frame_end = 1, cuadros
    if viento is not None:
        e = bpy.data.objects.new("viento", None)
        sc.collection.objects.link(e)
        with bpy.context.temp_override(object=e, active_object=e):
            bpy.ops.object.forcefield_toggle()
        e.field.type = "WIND"
        e.field.strength = float(np.linalg.norm(viento))
        e.field.flow = 0.2
        from mathutils import Vector
        e.rotation_euler = Vector(viento).to_track_quat("Z", "Y").to_euler()
    with taller.quiet():
        for k in range(1, cuadros + 1):
            sc.frame_set(k)
    v2, _ = evalua(o)
    bpy.data.objects.remove(o)
    if viento is not None:
        bpy.data.objects.remove(e)
    sc.frame_set(1)
    out = np.asarray(v).copy()
    out[u] = v2
    return out


def acaba(name, v, f, mat, grosor=0.004, sub=1, col=None, suavis=0, bisel=0.0, attrs=None):
    """Tela o placa terminada: grosor, subdivisión y material."""
    o, u = malla(name, v, f, mat, sub=0, attrs=attrs, col=col)
    if suavis:
        m = o.modifiers.new("s", "SMOOTH")
        m.factor, m.iterations = 0.5, suavis
    if grosor:
        m = o.modifiers.new("g", "SOLIDIFY")
        m.thickness, m.offset = grosor, 0.0
        m.use_even_offset = True
    if bisel:
        m = o.modifiers.new("b", "BEVEL")
        m.width, m.segments, m.limit_method, m.angle_limit = bisel, 2, "ANGLE", math.radians(40)
    if sub:
        m = o.modifiers.new("d", "SUBSURF")
        m.levels = m.render_levels = sub
    return o


def torno(name, perfil, mat, c=(0, 0, 0), M=None, seg=96, el=(1, 1), fn=None, grosor=0.0, angulo=32, attrs=None):
    """Pieza torneada con aristas vivas. perfil: (radio, altura) de adentro o arriba hacia abajo. fn deforma (v)->v."""
    P = np.asarray(perfil, float)
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    v = np.stack([np.outer(P[:, 0], np.cos(a)) * el[0], np.outer(P[:, 0], np.sin(a)) * el[1], np.repeat(P[:, 1:2], seg, 1)], 2).reshape(-1, 3)
    f = []
    for i in range(len(P) - 1):
        for j in range(seg):
            k = (j + 1) % seg
            q = [i * seg + j, i * seg + k, (i + 1) * seg + k, (i + 1) * seg + j]
            if P[i, 0] < 1e-6:
                q = [q[0], q[2], q[3]]
            elif P[i + 1, 0] < 1e-6:
                q = [q[0], q[1], q[2]]
            f.append(q[::-1])
    if fn is not None:
        v = fn(v)
    if M is not None:
        v = v @ np.asarray(M).T
    v = v + np.asarray(c, float)
    o, _ = malla(name, v, f, mat, attrs=attrs)
    bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles(threshold=1e-6)
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angulo))
    if grosor:
        m = o.modifiers.new("g", "SOLIDIFY")
        m.thickness, m.offset = grosor, -1
    return o


def placa(name, contorno, mat, c=(0, 0, 0), M=None, t=0.01, bisel=0.002, curva=None):
    """Silueta plana con grosor y bordes biselados. curva(x, y)->z la alabea."""
    P = np.asarray(contorno, float)
    n = len(P)
    ar = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    if ar < 0:
        P = P[::-1]
    v = np.vstack([np.column_stack([P, np.full(n, -t / 2)]), np.column_stack([P, np.full(n, t / 2)])])
    f = [list(range(n))[::-1], list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    o, _ = malla(name, v, f, mat, smooth=True)
    if curva:
        m = o.modifiers.new("t", "TRIANGULATE")
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
            bpy.ops.object.modifier_apply(modifier="t")
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.mesh.subdivide(number_cuts=3)
            bpy.ops.object.mode_set(mode="OBJECT")
        for q in o.data.vertices:
            q.co.z += curva(q.co.x, q.co.y)
    M = np.eye(3) if M is None else np.asarray(M, float)
    W = np.eye(4)
    W[:3, :3], W[:3, 3] = M, np.asarray(c, float)
    from mathutils import Matrix
    o.data.transform(Matrix(W.tolist()))
    if bisel:
        m = o.modifiers.new("b", "BEVEL")
        m.width, m.segments, m.limit_method, m.angle_limit = bisel, 2, "ANGLE", math.radians(35)
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    return o


def barra(name, pts, rad, mat, seg=14, n=40, tapa=True, forma=None):
    """Vara, cuerda o cuerno a lo largo de una curva. forma: factor de radio por ángulo."""
    pr = np.column_stack([np.asarray(pts, float), np.broadcast_to(rad, len(pts)) if np.ndim(rad) == 0 else rad])
    c = spline(pr, n)
    P, r = c[:, :3], c[:, 3]
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    u = np.cross(T[0], (0, 0, 1.0))
    if np.linalg.norm(u) < 1e-3:
        u = np.cross(T[0], (0, 1.0, 0))
    u /= np.linalg.norm(u)
    v = []
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    for i in range(len(P)):
        u = u - T[i] * (u @ T[i])
        u /= np.linalg.norm(u)
        w = np.cross(T[i], u)
        k = np.ones(seg) if forma is None else forma(a, i / (len(P) - 1))
        v.append(P[i] + (np.outer(np.cos(a) * k, u) + np.outer(np.sin(a) * k, w)) * r[i])
    v = np.vstack(v)
    f = [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(len(P) - 1) for j in range(seg)]
    if tapa:
        f += [list(range(seg))[::-1], list(range((len(P) - 1) * seg, len(P) * seg))]
    o, _ = malla(name, v, f, mat)
    return o


def corte_plano(v, f, c, n):
    """Contorno donde un plano corta una malla: puntos ordenados alrededor de c."""
    c, n = np.asarray(c, float), np.asarray(n, float)
    n = n / np.linalg.norm(n)
    d = (v - c) @ n
    E = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    m = d[E[:, 0]] * d[E[:, 1]] < 0
    E = E[m]
    t = d[E[:, 0]] / (d[E[:, 0]] - d[E[:, 1]])
    return v[E[:, 0]] + (v[E[:, 1]] - v[E[:, 0]]) * t[:, None]


def correa(name, v, f, c, n, mat, ancho=0.04, grosor=0.006, sep=0.004, seg=120, radio=0.6, filtro=None, cierra=True):
    """Cinturón o bandolera: sigue el contorno de la ropa en un plano inclinado."""
    n = np.asarray(n, float) / np.linalg.norm(n)
    P = corte_plano(v, f, c, n)
    if filtro is not None:
        P = P[filtro(P)]
    F0 = aim(n).astype(float)
    q = (P - np.asarray(c, float)) @ F0
    a = np.arctan2(q[:, 1], q[:, 0])
    r = np.linalg.norm(q[:, :2], axis=1)
    m = r < radio
    a, r = a[m], r[m]
    g = np.linspace(-math.pi, math.pi, seg, endpoint=False)
    R = np.zeros(seg)
    w = 2 * math.pi / seg
    for i, x in enumerate(g):
        e = np.abs((a - x + math.pi) % (2 * math.pi) - math.pi) < w * 1.2
        R[i] = r[e].max() if e.any() else np.nan
    ok = ~np.isnan(R)
    R = np.interp(g, g[ok], R[ok], period=2 * math.pi)
    # la correa va tensa: envolvente suave
    k = np.exp(-np.linspace(-2, 2, 9) ** 2)
    R = np.convolve(np.concatenate([R[-4:], R, R[:4]]), k / k.sum(), "valid") + sep
    pts = np.column_stack([np.cos(g) * R, np.sin(g) * R, np.zeros(seg)])
    nr = np.column_stack([np.cos(g), np.sin(g), np.zeros(seg)])
    V = []
    for s0, z in ((0, -ancho / 2), (grosor, -ancho / 2), (grosor, ancho / 2), (0, ancho / 2)):
        V.append(pts + nr * s0 + np.array([0, 0, z]))
    V = np.stack(V, 1).reshape(-1, 3) @ F0.T + np.asarray(c, float)
    fs = [[i * 4 + j, ((i + 1) % seg) * 4 + j, ((i + 1) % seg) * 4 + (j + 1) % 4, i * 4 + (j + 1) % 4] for i in range(seg) for j in range(4)]
    o, _ = malla(name, V, fs, mat)
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method = 0.0012, 2, "ANGLE"
    mid = (pts + nr * grosor) @ F0.T + np.asarray(c, float)
    return o, mid, nr @ F0.T


# ---------------------------------------------------------------- materiales
def hierro(tono=0.34, oxido=0.35, rayas=1.0, color=None, rough=(0.28, 0.52)):
    N = Nodos("hierro")
    c = np.array([tono * 0.98, tono, tono * 1.06]) if color is None else np.asarray(color)
    man = N.ruido(6, 8, 0.4)
    col = N.mezcla(man, tuple(c * 0.62), tuple(np.minimum(1, c * 1.35)))
    ox = N.mate("MULTIPLY", N.rampa(N.ruido(13, 9, 0.8), [(0.50, 0), (0.64, 1)]), oxido)
    cav = N.rampa(N.punta(), [(0.44, 1.0), (0.495, 0.0)])
    ox = N.mate("MINIMUM", N.mate("ADD", ox, N.mate("MULTIPLY", cav, oxido * 1.2)), 1.0)
    col = N.mezcla(ox, col, (0.10, 0.040, 0.018))
    filo = N.rampa(N.punta(), [(0.515, 0.0), (0.56, 1.0)])
    col = N.mezcla(N.mate("MULTIPLY", filo, 0.7), col, tuple(np.minimum(1, c * 2.0)))
    ray = N.ruido(70, 3, 0.0, N.esc((1, 1, 0.05)))
    r = N.rampa(N.ruido(9, 8), [(0.30, rough[0]), (0.70, rough[1])])
    r2 = N.mate("ADD", N.n("RGBToBW").outputs[0], 0)
    bw = N.n("RGBToBW")
    N.l(r, bw.inputs[0])
    ru = N.mate("ADD", bw.outputs[0], N.mate("MULTIPLY", ox, 0.35))
    b = N.relieve(N.voro(34, "SMOOTH_F1"), 0.30, 0.0022)
    b = N.relieve(ray, 0.10 * rayas, 0.0008, b)
    b = N.relieve(N.ruido(260, 3), 0.12, 0.0006, b)
    N.set(Base_Color=col, Metallic=N.mate("SUBTRACT", 1.0, N.mate("MULTIPLY", ox, 0.9)), Roughness=ru, Normal=b)
    return N.m


def bronce(oxido=0.3):
    m = hierro(0.4, oxido, color=(0.52, 0.29, 0.10), rough=(0.22, 0.45))
    return m


def cuero(col=(0.10, 0.045, 0.022), rough=0.50, uso=1.0):
    N = Nodos("cuero")
    c = np.asarray(col)
    base = N.mezcla(N.ruido(8, 8, 0.5), tuple(c * 0.55), tuple(c * 1.5))
    filo = N.rampa(N.punta(), [(0.51, 0.0), (0.56, 1.0)])
    base = N.mezcla(N.mate("MULTIPLY", filo, 0.55 * uso), base, tuple(np.minimum(1, c * 3.2)))
    cav = N.rampa(N.punta(), [(0.43, 0.35), (0.5, 1.0)])
    base = N.mezcla(1.0, base, cav, "MULTIPLY")
    b = N.relieve(N.voro(170, "DISTANCE_TO_EDGE"), 0.25, 0.0012)
    b = N.relieve(N.ruido(40, 6, 0.8), 0.35, 0.003, b)
    N.set(Base_Color=base, Roughness=N.rampa(N.ruido(20, 5), [(0.3, rough - 0.12), (0.7, rough + 0.14)]), Normal=b, Specular_IOR_Level=0.45)
    return N.m


def pano(col, trama=1.0, sucio=0.45, bajo=None, rough=0.92, acolchado=None, rayas=None):
    """Paño de lana o lino, con trama, desgaste y mugre. bajo=(z0, z1) ensucia el borde inferior."""
    N = Nodos("pano")
    c = np.asarray(col)
    base = N.mezcla(N.ruido(7, 8, 0.4), tuple(c * 0.60), tuple(np.minimum(1, c * 1.32)))
    if rayas is not None:
        base = rayas(N, base)
    filo = N.rampa(N.punta(), [(0.505, 0.0), (0.55, 1.0)])
    base = N.mezcla(N.mate("MULTIPLY", filo, 0.35), base, tuple(np.minimum(1, c * 1.8 + 0.06)))
    cav = N.rampa(N.punta(), [(0.42, 0.30), (0.5, 1.0)])
    base = N.mezcla(1.0, base, cav, "MULTIPLY")
    base = N.mezcla(N.mate("MULTIPLY", N.rampa(N.ruido(4.5, 9, 0.7), [(0.47, 0), (0.68, 1)]), sucio), base, (0.045, 0.030, 0.022))
    if bajo:
        z = N.n("SeparateXYZ")
        N.l(N.obj(), z.inputs[0])
        mr = N.n("MapRange")
        mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[3].default_value, mr.inputs[4].default_value = bajo[0], bajo[1], 1.0, 0.0
        N.l(z.outputs[2], mr.inputs[0])
        k = N.mate("MULTIPLY", mr.outputs[0], N.ruido(14, 8, 0.6))
        base = N.mezcla(N.mate("MULTIPLY", k, 1.3), base, (0.040, 0.028, 0.022))
    w1 = N.n("TexWave")
    w1.bands_direction = "Z"
    w1.inputs["Scale"].default_value = 190
    w1.inputs["Distortion"].default_value = 0.6
    N.l(N.obj(), w1.inputs["Vector"])
    w2 = N.n("TexWave")
    w2.bands_direction = "DIAGONAL"
    w2.inputs["Scale"].default_value = 150
    w2.inputs["Distortion"].default_value = 0.6
    N.l(N.obj(), w2.inputs["Vector"])
    b = N.relieve(N.mate("MULTIPLY", w1.outputs["Fac"], w2.outputs["Fac"]), 0.34 * trama, 0.0012)
    b = N.relieve(N.ruido(420, 2), 0.22 * trama, 0.0007, b)
    b = N.relieve(N.ruido(30, 6, 0.6), 0.25, 0.004, b)
    if acolchado is not None:
        b = N.relieve(acolchado(N), 0.95, 0.012, b)
    N.set(Base_Color=base, Roughness=rough, Normal=b, Sheen_Weight=0.18, Sheen_Tint=tuple(np.minimum(1, c * 1.6 + 0.1)), Specular_IOR_Level=0.2)
    return N.m


def malla_hierro(esc=150):
    """Cota de malla: anillos en relieve."""
    N = Nodos("malla")
    e = N.esc((1.0, 1.0, 1.25))
    d = N.voro(esc, "F1", vec=e, rnd=0.16)
    an = N.rampa(d, [(0.0, 0.0), (0.16, 0.08), (0.30, 1.0), (0.44, 0.75), (0.60, 0.0)])
    c = N.mezcla(N.ruido(9, 6), (0.16, 0.16, 0.17), (0.42, 0.42, 0.44))
    col = N.mezcla(an, (0.012, 0.010, 0.010), c)
    col = N.mezcla(N.mate("MULTIPLY", N.rampa(N.ruido(11, 8, 0.6), [(0.52, 0), (0.68, 1)]), 0.45), col, (0.09, 0.038, 0.018))
    b = N.relieve(an, 1.0, 0.0045)
    N.set(Base_Color=col, Metallic=0.95, Roughness=0.36, Normal=b)
    return N.m


def roca_mat(col=(0.045, 0.040, 0.055), brillo=0.55, esc=1.0):
    N = Nodos("roca")
    c = np.asarray(col)
    base = N.mezcla(N.ruido(5 * esc, 10, 0.4), tuple(c * 0.55), tuple(c * 1.9))
    base = N.mezcla(N.rampa(N.ruido(90 * esc, 3), [(0.60, 0.0), (0.70, 0.5)]), base, tuple(np.minimum(1, c * 4.0)))
    filo = N.rampa(N.punta(), [(0.51, 0.0), (0.57, 1.0)])
    base = N.mezcla(N.mate("MULTIPLY", filo, 0.75), base, tuple(np.minimum(1, c * 5.0 + 0.03)))
    cav = N.rampa(N.punta(), [(0.42, 0.35), (0.5, 1.0)])
    base = N.mezcla(1.0, base, cav, "MULTIPLY")
    b = N.relieve(N.ruido(22 * esc, 10, 0.3), 0.55, 0.010 / esc)
    b = N.relieve(N.voro(16 * esc, "DISTANCE_TO_EDGE"), 0.30, 0.006 / esc, b)
    N.set(Base_Color=base, Roughness=N.rampa(N.ruido(12 * esc, 6), [(0.3, brillo - 0.15), (0.7, brillo + 0.25)]), Normal=b)
    return N.m


def madera_mat(col=(0.16, 0.085, 0.040), eje=2, uso=1.0):
    N = Nodos("madera")
    c = np.asarray(col)
    s = [1.0, 1.0, 1.0]
    s[eje] = 0.06
    v = N.esc(tuple(s))
    ve = N.ruido(90, 6, 1.2, v)
    base = N.mezcla(ve, tuple(c * 0.45), tuple(np.minimum(1, c * 1.65)))
    base = N.mezcla(N.mate("MULTIPLY", N.rampa(N.ruido(6, 8), [(0.45, 0), (0.7, 1)]), 0.5), base, tuple(c * 0.25))
    filo = N.rampa(N.punta(), [(0.51, 0.0), (0.56, 1.0)])
    base = N.mezcla(N.mate("MULTIPLY", filo, 0.5 * uso), base, tuple(np.minimum(1, c * 2.6)))
    b = N.relieve(ve, 0.5, 0.0025)
    N.set(Base_Color=base, Roughness=N.rampa(ve, [(0.3, 0.42), (0.7, 0.70)]), Normal=b, Specular_IOR_Level=0.35)
    return N.m


def lana_cruda(col=(0.50, 0.42, 0.31)):
    return pano(col, 0.6, 0.25)


def brasa(fuerza=9.0, col=(1.0, 0.24, 0.035)):
    N = Nodos("brasa")
    n = N.ruido(60, 6, 0.8)
    em = N.rampa(n, [(0.36, (0.02, 0.004, 0.002)), (0.48, tuple(np.asarray(col) * 0.55)), (0.62, col), (0.78, (1.0, 0.62, 0.22))])
    N.set(Base_Color=(0.015, 0.010, 0.010), Roughness=0.9, Emission_Color=em, Emission_Strength=fuerza, Normal=N.relieve(n, 0.8, 0.004))
    return N.m


def rizos(P, N, largo, rizo=0.004, pts=10, seed=0, caida=0.5, vueltas=3.0):
    """Lana de borrego: hebras cortas y rizadas en mechones."""
    n = len(P)
    rng = np.random.default_rng(seed)
    c = rng.choice(n, max(2, n // 22), replace=False)
    _, j = cKDTree(P[c]).query(P)
    t = np.linspace(0, 1, pts)
    d0 = N + rng.normal(size=(n, 3)) * 0.22 + np.array([0, 0, -caida])
    gd = d0[c][j]
    d = gd * 0.7 + d0 * 0.3
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    e1 = np.cross(d, np.array([0.31, 0.62, 0.71]))
    e1 /= np.linalg.norm(e1, axis=1, keepdims=True)
    e2 = np.cross(d, e1)
    ph = rng.random(len(c))[j] * 6.28 + rng.random(n) * 0.9
    L = largo * rng.uniform(0.7, 1.15, n)
    out = np.zeros((n, pts, 3))
    base = P[c][j]
    for k, x in enumerate(t):
        a = ph + x * vueltas * 6.28
        r = rizo * min(1, x * 3)
        ax = P + (base - P) * 0.55 * x
        out[:, k] = ax + d * (L * x)[:, None] + (e1 * np.cos(a)[:, None] + e2 * np.sin(a)[:, None]) * r - np.array([0, 0, 1.0]) * (L * x * x)[:, None] * caida * 0.5
    return out
