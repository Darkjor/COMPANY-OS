"""Escultura fina: volúmenes implícitos, malla densa, escamas de verdad (una por una) y piezas de queratina.

Lo usa la dragona. Todo se esculpe en postura de reposo; después `posa` mueve la malla ya detallada con huesos, para
que cada escama sea la misma en todos los cuadros.
"""
import os
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from scipy import ndimage
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

from sdf import spline

F = np.float32
_vol = None


def noise(P, f=1.0, seed=0):
    """Ruido suave repetible. Lee de un volumen ya calculado: 10 veces más rápido con mallas de un millón de puntos."""
    global _vol
    guarda = os.path.join(tempfile.gettempdir(), "fogaril_ruido.npy")
    if _vol is None and os.path.exists(guarda):
        _vol = np.load(guarda)
    if _vol is None:
        n, c = 192, 32
        g = (np.indices((n, n, n)).reshape(3, -1).T / n * c).astype(F)
        i = np.floor(g).astype(np.int32)
        r = g - i
        u = r * r * r * (r * (r * 6 - 15) + 10)
        rng = np.random.default_rng(11)
        G = rng.normal(size=(c, c, c, 3)).astype(F)
        G /= np.linalg.norm(G, axis=-1, keepdims=True)
        out = np.zeros(len(g), F)
        for d in np.ndindex(2, 2, 2):
            j = (i + d) % c
            w = np.prod(np.where(np.array(d), u, 1 - u), axis=1)
            out += w * (G[j[:, 0], j[:, 1], j[:, 2]] * (r - np.array(d, F))).sum(1)
        _vol = (out * 1.6).reshape(n, n, n)
        np.save(guarda, _vol)
    P = np.asarray(P, F)
    q = (P * f + np.array([seed * 7.313, seed * 3.771, seed * 5.119], F)) * 6.0
    return ndimage.map_coordinates(_vol, q.T, order=1, mode="grid-wrap", output=F)


def fbm(P, f=1.0, seed=0, o=3):
    s, a, t = 0, 1.0, 0
    for i in range(o):
        s = s + a * noise(P, f * 2 ** i, seed + i * 3)
        t += a
        a *= 0.5
    return s / t


