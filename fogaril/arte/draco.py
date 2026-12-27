"""La dragona. Cabeza, cuello, cuerpo y alas esculpidos en reposo, con escamas de verdad.

Ejes: x a los lados, -y hacia el frente, z arriba. La cabeza mide 1 de la bisagra de la mandíbula (origen) al hocico.
"""
import time

from scipy import ndimage

from fino import *
from sdf import hexc

# ---------------------------------------------------------------- cabeza: perfiles (y, valor)
ALTO = [(-1.02, 0.056), (-1.00, 0.098), (-0.97, 0.134), (-0.92, 0.166), (-0.85, 0.184), (-0.75, 0.188), (-0.62, 0.196), (-0.50, 0.221), (-0.40, 0.258), (-0.30, 0.292), (-0.18, 0.316), (-0.05, 0.320), (0.08, 0.292), (0.18, 0.24), (0.26, 0.18)]
BAJO = [(-1.02, -0.026), (-0.985, -0.030), (-0.95, -0.018), (-0.90, 0.000), (-0.82, 0.012), (-0.72, 0.008), (-0.62, -0.008), (-0.52, -0.020), (-0.42, -0.014), (-0.30, 0.006), (-0.18, 0.020), (-0.05, 0.012), (0.08, -0.02), (0.20, -0.04)]
LABIO = [(-1.00, 0.112), (-0.92, 0.123), (-0.85, 0.125), (-0.75, 0.123), (-0.62, 0.130), (-0.50, 0.147), (-0.40, 0.168), (-0.30, 0.191), (-0.18, 0.218), (-0.05, 0.230), (0.06, 0.214), (0.16, 0.176), (0.26, 0.12)]
CRESTA = [(-1.00, 0.066), (-0.92, 0.078), (-0.85, 0.079), (-0.75, 0.072), (-0.62, 0.073), (-0.50, 0.088), (-0.40, 0.110), (-0.30, 0.128), (-0.18, 0.140), (-0.05, 0.142), (0.08, 0.13), (0.18, 0.11), (0.26, 0.08)]
J_ANCHO = [(-0.99, 0.088), (-0.90, 0.107), (-0.80, 0.110), (-0.62, 0.116), (-0.45, 0.133), (-0.30, 0.158), (-0.15, 0.186), (0.0, 0.200), (0.10, 0.182), (0.20, 0.14)]
J_BAJO = [(-0.99, -0.062), (-0.95, -0.110), (-0.88, -0.132), (-0.75, -0.118), (-0.60, -0.113), (-0.45, -0.123), (-0.30, -0.150), (-0.15, -0.186), (0.0, -0.205), (0.10, -0.18), (0.20, -0.12)]
OJO, OJO_R = np.array([0.112, -0.385, 0.178]), 0.055
MIRA = norm(np.array([0.865, -0.490, 0.045]))


NARIZ, NARIZ_R = [(0.133, -0.945, 0.090), (0.128, -0.934, 0.112), (0.114, -0.902, 0.134), (0.096, -0.862, 0.144), (0.088, -0.835, 0.140)], [0.0045, 0.0105, 0.0125, 0.0090, 0.003]


def punta(y, y0, y1, p=2.1, q=0.52):
    """Redondeo del hocico visto desde arriba."""
    t = np.clip((y1 - y) / (y1 - y0), 0, 1)
    return np.maximum(1 - t ** p, 0) ** q


def ejes_ojo():
    a = MIRA
    t = norm(np.cross([0, 0, 1.0], a))
    if t[1] > 0:
        t = -t
    u = norm(np.cross(t, a))
    return a, t, u if u[2] > 0 else -u


