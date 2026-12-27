"""La dragona completa: cuerpo, patas, cola y alas en reposo, y las posturas que la mueven.

Mismos ejes y misma unidad que draco.py: el origen es la bisagra de la mandíbula y la cabeza mide 1.
"""
import draco
from draco import hexc, pinta
from fino import *

# eje del cuerpo: (y, z, radio). De la nuca a la punta de la cola.
EJE = np.array([
    (-0.02, 0.05, .205), (0.22, 0.05, .218), (0.50, -0.05, .235), (0.76, -0.30, .270), (0.92, -0.66, .320), (0.98, -1.06, .385), (1.10, -1.45, .470), (1.36, -1.78, .585),
    (1.80, -2.02, .72), (2.45, -2.13, .78), (3.15, -2.08, .69), (3.75, -2.00, .57), (4.25, -2.00, .54),
    (4.85, -2.12, .45), (5.65, -2.35, .355), (6.65, -2.62, .268), (7.75, -2.84, .185), (8.85, -2.94, .118), (9.90, -2.92, .062), (10.50, -2.88, .026)])
SUELO = -4.18
PATAS = dict(
    d=np.array([(0.56, 1.82, -2.15), (0.95, 2.32, -2.96), (0.88, 1.80, -3.68), (0.90, 1.56, -4.02), (0.91, 1.20, -4.08)]),
    t=np.array([(0.42, 4.05, -2.05), (0.96, 3.44, -2.90), (0.86, 4.42, -3.50), (0.88, 4.12, -4.01), (0.90, 3.72, -4.08)]))


def eje(n=900):
    """Eje muestreado: posición, radio, largo acumulado, tangente y arriba."""
    Q = spline(EJE, n)
    P = np.column_stack([np.zeros(len(Q)), Q[:, 0], Q[:, 1]])
    T = norm(np.gradient(P, axis=0))
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    return P, Q[:, 2], L, T, np.cross([1.0, 0, 0], T)


def arco(V):
    """Largo del espinazo que le toca a cada punto. Cabeza y cuerpo lo comparten para que la unión no se abra."""
    P, _, L, T, _ = eje()
    i = cKDTree(P).query(V, workers=-1)[1]
    return (L[i] + ((V - P[i]) * T[i]).sum(1)).astype(F)


def dedos(tipo):
    """Curvas de los dedos: lista de (puntos, radios) y de garras (base, dirección, largo)."""
    c = PATAS[tipo][3]
    out, gar = [], []
    abre = (-36, -11, 14, 42) if tipo == "d" else (-32, -5, 24)
    for k, a in enumerate(abre):
        r = np.radians(a)
        l = (0.44, 0.56, 0.56, 0.42)[k] if tipo == "d" else (0.52, 0.66, 0.55)[k]
        d = np.array([np.sin(r), -np.cos(r), 0])
        b = c + d * 0.08
        out.append(([b + [0, 0, 0.03], b + d * l * 0.40 + [0, 0, 0.115], b + d * l * 0.78 + [0, 0, 0.055], b + d * l + [0, 0, 0.022]], [0.108, 0.094, 0.080, 0.064]))
        gar.append((b + d * (l - 0.03) + [0, 0, 0.045], d, 0.30))
    d = np.array([-0.35, 0.94, 0])  # espolón
    b = c + d * 0.06
    out.append(([b + [0, 0, 0.06], b + d * 0.16 + [0, 0, 0.075], b + d * 0.26 + [0, 0, 0.032]], [0.080, 0.066, 0.052]))
    gar.append((b + d * 0.24 + [0, 0, 0.044], d, 0.21))
    return out, gar


