"""Dragones: se construyen por cuadro a partir de su etapa, linaje, acción y fase. Escudos de basalto en hexágono, cuernos
anillados de íbice, melena que crece con la edad, garganta encendida y cola con fuego."""
from adulto import *
from tropas import fuego, llama


class Marco:
    """Dibuja sobre una pieza en un sistema propio: origen, giro y escala."""

    def __init__(s, p, o=(0, 0, 0), R=None, e=1.0, **kw):
        s.p, s.o, s.R, s.e, s.kw = p, np.asarray(o, float), np.eye(3) if R is None else np.asarray(R, float), e, kw

    def w(s, q):
        return s.o + (np.asarray(q, float) * s.e) @ s.R.T

    def _k(s, kw):
        o = dict(s.kw)
        o.update(kw)
        if "k" in o:
            o["k"] *= s.e
        mir = o.pop("mir", False)
        return o, mir

    def ell(s, c, r, M=None, **kw):
        o, mir = s._k(kw)
        r = np.asarray(r if np.ndim(r) else (r, r, r), float)
        M = np.eye(3) if M is None else np.asarray(M, float)
        s.p.ell(s.w(c), r * s.e, (s.R @ M).astype(np.float32), **o)
        if mir:
            X = np.diag([-1.0, 1, 1])
            s.p.ell(s.w(np.asarray(c) * [-1, 1, 1]), r * s.e, (s.R @ X @ M @ X).astype(np.float32), **o)

    def cap(s, a, b, ra, rb=None, **kw):
        o, mir = s._k(kw)
        rb = ra if rb is None else rb
        s.p.cap(s.w(a), s.w(b), ra * s.e, rb * s.e, **o)
        if mir:
            m = np.array([-1, 1, 1])
            s.p.cap(s.w(np.asarray(a) * m), s.w(np.asarray(b) * m), ra * s.e, rb * s.e, **o)

    def tube(s, pts, rad, n=16, **kw):
        o, mir = s._k(kw)
        pts = np.asarray(pts, float)
        rad = np.broadcast_to(rad, len(pts)) * s.e
        s.p.tube(s.w(pts), rad, n=n, **o)
        if mir:
            s.p.tube(s.w(pts * [-1, 1, 1]), rad, n=n, **o)

    def cyl(s, a, b, ra, rb=None, r=0.004, **kw):
        o, mir = s._k(kw)
        rb = ra if rb is None else rb
        s.p.cyl(s.w(a), s.w(b), ra * s.e, rb * s.e, r=r * s.e, **o)
        if mir:
            m = np.array([-1, 1, 1])
            s.p.cyl(s.w(np.asarray(a) * m), s.w(np.asarray(b) * m), ra * s.e, rb * s.e, r=r * s.e, **o)


def marco(d, up=(0, 0, 1)):
    """Giro cuyo -y apunta hacia d y cuyo z queda lo más arriba posible."""
    y = -np.asarray(d, float) / np.linalg.norm(d)
    x = np.cross(y, up)
    x /= np.linalg.norm(x)
    return np.stack([x, y, np.cross(x, y)], 1)


LINAJES = {
    "brasa": dict(piel=hexc("#7c1a1a"), piel2=hexc("#2e0d12"), vientre=hexc("#c8873f"), placa=hexc("#3a1a1c"), cuerno=hexc("#c9b48c"), cuerno2=hexc("#3a2620"), melena=hexc("#d9b98a"), melena2=hexc("#8a4a2a"), mem=hexc("#8f2f16"), mem2=hexc("#2e0b10"), ojo=hexc("#ffb21e"), luz=hexc("#ff5a0c")),
    "basalto": dict(piel=hexc("#4a4552"), piel2=hexc("#1c1a22"), vientre=hexc("#8a7a66"), placa=hexc("#24222c"), cuerno=hexc("#6f6a72"), cuerno2=hexc("#1a181e"), melena=hexc("#4d443f"), melena2=hexc("#1f1b1e"), mem=hexc("#7d6a52"), mem2=hexc("#211e27"), ojo=hexc("#ffd23a"), luz=hexc("#ff8a12")),
    "tormenta": dict(piel=hexc("#33457c"), piel2=hexc("#111732"), vientre=hexc("#a9b6d6"), placa=hexc("#1b2348"), cuerno=hexc("#d8dcea"), cuerno2=hexc("#3a4268"), melena=hexc("#e6eaf6"), melena2=hexc("#7f8fc4"), mem=hexc("#5566b4"), mem2=hexc("#10142e"), ojo=hexc("#c8a8ff"), luz=hexc("#9a6cff")),
    "nacar": dict(piel=hexc("#8fa39b"), piel2=hexc("#2b3d3c"), vientre=hexc("#c9c4ae"), placa=hexc("#4e6a64"), cuerno=hexc("#b8a894"), cuerno2=hexc("#5a4a44"), melena=hexc("#33503c"), melena2=hexc("#182a24"), mem=hexc("#5f8a80"), mem2=hexc("#16282a"), ojo=hexc("#a8fff0"), luz=hexc("#35e8c0")),
}
# cabeza, cuello, ala, cuerno, melena, púas, grosor, patas
ETAPAS = {
    1: dict(cab=1.55, cuello=0.50, ala=0.42, cuerno=0.28, melena=0.35, pua=0.45, grueso=0.92, talla=0.45, desg=0.0),
    2: dict(cab=1.12, cuello=0.82, ala=0.82, cuerno=0.62, melena=0.55, pua=0.75, grueso=0.86, talla=0.70, desg=0.0),
    3: dict(cab=1.00, cuello=1.00, ala=1.00, cuerno=1.00, melena=0.85, pua=1.00, grueso=1.00, talla=1.00, desg=0.10),
    4: dict(cab=1.05, cuello=1.08, ala=1.16, cuerno=1.42, melena=1.25, pua=1.35, grueso=1.12, talla=1.25, desg=0.30),
}