def volumen_cabeza(h=0.0055, abre=15.0, cuello=None):
    alto, bajo, labio, cresta = curva(ALTO), curva(BAJO), curva(LABIO), curva(CRESTA)
    jw, jb = curva(J_ANCHO), curva(J_BAJO)
    hi = np.array([0.40, 0.55, 0.42]) if cuello is None else np.maximum([0.42, 0.3, 0.42], np.max([[0.42, p[0] + r, p[1] + r] for p, r in cuello], 0))
    lo = np.array([-0.40, -1.10, -0.52]) if cuello is None else np.minimum([-0.42, -1.10, -0.52], np.min([[-0.42, p[0] - r, p[1] - r] for p, r in cuello], 0))
    G = Vol(lo, hi, h)

    def arriba(X, Y, Z):
        zt, zb = alto(Y), bajo(Y)
        v = (Z - zb) / (zt - zb)
        vc = np.clip(v, 0, 1)
        w = (labio(Y) + (cresta(Y) - labio(Y)) * vc ** 1.25) * np.sqrt(np.maximum(1 - vc ** 5, 0)) * punta(Y, -1.02, -0.86)
        w = np.where(v > 1, -(v - 1) * 0.3, w)
        f = np.abs(X) - w
        return np.maximum(np.maximum(f, (zb - Z)), np.maximum(-1.021 - Y, Y - 0.26))
    G.campo(arriba, (-0.26, -1.05, -0.08), (0.26, 0.26, 0.35), 0.001, normaliza=True)
    # mandíbula
    c, s_ = np.cos(np.radians(abre)), np.sin(np.radians(abre))

    def gj(Y, Z):
        return Y * c + Z * s_, -Y * s_ + Z * c

    def quijada(X, Y, Z):
        y, z = gj(Y, Z)
        zt, zb = bajo(y) - 0.004, jb(y)
        v = (zt - z) / (zt - zb)
        vc = np.clip(v, 0, 1)
        w = jw(y) * np.sqrt(np.maximum(1 - vc ** 2.6, 0)) * punta(y, -0.99, -0.85)
        w = np.where(v > 1, -(v - 1) * 0.3, w)
        f = np.abs(X) - w
        return np.maximum(np.maximum(f, z - zt), np.maximum(-0.995 - y, y - 0.20))
    c1 = G.caja((-0.32, -1.08, -0.60), (0.32, 0.40, 0.22))
    sl, (X, Y, Z) = c1
    d = np.broadcast_to(quijada(X, Y, Z), tuple(q.stop - q.start for q in sl)).astype(F)
    g = np.gradient(d, h)
    d = d / np.clip(np.sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2), 0.6, 6)
    G.mete(d, sl, 0.003 + 0.07 * suave(Y, -0.20, -0.02))

    G.D = ndimage.gaussian_filter(G.D, 1.3)
    # cuello
    if cuello is not None:
        P = np.array([[0, p[0], p[1]] for p, _ in cuello])
        G.tubo(P, [r for _, r in cuello], 0.11, n=28, el=((1, 0, 0), 0.90))
        Q = spline(np.column_stack([P, [r for _, r in cuello]]), 24)
        t_ = norm(np.gradient(Q[:, :3], axis=0))
        up = np.cross([1.0, 0, 0], t_)
        lat = np.array([1.0, 0, 0])
        # músculos: dos lomos en la nuca, uno que baja de la quijada al pecho y la garganta
        i = np.arange(1, 25, 3)
        G.tubo(Q[i, :3] + lat * Q[i, 3:] * 0.42 + up[i] * Q[i, 3:] * 0.50, Q[i, 3] * 0.60, 0.05, espejo=True)
        k = np.linspace(0, 1, len(i))[:, None]
        G.tubo(Q[i, :3] + lat * Q[i, 3:] * (0.74 - 0.18 * k) + up[i] * Q[i, 3:] * (0.02 - 0.62 * k), Q[i, 3] * (0.36 + 0.06 * k[:, 0]), 0.045, espejo=True)
        G.tubo(Q[i, :3] - up[i] * Q[i, 3:] * 0.62, Q[i, 3] * 0.50, 0.05)

    # huesos y músculos de la cara
    G.tubo([(0.078, -0.58, 0.196), (0.112, -0.475, 0.224), (0.148, -0.375, 0.252), (0.164, -0.27, 0.276), (0.156, -0.15, 0.302), (0.13, -0.05, 0.31)], [0.012, 0.022, 0.029, 0.032, 0.036, 0.04], 0.03, espejo=True)
    G.tubo([(0.055, -0.52, 0.196), (0.085, -0.40, 0.232), (0.100, -0.28, 0.268), (0.095, -0.12, 0.292)], [0.022, 0.034, 0.042, 0.042], 0.035, espejo=True)
    G.tubo([(0.122, -0.62, 0.050), (0.152, -0.47, 0.070), (0.180, -0.34, 0.086), (0.210, -0.21, 0.098), (0.226, -0.08, 0.096), (0.205, 0.05, 0.07)], [0.008, 0.017, 0.025, 0.031, 0.036, 0.03], 0.055, espejo=True)
    G.tubo([(0.066, -0.88, 0.160), (0.071, -0.78, 0.172), (0.071, -0.66, 0.180), (0.082, -0.55, 0.200)], [0.012, 0.015, 0.014, 0.014], 0.026, espejo=True)
    G.elip((0.0, -0.80, 0.186), (0.030, 0.12, 0.018), k=0.03)
    # músculo de la mandíbula y sien
    G.elip((0.172, -0.035, -0.030), (0.075, 0.135, 0.165), gira((1, 0, 0), -14), 0.05, espejo=True)
    G.elip((0.125, -0.02, 0.215), (0.090, 0.14, 0.105), k=0.05, espejo=True)
    G.elip((0.226, -0.185, 0.196), (0.034, 0.066, 0.050), k=0.05, op="-", espejo=True)
    G.elip((0.150, -0.555, 0.128), (0.032, 0.078, 0.036), gira((1, 0, 0), 10), 0.05, "-", espejo=True)
    G.elip((0.150, -0.76, 0.098), (0.030, 0.095, 0.034), k=0.05, op="-", espejo=True)
    # hueso de la quijada
    pj = lambda x, y, z: (x, y * c - z * s_, y * s_ + z * c)
    G.tubo([pj(0.086, -0.90, -0.092), pj(0.096, -0.7, -0.082), pj(0.112, -0.48, -0.090), pj(0.150, -0.27, -0.118), pj(0.182, -0.10, -0.150), pj(0.180, 0.03, -0.135)], [0.020, 0.020, 0.023, 0.028, 0.035, 0.036], 0.03, espejo=True)
    G.elip(pj(0, -0.90, -0.105), (0.070, 0.07, 0.036), k=0.03)
    # labios
    yl = np.linspace(-0.985, -0.10, 15)
    wl = labio(yl) * punta(yl, -1.02, -0.86)
    G.tubo(np.column_stack([wl - 0.010, yl, bajo(yl) + 0.013]), 0.0145 + 0.004 * suave(yl, -0.9, -0.3), 0.014, n=60, espejo=True)
    G.tubo([(0, -1.004, bajo(-0.985) + 0.018), (0.035, -0.996, bajo(-0.985) + 0.016), (0.066, -0.972, bajo(-0.97) + 0.014)], 0.016, 0.014, espejo=True)
    wj = jw(yl) * punta(yl, -0.99, -0.85)
    G.tubo([pj(a, b, e) for a, b, e in zip(wj - 0.010, yl, bajo(yl) - 0.018)], 0.0135, 0.014, n=60, espejo=True)
    # interior de la boca: paladar y cuna de la lengua
    y0, y1 = -0.955, -0.02

    def paladar(X, Y, Z):
        w = (labio(Y) * punta(Y, -1.02, -0.86) - 0.036)
        f = np.sqrt((X / np.maximum(w, 0.004)) ** 2 + (np.minimum(Z - bajo(Y), 9) / 0.052) ** 2 + 1e-9)
        z = Z - bajo(Y)
        g = np.where(z < 0, np.abs(X) - w, (f - 1) * 0.045)
        return np.maximum(np.maximum(g, z - 0.06), np.maximum(np.maximum(y0 - Y, Y - y1), -0.05 - z))
    G.campo(paladar, (-0.2, -1.0, -0.07), (0.2, 0.0, 0.09), 0.010, "-")

    def cuna(X, Y, Z):
        y, z = gj(Y, Z)
        w = jw(y) * punta(y, -0.99, -0.85) - 0.034
        q = bajo(y) - 0.004 - z
        f = np.sqrt((X / np.maximum(w, 0.004)) ** 2 + (np.maximum(q, 0) / 0.056) ** 2 + 1e-9)
        g = np.where(q < 0, np.abs(X) - w, (f - 1) * 0.045)
        return np.maximum(np.maximum(g, q - 0.07), np.maximum(np.maximum(-0.935 - y, y - y1), -0.05 - q))
    G.campo(cuna, (-0.2, -1.05, -0.45), (0.2, 0.05, 0.05), 0.010, "-")
    # garganta oscura
    G.elip((0, -0.06, -0.02), (0.10, 0.16, 0.060), gira((1, 0, 0), 7), 0.02, "-")
    # nariz
    G.elip((0.084, -0.895, 0.122), (0.037, 0.080, 0.036), gira((0, 0, 1), 10), 0.045, espejo=True)
    G.tubo([(0.142, -0.955, 0.078), (0.143, -0.925, 0.082), (0.136, -0.885, 0.104)], [0.008, 0.011, 0.008], 0.02, espejo=True)
    G.tubo(NARIZ, NARIZ_R, 0.010, "-", espejo=True)
    # piel que abraza el cuerno mayor y las púas de la quijada
    G.elip((0.112, -0.095, 0.300), (0.080, 0.088, 0.062), gira((1, 0, 0), 40), 0.05, espejo=True)
    for q, r in (((0.188, 0.015, 0.228), 0.046), ((0.208, 0.045, 0.108), 0.044), ((0.200, 0.05, -0.014), 0.038), ((0.172, 0.02, -0.176), 0.034)):
        G.elip(q, r, k=0.045, espejo=True)
    # ojo: párpados, hueco y abertura almendrada
    a, t, u = ejes_ojo()
    G.elip(OJO, OJO_R + 0.0085, k=0.022, espejo=True)
    G.elip(OJO, OJO_R + 0.0005, k=0.001, op="-", espejo=True)
    for sg in (1, -1):
        M = np.array([sg, 1, 1])

        def rendija(X, Y, Z, M=M):
            x, y, z = (X - OJO[0] * M[0]) * M[0], Y - OJO[1], Z - OJO[2]
            H = x * t[0] + y * t[1] + z * t[2]
            U = x * u[0] + y * u[1] + z * u[2]
            A = x * a[0] + y * a[1] + z * a[2]
            U = U + 0.20 * H
            q = np.clip(np.abs(H) / 0.049, 0, 1)
            sup = 0.0215 * (1 - q ** 1.8) + 0.004 * (H < 0) * q
            inf = -0.0235 * (1 - q ** 2.2)
            g = np.maximum(np.maximum(U - sup, inf - U), np.abs(H) - 0.049)
            return np.maximum(g, 0.02 - A)
        o = OJO * M
        G.campo(rendija, o - 0.10, o + 0.10, 0.006, "-")
    return G


