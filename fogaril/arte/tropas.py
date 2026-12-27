"""Tropas del jugador, fantasía medieval: acero, grana y oro. Las caras van en sombra."""
from adulto import *

ROBLE = hexc("#6d4a2c")
VERDE = hexc("#3e4a2c")
AZUL = hexc("#2b2f45")
MARMOL = hexc("#8f8778")


# ---------------------------------------------------------------- armas
def espada(f, lado="R", largo=0.80, ancho=0.030, guarda=0.105, pomo=ORO, plano=SA, bone=None):
    b = bone or "h." + lado
    g = agarre(f, lado)
    h = f.part("hoja" + lado, "metal", hexc("#c4c7cf"), k=0.002, bone=b, h=0.0065, keep=1.3)
    c = g + V(0, 0, 0.066)
    h.slab([(-ancho, 0), (ancho, 0), (ancho * 0.80, largo * 0.84), (0, largo), (-ancho * 0.80, largo * 0.84)], c=c, M=plano, t=0.013, r=0.003)
    h.tube([c, c + V(0, 0, largo * 0.90)], [0.011, 0.007], n=2)
    m = f.part("guarda" + lado, "metal", pomo, k=0.006, bone=b, h=0.0065)
    u = plano[:, 0].astype(float)
    m.tube([c - u * guarda + V(0, 0, 0.018), c, c + u * guarda + V(0, 0, 0.018)], [0.013, 0.011, 0.013], n=8)
    m.cyl(c + V(0, 0, -0.012), c + V(0, 0, 0.022), 0.022, 0.018, r=0.003, sides=6)
    m.cyl(g + V(0, 0, -0.105), g + V(0, 0, -0.070), 0.024, 0.021, r=0.006, sides=6)
    q = f.part("puno" + lado, "cuero", CUERO2, k=0, bone=b, h=0.007)
    q.cap(g + V(0, 0, -0.075), g + V(0, 0, 0.060), 0.0145)
    return h


def heraldica(c, esc=1.0, campo=GRANA, figura=ORO, tabla=True):
    """Escudo de la Guarda: hexágono con llama sobre campo partido."""
    c = np.asarray(c, np.float32)

    def col(P):
        u, v = (P[:, 0] - c[0]) / esc, (P[:, 2] - c[2]) / esc
        o = liso(campo, len(P))
        o = mixc(o, np.asarray(GRANA2, np.float32), 0.85 * step(u, -0.004, 0.004))
        h = hexagono(u, v)
        o = mixc(o, np.asarray(figura, np.float32), banda(h, 0.105, 0.128, 0.004))
        # llama de tres puntas
        w = 0.052 * np.clip((0.085 - v) / 0.15, 0, 1) ** 0.65 * (v > -0.075)
        w = w * (1 + 0.25 * np.sin(v * 60 + np.sign(u) * 1.2))
        ll = step(w - np.abs(u + 0.010 * np.sin(v * 38)), 0.0, 0.006)
        o = mixc(o, np.asarray(figura, np.float32), ll)
        if tabla:
            k = np.abs(np.mod(u + 0.031, 0.062) - 0.031)
            o = o * (1 - 0.35 * (1 - step(k, 0.0015, 0.005)))[:, None]
        return o
    return col


def escudo_redondo(f, r=0.285, lado="L"):
    b = "h." + lado
    c = agarre(f, lado) + V(0, -0.045, 0.01)
    M = aim((0, -1, 0))
    e = f.part("escudo", "madera", heraldica(c), k=0.002, bone=b, h=0.0085)
    e.rev([(0, 0.055), (r * 0.40, 0.048), (r * 0.80, 0.020), (r, -0.004), (r, -0.020), (r * 0.80, 0.004), (r * 0.40, 0.032), (0, 0.038)], c=c, M=M, r=0.002)
    m = f.part("herraje", "metal", ACERO2, k=0.003, bone=b, h=0.0080)
    m.tor(c - V(0, -0.012, 0), r, 0.0135, M)
    m.copa(c + V(0, -0.038, 0), (0.066, 0.066, 0.060), M, t=0.012, z0=-0.1)
    for i in range(12):
        a = i / 12 * 2 * math.pi
        m.ell(c + V(math.cos(a) * r * 0.93, -0.012, math.sin(a) * r * 0.93), 0.011)
    return e


def escudo_cometa(f, lado="L", alto=0.62, ancho=0.235):
    """Escudo de caballero, con punta."""
    b = "h." + lado
    c = agarre(f, lado) + V(0, -0.050, 0.02)
    pts = [(0, 0.24), (ancho * 0.6, 0.235), (ancho, 0.19), (ancho * 0.96, 0.0), (ancho * 0.72, -0.20), (0, -(alto - 0.24)), (-ancho * 0.72, -0.20), (-ancho * 0.96, 0.0), (-ancho, 0.19), (-ancho * 0.6, 0.235)]
    e = f.part("escudo", "esmalte", heraldica(c, 1.15, tabla=False), k=0.002, bone=b, h=0.0085)
    e.slab(pts, c=c, M=FR, t=0.022, r=0.004, bend=-1.5)
    m = f.part("canto", "metal", ORO, k=0.002, bone=b, h=0.0080)
    P = np.array(pts + [pts[0]])
    m.tube([c + V(x, 1.5 * x * x, z) for x, z in P], 0.0125, n=60)
    return e


def alabarda(f, lado="R", abajo=0.95, arriba=0.95):
    b = "h." + lado
    g = agarre(f, lado)
    p = f.part("asta", "madera", ROBLE, k=0.0, bone=b, h=0.0075)
    p.cap(g - V(0, 0, abajo), g + V(0, 0, arriba), 0.0165)
    T = g + V(0, 0, arriba)
    m = f.part("alabarda", "metal", hexc("#b3b6bf"), k=0.003, bone=b, h=0.0070, keep=1.4)
    m.slab([(0.0, -0.10), (0.05, -0.075), (0.115, -0.155), (0.205, -0.125), (0.235, 0.01), (0.205, 0.135), (0.125, 0.115), (0.05, 0.055), (0.0, 0.08)], c=T, M=SA, t=0.017, r=0.004)
    m.slab([(0.0, -0.03), (0.0, 0.045), (-0.075, 0.035), (-0.165, -0.045), (-0.090, -0.012)], c=T, M=SA, t=0.017, r=0.003)
    m.slab([(-0.022, 0.08), (0.022, 0.08), (0.030, 0.17), (0.0, 0.42), (-0.030, 0.17)], c=T, M=SA, t=0.015, r=0.002)
    m.tube([T + V(0, 0, 0.07), T + V(0, 0, 0.40)], [0.013, 0.004], n=2)
    m.cyl(T - V(0, 0, 0.17), T + V(0, 0, 0.12), 0.023, 0.021, r=0.003, sides=6, col=ACERO2)
    m.cyl(g - V(0, 0, abajo + 0.05), g - V(0, 0, abajo - 0.05), 0.010, 0.022, r=0.003, col=ACERO2)
    n = f.part("banderin", "tela", franjas(GRANA, []), k=0.0, bone=b, h=0.0080)
    for i, (dz, L) in enumerate(((-0.21, 0.40), (-0.24, 0.30))):
        n.tube([T + V(0, 0.015, dz), T + V(0.02, 0.09, dz - 0.08 - 0.02 * i), T + V(-0.01, 0.10 + 0.03 * i, dz - 0.20), T + V(0.03, 0.17, dz - L)], [0.020, 0.030, 0.034, 0.016], n=14, flat=(0, 0.28), col=ORO if i else GRANA)
    n.cyl(T - V(0, 0, 0.255), T - V(0, 0, 0.195), 0.024, 0.024, r=0.004, col=ORO)
    return m


def lanza(f, lado="R", abajo=0.75, arriba=1.55, r=0.021, bander=True):
    b = "h." + lado
    g = agarre(f, lado)
    p = f.part("lanza", "madera", lambda P: mixc(liso(LINO, len(P)), np.asarray(GRANA, np.float32), step(np.sin(P[:, 2] * 22 + np.arctan2(P[:, 1] - g[1], P[:, 0] - g[0])), -0.1, 0.1)), k=0, bone=b, h=0.0080)
    p.tube([g - V(0, 0, abajo), g, g + V(0, 0, arriba)], [r * 1.25, r * 1.15, r * 0.7], n=8)
    m = f.part("moharra", "metal", hexc("#c4c7cf"), k=0.003, bone=b, h=0.0070, keep=1.3)
    T = g + V(0, 0, arriba)
    m.cyl(T - V(0, 0, 0.05), T + V(0, 0, 0.05), 0.022, 0.017, r=0.002)
    m.slab([(-0.012, 0), (0.012, 0), (0.042, 0.09), (0, 0.30), (-0.042, 0.09)], c=T + V(0, 0, 0.03), M=SA, t=0.016, r=0.002)
    m.tube([T, T + V(0, 0, 0.29)], [0.013, 0.004], n=2)
    m.rev([(0.02, 0.10), (0.095, 0.02), (0.098, 0.005), (0.03, 0.06)], c=g + V(0, 0, 0.09), r=0.003, col=ORO)
    if bander:
        n = f.part("pendon", "tela", lambda P: mixc(liso(GRANA, len(P)), np.asarray(ORO, np.float32), banda(hexagono(P[:, 1] - g[1] - 0.17, P[:, 2] - T[2] + 0.22), 0.055, 0.073, 0.004)), k=0, bone=b, h=0.0085)
        n.slab([(-0.012, 0.0), (-0.012, -0.29), (-0.28, -0.24), (-0.55, -0.30), (-0.42, -0.17), (-0.58, -0.04), (-0.30, -0.05)], c=T - V(0, 0, 0.07), M=SA, t=0.012, r=0.002)
        amp = lambda P: np.sin((P[:, 1] - g[1]) * 16) * step(P[:, 1] - g[1], 0.0, 0.25)
        w = n.ops[-1].f
        n.ops[-1].f = lambda P: w(P + np.column_stack([0.030 * amp(P), 0 * P[:, 1], 0 * P[:, 2]]).astype(np.float32)) * 0.8
        n.ops[-1].lo[0] -= 0.05
        n.ops[-1].hi[0] += 0.05
    return p


def saco(p, c, r, col=None, n=(0, 0, 1)):
    """Costal amarrado."""
    kw = {} if col is None else {"col": col}
    c = np.asarray(c, float)
    M = aim(n)
    p.ell(c, r, M, k=0.012, **kw)
    t = c + M[:, 2] * r[2] * 0.92
    p.cyl(t, t + M[:, 2] * 0.055, 0.022, 0.045, r=0.008, k=0.03, **kw)


