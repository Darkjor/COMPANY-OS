"""La hueste de la Bruma: muertos de una flota ahogada, perros, nigromantes y gigantes. Verdín, hueso y luz fría."""
from adulto import *
from tropas import espada, llama

TINTA = hexc("#1b2529")
ALGA = hexc("#3a4f33")
ALGA2 = hexc("#24382b")
VERDIN = hexc("#4f8475")
VERDIN2 = hexc("#2b4c47")
COBRE = hexc("#5d8576")
OXIDO = hexc("#74402a")
TABLA = hexc("#57504a")
TABLA2 = hexc("#37343a")
AHOGADO = hexc("#66796c")
FRIO = hexc("#35e8c0")
HULE = hexc("#33463f")
HULE2 = hexc("#1e2c2a")
TRAPO = hexc("#7d7a68")
SOGA = hexc("#8b7a58")


def manchado(c, d, f=9, s=3, t=0.55):
    c, d = np.asarray(c, np.float32), np.asarray(d, np.float32)
    return lambda P: mixc(liso(c, len(P)), d, t * step(fbm(P, f, s), 0.0, 0.4))


def lapas(f, lista, bone="chest", nombre="lapas"):
    """Percebes: (posición, normal, tamaño[, hueso])."""
    p = f.part(nombre, "hueso", HUESO, k=0.005, bone=bone, h=0.0080, keep=0.7)
    for it in lista:
        c, n, r = np.asarray(it[0], float), np.asarray(it[1], float), it[2]
        n = n / np.linalg.norm(n)
        b = it[3] if len(it) > 3 else bone
        p.cyl(c - n * r * 0.4, c + n * r * 0.95, r, r * 0.50, r=r * 0.12, bone=b)
        p.ell(c + n * r * 1.05, r * 0.36, op="s", bone=b, k=0.003)
    return p


def alga(p, pts, w=0.022, bone="chest", col=None, n=12, plano=1):
    p.tube(pts, np.linspace(1, 0.2, len(pts)) * w, n=n, bone=bone, flat=(plano, 0.4), **({"col": col} if col is not None else {}))


def jirones(p, r, z, n=11, hondo=0.16, el=(1, 0.80), bone="hips", seed=1, c=(0, 0), w=0.022):
    """Rasga el borde de una tela con cortes en pico."""
    g = np.random.default_rng(seed)
    for i in range(n):
        a = (i + g.random() * 0.6) / n * 2 * math.pi
        h = hondo * (0.35 + 0.65 * g.random())
        x, y = c[0] + r * math.cos(a) * el[0], c[1] + r * math.sin(a) * el[1]
        t = -math.sin(a), math.cos(a)
        M = np.column_stack([(t[0], t[1], 0), (0, 0, 1), (math.cos(a), math.sin(a), 0)]).astype(np.float32)
        if np.linalg.det(M) < 0:
            M[:, 2] *= -1
        ww = w * (0.8 + 0.9 * g.random())
        p.slab([(-ww, -0.06), (ww, -0.06), (ww * 0.25, h), (-ww * 0.1, h * 0.92)], c=(x, y, z), M=M, t=0.16, op="s", k=0.003, bone=bone)


def craneo(f, piel=AHOGADO, boca=0.030, luz=1.0, bone="head", o=None, esc=1.0, cuello=True):
    """Cabeza de muerto: cuencas hondas con luz fría y quijada abierta."""
    c = J(f, "head") if o is None else np.asarray(o, float)
    e = esc
    Z = lambda x, y, z: c + V(x, y, z) * e
    p = f.part("craneo", "hueso", manchado(mixc(HUESO, piel, 0.55), mixc(piel, TINTA, 0.6), 14, 5), k=0.02 * e, bone=bone, h=0.0075)
    p.ell(Z(0, 0.010, 0.150), (0.088 * e, 0.108 * e, 0.100 * e))
    p.ell(Z(0, -0.050, 0.085), (0.060 * e, 0.062 * e, 0.056 * e), k=0.03 * e)
    p.ell(Z(0.052, -0.058, 0.098), (0.025 * e, 0.030 * e, 0.014 * e), mir=True, k=0.012 * e)
    p.ell(Z(0, -0.082, 0.150), (0.066 * e, 0.024 * e, 0.014 * e), k=0.014 * e)
    p.ell(Z(0.034, -0.100, 0.122), (0.025 * e, 0.034 * e, 0.021 * e), rot(0, -16, 0), mir=True, op="s", k=0.007 * e)
    p.slab([(0, 0.022), (0.014, -0.014), (-0.014, -0.014)], c=Z(0, -0.115, 0.088), M=FR, t=0.05 * e, op="s", k=0.004 * e)
    p.ell(Z(0, -0.052, 0.022 - boca), (0.052 * e, 0.058 * e, 0.022 * e), k=0.010 * e)
    p.cap(Z(0.052, 0.0, 0.075), Z(0.044, -0.032, 0.022 - boca), 0.014 * e, 0.016 * e, mir=True, k=0.012 * e)
    if cuello:
        p.cap(Z(0, 0.02, 0.05), Z(0, 0.02, -0.10), 0.045 * e, 0.058 * e)
    d = f.part("dientes", "hueso", HUESO, k=0.0, bone=bone, h=0.0055, keep=0.5)
    for i in range(5):
        x = (i - 2) * 0.016
        y = -0.106 + 0.010 * abs(i - 2) ** 1.4
        d.box(Z(x, y, 0.046 - 0.003 * (i % 2)), (0.0062 * e, 0.006 * e, 0.012 * e), 0.002)
        if i != 1:
            d.box(Z(x * 0.9, y + 0.006, 0.044 - boca), (0.0058 * e, 0.006 * e, 0.010 * e), 0.002)
    if luz:
        o = f.part("ojos", "brillo", FRIO, k=0, bone=bone, h=0.0060, glow=2.2 * luz, keep=1.5)
        o.ell(Z(0.034, -0.080, 0.121), (0.0125 * e, 0.010 * e, 0.0115 * e), mir=True)
    return p


def muerto(f, piel=AHOGADO, costillas=True, ancho=1.0, manos=("garra", "puño")):
    """Cuerpo seco: costillas, vientre hundido y huesos marcados."""
    a, z = f.a, f.z
    p = f.part("cuerpo", "piel", manchado(piel, mixc(piel, TINTA, 0.75), 8, 3, 0.75), k=0.03, bone="chest", h=0.0085)
    p.ell((0, 0.0, 1.35 * z), (0.150 * a, 0.100, 0.140 * z))
    p.ell((0, 0.02, 1.13 * z), (0.098 * a, 0.068, 0.120 * z), k=0.05)
    p.cap((-0.150 * a, 0.005, 1.455 * z), (0.150 * a, 0.005, 1.455 * z), 0.048, k=0.03)
    p.ell((0, 0.0, 0.985 * z), (0.128 * a, 0.090, 0.075))
    if costillas:
        for i in range(6):
            zz = (1.435 - i * 0.043) * z
            w = (0.128 + 0.026 * math.sin((i + 0.7) * 0.62)) * a
            p.tube([(0.018, -0.108, zz - 0.030), (w * 0.72, -0.092, zz - 0.022), (w * 1.06, -0.010, zz + 0.012), (w * 0.7, 0.075, zz + 0.030)], 0.0105, n=12, mir=True, k=0.012, col=mixc(piel, HUESO, 0.45))
        for i in range(9):
            p.ell((0, 0.092 - 0.03 * (i > 6), (1.49 - i * 0.055) * z), (0.013, 0.020, 0.017), k=0.012)
    for l in "LR":
        S, E, H = J(f, "aU." + l), J(f, "aF." + l), J(f, "h." + l)
        p.ell(S, (0.056, 0.058, 0.058), bone="aU." + l)
        p.cap(S, E, 0.040 * ancho, 0.031 * ancho, bone="aU." + l)
        p.ell(E, 0.038 * ancho, bone="aF." + l, k=0.014)
        p.cap(E, H, 0.036 * ancho, 0.025 * ancho, bone="aF." + l, k=0.014)
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        p.cap(U, K, 0.066 * ancho, 0.043 * ancho, bone="lU." + l)
        p.ell(K + V(0, -0.010, 0), 0.049 * ancho, bone="lL." + l, k=0.014)
        p.cap(K, A, 0.044 * ancho, 0.030 * ancho, bone="lL." + l, k=0.014)
        s = 1 if l == "L" else -1
        for i in range(4):
            x = (i - 1.5) * 0.020
            p.cap(A + V(x * 0.5, -0.01, -0.045), A + V(x + 0.010 * s, -0.140 + 0.012 * abs(i - 1), -0.078), 0.024, 0.011, bone="ft." + l, k=0.008)
        p.ell(A + V(0, 0.028, -0.055), (0.030, 0.038, 0.034), bone="ft." + l)
    for l, m in (("R", manos[0]), ("L", manos[1])):
        if m == "garra":
            garra(p, f, l)
        elif m:
            mano(p, f, l, True, esc=0.80)
    return p


def garra(p, f, lado, esc=1.0):
    """Mano abierta con dedos largos y uñas."""
    b, s = "h." + lado, 1 if lado == "L" else -1
    H = J(f, b)
    p.ell(H + V(0.004 * s, -0.012, -0.022) * esc, (0.020 * esc, 0.040 * esc, 0.046 * esc), bone=b, k=0.012)
    for i, x in enumerate((-0.040, -0.014, 0.012, 0.038)):
        L = (0.105, 0.125, 0.118, 0.092)[i] * esc
        a = H + V(0.004 * s, x - 0.010, -0.055) * esc
        p.tube([a, a + V(0.026 * s, x * 0.5, -L * 0.50), a + V(0.006 * s, x * 0.8, -L * 0.88), a + V(-0.022 * s, x * 0.9, -L * 1.12)], [0.0125 * esc, 0.0120 * esc, 0.0095 * esc, 0.0025 * esc], n=10, bone=b, k=0.006)
    p.tube([H + V(0, -0.040, -0.01) * esc, H + V(-0.012 * s, -0.092, -0.040) * esc, H + V(-0.030 * s, -0.100, -0.090) * esc], [0.014 * esc, 0.013 * esc, 0.003 * esc], n=8, bone=b, k=0.006)


