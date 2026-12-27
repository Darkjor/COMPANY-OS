"""Cuerpo adulto y piezas de armadura medieval. Caras siempre en sombra: yelmo, capucha o visera."""
import math
import numpy as np
from sdf import Fig, aim, fbm, hexc, ik, mixc, noise, rejilla, rot, spline, step

GRANA = hexc("#8f1f22")
GRANA2 = hexc("#5d1319")
ORO = hexc("#c08a35")
ACERO = hexc("#9ea1aa")
ACERO2 = hexc("#6a6d78")
HIERRO = hexc("#565863")
CUERO = hexc("#5f3a22")
CUERO2 = hexc("#35211a")
LINO = hexc("#b7a98c")
LANA = hexc("#8f8069")
MADERA = hexc("#74502f")
NEGRO = hexc("#0b090c")
PARDO = hexc("#4c3b2d")
BRASA = hexc("#ff6a14")
HUESO = hexc("#cbbd9b")
PIEL = hexc("#b07a58")
FR = np.column_stack([(1, 0, 0), (0, 0, 1), (0, -1, 0)]).astype(np.float32)
SA = np.column_stack([(0, -1, 0), (0, 0, 1), (-1, 0, 0)]).astype(np.float32)
V = lambda *a: np.array(a, float)


def J(f, b):
    """Posición de un hueso en las coordenadas en que se está esculpiendo."""
    return f.bones[b][1] - (f.off if f.off is not None else 0)


def banda(z, a, b, w=0.007):
    """1 dentro de la franja, con bordes suaves."""
    return step(z, a - w, a + w) * (1 - step(z, b - w, b + w))


def liso(c, n):
    return np.tile(np.asarray(c, np.float32), (n, 1))


def franjas(base, lista, eje=2, sombra=None):
    """Tela con franjas: (desde, hasta, color). sombra=(color, z claro, z oscuro) la degrada."""
    def c(P):
        out = liso(base, len(P))
        if sombra:
            out = mixc(out, np.asarray(sombra[0], np.float32), step(P[:, 2], sombra[1], sombra[2]) if sombra[1] < sombra[2] else 1 - step(P[:, 2], sombra[2], sombra[1]))
        for a, b, k in lista:
            out = mixc(out, np.asarray(k, np.float32), banda(P[:, eje], a, b))
        return out
    return c


def hexagono(u, v):
    """Distancia hexagonal desde el centro (1 = apotema)."""
    a, b = np.abs(u), np.abs(v)
    return np.maximum(b, a * 0.8660254 + b * 0.5)


def mano(p, f, lado, puno=True, eje=(0, 0, 1), esc=0.80):
    """Mano en h.<lado>. Cerrada, rodea un mango paralelo a eje que pasa por agarre()."""
    b = "h." + lado
    s = 1 if lado == "L" else -1
    H = J(f, b)
    g = agarre(f, lado)
    kw = dict(bone=b, k=0.012)
    p.ell(H + V(0.004 * s, -0.012, -0.010) * esc, (0.040 * esc, 0.050 * esc, 0.058 * esc), **kw)
    M = aim(eje, up=(0, 1, 0.01))
    w = M[:, 2]
    out = np.asarray(g, float) - (H + V(0, -0.005, 0))
    out -= w * (out @ w)
    out /= np.linalg.norm(out) + 1e-9
    side = np.cross(w, out)
    if side[0] * s < 0:
        side = -side
    if puno:
        R = 0.046 * esc
        for i, h in enumerate((0.050, 0.017, -0.017, -0.048)):
            r = (0.0205 if i < 3 else 0.018) * esc
            pts = []
            for t in (-10, 45, 100, 155, 205):
                a = math.radians(t)
                pts.append(np.asarray(g) + w * h * esc + (side * math.cos(a) + out * math.sin(a)) * R)
            p.tube(pts, [r * 1.05, r * 1.1, r * 1.05, r, r * 0.9], n=9, bone=b, k=0.004)
        p.tube([H + side * -0.03 * esc + w * 0.03 * esc, np.asarray(g) - side * 0.050 * esc + w * 0.058 * esc, np.asarray(g) + out * 0.045 * esc + side * -0.022 * esc + w * 0.070 * esc], [0.025 * esc, 0.022 * esc, 0.018 * esc], n=8, bone=b, k=0.006)
    else:
        for i, x in enumerate((-0.040, -0.013, 0.014, 0.040)):
            L = (0.078, 0.092, 0.087, 0.068)[i] * esc
            a = H + V(0.010 * s, x - 0.012, -0.050) * esc
            p.tube([a, a + V(0.020 * s, x * 0.25, -L * 0.55), a + V(-0.004 * s, x * 0.35, -L * 1.05)], [0.019 * esc, 0.018 * esc, 0.012 * esc], n=7, bone=b, k=0.006)
        p.tube([H + V(0, -0.045, 0.0) * esc, H + V(-0.01 * s, -0.088, -0.035) * esc, H + V(-0.012 * s, -0.095, -0.075) * esc], [0.022 * esc, 0.020 * esc, 0.014 * esc], n=7, bone=b, k=0.008)
    return p