# ---------------------------------------------------------------- porteador
def porteador():
    f = adulto("porteador", 0.98, 0.98)
    calzas(f, PARDO, bota=CUERO)
    t = cuerpo_tela(f, franjas(LANA, [], sombra=(PARDO, 0.80, 0.55)), falda=0.32, vuelo=0.085, pliegues=0.06)
    v = f.part("chaleco", "lana", mixc(LINO, LANA, 0.35), k=0.0, bone="chest", h=0.0085)
    v.like(t, 0.016, ((-0.215, -0.3, 0.88), (0.215, 0.3, 1.50)))
    v.slab([(-0.022, -0.7), (0.022, -0.7), (0.055, 0.2), (-0.055, 0.2)], c=(0, -0.2, 1.30), M=FR, t=0.36, op="s", k=0.004)
    cinto(f, t, bolsa=True, grosor=0.020)
    vacio(f, y=-0.025, r=(0.074, 0.074, 0.104))
    capucha(f, franjas(mixc(GRANA, GRANA2, 0.45), [], sombra=(GRANA2, 1.55, 1.36)), r1=0.225, z1=-0.15, pico=0.05, borde=mixc(CUERO, LANA, 0.4))
    for l in "LR":
        brazal(f, l, CUERO2, "cuero", codo=False, puno=False)
    guantes(f)
    # armazón y carga
    a = f.part("armazon", "madera", ROBLE, k=0.004, bone="chest", h=0.0085)
    for x in (0.165, -0.165):
        a.tube([(x, 0.165, 0.86), (x, 0.175, 1.40), (x * 1.06, 0.20, 1.98)], 0.017, n=6)
        a.tube([(x, 0.165, 0.90), (x, 0.40, 0.89)], 0.016, n=3)
    for z in (0.90, 1.18, 1.48, 1.90):
        a.cap((-0.20, 0.172, z), (0.20, 0.172, z), 0.014)
    s = f.part("sacos", "tela", LINO, k=0.010, bone="chest", h=0.0095)
    saco(s, (0.02, 0.325, 1.055), (0.205, 0.150, 0.165), n=(0.25, 0.1, 1))
    saco(s, (-0.09, 0.325, 1.33), (0.165, 0.140, 0.140), LANA, n=(-0.4, 0.3, 1))
    s.rough(0.007, 9, 3)
    b = f.part("barril", "madera", franjas(ROBLE, [(-0.17, -0.145, ACERO2), (-0.085, -0.06, ACERO2), (0.06, 0.085, ACERO2), (0.145, 0.17, ACERO2)], eje=0), k=0.002, bone="chest", h=0.0085)
    b.rev([(0, -0.215), (0.105, -0.215), (0.137, -0.07), (0.137, 0.07), (0.105, 0.215), (0, 0.215)], c=(0.0, 0.325, 1.665), M=aim((1, 0, 0.03)), r=0.004)
    o = f.part("manta", "lana", lambda P: mixc(liso(GRANA, len(P)), np.asarray(LINO, np.float32), np.maximum(banda(P[:, 0], -0.13, -0.10), banda(P[:, 0], 0.10, 0.13))), k=0.004, bone="chest", h=0.0085)
    o.cap((-0.25, 0.27, 1.875), (0.25, 0.27, 1.885), 0.070)
    o.cap((0.13, 0.36, 1.39), (0.215, 0.36, 1.24), 0.055, col=VERDE)
    c = f.part("cuerdas", "tela", mixc(LINO, CUERO, 0.4), k=0.002, bone="chest", h=0.0070)
    for x in (-0.12, 0.13):
        c.tube([(x, 0.19, 1.86), (x, 0.32, 1.815), (x, 0.455, 1.72), (x, 0.468, 1.55), (x, 0.462, 1.32), (x, 0.476, 1.10), (x, 0.40, 0.93), (x, 0.20, 0.90)], 0.0085, n=30)
    k = f.part("cacharros", "metal", mixc(ORO, CUERO, 0.35), k=0.004, bone="chest", h=0.0075)
    k.rev([(0, -0.055), (0.055, -0.045), (0.078, 0.0), (0.072, 0.045), (0.062, 0.045), (0.066, 0.0), (0, -0.04)], c=(-0.255, 0.30, 1.14), r=0.003)
    k.tor((-0.255, 0.30, 1.195), 0.058, 0.006, rot(90, 0, 40))
    co = f.part("correas", "cuero", CUERO2, k=0.0, bone="chest", h=0.0075)
    for x in (0.115, -0.115):
        co.tube([(x, -0.128, 1.37), (x * 1.05, -0.134, 1.27), (x * 1.2, -0.105, 1.12), (x * 1.3, 0.10, 1.02)], 0.018, n=16, flat=(1, 0.6))
    g = agarre(f, "R")
    y = f.part("cayado", "madera", ROBLE, k=0.006, bone="h.R", h=0.0080)
    y.tube([g - V(0, 0, 0.98), g + V(0.012, 0, -0.3), g + V(-0.01, 0, 0.35), g + V(0.0, 0, 0.62), g + V(0.02, -0.06, 0.73), g + V(0.0, -0.14, 0.72)], [0.017, 0.019, 0.019, 0.022, 0.024, 0.012], n=22)
    q = {"hips": (8, 0, 0), "chest": (13, 0, -4), "head": (-14, 0, -10)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.36, -0.36, 1.10), (-1, 0.6, -0.4), rot(4, 0, 0))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.13, -0.30, 1.30), (1, 0.2, -0.9), rot(70, 0, 30))
    f.poses["retrato"] = pies(f, q, (-0.13, 0.16), (0.13, -0.14), -14, 10)
    return f


# ---------------------------------------------------------------- recluta
def recluta():
    f = adulto("recluta")
    calzas(f, PARDO)
    t = cuerpo_tela(f, franjas(GRANA, [], sombra=(GRANA2, 0.95, 0.70)), falda=0.30, vuelo=0.070, acolchado=True)
    cinto(f, t, bolsa=True, grosor=0.012)
    vacio(f)
    cofia(f)
    yelmo_nasal(f, oro=False)
    for l in "LR":
        brazal(f, l, CUERO, "cuero", codo=False, puno=False)
        s = 1 if l == "L" else -1
        h = f.part("hombro" + l, "cuero", CUERO, k=0.003, bone="aU." + l, h=0.0080)
        S = J(f, "aU." + l)
        h.copa(S + V(0.010 * s, 0, 0.0), (0.100, 0.104, 0.108), aim((0.62 * s, 0, 0.80)), t=0.011, z0=0.0)
        h.copa(S + V(0.034 * s, 0, -0.050), (0.090, 0.096, 0.095), aim((0.80 * s, 0, 0.6)), t=0.010, z0=0.05, col=CUERO2)
    guantes(f)
    escudo_redondo(f)
    espada(f, "R", 0.70)
    q = {"hips": (4, 0, -14), "chest": (6, 0, -10), "head": (-4, 0, 20)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.42, -0.12, 1.20), (-1, 0.7, -0.5), rot(10, -24, 30))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.17, -0.42, 1.22), (1, 0.2, -0.8), rot(-6, 0, -4))
    f.poses["retrato"] = pies(f, q, (-0.20, 0.17), (0.17, -0.16), -34, 8)
    return f


def tabardo(f, base, col=None, z1=0.62, ancho=0.125, off=0.013):
    """Sobrevesta: paño al frente y a la espalda, con el emblema."""
    zc = 1.28 * f.z

    def pinta(P):
        o = liso(GRANA, len(P))
        o = mixc(o, np.asarray(GRANA2, np.float32), 0.6 * (1 - step(P[:, 2], 0.70, 1.0)))
        u, v = P[:, 0], P[:, 2] - zc
        o = mixc(o, np.asarray(ORO, np.float32), banda(hexagono(u, v), 0.060, 0.074, 0.003) * (P[:, 1] < 0))
        w = 0.030 * np.clip((0.050 - v) / 0.09, 0, 1) ** 0.65 * (v > -0.045)
        o = mixc(o, np.asarray(ORO, np.float32), step(w - np.abs(u + 0.006 * np.sin(v * 60)), 0.0, 0.004) * (P[:, 1] < 0))
        return mixc(o, np.asarray(ORO, np.float32), np.maximum(banda(np.abs(u), ancho * f.a - 0.018, ancho * f.a - 0.006, 0.003), banda(P[:, 2], z1 + 0.012, z1 + 0.026, 0.003)))
    p = f.part("tabardo", "tela", col or pinta, k=0.006, bone="chest", h=0.0080)
    w = ancho * f.a
    p.like(base, off, ((-w, -0.3, 0.98 * f.z), (w, 0.3, 1.50 * f.z)))
    # el faldón va pegado al vuelo de la cota y solo cuelga suelto por debajo de ella
    p.like(base, off + 0.004, ((-w * 1.02, -0.45, 0.76 * f.z), (w * 1.02, 0.45, 1.02 * f.z)), bone="hips")
    M = np.column_stack([(1, 0, 0), (0, 0, 1), (0, -1, 0)]).astype(np.float32)
    for sy in (-1, 1):
        P = np.column_stack([np.zeros(90), sy * np.linspace(0.05, 0.40, 90), np.full(90, 0.79 * f.z)]).astype(np.float32)
        y0 = P[np.argmin(np.abs(base.dist(P) - off - 0.004)), 1]
        p.slab([(-w * 1.0, 0.05), (w * 1.0, 0.05), (w * 1.06, z1 - 0.77), (w * 0.5, z1 - 0.80), (-w * 0.5, z1 - 0.755), (-w * 1.06, z1 - 0.79)], c=(0, y0, 0.77 * f.z), M=rot(8 * sy, 0, 0) @ M, t=0.013, r=0.003, bend=1.1 * sy * -1 * -1, bone="hips")
    return p


# ---------------------------------------------------------------- alabardero
def alabardero():
    f = adulto("alabardero", 1.06, 1.02)
    calzas(f, hexc("#3a3436"))
    grebas(f, ACERO)
    m = cuerpo_tela(f, ACERO2, mat="malla", falda=0.27, vuelo=0.055, nombre="cota")
    t = tabardo(f, m)
    cinto(f, m, bolsa=False, grosor=0.026)
    vacio(f)
    cofia(f)
    capacete(f)
    for l in "LR":
        hombrera(f, l, oro=False)
        brazal(f, l, ACERO)
    guantes(f, ACERO2, "metal")
    alabarda(f)
    q = {"hips": (0, 0, 6), "chest": (2, 0, 6), "head": (0, 0, -14)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.42, -0.30, 1.24), (-1, 0.4, -0.7), rot(3, -4, 6))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.31, -0.06, 1.05), (1, 0.7, 0), rot(20, 20, 40))
    f.poses["retrato"] = pies(f, q, (-0.18, 0.05), (0.19, -0.06), -26, 26)
    return f


# ---------------------------------------------------------------- arquero
def arco(f, lado="L"):
    """Arco largo. En reposo apunta hacia -y; la cuerda cambia si la pose está tensa."""
    b = "h." + lado
    g = agarre(f, lado)
    p = f.part("arco", "madera", lambda P: mixc(liso(ROBLE, len(P)), np.asarray(CUERO2, np.float32), 1 - step(np.abs(P[:, 2] - g[2]), 0.06, 0.075)), k=0.003, bone=b, h=0.0070, keep=1.3)
    tip = 0.80
    for s in (1, -1):
        p.tube([g, g + V(0, -0.012, 0.18 * s), g + V(0, 0.055, 0.50 * s), g + V(0, 0.175, 0.74 * s), g + V(0, 0.165, 0.83 * s)], [0.019, 0.018, 0.014, 0.010, 0.007], n=20)
        p.cyl(g + V(0, 0.168, 0.76 * s), g + V(0, 0.168, 0.79 * s), 0.012, 0.012, r=0.002, col=HUESO)
    A = {s: g + V(0, 0.172, 0.775 * s) for s in (1, -1)}
    c1 = f.part("cuerda", "tela", LINO, k=0, bone=b, h=0.0060, keep=0.8)
    c1.ver = lambda q: not (q or {}).get("_tensa")
    c1.cap(A[1], A[-1], 0.0045)
    N = g + V(0, 0.60, 0.0)
    c2 = f.part("cuerda_t", "tela", LINO, k=0, bone=b, h=0.0060, keep=0.8)
    c2.ver = lambda q: bool((q or {}).get("_tensa"))
    c2.cap(A[1], N, 0.0045).cap(A[-1], N, 0.0045)
    x = f.part("flecha", "madera", LINO, k=0.0, bone=b, h=0.0060, keep=0.8)
    x.ver = c2.ver
    x.cap(N, g + V(0.0, -0.20, 0.02), 0.0065)
    x.slab([(0.0, 0.10), (0.020, 0.0), (0.0, 0.018), (-0.020, 0.0)], c=g + V(0, -0.19, 0.02), M=np.column_stack([(1, 0, 0), (0, -1, 0), (0, 0, -1)]).astype(np.float32), t=0.008, r=0.001, col=ACERO)
    for a in (0, 120, 240):
        d = V(math.cos(math.radians(a + 90)), 0, math.sin(math.radians(a + 90)))
        x.slab([(0, 0), (0.030, 0.015), (0.030, 0.10), (0, 0.13)], c=N + V(0, -0.14, 0.0), M=np.column_stack([d, (0, 1, 0), np.cross(d, (0, 1, 0))]).astype(np.float32), t=0.005, r=0.001, col=GRANA)
    return N - g