# ---------------------------------------------------------------- ahogado
def ahogado():
    f = adulto("ahogado", 0.95, 0.99)
    f.frio = True
    muerto(f, manos=("puño", "garra"))
    craneo(f)
    t = cuerpo_tela(f, franjas(hexc("#4a4a44"), [(0.64 + i * 0.09, 0.685 + i * 0.09, hexc("#25343a")) for i in range(11)], sombra=(TINTA, 1.00, 0.66)), falda=0.34, vuelo=0.075, pliegues=0.09, manga=0.62, ancho=1.0)
    t.disp(lambda P: fbm(P, 16, 4), 0.004)
    jirones(t, 0.190, 0.66, 11, 0.24, seed=3)
    for c, r in (((0.115, -0.12, 1.30), (0.100, 0.12, 0.125)), ((-0.075, -0.13, 1.14), (0.066, 0.10, 0.056)), ((-0.12, 0.12, 1.36), (0.080, 0.10, 0.105))):
        t.ell(c, r, op="s", k=0.004)
        for i in range(6):
            a = i * 1.05 + 0.3
            t.ell(np.asarray(c) + V(r[0] * math.cos(a), 0, r[2] * math.sin(a)), (0.022, 0.09, 0.034), op="s", k=0.003)
    for l in "LR":
        s = 1 if l == "L" else -1
        q = J(f, "aU." + l) + (J(f, "aF." + l) - J(f, "aU." + l)) * 0.60
        for k in range(5):
            a = k * 1.3
            t.ell(q + V(0.05 * math.cos(a), 0.05 * math.sin(a), -0.02), (0.014, 0.014, 0.05), op="s", bone="aU." + l, k=0.003)
    q = f.part("calzon", "tela", manchado(hexc("#3a3f42"), TINTA, 7), k=0.02, bone="hips", h=0.0090)
    q.ell((0, 0, 0.985), (0.142, 0.103, 0.090))
    for l in "LR":
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        L = 0.30 if l == "L" else 0.62
        q.cap(U, K, 0.082, 0.062, bone="lU." + l)
        q.cap(K, K + (A - K) * L, 0.062, 0.066, bone="lL." + l)
        for k in range(6):
            a = k * 1.05
            q.ell(K + (A - K) * L + V(0.062 * math.cos(a), 0.062 * math.sin(a), -0.055), (0.016, 0.016, 0.05 + 0.03 * (k % 3)), op="s", bone="lL." + l, k=0.003)
    r = f.part("soga", "tela", SOGA, k=0.003, bone="hips", h=0.0075)
    for z, w in ((1.075, 0.158), (1.052, 0.162)):
        r.tor((0, 0.0, z), 1.0, 0.0125, rot(4, 3, 0), el=(w, w * 0.76))
    r.tube([(-0.05, -0.125, 1.06), (-0.065, -0.150, 0.98), (-0.05, -0.158, 0.86)], [0.012, 0.012, 0.014], n=8)
    a = f.part("algas", "pelo", ALGA, k=0.005, bone="head", h=0.0080)
    g = np.random.default_rng(4)
    c0 = J(f, "head")
    for i in range(15):
        t0 = -0.75 + i / 14 * 4.6
        c = c0 + V(0.080 * math.cos(t0), 0.012 + 0.098 * math.sin(t0), 0.185)
        L = 0.17 + 0.16 * g.random()
        alga(a, [c0 + V(0.03 * math.cos(t0), 0.01 + 0.04 * math.sin(t0), 0.248), c, c + V(0.022 * math.cos(t0), 0.022 * math.sin(t0), -L * 0.55), c + V(0.004, 0.012, -L)], 0.024, "head", ALGA if i % 2 else ALGA2, plano=1 if abs(math.sin(t0)) > 0.6 else 0)
    alga(a, [(-0.17, -0.02, 1.52), (-0.10, -0.135, 1.42), (0.02, -0.135, 1.28), (0.05, -0.145, 1.12)], 0.026, "chest", ALGA2)
    lapas(f, [((-0.185, -0.03, 1.495), (-0.6, -0.2, 0.8), 0.024), ((-0.215, 0.01, 1.475), (-0.8, 0.1, 0.6), 0.018), ((-0.16, 0.03, 1.505), (-0.3, 0.3, 1), 0.017), (c0 + V(0.062, -0.045, 0.205), (0.7, -0.5, 0.5), 0.015, "head"), (c0 + V(0.075, -0.020, 0.185), (0.9, -0.3, 0.3), 0.011, "head")])
    # grillete con cadena
    k = f.part("grillete", "metal", OXIDO, k=0.002, bone="aF.L", h=0.0070)
    E, H = J(f, "aF.L"), J(f, "h.L")
    w = E + (H - E) * 0.86
    k.cyl(w - (H - E) * 0.06, w + (H - E) * 0.06, 0.036, 0.036, r=0.003)
    for i in range(5):
        k.tor(w + V(0.020, 0.030, -0.045 - i * 0.034), 0.0145, 0.005, rot(90, 0, 90 * (i % 2)), el=(0.75, 1.3))
    # machete oxidado
    G = agarre(f, "R")
    m = f.part("machete", "metal", manchado(hexc("#6d5a50"), OXIDO, 14, 8, 0.9), k=0.002, bone="h.R", h=0.0070, keep=1.3)
    m.slab([(-0.024, 0), (0.024, 0), (0.044, 0.24), (0.058, 0.46), (0.020, 0.56), (-0.030, 0.50), (-0.026, 0.38), (-0.040, 0.34), (-0.026, 0.30)], c=G + V(0, 0, 0.07), M=SA, t=0.014, r=0.002)
    n = f.part("puño", "madera", TABLA2, k=0, bone="h.R", h=0.0075)
    n.cap(G - V(0, 0, 0.08), G + V(0, 0, 0.075), 0.016)
    q = {"hips": (10, 0, 6), "chest": (18, 6, -8), "head": (-24, 12, 10)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.40, -0.22, 1.06), (-1, 0.7, 0), rot(52, -20, 0))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.25, -0.56, 1.26), (1, 0.2, -0.6), rot(-78, 0, 16))
    f.poses["retrato"] = pies(f, q, (-0.16, 0.20), (0.13, -0.18), -30, 6)
    return f


def cota_rota(f, base, col=VERDIN2):
    m = f.part("cota", "malla", col, k=0.0, bone="chest", h=0.0090)
    m.like(base, 0.010, ((-0.3, -0.4, 0.80), (0.3, 0.4, 1.53)))
    return m


# ---------------------------------------------------------------- arponero
def arponero():
    f = adulto("arponero", 1.02, 1.04)
    f.frio = True
    calzas(f, TINTA, bota=TINTA, alta=0.92)
    t = cuerpo_tela(f, franjas(HULE, [], sombra=(HULE2, 1.0, 0.5)), mat="cuero", falda=0.52, vuelo=0.12, pliegues=0.07)
    jirones(t, 0.265, 0.50, 12, 0.20, seed=8)
    t.slab([(-0.008, 0), (0.008, 0), (0.05, -0.6), (-0.05, -0.6)], c=(0, -0.2, 1.02), M=FR, t=0.3, op="s", k=0.004, bone="hips")
    cinto(f, t, hebilla=COBRE, grosor=0.012)
    c0 = J(f, "head")
    vacio(f, ojos=FRIO)
    c = f.part("cuello", "cuero", HULE2, k=0.006, bone="chest", h=0.0085)
    c.rev([(0.082, 0.050), (0.115, 0.085), (0.124, 0.080), (0.128, 0.0), (0.175, -0.060), (0.255, -0.150), (0.243, -0.155), (0.160, -0.075), (0.090, -0.03)], c=c0, el=(1.0, 0.82), wave=(7, 0.05, 0.2, -0.04, -0.15), r=0.003)
    c.slab([(0, 0.0), (0.075, 0.30), (-0.075, 0.30)], c=c0 + V(0, -0.15, -0.11), M=FR, t=0.16, op="s", k=0.006)
    jirones(c, 0.243, c0[2] - 0.155, 9, 0.07, el=(1, 0.82), seed=2, bone="chest")
    s = f.part("sueste", "cuero", HULE, k=0.012, bone="head", h=0.0085)
    s.rev([(0, 0.315), (0.050, 0.305), (0.100, 0.255), (0.122, 0.185), (0.175, 0.150), (0.228, 0.115), (0.226, 0.105), (0.165, 0.135), (0.108, 0.165), (0.09, 0.24), (0, 0.295)], c=c0 + V(0, 0.018, -0.005), M=rot(-12, 0, 0), piv=(0, 0, 0.16), el=(0.92, 1.12), wave=(5, 0.05, 0.6, 0.15, 0.10), r=0.003)
    for a in (-0.8, 0, 0.8):
        s.tube([c0 + V(0.112 * math.sin(a), 0.03 - 0.125 * math.cos(a), 0.200), c0 + V(0.075 * math.sin(a), 0.035 - 0.075 * math.cos(a), 0.285), c0 + V(0, 0.045, 0.318)], 0.007, n=8, k=0.008, col=HULE2)
    for l in "LR":
        brazal(f, l, mixc(CUERO2, TINTA, 0.4), "cuero", codo=False, puno=True)
    guantes(f, mixc(CUERO2, TINTA, 0.5), esc=0.85)
    r = f.part("cabo", "tela", SOGA, k=0.002, bone="chest", h=0.0080)
    for i in range(5):
        r.tor((0.01 + 0.008 * i, -0.004, 1.285 + 0.010 * i), 1.0, 0.0135, rot(0, 48 + i * 4, i * 3), el=(0.262 - i * 0.003, 0.158 + i * 0.004))
    G = agarre(f, "R")
    a = f.part("asta", "madera", TABLA2, k=0.0, bone="h.R", h=0.0080)
    a.cap(G - V(0, 0, 0.90), G + V(0, 0, 0.98), 0.0170)
    m = f.part("arpon", "metal", manchado(COBRE, OXIDO, 18, 5, 0.6), k=0.003, bone="h.R", h=0.0072, keep=1.4)
    T = G + V(0, 0, 0.96)
    m.cyl(T - V(0, 0, 0.05), T + V(0, 0, 0.09), 0.025, 0.018, r=0.003)
    m.cap(T, T + V(0, 0, 0.32), 0.0105, 0.009)
    m.slab([(0, 0.52), (0.022, 0.42), (0.052, 0.31), (0.086, 0.215), (0.036, 0.262), (0.010, 0.30), (-0.010, 0.30), (-0.036, 0.262), (-0.086, 0.215), (-0.052, 0.31), (-0.022, 0.42)], c=T, M=SA, t=0.017, r=0.003)
    k = f.part("nudo", "tela", SOGA, k=0.002, bone="h.R", h=0.0075)
    for z in range(4):
        k.tor(T + V(0, 0, -0.10 + z * 0.020), 0.0225, 0.0095)
    k.tube([T + V(0.02, 0, -0.08), T + V(0.07, 0.05, -0.30), T + V(0.03, 0.10, -0.62), T + V(0.10, 0.06, -0.86)], [0.009] * 4, n=16)
    lapas(f, [((-0.20, -0.05, 1.555), (-0.5, -0.3, 0.8), 0.024, "aU.R"), ((-0.235, -0.01, 1.545), (-0.7, 0, 0.7), 0.019, "aU.R"), ((-0.19, 0.03, 1.565), (-0.3, 0.3, 0.9), 0.017, "aU.R"), (c0 + V(0.085, 0.04, 0.285), (0.7, 0.2, 0.7), 0.021, "head"), (c0 + V(0.11, 0.0, 0.245), (0.9, 0, 0.5), 0.015, "head")])
    q = {"hips": (6, 0, -22), "chest": (4, 0, -22), "head": (-8, 0, 34)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.33, 0.13, 1.62), (-1, 0.5, 0.1), rot(74, 0, 6))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.24, -0.52, 1.40), (1, 0.2, -0.7), rot(-70, 0, 0))
    f.poses["retrato"] = pies(f, q, (-0.17, 0.24), (0.14, -0.22), -40, 6)
    return f