def volumen(h=0.024, corte=0.40):
    """Cuello, tronco, patas y cola."""
    P, R, L, T, U = eje()
    ys = [0.12]
    while ys[-1] < 10.62:
        ys.append(ys[-1] + h * (0.75 if ys[-1] < 1.2 else 1.0 if ys[-1] < 5 else 1.0 + 0.10 * (ys[-1] - 5)))
    G = Vol(None, None, h, [np.arange(-1.62, 1.62 + h, h * 0.95), np.array(ys), np.arange(-4.28, 0.44, h * 0.95)])
    i = np.linspace(0, len(P) - 1, 90).astype(int)
    G.tubo(P[i], R[i], 0.02, n=130, el=((1, 0, 0), 0.90))
    lat = np.array([1.0, 0, 0])
    en = lambda a: np.searchsorted(L, a)
    # cuello: lomos, músculo lateral y garganta
    a = np.linspace(0.66, 3.1, 10)
    k = np.array([en(q) for q in a])
    f = np.linspace(0, 1, len(a))
    g = suave(a, 0.62, 1.35)  # en la unión con la cabeza el cuello es liso, igual que del otro lado
    G.tubo(P[k] + lat * R[k, None] * 0.42 + U[k] * R[k, None] * 0.50, R[k] * (0.28 + 0.32 * g), 0.06, n=40, espejo=True)
    G.tubo(P[k] + lat * R[k, None] * (0.70 - 0.20 * f)[:, None] + U[k] * R[k, None] * (0.02 - 0.50 * f)[:, None], R[k] * (0.14 + 0.23 * g), 0.08, n=40, espejo=True)
    G.tubo(P[k] - U[k] * R[k, None] * 0.62, R[k] * (0.30 + 0.20 * g), 0.06, n=40)
    # pecho, costillar, vientre y lomo
    G.elip((0, 1.44, -2.36), (0.46, 0.46, 0.62), gira((1, 0, 0), 22), 0.24)
    G.elip((0, 2.30, -2.22), (0.76, 0.98, 0.82), k=0.16)
    G.tubo([(0.28, 1.35, -1.44), (0.35, 2.15, -1.52), (0.32, 3.05, -1.52), (0.27, 4.0, -1.56), (0.19, 5.0, -1.88)], [0.26, 0.31, 0.29, 0.26, 0.17], 0.14, n=40, espejo=True)
    # raíz del ala y pectoral
    G.elip((0.48, 2.02, -1.52), (0.34, 0.46, 0.30), k=0.16, espejo=True)
    G.tubo([(0.52, 2.22, -1.55), (0.76, 1.98, -1.92), (0.66, 1.60, -2.42), (0.26, 1.42, -2.72)], [0.20, 0.30, 0.27, 0.16], 0.16, n=30, espejo=True)
    G.tubo([(0.56, 2.35, -1.58), (0.78, 2.78, -1.90), (0.68, 3.25, -2.28)], [0.19, 0.20, 0.10], 0.16, n=26, espejo=True)
    # patas delanteras
    S, E, W, B, D = PATAS["d"]
    G.elip((0.66, 1.80, -2.22), (0.31, 0.44, 0.58), gira((1, 0, 0), -20), 0.14, espejo=True)
    G.tubo([S, S * 0.45 + E * 0.55 + [0.03, 0.05, 0], E], [0.33, 0.29, 0.200], 0.10, espejo=True)
    G.elip(S * 0.35 + E * 0.65 + [0.02, 0.17, 0.02], (0.17, 0.22, 0.38), gira((1, 0, 0), 28), 0.09, espejo=True)
    G.tubo([E + [0, 0.02, 0.03], E * 0.70 + W * 0.30 + [0.03, 0.01, 0], E * 0.3 + W * 0.7, W], [0.200, 0.242, 0.170, 0.130], 0.06, espejo=True)
    G.elip(E + [0.0, 0.10, 0.0], (0.120, 0.14, 0.15), k=0.07, espejo=True)
    G.tubo([W + [0, 0.02, 0.05], W, B + [0, 0.02, 0.03]], [0.140, 0.156, 0.148], 0.06, espejo=True)
    G.elip(B + [0, -0.07, 0.03], (0.215, 0.25, 0.110), k=0.06, espejo=True)
    # patas traseras
    S, E, W, B, D = PATAS["t"]
    G.elip((0.60, 3.86, -2.22), (0.36, 0.58, 0.72), gira((1, 0, 0), 34), 0.16, espejo=True)
    G.elip((0.50, 4.34, -2.14), (0.29, 0.50, 0.46), gira((1, 0, 0), -10), 0.15, espejo=True)
    G.tubo([S, S * 0.45 + E * 0.55 + [0.06, 0, 0], E], [0.40, 0.38, 0.240], 0.12, espejo=True)
    G.elip(E + [0.01, -0.06, 0.02], (0.150, 0.150, 0.18), k=0.07, espejo=True)
    G.tubo([E, E * 0.66 + W * 0.34 + [0.02, 0.06, -0.02], E * 0.25 + W * 0.75, W], [0.235, 0.265, 0.155, 0.125], 0.07, espejo=True)
    G.elip(W + [0, 0.07, 0.03], (0.105, 0.13, 0.14), k=0.06, espejo=True)
    G.tubo([W, W * 0.5 + B * 0.5, B + [0, 0.02, 0.05]], [0.136, 0.146, 0.158], 0.06, espejo=True)
    G.elip(B + [0, -0.09, 0.03], (0.225, 0.26, 0.112), k=0.06, espejo=True)
    for t in ("d", "t"):
        for q, r in dedos(t)[0]:
            G.tubo(q, r, 0.045, n=14, espejo=True)
            if len(q) == 4:
                for p in q[1:3]:
                    G.elip(np.asarray(p) + [0, 0, 0.016], 0.096, k=0.035, espejo=True)
    return G


