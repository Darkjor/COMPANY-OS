"""Pelo y pelaje de verdad para los retratos: raíces sobre cualquier malla, mechones y material de hebra (Cycles)."""
import bpy
import numpy as np
from scipy.spatial import cKDTree

F = np.float32


def tri(faces):
    out = []
    for f in faces:
        for i in range(1, len(f) - 1):
            out.append((f[0], f[i], f[i + 1]))
    return np.array(out)


def raices(V, faces, dens, n, seed=0):
    """Puntos al azar sobre la malla según densidad por vértice. Devuelve posición, normal e índice/bari."""
    T = np.asarray(faces) if isinstance(faces, np.ndarray) and faces.shape[1] == 3 else tri(faces)
    d = dens[T].mean(1)
    T = T[d > 0.02]
    d = d[d > 0.02]
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    nn = np.cross(b - a, c - a)
    ar = np.linalg.norm(nn, axis=1)
    rng = np.random.default_rng(seed)
    p = ar * d
    i = rng.choice(len(T), n, p=p / p.sum())
    r1, r2 = np.sqrt(rng.random(n)), rng.random(n)
    w = np.column_stack([1 - r1, r1 * (1 - r2), r1 * r2])
    P = a[i] * w[:, :1] + b[i] * w[:, 1:2] + c[i] * w[:, 2:]
    N = nn[i] / np.maximum(ar[i, None], 1e-12)
    return P, N, T[i], w


def mechon(P, N, dirf, L, pts=8, rizo=0.0, junta=0.35, nm=60, pega=0.5, seed=0, caos=0.12):
    """Hebras: dirf(P) da la dirección del peinado; junta agrupa en mechones; pega las deja al ras de la piel."""
    n = len(P)
    rng = np.random.default_rng(seed)
    L = np.broadcast_to(L, n) * rng.uniform(0.75, 1.1, n)
    out = np.zeros((n, pts, 3))
    out[:, 0] = P
    p = P.copy()
    D = dirf(P)
    D = D + rng.normal(size=D.shape) * caos
    ph = rng.random(n) * 6.28
    for k in range(1, pts):
        t = k / (pts - 1)
        d = dirf(p)
        d = d + (D - dirf(P)) * 1.0
        d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
        nn = (d * N).sum(1, keepdims=True)
        d = d - N * np.minimum(nn, 0) * 1.0 + N * (1 - pega) * (0.55 if k == 1 else 0.12)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        p = p + d * (L / (pts - 1))[:, None]
        q = p
        if rizo:
            a = ph + t * 9
            e1 = np.cross(d, N)
            e2 = np.cross(d, e1)
            q = p + (e1 * np.sin(a)[:, None] + e2 * np.cos(a)[:, None]) * rizo * t ** 0.6
        out[:, k] = q
    if junta and nm:
        c = rng.choice(n, min(nm, n), replace=False)
        _, j = cKDTree(P[c]).query(P)
        t = np.linspace(0, 1, pts)[None, :, None] ** 1.3
        out = out + (out[c[j]] - out) * t * junta
    return out


def pelo_mat(col, canas=0.0, rough=0.35, ior=1.55, mate=0.0):
    """mate: parte del pelo que no brilla. El negro la necesita, o la luz de atrás lo vuelve gris."""
    m = bpy.data.materials.new("pelo")
    m.use_nodes = True
    T = m.node_tree
    T.nodes.remove(T.nodes["Principled BSDF"])
    h = T.nodes.new("ShaderNodeBsdfHairPrincipled")
    h.parametrization = "COLOR"
    h.inputs["Roughness"].default_value = rough
    h.inputs["IOR"].default_value = ior
    h.inputs["Radial Roughness"].default_value = 0.45
    h.inputs["Random Roughness"].default_value = 0.2
    info = T.nodes.new("ShaderNodeHairInfo")
    r = T.nodes.new("ShaderNodeValToRGB")
    e = r.color_ramp.elements
    c = np.asarray(col)
    e[0].position, e[0].color = 0.0, (*(c * 0.62), 1)
    e[1].position, e[1].color = 1.0, (*np.minimum(1, c * 1.45), 1)
    if canas:
        k = e.new(1 - canas)
        k.color = (*np.minimum(1, c * 1.3), 1)
        k = e.new(min(0.999, 1 - canas + 0.02))
        k.color = (0.55, 0.52, 0.50, 1)
        e[-1].color = (0.75, 0.72, 0.70, 1)
    T.links.new(info.outputs["Random"], r.inputs[0])
    T.links.new(r.outputs[0], h.inputs["Color"])
    sal = h.outputs[0]
    if mate:
        d, x = T.nodes.new("ShaderNodeBsdfDiffuse"), T.nodes.new("ShaderNodeMixShader")
        d.inputs["Color"].default_value = (*(c * 0.8), 1)
        x.inputs[0].default_value = mate
        T.links.new(sal, x.inputs[1])
        T.links.new(d.outputs[0], x.inputs[2])
        sal = x.outputs[0]
    T.links.new(sal, T.nodes["Material Output"].inputs["Surface"])
    return m


def hebras(name, S, mat, r0=0.00016, r1=0.00004):
    """Curvas de pelo para Cycles. S: (hebras, puntos, 3)."""
    n, k, _ = S.shape
    c = bpy.data.hair_curves.new(name)
    c.add_curves([k] * n)
    c.points.foreach_set("position", S.astype(F).ravel())
    c.points.foreach_set("radius", np.tile(np.linspace(r0, r1, k), n).astype(F))
    c.materials.append(mat)
    o = bpy.data.objects.new(name, c)
    bpy.context.scene.collection.objects.link(o)
    return o


def manto(name, v, f, dens, dirf, largo, mat, n, r=0.0007, seed=1, **kw):
    """Pelaje sobre una pieza ya esculpida. dens(P) entre 0 y 1; largo(P) en metros; dirf(P) hacia dónde peina."""
    v = np.asarray(v, float)
    P, N, _, _ = raices(v, np.asarray(f)[:, ::-1], np.clip(dens(v), 0, 1), n, seed)  # las piezas de sdf.py miran hacia adentro
    return hebras(name, mechon(P, N, dirf, largo(P), seed=seed, **kw), mat, r, r * 0.25)