# ---------------------------------------------------------------- hachero
def hachero():
    f = adulto("hachero", 1.30, 1.03)
    f.frio = True
    calzas(f, TINTA, bota=CUERO2, alta=0.80, ancho=1.18)
    p = f.part("brazos", "piel", manchado(AHOGADO, mixc(AHOGADO, TINTA, 0.7), 8), k=0.02, bone="aU.L", h=0.0090)
    for l in "LR":
        S, E, H = J(f, "aU." + l), J(f, "aF." + l), J(f, "h." + l)
        p.cap(S, E, 0.080, 0.062, bone="aU." + l)
        p.ell(S + (E - S) * 0.5 + V(0, -0.02, 0), (0.078, 0.082, 0.115), bone="aU." + l)
        p.cap(E, H, 0.066, 0.045, bone="aF." + l)
    mano(p, f, "R", True, esc=0.98)
    mano(p, f, "L", True, esc=0.98)
    t = cuerpo_tela(f, franjas(TABLA2, [], sombra=(TINTA, 1.0, 0.7)), mat="cuero", falda=0.34, vuelo=0.07, manga=0.35, ancho=0.98)
    jirones(t, 0.255, 0.68, 10, 0.13, seed=5)
    # coraza de tablones con flejes
    c = f.part("coraza", "madera", TABLA, k=0.001, bone="chest", h=0.0085)
    for i in range(6):
        z = 1.095 + i * 0.062
        r = 0.222 + 0.030 * math.sin(i * 0.62)
        c.rev([(r - 0.018, z), (r, z + 0.003), (r + 0.003, z + 0.055), (r - 0.016, z + 0.058)], c=(0, -0.010, 0), el=(1.14, 0.80), r=0.003, col=mixc(TABLA, TABLA2, (i * 3 % 5) / 5))
    c.ell((0.315, 0, 1.45), (0.080, 0.24, 0.13), op="s", mir=True, k=0.004)
    h = f.part("herrajes", "metal", manchado(COBRE, OXIDO, 16, 5, 0.5), k=0.002, bone="chest", h=0.0080)
    for a in (-40, 40):
        s = math.radians(a)
        h.box((0.270 * math.sin(s), -0.010 - 0.198 * math.cos(s), 1.27), (0.018, 0.010, 0.190), 0.003, rot(0, 0, a))
        for z in (1.12, 1.25, 1.38):
            h.ell((0.276 * math.sin(s), -0.010 - 0.206 * math.cos(s), z), 0.013)
    h.rev([(0.228, 1.075), (0.246, 1.075), (0.246, 1.035), (0.228, 1.035)], c=(0, -0.006, 0), el=(1.12, 0.80), r=0.003, bone="hips")
    for l in "LR":
        hombrera(f, l, COBRE, r=0.140, oro=False, pua=(l == "R"))
        E, H = J(f, "aF." + l), J(f, "h." + l)
        b = f.part("munon" + l, "metal", manchado(COBRE, OXIDO, 16, 5, 0.5), k=0.002, bone="aF." + l, h=0.0080)
        b.cyl(E + (H - E) * 0.28, E + (H - E) * 0.88, 0.075, 0.058, r=0.004)
        for q0 in (0.30, 0.86):
            b.tor(E + (H - E) * q0, 0.075 - 0.027 * (q0 - 0.3), 0.008, aim(H - E), col=ORO)
    # yelmo de ojo de buey
    c0 = J(f, "head")
    y = f.part("yelmo", "metal", manchado(VERDIN, COBRE, 12, 4, 0.8), k=0.008, bone="head", h=0.0078)
    y.ell(c0 + V(0, 0.0, 0.130), (0.142, 0.148, 0.155))
    y.cyl(c0 + V(0, 0, -0.045), c0 + V(0, 0, 0.055), 0.158, 0.138, r=0.006, k=0.012)
    y.cyl(c0 + V(0, -0.25, 0.130), c0 + V(0, -0.075, 0.130), 0.078, 0.078, r=0, op="s", k=0.003)
    y.tor(c0 + V(0, -0.128, 0.130), 0.086, 0.017, rot(90, 0, 0), k=0.004, col=ORO)
    y.tor(c0 + V(0, 0, -0.030), 0.158, 0.015, k=0.003, col=ORO)
    for i in range(8):
        a = i / 8 * 2 * math.pi
        y.cyl(c0 + V(0.086 * math.cos(a), -0.128, 0.130 + 0.086 * math.sin(a)), c0 + V(0.086 * math.cos(a), -0.153, 0.130 + 0.086 * math.sin(a)), 0.0095, 0.008, r=0.001, sides=6, col=ORO, k=0.001)
    y.slab([(-0.15, 0.10), (-0.08, 0.17), (0.02, 0.195), (0.12, 0.165), (0.17, 0.06), (0.14, 0.06), (0.09, 0.125), (0.0, 0.145), (-0.08, 0.12)], c=c0 + V(0, 0, 0.125), M=SA, t=0.020, r=0.003, k=0.004)
    d = f.part("fondo", "tela", NEGRO, k=0, bone="head", keep=0.4)
    d.cyl(c0 + V(0, -0.095, 0.130), c0 + V(0, -0.055, 0.130), 0.084, 0.084, r=0.004)
    e = f.part("ojos", "brillo", FRIO, k=0, bone="head", h=0.0065, glow=2.4)
    e.ell(c0 + V(0.030, -0.100, 0.138), (0.015, 0.008, 0.012), rot(0, 14, 0), mir=True)
    g = f.part("rejilla", "metal", ORO, k=0, bone="head", h=0.0070)
    g.cap(c0 + V(0, -0.140, 0.048), c0 + V(0, -0.140, 0.212), 0.0085)
    # proa: escudo
    B = agarre(f, "L") + V(-0.02, -0.075, -0.40)
    s = f.part("proa", "madera", TABLA2, k=0.003, bone="h.L", h=0.0095)

    def tablon(P):
        w = P[:, 2] - B[2] + 0.35 * np.abs(P[:, 0] - B[0])
        k = np.floor(w / 0.085).astype(int)
        c = mixc(liso(TABLA, len(P)), np.asarray(TABLA2, np.float32), np.mod(k * 7, 5) / 5)
        fr = np.mod(w / 0.085, 1)
        return c * (1 - 0.6 * (1 - step(np.minimum(fr, 1 - fr), 0.02, 0.09)))[:, None]
    perfil = [(0.0, 0.98), (0.12, 0.93), (0.27, 0.87), (0.315, 0.74), (0.30, 0.46), (0.23, 0.20), (0.11, 0.035), (0.0, 0.0)]
    for sg in (1, -1):
        u = V(math.cos(math.radians(30)) * sg, math.sin(math.radians(30)), 0)
        n = V(-math.sin(math.radians(30)) * sg * -1, -math.cos(math.radians(30)), 0)
        M = np.column_stack([u, (0, 0, 1), np.cross(u, (0, 0, 1))]).astype(np.float32)
        s.slab(perfil, c=B, M=M, t=0.034, r=0.005, bend=0.30 * sg * -1, col=tablon, k=0.004)
    q = f.part("roda", "metal", manchado(VERDIN, COBRE, 12, 4, 0.8), k=0.006, bone="h.L", h=0.0085)
    q.tube([B + V(0, -0.01, -0.01), B + V(0, -0.035, 0.35), B + V(0, -0.045, 0.72), B + V(0, -0.095, 0.99), B + V(0, -0.075, 1.09)], [0.026, 0.029, 0.030, 0.028, 0.02], n=18)
    q.ell(B + V(0, -0.095, 1.075), (0.044, 0.062, 0.050))
    q.tube([B + V(0, -0.13, 1.085), B + V(0, -0.215, 1.075), B + V(0, -0.265, 1.020)], [0.030, 0.022, 0.004], n=9)
    for z in (0.26, 0.60):
        for sg in (1, -1):
            q.tube([B + V(0.0, -0.030, z), B + V(0.13 * sg, 0.050, z + 0.02), B + V(0.262 * sg, 0.142, z + 0.05)], [0.016, 0.015, 0.014], n=9)
    lapas(f, [(B + V(-0.13, 0.045, 0.42), (-0.5, -0.85, 0), 0.032), (B + V(-0.18, 0.075, 0.37), (-0.5, -0.85, 0), 0.023), (B + V(-0.095, 0.025, 0.355), (-0.5, -0.85, 0), 0.020), (B + V(0.17, 0.065, 0.76), (0.5, -0.85, 0.1), 0.028), (B + V(0.12, 0.040, 0.81), (0.5, -0.85, 0.1), 0.019)], bone="h.L", nombre="lapas_proa")
    a = f.part("algas", "pelo", ALGA, k=0.004, bone="h.L", h=0.0085)
    alga(a, [B + V(0.07, 0.01, 0.58), B + V(0.085, -0.005, 0.42), B + V(0.06, 0.0, 0.24)], 0.028, "h.L")
    alga(a, [B + V(0.11, 0.03, 0.60), B + V(0.14, 0.03, 0.47), B + V(0.12, 0.03, 0.34)], 0.024, "h.L", ALGA2)
    # hacha de abordaje
    G = agarre(f, "R")
    k = f.part("mango", "madera", CUERO2, k=0, bone="h.R", h=0.0080)
    k.cap(G - V(0, 0, 0.24), G + V(0, 0, 0.52), 0.0195)
    x = f.part("hacha", "metal", manchado(hexc("#8c9a96"), OXIDO, 15, 5, 0.55), k=0.004, bone="h.R", h=0.0075, keep=1.4)
    T = G + V(0, 0, 0.46)
    x.slab([(-0.03, -0.045), (0.05, -0.035), (0.13, -0.125), (0.205, -0.150), (0.238, -0.03), (0.236, 0.07), (0.185, 0.165), (0.12, 0.125), (0.05, 0.045), (-0.03, 0.045), (-0.075, 0.020), (-0.165, 0.0), (-0.075, -0.020)], c=T, M=SA, t=0.022, r=0.003)
    P = {"hips": (6, 0, 10), "chest": (6, 0, 8), "head": (-6, 0, -12)}
    ik(f, P, "aU.L", "aF.L", "h.L", (0.20, -0.44, 1.10), (1, 0.3, -0.5), rot(-3, 0, 4))
    ik(f, P, "aU.R", "aF.R", "h.R", (-0.52, -0.22, 1.36), (-1, 0.6, -0.4), rot(-8, -26, 0))
    f.poses["retrato"] = pies(f, P, (-0.17, 0.18), (0.16, -0.10), -30, 14)
    return f