CUELLO = [((-0.02, 0.05), 0.205), ((0.22, 0.05), 0.218), ((0.50, -0.05), 0.235), ((0.76, -0.30), 0.270), ((0.92, -0.66), 0.320), ((0.98, -1.06), 0.385)]


# ---------------------------------------------------------------- piel
def ancho_placa(a):
    """Ancho de cada placa del vientre según qué tan lejos está de la cabeza."""
    return 0.052 + 0.030 * suave(a, 0.15, 1.1) + 0.060 * suave(a, 1.2, 2.8) - 0.085 * suave(a, 5.0, 9.5)


class Piel:
    """Malla de la cabeza y el cuello con sus zonas y escamas."""

    def __init__(s, h=0.0055, sub=1, abre=13.0, cuello=CUELLO, escala=1.0, seed=3):
        t0 = time.time()
        s.abre, s.seed = abre, seed
        G = volumen_cabeza(h, abre, cuello)
        s.V, s.T = G.malla(sub)
        s.P0 = s.V.copy()
        s.N = normales(s.V, s.T)
        s.t = [("malla", time.time() - t0)]
        for f in (lambda: s.zonas(cuello), s.pliegues, lambda: s.siembra(escala), s.relieve):
            t1 = time.time()
            f()
            s.t.append(round(time.time() - t1, 1))

    def gj(s, Y, Z):
        c, q = np.cos(np.radians(s.abre)), np.sin(np.radians(s.abre))
        return Y * c + Z * q, -Y * q + Z * c

    def zonas(s, cuello):
        X, Y, Z = s.V.T
        N = s.N
        ax = np.abs(X)
        yj, zj = s.gj(Y, Z)
        m = np.radians(s.abre / 2)
        ym, zm = Y * np.cos(m) + Z * np.sin(m), -Y * np.sin(m) + Z * np.cos(m)
        bajo, labio, jw = curva(BAJO), curva(LABIO), curva(J_ANCHO)
        sup = zm > bajo(ym) - 0.002
        lw, jv = labio(Y) * punta(Y, -1.02, -0.86), jw(yj) * punta(yj, -0.99, -0.85)
        up, dn = Z - bajo(Y), bajo(yj) - 0.004 - zj
        a = sup * suave(lw - 0.023 - ax, 0, 0.007) * suave(0.085 - up, 0, 0.012) * suave(-0.0 - Y, 0, 0.03)
        b = ~sup * suave(jv - 0.024 - ax, 0, 0.007) * suave(yj, -0.972, -0.955) * suave(0.085 - dn, 0, 0.012) * suave(-0.0 - yj, 0, 0.03)
        s.boca = np.maximum(a, b).astype(F)
        s.sup = sup
        dl = np.where(sup, np.sqrt((ax - lw) ** 2 + (up - 0.012) ** 2), np.sqrt((ax - jv) ** 2 + (dn - 0.014) ** 2))
        s.labio = (suave(0.036 - dl, 0, 0.014) * (1 - s.boca) * suave(-0.09 - Y, 0, 0.05)).astype(F)
        # ojo
        e_a, e_t, e_u = ejes_ojo()
        s.parp = np.zeros(len(X), F)
        s.dojo = np.full(len(X), 9.0, F)
        s.hueco = np.zeros(len(X), F)
        for sg in (1, -1):
            q = np.column_stack([X * sg - OJO[0], Y - OJO[1], Z - OJO[2]])
            H, U, A = q @ e_t, q @ e_u, q @ e_a
            U2 = U + 0.20 * H
            k = np.clip(np.abs(H) / 0.049, 0, 1)
            g = np.maximum(np.maximum(U2 - (0.0215 * (1 - k ** 1.8) + 0.004 * (H < 0) * k), -0.0235 * (1 - k ** 2.2) - U2), np.abs(H) - 0.049)
            d = np.linalg.norm(q, axis=1)
            cerca = (A > 0.012) & (d < 0.10)
            s.parp = np.maximum(s.parp, np.where(cerca, suave(0.0085 - g, 0, 0.004), 0))
            s.hueco = np.maximum(s.hueco, suave(OJO_R + 0.0045 - d, 0, 0.002))
            s.dojo = np.minimum(s.dojo, np.where((A > -0.02), np.maximum(g, 0), 9))
        # nariz
        q = spline(np.column_stack([NARIZ, NARIZ_R]), 30)
        d, i = cKDTree(q[:, :3]).query(np.column_stack([ax, Y, Z]), workers=-1)
        s.dnar = (d - q[i, 3]).astype(F)
        s.nariz = suave(0.0045 - s.dnar, 0, 0.004)
        # cuello: coordenada a lo largo (s), ángulo desde el vientre
        P = np.array([[0, p[0], p[1]] for p, _ in cuello])
        Q = spline(P, 300)
        Tq = norm(np.gradient(Q, axis=0))
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
        d, i = cKDTree(Q).query(s.V, workers=-1)
        upv = np.cross([1.0, 0, 0], Tq)
        w = s.V - Q[i]
        s.ang = np.degrees(np.arctan2(np.abs(w[:, 0]), -(w * upv[i]).sum(1))).astype(F)
        s.arc = (L[i] + (w * Tq[i]).sum(1)).astype(F)
        s.cue = suave(s.arc, 0.10, 0.34) * (Y > -0.02)
        s.flujo0 = Tq[i]
        lat = 46 + 5 * noise(s.V, 9, 5)
        s.vent = (suave(s.ang, lat + 5, lat - 5) * suave(s.arc, 0.09, 0.15) * (Z < 0.0) * (Y > -0.02)).astype(F)
        s.dors = (suave(s.ang, 118, 150) * s.cue).astype(F)
        s.up, s.dn, s.yj, s.zj = up, dn, yj, zj

    def pliegues(s):
        """Arrugas y dobleces grandes, antes de las escamas."""
        V, h = s.V, np.zeros(len(s.V), F)
        for k, (w, a) in enumerate(((0.0045, 0.0032), (0.005, 0.0034), (0.006, 0.0030))):
            r = 0.064 + k * 0.013
            e_a, e_t, e_u = ejes_ojo()
            q = np.radians(np.linspace(200, 335, 14))
            h += trazo(V, OJO + e_a * 0.030 * (1 - 0.35 * k) + np.cos(q)[:, None] * e_t * r + np.sin(q)[:, None] * e_u * (r * 0.74 + 0.004 * k), w, a)
        # hocico que gruñe
        for k in range(4):
            y = -0.80 + k * 0.062
            h += trazo(V, [(0.128, y + 0.035, 0.055), (0.126, y, 0.095), (0.106, y - 0.018, 0.135)], 0.0065, 0.0042)
        # comisura
        for k in range(5):
            y = -0.135 + 0.030 * k
            h += trazo(V, [(0.222 - 0.002 * k, y - 0.05, 0.075 - 0.010 * k), (0.232, y - 0.004, 0.030 - 0.014 * k), (0.226, y - 0.012, -0.030 - 0.012 * k)], 0.0085, 0.0062)
        # garganta
        for k in range(7):
            y = 0.02 + 0.075 * k
            z = -0.02 - 0.05 * k * k * 0.12
            h += trazo(V, [(0.205, y + 0.03, z + 0.05), (0.200, y - 0.01, z - 0.06), (0.150, y - 0.04, z - 0.15), (0.06, y - 0.05, z - 0.20)], 0.014, 0.010 * (1 - 0.06 * k))
        h += 0.0040 * fbm(V, 7, 3, 2) * (1 - s.boca) * (1 - s.parp)
        h *= (1 - np.maximum(s.hueco, s.nariz))
        s.V = s.V + s.N * h[:, None]
        s.N = suma_vec(s.V, s.T, normales(s.V, s.T), 3)
        s.N = norm(s.N)
        s.pl = h

    def siembra(s, escala):
        X, Y, Z = s.P0.T
        cue = s.cue
        r = np.full(len(X), 0.0122, F)
        arriba = suave(s.N[:, 2], 0.35, 0.8)
        r += 0.0045 * arriba * suave(-Y, 0.42, 0.55)
        ceja = suave(0.060 - np.sqrt(np.maximum(0, np.abs(np.abs(X) - 0.150)) ** 2 + (Z - (0.262 + 0.12 * (Y + 0.33))) ** 2), 0, 0.03) * suave(-Y, 0.02, 0.10) * suave(Y, -0.58, -0.48) * (s.up > 0.12)
        s.ceja = ceja * suave(s.N[:, 2], -0.25, 0.15)
        r += 0.0075 * s.ceja
        r += 0.0035 * suave(Y, -0.16, 0.02) * (1 - cue)
        r = r * (1 - cue) + cue * (0.0145 + 0.0075 * suave(s.arc, 0.3, 1.2) + 0.006 * suave(s.ang, 90, 160))
        cerca = suave(s.dojo, 0.055, 0.004)
        r = r * (1 - cerca) + 0.0042 * cerca
        c2 = suave(s.dnar, 0.035, 0.003)
        r = r * (1 - c2) + 0.0055 * c2
        com = np.exp(-(((np.abs(X) - 0.215) / 0.05) ** 2 + ((Y + 0.10) / 0.055) ** 2 + ((Z + 0.02) / 0.06) ** 2))
        r = r * (1 - 0.5 * com)
        # labios: placas grandes en fila
        fij, fr = [], []
        bajo, labio, jw = curva(BAJO), curva(LABIO), curva(J_ANCHO)
        c, q = np.cos(np.radians(s.abre)), np.sin(np.radians(s.abre))
        for arr in (True, False):
            yy = np.linspace(-1.0, -0.13, 400)
            if arr:
                C = np.column_stack([labio(yy) * punta(yy, -1.02, -0.86), yy, bajo(yy) + 0.016])
            else:
                C = np.column_stack([jw(yy) * punta(yy, -0.99, -0.85), yy * c - (bajo(yy) - 0.020) * q, yy * q + (bajo(yy) - 0.020) * c])
            L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
            t = 0.012
            while t < L[-1]:
                p = np.array([np.interp(t, L, C[:, a]) for a in range(3)])
                k = 0.0150 * (0.75 + 0.35 * suave(p[1], -0.2, -0.5))
                for sg in (1, -1):
                    fij.append(p * [sg, 1, 1])
                    fr.append(k)
                t += k * 2.05
        arb = cKDTree(s.V)
        fij = s.V[arb.query(np.array(fij))[1]]
        s.r = (r * escala).astype(F)
        A = areas(s.V, s.T) * (1 - np.maximum.reduce([s.boca, s.hueco, s.vent * 0.98]))
        A = A * (1 - 0.97 * s.labio)
        s.S, s.R = semillas(s.V, np.maximum(A, 1e-12), s.r, fijas=(fij, np.array(fr) * escala), seed=s.seed)
        i = arb.query(s.S)[1]
        s.is_ = i
        Ns = s.N[i]
        fl = np.tile([0, 1.0, 0], (len(i), 1)) * (1 - cue[i])[:, None] + s.flujo0[i] * cue[i][:, None]
        Fs = norm(fl - Ns * (fl * Ns).sum(1)[:, None])
        rng = np.random.default_rng(s.seed + 9)
        s.azar = rng.random(len(i)).astype(F)
        s.azar2 = rng.normal(size=len(i)).astype(F)
        largo = 1 + 0.16 * cue[i]
        s.id, s.u, s.v, s.e, s.q = escamas(s.V, s.S, s.R, Ns, Fs, largo, warp=0.13, seed=s.seed)

    def relieve(s):
        i, cue = s.id, s.cue
        R = s.R[i]
        liso = np.maximum.reduce([s.boca, s.hueco, s.nariz, s.parp])
        q2 = np.minimum(s.q, 1.3) ** 2
        placa = suave(s.e, 0.02, 0.27)
        s.placa = placa
        incl = np.clip(0.5 + 0.5 * s.u, 0, 1.3)
        tub = (s.azar[i] > 0.955) * (1 - s.ceja) * (s.labio < 0.3) * suave(s.dojo, 0.05, 0.08)
        s.tub = tub
        quilla = np.exp(-(s.v / 0.20) ** 2) * (0.25 + 0.75 * incl)
        h = placa * (0.24 + 0.15 * (1 - q2 * 0.7) + 0.035 * s.azar2[i] + (0.10 + 0.17 * cue) * incl + (0.03 + 0.22 * cue * (0.15 + 0.85 * s.dors) + 0.14 * s.ceja) * quilla)
        h += tub * placa * 0.50 * np.maximum(1 - q2, 0)
        h = h * R * (1 - s.vent) * (1 - liso)
        # placas del vientre
        ancho = ancho_placa(s.arc)
        a = np.linspace(-1, 14, 6000)
        f = np.cumsum((a[1] - a[0]) / ancho_placa(a))
        x = s.ang / 46
        fase = np.interp(s.arc, a, f) + 0.30 * x * x + 0.045 * fbm(s.P0, 7, 11, 2)
        n = np.floor(fase)
        fr = fase - n
        s.nplaca, s.frp = n, fr
        borde = suave(fr, 0.0, 0.12) * suave(fr, 1.0, 0.88)
        s.bplaca = borde
        hp = (0.0045 + 0.0105 * fr ** 1.6) * borde * (0.75 + 0.25 * np.sqrt(np.maximum(1 - (x * 0.92) ** 2, 0)))
        hp += 0.0012 * fbm(s.P0 * [9, 1, 1], 6, 21, 3) * borde
        h = h + hp * s.vent * (ancho / 0.06)
        # paladar con crestas
        X, Y, Z = s.P0.T
        rug = np.sin((Y + np.abs(X) * 0.9) * 150 + 2 * noise(s.P0, 10, 3))
        h += s.boca * (0.0011 * rug * s.sup + 0.0010 * fbm(s.P0, 60, 4, 2))
        s.V = (s.V + s.N * h[:, None]).astype(F)
        s.h = h
        s.Nf = normales(s.V, s.T)