def agarre(f, lado):
    """Punto por donde pasa un mango empuñado."""
    s = 1 if lado == "L" else -1
    return J(f, "h." + lado) + V(-0.018 * s, -0.060, -0.012)


def adulto(name, ancho=1.0, alto=1.0, monta=None):
    f = name if isinstance(name, Fig) else Fig(name)
    a, z = ancho, alto
    n0 = set(f.bones)
    f.bone("hips", monta[0] if monta else "root", (0, 0, 0.98 * z))
    f.bone("chest", "hips", (0, 0, 1.18 * z))
    f.bone("head", "chest", (0, -0.005, 1.54 * z))
    f.bone("aU.L", "chest", (0.205 * a, 0.0, 1.455 * z), True)
    f.bone("aF.L", "aU.L", (0.345 * a, 0.020, 1.205 * z), True)
    f.bone("h.L", "aF.L", (0.455 * a, -0.045, 0.975 * z), True)
    if monta:
        f.bone("lU.L", "hips", (0.10 * a, 0, 0.95 * z), True)
        f.bone("lL.L", "lU.L", (0.31 * a, -0.27, 0.72 * z), True)
        f.bone("ft.L", "lL.L", (0.33 * a, -0.10, 0.32 * z), True)
    else:
        f.bone("lU.L", "hips", (0.098 * a, 0, 0.95 * z), True)
        f.bone("lL.L", "lU.L", (0.118 * a, -0.015, 0.515 * z), True)
        f.bone("ft.L", "lL.L", (0.128 * a, 0.015, 0.095 * z), True)
    f.bone("cape", "chest", (0, 0.10, 1.47 * z))
    f.a, f.z = a, z
    if monta:
        off = np.asarray(monta[1], float)
        for b in set(f.bones) - n0:
            f.bones[b] = (f.bones[b][0], f.bones[b][1] + off)
        f.off = off
    f.face = (V(0, -0.03, 1.60 * z) + (f.off if f.off is not None else 0), 0.72)
    return f


def cuello(f):
    return J(f, "head")


def vacio(f, y=-0.045, r=(0.082, 0.085, 0.115), ojos=None, z=0.10):
    """Sombra donde iría la cara."""
    c = cuello(f)
    p = f.part("sombra", "tela", NEGRO, k=0.02, bone="head", h=0.012, keep=0.4)
    p.ell(c + np.array([0, y, z]), r)
    p.cap(c + np.array([0, 0.01, 0.05]), c + np.array([0, 0.01, -0.10]), 0.062, 0.075)
    if ojos is not None:
        e = f.part("ojos", "brillo", ojos, k=0, bone="head", h=0.006, glow=3.0, keep=1.5)
        e.ell(c + np.array([0.032, y - r[1] * 0.93, z + 0.018]), (0.015, 0.010, 0.0085), rot(0, 14, 0), mir=True)