# ---------------------------------------------------------------- sabueso
def sabueso():
    f = Fig("sabueso")
    f.frio = True
    f.bone("body", "root", (0, 0.05, 0.80))
    f.bone("back", "body", (0, 0.28, 0.80))
    f.bone("neck", "body", (0, -0.36, 0.90))
    f.bone("gh", "neck", (0, -0.62, 1.04))
    f.bone("jaw", "gh", (0, -0.70, 1.00))
    f.bone("tail", "back", (0, 0.52, 0.82))
    f.bone("fU.L", "body", (0.115, -0.30, 0.76), True)
    f.bone("fL.L", "fU.L", (0.130, -0.22, 0.44), True)
    f.bone("fF.L", "fL.L", (0.130, -0.27, 0.09), True)
    f.bone("bU.L", "back", (0.110, 0.40, 0.78), True)
    f.bone("bL.L", "bU.L", (0.130, 0.28, 0.46), True)
    f.bone("bF.L", "bL.L", (0.130, 0.50, 0.25), True)
    f.face = ((0, -0.78, 1.04), 0.80, -38)
    CUERO_P = hexc("#2b3230")
    b = f.part("cuerpo", "piel", manchado(CUERO_P, TINTA, 7, 3, 0.8), k=0.055, bone="body", h=0.0100)
    b.ell((0, -0.22, 0.79), (0.158, 0.230, 0.205), rot(12, 0, 0))
    b.ell((0, 0.10, 0.84), (0.105, 0.22, 0.112), rot(-8, 0, 0))
    b.ell((0, 0.36, 0.81), (0.125, 0.175, 0.140), bone="back")
    b.cap((0, -0.32, 0.88), (0, -0.62, 1.03), 0.130, 0.092, bone="neck")
    b.ell((0.115, -0.29, 0.74), (0.070, 0.105, 0.155), rot(10, 0, 0), bone="fU.L", mir=True)
    b.cap((0.122, -0.27, 0.70), (0.130, -0.22, 0.44), 0.060, 0.038, bone="fU.L", mir=True, k=0.03)
    b.cap((0.130, -0.22, 0.44), (0.130, -0.27, 0.11), 0.038, 0.029, bone="fL.L", mir=True, k=0.02)
    b.ell((0.120, 0.37, 0.70), (0.080, 0.125, 0.160), rot(-18, 0, 0), bone="bU.L", mir=True)
    b.cap((0.122, 0.33, 0.66), (0.130, 0.28, 0.46), 0.068, 0.044, bone="bU.L", mir=True, k=0.03)
    b.cap((0.130, 0.28, 0.46), (0.130, 0.50, 0.25), 0.044, 0.028, bone="bL.L", mir=True, k=0.02)
    b.cap((0.130, 0.50, 0.25), (0.130, 0.44, 0.07), 0.030, 0.028, bone="bF.L", mir=True, k=0.02)
    for y, bo in ((-0.285, "fF.L"), (0.425, "bF.L")):
        for i in range(3):
            x = 0.130 + (i - 1) * 0.026
            b.tube([(x, y + 0.02, 0.070), (x, y - 0.050, 0.052), (x, y - 0.095, 0.020)], [0.028, 0.024, 0.014], n=6, bone=bo, mir=True, k=0.012)
    u = f.part("unas", "hueso", hexc("#2a2623"), k=0, bone="fF.L", h=0.0070, keep=0.7)
    for y, bo in ((-0.285, "fF.L"), (0.425, "bF.L")):
        for i in range(3):
            x = 0.130 + (i - 1) * 0.026
            u.tube([(x, y - 0.088, 0.024), (x, y - 0.122, 0.016), (x, y - 0.140, 0.001)], [0.010, 0.008, 0.002], n=5, bone=bo, mir=True)
    # costillar al aire y espinazo
    h = f.part("huesos", "hueso", manchado(mixc(HUESO, CUERO_P, 0.35), mixc(HUESO, ALGA2, 0.7), 12, 4), k=0.010, bone="body", h=0.0080)
    for i in range(6):
        y = -0.27 + i * 0.068
        r = 0.166 - 0.010 * i
        h.tube([(0.022, y - 0.01, 0.965 - 0.010 * i), (r * 0.86, y + 0.010, 0.90 - 0.006 * i), (r * 1.02, y + 0.024, 0.78), (r * 0.62, y + 0.045, 0.655 + 0.018 * i)], [0.012, 0.0135, 0.0125, 0.007], n=11, mir=True)
    for i in range(12):
        t = i / 11
        y = -0.42 + t * 0.92
        z = 0.988 - 0.045 * math.sin(max(0, t - 0.15) * 2.6) + 0.035 * max(0, 0.2 - t)
        bo = "neck" if t < 0.10 else "body" if t < 0.66 else "back"
        h.tube([(0, y, z - 0.02), (0, y + 0.012, z + 0.022), (0, y + 0.032, z + 0.052)], [0.022, 0.017, 0.004], n=5, bone=bo)
    b.ell((0.155, -0.10, 0.79), (0.050, 0.150, 0.105), op="s", mir=True, k=0.02)
    n = f.part("entrana", "tela", NEGRO, k=0, bone="body", keep=0.4)
    n.ell((0, -0.10, 0.80), (0.100, 0.17, 0.115))
    # cabeza de perro de presa: cráneo ancho, belfos, hocico arrugado por el gruñido
    c = f.part("cabeza", "piel", manchado(CUERO_P, TINTA, 9, 6, 0.8), k=0.030, bone="gh", h=0.0075)
    c.ell((0, -0.690, 1.085), (0.108, 0.125, 0.092))
    c.ell((0.066, -0.695, 1.042), (0.048, 0.085, 0.066), mir=True)
    c.cap((0, -0.765, 1.064), (0, -0.918, 1.044), 0.069, 0.049)
    c.ell((0.031, -0.880, 1.021), (0.026, 0.078, 0.029), mir=True, k=0.016)
    c.ell((0.043, -0.796, 1.121), (0.038, 0.034, 0.018), rot(-20, 20, 0), mir=True, k=0.012)
    c.ell((0.052, -0.818, 1.100), (0.024, 0.026, 0.015), rot(0, -20, 0), op="s", mir=True, k=0.008)
    for i in range(5):
        t = 0.30 + 0.155 * i
        y, z, r = -0.765 - 0.153 * t, 1.064 - 0.020 * t, 0.0705 - 0.020 * t
        c.tube([(r * math.sin(g), y + 0.030 * abs(math.sin(g)), z + r * math.cos(g)) for g in np.radians((-82, -45, 0, 45, 82))], 0.0062, n=12, k=0.006)
    c.tube([(0.074, -0.640, 1.140), (0.108, -0.606, 1.196), (0.122, -0.535, 1.214)], [0.034, 0.028, 0.004], n=10, flat=(1, 0.45), mir=True, k=0.012)
    c.ell((0.128, -0.640, 1.200), (0.030, 0.026, 0.030), op="s", k=0.003)
    # comisura: la piel que une las dos quijadas
    c.cap((0.062, -0.715, 1.030), (0.058, -0.735, 0.975), 0.034, 0.028, mir=True, k=0.024)
    c.cap((0.054, -0.770, 1.012), (0.050, -0.768, 0.985), 0.014, 0.012, mir=True, k=0.020)
    j = f.part("quijada", "piel", mixc(CUERO_P, TINTA, 0.4), k=0.018, bone="jaw", h=0.0075)
    j.cap((0.057, -0.700, 0.990), (0.026, -0.880, 0.957), 0.035, 0.025, mir=True)
    j.ell((0, -0.888, 0.954), (0.040, 0.038, 0.023))
    j.ell((0, -0.780, 0.962), (0.050, 0.105, 0.015), col=hexc("#3a1218"))
    l = f.part("lengua", "piel", hexc("#5b2430"), k=0.010, bone="jaw", h=0.0065, keep=0.8)
    l.tube([(0, -0.730, 0.976), (0, -0.820, 0.996), (0.006, -0.890, 0.992), (0.020, -0.935, 0.962), (0.026, -0.940, 0.925)], [0.024, 0.026, 0.025, 0.022, 0.012], n=18, flat=(2, 0.42))
    d = f.part("colmillos", "hueso", mixc(HUESO, hexc("#8d7a4e"), 0.35), k=0, bone="gh", h=0.0055, keep=0.6)
    for x, y, L, r in ((0.031, -0.922, 0.056, 0.0098), (0.010, -0.946, 0.018, 0.0058), (0.021, -0.940, 0.022, 0.0062), (0.037, -0.888, 0.022, 0.0072), (0.040, -0.862, 0.026, 0.0082), (0.043, -0.832, 0.032, 0.0096), (0.046, -0.800, 0.024, 0.0090)):
        d.tube([(x, y, 1.014), (x * 1.05, y - 0.003, 1.014 - L * 0.55), (x * 1.02, y + L * 0.12, 1.012 - L)], [r, r * 0.75, 0.0014], n=5, mir=True)
    for x, y, L, r in ((0.027, -0.905, 0.046, 0.0088), (0.010, -0.918, 0.016, 0.0052), (0.036, -0.868, 0.020, 0.0068), (0.041, -0.838, 0.024, 0.0078), (0.046, -0.806, 0.024, 0.0080)):
        d.tube([(x, y, 0.968), (x * 1.04, y - 0.004, 0.968 + L * 0.55), (x * 1.02, y + L * 0.10, 0.968 + L)], [r, r * 0.75, 0.0014], n=5, mir=True, bone="jaw")
    e = f.part("ojos", "brillo", FRIO, k=0, bone="gh", h=0.0055, glow=2.6, keep=1.3)
    e.ell((0.0515, -0.816, 1.0985), (0.0105, 0.0120, 0.0072), rot(-10, -14, 0), mir=True)
    t = f.part("trufa", "cuero", NEGRO, k=0.006, bone="gh", h=0.0060, keep=0.7)
    t.ell((0, -0.966, 1.062), (0.031, 0.021, 0.021))
    t.ell((0.013, -0.984, 1.058), (0.0075, 0.012, 0.0065), op="s", mir=True, k=0.003)
    # collar de púas con cadena rota
    k = f.part("collar", "metal", OXIDO, k=0.003, bone="neck", h=0.0075)
    M = aim((0, -0.88, 0.42))
    kc = V(0, -0.47, 0.955)
    k.tor(kc, 0.126, 0.020, M, el=(1, 1))
    for i in range(9):
        a = i / 9 * 2 * math.pi
        n_ = M[:, 0] * math.cos(a) + M[:, 1] * math.sin(a)
        k.cap(kc + n_ * 0.135, kc + n_ * 0.205, 0.015, 0.002, col=ACERO2)
    for i in range(5):
        k.tor(kc + V(0.02 + i * 0.010, 0.015 + i * 0.016, -0.175 - i * 0.042), 0.020, 0.0065, rot(90, 0, 90 * (i % 2)), el=(0.75, 1.3))
    # rabo pelado y crin erizada
    b.tube([(0, 0.50, 0.85), (0, 0.66, 0.80), (0, 0.80, 0.66), (0.02, 0.94, 0.64)], [0.036, 0.024, 0.018, 0.004], n=14, bone="tail", k=0.03)
    b.rough(0.006, 17, 5, 3)
    c.rough(0.0035, 24, 7, 3)
    w = f.part("crin", "pelo", manchado(hexc("#171c1b"), hexc("#3c4a45"), 14, 6), k=0.008, bone="body", h=0.0090)
    g = np.random.default_rng(2)
    for i in range(46):
        t = g.random()
        y = -0.60 + t * 0.98
        z = 1.045 - 0.075 * step(np.array([t]), 0.0, 0.35)[0] - 0.02 * t
        bo = "neck" if t < 0.24 else "body" if t < 0.76 else "back"
        L = (0.10 + 0.09 * g.random()) * (1.15 - 0.5 * t)
        x = (g.random() - 0.5) * 0.13
        w.tube([(x, y, z - 0.035 - abs(x) * 0.5), (x * 1.5, y + L * 0.45, z + 0.030), (x * 1.9, y + L * 1.15, z + 0.045 + 0.03 * g.random())], [0.020, 0.015, 0.002], n=6, bone=bo)
    for i in range(7):
        x = (i - 3) * 0.018
        w.tube([(x, -0.66 + 0.01 * (i % 2), 1.150), (x * 1.6, -0.60, 1.200), (x * 2.0, -0.52, 1.205)], [0.016, 0.012, 0.002], n=6, bone="gh")
    P = {"body": (-4, 0, 0), "back": (12, 0, 0), "neck": (14, 0, 10), "gh": (0, 0, 16), "jaw": (19, 0, 0), "tail": (-24, 0, 0)}
    ik(f, P, "fU.L", "fL.L", "fF.L", (0.13, -0.66, 0.24), (0, 1, -0.4), rot(-20, 0, 0))
    ik(f, P, "fU.R", "fL.R", "fF.R", (-0.13, -0.40, 0.09), (0, 1, 0), rot(0, 0, 0))
    ik(f, P, "bU.L", "bL.L", "bF.L", (0.14, 0.68, 0.26), (0, -1, 0), rot(10, 0, 0))
    ik(f, P, "bU.R", "bL.R", "bF.R", (-0.14, 0.40, 0.25), (0, -1, 0), rot(0, 0, 0))
    f.poses["retrato"] = P
    return f


# ---------------------------------------------------------------- nigromante
def fuego_frio(c, h):
    A, B, C = (np.asarray(hexc(x), np.float32) for x in ("#c8fff0", "#2ee6bd", "#0a6a78"))
    return lambda P: mixc(mixc(liso(A, len(P)), B, step(P[:, 2], c[2] - h * 0.05, c[2] + h * 0.35)), C, step(P[:, 2], c[2] + h * 0.35, c[2] + h * 0.95))