PALETA = {
    "brasa": dict(lomo="#0f0909", flanco="#3c0f0c", vivo="#8f2410", vientre="#94683f", junta="#0c0303", cara="#260c0b", cuerno=("#17110f", "#3b2a22", "#b09a7c"), iris=("#ffb01c", "#d2560a", "#240701"), brasa=1.0),
    "basalto": dict(lomo="#121315", flanco="#2b2c30", vivo="#4c4a4a", vientre="#8a7250", junta="#0b0a0a", cara="#1f2023", cuerno=("#100f10", "#38322d", "#a08c6c"), iris=("#ffd24a", "#a8690f", "#1c0e02"), brasa=0.7),
    "cria": dict(lomo="#17100e", flanco="#3d2a22", vivo="#80502f", vientre="#ad9068", junta="#0d0605", cara="#2c1c17", cuerno=("#1a1512", "#4a3a2e", "#b9a687"), iris=("#ffc23a", "#c8650f", "#240b02"), brasa=0.5),
    "nacar": dict(lomo="#1c2a29", flanco="#4c615c", vivo="#7f9a90", vientre="#b9b7a2", junta="#081110", cara="#3f514d", cuerno=("#232a28", "#6d7468", "#d6d2bd"), iris=("#d8fff4", "#4fd6c0", "#05302c"), brasa=0.0),
    "tormenta": dict(lomo="#10131f", flanco="#27314a", vivo="#4b5b80", vientre="#9a93a8", junta="#0a0b14", cara="#1b2236", cuerno=("#14131c", "#3a3848", "#b8b0c0"), iris=("#d8e6ff", "#6b7fd0", "#0c1030"), brasa=0.0),
}