def cabeza_dragon(f, O, R, e, C, E, boca=0.35, linaje="brasa", fuegoboca=False, giro=0.0):
    """Cabeza en el sistema local: mira a -y, z arriba."""
    muerta = linaje == "nacar"
    kw = dict(bone="root")

    def tono(P):
        q = (P - O.astype(np.float32)) @ R.astype(np.float32) / e
        c = mixc(liso(C["piel"], len(P)), np.asarray(C["piel2"], np.float32), 0.85 * step(q[:, 2] + 0.05 * fbm(P, 9, 4), 0.02, 0.12))
        return mixc(c, np.asarray(C["vientre"], np.float32), 0.55 * (1 - step(q[:, 2], -0.10, -0.04)))
    p = f.part("cabeza", "hueso" if muerta else "escama", tono, k=0.035, bone="root", h=0.0105 * max(0.7, e))
    m = Marco(p, O, R, e, **kw)
    m.ell((0, 0.03, 0.015), (0.128, 0.175, 0.120))
    m.cap((0, -0.08, 0.012), (0, -0.40, -0.045), 0.100, 0.056, k=0.05)
    m.ell((0, -0.425, -0.030), (0.064, 0.060, 0.044), k=0.03)
    m.ell((0.036, -0.445, 0.000), (0.026, 0.040, 0.022), rot(12, 0, 0), mir=True, k=0.015)
    m.ell((0.092, -0.085, 0.082), (0.036, 0.115, 0.028), rot(-10, 12, 14), mir=True, k=0.018)
    m.ell((0.098, 0.035, -0.045), (0.066, 0.115, 0.075), mir=True, k=0.03)
    m.cap((0.082, -0.06, -0.020), (0.046, -0.36, -0.062), 0.034, 0.022, mir=True, k=0.02)
    m.ell((0.108, -0.118, 0.040), (0.030, 0.050, 0.026), rot(-8, 0, 14), mir=True, op="s", k=0.010)
    m.ell((0.044, -0.482, 0.000), (0.013, 0.020, 0.010), rot(0, 0, 25), mir=True, op="s", k=0.006)
    # crestas de hocico y ceja
    for i in range(5):
        y = -0.36 + i * 0.066
        z = -0.002 + (i * 0.066) * 0.19 + 0.042
        m.cyl((0, y, z), (0, y + 0.012, z + 0.030 + 0.006 * i), 0.026 + 0.003 * i, 0.012, sides=6, k=0.006)
    for i in range(4):
        m.tube([(0.108 + 0.006 * i, -0.055 + i * 0.045, 0.082 - i * 0.012), (0.136 + 0.012 * i, -0.020 + i * 0.050, 0.110 - i * 0.012), (0.158 + 0.012 * i, 0.055 + i * 0.055, 0.130 - i * 0.016)], [0.020, 0.015, 0.002], n=6, mir=True, k=0.008)
    # quijada
    a = boca * 0.62
    Rj = rot(math.degrees(a), 0, 0).astype(float)
    H = V(0, 0.030, -0.070)
    jw = lambda q: H + Rj @ (np.asarray(q, float) - H)
    q = f.part("quijada", "hueso" if muerta else "escama", mixc(C["piel"], C["vientre"], 0.35), k=0.025, bone="root", h=0.0105 * max(0.7, e))
    j = Marco(q, O, R, e, **kw)
    j.cap(jw((0.078, 0.0, -0.075)), jw((0.034, -0.33, -0.100)), 0.040, 0.026, mir=True)
    j.ell(jw((0, -0.35, -0.105)), (0.046, 0.050, 0.026))
    j.ell(jw((0, -0.17, -0.112)), (0.062, 0.18, 0.026))
    for i in range(3):
        y = -0.33 + i * 0.09
        j.tube([jw((0.030 + 0.016 * i, y, -0.120)), jw((0.034 + 0.018 * i, y + 0.02, -0.160)), jw((0.034 + 0.018 * i, y + 0.055, -0.190 + 0.01 * i))], [0.016, 0.011, 0.002], n=5, mir=True, k=0.006)
    b = f.part("boca", "piel", hexc("#5a1a1e") if not muerta else hexc("#1c2f2e"), k=0.01, bone="root", h=0.010 * max(0.7, e))
    g = Marco(b, O, R, e, **kw)
    g.ell(jw((0, -0.14, -0.092)), (0.056, 0.17, 0.016))
    if boca > 0.15:
        g.tube([jw((0, -0.02, -0.080)), jw((0, -0.18, -0.066)), jw((0, -0.33, -0.062 + 0.02 * boca))], [0.030, 0.027, 0.008], n=9, flat=None)
    t = f.part("dientes", "hueso", hexc("#e2d6b8"), k=0, bone="root", h=0.0075 * max(0.7, e), keep=0.8)
    d = Marco(t, O, R, e, **kw)
    for i, (y, L) in enumerate(((-0.445, 0.050), (-0.405, 0.075), (-0.355, 0.040), (-0.305, 0.046), (-0.255, 0.050), (-0.205, 0.040), (-0.155, 0.032))):
        x = 0.036 + (y + 0.445) * 0.165
        z = -0.072 + (y + 0.445) * 0.10
        d.tube([(x, y, z), (x * 1.06, y - 0.006, z - L * 0.6), (x * 1.02, y + 0.006, z - L)], [0.0125, 0.009, 0.0015], n=5, mir=True)
    for i, (y, L) in enumerate(((-0.375, 0.060), (-0.325, 0.036), (-0.275, 0.040), (-0.225, 0.034), (-0.175, 0.028))):
        x = 0.034 + (y + 0.375) * 0.17
        d.tube([jw((x, y, -0.088)), jw((x * 1.08, y - 0.004, -0.088 + L * 0.6)), jw((x * 1.05, y + 0.006, -0.088 + L))], [0.0115, 0.008, 0.0015], n=5, mir=True)
    o = f.part("ojos", "brillo", C["ojo"], k=0, bone="root", h=0.0065 * max(0.7, e), glow=1.7 if not muerta else 2.6, keep=1.4)
    y = Marco(o, O, R, e, **kw)
    y.ell((0.092, -0.118, 0.038), (0.020, 0.030, 0.019), rot(-8, 0, 12), mir=True)
    if not muerta:
        s = f.part("pupila", "ojo", (0.004, 0.003, 0.003), k=0, bone="root", h=0.0055 * max(0.7, e))
        Marco(s, O, R, e, **kw).ell((0.108, -0.125, 0.038), (0.007, 0.0065, 0.017), rot(-8, 0, 12), mir=True)
    # cuernos anillados
    L = E["cuerno"]
    c = f.part("cuernos", "hueso", None, k=0.004, bone="root", h=0.0100 * max(0.7, e))
    O2, R2 = O.astype(np.float32), R.astype(np.float32)
    largo = 0.72 * L

    def tc(P):
        q = (P - O2) @ R2 / e
        t = np.clip((q[:, 1] - 0.08) / max(0.2, largo), 0, 1)
        return mixc(liso(C["cuerno2"], len(P)), np.asarray(C["cuerno"], np.float32), step(t, 0.05, 0.75))
    c.col = tc
    h = Marco(c, O, R, e, **kw)
    if linaje == "basalto":
        path = [(0.070, 0.06, 0.095), (0.135, 0.06 + 0.17 * L, 0.15 + 0.06 * L), (0.215, 0.05 + 0.34 * L, 0.11 + 0.02 * L), (0.255, 0.00 + 0.28 * L, -0.02 - 0.12 * L), (0.245, -0.06 + 0.08 * L, -0.06 - 0.20 * L)]
        rad = [0.062, 0.060, 0.050, 0.034, 0.004]
    elif linaje == "tormenta":
        path = [(0.066, 0.07, 0.100), (0.105, 0.09 + 0.20 * L, 0.18 + 0.12 * L), (0.150, 0.10 + 0.45 * L, 0.20 + 0.20 * L), (0.160, 0.10 + 0.72 * L, 0.18 + 0.36 * L)]
        rad = [0.046, 0.040, 0.030, 0.003]
    elif muerta:
        path = [(0.070, 0.06, 0.100), (0.150, 0.18, 0.30), (0.260, 0.26, 0.50), (0.300, 0.40, 0.74)]
        rad = [0.044, 0.036, 0.028, 0.005]
    else:
        path = [(0.070, 0.07, 0.100), (0.120, 0.08 + 0.18 * L, 0.17 + 0.10 * L), (0.185, 0.09 + 0.42 * L, 0.17 + 0.13 * L), (0.215, 0.10 + 0.62 * L, 0.12 + 0.04 * L), (0.205, 0.10 + 0.74 * L, 0.06 - 0.06 * L)]
        rad = [0.054, 0.052, 0.043, 0.028, 0.003]
    k = 0.75 + 0.25 * min(1.4, L)
    rad = [r * k for r in rad]
    h.tube(path, rad, n=22, mir=True)
    if L > 0.4 and not muerta:
        s = spline(np.column_stack([path, rad]), 20)
        for i in range(1, 15):
            r = s[i, 3] * 1.02
            a0 = s[i, :3] - (s[i + 1, :3] - s[i, :3]) * 0.16
            b0 = s[i, :3] + (s[i + 1, :3] - s[i, :3]) * 0.16
            h.cyl(a0, b0, r * 1.10, r * 1.06, r=0.003, mir=True, k=0.004)
    if linaje == "tormenta" and L > 0.5:
        s = spline(np.column_stack([path, rad]), 20)
        for i, dx, dy, dz in ((7, 0.10, 0.04, 0.16), (12, 0.09, 0.10, 0.15)):
            b0 = s[i, :3]
            h.tube([b0, b0 + V(dx * 0.6, dy * 0.4, dz * 0.6) * L, b0 + V(dx * 0.9, dy, dz * 1.25) * L], [s[i, 3] * 0.72, s[i, 3] * 0.5, 0.002], n=8, mir=True, k=0.01)
    if muerta:
        g2 = np.random.default_rng(5)
        s = spline(np.column_stack([path, rad]), 20)
        for i in range(3, 19, 2):
            b0 = s[i, :3]
            d0 = V(g2.uniform(-0.2, 1.0), g2.uniform(-0.6, 0.6), g2.uniform(0.2, 1.0))
            d0 /= np.linalg.norm(d0)
            LL = g2.uniform(0.10, 0.24)
            h.tube([b0, b0 + d0 * LL * 0.5 + V(0, 0, 0.02), b0 + d0 * LL + V(0, 0, 0.06)], [0.020, 0.014, 0.007], n=6, mir=True, k=0.008)
    # cuernos menores
    for i, (z, l) in enumerate(((0.02, 0.24), (-0.05, 0.19), (-0.105, 0.14))):
        l *= 0.35 + 0.65 * L
        h.tube([(0.118, 0.085, z), (0.165, 0.10 + l * 0.6, z - 0.01), (0.190, 0.10 + l * 1.15, z + 0.01)], [0.026, 0.018, 0.002], n=7, mir=True)
    return m