def nigromante():
    f = adulto("nigromante", 0.94, 1.08)
    f.frio = True
    G, G2 = hexc("#22323a"), hexc("#0e161b")
    calzas(f, NEGRO)
    t = cuerpo_tela(f, franjas(G, [], sombra=(G2, 1.1, 0.4)), falda=0.92, vuelo=0.20, pliegues=0.10, manga=1.2)
    for l in "LR":
        E, H = J(f, "aF." + l), J(f, "h." + l)
        L = np.linalg.norm(H - E)
        t.rev([(0, 0.02), (0.060, 0.03), (0.085, L * 0.5), (0.160, L * 1.05), (0.146, L * 1.06), (0.064, L * 0.55), (0, 0.10)], c=E, M=aim(H - E), r=0.003, bone="aF." + l, k=0.02, wave=(6, 0.08, 0.4, L * 0.4, L))
    jirones(t, 0.325, 0.10, 14, 0.30, seed=6)
    # peto de costillas y collar de vértebras
    c = f.part("costillas", "hueso", manchado(HUESO, mixc(HUESO, ALGA2, 0.7), 14, 3), k=0.010, bone="chest", h=0.0080)
    for i in range(5):
        z = (1.40 - i * 0.062) * f.z
        w = 0.150 + 0.010 * i - 0.004 * i * i
        c.tube([(0.022, -0.150, z - 0.02), (w * 0.75, -0.140, z), (w * 1.10, -0.045, z + 0.035)], [0.012, 0.014, 0.008], n=10, mir=True)
    c.cap((0, -0.150, 1.42 * f.z), (0, -0.148, 1.12 * f.z), 0.016, 0.010)
    for l in "LR":
        s = 1 if l == "L" else -1
        S = J(f, "aU." + l)
        craneo(f, HUESO, 0.0, 0, bone="chest", o=S + V(0.045 * s, -0.020, 0.0), esc=0.72)
    tela2 = f.part("estola", "tela", franjas(hexc("#1d4a48"), [(0.40, 0.42, COBRE), (0.44, 0.45, COBRE)], sombra=(G2, 0.9, 0.35)), k=0.003, bone="hips", h=0.0085)
    tela2.slab([(-0.085, 0.02), (0.085, 0.02), (0.110, -0.72), (0.05, -0.80), (0.0, -0.74), (-0.06, -0.82), (-0.110, -0.72)], c=(0, -0.140, 1.12), M=rot(-13, 0, 0) @ FR, t=0.014, r=0.002)
    cinto(f, t, hebilla=COBRE, grosor=0.022)
    # cabeza: calavera con cuernos bajo capucha
    craneo(f, HUESO, 0.022, 1.25)
    capucha(f, franjas(G, [], sombra=(G2, 1.70, 1.50)), r1=0.250, z1=-0.17, pico=0.12, borde=COBRE)
    c0 = J(f, "head")
    k = f.part("cuernos", "hueso", hexc("#3a322c"), k=0.004, bone="head", h=0.0080)
    k.tube([c0 + V(0.090, 0.0, 0.215), c0 + V(0.185, 0.03, 0.285), c0 + V(0.215, 0.02, 0.400), c0 + V(0.150, -0.03, 0.510)], [0.034, 0.030, 0.021, 0.002], n=18, mir=True)
    guantes(f, HUESO, "hueso", L="abierta", esc=0.74)
    # báculo: cráneo de cabra con fuego frío
    g = agarre(f, "R")
    a = f.part("baculo", "madera", hexc("#2a2422"), k=0.006, bone="h.R", h=0.0080)
    a.tube([g - V(0, 0, 1.02), g + V(0.010, 0, -0.4), g + V(-0.010, 0, 0.3), g + V(0, 0, 0.62)], [0.016, 0.020, 0.019, 0.024], n=14)
    T = g + V(0, 0, 0.70)
    b = f.part("remate", "hueso", manchado(HUESO, mixc(HUESO, ALGA2, 0.6), 14, 3), k=0.010, bone="h.R", h=0.0078)
    b.ell(T, (0.060, 0.070, 0.062))
    b.cap(T + V(0, -0.03, -0.01), T + V(0, -0.115, -0.095), 0.045, 0.022)
    b.ell(T + V(0.034, -0.050, 0.0), 0.021, op="s", mir=True)
    b.tube([T + V(0.040, 0.01, 0.045), T + V(0.125, 0.04, 0.115), T + V(0.165, 0.02, 0.235), T + V(0.105, -0.01, 0.330)], [0.024, 0.021, 0.015, 0.002], n=16, mir=True, col=hexc("#4a4038"))
    e = f.part("ojos_b", "brillo", FRIO, k=0, bone="h.R", h=0.0065, glow=2.2)
    e.ell(T + V(0.034, -0.056, 0.0), 0.0115, mir=True)
    F0 = T + V(0, 0.01, 0.08)
    fl = f.part("llama_b", "brillo", fuego_frio(F0, 0.32), k=0.02, bone="h.R", h=0.0085, glow=1.2)
    llama(fl, F0, 0.066, 0.32, "h.R", 6)
    H = J(f, "h.L")
    K = H + V(0, -0.085, -0.085)
    fm = f.part("llama_m", "brillo", fuego_frio(K, 0.24), k=0.02, bone="h.L", h=0.0085, glow=1.2)
    llama(fm, K, 0.052, 0.24, "h.L", 5, seed=4, d=(0, -1, 0.05))
    q = {"hips": (4, 0, 8), "chest": (12, 0, 8), "head": (-8, 0, -16)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.42, -0.34, 1.34), (-1, 0.5, -0.7), rot(4, -5, 0))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.36, -0.50, 1.36), (1, 0.4, -0.8), rot(-88, 0, 0))
    f.poses["retrato"] = pies(f, q, (-0.12, 0.03), (0.13, -0.08), -14, 18)
    return f


# ---------------------------------------------------------------- gárgola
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


def gargola():
    f = adulto("gargola", 1.12, 0.94)
    f.frio = True
    P1, P2 = hexc("#56625c"), hexc("#26302f")
    a, z = f.a, f.z
    f.bone("al.L", "chest", (0.10, 0.10, 1.40 * z), True)
    f.bone("cola", "hips", (0, 0.10, 0.96 * z))

    def piedra(P):
        o = mixc(liso(P1, len(P)), np.asarray(P2, np.float32), 0.8 * step(fbm(P, 7, 2), 0.0, 0.35))
        return mixc(o, np.asarray(COBRE, np.float32), 0.55 * step(fbm(P * np.array([1, 1, 0.3], np.float32), 13, 6), 0.05, 0.4))
    p = f.part("cuerpo", "roca", piedra, k=0.04, bone="chest", h=0.0095)
    p.ell((0, 0.0, 1.36 * z), (0.215 * a, 0.150, 0.165 * z))
    p.ell((0.095, -0.085, 1.40 * z), (0.105, 0.075, 0.085), mir=True, k=0.02)
    p.ell((0, 0.0, 1.13 * z), (0.140 * a, 0.105, 0.150 * z), k=0.05)
    for zz in (1.06, 1.14, 1.22):
        p.ell((0.044, -0.092, zz * z), (0.042, 0.026, 0.034), mir=True, k=0.010)
    p.ell((0, 0, 0.985 * z), (0.145 * a, 0.110, 0.090))
    p.cap((0, 0.02, 1.45 * z), (0, -0.05, 1.60 * z), 0.105, 0.082)
    for l, s in (("L", 1), ("R", -1)):
        S, E, H = J(f, "aU." + l), J(f, "aF." + l), J(f, "h." + l)
        p.ell(S, (0.092, 0.092, 0.096), bone="aU." + l)
        p.cap(S, E, 0.070, 0.050, bone="aU." + l)
        p.ell(S + (E - S) * 0.5 + V(0, -0.02, 0), (0.062, 0.066, 0.095), bone="aU." + l, k=0.02)
        p.cap(E, H, 0.056, 0.038, bone="aF." + l)
        p.ell(E + (H - E) * 0.3, (0.064, 0.064, 0.092), aim(H - E), bone="aF." + l, k=0.02)
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        p.cap(U, K, 0.105, 0.060, bone="lU." + l)
        p.cap(K, A, 0.062, 0.036, bone="lL." + l)
        for i in range(3):
            x = (i - 1) * 0.034
            p.tube([A + V(x * 0.4, 0, -0.03), A + V(x, -0.085, -0.055), A + V(x * 1.5, -0.150, -0.080)], [0.032, 0.026, 0.020], n=6, bone="ft." + l, k=0.01)
            p.tube([A + V(x * 1.5, -0.150, -0.080), A + V(x * 1.7, -0.200, -0.085), A + V(x * 1.75, -0.222, -0.105)], [0.018, 0.012, 0.002], n=5, bone="ft." + l, k=0.004, col=P2)
        p.tube([A + V(0, 0.02, -0.03), A + V(0, 0.075, -0.07), A + V(0, 0.095, -0.105)], [0.028, 0.018, 0.003], n=5, bone="ft." + l, col=P2)
    garra(p, f, "R", 1.25)
    garra(p, f, "L", 1.25)
    c = J(f, "head")
    p.ell(c + V(0, 0.0, 0.135), (0.102, 0.122, 0.104), bone="head")
    p.cap(c + V(0, -0.070, 0.092), c + V(0, -0.150, 0.068), 0.070, 0.054, bone="head", k=0.024)
    p.ell(c + V(0.046, -0.112, 0.170), (0.056, 0.046, 0.023), rot(-16, 24, 0), mir=True, bone="head", k=0.012)
    p.ell(c + V(0.074, -0.085, 0.098), (0.032, 0.050, 0.020), rot(0, 20, 0), mir=True, bone="head", k=0.012)
    p.ell(c + V(0.048, -0.136, 0.137), (0.027, 0.032, 0.017), rot(0, -20, 0), op="s", mir=True, bone="head", k=0.006)
    # nariz chata de murciélago y hocico arrugado
    p.ell(c + V(0, -0.200, 0.092), (0.036, 0.016, 0.024), rot(-24, 0, 0), bone="head", k=0.008)
    p.ell(c + V(0.015, -0.216, 0.090), (0.0085, 0.012, 0.012), rot(0, 26, 0), op="s", mir=True, bone="head", k=0.004)
    for i in range(3):
        p.tube([c + V(x, -0.150 - 0.018 * i - 0.10 * abs(x), 0.134 - 0.011 * i - 0.30 * abs(x)) for x in (-0.050, -0.022, 0, 0.022, 0.050)], 0.0075, n=8, bone="head", k=0.006)
    # quijada abierta con colmillos
    p.cap(c + V(0, -0.02, 0.02), c + V(0, -0.132, -0.022), 0.060, 0.040, bone="head", k=0.014)
    p.ell(c + V(0, -0.160, 0.022), (0.048, 0.062, 0.015), rot(14, 0, 0), op="s", bone="head", k=0.005)
    p.tube([c + V(0.085, 0.0, 0.13), c + V(0.175, 0.035, 0.190), c + V(0.225, 0.075, 0.300)], [0.036, 0.034, 0.003], n=10, mir=True, bone="head", flat=(1, 0.45))
    d = f.part("colmillos", "hueso", HUESO, k=0, bone="head", h=0.0060, keep=0.7)
    for x, y, L in ((0.034, -0.186, 0.044), (0.014, -0.198, 0.018), (0.047, -0.155, 0.022)):
        d.tube([c + V(x, y, 0.040), c + V(x * 1.04, y - 0.004, 0.040 - L * 0.6), c + V(x, y + 0.004, 0.040 - L)], [0.0085, 0.006, 0.001], n=5, mir=True)
    for x, y, L in ((0.041, -0.158, 0.050), (0.022, -0.170, 0.018)):
        d.tube([c + V(x, y, -0.002), c + V(x * 1.10, y - 0.006, L * 0.6), c + V(x * 1.06, y - 0.002, L)], [0.0085, 0.006, 0.001], n=5, mir=True)
    p.tube([(0, 0.08, 0.98 * z), (0, 0.30, 0.86), (0.04, 0.52, 0.92), (0.06, 0.66, 1.10)], [0.060, 0.040, 0.026, 0.014], n=16, bone="cola")
    p.slab([(-0.06, 0), (0, 0.13), (0.06, 0), (0, -0.05)], c=(0.06, 0.67, 1.12), M=rot(20, 0, 0) @ FR, t=0.02, r=0.004, bone="cola")
    p.rough(0.006, 16, 4, 3)
    k = f.part("cuernos", "roca", P2, k=0.004, bone="head", h=0.0085)
    k.tube([c + V(0.060, -0.02, 0.205), c + V(0.115, 0.02, 0.300), c + V(0.105, 0.09, 0.390), c + V(0.055, 0.17, 0.410)], [0.034, 0.030, 0.020, 0.002], n=16, mir=True)
    for i in range(5):
        k.tube([(0, 0.105 - 0.012 * abs(i - 1), (1.50 - i * 0.105) * z), (0, 0.165, (1.52 - i * 0.105) * z), (0, 0.205, (1.555 - i * 0.105) * z)], [0.030, 0.022, 0.003], n=5, bone="chest")
    o = f.part("ojos", "brillo", FRIO, k=0, bone="head", h=0.0060, glow=2.6)
    o.ell(c + V(0.0475, -0.137, 0.1365), (0.0135, 0.012, 0.0080), rot(0, -20, 0), mir=True)
    # grilletes
    m = f.part("grilletes", "metal", OXIDO, k=0.002, bone="aF.L", h=0.0078)
    for l in "LR":
        E, H = J(f, "aF." + l), J(f, "h." + l)
        w = E + (H - E) * 0.80
        m.cyl(w - (H - E) * 0.10, w + (H - E) * 0.10, 0.058, 0.054, r=0.004, bone="aF." + l)
        for i in range(4):
            m.tor(w + V(0.0, 0.055, -0.035 - i * 0.040), 0.018, 0.006, rot(90, 0, 90 * (i % 2)), el=(0.75, 1.3), bone="aF." + l)
    t = f.part("trapo", "tela", manchado(hexc("#4a3b33"), TINTA, 8), k=0.004, bone="hips", h=0.0090)
    t.rev([(0.150, 1.02 * z), (0.172, 1.02 * z), (0.185, 0.90 * z), (0.170, 0.90 * z)], c=(0, 0, 0), el=(1.06, 0.80), r=0.004)
    for y, an in ((-0.140, -7), (0.140, 8)):
        t.slab([(-0.095, 0.02), (0.095, 0.02), (0.085, -0.34), (0.03, -0.42), (-0.01, -0.35), (-0.05, -0.44), (-0.085, -0.33)], c=(0, y, 0.95 * z), M=rot(an, 0, 0) @ FR, t=0.014, r=0.002)
    # alas de murciélago
    S = V(0.10, 0.10, 1.40 * z)
    Eb, W = S + V(0.34, 0.20, 0.30), S + V(0.62, 0.06, 0.70)
    C = dict(piel=P1, piel2=P2, mem=hexc("#3f6f66"), mem2=hexc("#13201f"), cuerno=HUESO)
    n0 = len(f.parts)
    ala(f, S, Eb, W, [W + V(0.66, 0.30, 0.16), W + V(0.62, 0.42, -0.42), W + V(0.30, 0.42, -0.82), W + V(-0.10, 0.34, -0.98)], S + V(0.02, 0.06, -0.34), C, 0.42, 0.16, mir=False)
    hoja, hue = f.parts[-1], f.parts[-2]
    if hoja.name != "membrana":
        hoja, hue = hue, hoja
    hoja.bone = "al.L"
    for x in hue.ops:
        x.bone = "al.L"
    from sdf import Prim
    esp = np.array([-1, 1, 1], np.float32)
    for x in list(hue.ops):
        hue.ops.append(Prim(lambda P, g=x.f: g(P * esp), (-x.hi[0], x.lo[1], x.lo[2]), (-x.lo[0], x.hi[1], x.hi[2]), x.k, x.op, "al.R", x.col, x.glow))
    f.hoja("membrana_R", "membrana", hoja.v * esp, hoja.f[:, ::-1], hoja.c, bone="al.R")
    q = {"hips": (26, 0, 0), "chest": (16, 0, 0), "head": (-34, 0, -10), "cola": (-20, 0, 10), "al.L": (0, -10, 0), "al.R": (0, 10, 0)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.42, -0.56, 1.26), (-1, 0.6, 0), rot(-50, 0, -10))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.40, -0.50, 1.00), (1, 0.6, 0), rot(-30, 0, 10))
    ik(f, q, "lU.R", "lL.R", "ft.R", (-0.17, 0.42, 0.42), (-0.4, -1, 0), rot(38, 0, -10))
    ik(f, q, "lU.L", "lL.L", "ft.L", (0.18, 0.05, 0.36), (0.4, -1, 0), rot(16, 0, 10))
    f.poses["retrato"] = q
    return f