def calzas(f, col, bota=CUERO2, alta=0.62, mat="tela", ancho=1.0):
    p = f.part("calzas", mat, col, k=0.03, bone="hips", h=0.011)
    p.ell((0, 0.0, 0.985 * f.z), (0.158 * f.a, 0.115, 0.095))
    for l in "LR":
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        p.cap(U, K, 0.088 * ancho, 0.060 * ancho, bone="lU." + l)
        p.cap(K, A, 0.060 * ancho, 0.045 * ancho, bone="lL." + l)
        p.ell(K + (A - K) * 0.28 + np.array([0, 0.022, 0]), (0.056 * ancho, 0.060 * ancho, 0.115), bone="lL." + l)
    b = f.part("botas", "cuero", bota, k=0.018, bone="lL.L", h=0.009)
    for l in "LR":
        s = 1 if l == "L" else -1
        K, A = J(f, "lL." + l), J(f, "ft." + l)
        T = A + (K - A) * alta
        b.cap(A + np.array([0, 0.0, 0.0]), T, 0.056, 0.070 * ancho, bone="lL." + l)
        b.tor(T, 0.068 * ancho, 0.014, aim(K - A), bone="lL." + l, k=0.008)
        b.ell(A + np.array([0, 0.012, -0.030]), (0.048, 0.060, 0.055), bone="ft." + l)
        b.cap(A + np.array([0.004 * s, -0.03, -0.052]), A + np.array([0.016 * s, -0.145, -0.062]), 0.046, 0.034, bone="ft." + l, k=0.03)
        b.box(A + np.array([0.008 * s, -0.050, -0.090]), (0.044, 0.122, 0.010), 0.006, rot(0, 0, -5 * s), bone="ft." + l, k=0.004, col=mixc(bota, NEGRO, 0.6))
        for t in (0.35, 0.62):
            b.tor(A + (T - A) * t, 0.060 + 0.010 * t, 0.007, aim(K - A), bone="lL." + l, k=0.002, col=mixc(bota, NEGRO, 0.35))
    return p


def cuerpo_tela(f, col, mat="tela", falda=0.30, vuelo=0.075, pliegues=0.05, ancho=1.0, manga=1.75, k=0.035, nombre="tunica", acolchado=False, abierta=False):
    """Túnica o gambesón con faldón."""
    p = f.part(nombre, mat, col, k=k, bone="chest", h=0.009)
    a, z = f.a * ancho, f.z
    p.ell((0, 0.0, 1.345 * z), (0.180 * a, 0.120, 0.150 * z))
    p.ell((0, -0.006, 1.15 * z), (0.150 * a, 0.108, 0.150 * z), k=0.06)
    p.cap((-0.150 * a, 0.005, 1.450 * z), (0.150 * a, 0.005, 1.450 * z), 0.068, k=0.05)
    p.cap((0, 0.012, 1.46 * z), (0, 0.004, 1.545 * z), 0.075, 0.064)
    if falda:
        z0, z1 = 1.08 * z, (1.0 - falda) * z
        r0, r1 = 0.150 * a, 0.150 * a + vuelo
        p.rev([(0, z0), (r0, z0), ((r0 + r1) / 2 + 0.015, (z0 + z1) / 2), (r1, z1), (r1 - 0.016, z1), (0.12, 0.96 * z), (0, 0.96 * z)], el=(1, 0.80), wave=(8, pliegues, 0.6, z0, z1), bone="hips", r=0.003, k=0.03)
        if abierta:
            p.slab([(0, 0.05), (0.035, -falda), (0.055, -falda * 1.3), (-0.055, -falda * 1.3), (-0.035, -falda)], c=(0, -0.2, 0.96 * z), M=FR, t=0.36, op="s", k=0.006, bone="hips")
    if manga:
        for l in "LR":
            S, E, H = J(f, "aU." + l), J(f, "aF." + l), J(f, "h." + l)
            t = min(1, manga)
            p.cap(S, S + (E - S) * t, 0.070, 0.055, bone="aU." + l)
            if manga > 1:
                p.cap(E, E + (H - E) * (manga - 1), 0.055, 0.043, bone="aF." + l, k=0.02)
    if acolchado:
        def q(P):
            th = np.arctan2(P[:, 0], -P[:, 1])
            return np.where(np.abs(P[:, 0]) < 0.20 * f.a, 1 - 2 * np.abs(np.cos(th * 9)) ** 6, 0)
        p.disp(q, -0.006)
    return p