def suave(x, a, b):
    """Escalón suave de 0 (x=a) a 1 (x=b). Con a>b va al revés."""
    t = np.clip((np.asarray(x, F) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def curva(tabla):
    """Interpolador monótono a partir de [(x, y), …]."""
    a = np.array(tabla, float)
    f = PchipInterpolator(a[:, 0], a[:, 1], extrapolate=False)
    lo, hi = a[0], a[-1]
    return lambda x: np.where(x <= lo[0], lo[1], np.where(x >= hi[0], hi[1], np.nan_to_num(f(np.clip(x, lo[0], hi[0]))))).astype(F)


def gira(ax, deg):
    """Matriz de giro alrededor de un eje."""
    a = np.radians(deg)
    x, y, z = np.asarray(ax, float) / np.linalg.norm(ax)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


# ---------------------------------------------------------------- volumen
class Vol:
    """Campo de distancia en una rejilla. Las piezas se suman (+), se restan (-) con unión suave k."""

    def __init__(s, lo, hi, h, ejes=None):
        """ejes: tres listas de coordenadas crecientes, para gastar detalle solo donde hace falta."""
        s.h = h
        s.ax = ejes or [np.arange(lo[i], hi[i] + h, h) for i in range(3)]
        s.ax = [np.asarray(a, F) for a in s.ax]
        s.n = np.array([len(a) for a in s.ax])
        s.D = np.full(s.n, 0.3, F)

    def caja(s, lo, hi):
        a = np.array([max(0, np.searchsorted(s.ax[i], lo[i]) - 1) for i in range(3)])
        b = np.array([min(s.n[i], np.searchsorted(s.ax[i], hi[i]) + 1) for i in range(3)])
        if (b - a < 2).any():
            return None
        sl = tuple(slice(a[i], b[i]) for i in range(3))
        return sl, (s.ax[0][sl[0]][:, None, None], s.ax[1][sl[1]][None, :, None], s.ax[2][sl[2]][None, None, :])

    def mete(s, d, sl, k, op="+"):
        A = s.D[sl]
        k = np.maximum(k, 1e-5)
        if op == "+":
            e = np.maximum(k - np.abs(A - d), 0) / k
            s.D[sl] = np.minimum(A, d) - e * e * k * 0.25
        else:
            e = np.maximum(k - np.abs(A + d), 0) / k
            s.D[sl] = np.maximum(A, -d) + e * e * k * 0.25

    def campo(s, fn, lo, hi, k=0.02, op="+", normaliza=False):
        """fn(X, Y, Z) con rejillas abiertas → distancia aproximada."""
        c = s.caja(np.asarray(lo) - 0.06, np.asarray(hi) + 0.06)
        if c is None:
            return
        sl, (X, Y, Z) = c
        d = np.broadcast_to(fn(X, Y, Z), tuple(q.stop - q.start for q in sl)).astype(F)
        if normaliza:
            g = np.gradient(d, *(s.ax[i][sl[i]] for i in range(3)))
            d = d / np.clip(np.sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2), 0.6, 6)
        s.mete(d, sl, k, op)

    def elip(s, c, r, R=None, k=0.02, op="+", espejo=False):
        """Elipsoide. R lleva ejes propios a mundo (columnas)."""
        c, r = np.asarray(c, float), np.asarray(r, float) * np.ones(3)
        R = np.eye(3) if R is None else np.asarray(R)
        m = np.abs(R) @ r + k

        def f(X, Y, Z):
            x, y, z = X - c[0], Y - c[1], Z - c[2]
            q = [(R[0, i] * x + R[1, i] * y + R[2, i] * z) / r[i] for i in range(3)]
            k0 = np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2)
            k1 = np.sqrt((q[0] / r[0]) ** 2 + (q[1] / r[1]) ** 2 + (q[2] / r[2]) ** 2)
            return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
        s.campo(f, c - m, c + m, k, op)
        if espejo:
            M = np.diag([-1, 1, 1])
            s.elip(M @ c, r, M @ R @ M, k, op)

    def tubo(s, pts, rad, k=0.02, op="+", n=24, el=None, espejo=False):
        """Tubo a lo largo de una curva. rad: radio por punto. el: (eje, factor) aplasta la sección en esa dirección."""
        P = spline(np.column_stack([np.asarray(pts, float), np.asarray(rad, float) * np.ones(len(pts))]), n)
        for sg in ((1, -1) if espejo else (1,)):
            Q = P.copy()
            Q[:, 0] *= sg
            rr = np.maximum(Q[:, 3], 1e-4)
            m = rr.max() + k + 0.03
            c = s.caja(Q[:, :3].min(0) - m, Q[:, :3].max(0) + m)
            if c is None:
                continue
            sl, _ = c
            d = np.full(tuple(q.stop - q.start for q in sl), 0.3, F)
            e = None if el is None else norm(np.array(el[0], float) * [sg, 1, 1])
            for i in range(len(Q) - 1):
                a, b = Q[i, :3], Q[i + 1, :3]
                m = max(rr[i], rr[i + 1]) * (1 if el is None else max(1, el[1])) + k + 0.03
                c2 = s.caja(np.minimum(a, b) - m, np.maximum(a, b) + m)
                if c2 is None:
                    continue
                s2, (X, Y, Z) = c2
                ba = b - a
                x, y, z = X - a[0], Y - a[1], Z - a[2]
                t = np.clip((x * ba[0] + y * ba[1] + z * ba[2]) / max(1e-9, float(ba @ ba)), 0, 1)
                x, y, z = x - t * ba[0], y - t * ba[1], z - t * ba[2]
                r = rr[i] + (rr[i + 1] - rr[i]) * t
                q = x * x + y * y + z * z
                if e is not None:
                    w = x * e[0] + y * e[1] + z * e[2]
                    q = q + w * w * (1 / el[1] ** 2 - 1)
                g = (np.sqrt(q) - r).astype(F)
                if e is not None and el[1] < 1:
                    g = g * (el[1] * 0.5 + 0.5)
                loc = tuple(slice(s2[j].start - sl[j].start, s2[j].stop - sl[j].start) for j in range(3))
                np.minimum(d[loc], g, out=d[loc])
            s.mete(d, sl, k, op)

    def malla(s, sub=1):
        """Superficie: cubos a h y después cada triángulo en cuatro, pegado al campo con interpolación cúbica."""
        D = np.clip(s.D, -5 * s.h, 5 * s.h)
        V, T, _, _ = marching_cubes(D, 0.0)
        ix = [np.arange(n, dtype=float) for n in s.n]
        V = np.column_stack([np.interp(V[:, i], ix[i], s.ax[i]) for i in range(3)])
        V, T = mayor(V.astype(F), T[:, ::-1].astype(np.int32))
        C = ndimage.spline_filter(D, order=3, output=F)

        def q(P):
            return ndimage.map_coordinates(C, np.vstack([np.interp(P[:, i], s.ax[i], ix[i]) for i in range(3)]), order=3, prefilter=False, output=F, mode="nearest")
        for i in range(sub + 1):
            if i:
                V, T = parte(V, T)
            for _ in range(2):
                e = s.h * 0.5
                d = q(V)
                g = np.column_stack([q(V + np.eye(3, dtype=F)[a] * e) - q(V - np.eye(3, dtype=F)[a] * e) for a in range(3)]) / (2 * e)
                m = np.maximum((g * g).sum(1), 0.09)
                V = (V - g * (np.clip(d, -s.h * 0.5, s.h * 0.5) / m)[:, None]).astype(F)
                if i == 0:
                    V = 0.5 * V + 0.5 * suma_vec(V, T, V, 1)
        return V.astype(F), T