# ---------------------------------------------------------------- piel del cuerpo
class Tronco(draco.Piel):
    """Cuello, tronco, patas y cola con sus escamas. Comparte relieve y pintura con la cabeza."""

    def __init__(s, h=0.024, escala=1.0, seed=8, sub=1):
        s.seed, s.abre = seed, 0
        s.V, s.T = volumen(h).malla(sub)
        s.P0 = s.V.copy()
        s.N = normales(s.V, s.T)
        s.zonas()
        s.pliegues()
        s.siembra(escala)
        s.relieve()

    def zonas(s):
        V, n = s.V, len(s.V)
        z = np.zeros(n, F)
        s.boca = s.labio = s.parp = s.hueco = s.nariz = s.ceja = z
        s.dojo = s.dnar = np.full(n, 9.0, F)
        s.sup = np.zeros(n, bool)
        s.cue = np.ones(n, F)
        P, R, L, T, U = eje()
        d, i = cKDTree(P).query(V, workers=-1)
        w = V - P[i]
        s.arc = (L[i] + (w * T[i]).sum(1)).astype(F)
        s.ang = np.degrees(np.arctan2(np.abs(w[:, 0]), -(w * U[i]).sum(1))).astype(F)
        rs = d / (R[i] * 1.06)
        s.flujo0 = T[i].copy()
        # patas: cadena más cercana y posición en ella (0 hombro, 1 codo, 2 muñeca, 3 pie, 4 dedo)
        A = np.column_stack([np.abs(V[:, 0]), V[:, 1:]])
        mejor = np.full(n, 9.0, F)
        s.cad = np.zeros(n, F)
        s.cual = np.zeros(n, np.int8)
        for q, (t, rad) in enumerate((("d", (0.36, 0.215, 0.145, 0.19, 0.12)), ("t", (0.46, 0.25, 0.14, 0.20, 0.12)))):
            J = PATAS[t]
            c = np.linspace(0, 4, 161)
            k = np.minimum(c.astype(int), 3)
            C = J[k] + (J[k + 1] - J[k]) * (c - k)[:, None]
            rr = np.interp(c, np.arange(5), rad)
            dl, j = cKDTree(C).query(A, workers=-1)
            rl = dl / rr[j]
            m = rl < mejor
            mejor[m] = rl[m]
            s.cad[m] = c[j[m]]
            s.cual[m] = q
            Tq = norm(np.gradient(C, axis=0))[j]
            Tq[:, 0] *= np.sign(V[:, 0])
            s.flujo0[m] = np.where((rs - rl > 0.1)[m][:, None], Tq[m], s.flujo0[m])
        s.pata = suave(rs - mejor, -0.22, 0.34)
        s.pata = np.maximum(s.pata, suave(s.cad, 0.85, 1.25) * ((mejor < 2.2) | (rs > 1.7))).astype(F)
        dentro = suave(-np.sign(V[:, 0]) * s.N[:, 0], -0.1, 0.8)
        s.lomo_pata = (0.40 + 0.42 * suave(s.cad, 0.6, 2.6) - 0.36 * dentro * (1 - suave(s.cad, 1.8, 2.6))).astype(F)
        lat = 45 + 5 * noise(V, 3, 5)
        s.vent = (suave(s.ang, lat + 4, lat - 4) * (1 - suave(s.pata, 0.15, 0.6)) * suave(s.arc, 10.8, 10.2)).astype(F)
        s.dors = (suave(s.ang, 112, 150) * (1 - s.pata)).astype(F)

    def pliegues(s):
        V, h = s.V, np.zeros(len(s.V), F)
        for k in range(9):  # costillas
            y = 2.05 + 0.20 * k
            h += trazo(V, [(0.55, y, -1.62), (0.80, y - 0.02, -2.02), (0.72, y - 0.16, -2.44), (0.42, y - 0.30, -2.76)], 0.050, 0.020 * (1 - 0.05 * k))
        for k in range(4):  # codo y rodilla
            for t, c in (("d", (0.06, -0.16, 0.10)), ("t", (0.05, 0.16, 0.06))):
                E_ = PATAS[t][1] + np.array(c) * (0.7 + 0.45 * k)
                h += trazo(V, [E_ + [-0.20, 0, 0.02], E_ + [0.0, c[1] * 0.25, 0], E_ + [0.20, 0, 0.02]], 0.022, 0.016)
        for k in range(5):  # axila e ingle
            h += trazo(V, [(0.72 + 0.03 * k, 2.36 + 0.085 * k, -2.18 - 0.03 * k), (0.80, 2.32 + 0.085 * k, -2.46), (0.66, 2.20 + 0.10 * k, -2.74)], 0.026, 0.018)
            h += trazo(V, [(0.74, 3.30 - 0.07 * k, -1.78 - 0.05 * k), (0.80, 3.20 - 0.08 * k, -2.10), (0.66, 3.12 - 0.09 * k, -2.42)], 0.026, 0.016)
        P, R, L, T, U = eje()
        for k in range(8):  # base del cuello
            i = np.searchsorted(L, 1.05 + 0.20 * k)
            q = np.radians(np.linspace(48, 118, 7))
            r = R[i] * 1.12
            C = P[i] + np.sin(q)[:, None] * np.array([1, 0, 0]) * r - np.cos(q)[:, None] * U[i] * r + T[i] * (0.10 * np.cos(q * 1.6))[:, None]
            h += trazo(V, C, 0.026, 0.017)
        h += 0.016 * fbm(V, 2.2, 3, 3)
        s.V = (V + s.N * h[:, None]).astype(F)
        s.N = norm(suma_vec(s.V, s.T, normales(s.V, s.T), 3))
        s.pl = h * 0.25

    def siembra(s, escala):
        tor = suave(s.arc, 1.6, 3.2) * suave(s.arc, 6.6, 5.0)
        r = 0.0265 + 0.008 * suave(s.ang, 90, 160) + 0.016 * tor + 0.008 * tor * suave(s.ang, 100, 150) + 0.010 * suave(s.arc, 5, 6) * suave(s.arc, 9.5, 6.0)
        rp = np.interp(s.cad, [0, 1, 2, 3, 4], [0.040, 0.034, 0.026, 0.021, 0.019])
        s.r = ((r + (rp - r) * s.pata) * escala).astype(F)
        A = np.maximum(areas(s.V, s.T) * (1 - s.vent * 0.98), 1e-12)
        s.S, s.R = semillas(s.V, A, s.r, seed=s.seed)
        i = cKDTree(s.V).query(s.S)[1]
        Ns, f = s.N[i], s.flujo0[i]
        Fs = norm(f - Ns * (f * Ns).sum(1)[:, None])
        rng = np.random.default_rng(s.seed + 9)
        s.azar = rng.random(len(i)).astype(F)
        s.azar2 = rng.normal(size=len(i)).astype(F)
        s.id, s.u, s.v, s.e, s.q = escamas(s.V, s.S, s.R, Ns, Fs, 1.16, warp=0.12, seed=s.seed)


# ---------------------------------------------------------------- huesos y postura
def transporta(P, k, X):
    """Marcos sin torsión a lo largo de P desde la muestra k, donde el lateral es X."""
    T = norm(np.gradient(P, axis=0))
    A = np.zeros_like(P)
    A[k] = norm(X - T[k] * (X @ T[k]))
    for rango, d in ((range(k + 1, len(P)), -1), (range(k - 1, -1, -1), 1)):
        for i in rango:
            x = A[i + d] - T[i] * (A[i + d] @ T[i])
            A[i] = norm(x)
    return np.stack([A, T, np.cross(A, T)], axis=2)  # columnas: lateral, a lo largo, arriba


def alinea(a, b):
    """Giro mínimo que lleva la dirección a a la b."""
    a, b = norm(np.asarray(a, float)), norm(np.asarray(b, float))
    v = np.cross(a, b)
    c = float(a @ b)
    if c < -0.9999:
        return gira([1, 0, 0], 180)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


# Proporciones por etapa. largo y grueso: factores (cabeza, cuello, tronco, cola).
ETAPAS = {
    1: dict(largo=(1.66, 0.62, 0.78, 0.60), grueso=(1.66, 1.06, 0.94, 0.82), pata=0.80, ala=0.50, cuernos=0.30, puas=0.35, nino=1.0),
    2: dict(largo=(1.28, 0.92, 0.94, 0.90), grueso=(1.28, 0.92, 0.88, 0.84), pata=0.92, ala=0.84, cuernos=0.66, puas=0.80, nino=0.35),
    3: dict(largo=(1.13, 1.0, 1.0, 1.0), grueso=(1.13, 1.0, 1.0, 1.0), pata=1.0, ala=1.0, cuernos=1.0, puas=1.25, nino=0.0),
    4: dict(largo=(1.08, 1.12, 1.04, 1.10), grueso=(1.08, 1.12, 1.10, 1.12), pata=1.05, ala=1.12, cuernos=1.26, puas=1.65, nino=0.0),
    5: dict(largo=(1.06, 1.30, 1.06, 1.25), grueso=(1.06, 1.05, 1.06, 1.05), pata=1.0, ala=1.20, cuernos=1.35, puas=1.8, nino=0.0),
}