def pinta(s, pal):
    c = {k: np.array(hexc(v), F) for k, v in pal.items() if isinstance(v, str)}
    n = len(s.V)
    X, Y, Z = s.P0.T
    P = s.P0
    cue = s.cue
    # 0 vientre … 1 lomo
    lom_c = suave(s.ang, 60, 158)
    lom_k = suave(s.N[:, 2] * 0.6 + (Z - 0.02) * 2.6, 0.0, 1.05)
    lomo = lom_c * cue + lom_k * (1 - cue)
    if getattr(s, "pata", None) is not None:
        lomo = lomo + (s.lomo_pata - lomo) * s.pata
    man = fbm(P, 5.5, 31, 4)
    man2 = fbm(P * [1, 2.2, 1], 11, 41, 3)
    C = np.tile(c["flanco"], (n, 1))
    C = tinte(C, c["cara"], 0.65 * (1 - cue))
    C = tinte(C, c["lomo"], suave(lomo + 0.30 * man, 0.42, 0.88))
    C = tinte(C, c["vivo"], 0.75 * suave(man2 + 0.35 * man, 0.05, 0.50) * (1 - 0.6 * suave(lomo, 0.5, 0.95)))
    claro = suave(0.30 - lomo + 0.24 * man, 0.02, 0.42) * (0.45 + 0.55 * cue)
    C = tinte(C, c["vientre"] * 0.42 + c["vivo"] * 0.12, claro * 0.62)
    # cada escama con su tono
    a, b = s.azar[s.id], s.azar2[s.id]
    C = C * np.clip(1 + 0.30 * b, 0.42, 2.0)[:, None]
    C = tinte(C, C * [1.25, 0.86, 0.72], (a > 0.7) * 0.55)
    C = tinte(C, C * [0.62, 0.62, 0.70], (a < 0.16) * 0.7)
    # centro más claro, borde gastado y junta oscura
    C = C * (0.62 + 0.62 * suave(s.e, 0.08, 0.75))[:, None]
    C = tinte(C, C * 1.5 + 0.018, 0.42 * suave(s.u, 0.25, 0.85) * s.placa * (0.35 + 0.65 * cue))
    C = tinte(C, c["junta"], (1 - s.placa) * 0.90 * (1 - s.vent))
    C = tinte(C, C * 1.7 + 0.02, s.tub * s.placa * 0.5)
    # placas del vientre
    pv = c["vientre"] * (0.78 + 0.10 * np.sin(s.nplaca * 12.9898))[:, None] * (0.80 + 0.35 * fbm(P * [6, 1, 1], 9, 51, 3))[:, None]
    pv = tinte(pv, c["vientre"] * [0.42, 0.30, 0.24], 0.62 * suave(np.abs(s.ang), 18, 46))
    pv = tinte(pv, c["junta"] * 1.6, 0.92 * (1 - s.bplaca)) * 0.62
    C = tinte(C, pv, s.vent)
    # labios, párpados, nariz y boca
    C = tinte(C, C * 0.62 + c["vientre"] * 0.10, s.labio * 0.55)
    ojo = suave(s.dojo, 0.050, 0.006)
    C = tinte(C, c["lomo"] * 0.55, ojo * 0.72)
    C = tinte(C, np.array([0.060, 0.022, 0.020]), s.parp)
    C = tinte(C, np.array([0.020, 0.008, 0.007]), np.maximum(s.nariz, s.hueco))
    enc = np.array([0.20, 0.040, 0.036]) * (0.72 + 0.6 * fbm(P, 16, 61, 3))[:, None]
    enc = tinte(enc, np.array([0.055, 0.020, 0.024]), 0.75 * suave(fbm(P, 7, 71, 3), 0.02, 0.30))
    enc = enc * (0.12 + 0.88 * suave(-Y, 0.02, 0.45))[:, None]
    C = tinte(C, enc, s.boca)
    # polvo claro arriba y mugre en los pliegues
    C = tinte(C, np.array([0.21, 0.175, 0.145]), 0.16 * suave(s.Nf[:, 2], 0.3, 0.9) * suave(fbm(P, 24, 81, 3), -0.1, 0.35) * (1 - s.boca) * (1 - s.parp))
    C = C * (1 - 0.35 * suave(-s.pl, 0.0010, 0.006))[:, None]
    C = np.clip(C, 0.002, 0.9)
    rug = 0.40 + 0.24 * (1 - s.placa) + 0.05 * s.azar2[s.id] + 0.16 * fbm(P, 30, 91, 2)
    rug = rug * (1 - s.vent) + (0.46 + 0.14 * fbm(P, 20, 95, 2) + 0.30 * suave(s.frp, 0.55, 0.90)) * s.vent
    hum = np.maximum.reduce([s.boca * (0.35 + 0.65 * suave(Y, -0.93, -0.80)), s.parp, s.nariz * 0.8, ojo * 0.12, s.labio * 0.10])
    rug = np.clip(rug * (1 - hum) + 0.20 * hum, 0.12, 0.9)
    return dict(Col=C.astype(F), Rug=rug.astype(F), Hum=hum.astype(F), Bri=np.zeros(n, F), P0=P.astype(F))