def cinto(f, base, z=1.075, alto=0.022, col=CUERO2, grosor=0.010, hebilla=ORO, bone="hips", bolsa=False, tilt=0.0):
    b = f.part("cinto", "cuero", col, k=0, bone=bone, h=0.008)
    b.like(base, grosor, ((-0.235 * f.a, -0.3, z * f.z - alto), (0.235 * f.a, 0.3, z * f.z + alto)))
    y = -0.126
    if hebilla is not None:
        h = f.part("hebilla", "metal", hebilla, k=0.002, bone=bone, h=0.006)
        h.cyl((0, y + 0.012, z * f.z), (0, y - 0.016, z * f.z), 0.034, 0.031, r=0.003, sides=6)
        h.cyl((0, y - 0.004, z * f.z), (0, y - 0.03, z * f.z), 0.020, 0.020, r=0.0, sides=6, op="s")
    if bolsa:
        q = f.part("bolsa", "cuero", CUERO, k=0.012, bone=bone, h=0.008)
        q.box((0.150 * f.a, -0.070, z * f.z - 0.062), (0.042, 0.032, 0.046), 0.018, rot(0, 0, 38))
        q.box((0.156 * f.a, -0.076, z * f.z - 0.036), (0.046, 0.034, 0.018), 0.010, rot(0, 0, 38), k=0.002, col=CUERO2)
    return b


def peto(f, base, col=ACERO, corto=1.10, oro=True):
    """Peto con arista central, gola y faldar de launas."""
    z, a = f.z, f.a
    p = f.part("peto", "metal", col, k=0.010, bone="chest", h=0.0075)
    p.ell((0, -0.012, 1.335 * z), (0.192 * a, 0.142, 0.165 * z))
    p.ell((0, -0.020, 1.20 * z), (0.166 * a, 0.130, 0.125 * z), k=0.05)
    p.ell((0, -0.085, 1.30 * z), (0.055, 0.085, 0.150 * z), k=0.05)
    p.box((0, 0, 1.62 * z), (0.5, 0.5, 0.155 * z), 0.0, op="s", k=0.004)
    p.box((0, 0, 0.93 * z), (0.5, 0.5, 0.175 * z), 0.0, op="s", k=0.004)
    p.ell((0.235 * a, 0.0, 1.395 * z), (0.072, 0.20, 0.120), op="s", mir=True, k=0.006)
    p.ell((0, -0.02, 1.52 * z), (0.095, 0.115, 0.075), op="s", k=0.006)
    g = f.part("gola", "metal", mixc(col, ACERO2, 0.35), k=0.004, bone="chest", h=0.0075)
    g.rev([(0.082, 1.555 * z), (0.096, 1.560 * z), (0.106, 1.50 * z), (0.150, 1.458 * z), (0.146, 1.446 * z), (0.095, 1.488 * z)], c=(0, 0.004, 0), el=(1.05, 0.92), r=0.003)
    fl = f.part("faldar", "metal", mixc(col, ACERO2, 0.2), k=0.003, bone="hips", h=0.0075)
    for i in range(3):
        z0 = (1.105 - i * 0.045) * z
        r = 0.166 * a + i * 0.012
        fl.rev([(r - 0.010, z0), (r, z0), (r + 0.016, z0 - 0.052), (r + 0.005, z0 - 0.052)], c=(0, -0.006, 0), el=(1, 0.80), r=0.002)
    for sx in (0.092, -0.092):
        fl.slab([(-0.066, 0.0), (0.066, 0.0), (0.060, -0.13), (0.0, -0.175), (-0.060, -0.13)], c=(sx * a, -0.128, 0.965 * z), M=rot(-10, 0, -sx * 220) @ FR, t=0.010, r=0.003, bend=-2.0, k=0.002)
    if oro:
        o = f.part("ribetes", "metal", ORO, k=0.002, bone="chest", h=0.0065)
        o.tube([(0.0, -0.183, 1.462 * z), (0, -0.188, 1.36 * z), (0, -0.172, 1.22 * z), (0, -0.152, 1.12 * z)], [0.004, 0.006, 0.006, 0.004], n=12)
        o.cyl((0, -0.176, 1.385 * z), (0, -0.200, 1.385 * z), 0.036, 0.032, r=0.003, sides=6)
        c = f.part("ascua_pecho", "brillo", BRASA, k=0, bone="chest", h=0.006, glow=2.6, keep=0.6)
        c.cyl((0, -0.190, 1.385 * z), (0, -0.203, 1.385 * z), 0.021, 0.019, r=0.003, sides=6)
    return p