def carcaj(f, c=(-0.13, 0.165, 1.30), d=(-0.38, 0.0, 1.0)):
    c, d = V(*c), V(*d) / np.linalg.norm(d)
    q = f.part("carcaj", "cuero", CUERO, k=0.003, bone="chest", h=0.0080)
    q.cyl(c - d * 0.24, c + d * 0.22, 0.050, 0.062, r=0.006)
    q.cyl(c + d * 0.17, c + d * 0.225, 0.067, 0.067, r=0.004, col=ORO)
    q.cyl(c - d * 0.245, c - d * 0.19, 0.055, 0.056, r=0.004, col=CUERO2)
    q.cyl(c + d * 0.10, c + d * 0.30, 0.050, 0.050, r=0.0, op="s")
    a = f.part("flechas", "madera", LINO, k=0, bone="chest", h=0.0065, keep=0.8)
    p = f.part("plumas", "pluma", GRANA, k=0, bone="chest", h=0.0065, keep=0.9)
    M = aim(d)
    for i in range(9):
        r = 0.034 * (0.35 + 0.65 * ((i * 5) % 9) / 9)
        o = M[:, 0] * r * math.cos(i * 2.4) + M[:, 1] * r * math.sin(i * 2.4)
        L = 0.33 + 0.045 * ((i * 7) % 5) / 5
        a.cap(c + o, c + o * 1.6 + d * L, 0.0055)
        for k in (0, 1.05, 2.1):
            e = M[:, 0] * math.cos(k + i) + M[:, 1] * math.sin(k + i)
            p.slab([(-0.022, 0.015), (0, 0), (0.022, 0.015), (0.022, 0.085), (0, 0.105), (-0.022, 0.085)], c=c + o * 1.6 + d * (L - 0.105), M=np.column_stack([e, d, np.cross(e, d)]).astype(np.float32), t=0.006, r=0.001, col=GRANA if i % 3 else LINO)
    return q


def arquero():
    f = adulto("arquero", 0.95, 1.0)
    calzas(f, hexc("#43392e"), alta=0.86, bota=CUERO)
    t = cuerpo_tela(f, franjas(VERDE, [], sombra=(hexc("#252d1b"), 0.95, 0.68)), falda=0.30, vuelo=0.075, pliegues=0.07)
    v = f.part("jubon", "cuero", CUERO, k=0.0, bone="chest", h=0.0080)
    v.like(t, 0.012, ((-0.19, -0.3, 0.98), (0.19, 0.3, 1.46)))
    v.ell((0.225, 0, 1.40), (0.075, 0.2, 0.12), op="s", mir=True, k=0.006)
    u = f.part("banda_g", "tela", GRANA, k=0.0, bone="chest", h=0.0080)
    u.like(t, 0.022, ((-0.4, -0.3, 0.9), (0.4, 0.3, 1.6)))
    u.box((0, 0, 1.26), (0.6, 0.6, 0.030), 0.0, rot(0, -40, 0), op="i", k=0.002)
    cinto(f, t, grosor=0.024, bolsa=True)
    vacio(f)
    capucha(f, franjas(VERDE, [], sombra=(hexc("#252d1b"), 1.50, 1.36)), r1=0.245, z1=-0.185, pico=0.10, borde=ORO)
    for l in "LR":
        brazal(f, l, CUERO2, "cuero", codo=False, puno=False)
    guantes(f)
    carcaj(f)
    N = arco(f)
    q = {"hips": (0, 0, -52), "chest": (2, 0, -26), "head": (0, 0, 70), "_tensa": 1}
    A = V(0.07, -0.585, 1.46)
    ik(f, q, "aU.L", "aF.L", "h.L", A, (1, 0, -0.6), rot(0, 9, 0))
    g = agarre(f, "L") - J(f, "h.L")
    nock = A + rot(0, 9, 0) @ (g + N)
    ik(f, q, "aU.R", "aF.R", "h.R", nock + V(-0.045, 0.045, 0.01), (-1, 0.8, 0.25), rot(75, 0, -70))
    f.poses["retrato"] = pies(f, q, (-0.17, 0.22), (0.06, -0.24), -84, -34)
    return f


# ---------------------------------------------------------------- caballero
def caballo(f, pelo=hexc("#3a2620"), barda=True):
    f.bone("body", "root", (0, 0.05, 1.22))
    f.bone("neck", "body", (0, -0.62, 1.38))
    f.bone("gh", "neck", (0, -0.98, 1.92))
    f.bone("tail", "body", (0, 0.86, 1.34))
    f.bone("fU.L", "body", (0.155, -0.50, 1.08), True)
    f.bone("fL.L", "fU.L", (0.160, -0.47, 0.62), True)
    f.bone("fF.L", "fL.L", (0.160, -0.50, 0.15), True)
    f.bone("bU.L", "body", (0.165, 0.50, 1.12), True)
    f.bone("bL.L", "bU.L", (0.175, 0.74, 0.58), True)
    f.bone("bF.L", "bL.L", (0.175, 0.68, 0.15), True)
    p = f.part("caballo", "pelo", pelo, k=0.09, bone="body", h=0.0120)
    p.ell((0, 0.05, 1.20), (0.275, 0.66, 0.300))
    p.ell((0, -0.46, 1.24), (0.235, 0.28, 0.320))
    p.ell((0, 0.56, 1.28), (0.270, 0.32, 0.300))
    p.cap((0, -0.56, 1.42), (0, -0.96, 1.90), 0.205, 0.120, bone="neck", flat=(0, 0.72))
    p.ell((0, -0.70, 1.50), (0.105, 0.20, 0.26), rot(-38, 0, 0), bone="neck")
    # patas
    p.ell((0.155, -0.48, 0.98), (0.090, 0.130, 0.24), bone="fU.L", mir=True)
    p.cap((0.160, -0.49, 0.90), (0.160, -0.47, 0.62), 0.072, 0.052, bone="fU.L", mir=True, k=0.03)
    p.cap((0.160, -0.47, 0.62), (0.160, -0.50, 0.17), 0.052, 0.038, bone="fL.L", mir=True, k=0.02)
    p.ell((0.165, 0.56, 1.02), (0.115, 0.190, 0.27), rot(-14, 0, 0), bone="bU.L", mir=True)
    p.cap((0.172, 0.62, 0.86), (0.175, 0.74, 0.58), 0.085, 0.054, bone="bU.L", mir=True, k=0.04)
    p.cap((0.175, 0.74, 0.58), (0.175, 0.68, 0.17), 0.052, 0.040, bone="bL.L", mir=True, k=0.02)
    for x, y, b in ((0.160, -0.50, "fF.L"), (0.175, 0.68, "bF.L")):
        p.ell((x, y, 0.165), (0.050, 0.055, 0.050), bone=b, mir=True, k=0.03)
    h = f.part("cascos", "cuero", NEGRO, k=0.004, bone="fF.L", h=0.0090)
    for x, y, b in ((0.160, -0.50, "fF.L"), (0.175, 0.68, "bF.L")):
        h.cyl((x, y - 0.045, 0.0), (x, y - 0.012, 0.115), 0.074, 0.050, r=0.006, bone=b, mir=True)
    # cabeza
    c = f.part("testa", "pelo", pelo, k=0.04, bone="gh", h=0.0095)
    c.ell((0, -1.02, 1.945), (0.088, 0.130, 0.125))
    c.cap((0, -1.05, 1.93), (0, -1.335, 1.645), 0.088, 0.058, flat=(0, 0.86))
    c.ell((0, -1.10, 1.83), (0.070, 0.115, 0.100), rot(40, 0, 0))
    c.ell((0, -1.355, 1.625), (0.056, 0.060, 0.056), k=0.03)
    c.ell((0.040, -1.392, 1.640), (0.014, 0.022, 0.016), op="s", mir=True, k=0.008)
    c.tube([(0.050, -0.955, 2.02), (0.066, -0.945, 2.10), (0.055, -0.965, 2.165)], [0.030, 0.030, 0.006], n=8, mir=True, k=0.02)
    e = f.part("ojos_c", "ojo", NEGRO, k=0, bone="gh", h=0.0070)
    e.ell((0.078, -1.095, 1.925), (0.018, 0.026, 0.022), mir=True)
    k = f.part("crin", "pelo", NEGRO, k=0.012, bone="neck", h=0.0100)
    for i in range(12):
        t = i / 11
        a = V(0, -0.50, 1.63) * (1 - t) + V(0, -0.90, 2.035) * t
        k.tube([a, a + V(0.055, 0.075, 0.015), a + V(0.115, 0.115, -0.13), a + V(0.120, 0.10, -0.25 - 0.05 * (i % 3))], [0.030, 0.034, 0.026, 0.005], n=10)
    k.tube([(0, -0.96, 2.055), (0.01, -1.07, 2.045), (0.025, -1.15, 1.945)], [0.030, 0.030, 0.005], n=8, bone="gh")
    for i in range(7):
        x = (i - 3) * 0.022
        k.tube([(x * 0.4, 0.84, 1.40), (x, 1.02, 1.36), (x * 1.8, 1.12, 1.02), (x * 1.3, 1.08 + 0.02 * (i % 3), 0.62 - 0.05 * (i % 2))], [0.030, 0.042, 0.040, 0.006], n=14, bone="tail")
    if not barda:
        return p
    # gualdrapa con cenefa
    def paño(P):
        o = liso(GRANA, len(P))
        o = mixc(o, np.asarray(GRANA2, np.float32), 0.7 * (1 - step(P[:, 2], 0.70, 1.10)))
        s = np.arctan2(P[:, 0] / 0.36, -P[:, 1]) * 0.8
        u = np.mod(s, 0.30) - 0.15
        o = mixc(o, np.asarray(ORO, np.float32), banda(hexagono(u, P[:, 2] - 0.98), 0.055, 0.070, 0.004) * (np.abs(P[:, 0]) > 0.16))
        return mixc(o, np.asarray(ORO, np.float32), np.maximum(banda(P[:, 2], 0.665, 0.690, 0.004), banda(P[:, 2], 0.715, 0.727, 0.003)))
    g = f.part("gualdrapa", "tela", paño, k=0.02, bone="body", h=0.0110)
    g.like(p, 0.026, ((-0.5, -0.80, 1.06), (0.5, 0.94, 1.75)))
    g.rev([(0.78, 1.34), (0.89, 1.26), (0.955, 1.08), (1.0, 0.86), (1.05, 0.64), (1.015, 0.64), (0.955, 0.90), (0.80, 1.16)], c=(0, 0.05, 0), el=(0.335, 0.87), wave=(17, 0.035, 0.4, 1.05, 0.64), r=0.003, k=0.07)
    g.slab([(0, 0.45), (0.20, -0.5), (-0.20, -0.5)], c=(0, -0.9, 0.78), M=FR, t=0.75, op="s", k=0.01)
    # testera y capizana
    m = f.part("testera", "metal", ACERO, k=0.004, bone="gh", h=0.0080)
    m.like(c, 0.011, ((-0.3, -1.6, 1.3), (0.3, -0.9, 2.02)))
    m.box((0, -1.42, 1.56), (0.4, 0.40, 0.25), 0.0, rot(-45, 0, 0), op="s", k=0.003)
    m.box((0, -0.93, 1.58), (0.4, 0.40, 0.135), 0.0, rot(45, 0, 0), op="s", k=0.003)
    m.ell((0.092, -1.095, 1.925), (0.030, 0.040, 0.034), op="s", mir=True, k=0.004)
    m.cap((0, -1.165, 1.975), (0, -1.30, 2.13), 0.020, 0.003, k=0.006, col=ORO)
    m.cyl((0, -1.13, 1.945), (0, -1.19, 2.0), 0.045, 0.036, r=0.003, sides=6, col=ORO)
    z = f.part("capizana", "metal", ACERO, k=0.003, bone="neck", h=0.0085)
    for i in range(5):
        t = (i + 0.4) / 5
        a = V(0, -0.60, 1.52) * (1 - t) + V(0, -0.93, 1.93) * t
        z.copa(a + V(0, -0.03, -0.05), (0.165 - 0.045 * t, 0.10, 0.205 - 0.06 * t), aim((0, 0.62, 0.78)) @ rot(0, 0, 0), t=0.012, z0=0.12, col=mixc(ACERO, ACERO2, 0.35 * (i % 2)))
    r = f.part("riendas", "cuero", CUERO2, k=0, bone="neck", h=0.0075)
    r.tube([(0.080, -1.24, 1.70), (0.155, -0.95, 1.62), (0.170, -0.60, 1.74), (0.10, -0.28, 1.80)], 0.011, n=18, mir=True)
    return p


