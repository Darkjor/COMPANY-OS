"""Riscos de basalto de cerca: columnas de cinco a siete caras, partidas en tambores, con el canto roto y la cima gastada.

Para vistas a ras de suelo (portada, retratos). Desde arriba, el mapa y la ciudad usan `risco` y `altura`, que son más ligeros.
"""
import numpy as np
from scipy.spatial import Voronoi, cKDTree

from fino import F, fbm, normales, suave
from foto import Nodos, objeto


def sitios(rx, ry, paso, seed=1, centro=(0, 0)):
    """Panal movido: centros de columna y, por columna, sus caras (ángulo, distancia) y sus vecinas."""
    g = np.random.default_rng(seed)
    a, b = np.arange(-rx - 2 * paso, rx + 2 * paso, paso), np.arange(-ry - 2 * paso, ry + 2 * paso, paso * 0.866)
    X, Y = np.meshgrid(a, b, indexing="ij")
    X = X + (np.arange(len(b)) % 2)[None] * paso / 2
    P = np.column_stack([X.ravel(), Y.ravel()]) + g.normal(size=(X.size, 2)) * paso * 0.19 + centro
    v = Voronoi(P)
    caras, vec = [[] for _ in P], [[] for _ in P]
    for i, j in v.ridge_points:
        d = P[j] - P[i]
        l = np.hypot(*d)
        t = np.arctan2(d[1], d[0])
        caras[i].append((t, l / 2))
        caras[j].append((t + np.pi, l / 2))
        vec[i].append(j)
        vec[j].append(i)
    return P, caras, vec