def hombrera(f, lado, col=ACERO, n=3, r=0.108, oro=True, pua=False):
    s = 1 if lado == "L" else -1
    S, E = J(f, "aU." + lado), J(f, "aF." + lado)
    d = (E - S) / np.linalg.norm(E - S)
    p = f.part("hombrera" + lado, "metal", col, k=0.002, bone="aU." + lado, h=0.0075)
    for i in reversed(range(n)):
        c = S + d * (0.012 + i * 0.044) + np.array([0.004 * s, 0, 0.004])
        up = np.array([0.55 * s, 0, 0.85]) if i == 0 else np.array([0.80 * s, 0, 0.55])
        p.copa(c, (r * (1 - 0.07 * i), r * 1.02 * (1 - 0.05 * i), r * (1 - 0.06 * i)), aim(up), t=0.011, z0=0.02 if i else -0.05, col=mixc(col, ACERO2, 0.18 * i))
    if oro:
        o = f.part("borde" + lado, "metal", ORO, k=0, bone="aU." + lado, h=0.0065)
        c = S + d * 0.012 + np.array([0.004 * s, 0, 0.004])
        o.tor(c + aim((0.55 * s, 0, 0.85))[:, 2] * r * -0.04, r * 0.99, 0.0065, aim((0.55 * s, 0, 0.85)))
    if pua:
        q = f.part("puas" + lado, "metal", ACERO2, k=0.004, bone="aU." + lado, h=0.007)
        for a in (-0.5, 0.1, 0.7):
            n_ = np.array([(0.55 + a * 0.35) * s, -0.1, 0.85 - a * 0.5])
            n_ /= np.linalg.norm(n_)
            q.cap(S + n_ * r * 0.95, S + n_ * (r + 0.07), 0.017, 0.002)
    return p


def brazal(f, lado, col=ACERO, mat="metal", codo=True, puno=True):
    """Antebrazo de placa o cuero, codal y guantelete."""
    b = "aF." + lado
    s = 1 if lado == "L" else -1
    E, H = J(f, b), J(f, "h." + lado)
    p = f.part("brazal" + lado, mat, col, k=0.004, bone=b, h=0.0075)
    p.cyl(E + (H - E) * 0.18, E + (H - E) * 0.72, 0.061, 0.050, r=0.006)
    if puno:
        p.cyl(E + (H - E) * 0.66, E + (H - E) * 0.98, 0.047, 0.066, r=0.004)
    if codo and mat == "metal":
        p.copa(E + np.array([0.012 * s, 0.022, 0]), (0.068, 0.072, 0.068), aim((0.55 * s, 0.85, 0.1)), t=0.010, z0=-0.1)
        p.cyl(E + np.array([0.05 * s, 0.03, 0]), E + np.array([0.078 * s, 0.035, 0]), 0.040, 0.030, r=0.004, sides=6)
    return p