def silla(f, y=0.05, z=1.50):
    s = f.part("silla", "cuero", CUERO2, k=0.02, bone="body", h=0.0095)
    s.ell((0, y, z + 0.02), (0.20, 0.27, 0.075))
    s.slab([(-0.17, 0), (0.17, 0), (0.15, 0.16), (0.0, 0.215), (-0.15, 0.16)], c=(0, y + 0.23, z + 0.01), M=rot(-10, 0, 0) @ FR, t=0.040, r=0.012, col=CUERO)
    s.slab([(-0.12, 0), (0.12, 0), (0.09, 0.12), (0.0, 0.155), (-0.09, 0.12)], c=(0, y - 0.25, z + 0.01), M=rot(12, 0, 0) @ FR, t=0.036, r=0.012, col=CUERO)
    return s


def grebas_jinete(f, col=ACERO):
    p = f.part("grebas", "metal", col, k=0.004, bone="lL.L", h=0.0085)
    t = f.part("quijotes", "malla", ACERO2, k=0.02, bone="hips", h=0.0100)
    t.ell((0, 0, 0.985 * f.z), (0.165 * f.a, 0.135, 0.10))
    for l in "LR":
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        t.cap(U, K, 0.098, 0.078, bone="lU." + l)
        p.cap(U + (K - U) * 0.45 + V(0, -0.01, 0.012), U + (K - U) * 0.92 + V(0, -0.01, 0.010), 0.096, 0.080, bone="lU." + l)
        p.cap(K + (A - K) * 0.10, A + (K - A) * 0.08, 0.072, 0.054, bone="lL." + l)
        p.copa(K + V(0, -0.022, 0.014), (0.082, 0.082, 0.086), aim(V(0, -1, 0.5)), t=0.012, z0=-0.2, bone="lL." + l)
        for i, (y, zz) in enumerate(((-0.02, -0.035), (-0.065, -0.045), (-0.110, -0.052), (-0.150, -0.055))):
            p.ell(A + V(0, y, zz), (0.050 - i * 0.004, 0.036, 0.042 - i * 0.004), bone="ft." + l, k=0.003)
    return p


def caballero():
    f = Fig("caballero")
    caballo(f)
    silla(f)
    adulto(f, 1.04, 1.0, monta=("body", (0, 0.04, 0.63)))
    grebas_jinete(f)
    m = cuerpo_tela(f, ACERO2, mat="malla", falda=0.12, vuelo=0.07, nombre="cota")
    peto(f, m)
    vacio(f)
    gran_yelmo(f)
    for l in "LR":
        hombrera(f, l)
        brazal(f, l)
    guantes(f, ACERO2, "metal")
    capa_larga(f, franjas(GRANA, [(0.72, 0.745, ORO)], sombra=(GRANA2, 1.3, 0.8)), z1=0.70, ancho=0.40)
    escudo_cometa(f)
    lanza(f, abajo=0.65, arriba=1.45)
    off = f.off
    P = {"hips": (2, 0, 0), "chest": (4, 0, 8), "head": (-2, 0, -14), "neck": (-8, 0, 8), "gh": (16, 0, 8), "cape": (-14, 0, 0)}
    ik(f, P, "aU.R", "aF.R", "h.R", V(-0.44, -0.27, 1.16) + off, (-1, 0.5, -0.6), rot(-9, -7, 0))
    ik(f, P, "aU.L", "aF.L", "h.L", V(0.30, -0.33, 1.17) + off, (1, 0.3, -0.7), rot(-4, 0, 26))
    ik(f, P, "fU.R", "fL.R", "fF.R", (-0.16, -0.80, 0.50), (0, -1, 0.35), rot(58, 0, 0))
    ik(f, P, "bU.L", "bL.L", "bF.L", (0.18, 0.86, 0.15), (0, 1, 0), rot(0, 0, 0))
    f.poses["retrato"] = P
    f.off = None
    return f


# ---------------------------------------------------------------- mago
def llama(p, c, r, h, bone, n=5, col=None, seed=1, d=(0, 0, 1)):
    """Fuego: lenguas que se afinan."""
    g = np.random.default_rng(seed)
    c = np.asarray(c, float)
    M = aim(d)
    for i in range(n):
        a = i / max(1, n - 1) * 5.6 + g.random()
        q = r * (0.0 if i == 0 else 0.55)
        L = h * (1.0 if i == 0 else 0.45 + 0.35 * g.random())
        o = M @ V(q * math.cos(a), q * math.sin(a), 0)
        s = M @ V(r * 0.35 * math.cos(a + 1.9), r * 0.35 * math.sin(a + 1.9), 0)
        p.tube([c + o, c + o * 1.15 + s + M[:, 2] * L * 0.4, c + o * 0.9 - s * 0.8 + M[:, 2] * L * 0.75, c + o * 0.6 + M[:, 2] * L], [r * (0.62 if i == 0 else 0.42), r * 0.52, r * 0.26, r * 0.03], n=14, bone=bone, k=r * 0.35)
    return p


def fuego(c, h):
    """Color de llama por altura."""
    z0 = c[2]
    A, B, C = (np.asarray(hexc(x), np.float32) for x in ("#ffb53a", "#ff5a0c", "#b0180a"))
    return lambda P: mixc(mixc(liso(A, len(P)), B, step(P[:, 2], z0 - h * 0.05, z0 + h * 0.38)), C, step(P[:, 2], z0 + h * 0.35, z0 + h * 0.95))


def mago():
    f = adulto("mago", 0.95, 1.03)
    p = calzas(f, NEGRO)
    G = hexc("#3a1a24")
    borde = [(0.135, 0.165, ORO), (0.185, 0.197, ORO)]
    t = cuerpo_tela(f, franjas(G, borde, sombra=(hexc("#1d0d14"), 0.9, 0.35)), falda=0.88, vuelo=0.185, pliegues=0.09, manga=1.2)
    t.slab([(0, 0), (0.045, -0.95), (-0.045, -0.95)], c=(0, -0.3, 1.02), M=FR, t=0.5, op="s", k=0.008, bone="hips")
    for l in "LR":
        E, H = J(f, "aF." + l), J(f, "h." + l)
        L = np.linalg.norm(H - E)
        t.rev([(0, 0.02), (0.060, 0.03), (0.080, L * 0.5), (0.135, L * 0.98), (0.120, L * 0.99), (0.064, L * 0.55), (0, 0.10)], c=E, M=aim(H - E), el=(1, 1), r=0.003, bone="aF." + l, k=0.02, wave=(6, 0.06, 0.4, L * 0.4, L))
    # estola con runas
    def runas(P):
        o = liso(GRANA, len(P))
        v = np.mod(P[:, 2], 0.115) - 0.0575
        u = np.abs(P[:, 0]) - 0.062
        o = mixc(o, np.asarray(ORO, np.float32), np.maximum(banda(hexagono(u, v), 0.018, 0.027, 0.002), banda(np.abs(u), 0.036, 0.043, 0.002)))
        return o
    e = f.part("estola", "tela", runas, k=0.003, bone="chest", h=0.0080)
    e.like(t, 0.010, ((-0.108, -0.3, 1.00), (0.108, 0.02, 1.52)))
    e.box((0, 0, 1.2), (0.016, 0.6, 0.6), 0, op="s", k=0.003)
    for s in (1, -1):
        e.slab([(-0.045, 0.02), (0.045, 0.02), (0.052, -0.56), (0.0, -0.60), (-0.052, -0.56)], c=(0.064 * s, -0.140, 1.02), M=rot(-11, 0, 0) @ FR, t=0.012, r=0.002, bone="hips")
    cinto(f, t, grosor=0.024)
    # grimorio
    b = f.part("grimorio", "cuero", hexc("#4a2413"), k=0.002, bone="hips", h=0.0080)
    c = V(0.195, -0.075, 0.90)
    R = rot(0, 6, 52)
    b.box(c, (0.066, 0.028, 0.088), 0.005, R)
    b.box(c + R @ V(0.006, 0, 0), (0.066, 0.020, 0.080), 0.002, R, col=HUESO)
    bm = f.part("cierre", "metal", ORO, k=0.001, bone="hips", h=0.0070)
    for z in (0.045, -0.045):
        bm.box(c + R @ V(0.0, -0.028, z), (0.066, 0.004, 0.009), 0.002, R)
    bm.cyl(c + R @ V(0, -0.024, 0), c + R @ V(0, -0.037, 0), 0.026, 0.022, r=0.002, sides=6)
    vacio(f, ojos=BRASA)
    capucha(f, franjas(G, [], sombra=(hexc("#1d0d14"), 1.60, 1.40)), r1=0.262, z1=-0.20, pico=0.16, borde=ORO)
    o = f.part("cenefa", "tela", ORO, k=0, bone="chest", h=0.0075)
    guantes(f, hexc("#241318"), "cuero", L="abierta")
    f.parts.remove(o)
    # bastón: jaula de hierro con ascua
    g = agarre(f, "R")
    a = f.part("baston", "madera", hexc("#3b2a22"), k=0.006, bone="h.R", h=0.0080)
    a.tube([g - V(0, 0, 0.98), g + V(0.008, 0, -0.4), g + V(-0.008, 0, 0.3), g + V(0, 0, 0.72)], [0.017, 0.019, 0.019, 0.024], n=14)
    C = g + V(0, 0, 0.90)
    j = f.part("jaula", "metal", HIERRO, k=0.004, bone="h.R", h=0.0075)
    for i in range(6):
        t0 = i * math.pi / 3
        d = V(math.cos(t0), math.sin(t0), 0)
        j.tube([C + V(0, 0, -0.19) + d * 0.018, C + V(0, 0, -0.10) + d * 0.088, C + V(0, 0, 0.03) + d * 0.098, C + V(0, 0, 0.14) + d * 0.060, C + V(0, 0, 0.215) + d * 0.090], [0.012, 0.0115, 0.0105, 0.010, 0.003], n=16)
    for z, r in ((-0.10, 0.090), (0.07, 0.090)):
        j.cyl(C + V(0, 0, z - 0.008), C + V(0, 0, z + 0.008), r + 0.012, r + 0.012, r=0.002, sides=6)
        j.cyl(C + V(0, 0, z - 0.02), C + V(0, 0, z + 0.02), r - 0.006, r - 0.006, r=0.0, sides=6, op="s", k=0.001)
    for i in range(6):
        t0 = i * math.pi / 3
        d = V(math.cos(t0), math.sin(t0), 0)
        j.tube([C + V(0, 0, -0.10) + d * 0.088, C + V(0, 0, 0.03) + d * 0.098, C + V(0, 0, 0.14) + d * 0.060, C + V(0, 0, 0.215) + d * 0.090], [0.0115, 0.0105, 0.010, 0.003], n=12)
    fl = f.part("ascua", "brillo", fuego(C - V(0, 0, 0.06), 0.30), k=0.02, bone="h.R", h=0.0085, glow=1.25)
    fl.ell(C - V(0, 0, 0.045), (0.058, 0.058, 0.045))
    llama(fl, C - V(0, 0, 0.05), 0.075, 0.32, "h.R", 6)
    # llama en la mano
    H = J(f, "h.L")
    K = H + V(0.0, -0.085, -0.085)
    fm = f.part("llama_mano", "brillo", fuego(K, 0.24), k=0.02, bone="h.L", h=0.0085, glow=1.25)
    llama(fm, K, 0.055, 0.24, "h.L", 5, seed=4, d=(0, -1, 0.05))
    q = {"hips": (0, 0, 8), "chest": (0, 0, 10), "head": (4, 0, -16)}
    ik(f, q, "aU.R", "aF.R", "h.R", (-0.40, -0.28, 1.26), (-1, 0.5, -0.7), rot(2, -5, 0))
    ik(f, q, "aU.L", "aF.L", "h.L", (0.36, -0.44, 1.26), (1, 0.4, -0.8), rot(-88, 0, 0))
    f.poses["retrato"] = pies(f, q, (-0.12, 0.03), (0.13, -0.08), -14, 18)
    return f