def columnas(name, P, caras, vec, cima, fondo, mat, paso, nt=48, nh=12, detalle=1.0, seed=2, junta=0.014, largo=(0.9, 2.4), vivo=None, quieta=None):
    """cima, fondo: altura de cada columna arriba y abajo. Solo arma los tambores que se alcanzan a ver."""
    g = np.random.default_rng(seed)
    th = np.linspace(0, 2 * np.pi, nt, endpoint=False)
    # perfil de un tambor: canto rodado en las orillas y una leve cintura
    u = np.concatenate([[0, 0.012, 0.04], np.linspace(0.12, 0.88, nh - 6), [0.96, 0.988, 1.0]])
    canto = np.concatenate([[0.945, 0.978, 0.995], np.ones(nh - 6), [0.995, 0.978, 0.945]])
    rc = np.array([0.88, 0.70, 0.46, 0.22, 0.0])
    Vs, Ts, tono, orilla, n0 = [], [], [], [], 0
    i, j = np.meshgrid(np.arange(nh - 1), np.arange(nt), indexing="ij")
    k = (j + 1) % nt
    q = [(i * nt + j).ravel(), (i * nt + k).ravel(), ((i + 1) * nt + k).ravel(), ((i + 1) * nt + j).ravel()]
    lados = np.vstack([np.column_stack([q[0], q[1], q[2]]), np.column_stack([q[0], q[2], q[3]])])
    i, j = np.meshgrid(np.arange(len(rc)), np.arange(nt), indexing="ij")
    k = (j + 1) % nt
    q = [((nh - 1 + i) * nt + j).ravel(), ((nh - 1 + i) * nt + k).ravel(), ((nh + i) * nt + k).ravel(), ((nh + i) * nt + j).ravel()]
    tapa = np.vstack([np.column_stack([q[0], q[1], q[2]]), np.column_stack([q[0], q[2], q[3]])])
    for c in range(len(P)):
        if vivo is not None and not vivo[c] or len(caras[c]) < 3:
            continue
        zt, piso = cima[c], fondo[c]
        libre = min([cima[x] for x in vec[c]] + [zt])
        piso = max(piso, libre - 0.8 * paso) if libre > -1e8 else piso
        A = np.array(caras[c])
        r = (np.maximum(np.cos(th[:, None] - A[:, 0]) / (A[:, 1] - junta * paso), 1e-4) ** 22).sum(1) ** (-1 / 22)
        to, z1, arriba = g.random(), zt, True
        inc = g.normal(size=2) * (0.05 if g.random() < 0.6 else 0.30)
        if quieta is not None and quieta[c]:
            inc = inc * 0.12
        while z1 > piso and z1 > -1e8:
            h = paso * g.uniform(*largo) * (0.5 if arriba else 1)
            z0 = z1 - h
            e, o = 1 - 0.022 * g.random(), g.normal(size=2) * 0.010 * paso
            R = r[None] * canto[:, None] * e
            x, y = R * np.cos(th) + o[0], R * np.sin(th) + o[1]
            z = z0 + h * u[:, None] + np.zeros(nt)
            if arriba:
                z = z + (x * inc[0] + y * inc[1]) * u[:, None] ** 2
                X = np.vstack([x, rc[:, None] * x[-1]])
                Y = np.vstack([y, rc[:, None] * y[-1]])
                Z = np.vstack([z, z1 + X[nh:] * inc[0] + Y[nh:] * inc[1] - 0.035 * paso * (1 - rc[:, None] ** 2) + 0.012 * paso])
                T, bo = np.vstack([lados, tapa]), np.concatenate([canto, np.full(len(rc), 1.0)])
            else:
                X, Y, Z, T, bo = x, y, z, lados, canto
            Vs.append(np.column_stack([X.ravel() + P[c, 0], Y.ravel() + P[c, 1], Z.ravel()]))
            Ts.append(T + n0)
            n0 += X.size
            tono.append(np.full(X.size, 0.75 * to + 0.25 * g.random()))
            orilla.append(np.repeat(1 - (bo - 0.945) / 0.055, nt))
            z1, arriba = z0 - 0.006 * paso, False
    V, T = np.vstack(Vs).astype(F), np.vstack(Ts).astype(np.int32)
    to, bo = np.concatenate(tono), np.concatenate(orilla)
    N = normales(V, T)
    q = V / paso
    # lascas saltadas en los cantos, ondas largas y grano
    # el canto se come hacia adentro y hacia abajo; en las caras saltan lajas de orilla viva
    las = suave(fbm(q + 0.15 * fbm(q, 1.6, 3, 2)[:, None], 0.36, 5, 3), 0.00, 0.10) * (0.10 + 0.90 * bo)
    laja = suave(fbm(q * [1, 1, 0.42], 0.26, 17, 3), 0.06, 0.085) + 0.6 * suave(fbm(q * [1, 1, 0.5], 0.55, 19, 2), 0.13, 0.15)
    d = -0.10 * las - 0.045 * laja + 0.055 * fbm(q * [1, 1, 0.45], 0.45, 9, 3) + 0.022 * detalle * fbm(q, 2.0, 13, 4)
    V = V + N * (d * paso)[:, None].astype(F)
    V[:, 2] -= (0.13 * las * bo * paso).astype(F)
    return objeto(name, V, T, dict(Tono=to, Orilla=bo, Lasca=las), mat)