def _factor(v, a):
    c, n, t, q = v
    x = c + (n - c) * suave(a, 0.22, 0.80)
    x = x + (t - x) * suave(a, 1.5, 2.7)
    return x + (q - x) * suave(a, 5.0, 6.4)


class Postura:
    """Mueve la malla de reposo sin deformar las escamas.

    curva: [(a, cabeceo, giro)] en grados a lo largo del espinazo; a es el largo desde la nuca y la dirección va hacia la
    cola. patas: direcciones de brazo, antebrazo, palma y dedo por pata ('d+', 'd-', 't+', 't-'; + es la derecha).
    """

    TOR = 3.6  # largo donde el tronco manda

    def __init__(s, curva=None, patas=None, etapa=3, alto=0.0, ladeo=0.0):
        s.E = ETAPAS[etapa]
        s.P, s.R, s.L, T, _ = eje()
        s.k = np.searchsorted(s.L, s.TOR)
        s.F0 = transporta(s.P, s.k, np.array([1.0, 0, 0]))
        s.g = _factor(s.E["grueso"], s.L)
        dl = np.diff(s.L, prepend=0) * _factor(s.E["largo"], s.L)
        if curva is None:
            D = T
        else:
            c = np.asarray(curva, float)
            f = PchipInterpolator(c[:, 0], c[:, 1:], extrapolate=False)
            q = np.radians(f(np.clip(s.L, c[0, 0], c[-1, 0])))
            D = np.column_stack([np.sin(q[:, 1]) * np.cos(q[:, 0]), np.cos(q[:, 1]) * np.cos(q[:, 0]), np.sin(q[:, 0])])
        Q = np.cumsum(D * dl[:, None], axis=0)
        base = s.P[s.k] * [1, 1, 0] + [0, 0, SUELO + (s.P[s.k][2] - SUELO) * s.E["pata"] + alto]
        s.Q = Q - Q[s.k] + base
        X = gira(D[s.k], ladeo) @ np.array([1.0, 0, 0])
        s.F1 = transporta(s.Q, s.k, X)
        s.patas = patas or {}

    def tronco(s, V, a):
        """Lleva puntos según el espinazo en el largo a."""
        x = np.clip(np.interp(a, s.L, np.arange(len(s.L))), 0, len(s.L) - 1.001)
        i = x.astype(int)
        f = (x - i)[:, None]
        P = s.P[i] * (1 - f) + s.P[i + 1] * f
        Q = s.Q[i] * (1 - f) + s.Q[i + 1] * f
        l = np.einsum("nij,ni->nj", s.F0[i], V - P) * (s.g[i][:, None] * (1 - f) + s.g[i + 1][:, None] * f)
        return Q + np.einsum("nij,nj->ni", s.F1[i], l)

    def mueve(s, V, piel, ix=None):
        """V: puntos a mover. ix: vértice de la piel que los gobierna (None: cada uno el suyo)."""
        V = np.asarray(V, float)
        a = piel.arc if ix is None else piel.arc[ix]
        out = s.tronco(V, a)
        pata = getattr(piel, "pata", None)
        if pata is None:
            return out.astype(F)
        base = piel.P0 if ix is None else piel.P0[ix]
        m, cad, cual = (x if ix is None else x[ix] for x in (pata, piel.cad, piel.cual))
        for q, t in enumerate(("d", "t")):
            for sg, l in ((1, "+"), (-1, "-")):
                ok = np.flatnonzero((cual == q) & (m > 0.001) & (base[:, 0] * sg > 0))
                if not len(ok):
                    continue
                J = PATAS[t] * [sg, 1, 1]
                k0 = cKDTree(s.P).query(J[0])[1]
                S1 = s.tronco(J[:1], s.L[[k0]])[0]
                if t + l in s.patas:
                    dirs = [np.asarray(d, float) * [sg, 1, 1] for d in s.patas[t + l]]
                else:
                    dirs = [J[k + 1] - J[k] for k in range(4)]
                D1 = [S1]
                for k, d in enumerate(dirs):
                    D1.append(D1[-1] + norm(d) * np.linalg.norm(J[k + 1] - J[k]) * s.E["pata"])
                giros = [alinea(J[k + 1] - J[k], D1[k + 1] - D1[k]) * s.E["pata"] for k in range(4)]
                c = cad[ok]
                acc = np.zeros((len(ok), 3))
                for k in range(4):
                    w = suave(c, k - 0.24, k + 0.24) if k else np.ones(len(ok), F)
                    w = w * (1 - suave(c, k + 1 - 0.24, k + 1 + 0.24) if k < 3 else 1)
                    acc += w[:, None] * (D1[k] + (V[ok] - J[k]) @ giros[k].T)
                mm = m[ok][:, None]
                out[ok] = out[ok] * (1 - mm) + acc * mm
        return out.astype(F)


def infantil(V, e):
    """Convierte la cabeza adulta en la de una cría: hocico corto, ojo grande y frente alta. e: 0 adulta, 1 cría."""
    if e <= 0:
        return np.asarray(V, F)
    P = np.array(V, float)
    y = P[:, 1]
    P[:, 1] = np.where(y < -0.42, -0.42 + (y + 0.42) * (1 - 0.46 * e), y)
    k = suave(y, -0.35, -0.95)
    nuca = suave(y, 0.30, -0.02)
    P[:, 0] *= 1 + 0.10 * e * k
    P[:, 2] = np.where(P[:, 2] > 0.08, 0.08 + (P[:, 2] - 0.08) * (1 + 0.20 * e * (1 - k) * nuca), P[:, 2])
    c = np.array(draco.OJO, float)
    c[2] = 0.08 + (c[2] - 0.08) * (1 + 0.20 * e)
    for sg in (1, -1):
        w = P - c * [sg, 1, 1]
        P = P + w * (0.56 * e * np.exp(-((np.linalg.norm(w, axis=1) / 0.120) ** 2)))[:, None]
    return P.astype(F)


