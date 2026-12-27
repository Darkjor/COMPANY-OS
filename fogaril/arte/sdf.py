"""Escultura con campos de distancia: cada figura es una lista de volúmenes que se funden, se restan y se tallan.

Todo se define en pose de reposo, colgado de un esqueleto. Posar una figura es mover sus huesos y volver a esculpir,
así las uniones quedan limpias en cualquier postura. Convención: z hacia arriba, la figura mira hacia -y y su
izquierda queda en +x (los nombres terminan en L o R).
"""
import math
import numpy as np
from skimage.measure import marching_cubes

F = np.float32


def v3(p):
    return np.asarray(p, dtype=F)


def rot(rx=0, ry=0, rz=0):
    """Matriz de giro en grados, orden x, y, z."""
    a, b, c = (math.radians(t) for t in (rx, ry, rz))
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return (Z @ Y @ X).astype(F)


def aim(d, up=(0, 0, 1)):
    """Marco cuyo eje z apunta hacia d."""
    w = np.asarray(d, float)
    w = w / np.linalg.norm(w)
    u = np.cross(up, w)
    if np.linalg.norm(u) < 1e-4:
        u = np.cross((0, 1, 0), w)
    u /= np.linalg.norm(u)
    v = np.cross(w, u)
    return np.stack([u, v, w], 1).astype(F)


# ---------------------------------------------------------------- ruido
_rng = np.random.default_rng(7)
_PERM = _rng.permutation(256)
_PERM = np.concatenate([_PERM, _PERM, _PERM]).astype(np.int32)
_G = _rng.normal(size=(256, 3)).astype(F)
_G /= np.linalg.norm(_G, axis=1, keepdims=True)


def noise(P, f=1.0, seed=0):
    p = P * f + seed * 17.13
    i = np.floor(p).astype(np.int32)
    r = (p - i).astype(F)
    u = r * r * r * (r * (r * 6 - 15) + 10)
    i &= 255
    out = np.zeros(len(P), F)
    for dx in (0, 1):
        wx = u[:, 0] if dx else 1 - u[:, 0]
        for dy in (0, 1):
            wy = u[:, 1] if dy else 1 - u[:, 1]
            for dz in (0, 1):
                wz = u[:, 2] if dz else 1 - u[:, 2]
                h = _PERM[_PERM[_PERM[(i[:, 0] + dx) & 255] + ((i[:, 1] + dy) & 255)] + ((i[:, 2] + dz) & 255)]
                g = _G[h]
                d = g[:, 0] * (r[:, 0] - dx) + g[:, 1] * (r[:, 1] - dy) + g[:, 2] * (r[:, 2] - dz)
                out += wx * wy * wz * d
    return out * 1.6


def fbm(P, f=1.0, seed=0, o=3):
    s = 0
    a = 1.0
    t = 0
    for i in range(o):
        s = s + a * noise(P, f * 2 ** i, seed + i * 3)
        t += a
        a *= 0.5
    return s / t


# ---------------------------------------------------------------- volúmenes
def _seg(P, a, b):
    ba = b - a
    t = np.clip(((P - a) @ ba) / max(1e-9, float(ba @ ba)), 0, 1)
    return np.linalg.norm(P - a - t[:, None] * ba, axis=1), t


def _poly2(p, V):
    """Distancia con signo a un polígono 2D."""
    n = len(V)
    d = np.full(len(p), 1e9, F)
    s = np.ones(len(p), F)
    j = n - 1
    for i in range(n):
        e = V[j] - V[i]
        w = p - V[i]
        t = np.clip((w @ e) / max(1e-9, float(e @ e)), 0, 1)
        b = w - t[:, None] * e
        d = np.minimum(d, (b * b).sum(1))
        c1 = p[:, 1] >= V[i][1]
        c2 = p[:, 1] < V[j][1]
        c3 = e[0] * w[:, 1] > e[1] * w[:, 0]
        flip = (c1 & c2 & c3) | (~c1 & ~c2 & ~c3)
        s = np.where(flip, -s, s)
        j = i
    return s * np.sqrt(d)