# ---------------------------------------------------------------- minotauro
def minotauro():
    f = Fig("minotauro")
    f.bone("hips", "root", (0, 0.06, 1.12))
    f.bone("chest", "hips", (0, 0.02, 1.42))
    f.bone("head", "chest", (0, -0.16, 1.98))
    f.bone("aU.L", "chest", (0.40, 0.0, 1.86), True)
    f.bone("aF.L", "aU.L", (0.62, 0.05, 1.44), True)
    f.bone("h.L", "aF.L", (0.74, -0.10, 1.04), True)
    f.bone("lU.L", "hips", (0.17, 0.04, 1.06), True)
    f.bone("lL.L", "lU.L", (0.235, 0.16, 0.52), True)
    f.bone("ft.L", "lL.L", (0.235, 0.05, 0.13), True)
    f.a, f.z = 1.0, 1.0
    f.face = ((0, -0.40, 2.05), 1.05)
    PELO, PIEL2 = hexc("#3c2418"), hexc("#7a4a34")

    def cuero_(P):
        o = liso(PIEL2, len(P))
        o = mixc(o, np.asarray(PELO, np.float32), np.maximum(step(P[:, 2] + 0.9 * np.maximum(P[:, 1], -0.05) + 0.06 * noise(P, 9), 1.98, 2.12), 1 - step(P[:, 2] + 0.05 * noise(P, 9), 1.10, 1.22)))
        return o * (1 + 0.18 * fbm(P, 9, 2))[:, None]
    p = f.part("cuerpo", "piel", cuero_, k=0.055, bone="chest", h=0.0105)
    p.ell((0, 0.02, 1.66), (0.335, 0.225, 0.270))
    p.ell((0.155, -0.130, 1.735), (0.170, 0.105, 0.125), rot(0, 8, 14), mir=True, k=0.03)
    p.ell((0, -0.02, 1.32), (0.235, 0.175, 0.230))
    for z in (1.30, 1.42, 1.53):
        p.ell((0.066, -0.168 - 0.014 * (z - 1.3), z), (0.062, 0.038, 0.052), mir=True, k=0.014)
    p.ell((0.20, -0.06, 1.45), (0.075, 0.12, 0.16), rot(0, 14, 0), mir=True, k=0.03)
    p.ell((0, 0.10, 1.92), (0.250, 0.170, 0.150))
    p.cap((0, -0.02, 1.90), (0, -0.20, 2.04), 0.185, 0.150, bone="chest")
    for l, s in (("L", 1), ("R", -1)):
        S, E, H = J(f, "aU." + l), J(f, "aF." + l), J(f, "h." + l)
        p.ell(S + V(0.03 * s, 0, 0.0), (0.150, 0.155, 0.165), bone="aU." + l)
        p.cap(S, E, 0.108, 0.082, bone="aU." + l)
        p.ell(S + (E - S) * 0.55 + V(0.0, -0.045, 0), (0.085, 0.088, 0.145), bone="aU." + l, k=0.03)
        p.ell(S + (E - S) * 0.55 + V(0.03 * s, 0.05, 0), (0.080, 0.080, 0.150), bone="aU." + l, k=0.03)
        p.cap(E, H, 0.086, 0.062, bone="aF." + l)
        p.ell(E + (H - E) * 0.30, (0.108, 0.105, 0.150), aim(H - E), bone="aF." + l, k=0.03)
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        M_ = (U + K) / 2 + V(0.02 * s, -0.12, 0.0)
        p.cap(U + V(0, -0.02, 0), V(M_[0], -0.10, 0.80), 0.185, 0.150, bone="lU." + l)
        p.cap(V(M_[0], -0.10, 0.80), K, 0.140, 0.075, bone="lU." + l)
        p.cap(K, A, 0.072, 0.056, bone="lL." + l, k=0.03)
    mano(p, f, "R", esc=1.35)
    mano(p, f, "L", esc=1.35)
    z = f.part("pezunas", "cuero", NEGRO, k=0.010, bone="ft.L", h=0.0095)
    for x in (0.036, -0.036):
        z.cyl((0.235 + x * 1.25, -0.045, 0.0), (0.235 + x, 0.030, 0.135), 0.066, 0.046, r=0.010, bone="ft.L", mir=True)
        z.cap((0.235 + x * 1.35, -0.085, 0.026), (0.235 + x, 0.02, 0.10), 0.030, 0.040, bone="ft.L", mir=True)
    z.box((0.235, -0.11, 0.03), (0.007, 0.10, 0.09), 0.0, op="s", k=0.006, bone="ft.L", mir=True)
    # pelambre en piernas, nuca y hombros
    m = f.part("pelambre", "pelo", PELO, k=0.016, bone="hips", h=0.0105)
    g = np.random.default_rng(3)
    for l, s in (("L", 1), ("R", -1)):
        U, K, A = J(f, "lU." + l), J(f, "lL." + l), J(f, "ft." + l)
        for i in range(54):
            t = g.random()
            a = g.random() * 6.28
            c = V(U[0] * (1 - t) + 0.215 * s * t, -0.05 + 0.02 * t, 1.08 - 0.36 * t)
            r = 0.185 - 0.05 * t
            o = V(math.cos(a), math.sin(a), 0)
            m.tube([c + o * r * 0.92, c + o * (r + 0.006) + V(0, 0, -0.06), c + o * (r - 0.004) + V(0, 0, -0.15)], [0.026, 0.021, 0.004], n=6, bone="lU." + l)
        for i in range(16):
            a = i / 16 * 6.28
            o = V(math.cos(a), math.sin(a), 0)
            m.tube([A + V(0, 0, 0.13) + o * 0.05, A + o * 0.085 + V(0, 0, 0.04), A + o * 0.105 + V(0, 0, -0.06 - 0.02 * (i % 2))], [0.032, 0.030, 0.006], n=6, bone="lL." + l)
    for i in range(70):
        a = g.random() * 3.6 - 1.8
        t = g.random()
        c = V(0.24 * math.sin(a) * (0.6 + 0.5 * t), 0.06 + 0.13 * math.cos(a) * (0.7 + 0.4 * t), 2.05 - 0.20 * t)
        o = V(math.sin(a), 0.55 * math.cos(a) + 0.25, 0)
        m.tube([c, c + o * 0.045 + V(0, 0, -0.05), c + o * 0.060 + V(0, 0, -0.16)], [0.034, 0.028, 0.004], n=6, bone="chest")
    # cabeza de toro
    h = f.part("cabeza", "pelo", lambda P: mixc(liso(PELO, len(P)), np.asarray(hexc("#1a0f0c"), np.float32), step(-P[:, 1], 0.42, 0.55)), k=0.035, bone="head", h=0.0090)
    h.ell((0, -0.27, 2.10), (0.142, 0.150, 0.140))
    h.cap((0, -0.32, 2.085), (0, -0.535, 1.945), 0.112, 0.078)
    h.box((0, -0.535, 1.930), (0.070, 0.055, 0.055), 0.030, rot(32, 0, 0), k=0.02)
    h.ell((0, -0.345, 2.165), (0.118, 0.070, 0.030), rot(28, 0, 0), k=0.02)
    h.ell((0.088, -0.390, 2.108), (0.030, 0.036, 0.022), rot(20, 0, 0), op="s", mir=True, k=0.010)
    h.ell((0.034, -0.590, 1.945), (0.017, 0.020, 0.014), op="s", mir=True, k=0.008)
    h.cap((0, -0.36, 1.985), (0, -0.500, 1.880), 0.070, 0.044, k=0.02)
    h.tube([(0.120, -0.24, 2.115), (0.215, -0.225, 2.090), (0.275, -0.250, 2.020)], [0.030, 0.042, 0.008], n=9, flat=(1, 0.45), mir=True, k=0.02)
    for i in range(9):
        x = (i - 4) * 0.026
        h.tube([(x, -0.20, 2.235), (x * 1.3, -0.33, 2.235), (x * 1.2, -0.405, 2.150 - 0.02 * (i % 2))], [0.032, 0.030, 0.005], n=8, k=0.012)
    o = f.part("ojos", "brillo", BRASA, k=0, bone="head", h=0.0065, glow=2.6)
    o.ell((0.090, -0.392, 2.103), (0.014, 0.014, 0.010), mir=True)
    c = f.part("cuernos", "hueso", lambda P: mixc(liso(HUESO, len(P)), np.asarray(hexc("#2a1f19"), np.float32), step(np.abs(P[:, 0]), 0.30, 0.46)), k=0.006, bone="head", h=0.0085)
    path = [(0.105, -0.245, 2.185), (0.235, -0.225, 2.235), (0.375, -0.270, 2.300), (0.445, -0.385, 2.430), (0.420, -0.470, 2.545)]
    c.tube(path, [0.060, 0.058, 0.047, 0.030, 0.004], n=24, mir=True)
    r = f.part("aros", "metal", ORO, k=0.002, bone="head", h=0.0070)
    r.tor((0.175, -0.232, 2.212), 0.064, 0.012, aim((0.9, 0.1, 0.35)), mir=True)
    r.tor((0.210, -0.228, 2.226), 0.062, 0.010, aim((0.9, 0.1, 0.35)), mir=True)
    r.tor((0, -0.600, 1.905), 0.034, 0.008, rot(76, 0, 0))
    # arnés, hombrera y faldón
    w = f.part("arnes", "cuero", CUERO, k=0.0, bone="chest", h=0.0090)
    w.like(p, 0.014, ((-0.5, -0.5, 1.25), (0.5, 0.5, 2.0)))
    w.box((0, 0, 1.63), (0.8, 0.8, 0.040), 0.0, rot(0, 42, 0), op="i", k=0.003)
    hb = f.part("hebilla", "metal", ORO, k=0.002, bone="chest", h=0.0075)
    hb.cyl((0.0, -0.20, 1.62), (0.0, -0.262, 1.62), 0.060, 0.052, r=0.004, sides=6)
    S = J(f, "aU.R")
    q = f.part("hombrera", "metal", ACERO, k=0.003, bone="aU.R", h=0.0090)
    for i in reversed(range(3)):
        q.copa(S + V(-0.030 - 0.030 * i, 0, 0.010 - 0.070 * i), (0.200 - 0.012 * i, 0.205 - 0.010 * i, 0.200 - 0.010 * i), aim((-0.55 - 0.16 * i, 0, 0.84 - 0.14 * i)), t=0.018, z0=0.05, col=mixc(ACERO, ACERO2, 0.25 * i))
    for a in (-0.7, 0.0, 0.7):
        n = V(-0.55 + 0.1 * abs(a), a, 0.84)
        n /= np.linalg.norm(n)
        q.cap(S + V(-0.03, 0, 0.01) + n * 0.185, S + V(-0.03, 0, 0.01) + n * 0.30, 0.030, 0.003, col=ACERO2)
    b = f.part("cinto", "cuero", CUERO2, k=0.004, bone="hips", h=0.0095)
    b.rev([(0.24, 1.23), (0.262, 1.23), (0.262, 1.10), (0.24, 1.10)], c=(0, 0.02, 0), el=(1.0, 0.86), r=0.004)
    d = f.part("faldon", "tela", franjas(GRANA, [(0.565, 0.590, ORO)], sombra=(GRANA2, 1.0, 0.6)), k=0.004, bone="hips", h=0.0095)
    for y, a in ((-0.232, -8), (0.262, 9)):
        d.slab([(-0.135, 0.02), (0.135, 0.02), (0.150, -0.50), (0.06, -0.58), (0.0, -0.53), (-0.08, -0.60), (-0.150, -0.50)], c=(0, y, 1.13), M=rot(a, 0, 0) @ FR, t=0.018, r=0.003, bend=0.9 * (1 if y < 0 else -1))
    pl = f.part("placas", "metal", ACERO2, k=0.002, bone="hips", h=0.0085)
    pl.cyl((0, -0.20, 1.165), (0, -0.268, 1.165), 0.082, 0.072, r=0.004, sides=6, col=ORO)
    for x in (0.215, -0.215):
        pl.slab([(-0.080, 0.02), (0.080, 0.02), (0.070, -0.22), (0, -0.28), (-0.070, -0.22)], c=(x, -0.125, 1.13), M=rot(-9, 0, -x * 200) @ FR, t=0.016, r=0.003, bend=-1.5)
    for l in "LR":
        E, H = J(f, "aF." + l), J(f, "h." + l)
        u = f.part("muneq" + l, "metal", ACERO2, k=0.003, bone="aF." + l, h=0.0085)
        u.cyl(E + (H - E) * 0.44, E + (H - E) * 0.90, 0.100, 0.078, r=0.005)
        for t in (0.46, 0.88):
            u.tor(E + (H - E) * t, 0.100 - 0.045 * (t - 0.46), 0.010, aim(H - E), col=ORO)
    # hacha doble
    G = agarre(f, "R")
    a = f.part("mango", "madera", ROBLE, k=0.003, bone="h.R", h=0.0090)
    a.cap(G - V(0, 0, 0.62), G + V(0, 0, 0.98), 0.027)
    for z0 in (-0.30, -0.22, -0.14, 0.10, 0.18):
        a.cyl(G + V(0, 0, z0), G + V(0, 0, z0 + 0.05), 0.031, 0.031, r=0.004, col=CUERO2)
    x = f.part("hacha", "metal", hexc("#a4a7b0"), k=0.004, bone="h.R", h=0.0085, keep=1.3)
    T = G + V(0, 0, 0.82)
    hoja = [(0.02, -0.075), (0.10, -0.085), (0.20, -0.205), (0.305, -0.235), (0.355, -0.10), (0.365, 0.02), (0.350, 0.13), (0.295, 0.25), (0.195, 0.205), (0.10, 0.085), (0.02, 0.075)]
    x.slab(hoja, c=T, M=FR, t=0.026, r=0.005)
    x.slab([(-u, v) for u, v in hoja][::-1], c=T, M=FR, t=0.026, r=0.005)
    x.cyl(T - V(0, 0, 0.12), T + V(0, 0, 0.12), 0.046, 0.042, r=0.005, sides=6, col=ACERO2)
    x.cap(T + V(0, 0, 0.11), T + V(0, 0, 0.27), 0.026, 0.003, col=ACERO2)
    P = {"hips": (6, 0, -10), "chest": (12, 0, -12), "head": (-10, 0, 16)}
    gR = agarre(f, "R") - J(f, "h.R")
    Rm = rot(6, 52, -24)
    HR = V(-0.36, -0.50, 1.30)
    ik(f, P, "aU.R", "aF.R", "h.R", HR, (-1, 0.4, -0.5), Rm)
    eje = Rm @ V(0, 0, 1)
    gL = agarre(f, "L") - J(f, "h.L")
    Rl = Rm @ rot(0, 0, 0)
    ik(f, P, "aU.L", "aF.L", "h.L", HR + Rm @ gR + eje * 0.52 - Rl @ gL, (1, 0.4, -0.7), Rl)
    ik(f, P, "lU.R", "lL.R", "ft.R", (-0.30, 0.30, 0.13), (-0.2, 1, 0), rot(0, 0, -20))
    ik(f, P, "lU.L", "lL.L", "ft.L", (0.27, -0.10, 0.13), (0.2, 1, 0), rot(0, 0, 14))
    f.poses["retrato"] = P
    return f