def guantes(f, col=CUERO2, mat="cuero", R=True, L=True, esc=0.80):
    p = f.part("guantes", mat, col, k=0.012, bone="h.R", h=0.0070, keep=1.2)
    if R:
        mano(p, f, "R", R != "abierta", esc=esc)
    if L:
        mano(p, f, "L", L != "abierta", esc=esc)
    return p


def grebas(f, col=ACERO, oro=True):
    p = f.part("grebas", "metal", col, k=0.004, bone="lL.L", h=0.0075)
    for l in "LR":
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        p.cap(K + (A - K) * 0.16 + np.array([0, -0.004, 0]), A + (K - A) * 0.10 + np.array([0, -0.004, 0]), 0.070, 0.054, bone="lL." + l)
        p.ell(K + (A - K) * 0.32 + np.array([0, 0.022, 0]), (0.066, 0.068, 0.11), bone="lL." + l, k=0.02)
        p.copa(K + np.array([0, -0.022, 0.004]), (0.074, 0.074, 0.080), aim((0, -1, 0.12)), t=0.012, z0=-0.15, bone="lL." + l, k=0.004)
        p.cap(U + (K - U) * 0.25 + np.array([0, -0.014, 0]), U + (K - U) * 0.86 + np.array([0, -0.012, 0]), 0.090, 0.070, bone="lU." + l)
        t = f.parts[-1]
        for i, (y, zz) in enumerate(((-0.055, -0.040), (-0.095, -0.050), (-0.130, -0.058))):
            t.ell(A + np.array([0, y, zz + 0.006]), (0.050 - i * 0.004, 0.034, 0.040 - i * 0.004), bone="ft." + l, k=0.003)
    return p


def capa_larga(f, col, z1=0.30, ancho=0.34, borde=ORO, onda=(7, 0.10, 0.4), forro=None):
    """Capa que cae de los hombros por la espalda."""
    z = f.z
    p = f.part("capa", "tela", col, k=0.01, bone="cape", h=0.010)
    z0 = 1.50 * z
    p.rev([(0.10, z0), (0.175, z0 - 0.035), (0.225, z0 - 0.13), (0.235 + 0.02, z0 - 0.45), (ancho, z1), (ancho - 0.013, z1), (0.24, z0 - 0.45), (0.212, z0 - 0.13), (0.165, z0 - 0.05), (0.095, z0 - 0.014)], c=(0, 0.015, 0), el=(f.a, 0.86), wave=(*onda, z0 - 0.15, z1), r=0.003)
    p.slab([(0, 0.02), (-1.2, -0.25), (-1.2, -2), (1.2, -2), (1.2, -0.25)], c=(0, 0.0, 0.9), t=2.4, op="s", k=0.006)
    return p


# ---------------------------------------------------------------- yelmos
def cofia(f, col=ACERO2):
    """Cofia de malla que cubre cuello y hombros."""
    c = cuello(f)
    p = f.part("cofia", "malla", col, k=0.02, bone="head", h=0.009)
    p.ell(c + np.array([0, 0.006, 0.108]), (0.112, 0.125, 0.140))
    p.rev([(0.0, 0.05), (0.098, 0.04), (0.112, -0.02), (0.160, -0.075), (0.215, -0.135), (0.205, -0.140), (0.0, -0.07)], c=c, el=(1.0, 0.74), wave=(9, 0.03, 0.3, -0.02, -0.14), r=0.004, bone="chest", k=0.03)
    p.ell(c + np.array([0, -0.115, 0.105]), (0.070, 0.080, 0.088), op="s", k=0.006)
    return p