def spline(pts, n=24):
    """Catmull-Rom: devuelve n+1 puntos (y todo lo que venga en columnas extra)."""
    p = np.asarray(pts, float)
    m = len(p)
    if m == 2:
        t = np.linspace(0, 1, n + 1)[:, None]
        return p[0] * (1 - t) + p[1] * t
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for k in range(n + 1):
        x = k / n * (m - 1)
        i = min(int(x), m - 2)
        t = x - i
        a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


class Prim:
    __slots__ = ("f", "lo", "hi", "k", "op", "bone", "col", "glow")

    def __init__(s, f, lo, hi, k, op, bone, col, glow=None):
        s.f, s.lo, s.hi, s.k, s.op, s.bone, s.col, s.glow = f, np.asarray(lo, float), np.asarray(hi, float), k, op, bone, col, glow


class Part:
    """Pieza de un solo material. Los volúmenes se combinan en el orden en que se agregan."""

    def __init__(s, fig, name, mat, col, h=None, keep=1.0, glow=0.0, k=0.03, bone="chest"):
        s.fig, s.name, s.mat, s.col, s.h, s.keep, s.glow, s.k, s.bone = fig, name, mat, col, h, keep, glow, k, bone
        s.ops = []
        s.ver = None

    def _add(s, f, lo, hi, kw):
        k = kw.get("k", s.k)
        op = kw.get("op", "u")
        bone = kw.get("bone", s.bone)
        col = kw.get("col", s.col if callable(s.col) else None)
        glow = kw.get("glow")
        off = s.fig.off
        if off is not None:
            f = (lambda g, w: lambda P: g(P - w))(f, off.astype(F))
            lo, hi = np.asarray(lo) + off, np.asarray(hi) + off
            if callable(col):
                col = (lambda g, w: lambda P: g(P - w))(col, off.astype(F))
        s.ops.append(Prim(f, lo, hi, k, op, bone, col, glow))
        if kw.get("mir"):
            m = np.array([-1, 1, 1], F)
            b2 = bone[:-1] + ("R" if bone[-1] == "L" else "L") if bone[-2:] in (".L", ".R") else bone
            s.ops.append(Prim(lambda P, f=f: f(P * m), (-hi[0], lo[1], lo[2]), (-lo[0], hi[1], hi[2]), k, op, b2, col, glow))
        return s

    def ell(s, c, r, R=None, **kw):
        c = v3(c)
        r = v3(r if np.ndim(r) else (r, r, r))
        R = np.eye(3, dtype=F) if R is None else R

        def f(P):
            q = (P - c) @ R
            k0 = np.linalg.norm(q / r, axis=1)
            k1 = np.linalg.norm(q / (r * r), axis=1)
            return np.where(k0 < 1e-3, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-6)).astype(F)
        e = np.abs(R) @ r
        return s._add(f, c - e, c + e, kw)

    def cap(s, a, b, ra, rb=None, flat=None, **kw):
        """Cápsula con radio que cambia. flat=(eje, factor) la aplasta en un eje del mundo."""
        a, b = v3(a), v3(b)
        rb = ra if rb is None else rb
        sc = np.ones(3, F)
        if flat:
            sc[flat[0]] = flat[1]

        def f(P):
            d, t = _seg(P / sc, a / sc, b / sc)
            return (d - (ra + (rb - ra) * t)) * float(min(1, sc.min()))
        m = max(ra, rb) * np.maximum(sc, 1)
        return s._add(f, np.minimum(a, b) - m, np.maximum(a, b) + m, kw)

    def tube(s, pts, rad, n=18, flat=None, **kw):
        """Cuerda, cuerno, cola o mechón: curva suave con radios por punto."""
        pr = np.column_stack([np.asarray(pts, float), np.broadcast_to(rad, len(pts)) if np.ndim(rad) == 0 else rad])
        c = spline(pr, n).astype(F)
        sc = np.ones(3, F)
        if flat:
            sc[flat[0]] = flat[1]

        def f(P):
            best = np.full(len(P), 1e9, F)
            q = P / sc
            for i in range(len(c) - 1):
                d, t = _seg(q, c[i, :3] / sc, c[i + 1, :3] / sc)
                best = np.minimum(best, d - (c[i, 3] + (c[i + 1, 3] - c[i, 3]) * t))
            return best * float(min(1, sc.min()))
        m = c[:, 3].max() * np.maximum(sc, 1)
        return s._add(f, c[:, :3].min(0) - m, c[:, :3].max(0) + m, kw)

    def box(s, c, half, r=0.02, R=None, **kw):
        c, half = v3(c), v3(half)
        R = np.eye(3, dtype=F) if R is None else R

        def f(P):
            q = np.abs((P - c) @ R) - half + r
            return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
        e = np.abs(R) @ half
        return s._add(f, c - e, c + e, kw)

    def cyl(s, a, b, ra, rb=None, r=0.01, sides=0, turn=0.0, **kw):
        """Cilindro o tronco de cono de a hasta b; con sides sale un prisma."""
        a, b = v3(a), v3(b)
        rb = ra if rb is None else rb
        L = float(np.linalg.norm(b - a))
        M = aim(b - a)

        def f(P):
            q = (P - a) @ M
            t = np.clip(q[:, 2] / L, 0, 1)
            rr = ra + (rb - ra) * t
            if sides:
                th = np.arctan2(q[:, 1], q[:, 0]) + turn
                w = 2 * math.pi / sides
                th = np.mod(th + w / 2, w) - w / 2
                rho = np.linalg.norm(q[:, :2], axis=1) * np.cos(th)
                rr = rr * math.cos(math.pi / sides)
            else:
                rho = np.linalg.norm(q[:, :2], axis=1)
            sl = 1 / math.sqrt(1 + ((rb - ra) / L) ** 2)
            dx = (rho - rr) * sl + r
            dz = np.abs(q[:, 2] - L / 2) - L / 2 + r
            return np.minimum(np.maximum(dx, dz), 0) + np.sqrt(np.maximum(dx, 0) ** 2 + np.maximum(dz, 0) ** 2) - r
        m = max(ra, rb)
        ax = np.abs(M[:, 2])
        e = m * np.sqrt(np.maximum(0, 1 - ax * ax)) + 0.001
        return s._add(f, np.minimum(a, b) - e, np.maximum(a, b) + e, kw)

    def tor(s, c, R0, r, M=None, el=(1, 1), **kw):
        """Aro. el estira el círculo mayor en x, y locales."""
        c = v3(c)
        M = np.eye(3, dtype=F) if M is None else M

        def f(P):
            q = (P - c) @ M
            x, y = q[:, 0] / el[0], q[:, 1] / el[1]
            rho = np.sqrt(x * x + y * y)
            g = np.sqrt((q[:, 0] / el[0] ** 2) ** 2 + (q[:, 1] / el[1] ** 2) ** 2) / np.maximum(rho, 1e-6)
            return np.sqrt(((rho - R0) / np.maximum(g, 0.3)) ** 2 + q[:, 2] ** 2) - r
        e = np.abs(M) @ np.array([R0 * el[0] + r, R0 * el[1] + r, r])
        return s._add(f, c - e, c + e, kw)

    def rev(s, prof, c=(0, 0, 0), M=None, el=(1, 1), wave=None, r=0.0, piv=None, **kw):
        """Torno: perfil cerrado (radio, altura) girado sobre z. wave=(n, amplitud, fase, z0, z1) hace pliegues.
        piv: punto alrededor del cual gira M."""
        c = v3(c)
        V = np.asarray(prof, F)
        M = np.eye(3, dtype=F) if M is None else M
        if piv is not None:
            c = c + v3(piv) - M @ v3(piv)

        def f(P):
            q = (P - c) @ M
            x, y = q[:, 0] / el[0], q[:, 1] / el[1]
            rho = np.sqrt(x * x + y * y)
            if wave:
                n, a, ph, z0, z1 = wave
                th = np.arctan2(y, x)
                w = np.clip((q[:, 2] - z0) / (z1 - z0), 0, 1)
                rho = rho / (1 + a * w * (np.cos(n * th + ph) + 0.35 * np.cos((n * 2 + 1) * th + ph * 2)))
            return _poly2(np.column_stack([rho, q[:, 2]]).astype(F), V) * min(1, el[0], el[1]) - r
        m = V[:, 0].max() * (1 + (wave[1] * 1.35 if wave else 0)) + r
        zc = (V[:, 1].max() + V[:, 1].min()) / 2
        zh = (V[:, 1].max() - V[:, 1].min()) / 2 + r
        cc = c + M @ v3((0, 0, zc))
        e = np.abs(M) @ np.array([m * el[0], m * el[1], zh])
        return s._add(f, cc - e, cc + e, kw)

    def slab(s, pts, c=(0, 0, 0), M=None, t=0.03, r=0.01, bend=0.0, **kw):
        """Silueta 2D (en x, y locales de M) con grosor t. bend la curva como teja a lo largo de x."""
        c = v3(c)
        V = np.asarray(pts, F)
        M = np.eye(3, dtype=F) if M is None else M

        def f(P):
            q = (P - c) @ M
            z = q[:, 2] - bend * q[:, 0] ** 2 if bend else q[:, 2]
            d2 = _poly2(q[:, :2], V) + r
            dz = np.abs(z) - t / 2 + r
            return np.minimum(np.maximum(d2, dz), 0) + np.sqrt(np.maximum(d2, 0) ** 2 + np.maximum(dz, 0) ** 2) - r
        lo, hi = V.min(0), V.max(0)
        bz = bend * max(lo[0] ** 2, hi[0] ** 2)
        cs = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (-t / 2 + min(0, bz), t / 2 + max(0, bz))])
        w = c + cs @ M.T
        return s._add(f, w.min(0), w.max(0), kw)

    def dist(s, P):
        """Campo completo de la pieza en reposo."""
        D = np.full(len(P), 9.0, F)
        for o in s.ops:
            if not isinstance(o, Prim):
                continue
            d = o.f(P)
            k = max(o.k, 1e-6)
            if o.op == "u":
                e = np.maximum(k - np.abs(D - d), 0) / k
                D = np.minimum(D, d) - e * e * k * 0.25
            elif o.op == "s":
                e = np.maximum(k - np.abs(D + d), 0) / k
                D = np.maximum(D, -d) + e * e * k * 0.25
            else:
                D = np.maximum(D, d)
        return D

    def like(s, other, off=0.015, zona=None, **kw):
        """Prenda pegada a otra pieza: la infla. zona=(lo, hi) la recorta; los demás recortes van con op='i' o 's'."""
        us = [o for o in other.ops if isinstance(o, Prim) and o.op == "u"]
        lo = np.min([o.lo for o in us], 0) - off
        hi = np.max([o.hi for o in us], 0) + off
        if zona:
            w = s.fig.off if s.fig.off is not None else np.zeros(3)
            a, b = np.asarray(zona[0], float) + w, np.asarray(zona[1], float) + w
            lo, hi = np.maximum(lo, a), np.minimum(hi, b)
            c, h = ((a + b) / 2).astype(F), ((b - a) / 2).astype(F)
            r = 0.012

            def f(P):
                q = np.abs(P - c) - h + r
                bx = np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
                return np.maximum(other.dist(P) - off, bx)
        else:
            def f(P):
                return other.dist(P) - off
        sv = s.fig.off
        s.fig.off = None
        col = kw.get("col", s.col)
        if sv is not None and callable(col):
            kw["col"] = (lambda g, w: lambda P: g(P - w))(col, sv.astype(F))
        s._add(f, lo, hi, kw)
        s.fig.off = sv
        return s

    def copa(s, c, r, R=None, t=0.012, z0=-0.2, z1=9.0, rr=0.003, **kw):
        """Cascarón de elipsoide: hombreras, cascos, rodilleras. Se queda lo que está entre z0 y z1 (fracción del radio) en su eje z."""
        c = v3(c)
        r = v3(r if np.ndim(r) else (r, r, r))
        R = np.eye(3, dtype=F) if R is None else R

        def f(P):
            q = (P - c) @ R
            k0 = np.linalg.norm(q / r, axis=1)
            k1 = np.linalg.norm(q / (r * r), axis=1)
            d = np.where(k0 < 1e-3, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-6))
            a = np.abs(d + t / 2) - t / 2 + rr
            b = np.maximum(z0 * r[2] - q[:, 2], q[:, 2] - z1 * r[2]) + rr
            return (np.minimum(np.maximum(a, b), 0) + np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2) - rr).astype(F)
        e = np.abs(R) @ r
        return s._add(f, c - e, c + e, kw)

    def disp(s, fn, amp):
        """Relieve a la medida: fn(P) entre -1 y 1 en coordenadas de reposo."""
        w = s.fig.off
        if w is not None:
            g = fn
            fn = lambda P: g(P - w.astype(F))
        s.ops.append(("d", amp, fn))
        return s

    def rough(s, amp, f=6.0, seed=0, o=3, ridge=False):
        """Rompe la superficie de lo hecho hasta aquí."""
        s.ops.append(("n", amp, f, seed, o, ridge))
        return s

    # ------------------------------------------------------------ malla
    def mesh(s, pose, h, seed=0):
        B = s.fig.mats(pose)
        prims = [o for o in s.ops if isinstance(o, Prim)]
        lo = np.full(3, 1e9)
        hi = -lo
        boxes = {}
        for o in prims:
            M = B[o.bone]
            cs = np.array([[x, y, z] for x in (o.lo[0], o.hi[0]) for y in (o.lo[1], o.hi[1]) for z in (o.lo[2], o.hi[2])])
            w = cs @ M[:3, :3].T + M[:3, 3]
            boxes[id(o)] = (w.min(0), w.max(0))
            if o.op == "u":
                lo = np.minimum(lo, w.min(0))
                hi = np.maximum(hi, w.max(0))
        h = s.h * (h / 0.012) if s.h else h
        amp = sum(abs(o[1]) for o in s.ops if not isinstance(o, Prim))
        lo -= 3 * h + amp + 0.01
        hi += 3 * h + amp + 0.01
        n = np.ceil((hi - lo) / h).astype(int) + 1
        ax = [(lo[i] + np.arange(n[i]) * h).astype(F) for i in range(3)]
        D = np.full(n, 0.25, F)
        for o in s.ops:
            if not isinstance(o, Prim):
                a = o[1]
                idx = np.argwhere(np.abs(D) < abs(a) * 2 + 3 * h)
                if not len(idx):
                    continue
                P = np.column_stack([ax[i][idx[:, i]] for i in range(3)])
                q = P if s.fig.still(pose) else _unpose(P, s, B, prims)
                if o[0] == "d":
                    nn = o[2](q)
                else:
                    _, a, fr, sd, oc, ridge = o
                    nn = fbm(q, fr, sd, oc)
                    if ridge:
                        nn = 1 - 2 * np.abs(nn)
                D[idx[:, 0], idx[:, 1], idx[:, 2]] += a * nn
                continue
            b0, b1 = boxes[id(o)]
            m = o.k + 3 * h + 0.012 + amp
            i0 = np.maximum(0, np.floor((b0 - m - lo) / h).astype(int))
            i1 = np.minimum(n, np.ceil((b1 + m - lo) / h).astype(int) + 1)
            if (i1 <= i0).any():
                continue
            g = np.meshgrid(*(ax[i][i0[i]:i1[i]] for i in range(3)), indexing="ij")
            P = np.column_stack([a.ravel() for a in g])
            M = B[o.bone]
            P = ((P - M[:3, 3]) @ M[:3, :3]).astype(F)
            d = o.f(P).astype(F).reshape(g[0].shape)
            sl = tuple(slice(i0[i], i1[i]) for i in range(3))
            A = D[sl]
            k = max(o.k, 1e-6)
            if o.op == "u":
                e = np.maximum(k - np.abs(A - d), 0) / k
                D[sl] = np.minimum(A, d) - e * e * k * 0.25
            elif o.op == "s":
                e = np.maximum(k - np.abs(A + d), 0) / k
                D[sl] = np.maximum(A, -d) + e * e * k * 0.25
            else:
                full = np.full(n, 1.0, F)
                full[sl] = d
                e = np.maximum(k - np.abs(D - full), 0) / k
                D = np.maximum(D, full) + e * e * k * 0.25
        if D.min() > 0:
            raise RuntimeError(f"{s.fig.name}/{s.name}: pieza vacía")
        v, f, _, _ = marching_cubes(D, 0.0, spacing=(h, h, h))
        v = (v + lo).astype(F)
        f = f[:, ::-1].astype(np.int32)
        return v, f

    def paint(s, v, pose):
        """Color, brillo y pesos de hueso por vértice."""
        B = s.fig.mats(pose)
        prims = [o for o in s.ops if isinstance(o, Prim) and o.op == "u"]
        n = len(v)
        best = np.full(n, 1e9, F)
        who = np.zeros(n, np.int32)
        rest = np.zeros((n, 3), F)
        bones = sorted({o.bone for o in prims})
        bd = np.full((n, len(bones)), 1e9, F)
        for j, o in enumerate(prims):
            M = B[o.bone]
            P = ((v - M[:3, 3]) @ M[:3, :3]).astype(F)
            d = o.f(P)
            m = d < best
            best = np.where(m, d, best)
            who[m] = j
            rest[m] = P[m]
            bi = bones.index(o.bone)
            bd[:, bi] = np.minimum(bd[:, bi], d)
        col = np.zeros((n, 3), F)
        glow = np.full(n, s.glow, F)
        for j, o in enumerate(prims):
            m = who == j
            if not m.any():
                continue
            c = o.col if o.col is not None else s.col
            col[m] = c(rest[m]) if callable(c) else np.asarray(c, F)
            if o.glow is not None:
                glow[m] = o.glow
        w = np.exp(-np.maximum(bd - bd.min(1, keepdims=True), 0) / 0.028)
        return col, glow, bones, w / w.sum(1, keepdims=True), rest