# posturas: (largo, cabeceo, giro)
def erguida(giro=0.0, baja=0.0):
    """De pie, cuello en S y mirada al frente. giro: hacia dónde voltea la cabeza."""
    g = giro
    return [(0.0, 4 - baja, g), (0.30, -12 - baja, g * 0.92), (0.75, -48, g * 0.72), (1.25, -72, g * 0.45), (1.9, -58, g * 0.20), (2.6, -28, g * 0.05), (3.6, 2, 0), (4.8, -3, 0), (6.0, -15, 6), (7.8, -13, 20), (9.4, -3, 34), (11.6, 10, 40)]


def volando(sube=0.0, giro=0.0, onda=0.0, cola=0.0):
    """Cuello estirado al frente y cola suelta."""
    return [(0.0, 6 + sube, giro), (0.35, 0 + sube, giro * 0.9), (0.9, -10 + sube, giro * 0.6), (1.6, -20 + sube * 0.6, giro * 0.3), (2.4, -14, 0), (3.6, 0, 0), (5.0, 1 + onda, cola * 0.3), (7.0, -3 - onda, cola * 0.8), (9.0, 1 + onda * 1.4, cola), (11.6, 6 + onda * 2, cola * 0.7)]


def echada(giro=0.0):
    """Echada en el nido, cuello en alto y cola enroscada."""
    g = giro
    return [(0.0, 8, g), (0.30, -8, g * 0.92), (0.75, -46, g * 0.70), (1.25, -72, g * 0.40), (1.9, -58, g * 0.16), (2.6, -24, 0), (3.6, 3, 0), (4.8, 1, 8), (5.8, -5, 34), (7.0, -4, 78), (8.4, 0, 122), (9.8, 2, 158), (11.6, 3, 186)]


PATAS_ECHADA = {
    "d": [(0.34, 0.62, -0.72), (0.02, -0.99, -0.03), (0, -0.98, -0.12), (0.03, -0.98, -0.12)],
    "t": [(0.55, -0.82, 0.02), (0.02, 0.78, -0.60), (0, -0.96, -0.24), (0.04, -0.98, -0.12)],
}


def aleteo(t):
    """Un ciclo de vuelo, t de 0 a 1. Devuelve (alas, altura del cuerpo, onda de la cola)."""
    w = 2 * np.pi * t
    baja = np.sin(w)
    q = alas_vuelo(10 + 34 * baja, -4 + 12 * np.sin(w - 0.7), -8 + 26 * np.sin(w - 1.15), 0.08 + 0.42 * np.clip(-np.cos(w - 0.35), 0, 1) ** 1.4, -10 - 22 * np.sin(w - 0.6), 6 - 9 * np.cos(w), 5)
    return q, -0.22 * np.sin(w - 0.25), 2.2 * np.sin(w - 1.2)


PATAS_VUELO = {
    "d": [(0.12, 0.78, -0.62), (0.05, -0.80, -0.45), (0, 0.62, -0.78), (0, 0.85, -0.52)],
    "t": [(0.22, 0.62, -0.74), (0.02, 0.98, 0.06), (0, 0.94, -0.30), (0, 0.98, -0.15)],
}


# ---------------------------------------------------------------- púas del lomo y garras
def cresta(pal, desde=0.30, hasta=10.9, seed=60, fina=1.0, esc=1.0):
    """Púas del espinazo, de la nuca a la cola, con su punto de anclaje. Devuelve (Pila, ancla)."""
    c = [np.array(hexc(x), F) for x in pal["cuerno"]]
    P, R, La, T, U = eje()
    L, anc = Pila(), []
    alto = curva([(0.2, 0.105), (0.8, 0.17), (1.8, 0.30), (3.0, 0.34), (4.6, 0.30), (6.5, 0.24), (8.5, 0.16), (10.0, 0.10), (11.0, 0.07)])
    lomo = curva([(0.2, 1.00), (1.4, 1.02), (2.2, 1.04), (3.2, 1.03), (4.6, 1.03), (5.6, 1.0), (11, 0.98)])

    def pon(pts, rad, i, n, el, k, nv=40):
        n0 = L.n
        draco.pieza_cuerno(L, pts, rad, c, n, 0.05, seed + k, int(70 * fina), int(nv * fina), el=el, espejo=False, rug=0.46)
        anc.append(np.tile(P[i] + U[i] * R[i], (L.n - n0, 1)))
    x, k = desde, 0
    while x < hasta:
        i = min(np.searchsorted(La, x), len(P) - 1)
        l = float(alto(x)) * esc
        b = P[i] + U[i] * (R[i] * float(lomo(x)))
        pon([b - U[i] * (0.05 + l * 0.12), b + U[i] * l * 0.50 + T[i] * l * 0.24, b + U[i] * l * 0.84 + T[i] * l * 0.98], [l * 0.30 + 0.004, l * 0.185, 0.0012], i, 6, 0.44, k)
        if x < 9.2:
            for sg in (1, -1):
                b2 = P[i] + U[i] * (R[i] * 0.90) + np.array([sg * R[i] * 0.46, 0, 0]) + T[i] * l * 0.45
                d = norm(U[i] * 0.60 + np.array([sg * 0.50, 0, 0]) + T[i] * 0.72)
                l2 = l * 0.46
                pon([b2 - d * (0.05 + l2 * 0.1), b2 + d * l2 * 0.5, b2 + d * l2 + T[i] * l2 * 0.28], [l2 * 0.28 + 0.003, l2 * 0.18, 0.001], i, 5, 1.0, k + 100, 26)
        x += float(alto(x)) * (0.45 + 0.42 * min(esc, 1.3)) + 0.012
        k += 1
    for j, a in enumerate((10.35, 10.75, 11.1)):  # maza de púas en la punta
        i = min(np.searchsorted(La, a), len(P) - 1)
        for sg in (1, -1):
            d = norm(np.array([sg * 0.80, 0, 0]) + T[i] * 0.85 + U[i] * 0.22)
            l = (0.52 - 0.06 * j) * (0.4 + 0.6 * esc)
            pon([P[i] - d * 0.02, P[i] + d * l * 0.5 + U[i] * 0.03, P[i] + d * l + T[i] * l * 0.35], [0.052, 0.036, 0.0015], i, 6, 0.8, k + 200 + j, 32)
    return L, np.vstack(anc)