def melena(f, sp, i0, i1, C, vol, n, seed=1, viento=(0, 1, 0), nombre="melena", quieta=True):
    """Mechones a lo largo del lomo del cuello entre dos tramos de la curva."""
    p = f.part(nombre, "pelo", None, k=0.010, bone="root", h=0.0115)
    g = np.random.default_rng(seed)
    v = np.asarray(viento, float)
    for q in range(n):
        t = i0 + (i1 - i0) * (q + g.random()) / n
        i = min(int(t), len(sp) - 2)
        u = t - i
        c = sp[i] * (1 - u) + sp[i + 1] * u
        T = sp[i + 1, :3] - sp[i, :3]
        T /= np.linalg.norm(T)
        up = V(0, 0, 1) - T * T[2]
        if np.linalg.norm(up) < 0.2:
            up = V(0, 1, 0) - T * T[1]
        up /= np.linalg.norm(up)
        sd = np.cross(T, up)
        a = g.normal() * 0.95
        d = up * math.cos(a) + sd * math.sin(a)
        L = vol * g.uniform(0.75, 1.25) * (0.55 + 0.45 * math.sin(math.pi * min(1, max(0, (t - i0) / (i1 - i0) * 0.8 + 0.2))))
        b = c[:3] + d * c[3] * 0.85
        e1 = b + d * L * 0.30 + (T * 0.35 + v * 0.35) * L
        e2 = b + d * L * 0.34 + (T * 0.75 + v * 0.75) * L - V(0, 0, 0.30 * L)
        e3 = b + d * L * 0.30 + (T * 0.95 + v * 1.15) * L - V(0, 0, (0.72 if quieta else 0.15) * L)
        w = 0.0185 * (0.6 + 0.6 * vol / 0.4)
        p.tube([b, e1, e2, e3], [w, w * 1.05, w * 0.7, w * 0.08], n=10, col=mixc(C["melena"], C["melena2"], g.random() ** 1.5))
    return p