def _unpose(P, s, B, prims):
    best = np.full(len(P), 1e9, F)
    rest = P.copy()
    for o in prims:
        if o.op != "u":
            continue
        M = B[o.bone]
        q = ((P - M[:3, 3]) @ M[:3, :3]).astype(F)
        d = o.f(q)
        m = d < best
        best = np.where(m, d, best)
        rest[m] = q[m]
    return rest


class Hoja:
    """Superficie fina hecha a mano (membranas, banderas): malla explícita con color por vértice, pegada a un hueso."""

    def __init__(s, fig, name, mat, v, f, col, bone="root", glow=0.0):
        s.fig, s.name, s.mat, s.bone, s.glow = fig, name, mat, bone, glow
        s.v, s.f, s.c = np.asarray(v, F), np.asarray(f, np.int32), np.asarray(col, F)
        s.ops, s.ver, s.h, s.keep = [], None, None, 1.0

    def mesh(s, pose, h, seed=0):
        M = s.fig.mats(pose)[s.bone]
        return (s.v @ M[:3, :3].T + M[:3, 3]).astype(F), s.f

    def paint(s, v, pose):
        n = len(v)
        return s.c, np.full(n, s.glow, F), [s.bone], np.ones((n, 1), F), s.v


def rejilla(nu, nv, base=0, al_reves=False):
    """Triángulos de una rejilla de nu × nv puntos."""
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing="ij")
    a = (i * nv + j).ravel() + base
    b, c, d = a + 1, a + nv, a + nv + 1
    t = np.concatenate([np.column_stack([a, c, b]), np.column_stack([b, c, d])])
    return t[:, ::-1] if al_reves else t