# ---------------------------------------------------------------- gólem
def _piedra(r, c, semi, bone, seed, R=None, col=None, caras=15, k=0.010, desgaste=0.10):
    """Peñasco: intersección de planos rotos al azar alrededor de un elipsoide. Queda con caras y aristas de roca partida."""
    g = np.random.default_rng(seed)
    i = np.arange(caras) + 0.5
    fi, th = np.arccos(1 - 2 * i / caras), math.pi * (1 + 5 ** 0.5) * i + g.random() * 6
    N_ = np.column_stack([np.cos(th) * np.sin(fi), np.sin(th) * np.sin(fi), np.cos(fi)]) + g.normal(0, 0.16, (caras, 3))
    N_ /= np.linalg.norm(N_, axis=1, keepdims=True)
    semi = np.asarray(semi, float)
    H = np.linalg.norm(N_ * semi, axis=1) * (1 - desgaste * g.random(caras) - 0.12)
    # esquinas saltadas: planos extra que muerden las puntas
    M_ = g.normal(size=(9, 3))
    M_ /= np.linalg.norm(M_, axis=1, keepdims=True)
    N_ = np.vstack([N_, M_]).astype(np.float32)
    H = np.concatenate([H, np.linalg.norm(M_ * semi, axis=1) * (0.95 - 0.10 * g.random(9))]).astype(np.float32)
    c = np.asarray(c, np.float32)
    R = rot(*(g.uniform(-16, 16, 3))) if R is None else R

    def f(P):
        q = (P - c) @ R
        d = np.full(len(q), -9.0, np.float32)
        for n, h in zip(N_, H):
            x = q @ n - h
            e = np.maximum(k - np.abs(d - x), 0) / k
            d = np.maximum(d, x) + e * e * k * 0.25
        return d
    e = np.full(3, semi.max() * 1.05)
    r._add(f, c - e, c + e, dict(bone=bone, col=col, k=0.004))