def ala(f, S, Eb, W, tips, B, C, e=1.0, desg=0.0, seed=1, mir=True, hueso=False):
    """Ala membranosa: hombro, codo, muñeca, puntas de cuatro dedos y anclaje al costado."""
    S, Eb, W, F1, F2, F3, F4, B = (np.asarray(x, float) for x in (S, Eb, W, *tips, B))
    g = np.random.default_rng(seed)
    b = f.part("huesos_ala", "escama" if not hueso else "hueso", mixc(C["piel"], C["piel2"], 0.35), k=0.02, bone="root", h=0.0115)
    c1, c2 = np.asarray(C["mem"], np.float32), np.asarray(C["mem2"], np.float32)
    zz = V(0, 0, 1)

    def dedo(a, c, comba):
        L = np.linalg.norm(c - a)
        return lambda t: a * (1 - t)[:, None] + c * t[:, None] + zz * (comba * L * 4 * t * (1 - t))[:, None]

    def quebrada(a, m, c):
        k = np.linalg.norm(m - a) / (np.linalg.norm(m - a) + np.linalg.norm(c - m))
        return lambda t: np.where((t < k)[:, None], a + (m - a) * np.clip(t / k, 0, 1)[:, None], m + (c - m) * np.clip((t - k) / (1 - k), 0, 1)[:, None])
    paneles = [(dedo(W, F1, 0.06), dedo(W, F2, 0.06), 0.20, 0.13, 1), (dedo(W, F2, 0.06), dedo(W, F3, 0.06), 0.22, 0.15, 1), (dedo(W, F3, 0.06), dedo(W, F4, 0.06), 0.22, 0.15, 1),
               (dedo(W, F4, 0.06), dedo(Eb, B, -0.05), 0.24, 0.12, 1), (dedo(Eb, B, -0.05), dedo(S, B, -0.10), 0.0, 0.05, 0), (dedo(S, W, -0.10), quebrada(S, Eb, W), 0.0, 0.03, 0)]
    nu, nv = 26, 17
    u, v = np.linspace(0, 1, nu), np.linspace(0, 1, nv)
    vs, fs, cs = [], [], []
    n0 = 0
    for A, D, hondo, infla, roto in paneles:
        rec = hondo * np.sin(np.pi * v) ** 0.75
        if desg and roto:
            rec = rec + np.interp(v, np.linspace(0, 1, 8), g.uniform(0, 1, 8) ** 2) * desg * 1.4 * np.sin(np.pi * v) ** 0.4
        P = np.zeros((nu, nv, 3))
        for j in range(nv):
            t = u * (1 - min(0.8, rec[j]))
            P[:, j] = A(t) * (1 - v[j]) + D(t) * v[j]
        a0, d0 = A(np.array([1.0]))[0] - A(np.array([0.0]))[0], D(np.array([1.0]))[0] - A(np.array([0.0]))[0]
        n = np.cross(a0, d0)
        n /= np.linalg.norm(n) + 1e-9
        if n @ V(0.1, 1, -0.35) < 0:
            n = -n
        an = np.linalg.norm(A(u) - D(u), axis=1)
        P += n * (infla * an[:, None] * np.sin(np.pi * v)[None] * np.sin(np.pi * np.clip(u * 0.9 + 0.05, 0, 1))[:, None] ** 0.6)[..., None]
        k = 0.25 + 0.75 * u[:, None] ** 0.8 * np.ones((1, nv))
        k *= 0.45 + 0.55 * np.sin(np.pi * v)[None] ** 0.5 if roto else 0.55
        Q = P.reshape(-1, 3).astype(np.float32)
        k = np.clip(k.ravel() * (1 + 0.55 * fbm(Q, 5, seed, 4)), 0, 1.25)
        c = mixc(liso(c2, len(Q)), c1, k)
        for sg in ((1, -1) if mir else (1,)):
            vs.append(Q * np.array([sg, 1, 1], np.float32))
            fs.append(rejilla(nu, nv, n0, sg < 0))
            cs.append(c)
            n0 += len(Q)
    m = f.hoja("membrana", "membrana", np.vstack(vs), np.vstack(fs), np.vstack(cs))

    def hh(a, c, r, n=8, comba=0.05):
        md = (a + c) / 2 + zz * comba * np.linalg.norm(c - a)
        for sg in ((1, -1) if mir else (1,)):
            D = np.array([sg, 1.0, 1.0])
            b.tube([a * D, md * D, c * D], r, n=n)
    hh(S, Eb, [0.115 * e, 0.080 * e, 0.064 * e], comba=0.02)
    hh(Eb, W, [0.066 * e, 0.054 * e, 0.050 * e], comba=0.02)
    for q, r in ((F1, 0.040), (F2, 0.032), (F3, 0.030), (F4, 0.028)):
        hh(W, q, [r * e, r * 0.72 * e, 0.006 * e], 14, 0.06)
    for sg in ((1, -1) if mir else (1,)):
        D = np.array([sg, 1.0, 1.0])
        q = W - Eb
        q /= np.linalg.norm(q)
        b.tube([W * D, (W + q * 0.10 * e + V(0, -0.03, 0.05) * e) * D, (W + q * 0.17 * e + V(0, -0.10, 0.06) * e) * D], [0.036 * e, 0.024 * e, 0.003 * e], n=6, col=C["cuerno"])
    return m