def garras(pal, seed=300):
    c = [np.array(hexc(x), F) for x in pal["cuerno"]]
    L, anc = Pila(), []
    neg = [c[0] * 0.9, c[1] * 0.8, c[1] * 1.7]
    for t in ("d", "t"):
        for k, (b, d, l) in enumerate(dedos(t)[1]):
            for sg in (1, -1):
                m = np.array([sg, 1, 1])
                n0 = L.n
                P = np.array([b - d * 0.03, b + d * l * 0.42 + [0, 0, 0.055], b + d * l * 0.80 + [0, 0, 0.012], b + d * l + [0, 0, -0.055]]) * m
                draco.pieza_cuerno(L, P, [0.058, 0.050, 0.028, 0.002], neg, 5, 0.035, seed + k, 70, 36, el=0.78, espejo=False, rug=0.30)
                anc.append(np.tile((b + d * 0.0) * m, (L.n - n0, 1)))
    return L, np.vstack(anc)


# ---------------------------------------------------------------- alas
HOMBRO = np.array([0.50, 2.08, -1.42])
FLANCO = np.array([(0.50, 2.08, -1.42), (0.66, 2.75, -1.60), (0.66, 3.35, -1.72), (0.52, 3.95, -1.78)])
PLANO = dict(codo=(1.80, 2.72), muneca=(3.55, 1.45), dedos=(((3.55, 1.45), (5.9, 1.10), (8.45, 2.30)), ((3.55, 1.45), (5.55, 2.35), (7.70, 4.55)), ((3.55, 1.45), (4.75, 3.20), (5.95, 6.15)), ((3.55, 1.45), (3.80, 3.40), (3.75, 6.30))))
PLIEGUE = dict(codo=(1.50, 3.05), muneca=(2.75, 1.55), dedos=(((2.75, 1.55), (4.8, 2.2), (6.3, 4.6)), ((2.75, 1.55), (4.3, 3.1), (5.3, 5.8)), ((2.75, 1.55), (3.7, 3.5), (4.2, 6.5)), ((2.75, 1.55), (3.0, 3.6), (2.9, 6.4))))


def alas_vuelo(hombro=0.0, codo=0.0, muneca=0.0, pliega=0.0, riza=0.0, cabeceo=0.0, barre=0.0):
    """Ala abierta doblada a lo ancho. Ángulos en grados; positivo sube."""
    m = lambda a, b: np.asarray(a, float) * (1 - pliega) + np.asarray(b, float) * pliega
    E, W = m(PLANO["codo"], PLIEGUE["codo"]), m(PLANO["muneca"], PLIEGUE["muneca"])
    x = np.linspace(HOMBRO[0], 9.5, 500)
    th = np.radians(hombro + codo * suave(x, E[0] - 0.7, E[0] + 0.7) + muneca * suave(x, W[0] - 0.8, W[0] + 0.8) + riza * np.clip((x - W[0]) / 4.5, 0, 1.3) ** 1.3)
    X = HOMBRO[0] + np.r_[0, np.cumsum(np.cos(th[1:]) * np.diff(x))]
    Z = np.r_[0, np.cumsum(np.sin(th[1:]) * np.diff(x))]

    def sube(p):
        p = np.asarray(p, float)
        u, v = p[..., 0], p[..., 1] + np.radians(barre) * (p[..., 0] - HOMBRO[0])
        return np.stack([np.interp(u, x, X), v, HOMBRO[2] + np.interp(u, x, Z) + (HOMBRO[1] - v) * np.tan(np.radians(cabeceo)) * np.clip((u - 0.5) / 2, 0, 1)], -1)
    ded = [sube(spline(m(a, b), 40)) for a, b in zip(PLANO["dedos"], PLIEGUE["dedos"])]
    return dict(brazo=np.array([HOMBRO, *sube(np.array([E, W]))]), dedos=ded, comba=0.16 + 0.10 * np.clip(-hombro / 40, -1, 1))


def alas_alto(abre=1.0):
    """Alas levantadas, a medio abrir."""
    E, W = np.array([1.45, 2.95, -0.42]), np.array([2.35, 1.95, 1.35])
    D = [((3.7, 2.05, 3.05), (5.05, 3.45, 4.55)), ((3.85, 2.95, 2.55), (5.65, 4.85, 2.95)), ((3.45, 3.60, 1.55), (4.95, 6.05, 0.85)), ((2.75, 3.70, 0.60), (3.35, 6.25, -1.05))]
    return dict(brazo=np.array([HOMBRO, E, W]), dedos=[spline([W, a, b], 40) for a, b in D], comba=0.20)


def alas_plegadas():
    E, W = np.array([1.02, 3.15, -0.95]), np.array([1.16, 1.55, -0.18])
    D = [((1.42, 3.4, -0.18), (1.22, 6.35, -1.30)), ((1.46, 3.3, -0.52), (1.20, 5.95, -1.72)), ((1.42, 3.1, -0.92), (1.14, 5.35, -2.12)), ((1.28, 2.8, -1.30), (1.02, 4.55, -2.42))]
    return dict(brazo=np.array([HOMBRO, E, W]), dedos=[spline([W, a, b], 40) for a, b in D], comba=0.10)