def golem():
    """Gólem: peñascos de basalto que se sostienen con la lumbre que llevan dentro."""
    f = Fig("golem")
    for b, p, h in (("hips", "root", (0, 0, 0.92)), ("chest", "hips", (0, 0, 1.12)), ("head", "chest", (0, -0.30, 1.84))):
        f.bone(b, p, h)
    f.bone("aU.L", "chest", (0.66, 0, 1.72), True)
    f.bone("aF.L", "aU.L", (0.90, 0.04, 1.20), True)
    f.bone("h.L", "aF.L", (0.98, -0.12, 0.66), True)
    f.bone("lU.L", "hips", (0.29, 0, 0.84), True)
    f.bone("lL.L", "lU.L", (0.33, -0.03, 0.46), True)
    f.bone("ft.L", "lL.L", (0.35, 0.0, 0.14), True)
    f.a = f.z = 1
    f.face = ((0, -0.34, 1.90), 1.15)
    TON = [np.asarray(hexc(c), np.float32) for c in ("#4a4846", "#3e3d3f", "#57534e", "#35363a", "#4d4a44")]
    CLARA, MUSGO, MUSGO2, LIQ = (np.asarray(hexc(c), np.float32) for c in ("#8d877b", "#38431c", "#6b7433", "#a77f3c"))
    n = [11]

    def tono(P, i, musgo=1.0):
        c = np.tile(TON[i % 5], (len(P), 1))
        c = mixc(c, CLARA, 0.42 * step(fbm(P, 3.1, 40 + i, 4), 0.02, 0.42))
        c = c * (1 + 0.30 * fbm(P, 16, 9, 3))[:, None]
        q = fbm(P, 3.6, 71, 4)
        # musgo donde se junta el agua: hombros, lomo y lo que mira arriba
        m = step(q + (P[:, 2] - 1.86) * 0.95 + np.clip(P[:, 1], -0.5, 0.6) * 0.45, 0.06, 0.30) * musgo
        c = mixc(c, mixc(np.tile(MUSGO, (len(P), 1)), MUSGO2, step(fbm(P, 22, 5, 3), 0.0, 0.4)), 0.92 * m)
        return mixc(c, LIQ, 0.55 * step(fbm(P, 9, 23, 3), 0.40, 0.52) * (1 - m))
    r = f.part("piedra", "roca", TON[0], k=0.004, bone="chest", h=0.0125)

    def pena(c, semi, bone, giro=None, caras=15, musgo=1.0, desgaste=0.10):
        i = n[0]
        n[0] += 1
        _piedra(r, c, semi, bone, i, None if giro is None else rot(*giro), lambda P, i=i: tono(P, i, musgo), caras, desgaste=desgaste)
    # torso: dos placas de pecho partidas al centro, vientre de lajas y una joroba de peñascos
    for s in (1, -1):
        pena((0.27 * s, -0.20, 1.62), (0.285, 0.24, 0.27), "chest", (6, -6 * s, 12 * s), 13)
        pena((0.40 * s, 0.10, 1.62), (0.30, 0.34, 0.33), "chest", (0, 10 * s, 0), 14)
        pena((0.21 * s, -0.17, 1.27), (0.215, 0.21, 0.135), "chest", (0, 5 * s, 8 * s), 12)
        pena((0.35 * s, 0.05, 1.27), (0.19, 0.27, 0.18), "chest", None, 12)
        pena((0.24 * s, 0.30, 1.90), (0.29, 0.30, 0.27), "chest", (14, 12 * s, 0), 14)
        pena((0.15 * s, -0.06, 0.94), (0.23, 0.26, 0.17), "hips", (0, 8 * s, 0), 12)
    pena((0.02, 0.36, 1.52), (0.36, 0.25, 0.40), "chest", None, 15)
    pena((-0.05, 0.36, 2.08), (0.25, 0.24, 0.20), "chest", (18, 0, 20), 12)
    pena((0.0, 0.20, 1.12), (0.30, 0.24, 0.26), "chest", None, 12)
    for s, L in ((1, "L"), (-1, "R")):
        S, E, H = J(f, "aU." + L), J(f, "aF." + L), J(f, "h." + L)
        g = 1.0 if s > 0 else 0.88
        pena(S + V(0.05 * s, 0.02, 0.09), (0.34 * g, 0.36 * g, 0.29 * g), "aU." + L, (0, 20 * s, 10 * s), 16)
        pena(S + V(0.18 * s, -0.17, 0.02), (0.17, 0.15, 0.17), "aU." + L, None, 11)
        pena(S + V(0.16 * s, 0.22, 0.16), (0.16, 0.17, 0.14), "aU." + L, None, 11)
        pena(S + (E - S) * 0.62, (0.185, 0.20, 0.26), "aU." + L, (0, 24 * s, 0), 13, 0.6)
        ax = H - E
        for (dx, dy, t, a, b, l) in ((0.02, 0.0, 0.34, 0.225, 0.235, 0.29), (0.10, 0.07, 0.72, 0.185, 0.19, 0.22), (-0.09, -0.04, 0.74, 0.165, 0.18, 0.21), (0.13, -0.12, 0.40, 0.13, 0.12, 0.20)):
            pena(E + ax * t + V(dx * s, dy, 0), (a, b, l), "aF." + L, (-12, 8 * s, 0), 13, 0.5)
        pena(H + V(0.02 * s, 0.02, -0.07), (0.20, 0.17, 0.155), "h." + L, None, 13, 0.0)
        for j, (dx, dy) in enumerate(((0.155, -0.02), (0.075, -0.115), (-0.035, -0.135), (-0.125, -0.085))):
            pena(H + V(dx * s, dy, -0.215), (0.066, 0.068, 0.095), "h." + L, (8, 0, 0), 11, 0.0)
            pena(H + V(dx * s * 0.86, dy * 0.80 + 0.012, -0.345), (0.058, 0.060, 0.075), "h." + L, (-16, 0, 0), 11, 0.0)
        pena(H + V(-0.165 * s, -0.10, -0.12), (0.070, 0.105, 0.075), "h." + L, (0, 0, 24 * s), 11, 0.0)
        U, K, A = J(f, "lU." + L), J(f, "lL." + L), J(f, "ft." + L)
        pena(U + (K - U) * 0.42 + V(0.02 * s, 0, 0), (0.205, 0.225, 0.26), "lU." + L, None, 13, 0.0)
        pena(K + V(0.0, -0.13, 0.0), (0.135, 0.095, 0.120), "lL." + L, None, 11, 0.0)
        pena(K + (A - K) * 0.55 + V(0, 0.03, 0), (0.200, 0.205, 0.225), "lL." + L, None, 14, 0.0)
        pena(K + (A - K) * 0.72 + V(0.10 * s, -0.10, 0), (0.105, 0.110, 0.15), "lL." + L, None, 11, 0.0)
        pena(A + V(0.0, 0.02, -0.035), (0.235, 0.250, 0.115), "ft." + L, (0, 0, 0), 13, 0.0)
        for (dx, dy) in ((0.10, -0.215), (-0.055, -0.235)):
            pena(A + V(dx * s, dy, -0.065), (0.092, 0.110, 0.078), "ft." + L, (0, 0, 0), 11, 0.0)
    g_ = np.random.default_rng(5)
    for _ in range(46):
        a_, z_ = g_.random() * 6.283, g_.uniform(1.02, 1.95)
        w_ = 0.36 + 0.16 * math.sin((z_ - 1.0) * 2.6)
        t_ = g_.uniform(0.035, 0.075)
        pena((w_ * math.cos(a_), w_ * 0.80 * math.sin(a_) + 0.05, z_), (t_, t_ * 0.9, t_ * 0.8), "chest", None, 9, 0.6)
    # cabeza chica y hundida entre los hombros: ceño de laja, cuencas hondas y quijada
    C = V(0, -0.36, 1.90)
    pena(C + V(0, 0.09, 0.05), (0.195, 0.205, 0.185), "head", (0, 0, 0), 14, 0.8)
    pena(C + V(0, -0.055, 0.105), (0.200, 0.120, 0.060), "head", (-16, 0, 0), 12, 0.7)
    pena(C + V(0, -0.045, -0.125), (0.150, 0.130, 0.080), "head", (10, 0, 0), 12, 0.0)
    pena(C + V(0, -0.105, 0.005), (0.045, 0.060, 0.080), "head", (-8, 0, 0), 10, 0.0)
    for s in (1, -1):
        pena(C + V(0.130 * s, -0.045, -0.030), (0.065, 0.085, 0.070), "head", (0, 0, 14 * s), 10, 0.0)
        pena(C + V(0.10 * s, 0.13, 0.20), (0.085, 0.10, 0.10), "head", (0, 14 * s, 0), 10, 1.0)
    r.rough(0.009, 7, 21, 4)
    r.rough(-0.008, 3.4, 5, 4, True)
    r.rough(0.0045, 24, 31, 3, True)
    r.ell(C + V(0.073, -0.135, 0.030), (0.050, 0.075, 0.030), rot(0, 12, 0), op="s", k=0.010, bone="head", mir=True)

    # la lumbre: un corazón de brasa que asoma por las juntas y se apaga hacia manos y pies
    def lava(P):
        q = fbm(P, 9, 3, 4)
        return mixc(mixc(liso(hexc("#5a0d02"), len(P)), np.asarray(hexc("#e2420a"), np.float32), step(q, -0.25, 0.15)), np.asarray(hexc("#ff9a2e"), np.float32), step(q, 0.12, 0.42))
    e = f.part("ascua", "brillo", lava, k=0.03, bone="chest", glow=1.35, h=0.0125)
    e.ell((0, -0.10, 1.60), (0.36, 0.23, 0.30))
    e.ell((0, 0.02, 1.30), (0.34, 0.22, 0.22))
    e.ell((0, -0.02, 1.02), (0.22, 0.17, 0.18), bone="hips")
    e.ell((0, -0.05, 1.86), (0.17, 0.20, 0.11))
    for L in "LR":
        S, E, H = J(f, "aU." + L), J(f, "aF." + L), J(f, "h." + L)
        e.cap(S, S + (E - S) * 0.95, 0.125, 0.115, bone="aU." + L, glow=1.0)
        e.cap(E, E + (H - E) * 0.8, 0.120, 0.085, bone="aF." + L, glow=0.75)
        U, K, A = J(f, "lU." + L), J(f, "lL." + L), J(f, "ft." + L)
        e.cap(U, K, 0.115, 0.10, bone="lU." + L, glow=0.65)
        e.cap(K, A + V(0, 0, 0.05), 0.095, 0.075, bone="lL." + L, glow=0.5)
    e.rough(0.012, 12, 8)
    o = f.part("ojos", "brillo", hexc("#ffb03a"), k=0, bone="head", glow=5.0, h=0.0085)
    o.ell(C + V(0.073, -0.100, 0.028), (0.036, 0.022, 0.017), rot(0, 12, 0), mir=True)
    # hierros de la Guarda: grilletes en los antebrazos y la cadena que cruza el pecho
    q = f.part("herrajes", "metal", ACERO2, k=0.004, bone="chest", h=0.0105)
    for L in "LR":
        E, H = J(f, "aF." + L), J(f, "h." + L)
        s = 1 if L == "L" else -1
        q.rev([(0.262, -0.050), (0.290, -0.050), (0.290, 0.050), (0.262, 0.050)], c=E + (H - E) * 0.55 + V(0.03 * s, 0.01, 0), M=aim(H - E), r=0.006, bone="aF." + L)
    # jirón del estandarte
    ho = V(0, -0.42, 0.72)
    b = f.part("estandarte", "tela", lambda P: mixc(heraldica(ho, 1.25)(P), np.asarray(ORO, np.float32), banda(np.abs(P[:, 0]), 0.150, 0.166, 0.003)) * (0.62 + 0.38 * step(P[:, 2], 0.35, 0.95))[:, None], k=0.003, bone="hips", h=0.0110)
    b.slab([(-0.18, 0.0), (0.18, 0.0), (0.185, -0.40), (0.12, -0.52), (0.07, -0.42), (0.01, -0.58), (-0.06, -0.47), (-0.10, -0.60), (-0.17, -0.44)], c=(0, -0.395, 1.00), M=rot(-9, 0, 0) @ FR, t=0.020, r=0.004, bend=0.6)
    q.cap((-0.23, -0.385, 1.01), (0.23, -0.385, 1.01), 0.024, bone="hips")
    P = {"hips": (0, 0, 5), "chest": (10, 0, 7), "head": (-6, 0, -14), "aU.L": (-16, -8, 0), "aF.L": (-30, 0, 0), "aU.R": (10, 10, 0), "aF.R": (-22, 0, 0), "lU.L": (-10, 0, 8), "lL.L": (12, 0, 0), "lU.R": (8, 0, -8), "lL.R": (4, 0, 0), "ft.R": (-10, 0, 0)}
    f.poses["retrato"] = P
    return f


# ---------------------------------------------------------------- jinete de águila
def plumaje(f, nombre, bone, lista, mir=True, comba=0.16, mat="pluma"):
    """Plumas como hojas finas. lista: (base, dirección, normal, largo, ancho, color raíz, color punta)."""
    nu, nv = 7, 5
    u, v = np.linspace(0, 1, nu)[:, None], np.linspace(-1, 1, nv)[None]
    w = np.interp(u, [0, 0.12, 0.4, 0.7, 0.9, 1], [0.35, 0.78, 1, 1.02, 0.70, 0.10])
    vs, fs, cs = [], [], []
    for i, (b, d, n, L, W, c0, c1) in enumerate(lista):
        d = np.asarray(d, float) / np.linalg.norm(d)
        n = np.asarray(n, float) - d * (np.asarray(n, float) @ d)
        n /= np.linalg.norm(n)
        x = np.cross(d, n)
        P = np.asarray(b, float) + d * (u * L * np.ones((1, nv)))[..., None] + x * (w * v * W / 2)[..., None] - n * (comba * W * v ** 2 * w + 0.07 * L * u ** 2)[..., None]
        k = step(u * np.ones((1, nv)), 0.35, 0.95)
        c = mixc(np.asarray(c0, np.float32), np.asarray(c1, np.float32), k) * (1 - 0.40 * np.exp(-(v / 0.16) ** 2) + 0.16 * np.sin(u * 26 + i))[..., None]
        fs.append(rejilla(nu, nv, sum(len(q) for q in vs)))
        vs.append(P.reshape(-1, 3))
        cs.append(c.reshape(-1, 3))
    A, B, C = np.vstack(vs), np.vstack(fs), np.vstack(cs)
    f.hoja(nombre, mat, A, B, C, bone=bone)
    if mir:
        f.hoja(nombre + "_R", mat, A * [-1, 1, 1], B[:, ::-1], C, bone=bone[:-1] + "R")