def pata(f, p, u, A, K, T, P, e, C, r=(0.150, 0.075, 0.052), dedos=4, abre=1.0, lados=(1, -1), delante=None):
    """Pata: arranque, rodilla, tobillo y pie, con garras."""
    A, K, T, P = (np.asarray(x, float) for x in (A, K, T, P))
    for sg in lados:
        D = np.array([sg, 1.0, 1.0])
        p.cap(A * D, K * D, r[0] * e, r[1] * e)
        M = (A * 0.62 + K * 0.38) * D
        p.ell(M, (r[0] * 0.82 * e, r[0] * 1.10 * e, np.linalg.norm(A - K) * 0.52), aim((K - A) * D), k=0.05 * e)
        p.cap(K * D, T * D, r[1] * 0.98 * e, r[2] * e, k=0.03 * e)
        p.ell((K * 0.7 + T * 0.3) * D, (r[1] * 1.05 * e, r[1] * 1.2 * e, np.linalg.norm(K - T) * 0.36), aim((T - K) * D), k=0.03 * e)
        p.cap(T * D, P * D, r[2] * e, r[2] * 1.05 * e, k=0.02 * e)
        d = P - T
        d[2] = 0
        fr = V(0, -1, 0) if delante is None else np.asarray(delante, float)
        lat = np.cross(fr, V(0, 0, 1))
        for i in range(dedos):
            a = (i - (dedos - 1) / 2) * 0.42 * abre
            q = fr * math.cos(a) + lat * math.sin(a) * sg
            z = V(0, 0, 1)
            L = 0.17 * e
            p.tube([P * D, (P + q * V(1, 1, 1) * L * 0.55 + z * 0.018 * e) * D if False else P * D + q * L * 0.55 + z * 0.022 * e, P * D + q * L - z * 0.018 * e], [0.046 * e, 0.036 * e, 0.028 * e], n=6, k=0.018 * e)
            u.tube([P * D + q * L * 0.92 - z * 0.010 * e, P * D + q * L * 1.28 + z * 0.004 * e, P * D + q * L * 1.52 - z * 0.044 * e], [0.026 * e, 0.018 * e, 0.002 * e], n=6)
        q = -fr
        u.tube([P * D + V(0, 0, 0.01) * e, P * D + q * 0.075 * e, P * D + q * 0.125 * e - V(0, 0, 0.035) * e], [0.026 * e, 0.018 * e, 0.002 * e], n=5)


def espinas(f, sp, C, esc, i0=0, i1=None, cada=1.0, linaje="brasa"):
    """Placas hexagonales en punta a lo largo del lomo."""
    p = f.part("placas", "roca" if linaje == "basalto" else "hueso", None, k=0.002, bone="root", h=0.0115)
    c1, c2 = C["placa"], mixc(C["placa"], C["vientre"], 0.45)
    i1 = i1 or len(sp) - 1
    t = i0 + 0.5
    n = 0
    while t < i1:
        i = min(int(t), len(sp) - 2)
        u = t - i
        c = sp[i] * (1 - u) + sp[i + 1] * u
        T = sp[i + 1, :3] - sp[i, :3]
        T /= np.linalg.norm(T)
        up = V(0, 0, 1) - T * T[2]
        if np.linalg.norm(up) < 0.25:
            up = V(0, 1, 0) - T * T[1]
        up /= np.linalg.norm(up)
        r = c[3]
        H = (0.10 + r * 0.62) * esc
        w = (0.045 + r * 0.24) * (0.75 + 0.25 * esc)
        d = up + T * 0.55
        d /= np.linalg.norm(d)
        b = c[:3] + up * r * 0.80
        M = np.column_stack([T, d - T * (d @ T), np.cross(T, d - T * (d @ T))])
        M /= np.linalg.norm(M, axis=0)
        sk = 0.55
        pts = [(-w, 0), (w, 0), (w * 1.05 + H * 0.18, H * 0.42), (w * 0.3 + H * sk, H), (-w * 0.55 + H * 0.22, H * 0.52)]
        c0, U = b.astype(np.float32), M[:, 1].astype(np.float32)
        p.slab(pts, c=b, M=M.astype(np.float32), t=0.030 * (0.6 + 0.8 * r / 0.3) * (0.7 + 0.3 * esc), r=0.004, col=lambda P, c0=c0, U=U, H=H: mixc(liso(c1, len(P)), np.asarray(c2, np.float32), step((P - c0) @ U / H, 0.35, 1.0)))
        L = np.linalg.norm(sp[i + 1, :3] - sp[i, :3])
        t += cada * (w * 1.75) / max(L, 1e-4)
        n += 1
    return p