def basalto_mat(paso=1.0, tono=1.0, liquen=1.0):
    """Basalto de Fogaril: ciruela oscuro, canto gastado, liquen ocre y ceniza donde da la luz."""
    N = Nodos("basalto")
    geo = N.n("NewGeometry")
    tc = N.n("TexCoord").outputs["Object"]
    e = N.n("Mapping")
    e.inputs["Scale"].default_value = (1 / paso,) * 3
    N.l(tc, e.inputs[0])
    p = e.outputs[0]
    sz = N.n("SeparateXYZ")
    N.l(geo.outputs["Normal"], sz.inputs[0])
    arriba = N.rampa(sz.outputs[2], [(0.45, 0.0), (0.86, 1.0)])
    c = lambda *q: tuple(tono * x for x in q)
    col = N.mezcla(N.ruido(p, 1.6, 7, 0.62), c(0.020, 0.017, 0.022), c(0.098, 0.086, 0.094))
    col = N.mezcla(0.42, col, N.rampa(N.attr("Tono"), [(0.0, c(0.028, 0.025, 0.033)), (0.5, c(0.060, 0.052, 0.058)), (1.0, c(0.105, 0.090, 0.088))]))
    # vetas de óxido que escurren por las caras
    col = N.mezcla(N.mate("MULTIPLY", N.rampa(N.ruido(N.estira(p, (1, 1, 0.12)), 2.6, 5, 0.6), [(0.56, 0.0), (0.72, 1.0)]), 0.45), col, c(0.075, 0.036, 0.020))
    pol = N.mezcla(N.ruido(p, 5.5, 6, 0.7), c(0.070, 0.060, 0.060), c(0.19, 0.165, 0.150))
    col = N.mezcla(N.mate("MULTIPLY", arriba, 0.72), col, pol)
    li = N.mate("MULTIPLY", N.rampa(N.ruido(p, 2.2, 8, 0.72), [(0.555, 0.0), (0.60, 1.0)]), N.mate("ADD", 0.22, N.mate("MULTIPLY", arriba, 0.78)))
    lc = N.mezcla(N.rampa(N.ruido(p, 0.9, 3), [(0.45, 0.0), (0.55, 1.0)]), c(0.155, 0.150, 0.125), c(0.185, 0.115, 0.032))
    col = N.mezcla(N.mate("MULTIPLY", li, 0.80 * liquen), col, lc)
    col = N.mezcla(N.mate("MULTIPLY", N.rampa(geo.outputs["Pointiness"], [(0.515, 0.0), (0.58, 1.0)]), 0.55), col, c(0.24, 0.21, 0.20))
    col = N.mezcla(1.0, col, N.rampa(geo.outputs["Pointiness"], [(0.40, 0.18), (0.49, 1.0)]), "MULTIPLY")
    hu = N.rampa(N.ruido(p, 0.8, 5, 0.6), [(0.40, 0.42), (0.62, 0.86)])
    b = N.relieve(N.ruido(p, 34, 5, 0.65), 0.45, 0.010 * paso)
    b = N.relieve(N.ruido(p, 7, 8, 0.68), 0.55, 0.045 * paso, b)
    gr = N.rampa(N.voro(N.estira(p, (1, 1, 0.55)), 1.7, "DISTANCE_TO_EDGE"), [(0.0, 0.0), (0.022, 1.0)])
    b = N.relieve(gr, 0.35, 0.020 * paso, b)
    N.pon(Base_Color=col, Roughness=hu, Normal=b, Specular_IOR_Level=0.42)
    return N.m


def matas(P, caras, vec, cima, paso, donde, n=60, briznas=46, largo=0.42, seed=5):
    """Pasto seco que crece en las juntas: devuelve hebras (matas·briznas, puntos, 3)."""
    g = np.random.default_rng(seed)
    kd = cKDTree(P)
    out = []
    for q in donde[g.permutation(len(donde))[:n]]:
        k = kd.query(q, k=3)[1]
        z = np.min(cima[k]) - 0.02
        a, t = g.random(briznas) * 6.28, np.linspace(0, 1, 9)
        r0 = np.sqrt(g.random(briznas)) * 0.12 * paso
        L = largo * g.uniform(0.35, 1.1, briznas)
        ab = g.uniform(0.15, 0.75, briznas)
        base = np.column_stack([q[0] + np.cos(a) * r0, q[1] + np.sin(a) * r0, np.full(briznas, z)])
        d = np.column_stack([np.cos(a) * ab, np.sin(a) * ab, np.ones(briznas)])
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        S = base[:, None] + d[:, None] * (L[:, None] * t)[..., None]
        S = S + np.array([0.55, 0.25, -0.42]) * ((L[:, None] * t ** 2) * g.uniform(0.3, 1.0, briznas)[:, None])[..., None]
        out.append(S)
    return np.concatenate(out)