def yelmo_nasal(f, col=ACERO, oro=True):
    c = cuello(f)
    p = f.part("yelmo", "metal", col, k=0.006, bone="head", h=0.0070)
    p.rev([(0, 0.335), (0.018, 0.325), (0.060, 0.278), (0.100, 0.215), (0.124, 0.150), (0.128, 0.128), (0.116, 0.128), (0.09, 0.21), (0, 0.30)], c=c, el=(0.98, 1.08), r=0.003)
    p.box(c + np.array([0, -0.140, 0.095]), (0.014, 0.006, 0.058), 0.004, rot(5, 0, 0))
    o = f.part("banda_yelmo", "metal", ORO if oro else ACERO2, k=0.002, bone="head", h=0.0065)
    o.rev([(0.125, 0.150), (0.134, 0.150), (0.135, 0.122), (0.126, 0.122)], c=c, el=(0.98, 1.08), r=0.002)
    for a in (0, 90):
        q = [(0, -0.130, 0.150), (0, -0.108, 0.218), (0, -0.064, 0.282), (0, 0, 0.334), (0, 0.064, 0.282), (0, 0.108, 0.218), (0, 0.130, 0.150)]
        q = np.array(q) @ rot(0, 0, a).T * np.array([0.98, 1.08, 1])
        o.tube(c + q, 0.0075, n=22)
    return p


def capacete(f, col=ACERO):
    """Sombrero de hierro del alabardero."""
    c = cuello(f)
    p = f.part("capacete", "metal", col, k=0.006, bone="head", h=0.0070)
    p.rev([(0, 0.310), (0.045, 0.298), (0.095, 0.248), (0.118, 0.180), (0.124, 0.145), (0.196, 0.098), (0.200, 0.090), (0.118, 0.128), (0.10, 0.18), (0, 0.29)], c=c, M=rot(-4, 0, 0), piv=c * 0 + np.array([0, 0, 0.15]), el=(0.96, 1.08), r=0.003)
    p.tube(c + np.array([(0, -0.130, 0.150), (0, -0.095, 0.270), (0, 0.0, 0.322), (0, 0.095, 0.270), (0, 0.130, 0.150)]), [0.004, 0.009, 0.011, 0.009, 0.004], n=18)
    o = f.part("remaches_y", "metal", ORO, k=0, bone="head", h=0.006, keep=0.5)
    for i in range(12):
        a = i / 12 * 2 * math.pi
        o.ell(c + np.array([0.120 * math.cos(a), 0.135 * math.sin(a) - 0.0, 0.158 + 0.008 * math.sin(a)]), 0.0075)
    return p