# ---------------------------------------------------------------- cuernos, púas, dientes y lengua
def _tono(cols, s):
    a, b, c = (np.array(x, F) for x in cols)
    k = np.clip(s, 0, 1)[:, None]
    return np.where(k < 0.45, a + (b - a) * k / 0.45, b + (c - b) * (k - 0.45) / 0.55)


def _anillos(n, fuerza, seed, frente=0.0, estria=0.012):
    """Relieve de cuerno: anillos irregulares que se borran hacia la punta y estrías a lo largo."""
    rng = np.random.default_rng(seed)
    paso = np.cumsum(rng.uniform(0.6, 1.4, n + 4))
    paso = paso / paso[n]

    def f(s, th):
        x = np.interp(s ** 0.92, np.r_[0, paso], np.arange(len(paso) + 1))
        fr = x - np.floor(x)
        o = np.clip(fr / 0.72, 0, 1) ** 1.5 * np.clip((1 - fr) / 0.28, 0, 1)
        amp = fuerza * np.clip(1 - s * 1.12, 0, 1) ** 0.7 * (1 + frente * np.cos(th))
        P = np.column_stack([np.cos(th).ravel() * 1.0, np.sin(th).ravel() * 1.0, s.ravel() * 0.6]).astype(F)
        e = fbm(P * [9, 9, 2], 1.0, seed, 3).reshape(s.shape)
        g = fbm(P * [1.2, 1.2, 7], 1.0, seed + 5, 2).reshape(s.shape)
        return 1 + amp * (o - 0.35) + estria * e * (1.3 - s) * 4 + 0.05 * g * (1 - s)
    return f


def pieza_cuerno(pila, pts, rad, cols, anillos=16, fuerza=0.09, seed=0, nu=260, nv=72, el=1.0, estria=0.012, frente=0.0, espejo=True, rug=0.42):
    f = _anillos(anillos, fuerza, seed, frente, estria)
    for k, sg in enumerate((1, -1) if espejo else (1,)):
        P = np.asarray(pts, float) * [sg, 1, 1]
        rng = np.random.default_rng(seed * 7 + k)
        P[1:-1] += rng.normal(size=(len(P) - 2, 3)) * 0.02 * np.max(rad)
        V, T, s, th = cuerno(P, rad, nu, nv, el, forma=f)
        T = orienta(V, T)
        N = normales(V, T)
        val = f(s.reshape(1, -1), th.reshape(1, -1)).ravel()
        C = _tono(cols, s ** 0.85 + 0.10 * fbm(V, 14, seed, 3))
        C = C * (0.62 + 0.55 * suave(val, 0.93, 1.07))[:, None]
        C = C * (0.86 + 0.5 * fbm(V * [1, 1, 1], 40, seed + 3, 2))[:, None]
        pila.pon(V, T, Col=np.clip(C, 0.004, 0.9), Rug=np.clip(rug - 0.14 * s + 0.12 * fbm(V, 30, seed, 2), 0.16, 0.8), Hum=0.0, Bri=0.0, P0=V)
        del N
    return pila