def ancla(p, c, esc, bone, M=None, col=None):
    """Ancla con argolla; c es el centro de la cruz, la caña sube."""
    M = np.eye(3) if M is None else np.asarray(M, float)
    c = np.asarray(c, float)
    W = lambda x, y, z: c + M @ V(x, y, z) * esc
    kw = dict(bone=bone, **({"col": col} if col is not None else {}))
    p.cap(W(0, 0, 0), W(0, 0, 0.62), 0.034 * esc, 0.026 * esc, **kw)
    p.cap(W(-0.20, 0, 0.50), W(0.20, 0, 0.50), 0.022 * esc, **kw)
    p.tube([W(-0.34, 0, 0.20), W(-0.27, 0, 0.04), W(-0.14, 0, -0.06), W(0, 0, -0.09), W(0.14, 0, -0.06), W(0.27, 0, 0.04), W(0.34, 0, 0.20)], np.array([0.016, 0.030, 0.036, 0.042, 0.036, 0.030, 0.016]) * esc, n=20, **kw)
    for s in (1, -1):
        p.slab([(-0.075, -0.03), (0.055, -0.045), (0.075, 0.16), (-0.02, 0.05)] if s > 0 else [(0.075, -0.03), (0.02, 0.05), (-0.075, 0.16), (-0.055, -0.045)], c=W(0.30 * s, 0, 0.09), M=(M @ rot(0, 0, 0) @ FR).astype(np.float32), t=0.060 * esc, r=0.004, **kw) if False else p.cap(W(0.31 * s, 0, 0.12), W(0.40 * s, 0, 0.27), 0.052 * esc, 0.004 * esc, **kw)
        p.cap(W(0.31 * s, 0, 0.12), W(0.20 * s, 0, 0.17), 0.044 * esc, 0.006 * esc, **kw)
    p.tor(W(0, 0, 0.68), 0.070 * esc, 0.017 * esc, (M @ rot(90, 0, 0)).astype(np.float32), **kw)


def cadena(p, pts, r, bone, col=None, n=None):
    s = spline(np.asarray(pts, float), 60)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s, axis=0), axis=1))]
    m = int(L[-1] / (r * 2.5)) if n is None else n
    kw = {"col": col} if col is not None else {}
    for i in range(m):
        u = (i + 0.5) / m * L[-1]
        c = np.array([np.interp(u, L, s[:, k]) for k in range(3)])
        c2 = np.array([np.interp(min(u + 0.01, L[-1]), L, s[:, k]) for k in range(3)])
        d = c2 - c if np.linalg.norm(c2 - c) > 1e-5 else V(0, 0, 1)
        A = aim(d, up=(0.3, 1, 0.2))
        M = np.column_stack([A[:, 2], A[:, 0], A[:, 1]]) if i % 2 else np.column_stack([A[:, 2], A[:, 1], -A[:, 0]])
        p.tor(c, r, r * 0.34, M.astype(np.float32), el=(1.35, 0.80), bone=bone, **kw)


# ---------------------------------------------------------------- gigante hundido
def gigante():
    f = Fig("gigante")
    f.frio = True
    f.bone("hips", "root", (0, 0.05, 1.00))
    f.bone("chest", "hips", (0, 0.05, 1.40))
    f.bone("head", "chest", (0, -0.26, 2.02))
    f.bone("aU.L", "chest", (0.52, 0.0, 1.92), True)
    f.bone("aF.L", "aU.L", (0.78, 0.06, 1.38), True)
    f.bone("h.L", "aF.L", (0.88, -0.12, 0.86), True)
    f.bone("lU.L", "hips", (0.24, 0.02, 0.92), True)
    f.bone("lL.L", "lU.L", (0.28, -0.02, 0.50), True)
    f.bone("ft.L", "lL.L", (0.29, 0.03, 0.12), True)
    f.a = f.z = 1.0
    f.face = ((0, -0.36, 2.10), 1.05)
    PI = hexc("#66786c")
    p = f.part("cuerpo", "piel", manchado(PI, mixc(PI, TINTA, 0.7), 5, 3, 0.8), k=0.09, bone="chest", h=0.0130)
    p.ell((0, 0.04, 1.72), (0.440, 0.300, 0.300))
    p.ell((0, -0.06, 1.26), (0.385, 0.330, 0.330))
    p.ell((0.20, -0.145, 1.815), (0.235, 0.135, 0.120), mir=True, k=0.10)
    p.ell((0, 0.16, 1.98), (0.330, 0.220, 0.170))
    p.cap((0, 0.0, 1.98), (0, -0.24, 2.06), 0.190, 0.135)
    p.ell((0, 0.06, 0.98), (0.300, 0.240, 0.170), bone="hips")
    for l, s in (("L", 1), ("R", -1)):
        S, E, H = J(f, "aU." + l), J(f, "aF." + l), J(f, "h." + l)
        p.ell(S, (0.200, 0.195, 0.200), bone="aU." + l)
        p.cap(S, E, 0.150, 0.110, bone="aU." + l)
        p.cap(E, H, 0.125, 0.085, bone="aF." + l)
        p.ell(E + (H - E) * 0.35, (0.150, 0.145, 0.210), aim(H - E), bone="aF." + l, k=0.04)
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        p.cap(U, K, 0.200, 0.135, bone="lU." + l)
        p.cap(K, A, 0.140, 0.105, bone="lL." + l)
        p.ell(A + V(0.01 * s, -0.09, -0.045), (0.120, 0.200, 0.080), bone="ft." + l)
        for i in range(4):
            p.ell(A + V((i - 1.5) * 0.056 + 0.01 * s, -0.27 + 0.012 * abs(i - 1), -0.065), (0.036, 0.050, 0.040), bone="ft." + l, k=0.02)
    mano(p, f, "R", esc=1.75)
    mano(p, f, "L", esc=1.75)
    p.rough(0.014, 7, 5, 3)
    p.ell((0.20, -0.36, 1.32), (0.115, 0.120, 0.150), op="s", k=0.015)
    q = f.part("costillas", "hueso", manchado(HUESO, mixc(HUESO, ALGA2, 0.6), 9), k=0.008, bone="chest", h=0.0115)
    for i in range(4):
        z = 1.42 - i * 0.068
        q.tube([(0.090, -0.340, z - 0.02), (0.20, -0.330, z), (0.32, -0.235, z + 0.03)], [0.016, 0.021, 0.014], n=8)
    n = f.part("hueco", "tela", NEGRO, k=0, bone="chest", keep=0.4)
    n.ell((0.20, -0.255, 1.32), (0.13, 0.09, 0.165))
    craneo(f, mixc(PI, ALGA2, 0.35), 0.022, 1.3, o=J(f, "head") + V(0, -0.05, -0.09), esc=1.72, cuello=False)
    # algas, percebes
    a = f.part("algas", "pelo", ALGA, k=0.006, bone="head", h=0.0110)
    g = np.random.default_rng(9)
    c0 = J(f, "head")
    for i in range(16):
        t0 = -0.6 + i / 15 * 4.3
        c = c0 + V(0.120 * math.cos(t0), 0.02 + 0.135 * math.sin(t0), 0.225)
        L = 0.24 + 0.22 * g.random()
        alga(a, [c0 + V(0.03 * math.cos(t0), 0.02 + 0.03 * math.sin(t0), 0.310), c, c + V(0.04 * math.cos(t0), 0.05 * math.sin(t0), -L * 0.5), c + V(0.05 * math.cos(t0), 0.08 * math.sin(t0) + 0.02, -L)], 0.036, "head", ALGA if i % 2 else ALGA2, plano=1 if abs(math.sin(t0)) > 0.6 else 0)
    lapas(f, [((-0.42, -0.06, 2.09), (-0.5, -0.2, 0.85), 0.030), ((-0.47, -0.03, 2.075), (-0.7, 0.1, 0.7), 0.024), ((-0.38, -0.02, 2.105), (-0.2, 0.2, 1), 0.021), ((-0.44, 0.03, 2.09), (-0.5, 0.2, 0.85), 0.018)])
    # tablones y cuadernas de barco como coraza
    b = f.part("tablas", "madera", TABLA, k=0.002, bone="chest", h=0.0120)
    S = J(f, "aU.L")
    for i in range(4):
        b.box(S + V(0.045 + 0.030 * i, 0, 0.215 - 0.095 * i), (0.155, 0.215 - 0.015 * i, 0.021), 0.006, rot(0, 24 + i * 15, 0), bone="aU.L", col=mixc(TABLA, TABLA2, (i % 2) * 0.7))
    t = f.part("faldon", "tela", manchado(hexc("#5b5142"), TINTA, 5), k=0.01, bone="hips", h=0.0120)
    t.rev([(0.30, 1.10), (0.335, 1.10), (0.385, 0.66), (0.360, 0.66)], c=(0, 0.02, 0), el=(1.0, 0.84), wave=(8, 0.07, 0.4, 1.1, 0.6), r=0.004)
    jirones(t, 0.375, 0.64, 11, 0.30, el=(1, 0.84), seed=4, w=0.045)
    r = f.part("maromas", "tela", SOGA, k=0.003, bone="hips", h=0.0110)
    for z in (1.08, 1.125, 1.17):
        r.tor((0, 0.01, z), 1.0, 0.026, rot(3, 2, 0), el=(0.375, 0.325))
    m = f.part("anclas", "metal", manchado(hexc("#4d504e"), OXIDO, 7, 3, 0.9), k=0.010, bone="hips", h=0.0110)
    ancla(m, (-0.27, -0.33, 0.62), 0.62, "hips", rot(-6, 4, 14))
    cadena(m, [(-0.27, -0.33, 1.08), (0.0, -0.38, 1.10), (0.30, -0.26, 1.12)], 0.030, "hips")
    # mástil como garrote
    G = agarre(f, "R") + V(0.018, -0.030, 0)
    v = f.part("mastil", "madera", TABLA, k=0.004, bone="h.R", h=0.0125)
    v.cap(G - V(0, 0, 0.45), G + V(0, 0, 1.35), 0.055, 0.105)
    v.cyl(G + V(0, 0, 1.30), G + V(0, 0, 1.44), 0.112, 0.085, r=0.02, sides=7)
    for (dx, dy, z, L) in ((1, 0.2, 1.10, 0.20), (-0.7, -0.7, 1.22, 0.19), (0.1, 1, 0.98, 0.17), (-0.9, 0.5, 0.90, 0.16), (0.6, -0.9, 0.86, 0.17)):
        d = V(dx, dy, 0.25) / np.linalg.norm(V(dx, dy, 0.25))
        v.cap(G + V(0, 0, z), G + V(0, 0, z) + d * (0.09 + L), 0.034, 0.010, col=TABLA2)
    h = f.part("zunchos", "metal", OXIDO, k=0.002, bone="h.R", h=0.0110)
    for z in (0.62, 1.02, 1.28):
        rr = 0.055 + 0.050 * (z + 0.45) / 1.8
        h.cyl(G + V(0, 0, z - 0.025), G + V(0, 0, z + 0.025), rr + 0.014, rr + 0.014, r=0.004)
    P = {"hips": (6, 0, 6), "chest": (14, 0, 4), "head": (-14, 0, -8)}
    ik(f, P, "aU.R", "aF.R", "h.R", (-0.72, -0.50, 1.34), (-1, 0.4, -0.4), rot(-16, -24, 0))
    ik(f, P, "aU.L", "aF.L", "h.L", (0.72, -0.48, 1.06), (1, 0.4, 0), rot(-26, 0, 8))
    ik(f, P, "lU.R", "lL.R", "ft.R", (-0.33, 0.24, 0.12), (-0.3, -1, 0), rot(0, 0, -22))
    ik(f, P, "lU.L", "lL.L", "ft.L", (0.32, -0.16, 0.12), (0.3, -1, 0), rot(0, 0, 14))
    f.poses["retrato"] = P
    return f