class Fig:
    def __init__(s, name):
        s.name = name
        s.bones = {"root": (None, np.zeros(3))}
        s.parts = []
        s.poses = {}
        s.face = None
        s.off = None

    def bone(s, name, parent, head, mir=False):
        s.bones[name] = (parent, np.asarray(head, float))
        if mir:
            p2 = parent[:-1] + "R" if parent.endswith(".L") else parent
            s.bones[name[:-1] + "R"] = (p2, np.asarray((-head[0], head[1], head[2]), float))
        return s

    def part(s, name, mat, col, **kw):
        p = Part(s, name, mat, col, **kw)
        s.parts.append(p)
        return p

    def hoja(s, name, mat, v, f, col, **kw):
        p = Hoja(s, name, mat, v, f, col, **kw)
        s.parts.append(p)
        return p

    def still(s, pose):
        return not pose

    def mats(s, pose):
        """Matriz mundo de cada hueso. pose: hueso → (rx, ry, rz) o ((rx, ry, rz), (dx, dy, dz))."""
        out = {}
        for b, (par, head) in s.bones.items():
            p = (pose or {}).get(b, (0, 0, 0))
            if isinstance(p, np.ndarray):
                r, t = p, (0, 0, 0)
            else:
                r, t = (p, (0, 0, 0)) if np.ndim(p[0]) == 0 else p
            R = rot(*r).astype(float) if np.ndim(r) == 1 else np.asarray(r, float)
            M = np.eye(4)
            M[:3, :3] = R
            M[:3, 3] = head - R @ head + np.asarray(t, float)
            out[b] = (out[par] @ M if par else M)
        return out