def panza(sp, paso=0.60):
    """Devuelve una función: (máscara de vientre, posición dentro del escudo 0..1) para cada punto."""
    c, r = sp[:, :3].astype(np.float32), sp[:, 3].astype(np.float32)
    T = np.gradient(sp[:, :3], axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    up = np.array([0, 0, 1.0]) - T * T[:, 2:3]
    fl = np.linalg.norm(up, axis=1) < 0.25
    up[fl] = (np.array([0, 1.0, 0]) - T * T[:, 1:2])[fl]
    up /= np.linalg.norm(up, axis=1, keepdims=True)
    ds = np.r_[0, np.linalg.norm(np.diff(sp[:, :3], axis=0), axis=1)]
    s = np.cumsum(ds / (r * paso * 0.55 + 0.022)).astype(np.float32)
    T, up = T.astype(np.float32), up.astype(np.float32)

    def fn(P):
        m, fr = np.zeros(len(P), np.float32), np.zeros(len(P), np.float32)
        for a in range(0, len(P), 40000):
            Q = P[a:a + 40000]
            D = ((Q[:, None] - c[None]) ** 2).sum(2)
            i = D.argmin(1)
            q = Q - c[i]
            d = np.sqrt(D[np.arange(len(Q)), i]) + 1e-6
            along = (q * T[i]).sum(1)
            q = q - T[i] * along[:, None]
            cs = -(q * up[i]).sum(1) / (np.linalg.norm(q, axis=1) + 1e-6)
            m[a:a + 40000] = step(cs, 0.42, 0.62) * (1 - step(d / r[i], 1.22, 1.45))
            g = np.interp(i + along / np.maximum(1e-4, ds[np.minimum(i + 1, len(ds) - 1)]), np.arange(len(s)), s)
            fr[a:a + 40000] = np.mod(g + 0.10 * np.abs(q[:, 0]) / r[i], 1)
        return m, fr
    return fn


def curva(pts, n=44):
    return spline(np.asarray(pts, float), n)


def dragona(linaje="brasa", etapa=3, accion="posa", fase=0.0, boca=None):
    """accion: posa (echada en guardia, para retratos y nido) o vuela."""
    C, E = LINAJES[linaje], ETAPAS[etapa]
    f = Fig(f"{linaje}{etapa}{accion}")
    muerta = linaje == "nacar"
    f.frio = muerta
    w = 2 * math.pi * fase
    g, cu, A = E["grueso"], E["cuello"], E["ala"]
    s1, c1 = math.sin(w), math.cos(w)
    vuela = accion == "vuela"
    if not vuela:
        br = 0.012 * s1
        cola = [(0.0, 0.66, 1.12, 0.265 * g), (0.05, 1.10, 0.86, 0.185 * g), (0.30, 1.52, 0.46, 0.120 * g), (0.78, 1.72, 0.20, 0.078), (1.30, 1.48, 0.13 + 0.02 * s1, 0.050), (1.62, 1.00 + 0.05 * s1, 0.18 + 0.05 * c1, 0.032), (1.66, 0.60 + 0.08 * s1, 0.34 + 0.06 * c1, 0.016)]
        hy, hz = -0.50 - 0.42 * cu, 1.34 + 1.12 * cu
        cuello = [(0.0, -0.36, 1.30 + br, 0.350 * g), (0.0, -0.36 - 0.38 * cu, 1.32 + 0.30 * cu + br, 0.235 * g), (0.02, -0.36 - 0.50 * cu, 1.34 + 0.68 * cu, 0.165), (0.0, -0.36 - 0.36 * cu, 1.34 + 0.98 * cu + 0.015 * c1, 0.135), (0.0, hy, hz + 0.02 * c1, 0.118)]
        O = V(-0.02, hy - 0.14 * E["cab"], hz + 0.045 * E["cab"] + 0.02 * c1)
        R = marco(V(-0.20, -1.0, -0.30), (0, 0, 1))
    else:
        up = 0.05 * s1
        cola = [(0.0, 0.62, 1.10 + up, 0.235 * g), (0.0, 1.10, 1.08 + 0.03 * math.sin(w - 0.7), 0.165 * g), (0.0, 1.70, 1.02 + 0.07 * math.sin(w - 1.4), 0.110 * g), (0.0, 2.30, 0.98 + 0.12 * math.sin(w - 2.1), 0.068), (0.0, 2.85, 1.00 + 0.17 * math.sin(w - 2.8), 0.040), (0.0, 3.30, 1.06 + 0.22 * math.sin(w - 3.4), 0.018)]
        cuello = [(0.0, -0.36, 1.20 + up, 0.330 * g), (0.0, -0.36 - 0.42 * cu, 1.24 + up, 0.225 * g), (0.0, -0.36 - 0.80 * cu, 1.33 + up * 1.1, 0.160), (0.0, -0.36 - 1.16 * cu, 1.40 + up * 1.2, 0.130), (0.0, -0.36 - 1.42 * cu, 1.42 + up * 1.3, 0.115)]
        O = V(0, -0.36 - 1.42 * cu - 0.15 * E["cab"], 1.43 + up * 1.4)
        R = marco(V(0, -1.0, -0.22), (0, 0, 1))
    if boca is None:
        boca = 0.35 if not vuela else 0.25
    sc, sn = curva(cola, 40), curva(cuello, 34)
    zt = 1.20 if not vuela else 1.14 + 0.05 * s1

    tor = curva([[0, -0.36, zt + 0.10, 0.375 * g], [0, -0.05, zt + 0.02, 0.340 * g], [0, 0.25, zt - 0.01, 0.315 * g], [0, 0.62, zt - 0.04, 0.285 * g]], 14)
    eje = np.vstack([sn[::-1][:-1], tor[1:-1], sc[1:]])
    pz = panza(eje)

    def tono(P):
        c = mixc(liso(C["piel"], len(P)), np.asarray(C["piel2"], np.float32), 0.75 * step(fbm(P, 5.5, 3), -0.05, 0.35))
        c = c * (0.80 + 0.45 * step(noise(P, 19, 5), -0.2, 0.5))[:, None]
        m, fr = pz(P)
        w = np.asarray(C["vientre"], np.float32) * (0.35 + 0.75 * step(fr, 0.02, 0.45) * (1 - 0.55 * step(fr, 0.86, 1.0)))[:, None]
        return c * (1 - m[:, None]) + w * m[:, None]
    p = f.part("cuerpo", "escama" if not muerta else "piel", tono, k=0.10, bone="root", h=0.0145)
    p.tube(sc[:, :3], sc[:, 3], n=34)
    p.tube(sn[:, :3], sn[:, 3], n=28)
    p.ell((0, -0.34, zt + 0.10), (0.350 * g, 0.36, 0.385 * g))
    p.ell((0, 0.12, zt + 0.0), (0.300 * g, 0.44, 0.320 * g))
    p.ell((0, 0.56, zt - 0.03), (0.290 * g, 0.30, 0.300 * g))
    p.ell((0.235 * g, -0.30, zt + 0.26), (0.150, 0.24, 0.170), rot(0, 24, 0), mir=True, k=0.08)
    if muerta:
        # costillar abierto
        p.ell((0.30, 0.02, zt - 0.02), (0.150, 0.33, 0.215), op="s", mir=True, k=0.02)
        n = f.part("hueco", "tela", NEGRO, k=0, bone="root", keep=0.4)
        n.ell((0, 0.02, zt), (0.20, 0.36, 0.22))
        hs = f.part("costillas", "hueso", mixc(HUESO, C["piel"], 0.25), k=0.01, bone="root", h=0.0115)
        for i in range(7):
            y = -0.27 + i * 0.095
            r = 0.315 * g * (1 - 0.05 * i)
            hs.tube([(0.05, y - 0.02, zt + 0.30), (r * 0.80, y, zt + 0.22), (r * 1.02, y + 0.02, zt - 0.02), (r * 0.60, y + 0.05, zt - 0.27)], [0.026, 0.030, 0.026, 0.012], n=12, mir=True)
    u = f.part("garras", "hueso", mixc(C["cuerno2"], (0, 0, 0), 0.3), k=0.004, bone="root", h=0.0095)
    if not vuela:
        pata(f, p, u, (0.225 * g, -0.40, 1.16), (0.345 * g, -0.20, 0.70), (0.330 * g, -0.42, 0.26), (0.335 * g, -0.50, 0.075), 1.0, C, r=(0.150, 0.088, 0.062))
        pata(f, p, u, (0.215 * g, 0.58, 1.05), (0.400 * g, 0.26, 0.64), (0.365 * g, 0.72, 0.30), (0.375 * g, 0.55, 0.075), 1.05, C, r=(0.195, 0.105, 0.064))
    else:
        pata(f, p, u, (0.215 * g, -0.42, 1.04), (0.300 * g, -0.12, 0.84), (0.290 * g, -0.36, 0.70), (0.290 * g, -0.42, 0.60), 0.9, C, r=(0.125, 0.076, 0.054), abre=0.6, delante=V(0, 0.35, -0.94))
        pata(f, p, u, (0.205 * g, 0.58, 0.98), (0.320 * g, 0.62, 0.68), (0.290 * g, 1.08, 0.70), (0.290 * g, 1.24, 0.66), 0.95, C, r=(0.165, 0.092, 0.056), abre=0.6, delante=V(0, 0.80, -0.60))
    p.rough(0.0075, 13, 9, 3)
    p.disp(lambda P: (lambda q: q[0] * (step(q[1], 0.0, 0.75) - 0.65))(pz(P)), 0.022)
    esc = 0.7 + 0.3 * E["pua"]
    lomo = np.vstack([sn[::-1][2:], curva([[0, -0.36, zt + 0.12, 0.360 * g], [0, 0.05, zt + 0.02, 0.318 * g], [0, 0.60, zt - 0.02, 0.285 * g]], 14)[1:-1], sc[1:]])
    espinas(f, lomo, C, E["pua"], 3 if etapa > 1 else 6, len(lomo) - 5, 1.0, linaje)
    # alas
    e = 0.72 + 0.28 * A
    if not vuela:
        k = 0.03 * s1
        S = V(0.26 * g, -0.22, zt + 0.36)
        Eb = S + V(0.52, 0.50, 0.42 + k) * A
        W = Eb + V(0.36, -0.62, 0.74 + k) * A
        T = [W + V(0.62, 0.62, 0.92 + k) * A, W + V(1.10, 0.92, 0.18 + k) * A, W + V(1.02, 1.16, -0.62) * A, W + V(0.42, 1.30, -1.12) * A]
        B = V(0.20 * g, 0.66, zt + 0.16)
    else:
        a1 = 0.62 * math.cos(w) + 0.12
        a2 = a1 + 0.62 * math.cos(w - 1.05) - 0.10
        a3 = a2 + 0.42 * math.cos(w - 1.8)
        fold = 0.88 + 0.12 * math.cos(w + 0.6) if math.sin(w) > 0 else 1.0
        S = V(0.24 * g, -0.22, zt + 0.28)

        def pl(x, y):
            x, y = x * A * fold, y * A
            x1, x2 = 1.05 * A, 1.95 * A
            q = V(0, y, 0)
            a = min(x, x1)
            q += V(math.cos(a1), 0, math.sin(a1)) * a
            if x > x1:
                a = min(x, x2) - x1
                q += V(math.cos(a2), 0, math.sin(a2)) * a
            if x > x2:
                q += V(math.cos(a3), 0, math.sin(a3)) * (x - x2)
            return S + q
        Eb, W = pl(0.66, 0.20), pl(1.18, -0.26)
        T = [pl(2.70, 0.02), pl(2.52, 0.86), pl(1.98, 1.40), pl(1.28, 1.52)]
        B = V(0.18 * g, 0.72, zt + 0.10)
    ala(f, S, Eb, W, T, B, C, e, max(E["desg"], 0.55 if muerta else 0), seed=etapa, hueso=muerta)
    cabeza_dragon(f, O, R, E["cab"], C, E, boca, linaje)
    # melena
    vol = 0.30 * E["melena"]
    n = int(62 + 78 * E["melena"])
    if linaje == "tormenta":
        vol *= 1.35
    if linaje == "basalto":
        vol *= 0.62
    melena(f, np.vstack([sn[::-1]]), 0, 27, C, vol, n, 3, viento=(0.25 * (0 if vuela else 1), 0.75, 0.10), quieta=not vuela)
    # garganta encendida
    if not muerta:
        gl = f.part("garganta", "brillo", C["luz"], k=0.0, bone="root", h=0.0100, glow=1.5)
        for i in range(4, 22, 3):
            c = sn[i]
            Tt = sn[i + 1, :3] - sn[i, :3]
            Tt /= np.linalg.norm(Tt)
            M = marco(-Tt, V(0, 0, 1) if abs(Tt[2]) < 0.9 else V(0, 1, 0))
            for sg in (1, -1):
                n_ = M[:, 0] * sg * 0.94 + M[:, 2] * -0.34
                b = c[:3] + n_ * c[3] * 0.965
                gl.tube([b - Tt * 0.050 + M[:, 2] * 0.030, b, b + Tt * 0.055 - M[:, 2] * 0.028], [0.004, 0.013 * (0.6 + c[3]), 0.004], n=6)
    # punta de cola encendida
    tip, dirc = sc[-1, :3], sc[-1, :3] - sc[-4, :3]
    dirc /= np.linalg.norm(dirc)
    if not muerta:
        q = f.part("maza", "roca" if linaje == "basalto" else "hueso", C["placa"], k=0.004, bone="root", h=0.0100)
        for k in range(6):
            a = k * math.pi / 3
            M = marco(-dirc, V(0, 0, 1) if abs(dirc[2]) < 0.9 else V(0, 1, 0))
            o = M[:, 0] * math.cos(a) + M[:, 2] * math.sin(a)
            q.tube([tip - dirc * 0.10, tip + o * 0.060 * esc + dirc * 0.02, tip + o * 0.050 * esc + dirc * 0.17 * esc], [0.024, 0.021, 0.003], n=8)
        L = (0.20 + 0.16 * E["pua"])
        col = np.asarray(C["luz"], np.float32)
        c0 = tip.astype(np.float32)
        dd = dirc if vuela else (dirc * 0.35 + V(0, 0, 1))
        dd = dd / np.linalg.norm(dd)
        ff = f.part("fuego", "brillo", (lambda P: mixc(liso(mixc(C["luz"], (1, 0.85, 0.5), 0.55), len(P)), col, step((P - c0) @ dd.astype(np.float32) / L, 0.05, 0.6))), k=0.02, bone="root", h=0.0100, glow=1.35)
        llama(ff, tip + dirc * 0.03, 0.060 * (0.7 + 0.3 * E["pua"]), L * (1 + 0.10 * s1), "root", 6, seed=3 + int(fase * 8) % 3, d=dd)
    f.poses["retrato"] = None
    f.face = (O + R @ V(0, -0.14, 0.0) * E["cab"], 0.95 * E["cab"], -40)
    f.boca = O + R @ V(0, -0.46, -0.06) * E["cab"]
    f.talla = E["talla"]
    return f


def huevo(linaje="brasa"):
    C = LINAJES[linaje]
    f = Fig("huevo")

    def col(P):
        z = P[:, 2] - 0.62
        c = mixc(liso(C["piel2"], len(P)), np.asarray(C["piel"], np.float32), step(z, -0.35, 0.40))
        return c
    p = f.part("huevo", "escama", col, k=0.0, bone="root", h=0.0100)
    p.rev([(0, 0.0), (0.17, 0.035), (0.315, 0.16), (0.375, 0.36), (0.340, 0.60), (0.235, 0.82), (0.12, 0.93), (0, 0.965)], c=(0, 0, 0.12), r=0.01)
    s = f.part("escudos", "roca", None, k=0.003, bone="root", h=0.0095)
    prof = lambda t: (0.392 * math.sin(math.pi * t) ** 0.78 * (1 - 0.22 * (t - 0.42)), 0.125 + 0.965 * t)
    for i in range(9):
        t = 0.09 + i * 0.098
        r, z = prof(t)
        r2, z2 = prof(t + 0.02)
        n = max(5, int(r * 2 * math.pi / 0.150))
        for j in range(n):
            a = (j + 0.5 * (i % 2)) / n * 2 * math.pi
            nn = V((z2 - z) * math.cos(a), (z2 - z) * math.sin(a), -(r2 - r))
            nn /= np.linalg.norm(nn)
            c = V(r * math.cos(a), r * math.sin(a), z)
            k = (i * 7 + j * 3) % 5 / 5
            s.cyl(c - nn * 0.02, c + nn * 0.022, 0.082, 0.064, r=0.006, sides=6, col=mixc(C["placa"], C["piel"], 0.25 + 0.5 * k))
    b = f.part("grietas", "brillo", C["luz"], k=0, bone="root", h=0.0095, glow=1.5)
    b.rev([(0, 0.02), (0.17, 0.05), (0.318, 0.17), (0.381, 0.36), (0.347, 0.60), (0.242, 0.82), (0.12, 0.93), (0, 0.968)], c=(0, 0, 0.12), r=0.012)
    f.parts.remove(p)
    q = f.part("nido", "roca", hexc("#3a3642"), k=0.004, bone="root", h=0.0130)
    g = np.random.default_rng(4)
    for i in range(17):
        a = i / 17 * 2 * math.pi
        r = 0.50 + 0.05 * (i % 2)
        H = g.uniform(0.16, 0.34)
        q.cyl((r * math.cos(a), r * math.sin(a), 0.0), (r * 1.06 * math.cos(a), r * 1.06 * math.sin(a), H), 0.115, 0.108, r=0.010, sides=6, turn=g.random())
    q.cyl((0, 0, 0), (0, 0, 0.10), 0.48, 0.48, r=0.01)
    e = f.part("brasas", "brillo", lambda P: mixc(liso(hexc("#3a0d06"), len(P)), np.asarray(hexc("#ff5a0c"), np.float32), step(fbm(P, 14, 2), -0.05, 0.25)), k=0.02, bone="root", h=0.0110, glow=1.1)
    for i in range(30):
        a, r = g.random() * 6.28, 0.18 + 0.24 * g.random() ** 0.5
        e.ell((r * math.cos(a), r * math.sin(a), 0.12), (0.055, 0.050, 0.040))
    e.rough(0.012, 18, 3)
    f.poses["retrato"] = None
    f.face = None
    return f


def brasa3():
    return dragona("brasa", 3)


def brasa4():
    return dragona("brasa", 4)


def brasa1():
    return dragona("brasa", 1)


def tormenta3():
    return dragona("tormenta", 3)


def basalto4():
    return dragona("basalto", 4)


def nacar():
    return dragona("nacar", 4)


def vuelo():
    return dragona("brasa", 3, "vuela", 0.15)