def ala_plumas(f, S, U, T, c, largo=0.95, ancho=0.17, n1=10, n2=11, bones=("wU.L", "wF.L", "wT.L")):
    """Ala izquierda extendida (S hombro, U codo, T muñeca) y su espejo. c: (primarias, primarias punta, coberteras, borde)."""
    S, U, T = (np.asarray(x, float) for x in (S, U, T))
    up = V(0, 0, 1)
    L = {b: [] for b in bones}
    for i in range(n1):
        t = i / (n1 - 1)
        a = math.radians(6 + 80 * t)
        L[bones[2]].append((T + V(0.20, 0, 0) * (1 - t) + up * (0.004 * i), (math.cos(a), math.sin(a), 0.10 * (1 - t)), up, largo * (1.0 - 0.30 * t ** 1.5) * (0.88 if i == 0 else 1), ancho, c[0], c[1]))
    for i in range(n2):
        t = (i + 0.5) / n2
        b, bo = (T + (U - T) * (t * 2), bones[1]) if t < 0.5 else (U + (S - U) * (t * 2 - 1), bones[0])
        L[bo].append((b + up * (0.03 + 0.003 * i), (0.10 - 0.14 * t, 1.0, -0.02), up, largo * (0.68 - 0.10 * t), ancho * 1.05, c[0], c[1]))
    for fila, (L0, W0, dz, m) in enumerate(((0.40, 0.14, 0.055, 15), (0.24, 0.12, 0.080, 17), (0.13, 0.10, 0.098, 19))):
        for i in range(m):
            t = i / (m - 1)
            if t < 0.30:
                q = t / 0.30
                b, d, bo = T + V(0.34 * (1 - q), 0.0, 0), (0.75 * (1 - q) + 0.1, 0.65 + 0.35 * q, 0.02), bones[2]
            else:
                q = (t - 0.30) / 0.70
                b, bo = (T + (U - T) * (q * 2), bones[1]) if q < 0.5 else (U + (S - U) * (q * 2 - 1), bones[0])
                d = (0.08 - 0.12 * q, 1.0, 0)
            L[bo].append((b + up * dz + V(0, -0.05, 0), d, up, L0, W0, c[2 + min(fila, 1)], mixc(c[2 + min(fila, 1)], c[0], 0.4)))
    for b in bones:
        plumaje(f, "ala_" + b[:2], b, L[b])


def aguila(f, PARD=hexc("#4d3524"), OSC=hexc("#241914"), DOR=hexc("#a9793c"), CLA=hexc("#8a6a48")):
    for b, p, h, m in (("body", "root", (0, 0, 1.0), 0), ("neck", "body", (0, -0.42, 1.08), 0), ("gh", "neck", (0, -0.70, 1.24), 0), ("tail", "body", (0, 0.52, 0.98), 0),
                       ("wU.L", "body", (0.17, -0.16, 1.10), 1), ("wF.L", "wU.L", (0.62, -0.24, 1.18), 1), ("wT.L", "wF.L", (1.10, -0.20, 1.20), 1), ("claw.L", "body", (0.12, 0.10, 0.82), 1)):
        f.bone(b, p, h, bool(m))
    b = f.part("cuerpo", "pluma", lambda P: mixc(liso(PARD, len(P)), np.asarray(CLA, np.float32), 0.8 * step(noise(P * np.array([1, 0.5, 1], np.float32), 16, 2), 0.0, 0.4)), k=0.10, bone="body", h=0.0120)
    b.ell((0, 0.02, 1.0), (0.215, 0.42, 0.20), rot(6, 0, 0))
    b.ell((0, -0.26, 1.02), (0.20, 0.24, 0.205))
    b.ell((0, 0.38, 0.99), (0.13, 0.26, 0.11))
    b.cap((0, -0.40, 1.07), (0, -0.66, 1.21), 0.150, 0.110, bone="neck")
    b.rough(0.012, 14, 31)
    g = np.random.default_rng(4)
    L = []
    for i in range(120):
        t, a = g.random(), g.random() * 6.28
        c = V(0, -0.36, 1.06) * (1 - t) + V(0, -0.72, 1.255) * t
        r = 0.160 * (1 - t) + 0.108 * t
        o = V(math.cos(a), 0, math.sin(a))
        L.append((c + o * r * 0.94, o * 0.25 + V(0, 0.9, -0.35), o + V(0, 0.2, 0), 0.15, 0.055, mixc(DOR, PARD, 0.5 * (1 - t)), mixc(DOR, CLA, g.random())))
    plumaje(f, "gola", "neck", L, mir=False)
    L = []
    for i in range(150):
        y, a = g.uniform(-0.36, 0.50), g.uniform(-0.3, math.pi + 0.3)
        k = math.sqrt(max(0.05, 1 - ((y - 0.02) / 0.62) ** 2))
        o = V(math.cos(a), 0, math.sin(a))
        L.append((V(0.215 * k * math.cos(a), y, 1.0 + 0.205 * k * math.sin(a)), o * 0.12 + V(0, 1, -0.05), o, 0.17, 0.085, PARD, mixc(PARD, CLA, g.random() * 0.8)))
    plumaje(f, "lomo", "body", L, mir=False)
    h = f.part("cabeza", "pluma", DOR, k=0.05, bone="gh", h=0.0095)
    h.ell((0, -0.76, 1.285), (0.098, 0.138, 0.098))
    h.ell((0.052, -0.845, 1.325), (0.030, 0.052, 0.018), rot(-12, 14, 10), mir=True, k=0.02)
    h.rough(0.006, 20, 5)
    o = f.part("ojos_ave", "brillo", hexc("#ffb21e"), k=0, bone="gh", h=0.0070, glow=0.8, keep=1.4)
    o.ell((0.084, -0.832, 1.302), (0.014, 0.020, 0.017), rot(0, 0, 18), mir=True)
    k = f.part("pico", "hueso", lambda P: mixc(liso(hexc("#c99a3a"), len(P)), np.asarray(hexc("#1d1a1c"), np.float32), step(-P[:, 1], 0.92, 0.98)), k=0.02, bone="gh", h=0.0085)
    k.tube([(0, -0.860, 1.290), (0, -0.950, 1.290), (0, -1.025, 1.245), (0, -1.025, 1.165)], [0.050, 0.045, 0.030, 0.004], n=14, flat=(0, 0.70))
    k.tube([(0, -0.87, 1.240), (0, -0.955, 1.225), (0, -0.990, 1.210)], [0.034, 0.024, 0.008], n=8, flat=(0, 0.7))
    S, U, T = (f.bones[x][1] for x in ("wU.L", "wF.L", "wT.L"))
    ala_plumas(f, S, U, T, (PARD, OSC, CLA, mixc(DOR, PARD, 0.35)), largo=0.98)
    a = f.part("brazo_ala", "pluma", mixc(DOR, PARD, 0.4), k=0.03, bone="wU.L", h=0.0105)
    a.cap(S + V(-0.06, 0, -0.02), U, 0.100, 0.070, mir=True, flat=(2, 0.75))
    a.cap(U, T, 0.070, 0.052, bone="wF.L", mir=True, flat=(2, 0.75))
    a.cap(T, T + V(0.32, 0.015, 0.02), 0.050, 0.016, bone="wT.L", mir=True, flat=(2, 0.75))
    a.rough(0.008, 16, 6)
    L = []
    for i in range(11):
        q = (i - 5) / 5
        L.append(((0.06 * q, 0.50, 0.99 - 0.010 * abs(i - 5)), (0.42 * q, 1.0, -0.04), (0, 0, 1), 0.72 * (1 - 0.25 * abs(q) ** 1.3), 0.17, mixc(CLA, HUESO, 0.35), OSC))
    for i in range(8):
        q = (i - 3.5) / 3.5
        L.append(((0.07 * q, 0.40, 1.045), (0.30 * q, 1.0, -0.03), (0, 0, 1), 0.34, 0.13, PARD, CLA))
    plumaje(f, "cola", "tail", L, mir=False)
    g_ = f.part("garras", "cuero", hexc("#b98a35"), k=0.02, bone="claw.L", h=0.0085)
    g_.ell((0.12, 0.10, 0.84), (0.085, 0.11, 0.12), mir=True, col=PARD)
    g_.cap((0.12, 0.10, 0.80), (0.115, 0.06, 0.66), 0.045, 0.030, mir=True)
    for ang in (-50, 0, 50, 180):
        s = math.radians(ang)
        d = V(math.sin(s) * 0.7, -math.cos(s), 0)
        g_.tube([(0.115, 0.06, 0.66), V(0.115, 0.06, 0.635) + d * 0.09, V(0.115, 0.06, 0.57) + d * 0.13], [0.028, 0.024, 0.016], n=8, mir=True)
        g_.tube([V(0.115, 0.06, 0.575) + d * 0.13, V(0.115, 0.06, 0.53) + d * 0.135, V(0.115, 0.06, 0.49) + d * 0.10], [0.017, 0.013, 0.002], n=6, mir=True, col=OSC)
    return b


def jinete():
    f = Fig("jinete")
    b = aguila(f)
    ar = f.part("arnes", "cuero", CUERO2, k=0, bone="body", h=0.0095)
    ar.like(b, 0.024, ((-0.4, -0.31, 0.5), (0.4, -0.25, 1.6)))
    ar.like(b, 0.024, ((-0.4, 0.12, 0.5), (0.4, 0.17, 1.6)))
    s = f.part("silla", "cuero", CUERO, k=0.02, bone="body", h=0.0095)
    s.ell((0, -0.06, 1.205), (0.150, 0.23, 0.060))
    s.slab([(-0.13, 0), (0.13, 0), (0.10, 0.12), (0.0, 0.15), (-0.10, 0.12)], c=(0, 0.15, 1.20), M=rot(-12, 0, 0) @ FR, t=0.034, r=0.012, col=CUERO2)
    m = f.part("manta", "tela", franjas(GRANA, [(-0.27, -0.25, ORO), (0.11, 0.13, ORO)], eje=1), k=0.0, bone="body", h=0.0105)
    m.like(b, 0.036, ((-0.5, -0.29, 0.94), (0.5, 0.15, 1.6)))
    adulto(f, 0.88, 0.88, monta=("body", (0, -0.05, 0.42)))
    calzas(f, PARDO, bota=CUERO2, alta=0.55)
    t = cuerpo_tela(f, franjas(GRANA2, [], sombra=None), falda=0.16, vuelo=0.05)
    v = f.part("coleto", "cuero", CUERO, k=0.0, bone="chest", h=0.0085)
    v.like(t, 0.013, ((-0.200, -0.3, 0.90), (0.200, 0.3, 1.36)))
    cinto(f, t, grosor=0.020)
    vacio(f)
    yelmo_nasal(f)
    cf = f.part("bufanda", "tela", GRANA, k=0.02, bone="chest", h=0.0085)
    c0 = cuello(f)
    cf.tor(c0 + V(0, 0.004, -0.030), 0.098, 0.036, rot(8, 0, 0))
    cf.rough(0.010, 20, 8)
    cf.tube([c0 + V(0.04, 0.10, -0.03), c0 + V(0.08, 0.26, -0.02), c0 + V(0.06, 0.42, 0.03), c0 + V(0.12, 0.60, -0.01)], [0.03, 0.050, 0.050, 0.040], n=14, flat=(0, 0.35), bone="cape")
    for l in "LR":
        hombrera(f, l, CUERO2, n=2, oro=False)
        brazal(f, l, CUERO2, "cuero", codo=False)
    guantes(f)
    lanza(f, abajo=0.55, arriba=1.15, r=0.018)
    off = f.off
    P = {"body": (-10, 0, 0), "neck": (6, 0, 8), "gh": (12, 0, 10), "tail": (6, 0, 0), "hips": (4, 0, 0), "chest": (10, 0, 0), "head": (-6, 0, -12)}
    P["wU.L"], P["wU.R"] = (0, -26, 0), (0, 26, 0)
    P["wF.L"], P["wF.R"] = (0, 14, 6), (0, -14, -6)
    P["wT.L"], P["wT.R"] = (0, 16, 4), (0, -16, -4)
    ik(f, P, "aU.R", "aF.R", "h.R", V(-0.36, -0.30, 1.18) + off, (-1, 0.5, -0.5), rot(24, -6, 0))
    ik(f, P, "aU.L", "aF.L", "h.L", V(0.14, -0.42, 1.02) + off, (1, 0.3, -0.7), rot(40, 0, 10))
    f.poses["retrato"] = P
    f.off = None
    return f


TROPAS = {"porteador": porteador, "recluta": recluta, "alabardero": alabardero, "arquero": arquero, "caballero": caballero, "mago": mago, "minotauro": minotauro, "golem": golem, "jinete": jinete}