CUERNOS = dict(
    mayor_basalto=([(0.105, -0.135, 0.265), (0.150, -0.04, 0.375), (0.240, 0.10, 0.450), (0.345, 0.20, 0.440), (0.420, 0.17, 0.365), (0.452, 0.04, 0.300), (0.455, -0.08, 0.285)], [0.078, 0.076, 0.068, 0.055, 0.038, 0.019, 0.002]),
    mayor_tormenta=([(0.105, -0.135, 0.265), (0.120, -0.03, 0.400), (0.138, 0.13, 0.560), (0.150, 0.34, 0.730), (0.160, 0.60, 0.890), (0.172, 0.88, 1.010), (0.186, 1.10, 1.070)], [0.060, 0.056, 0.048, 0.038, 0.027, 0.014, 0.0015]),
    mayor=([(0.105, -0.135, 0.265), (0.128, -0.02, 0.385), (0.168, 0.16, 0.478), (0.212, 0.42, 0.530), (0.232, 0.70, 0.575), (0.214, 0.94, 0.690), (0.196, 1.06, 0.80)], [0.066, 0.064, 0.056, 0.044, 0.030, 0.015, 0.002]),
    segundo=([(0.165, -0.02, 0.215), (0.232, 0.09, 0.262), (0.300, 0.24, 0.272), (0.345, 0.40, 0.315)], [0.036, 0.031, 0.019, 0.002]),
    tercero=([(0.185, 0.02, 0.105), (0.268, 0.11, 0.110), (0.335, 0.22, 0.105), (0.382, 0.34, 0.130)], [0.034, 0.028, 0.016, 0.002]),
    cuarto=([(0.180, 0.03, -0.010), (0.252, 0.10, -0.030), (0.305, 0.18, -0.045), (0.340, 0.265, -0.035)], [0.028, 0.023, 0.013, 0.0015]),
    quijada=([(0.160, 0.00, -0.165), (0.205, 0.07, -0.205), (0.232, 0.15, -0.222), (0.245, 0.215, -0.215)], [0.024, 0.019, 0.010, 0.0015]),
)


def adornos(piel, pal, seed=5, cuello=True, linaje="brasa", esc=1.0, puas=1.0):
    """Cuernos, púas del cuello y barbas. Devuelve una sola malla."""
    c = [np.array(hexc(x), F) for x in pal["cuerno"]]
    L = Pila()
    for k, (n, a, f) in enumerate((("mayor", 26, 0.085), ("segundo", 12, 0.07), ("tercero", 11, 0.07), ("cuarto", 9, 0.06), ("quijada", 8, 0.06))):
        P, r = CUERNOS.get(f"{n}_{linaje}", CUERNOS[n])
        P, r = np.array(P, float), np.array(r, float)
        e = esc if k == 0 else 0.35 * esc + 0.65 * puas
        q = np.linspace(0, 1, len(P))[:, None]
        P = P[0] + (P - P[0]) * (e + (1 - e) * 0.25 * (1 - q))
        r = r * (0.45 + 0.55 * min(e, 1.15))
        pieza_cuerno(L, P, r, c, a, f, seed + k, nu=520 if k == 0 else 180, nv=110 if k == 0 else 56, frente=0.45 if k == 0 else 0.2, el=1.12 if k == 0 else 1.0)
    # sobre la ceja
    for k, (p, l, r) in enumerate((((0.150, -0.385, 0.268), 0.050, 0.0135), ((0.166, -0.315, 0.284), 0.066, 0.0160), ((0.166, -0.235, 0.300), 0.082, 0.0185))):
        p, l, r = np.array(p), l * puas, r * (0.5 + 0.5 * puas)
        d = norm(np.array([0.42, 0.72, 0.62]))
        pieza_cuerno(L, [p - d * 0.016, p + d * l * 0.45 + [0, 0, 0.003], p + d * l + [0, l * 0.18, 0]], [r, r * 0.66, 0.0008], c, 5, 0.05, seed + 20 + k, 60, 32)
    # lomo del hocico
    for k in range(5):
        y = -0.83 + k * 0.072
        z = float(curva(ALTO)(y)) + 0.012
        l = (0.018 + 0.006 * k) * puas * (1.9 if linaje == "basalto" else 1.0)
        pieza_cuerno(L, [(0, y, z - 0.008), (0, y + l * 0.5, z + l * 0.62), (0, y + l * 1.5, z + l * 0.95)], [0.0125 + 0.0012 * k, 0.0085, 0.0008], c, 4, 0.04, seed + 30 + k, 50, 28, el=1.5, espejo=False)
    # barba bajo la quijada
    g = np.cos(np.radians(piel.abre)), np.sin(np.radians(piel.abre))
    for k, (x, y, l) in enumerate(((0.050, -0.90, 0.055), (0.074, -0.80, 0.066), (0.084, -0.69, 0.060), (0.094, -0.57, 0.054), (0.110, -0.44, 0.050))):
        z = float(curva(J_BAJO)(y)) + 0.030
        l = l * puas * (1.5 if linaje == "tormenta" else 1.0)
        q = lambda a, b, e: (a, b * g[0] - e * g[1], b * g[1] + e * g[0])
        pieza_cuerno(L, [q(x, y, z), q(x + 0.008, y + l * 0.38, z - l * 0.62), q(x + 0.012, y + l * 1.05, z - l * 0.95)], [0.0135, 0.0092, 0.0007], c, 4, 0.05, seed + 40 + k, 50, 28)
    if not cuello:
        return L
    # cresta del cuello
    P = np.array([[0, a[0], a[1]] for a, _ in CUELLO])
    R = [r for _, r in CUELLO]
    Q = spline(np.column_stack([P, R]), 200)
    Tq = norm(np.gradient(Q[:, :3], axis=0))
    up = np.cross([1.0, 0, 0], Tq)
    A = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q[:, :3], axis=0), axis=1))]
    x, k = 0.20, 0
    while x < A[-1] - 0.1:
        i = int(np.interp(x, A, np.arange(len(A))))
        l = 0.115 + 0.075 * suave(x, 0.2, 0.9)
        b = Q[i, :3] + up[i] * (Q[i, 3] * 0.985)
        pieza_cuerno(L, [b - up[i] * 0.03, b + up[i] * l * 0.48 + Tq[i] * l * 0.22, b + up[i] * l * 0.80 + Tq[i] * l * 0.92], [0.034, 0.021, 0.0012], c, 6, 0.05, seed + 60 + k, 80, 40, el=0.46, espejo=False)
        if True:
            b2 = Q[i, :3] + up[i] * (Q[i, 3] * 0.86) + np.array([Q[i, 3] * 0.50, 0, 0]) + Tq[i] * 0.045
            d = norm(up[i] * 0.55 + np.array([0.55, 0, 0]) + Tq[i] * 0.75)
            l2 = l * 0.50
            pieza_cuerno(L, [b2 - d * 0.03, b2 + d * l2 * 0.5, b2 + d * l2 + Tq[i] * l2 * 0.25], [0.017, 0.011, 0.0008], c, 5, 0.05, seed + 90 + k, 50, 28)
        x += l * 0.80
        k += 1
    return L