def ik(fig, pose, up, lo, end, target, pole, wrist=None):
    """Dobla dos huesos para que `end` llegue a target; el codo o la rodilla se va hacia pole. wrist: giro mundo del extremo."""
    B = fig.mats(pose)
    par = B[fig.bones[up][0]]
    S, E, H = (fig.bones[b][1] for b in (up, lo, end))
    T = np.linalg.inv(par) @ np.append(np.asarray(target, float), 1)
    T = T[:3]
    pv = par[:3, :3].T @ np.asarray(pole, float)
    a, b = np.linalg.norm(E - S), np.linalg.norm(H - E)
    d = T - S
    L = np.clip(np.linalg.norm(d), abs(a - b) + 1e-3, (a + b) * 0.999)
    d = d / np.linalg.norm(d)
    side = pv - d * (pv @ d)
    side /= np.linalg.norm(side)
    x = (a * a - b * b + L * L) / (2 * L)
    y = math.sqrt(max(0, a * a - x * x))
    E2 = S + d * x + side * y
    H2 = S + d * L

    def frame(u, n):
        u = u / np.linalg.norm(u)
        n = n - u * (n @ u)
        n /= np.linalg.norm(n)
        return np.stack([u, n, np.cross(u, n)], 1)
    n0 = np.cross(E - S, H - E)
    if np.linalg.norm(n0) < 1e-5:
        n0 = np.cross(E - S, (0.0, 1.0, 0.0))
    n1 = np.cross(E2 - S, H2 - E2)
    if n1 @ np.cross(d, side) < 0 or np.linalg.norm(n1) < 1e-6:
        n1 = np.cross(side, d)
    n1 = n1 if n1 @ np.cross(side, d) > 0 else -n1
    if np.cross(side, d) @ n1 < 0:
        n1 = -n1
    n0s = np.cross(E - S - (H - S) * ((E - S) @ (H - S)) / ((H - S) @ (H - S)), H - S)
    n0 = n0s if np.linalg.norm(n0s) > 1e-5 else n0
    Ru = frame(E2 - S, n1) @ frame(E - S, n0).T
    Rw = frame(H2 - E2, n1) @ frame(H - E, n0).T
    pose[up] = Ru
    pose[lo] = Ru.T @ Rw
    if wrist is not None:
        pose[end] = Rw.T @ par[:3, :3].T @ np.asarray(wrist, float)
    return pose


# ---------------------------------------------------------------- color
def hexc(h):
    """#rrggbb (sRGB) a lineal."""
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


def mixc(a, b, t):
    a, b = np.asarray(a, F), np.asarray(b, F)
    t = np.asarray(t, F)
    return a * (1 - t[..., None]) + b * t[..., None] if np.ndim(t) else a * (1 - t) + b * t


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