class Ala:
    """Huesos y membranas. La textura se calcula una vez y cada postura solo mueve la rejilla."""

    def __init__(s, pal, seed=4, na=64, nt=120, nu=300, nv=64, rota=0.0):
        s.na, s.nt, s.nu, s.nv = na, nt, nu, nv
        c = {k: np.array(hexc(v), F) for k, v in pal.items() if isinstance(v, str)}
        # brazo: escamas sobre un cilindro recto
        s.rb = curva([(0, 0.29), (0.10, 0.275), (0.28, 0.200), (0.385, 0.172), (0.42, 0.185), (0.55, 0.195), (0.75, 0.140), (0.94, 0.112), (1.0, 0.125)])
        q = np.linspace(0, 1, 9)
        V, T, ss, th = cuerno(np.column_stack([q * 0, q * 3.55, q * 0]), s.rb(q), nu, nv)
        N, A = normales(V, T), areas(V, T)
        r = (0.036 - 0.012 * ss).astype(F)
        S, R = semillas(V, np.maximum(A, 1e-12), r, seed=seed)
        i = cKDTree(V).query(S)[1]
        Fs = norm(np.array([0, 1.0, 0]) - N[i] * N[i][:, 1:2])
        rng = np.random.default_rng(seed)
        az, az2 = rng.random(len(S)), rng.normal(size=len(S))
        ide, u, v, e, g = escamas(V, S, R, N[i], Fs, 1.15, 0.12, seed)
        pl = suave(e, 0.02, 0.27)
        s.hb = (pl * R[ide] * (0.30 + 0.35 * np.clip(0.5 + 0.5 * u, 0, 1.2) + 0.20 * np.exp(-(v / 0.2) ** 2))).astype(F)
        lomo = 0.62 + 0.30 * np.cos(th) + 0.25 * fbm(V, 2.2, 5, 3)
        C = c["flanco"] + (c["lomo"] - c["flanco"]) * suave(lomo, 0.35, 0.9)[:, None]
        C = tinte(C, c["vivo"], 0.5 * suave(fbm(V, 3.1, 9, 3), 0.05, 0.4))
        C = C * np.clip(1 + 0.28 * az2[ide], 0.45, 1.9)[:, None] * (0.62 + 0.62 * suave(e, 0.08, 0.75))[:, None]
        C = tinte(C, c["junta"], (1 - pl) * 0.9)
        s.cb = dict(Col=np.clip(C, 0.002, 0.9).astype(F), Rug=(0.42 + 0.2 * (1 - pl)).astype(F), Hum=np.zeros(len(V), F), Bri=np.zeros(len(V), F), P0=V)
        # dedos
        s.rd = curva([(0, 0.115), (0.05, 0.095), (0.30, 0.062), (0.335, 0.072), (0.37, 0.058), (0.64, 0.040), (0.67, 0.048), (0.70, 0.036), (1.0, 0.010)])
        V, T, ss, th = cuerno(np.column_stack([q * 0, q * 4.6, q * 0]), s.rd(q), 200, 26)
        P = V * [6, 1, 6]
        s.hd = (0.0055 * fbm(P, 3.0, 7, 3) + 0.0035 * np.sin(V[:, 1] * 95 + 3 * noise(P, 1.2, 3)) * suave(ss, 0.9, 0.2)).astype(F)
        C = c["lomo"] * 1.15 + (c["flanco"] - c["lomo"]) * (0.45 + 0.5 * fbm(P, 1.5, 17, 3))[:, None]
        C = C * (0.80 + 0.7 * suave(s.hd, -0.004, 0.006))[:, None]
        s.cd = dict(Col=np.clip(C, 0.002, 0.9).astype(F), Rug=0.46, Hum=0.0, Bri=0.0, P0=V)
        # membranas: venas, manchas y borde gastado, en coordenadas de la rejilla
        s.a, s.t = np.meshgrid(np.linspace(0, 1, na), np.linspace(0, 1, nt), indexing="ij")
        s.mem = []
        for k in range(5):
            a, t = s.a.ravel(), s.t.ravel()
            P = np.column_stack([a * 2.2 + 7 * k, t * 4.6, np.zeros(a.size)]).astype(F)
            W_ = P + 0.30 * np.column_stack([noise(P, 1.1, 3), noise(P, 1.1, 8), a * 0])
            ve = np.zeros(a.size, F)
            for f_, an, w_ in ((1.5, 0.050, 1.0), (3.3, 0.060, 0.6), (7.0, 0.075, 0.35)):
                ve = np.maximum(ve, w_ * np.exp(-(noise(W_ * [1.5, 0.62, 1], f_, 20 + k) / an) ** 2))
            ve = ve * suave(t, 1.0, 0.55) ** 0.5
            man = fbm(P, 0.8, 31, 4)
            C = c["flanco"] * 1.05 + (c["vivo"] * 0.62 - c["flanco"] * 1.05) * suave(t + 0.5 * man, 0.25, 0.95)[:, None]
            C = tinte(C, c["lomo"] * 1.3, 0.55 * suave(man, 0.08, 0.40))
            C = tinte(C, c["lomo"] * 0.9, 0.80 * ve)
            bor = np.maximum(np.exp(-(np.minimum(a, 1 - a) / 0.045) ** 2), suave(t, 0.965, 1.0))
            C = tinte(C, c["lomo"], 0.75 * bor)
            C = C * (0.86 + 0.5 * fbm(P, 9, 41, 3))[:, None]
            s.mem.append(dict(Col=np.clip(C, 0.002, 0.9).astype(F), Rug=(0.62 + 0.2 * fbm(P, 5, 51, 2)).astype(F), Hum=np.zeros(a.size, F), Bri=np.zeros(a.size, F), P0=P, Gro=np.clip(bor + 0.8 * ve + 0.45 * suave(t, 0.35, 0.0), 0, 1).astype(F)))
        # agujeros de las alas viejas
        s.vivo = [None] * 5
        if rota:
            for k in range(5):
                a, t = s.a.ravel(), s.t.ravel()
                P = np.column_stack([a * 2.4 + 11 * k, t * 4.2, np.zeros(a.size)]).astype(F)
                s.vivo[k] = (fbm(P, 1.7, 91, 3) - 0.30 * (np.minimum(a, 1 - a) < 0.06)) < 0.30 - 0.24 * rota * suave(t, 0.25, 0.95)
        rg = np.random.default_rng(seed + 1)
        s.roto = [np.clip(rg.normal(size=na), 0, 9) for _ in range(5)]
        s.arru = [fbm(np.column_stack([s.a.ravel() * 9 + 3 * k, s.t.ravel() * 1.6, np.zeros(s.a.size)]).astype(F), 1.6, 61 + k, 3).reshape(na, nt) for k in range(5)]

    def tubo(s, pts, rad, alt, nu, nv):
        """Tubo con el relieve ya calculado; el lado 0 mira hacia arriba."""
        P = spline(pts, nu - 1)
        T = norm(np.gradient(P, axis=0))
        up = np.array([0.0, 0, 1])
        A = norm(up - T * (T @ up)[:, None] + 1e-6)
        B = np.cross(T, A)
        th = np.linspace(0, 2 * np.pi, nv, endpoint=False)
        R = rad(np.linspace(0, 1, nu))[:, None] + alt[:-1].reshape(nu, nv)
        V = P[:, None] + A[:, None] * (np.cos(th) * R)[..., None] + B[:, None] * (np.sin(th) * R)[..., None]
        return np.vstack([V.reshape(-1, 3), P[-1:]]).astype(F)

    def arma(s, pose):
        """Geometría del ala derecha en reposo del tronco: (piel, membranas, garra)."""
        S, E, W = pose["brazo"]
        c = S * 0.5 + E * 0.5
        d = norm(E - S)
        eje_ = [S - d * 0.22, S, c + [0, 0.05, 0.02], E, E * 0.5 + W * 0.5 + [0, 0.05, 0], W]
        q = np.linspace(0, 1, 9)
        piel = Pila()
        Vb = s.tubo(eje_, s.rb, s.hb, s.nu, s.nv)
        Tb = cuerno(np.column_stack([q * 0, q, q * 0]), q * 0 + 0.1, s.nu, s.nv)[1]
        piel.pon(Vb, orienta_tubo(Vb, Tb, s.nu, s.nv), **s.cb)
        Td = cuerno(np.column_stack([q * 0, q, q * 0]), q * 0 + 0.1, 200, 26)[1]
        for k, f in enumerate(pose["dedos"]):
            esc = (1.0, 0.95, 0.9, 0.85)[k]
            Vd = s.tubo(f, lambda x, e=esc: s.rd(x) * e, s.hd, 200, 26)
            piel.pon(Vd, orienta_tubo(Vd, Td, 200, 26), **s.cd)
        mem = Pila()
        cam = lambda P: np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]

        def en(P, x):
            L = cam(P) / cam(P)[-1]
            return np.stack([np.interp(x, L, P[:, j]) for j in range(3)], -1)
        brazo = spline(np.array([W, E * 0.5 + W * 0.5 + [0, 0.05, 0], E, c + [0, 0.05, 0.02], S]), 60)
        lados = np.vstack([brazo[:-1], spline(FLANCO * [0.93, 1, 1], 40)])
        pares = [(pose["dedos"][0], pose["dedos"][1], 0.17, 1.0), (pose["dedos"][1], pose["dedos"][2], 0.20, 1.0), (pose["dedos"][2], pose["dedos"][3], 0.20, 1.0), (pose["dedos"][3], lados, 0.22, 1.1)]
        ti = np.arange(s.na * s.nt).reshape(s.na, s.nt)
        Tm = np.vstack([np.column_stack([ti[:-1, :-1].ravel(), ti[1:, :-1].ravel(), ti[1:, 1:].ravel()]), np.column_stack([ti[:-1, :-1].ravel(), ti[1:, 1:].ravel(), ti[:-1, 1:].ravel()])])
        arr = np.array([0.0, 0, 1])
        for k, (A, B, rec, cb) in enumerate(pares):
            a, t = s.a, s.t
            tm = 1 - rec * (4 * a * (1 - a)) ** 0.75 - 0.022 * s.roto[k][:, None] * (np.minimum(a, 1 - a) > 0.05)
            x = t * tm
            Pa, Pb = en(A, x), en(B, x)
            P = Pa * (1 - a)[..., None] + Pb * a[..., None]
            gu, gv = np.gradient(P, axis=0), np.gradient(P, axis=1)
            n = norm(np.cross(gu, gv))
            n = n * np.sign((n @ arr).mean() + 1e-9)
            an = np.linalg.norm(Pb - Pa, axis=-1)
            f = 4 * a * (1 - a)
            P = P + n * (pose["comba"] * cb * f * np.clip(an, 0, 1.6) * 0.62 + 0.050 * s.arru[k] * f ** 0.5 * np.clip(an, 0, 1.2))[..., None]
            mem.pon(P.reshape(-1, 3), Tm if s.vivo[k] is None else Tm[s.vivo[k][Tm].all(1)], **s.mem[k])
        # membrana delantera, entre hombro, codo y muñeca
        A = spline(np.array([S + [0.05, -0.12, 0.02], S * 0.55 + W * 0.45 + [0, 0.10, -0.02], W]), 40)
        B = spline(np.array([S, c + [0, 0.05, 0.02], E, E * 0.5 + W * 0.5 + [0, 0.05, 0], W]), 60)
        P = en(A, s.t) * (1 - s.a)[..., None] + en(B, s.t) * s.a[..., None]
        P[..., 2] += 0.05 * 4 * s.a * (1 - s.a)
        mem.pon(P.reshape(-1, 3), Tm, **s.mem[4])
        f1 = pose["dedos"][0]
        d = norm(norm(W - E) * 0.9 - norm(f1[8] - f1[0]) * 0.1 + np.array([0, -0.35, 0.35]))
        return piel, mem, (W, d)


def orienta_tubo(V, T, nu, nv):
    a, b, c = V[T[0]]
    n = np.cross(b - a, c - a)
    return T if n @ (a - V[:nv].mean(0)) > 0 else T[:, ::-1]