def dentadura(piel, seed=2):
    """Dientes curvos, algo disparejos, con la base manchada."""
    rng = np.random.default_rng(seed)
    g = np.cos(np.radians(piel.abre)), np.sin(np.radians(piel.abre))
    bajo, labio, jw = curva(BAJO), curva(LABIO), curva(J_ANCHO)
    L = Pila()
    bases = []
    for arr in (True, False):
        y = -0.972 if arr else -0.940
        k = 0
        while y < -0.215:
            f = 0.5 + 0.5 * np.cos((y + (0.90 if arr else 0.835)) * 15.5)
            l = (0.030 + 0.066 * f ** 3) * (0.55 + 0.45 * suave(y, -0.2, -0.55)) * (0.80 if y < -0.955 else 1)
            r = 0.0050 + l * 0.105
            for sg in (1, -1):
                l1 = l * rng.uniform(0.74, 1.16)
                if rng.random() < 0.07:
                    l1 *= 0.45
                ab = rng.uniform(-0.05, 0.05)
                if arr:
                    x = float(labio(y) * punta(y, -1.02, -0.86)) - 0.0215
                    b = np.array([max(x, 0.012), y, float(bajo(y)) + 0.022])
                    d = np.array([0.10 + ab, 0.10 + ab, -1.0])
                    cu = np.array([-0.05, 0.30, -0.12])
                else:
                    x = float(jw(y) * punta(y, -0.99, -0.85)) - 0.0200
                    b = np.array([max(x, 0.012), y, float(bajo(y)) - 0.030])
                    d = np.array([0.13 + ab, 0.02 + ab, 1.0])
                    cu = np.array([-0.05, 0.28, 0.10])
                d = norm(d)
                P = np.array([b, b + d * l1 * 0.52 + 0.04 * cu, b + d * l1 * 0.98 + cu * l1 * 0.85])
                P[:, 0] *= sg
                if not arr:
                    P = np.column_stack([P[:, 0], P[:, 1] * g[0] - P[:, 2] * g[1], P[:, 1] * g[1] + P[:, 2] * g[0]])
                forma = lambda s, th, q=rng.integers(99): 1 + 0.035 * np.cos(th * 9 + q) * (1 - s) * (s > 0.05) + 0.02 * np.sin(s * 30 + q)
                V, T, s, th = cuerno(P, [r * 1.05, r * 0.80, r * 0.05], 44, 28, 1.25, forma)
                T = orienta(V, T)
                C = _tono((np.array([0.17, 0.085, 0.045]), np.array([0.46, 0.36, 0.22]), np.array([0.66, 0.60, 0.47])), s * 1.35 - 0.12 + 0.10 * fbm(V, 60, k, 2))
                C = C * (0.80 + 0.35 * fbm(V, 110, k, 2))[:, None]
                L.pon(V, T, Col=np.clip(C, 0.01, 0.9), Rug=0.24 + 0.10 * (1 - s), Hum=0.7, Bri=0.0, P0=V)
                bases.append((P[0] * 0.6 + P[1] * 0.4, r))
            y += (r * 2.0 + 0.0125 + 0.006 * rng.random()) * (1.0 if arr else 1.04)
            k += 1
    return L, bases


def lengua(piel):
    g = np.cos(np.radians(piel.abre)), np.sin(np.radians(piel.abre))
    P = np.array([(0, -0.02, -0.040), (0, -0.25, -0.052), (0, -0.48, -0.050), (0, -0.66, -0.036), (0, -0.78, -0.018), (0, -0.855, 0.004)])
    P = np.column_stack([P[:, 0], P[:, 1] * g[0] - P[:, 2] * g[1], P[:, 1] * g[1] + P[:, 2] * g[0]])

    def f(s, th):
        # th=0 apunta hacia arriba
        su = np.exp(-(np.minimum(th, 2 * np.pi - th) / 0.30) ** 2)
        return (1 - 0.42 * su * (1 - s * 0.5)) * (1 + 0.03 * np.sin(s * 70 + 2 * np.cos(th * 2)))
    V, T, s, th = cuerno(P, [0.075, 0.074, 0.068, 0.056, 0.036, 0.004], 200, 96, 1.0, f)
    # aplastada: más ancha que alta
    c = spline(P, 199)
    i = np.minimum(np.round(s * 199).astype(int), 199)
    _, A, _ = marcos(c)
    w = V - c[i]
    a = (w * A[i]).sum(1)
    V = (V - A[i] * (a * 0.62)[:, None]).astype(F)
    T = orienta(V, T)
    C = np.array([0.30, 0.070, 0.062]) * (0.75 + 0.5 * fbm(V, 26, 3, 3))[:, None]
    C = tinte(C, np.array([0.050, 0.018, 0.024]), 0.65 * suave(s, 0.55, 1.0) + 0.35 * suave(fbm(V, 9, 8, 2), 0, 0.3))
    C = C * (0.10 + 0.90 * suave(s, 0.05, 0.55))[:, None]
    N = normales(V, T)
    V = V + N * (0.0012 * fbm(V, 120, 5, 2))[:, None]
    return Pila().pon(V, T, Col=np.clip(C, 0.003, 0.9), Rug=0.26, Hum=1.0, Bri=0.0, P0=V)


def encia(piel, bases):
    """Abulta la encía alrededor de cada diente."""
    B = np.array([b for b, _ in bases])
    r = np.array([x for _, x in bases])
    d, i = cKDTree(B).query(piel.P0, workers=-1)
    k = np.exp(-((d / (r[i] * 2.0)) ** 2)) * piel.boca
    piel.V = (piel.V + piel.N * (k * 0.007)[:, None]).astype(F)