# ---------------------------------------------------------------- capitanes
def sargazo():
    f = adulto("sargazo", 1.42, 1.16)
    f.frio = True
    z = f.z
    calzas(f, TINTA, bota=CUERO2, alta=0.80, ancho=1.25)
    p = f.part("brazos", "piel", manchado(AHOGADO, mixc(AHOGADO, TINTA, 0.7), 7), k=0.03, bone="aU.L", h=0.0095)
    p.ell((0, 0, 1.36 * z), (0.255, 0.165, 0.185 * z), bone="chest")
    p.ell((0.115, -0.105, 1.40 * z), (0.125, 0.080, 0.095), bone="chest", mir=True, k=0.02)
    p.ell((0, -0.03, 1.13 * z), (0.215, 0.170, 0.180), bone="chest", k=0.05)
    p.cap((-0.20, 0.03, 1.47 * z), (0.20, 0.03, 1.47 * z), 0.100, bone="chest")
    for l in "LR":
        S, E, H = J(f, "aU." + l), J(f, "aF." + l), J(f, "h." + l)
        p.ell(S, 0.118, bone="aU." + l)
        p.cap(S, E, 0.092, 0.070, bone="aU." + l)
        p.ell(S + (E - S) * 0.5 + V(0, -0.02, 0), (0.092, 0.096, 0.135), bone="aU." + l)
        p.cap(E, H, 0.076, 0.052, bone="aF." + l)
        p.ell(E + (H - E) * 0.3, (0.088, 0.088, 0.125), aim(H - E), bone="aF." + l)
    mano(p, f, "R", True, esc=1.12)
    mano(p, f, "L", True, esc=1.12)
    t = f.part("mandil", "cuero", manchado(hexc("#3d2a24"), TINTA, 7), k=0.02, bone="hips", h=0.0095)
    t.rev([(0.225, 1.10 * z), (0.248, 1.10 * z), (0.330, 0.42 * z), (0.310, 0.42 * z)], c=(0, 0, 0), el=(1, 0.80), wave=(8, 0.06, 0.3, 1.1 * z, 0.4 * z), r=0.004)
    jirones(t, 0.325, 0.42 * z, 11, 0.28, seed=3, w=0.032)
    t.slab([(-0.15, -0.35), (0.15, -0.35), (0.13, 0.13), (-0.13, 0.13)], c=(0, -0.196, 1.28 * z), M=rot(4, 0, 0) @ FR, t=0.020, r=0.004, bend=-1.2, bone="chest")
    b = f.part("cinto", "cuero", CUERO2, k=0.003, bone="hips", h=0.0090)
    b.rev([(0.232, 1.115 * z), (0.262, 1.115 * z), (0.262, 1.045 * z), (0.232, 1.045 * z)], el=(1, 0.82), r=0.004)
    m = f.part("cadenas", "metal", manchado(hexc("#5b5e60"), OXIDO, 9, 3, 0.8), k=0.006, bone="chest", h=0.0085)
    cadena(m, [(0.24, 0.02, 1.52 * z), (0.12, -0.190, 1.42 * z), (-0.08, -0.215, 1.24 * z), (-0.22, -0.150, 1.10 * z)], 0.026, "chest")
    cadena(m, [(-0.24, 0.02, 1.52 * z), (-0.12, -0.190, 1.42 * z), (0.08, -0.215, 1.24 * z), (0.22, -0.150, 1.10 * z)], 0.026, "chest")
    m.cyl((0, -0.190, 1.075 * z), (0, -0.232, 1.075 * z), 0.066, 0.058, r=0.004, sides=6, bone="hips", col=ORO)
    for l in "LR":
        hombrera(f, l, HIERRO, r=0.158, oro=False, pua=True)
        brazal(f, l, HIERRO, codo=False, puno=False)
    c0 = J(f, "head")
    vacio(f, ojos=FRIO, r=(0.088, 0.092, 0.120))
    capucha(f, manchado(hexc("#2e3f2a"), ALGA2, 9), r1=0.300, z1=-0.24, pico=0.05)
    a = f.part("algas", "pelo", ALGA, k=0.006, bone="head", h=0.0090)
    g = np.random.default_rng(2)
    for i in range(30):
        t0 = g.random() * 6.28
        k = 0.4 + 0.6 * g.random()
        c = c0 + V(0.138 * math.cos(t0) * k, 0.015 + 0.150 * math.sin(t0) * k, 0.115 + 0.150 * math.sqrt(1 - k * k * 0.98))
        if math.sin(t0) < -0.55 and k > 0.7:
            continue
        L = 0.24 + 0.24 * g.random()
        o = V(math.cos(t0), math.sin(t0), 0)
        alga(a, [c, c + o * 0.045 + V(0, 0, -L * 0.25), c + o * 0.075 + V(0, 0, -L * 0.65), c + o * 0.085 + V(0, 0, -L)], 0.026, "head", ALGA if i % 3 else ALGA2, plano=1 if abs(math.sin(t0)) > 0.6 else 0)
    # ancla-hacha
    G = agarre(f, "R")
    v = f.part("asta", "madera", TABLA2, k=0.002, bone="h.R", h=0.0090)
    v.cap(G - V(0, 0, 0.70), G + V(0, 0, 1.00), 0.026)
    n = f.part("ancla", "metal", manchado(hexc("#666a6b"), OXIDO, 9, 3, 0.7), k=0.008, bone="h.R", h=0.0090, keep=1.3)
    T = G + V(0, 0, 1.02)
    n.cyl(T - V(0, 0, 0.16), T + V(0, 0, 0.08), 0.046, 0.054, r=0.006, sides=6)
    n.tube([T + V(-0.42, 0, -0.34), T + V(-0.36, 0, -0.10), T + V(-0.20, 0, 0.06), T + V(0, 0, 0.11), T + V(0.20, 0, 0.06), T + V(0.36, 0, -0.10), T + V(0.42, 0, -0.34)], [0.010, 0.040, 0.050, 0.060, 0.050, 0.040, 0.010], n=24)
    for s in (1, -1):
        n.slab([(0.10, 0.10), (0.30, 0.02), (0.47, -0.17), (0.53, -0.36), (0.36, -0.20), (0.20, -0.05), (0.08, 0.02)][:: 1] if s > 0 else [(-0.10, 0.10), (-0.08, 0.02), (-0.20, -0.05), (-0.36, -0.20), (-0.53, -0.36), (-0.47, -0.17), (-0.30, 0.02)], c=T, M=FR, t=0.022, r=0.004, col=hexc("#9aa3a2"))
    n.cap(T + V(0, 0, 0.10), T + V(0, 0, 0.30), 0.030, 0.003)
    q = {"hips": (6, 0, -10), "chest": (10, 0, -10), "head": (-8, 0, 14)}
    Rm = rot(4, 44, -14)
    HR = V(-0.36, -0.44, 1.20)
    gR, gL = agarre(f, "R") - J(f, "h.R"), agarre(f, "L") - J(f, "h.L")
    ik(f, q, "aU.R", "aF.R", "h.R", HR, (-1, 0.4, -0.5), Rm)
    ik(f, q, "aU.L", "aF.L", "h.L", HR + Rm @ gR + Rm @ V(0, 0, 1) * 0.56 - Rm @ gL, (1, 0.4, -0.7), Rm)
    f.poses["retrato"] = pies(f, q, (-0.17, 0.22), (0.15, -0.14), -30, 14)
    return f