# ---------------------------------------------------------------- malla
def normales(V, T):
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    n = np.cross(b - a, c - a)
    N = np.zeros((len(V), 3))
    for i in range(3):
        for j in range(3):
            N[:, j] += np.bincount(T[:, i], n[:, j], len(V))
    return norm(N).astype(F)


def areas(V, T):
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    w = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 6
    return sum(np.bincount(T[:, i], w, len(V)) for i in range(3)).astype(F)


def mayor(V, T):
    """Se queda con la pieza conectada más grande (quita migajas)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n = len(V)
    g = coo_matrix((np.ones(len(T) * 2, np.int8), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (n, n))
    _, L = connected_components(g, directed=False)
    k = np.bincount(L).argmax()
    ok = L == k
    ix = np.cumsum(ok) - 1
    return V[ok], ix[T[ok[T[:, 0]]]].astype(np.int32)


def parte(V, T):
    """Divide cada triángulo en cuatro."""
    E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    E.sort(axis=1)
    k = E[:, 0].astype(np.int64) * len(V) + E[:, 1]
    u, inv = np.unique(k, return_inverse=True)
    M = (V[u // len(V)] + V[u % len(V)]) * 0.5
    m = (inv.reshape(3, -1) + len(V)).astype(np.int32)
    a, b, c = T.T
    return np.vstack([V, M]).astype(F), np.vstack([np.column_stack(x) for x in ((a, m[0], m[2]), (m[0], b, m[1]), (m[2], m[1], c), (m[0], m[1], m[2]))]).astype(np.int32)


def suma_vec(V, T, x, it=1):
    """Promedia un atributo con sus vecinos."""
    from scipy.sparse import coo_matrix
    n = len(V)
    I = np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]]
    J = np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]]
    M = coo_matrix((np.ones(len(I), F), (I, J)), (n, n)).tocsr()
    g = np.asarray(M.sum(1)).ravel()
    for _ in range(it):
        x = 0.5 * x + 0.5 * (M @ x) / (g if x.ndim == 1 else g[:, None])
    return x.astype(F)


# ---------------------------------------------------------------- escamas
def semillas(V, A, r, vueltas=9, seed=0, fijas=None, azar=0.18):
    """Centros de escama repartidos con radio variable (Lloyd). fijas: (puntos, radios) que no se mueven."""
    rng = np.random.default_rng(seed)
    d = A / (3.0 * r * r)
    n = max(8, int(d.sum()))
    p = (d / d.sum()).astype(float)
    p /= p.sum()
    ix = rng.choice(len(V), n, replace=False, p=p)
    S, R = V[ix].astype(float), r[ix].astype(float)
    m = rng.choice(len(V), min(len(V), 26 * n), p=p)
    Q = V[m]
    arbol = cKDTree(V)
    f = 1 + rng.normal(size=n) * azar
    f = np.clip(f, 0.62, 1.6)
    fp, fr = (np.zeros((0, 3)), np.zeros(0)) if fijas is None else fijas
    for _ in range(vueltas):
        SS, RR = np.vstack([S, fp]), np.r_[R * f, fr]
        dd, i = cKDTree(SS).query(Q, k=5, workers=-1)
        j = i[np.arange(len(Q)), (dd / RR[i]).argmin(1)]
        c = np.maximum(np.bincount(j, minlength=len(SS)), 1)
        C = np.column_stack([np.bincount(j, Q[:, a], len(SS)) / c for a in range(3)])[:n]
        vacia = np.bincount(j, minlength=len(SS))[:n] == 0
        C[vacia] = S[vacia]
        _, q = arbol.query(C, workers=-1)
        S, R = V[q].astype(float), r[q].astype(float)
    return np.vstack([S, fp]), np.r_[R * f, fr]


def escamas(V, S, R, Ns, Fs, largo=1.0, warp=0.12, seed=0, trozo=60_000):
    """Para cada vértice: índice de su escama, posición dentro de ella (u a favor del flujo, v lateral) y distancia al borde.

    Ns y Fs: normal y dirección del flujo en cada semilla. largo: alargamiento por semilla o global.
    """
    n = len(V)
    al = np.broadcast_to(np.asarray(largo, F), len(S))
    Bs = np.cross(Ns, Fs)
    t = cKDTree(S)
    out = [np.empty(n, np.int32)] + [np.empty(n, F) for _ in range(4)]
    S, R, Fs, Bs, Ns = (np.asarray(x, F) for x in (S, R, Fs, Bs, Ns))
    noise(V[:1])

    def tanda(a):
        P = V[a:a + trozo].astype(F)
        _, i0 = t.query(P, k=1)
        r0 = R[i0][:, None]
        f = 1.1 / float(np.median(R))
        W = np.column_stack([noise(P, f, seed + q) for q in (1, 2, 3)]) * r0 * warp + np.column_stack([noise(P, f * 3.1, seed + q) for q in (4, 5, 6)]) * r0 * warp * 0.45
        P = P + W
        _, ix = t.query(P, k=7)
        D = P[:, None, :] - S[ix]
        u = (D * Fs[ix]).sum(2) / al[ix]
        v = (D * Bs[ix]).sum(2) * al[ix]
        w = (D * Ns[ix]).sum(2)
        g = np.sqrt(u * u + v * v + w * w) / R[ix]
        o = np.argsort(g, 1)[:, :3]
        I = np.arange(len(P))
        g1, g2, g3 = (g[I, o[:, q]] for q in range(3))
        e2, e3 = g2 - g1, g3 - g1
        e = 2 * e2 * e3 / np.maximum(e2 + e3, 1e-6)
        k = o[:, 0]
        for q, x in enumerate((ix[I, k], u[I, k] / R[ix[I, k]], v[I, k] / R[ix[I, k]], np.minimum(e, 1.6), g1)):
            out[q][a:a + trozo] = x
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(tanda, range(0, n, trozo)))
    return out


def trazo(V, pts, w, a, n=80, punta=0.5, labio=0.35, espejo=True, N=None):
    """Surco (a>0) o cordón (a<0) a lo largo de una curva; devuelve la altura que suma."""
    h = np.zeros(len(V), F)
    P = spline(np.asarray(pts, float), n)[:, :3]
    t = np.linspace(0, 1, len(P))
    amp = np.minimum(1, np.minimum(t, 1 - t) / 0.5 / max(punta, 1e-3))
    amp = amp * (2 - amp)
    for sg in ((1, -1) if espejo else (1,)):
        Q = (P * [sg, 1, 1]).astype(F)
        m = w * 3.2
        lo, hi = Q.min(0) - m, Q.max(0) + m
        c = np.flatnonzero((V[:, 0] > lo[0]) & (V[:, 0] < hi[0]) & (V[:, 1] > lo[1]) & (V[:, 1] < hi[1]) & (V[:, 2] > lo[2]) & (V[:, 2] < hi[2]))
        if not len(c):
            continue
        d, i = cKDTree(Q).query(V[c], distance_upper_bound=m, workers=-1)
        ok = np.isfinite(d)
        x = d[ok] / w
        z = -np.exp(-x * x) + labio * np.exp(-((x - 1.75) ** 2) * 1.6)
        h[c[ok]] += (z * a * amp[i[ok]]).astype(F)
    return h


# ---------------------------------------------------------------- piezas con parámetros
def marcos(P):
    """Marcos sin torsión a lo largo de una curva: T, A, B."""
    T = norm(np.gradient(P, axis=0))
    A = np.zeros_like(P)
    r = np.array([0, 0, 1.0]) if abs(T[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    A[0] = norm(r - T[0] * (r @ T[0]))
    for i in range(1, len(P)):
        x = A[i - 1] - T[i] * (A[i - 1] @ T[i])
        A[i] = norm(x)
    return T, A, np.cross(T, A)


def cuerno(pts, rad, nu=220, nv=72, el=1.0, forma=None, base=0.0, tuerce=0.0):
    """Pieza cónica a lo largo de una curva. forma(s, th) → factor del radio. Devuelve V, T, s, th."""
    Q = spline(np.column_stack([np.asarray(pts, float), np.asarray(rad, float)]), nu - 1)
    P, r = Q[:, :3], np.maximum(Q[:, 3], 0.0)
    _, A, B = marcos(P)
    s = np.linspace(0, 1, nu)
    th = np.linspace(0, 2 * np.pi, nv, endpoint=False)
    Sg, Th = np.meshgrid(s, th, indexing="ij")
    f = np.ones_like(Sg) if forma is None else forma(Sg, Th)
    Tt = Th + tuerce * Sg
    R = r[:, None] * f
    V = P[:, None] + A[:, None] * (np.cos(Tt) * R)[..., None] + B[:, None] * (np.sin(Tt) * R * el)[..., None]
    V = np.vstack([V.reshape(-1, 3), P[-1][None]])
    i = np.arange(nu - 1)[:, None] * nv
    j = np.arange(nv)[None]
    k = (j + 1) % nv
    a, b, c, d = (i + j).ravel(), (i + k).ravel(), (i + nv + k).ravel(), (i + nv + j).ravel()
    T = np.vstack([np.column_stack([a, b, c]), np.column_stack([a, c, d])])
    z = (nu - 1) * nv
    T = np.vstack([T, np.column_stack([z + j.ravel(), z + k.ravel(), np.full(nv, len(V) - 1)])])
    return V.astype(F), T.astype(np.int32), np.r_[Sg.ravel(), 1.0].astype(F), np.r_[Th.ravel(), 0.0].astype(F)


def orienta(V, T, centro=None):
    """Asegura que las caras miren hacia afuera (por el signo del volumen)."""
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    o = V.mean(0) if centro is None else centro
    return T if (np.einsum("ij,ij->i", a - o, np.cross(b - o, c - o))).sum() > 0 else T[:, ::-1]


class Pila:
    """Junta varias piezas en una sola malla con atributos por vértice."""

    def __init__(s):
        s.V, s.T, s.at, s.n = [], [], {}, 0

    def pon(s, V, T, **at):
        s.V.append(np.asarray(V, F))
        s.T.append(np.asarray(T) + s.n)
        for k, v in at.items():
            v = np.asarray(v, F)
            if v.ndim == 0:
                v = np.full(len(V), v, F)
            elif v.ndim == 1 and len(v) != len(V):
                v = np.tile(v, (len(V), 1))
            s.at.setdefault(k, []).append(v)
        s.n += len(V)
        return s

    def saca(s):
        return np.vstack(s.V), np.vstack(s.T).astype(np.int32), {k: (np.concatenate(v) if v[0].ndim == 1 else np.vstack(v)) for k, v in s.at.items()}


# ---------------------------------------------------------------- color
def tinte(C, col, w):
    """Mezcla la pintura C hacia un color según un peso por vértice."""
    w = np.clip(np.asarray(w, F), 0, 1)
    if w.ndim == 0:
        w = np.full(len(C), w, F)
    return C + (np.asarray(col, F) - C) * w[:, None]


__all__ = ["F", "PchipInterpolator", "ThreadPoolExecutor", "Vol", "parte", "Pila", "areas", "cKDTree", "cuerno", "curva", "escamas", "fbm", "gira", "marcos", "mayor", "noise", "norm", "normales", "np", "orienta", "semillas", "spline", "suave", "suma_vec", "tinte", "trazo"]