def gran_yelmo(f, col=ACERO, penacho=GRANA, corona=ORO):
    """Yelmo cerrado de caballero, con visera en cruz y penacho."""
    c = cuello(f)
    p = f.part("yelmo", "metal", col, k=0.004, bone="head", h=0.0070)
    p.rev([(0, 0.300), (0.062, 0.292), (0.108, 0.245), (0.122, 0.17), (0.122, 0.06), (0.110, -0.015), (0, -0.015)], c=c, el=(0.94, 1.12), r=0.004)
    p.ell(c + np.array([0, -0.118, 0.09]), (0.055, 0.050, 0.12), k=0.03)
    p.box(c + np.array([0, -0.16, 0.152]), (0.082, 0.035, 0.0075), 0.002, op="s", k=0.002)
    for x in (0.022, 0.040, 0.058):
        for z in (0.045, 0.070, 0.095):
            p.cyl(c + np.array([x, -0.21, z]), c + np.array([x, -0.10, z]), 0.0055, r=0.0, op="s", mir=True, k=0.001)
    o = f.part("cruz", "metal", corona, k=0.002, bone="head", h=0.0065)
    o.tube(c + np.array([(0, -0.142, 0.27), (0, -0.166, 0.17), (0, -0.172, 0.07), (0, -0.150, -0.005)]), 0.009, n=12)
    o.rev([(0.122, 0.168), (0.131, 0.168), (0.131, 0.142), (0.122, 0.142)], c=c, el=(0.94, 1.12), r=0.002)
    o.box(c + np.array([0, -0.18, 0.152]), (0.070, 0.06, 0.010), 0.002, op="s", k=0.002)
    if penacho is not None:
        q = f.part("penacho", "pluma", penacho, k=0.012, bone="head", h=0.009)
        for i in range(9):
            t = (i - 4) / 4
            q.tube(c + np.array([(0.004 * t, -0.03, 0.29), (0.012 * t, 0.02, 0.41 - 0.03 * abs(t)), (0.022 * t, 0.15, 0.43 - 0.05 * abs(t)), (0.03 * t, 0.27 - 0.03 * abs(t), 0.30 - 0.06 * i / 8)]), [0.012, 0.034, 0.034, 0.006], n=12, flat=(0, 0.55))
    s = f.part("rendija", "tela", NEGRO, k=0, bone="head", h=0.010, keep=0.4)
    s.ell(c + np.array([0, -0.03, 0.13]), (0.085, 0.100, 0.09))
    return p


def capucha(f, col, manto=True, pico=0.12, r1=0.25, z1=-0.20, abre=0.080, mat="tela", borde=None):
    """Capucha honda con manto sobre los hombros."""
    c = cuello(f)
    p = f.part("capucha", mat, col, k=0.03, bone="head", h=0.0085)
    p.ell(c + np.array([0, 0.012, 0.115]), (0.132, 0.145, 0.158))
    p.tube(c + np.array([(0, -0.10, 0.255), (0, 0.02, 0.272), (0, 0.10, 0.215), (0, 0.10 + pico, 0.125)]), [0.035, 0.060, 0.060, 0.016], n=12, k=0.05)
    p.ell(c + np.array([0, -0.145, 0.095]), (abre, 0.120, 0.118), op="s", k=0.012)
    p.ell(c + np.array([0, -0.045, 0.10]), (0.100, 0.115, 0.128), op="s", k=0.004)
    if manto:
        p.rev([(0.085, 0.02), (0.125, 0.0), (0.185, -0.055), (r1, z1), (r1 - 0.013, z1), (0.17, -0.075), (0.11, -0.022), (0.075, -0.004)], c=c, el=(1.04 * f.a, 0.80), wave=(8, 0.07, 0.9, -0.04, z1), r=0.004, bone="chest", k=0.03)
    if borde is not None:
        o = f.part("borde_cap", "tela", borde, k=0.004, bone="head", h=0.008)
        a = np.linspace(-0.62 * math.pi, 1.62 * math.pi, 15)
        o.tube([c + np.array([(abre + 0.004) * math.cos(t), -0.095 - 0.022 * math.sin(t), 0.098 + 0.112 * math.sin(t)]) for t in a], 0.009, n=34)
    return p


def asta(p, g, abajo, arriba, r=0.015, bone="h.R", n=3, col=None):
    kw = {"col": col} if col is not None else {}
    p.tube([g + np.array([0, 0, -abajo]), g, g + np.array([0, 0, arriba])], [r, r, r * 0.95], n=n, bone=bone, k=0.0, **kw)


def pies(f, q, R=(-0.17, -0.10), L=(0.17, 0.10), gR=-22, gL=26, alto=0.095):
    ik(f, q, "lU.R", "lL.R", "ft.R", (R[0] * f.a, R[1], alto * f.z), (-0.25, -1, 0), rot(0, 0, gR))
    ik(f, q, "lU.L", "lL.L", "ft.L", (L[0] * f.a, L[1], alto * f.z), (0.25, -1, 0), rot(0, 0, gL))
    return q