def farera():
    f = adulto("farera", 0.92, 1.22)
    f.frio = True
    z = f.z
    G, G2 = hexc("#8fa7a2"), hexc("#243b3f")
    calzas(f, NEGRO)
    t = cuerpo_tela(f, franjas(G, [(0.175, 0.205, COBRE), (0.225, 0.236, COBRE)], sombra=(G2, 1.30, 0.35)), falda=1.0, vuelo=0.30, pliegues=0.11, manga=1.0, ancho=0.94)
    for l in "LR":
        E, H = J(f, "aF." + l), J(f, "h." + l)
        L = np.linalg.norm(H - E)
        t.rev([(0, 0.0), (0.056, 0.02), (0.085, L * 0.45), (0.200, L * 1.25), (0.186, L * 1.26), (0.064, L * 0.5), (0, 0.08)], c=E, M=aim(H - E), r=0.003, bone="aF." + l, k=0.02, wave=(6, 0.10, 0.4, L * 0.4, L * 1.2))
    c = f.part("corset", "metal", manchado(COBRE, VERDIN2, 12, 4, 0.7), k=0.006, bone="chest", h=0.0078)
    c.like(t, 0.012, ((-0.30, -0.3, 1.03 * z), (0.30, 0.3, 1.30 * z)))
    for a in (-30, 0, 30):
        s = math.radians(a)
        c.tube([(0.145 * math.sin(s), -0.128 * math.cos(s), 1.04 * z), (0.140 * math.sin(s), -0.125 * math.cos(s), 1.16 * z), (0.175 * math.sin(s), -0.138 * math.cos(s), 1.30 * z)], 0.008, n=10, col=ORO)
    g_ = f.part("collar", "metal", COBRE, k=0.004, bone="chest", h=0.0078)
    g_.rev([(0.070, 1.555 * z), (0.180, 1.640 * z), (0.200, 1.640 * z), (0.215, 1.470 * z), (0.200, 1.440 * z), (0.120, 1.500 * z)], c=(0, 0.03, 0), el=(1.0, 0.80), wave=(9, 0.05, 0.2, 1.5 * z, 1.64 * z), r=0.003)
    g_.slab([(0, -0.25), (0.13, 0.30), (-0.13, 0.30)], c=(0, -0.10, 1.50 * z), M=FR, t=0.30, op="s", k=0.006)
    c0 = J(f, "head")
    vacio(f, ojos=FRIO, r=(0.080, 0.086, 0.118))
    v = f.part("velo", "tela", franjas(hexc("#a9bcb6"), [], sombra=(G2, 1.35 * z, 0.5)), k=0.02, bone="head", h=0.0090)
    v.rev([(0, 0.262), (0.075, 0.250), (0.118, 0.190), (0.130, 0.10), (0.140, -0.02), (0.205, -0.20), (0.300, -0.72), (0.286, -0.72), (0.190, -0.20), (0.126, -0.02), (0.117, 0.10), (0.105, 0.185), (0.065, 0.236), (0, 0.247)], c=c0 + V(0, 0.015, 0), el=(1.0, 0.98), wave=(10, 0.09, 0.4, -0.05, -0.7), r=0.003)
    v.slab([(0.072, 0.175), (0.050, 0.205), (-0.050, 0.205), (-0.072, 0.175), (-0.080, 0.06), (-0.17, -0.16), (-0.42, -0.85), (0.42, -0.85), (0.17, -0.16), (0.080, 0.06)], c=c0 + V(0, -0.25, 0), M=FR, t=0.50, op="s", k=0.008)
    jirones(v, 0.292, c0[2] - 0.72, 10, 0.22, el=(1, 0.98), seed=5, bone="head", c=(0, 0.015))
    # corona de faro: jaula con fuego frío y puntas
    k = f.part("corona", "metal", manchado(COBRE, ORO, 12, 3, 0.8), k=0.004, bone="head", h=0.0075)
    b0 = c0 + V(0, 0.01, 0.250)
    k.cyl(b0 - V(0, 0, 0.03), b0 + V(0, 0, 0.018), 0.100, 0.094, r=0.004, sides=8)
    for i in range(8):
        a = i * math.pi / 4 + 0.39
        o = V(math.cos(a), math.sin(a), 0)
        k.tube([b0 + o * 0.092, b0 + o * 0.092 + V(0, 0, 0.10), b0 + o * 0.080 + V(0, 0, 0.185)], 0.0085, n=6)
        k.cap(b0 + o * 0.100, b0 + o * 0.215 + V(0, 0, 0.095), 0.015, 0.002, col=ORO)
    k.rev([(0, 0.32), (0.018, 0.29), (0.045, 0.250), (0.108, 0.200), (0.112, 0.180), (0.0, 0.180)], c=b0, r=0.003)
    k.cap(b0 + V(0, 0, 0.30), b0 + V(0, 0, 0.42), 0.012, 0.002, col=ORO)
    F0 = b0 + V(0, 0, 0.035)
    fl = f.part("faro", "brillo", fuego_frio(F0, 0.17), k=0.02, bone="head", h=0.0080, glow=1.5)
    fl.ell(F0 + V(0, 0, 0.03), (0.050, 0.050, 0.040))
    llama(fl, F0, 0.055, 0.155, "head", 5)
    guantes(f, HUESO, "hueso", L="abierta", esc=0.72)
    # báculo: linterna de barco con cadena
    G0 = agarre(f, "R")
    a = f.part("baculo", "metal", manchado(VERDIN2, COBRE, 9, 3, 0.7), k=0.006, bone="h.R", h=0.0080)
    a.tube([G0 - V(0, 0, 1.16), G0, G0 + V(0, 0, 0.70), G0 + V(0.02, -0.04, 0.88), G0 + V(0.02, -0.17, 0.94), G0 + V(0.02, -0.25, 0.86)], [0.016, 0.018, 0.018, 0.018, 0.016, 0.008], n=24)
    C = G0 + V(0.02, -0.25, 0.66)
    cadena(a, [C + V(0, 0, 0.20), C + V(0, 0, 0.115)], 0.016, "h.R")
    a.rev([(0, 0.115), (0.02, 0.105), (0.080, 0.065), (0.080, 0.055), (0, 0.055)], c=C, r=0.003)
    a.cyl(C - V(0, 0, 0.085), C - V(0, 0, 0.065), 0.075, 0.075, r=0.004, sides=6)
    for i in range(6):
        t0 = i * math.pi / 3
        a.cap(C + V(0.066 * math.cos(t0), 0.066 * math.sin(t0), -0.07), C + V(0.066 * math.cos(t0), 0.066 * math.sin(t0), 0.06), 0.0065)
    l2 = f.part("linterna", "brillo", FRIO, k=0.01, bone="h.R", h=0.0085, glow=1.4)
    l2.ell(C - V(0, 0, 0.01), (0.044, 0.044, 0.050))
    H = J(f, "h.L")
    K = H + V(0, -0.085, -0.085)
    fm = f.part("llama_m", "brillo", fuego_frio(K, 0.28), k=0.02, bone="h.L", h=0.0085, glow=1.2)
    llama(fm, K, 0.055, 0.28, "h.L", 5, seed=4, d=(0, -1, 0.05))
    q = {"hips": (0, 0, 6), "chest": (-2, 0, 6), "head": (6, 0, -10)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.46, -0.32, 1.42), (-1, 0.5, -0.7), rot(2, -4, 0))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.46, -0.44, 1.52), (1, 0.4, -0.8), rot(-88, 0, 0))
    f.poses["retrato"] = pies(f, q, (-0.11, 0.02), (0.12, -0.04), -10, 12)
    return f


def anclas():
    f = adulto("anclas", 1.86, 1.36)
    f.frio = True
    z = f.z
    calzas(f, TINTA, bota=CUERO2, alta=0.80, ancho=1.7)
    HI = manchado(hexc("#6f7f7c"), VERDIN2, 8, 4, 0.8)
    m = cuerpo_tela(f, hexc("#3f4a4c"), mat="malla", falda=0.30, vuelo=0.14, nombre="cota", manga=1.6)
    for l in "LR":
        S, E, H = J(f, "aU." + l), J(f, "aF." + l), J(f, "h." + l)
        m.cap(S, E, 0.130, 0.105, bone="aU." + l)
        m.cap(E, H, 0.105, 0.080, bone="aF." + l)
    peto(f, m, hexc("#7d8a88"), oro=False)
    pz = [q for q in f.parts if q.name == "peto"][0]
    pz.ell((0, -0.02, 1.30 * z), (0.345, 0.225, 0.235), k=0.05)
    pz.ell((0, -0.03, 1.12 * z), (0.310, 0.225, 0.190), k=0.05)
    pz.col = HI
    for x in pz.ops:
        x.col = None
    g = grebas(f, hexc("#7d8a88"))
    for l in "LR":
        hombrera(f, l, hexc("#7d8a88"), r=0.215, oro=False, pua=True)
        brazal(f, l, hexc("#7d8a88"))
        E, H = J(f, "aF." + l), J(f, "h." + l)
        b = f.part("bra" + l, "metal", HI, k=0.004, bone="aF." + l, h=0.0100)
        b.cyl(E + (H - E) * 0.12, E + (H - E) * 0.92, 0.120, 0.098, r=0.006)
    guantes(f, hexc("#4c5557"), "metal", esc=1.55)
    c0 = J(f, "head")
    vacio(f, ojos=FRIO, r=(0.092, 0.095, 0.120))
    y = f.part("yelmo", "metal", HI, k=0.005, bone="head", h=0.0080)
    y.rev([(0, 0.330), (0.070, 0.318), (0.125, 0.260), (0.146, 0.17), (0.146, 0.04), (0.165, -0.03), (0.150, -0.03), (0.130, 0.04), (0.13, 0.17), (0.11, 0.245), (0, 0.300)], c=c0, el=(0.98, 1.08), r=0.003)
    y.slab([(-0.105, 0.128), (0, 0.108), (0.105, 0.128), (0.100, 0.162), (0, 0.146), (-0.100, 0.162)], c=c0 + V(0, -0.15, 0), M=FR, t=0.14, op="s", k=0.003)
    for i in range(4):
        y.box(c0 + V(0.026 + 0.022 * i, -0.15, 0.045 - 0.003 * i), (0.0055, 0.08, 0.036), 0.0, op="s", mir=True, k=0.002)
    k = f.part("cuernos", "hueso", hexc("#4a4038"), k=0.004, bone="head", h=0.0088)
    k.tube([c0 + V(0.120, 0.0, 0.215), c0 + V(0.250, 0.0, 0.250), c0 + V(0.330, -0.02, 0.370), c0 + V(0.300, -0.07, 0.520)], [0.048, 0.043, 0.030, 0.003], n=18, mir=True)
    t = f.part("tela", "tela", manchado(hexc("#1f4a48"), TINTA, 6), k=0.004, bone="hips", h=0.0100)
    for yy, an in ((-0.255, -7), (0.24, 8)):
        t.slab([(-0.155, 0.02), (0.155, 0.02), (0.170, -0.58), (0.07, -0.70), (0.0, -0.60), (-0.09, -0.72), (-0.170, -0.58)], c=(0, yy, 1.02 * z), M=rot(an, 0, 0) @ FR, t=0.020, r=0.003)
    a = f.part("anclas", "metal", manchado(hexc("#565a5b"), OXIDO, 8, 3, 0.8), k=0.008, bone="h.R", h=0.0100, keep=1.2)
    for l, dz in (("R", 0.0), ("L", 0.0)):
        H = agarre(f, l) + V(0, -0.02, 0)
        s = 1 if l == "L" else -1
        cadena(a, [H + V(0, 0, 0.12), H, H + V(0.02 * s, -0.02, -0.16), H + V(0.03 * s, -0.02, -0.34)], 0.036, "h." + l)
        ancla(a, H + V(0.03 * s, -0.02, -0.90), 0.80, "h." + l, rot(0, 0, 24 * s))
    a2 = f.part("ancla_e", "metal", manchado(hexc("#565a5b"), OXIDO, 8, 3, 0.8), k=0.010, bone="chest", h=0.0110)
    ancla(a2, (0, 0.30, 1.02 * z), 1.15, "chest", rot(6, 168, 0))
    cadena(a2, [(0.36, 0.10, 1.56 * z), (0.16, -0.235, 1.42 * z), (-0.12, -0.262, 1.20 * z), (-0.34, -0.10, 1.02 * z)], 0.036, "chest")
    lapas(f, [((-0.50, -0.05, 1.60 * z), (-0.6, -0.3, 0.8), 0.045), ((-0.56, 0.05, 1.575 * z), (-0.8, 0.1, 0.6), 0.034), ((0.10, -0.232, 1.36 * z), (0.3, -1, 0.1), 0.032), ((0.15, -0.215, 1.32 * z), (0.4, -1, 0), 0.024)])
    q = {"hips": (4, 0, 6), "chest": (8, 0, 4), "head": (-8, 0, -8)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.80, -0.34, 1.66), (-1, 0.5, -0.4), rot(-18, -10, 0))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.72, -0.40, 1.34), (1, 0.5, -0.4), rot(-10, 0, 8))
    f.poses["retrato"] = pies(f, q, (-0.17, 0.14), (0.16, -0.14), -26, 16)
    return f


BRUMARIOS = {"ahogado": ahogado, "arponero": arponero, "sabueso": sabueso, "hachero": hachero, "nigromante": nigromante, "gargola": gargola, "gigante": gigante, "sargazo": sargazo, "farera": farera, "anclas": anclas}
