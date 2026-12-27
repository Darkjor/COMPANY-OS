"""Los 13 edificios de la ciudad en sus tres aspectos. Cada función arma el suyo alrededor de (0, 0), mirando a −y."""
from kit import *  # noqa: F403


def _muro(k, p, q, h=2.0, gr=0.5, mat="sillar", al=True):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = q - p
    L = float(np.linalg.norm(d))
    a = math.degrees(math.atan2(d[1], d[0]))
    c = (p + q) / 2
    with k.en(c[0], c[1], 0, a):
        k.caja(mat, L, gr + 0.24, 0.5)
        k.caja(mat, L, gr, h, tapa="losa")
        if al:
            almenas(k, mat, (-L / 2, -gr / 2 + 0.10, h), (L / 2, -gr / 2 + 0.10, h), 0.42, 0.44, 0.34, 0.22)


def _entrada(k, w, h, d=1.4, x=0.0, y=0.0, techo=False, torres=0.0, ht=3.4, mat="sillar", pend=True, teja="pizarra"):
    """Casa de puerta con arco, rastrillo a medio alzar y torres a los lados."""
    with k.en(x, y):
        k.caja(mat, w + 1.1, d, h + 0.9, tapa="losa")
        with k.en(0, -d / 2, 0):
            puerta(k, w, h, marco="sillar2")
            for i in range(4):
                k.caja("hierro", 0.05, 0.05, h * 0.42, (i - 1.5) * w * 0.24, -0.10, h * 0.50)
        a, b = (w + 1.1) / 2 + 0.05, d / 2 + 0.05
        for p, q in (((-a, -b), (a, -b)), ((a, b), (-a, b))):
            almenas(k, mat, (*p, h + 0.9), (*q, h + 0.9), 0.44, 0.42, 0.32, 0.24)
        if torres:
            for s in (-1, 1):
                torre(k, torres, ht, s * (a + torres * 0.62), -d * 0.15, 0, mat, teja, torres * 2.1, 18, 2)
        if pend:
            pendon(k, 0.62, 0.95, 0, -d / 2 - 0.16, h + 0.86)


def fortaleza(k, t):
    if t == 1:
        torre4(k, 4.4, 6.2, 0.6, 1.8, techo="pizarra", ht=2.4, ventanas=3)
        for s, zz in ((-1, 5.2), (1, 7.0)):
            torre(k, 0.95, zz, 0.6 + s * 2.5, -0.5, techo="pizarra", ventanas=2)
        with k.en(-4.0, 1.4, 0, 90):
            k.caja("sillar", 5.0, 3.0, 2.2)
            tejado(k, "teja", 5.0, 3.0, 1.9, z=2.2, muro="sillar")
            for i in range(3):
                with k.en(0, -1.5, 0.7):
                    vano(k, 0.42, 1.0, x=(i - 1) * 1.4)
        with k.en(4.3, 2.0, 0):
            casa(k, 2.4, 2.2, 1.7, techo="teja")
        for p, q in (((-6.4, -4.2), (-1.7, -5.2)), ((1.7, -5.2), (6.4, -4.2)), ((-7.2, 4.6), (-6.6, -4.0)), ((6.6, -4.0), (7.2, 4.6))):
            _muro(k, p, q, 1.7)
        _entrada(k, 1.5, 1.9, x=0, y=-5.3)
        for x, y in ((-6.6, -4.1), (6.6, -4.1)):
            torre(k, 0.95, 2.9, x, y, techo=None, ventanas=1)
        bandera(k, 0.6, 1.8, 9.4, 2.0, 1.3, 0.75)
        for x in (-1.6, 1.6):
            antorcha(k, x, -6.4, 0)
        for x, y in ((-2.2, -2.6), (-2.8, -2.9), (3.2, -2.4)):
            barril(k, x, y, 0)
        cajon(k, 3.9, -2.7, 0, 0.6, 20)
    elif t == 2:
        k.caja("sillar", 6.0, 5.0, 6.4, 0, 2.4)
        cubierta(k, "pizarra", 6.0, 5.0, 2.7, 0, 2.4, 6.4, cumb=0.45)
        for i in range(4):
            with k.en(-2.1 + 1.4 * i, -0.1, 0):
                vano(k, 0.5, 1.5, z=2.0)
                vano(k, 0.42, 0.9, z=4.6)
        for x, y, r, h in ((-3.2, -0.1, 1.15, 8.6), (3.2, -0.1, 1.15, 8.6), (-3.2, 4.9, 1.1, 9.8), (3.2, 4.9, 1.1, 9.8)):
            torre(k, r, h, x, y, ventanas=3)
        for s in (-1, 1):
            with k.en(s * 5.4, 0.4, 0, 90):
                k.caja("sillar", 4.6, 2.4, 2.6)
                tejado(k, "teja", 4.6, 2.4, 1.7, z=2.6, muro="sillar")
                for i in range(3):
                    with k.en(0, -1.2 if s < 0 else -1.2, 0.8):
                        vano(k, 0.42, 1.05, x=(i - 1) * 1.35)
        P = [(-7.6, 4.8), (-7.4, -3.6), (-3.2, -6.0), (3.2, -6.0), (7.4, -3.6), (7.6, 4.8)]
        for a, b in zip(P, P[1:]):
            if a[0] == -3.2:
                _muro(k, a, (-1.5, -6.0), 2.3)
                _muro(k, (1.5, -6.0), b, 2.3)
            else:
                _muro(k, a, b, 2.3)
        for x, y in P[1:-1]:
            torre(k, 1.0, 3.9, x, y, ventanas=1)
        _entrada(k, 1.8, 2.3, 1.8, 0, -6.0, pend=True)
        pendon(k, 0.95, 2.2, 0, -0.16, 5.9)
        for s in (-1, 1):
            pendon(k, 0.62, 1.6, s * 1.95, -0.16, 5.6)
        bandera(k, 0, 2.4, 9.0, 2.2, 1.6, 0.9)
        escalera(k, (0, -2.6, 0), (0, -0.4, 1.1), 2.2)
        with k.en(0, -0.1, 1.05):
            puerta(k, 1.2, 1.8)
        for x in (-1.7, 1.7):
            antorcha(k, x, -7.2, 0, 1.5)
    else:
        k.caja("sillar", 7.6, 6.2, 5.6, 0, 1.8, tapa="losa")
        k.caja("sillar2", 7.9, 6.5, 0.22, 0, 1.8, 3.4)
        for p, q in (((-3.9, -1.4), (3.9, -1.4)), ((3.9, -1.4), (3.9, 5.0)), ((-3.9, 5.0), (-3.9, -1.4))):
            almenas(k, "sillar", (*p, 5.6), (*q, 5.6), 0.5, 0.5, 0.4, 0.28)
        k.caja("sillar", 5.0, 4.4, 4.2, 0, 2.6, 5.6)
        cubierta(k, "pizarra", 5.0, 4.4, 3.0, 0, 2.6, 9.8, cumb=0.4)
        for i in range(5):
            with k.en(-3.0 + 1.5 * i, -1.3, 0):
                vano(k, 0.56, 1.9, z=1.6) if i != 2 else None
        for i in range(3):
            with k.en(-1.5 + 1.5 * i, 0.4, 5.6):
                vano(k, 0.6, 1.9, z=1.0)
        # gran torre del homenaje
        torre(k, 1.9, 14.6, 0, 4.2, ventanas=5, ht=5.6)
        for x, y, r, h, u in ((-4.0, -1.3, 1.25, 8.0, None), (4.0, -1.3, 1.25, 8.0, None), (-4.1, 5.0, 1.25, 11.4, None), (4.1, 5.0, 1.25, 11.4, None), (-2.6, 0.5, 0.8, 11.6, 3.0), (2.6, 0.5, 0.8, 11.6, 3.0)):
            torre(k, r, h, x, y, ventanas=3, ht=u)
        for s in (-1, 1):
            with k.en(s * 6.2, 1.0, 0, 90):
                k.caja("sillar", 5.4, 2.6, 3.2)
                tejado(k, "teja", 5.4, 2.6, 1.9, z=3.2, muro="sillar")
                for i in range(4):
                    with k.en(0, -1.3, 0.9):
                        vano(k, 0.44, 1.3, x=(i - 1.5) * 1.25)
        P = [(-8.4, 5.0), (-8.3, -3.8), (-4.0, -6.6), (4.0, -6.6), (8.3, -3.8), (8.4, 5.0)]
        for a, b in zip(P, P[1:]):
            if a[0] == -4.0:
                _muro(k, a, (-1.8, -6.6), 2.8, 0.7)
                _muro(k, (1.8, -6.6), b, 2.8, 0.7)
            else:
                _muro(k, a, b, 2.8, 0.7)
        for x, y in P[1:-1]:
            torre(k, 1.15, 4.8, x, y, ventanas=1)
        _entrada(k, 2.0, 2.7, 2.2, 0, -6.6, torres=1.0, ht=5.6)
        escalera(k, (0, -4.0, 0), (0, -1.6, 1.4), 2.6)
        with k.en(0, -1.3, 1.35):
            puerta(k, 1.5, 2.3)
        pendon(k, 1.1, 2.6, 0, 0.28, 9.5)
        for s in (-1, 1):
            pendon(k, 0.7, 2.2, s * 2.25, -1.46, 5.2)
        bandera(k, 0, 4.2, 22.0, 1.8, 1.8, 0.95)
        for x, y, z in ((-4.1, 5.0, 16.0), (4.1, 5.0, 16.0)):
            bandera(k, x, y, z, 1.2, 1.1, 0.6)
        for x in (-2.6, 2.6):
            antorcha(k, x, -8.0, 0, 1.6)


def nido(k, t):
    """Torre redonda partida: por el frente falta el muro, y dentro está la cama de paja donde duerme ella."""
    g = k.g
    r = (4.7, 5.0, 5.3)[t - 1]
    mat = "basalto"
    k.cil(mat, r + 0.9, r + 0.5, 0.5, n=36, tapa="losa")
    k.cil("losa", r + 0.45, r + 0.45, 0.12, z=0.5, n=36)
    # muro roto: alto atrás, dentado hacia el frente
    n = 34
    for i in range(n):
        a0, a1 = -52 + 284 * i / n, -52 + 284 * (i + 1) / n
        u = 1 - abs((i + 0.5) / n * 2 - 1)
        alto = (0.7 + (3.4, 4.4, 5.6)[t - 1] * u ** (1.15, 0.8, 0.55)[t - 1]) * (1 + ((0.30, 0.16, 0.05)[t - 1]) * (g.random() - 0.5) * 2)
        with k.en():
            k.anillo(mat, r - 0.45, r + 0.35, alto, 0, 0, 0.55, 2, a0, a1)
    for i in range((10, 6, 3)[t - 1]):
        a = math.radians(-90 + (g.random() - 0.5) * 150)
        d = r + 0.6 + g.random() * 1.2
        with k.en(d * math.cos(a), d * math.sin(a), 0.1, g.random() * 360, 1, 12):
            k.caja(mat, 0.5 + 0.4 * g.random(), 0.45, 0.36)
    # cama
    V, T = esfera(4)
    P = V * [r * 0.80, r * 0.74, 0.62] * (1 + 0.10 * fbm(V * 3.2, 4))[:, None]
    hueco = np.exp(-((V[:, 0] ** 2 + V[:, 1] ** 2) / 0.42))
    P[:, 2] = np.maximum(P[:, 2] - 0.42 * hueco * (V[:, 2] > 0), -0.05)
    k.malla("heno", P + [0, -0.2, 0.62], T, np.column_stack([np.arctan2(V[:, 1], V[:, 0]) * 4, np.hypot(V[:, 0], V[:, 1]) * 4]))
    for i in range(70):
        a, d = g.random() * 6.28, r * (0.62 + 0.24 * g.random())
        p = np.array([d * math.cos(a), d * 0.94 * math.sin(a) - 0.2, 0.70 + 0.35 * g.random()])
        b = a + 1.4 + g.random()
        k.palo("heno", p, p + [0.7 * math.cos(b), 0.7 * math.sin(b), 0.12 * g.random()], 0.028, 0.012, 4)
    # nichos y pilares por dentro
    for a in (40, 65, 90, 115, 140):
        t_ = math.radians(a)
        with k.en((r - 0.47) * math.cos(t_), (r - 0.47) * math.sin(t_), 0.6, a - 90):
            if t > 1 or a == 90:
                vano(k, 0.8, 1.9, "sombra" if a % 2 else "ventana", "sillar2", prof=0.12, reja=False)
    if t >= 2:
        for a in (-58, 238) if t == 2 else (-58, 238, 20, 160):
            q = math.radians(a)
            x, y = (r + 0.1) * math.cos(q), (r + 0.1) * math.sin(q)
            k.caja(mat, 1.2, 1.2, 2.2 if a in (-58, 238) else 1.2, x, y, 0.5, "losa")
            zz = 2.7 if a in (-58, 238) else 1.7
            k.cil("hierro", 0.34, 0.62, 0.45, x, y, zz, 12, False)
            llama(k, x, y, zz + 0.62, 0.60)
    if t == 2:
        for a in (55, 125):
            q = math.radians(a)
            bandera(k, r * math.cos(q), r * math.sin(q), 4.4, 2.0, 1.2, 0.7)
    if t == 3:
        # costillas de una cúpula que nunca se cerró, para que pueda salir volando
        for a in (18, 42, 66, 90, 114, 138, 162):
            q = math.radians(a)
            pts = []
            for i in range(9):
                s = i / 8
                rr = r * math.cos(s * 1.05) + 0.05
                pts.append((rr * math.cos(q), rr * math.sin(q), 5.4 + 4.6 * math.sin(s * 1.05)))
            for p, q2 in zip(pts, pts[1:]):
                k.viga("sillar2", p, q2, 0.34, 0.42)
            k.malla("oro", esfera(2)[0] * 0.26 + pts[-1], esfera(2)[1])
        k.anillo("oro", r + 0.36, r + 0.46, 0.18, z=2.6, n=36, a0=-45, a1=225)
        for a in (30, 60, 120, 150):
            q = math.radians(a)
            with k.en((r - 0.5) * math.cos(q), (r - 0.5) * math.sin(q), 0, a - 90):
                pendon(k, 0.8, 2.0, z=4.6)


def _campo(k, x, y, w, d, g=0.0, mat="trigo", n=None):
    """Bancal con surcos y siembra."""
    with k.en(x, y, 0, g):
        k.caja("surco", w, d, 0.14)
        m = n or max(3, int(d / 0.42))
        for i in range(m):
            yy = -d / 2 + (i + 0.5) * d / m
            q = max(4, int(w / 0.30))
            V, T, U = [], [], []
            for j in range(q + 1):
                xx = -w / 2 + 0.12 + (w - 0.24) * j / q
                h = (0.50 if mat == "trigo" else 0.24) * (0.85 + 0.3 * k.g.random())
                e = 0.15 if mat == "trigo" else 0.13
                b = len(V)
                V += [(xx, yy - e, 0.10), (xx + 0.04, yy - e * 0.8, h * 0.8), (xx, yy, h + 0.08), (xx - 0.03, yy + e * 0.8, h * 0.8), (xx, yy + e, 0.10)]
                U += [(xx, 0), (xx, 0.2), (xx, 0.4), (xx, 0.6), (xx, 0.8)]
                if j:
                    for c in range(4):
                        a = b - 5 + c
                        T += [(a, a + 5, a + 1), (a + 1, a + 5, a + 6)]
            k.malla(mat, V, T, U)


def _molino(k, x, y, h=4.6, g=-25.0):
    with k.en(x, y, 0, g):
        k.cil("sillar", 1.45, 1.35, 1.2, n=16, tapa=False)
        k.cil("cal", 1.35, 0.98, h - 1.2, z=1.2, n=16, tapa=False)
        cono(k, "paja", 0.98, 1.5, z=h, vuelo=0.26, n=16, remate=False)
        with k.en(0, -1.40):
            puerta(k, 0.8, 1.3)
        with k.en(0.1, -1.12, 0):
            vano(k, 0.4, 0.6, z=2.6, marco="viga", arco=False)
        k.palo("viga", (0, -0.6, h - 0.35), (0, -1.75, h - 0.25), 0.13)
        c = np.array([0, -1.70, h - 0.25])
        for i in range(4):
            a = math.radians(22 + 90 * i)
            u, v = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)])
            k.viga("viga", c, c + u * 2.7, 0.09)
            for j in range(6):
                p = c + u * (0.7 + 0.38 * j)
                k.viga("viga", p - v * 0.03, p + v * 0.62, 0.045)
            P = [c + u * 0.65 + v * 0.05, c + u * 2.68 + v * 0.05, c + u * 2.68 + v * 0.64, c + u * 0.65 + v * 0.64]
            P = [p + [0, -0.05, 0] for p in P]
            k.cara("lona", P)
            k.cara("lona", [p + [0, 0.01, 0] for p in P][::-1])


def granja(k, t):
    _campo(k, 3.0, -3.0, 5.0, 3.0, 4)
    _campo(k, -3.6, -4.0, 4.4, 2.4, -6, "huerta")
    if t == 1:
        casa(k, 3.0, 2.4, 1.7, -2.4, 1.6, 0, -8, "paja", "cal2")
        with k.en(2.4, 2.4, 0, 14):
            k.caja("tabla2", 3.0, 2.4, 1.7)
            tejado(k, "paja", 3.0, 2.4, 1.6, z=1.7, muro="tabla2")
            with k.en(0, -1.2):
                k.caja("viga", 1.4, 0.06, 1.4, 0, -0.03)
        monton(k, 5.0, 1.6, 0, 0.85, 0.9)
        carreta(k, -0.2, -0.6, 0, 200)
    elif t == 2:
        casa(k, 3.4, 2.6, 1.8, -3.4, 1.4, 0, -8, "teja", "cal", 2, 1.6)
        with k.en(0.9, 3.0, 0, 6):
            k.caja("sillar", 3.8, 2.8, 0.8)
            k.caja("tabla2", 3.8, 2.8, 1.5, z=0.8)
            tejado(k, "paja", 3.8, 2.8, 2.0, z=2.3, muro="tabla2")
            with k.en(0, -1.4):
                puerta(k, 1.5, 1.8, marco="viga", hoja="tabla")
        _molino(k, 5.0, 2.0)
        monton(k, 2.2, 0.2, 0, 0.8, 0.9)
        monton(k, 3.2, 0.5, 0, 0.6, 0.9)
        carreta(k, -0.6, -1.0, 0, 200)
    else:
        casa(k, 3.8, 2.8, 1.9, -3.6, 2.2, 0, -6, "teja", "cal", 3, 1.9)
        with k.en(0.6, 3.6, 0, 4):
            k.caja("sillar", 4.6, 3.0, 2.5)
            tejado(k, "teja", 4.6, 3.0, 2.2, z=2.5, muro="sillar")
            for x in (-1.2, 1.2):
                with k.en(x, -1.5):
                    puerta(k, 1.4, 1.8, hoja="tabla")
        _molino(k, 5.2, 3.2, 5.2)
        _molino(k, 5.6, -0.4, 4.4, -35)
        with k.en(-6.0, 0.2):
            k.cil("sillar", 0.85, 0.85, 3.2, n=14)
            cono(k, "paja", 0.85, 1.4, z=3.2, n=14, remate=False)
        for i in range(3):
            monton(k, 1.0 + i * 1.2, 0.8 + 0.2 * (i % 2), 0, 0.7, 0.9)
        carreta(k, -0.8, -0.6, 0, 195)
        _campo(k, -0.2, -6.0, 3.0, 1.3, 0, "trigo")
    cerca(k, [(-6.2, -5.6), (-1.0, -5.4), (-1.0, -2.4)])
    cerca(k, [(0.2, -4.9), (5.9, -4.6), (6.2, -1.2)])
    for x, y in ((-6.3, -1.8), (6.4, 5.0), (-6.2, 4.0)):
        arbol(k, x, y, 0, 2.4, "hoja2" if x > 0 else "hoja")


def _noria(k, x, y, z, r, g=90.0, an=0.7):
    """Rueda de agua con cangilones."""
    with k.en(x, y, z, g):
        for s in (-1, 1):
            rueda(k, 0, s * an / 2, 0, r, 0, "tabla2", 0.08, 8, "viga")
        for i in range(16):
            a = 2 * math.pi * i / 16
            with k.en(r * 0.96 * math.cos(a), 0, r * 0.96 * math.sin(a)):
                k.viga("tabla", (0, -an / 2, 0), (0, an / 2, 0), 0.30, 0.05)
        k.palo("viga", (0, -an, 0), (0, an + 0.6, 0), 0.13)


def aserradero(k, t):
    # poza y canal
    k.cil("agua", 2.0, 2.0, 0.08, -4.0, -1.4, -0.02, 24)
    for i in range(16):
        a = 2 * math.pi * i / 16
        roca(k, 0.26 + 0.14 * k.g.random(), -4.0 + 2.1 * math.cos(a), -1.4 + 2.1 * math.sin(a), 0.05, "roca_c", 0.8, n=2)
    H = (2.2, 2.6, 2.8)[t - 1]
    W = (3.8, 4.6, 4.8)[t - 1]
    with k.en(0.2, 1.2):
        k.caja("sillar", W, 3.0, 0.8)
        for x in (-W / 2 + 0.1, 0, W / 2 - 0.1):
            for y in (-1.4, 1.4):
                k.caja("viga", 0.20, 0.20, H, x, y, 0.8)
        k.caja("tabla2", W, 0.10, H, 0, 1.45, 0.8)
        if t > 1:
            k.caja("tabla2", 0.10, 3.0, H, -W / 2, 0, 0.8)
            k.caja("tabla2", W * 0.45, 0.10, H, -W * 0.27, -1.45, 0.8)
            k.caja("tabla", W + 0.3, 3.2, 0.14, z=0.8 + H)
            entra = 0.94 + H
            if t == 3:
                with k.en(0, 0, 0):
                    entramado(k, W, 3.0, 1.9, entra, "cal")
                for i in range(3):
                    with k.en((i - 1) * 1.5, -1.55, entra + 0.5):
                        vano(k, 0.5, 0.8, marco="viga", arco=False)
                entra += 1.9
            tejado(k, "teja", W, 3.0, 1.9, z=entra, muro="cal" if t == 3 else "tabla2")
        else:
            tejado(k, "paja", W, 3.0, 1.6, z=0.8 + H, muro="tabla2")
        # mesa con el tronco a medio cortar
        k.caja("viga", 2.6, 0.5, 0.12, 0.9, -0.7, 1.4)
        k.palo("tronco", (-0.4, -0.7, 1.75), (2.3, -0.7, 1.75), 0.24)
        k.cil("hierro", 0.55, 0.55, 0.03, 0, 0, 0, 24) if False else None
        rueda(k, 1.1, -0.7, 1.75, 0.62, 0, "hierro", 0.03, 3)
        _noria(k, -W / 2 - 0.55, -0.4, 1.0, 1.55 if t < 3 else 1.9)
        k.viga("tabla", (-W / 2 - 0.55, 3.4, 3.0), (-W / 2 - 0.55, 0.2, 2.75), 0.6, 0.12)
        for y in (3.2, 1.6):
            k.palo("viga", (-W / 2 - 0.55, y, 0), (-W / 2 - 0.55, y, 2.8), 0.08)
    lenos(k, 3.6, -1.6, 0, 3 + t, 0.19, 2.0, 80)
    lenos(k, 0.8, -2.9, 0, 2 + t, 0.17, 2.2, 6)
    # tablas apiladas
    for j in range(3 + 2 * t):
        k.caja("corte", 1.7, 0.75, 0.07, -1.4, -2.7, 0.05 + 0.10 * j)
    if t >= 2:
        # grúa
        k.palo("viga", (4.4, 0.8, 0), (4.4, 0.8, 4.4), 0.14, 0.11)
        k.viga("viga", (4.4, 0.8, 4.2), (3.2, -1.4, 4.9), 0.14)
        k.viga("viga", (4.4, 0.8, 2.6), (3.7, -0.5, 4.5), 0.10)
        k.palo("hierro", (3.2, -1.4, 4.9), (3.2, -1.4, 2.3), 0.025)
        k.palo("tronco", (2.3, -1.6, 2.2), (4.1, -1.2, 2.2), 0.18)
        carreta(k, -0.6, -4.2, 0, 10, "")
    if t == 3:
        lenos(k, 4.6, 3.6, 0, 5, 0.18, 2.4, 0)
        k.caja("sillar", 0.6, 0.6, 3.6, 1.6, 2.6, 3.4)


def _bloques(k, L, mat="sillar2"):
    for x, y, z, a, b, c, g in L:
        with k.en(x, y, z, g):
            k.caja(mat, a, b, c)


def _frente(k, alto, fondo=0, paso=0.075):
    """Un cerro de caliza al que ya le sacaron bloques: por fuera es roca viva, por dentro quedan terrazas a escuadra."""
    from skimage.measure import marching_cubes
    g = k.g
    x, y, z = np.arange(-5.7, 5.7, paso), np.arange(0.2, 7.2, paso), np.arange(-0.5, alto + 1.3, paso)
    X, Y, Z = np.meshgrid(x, y, z, indexing="ij")
    P = np.column_stack([X.ravel(), Y.ravel(), Z.ravel()])
    s = g.random() * 40
    bulto = fbm(P * 0.5 + s, 4) * 0.46 + cresta(P * 1.3 + s, 3) * 0.13 + fbm(P * 3.1 + s, 3) * 0.06
    # el cerro: un huevo ancho rebanado por planos al azar, como los demás peñascos
    E = P / [5.1, 3.2, alto * 1.10] - [0, 4.0 / 3.2, 0]
    E[:, 2] = np.maximum(E[:, 2], 0)
    r = np.sqrt((E ** 2).sum(1))
    for _ in range(26):
        d = g.normal(size=3) * [1, 1, 0.8]
        d[2] = abs(d[2])
        r = np.maximum(r, E @ (d / np.linalg.norm(d)) + 0.10 + 0.13 * g.random())
    roca_ = (r - 1.0) * 2.4 - bulto
    # lo que ya se cortó: cada columna de bloques tiene su propia altura, siempre a escuadra
    bx, by, bz = 1.02, 0.92, 0.56
    nx, ny = 9, 6
    H = np.zeros((nx, ny))
    for i in range(nx):
        lado = abs(i - (nx - 1) / 2) / ((nx - 1) / 2)
        # terrazas anchas de dos hileras, con algún bloque de más o de menos en el filo
        filo = 1 + int(g.random() < 0.3) - int(lado > 0.7)
        for j in range(ny):
            n = 0 if j < filo else 2 + 2 * ((j - filo) // 2)
            H[i, j] = (n + (1 if n and g.random() < 0.16 else 0)) * bz
    H = np.maximum.accumulate(H, axis=1)
    i = np.clip(np.floor((P[:, 0] + nx * bx / 2) / bx).astype(int), 0, nx - 1)
    j = np.clip(np.floor((P[:, 1] - 0.9) / by).astype(int), 0, ny - 1)
    dentro = (np.abs(P[:, 0]) < nx * bx / 2 - 0.35) & (P[:, 1] < 0.9 + ny * by - fondo)
    # distancia a la cara cortada: por arriba y por los cantos de cada bloque
    fx = np.abs((P[:, 0] + nx * bx / 2) / bx - i - 0.5)
    fy = np.abs((P[:, 1] - 0.9) / by - j - 0.5)
    junta = np.maximum(fx * bx - bx / 2 + 0.035, fy * by - by / 2 + 0.035) * 0.9
    corte = np.where(dentro, np.maximum(P[:, 2] - H[i, j], np.where(P[:, 2] > H[i, j] - bz * 0.55, junta, -9)), -9)
    D = np.maximum(roca_, corte)
    # solo la pieza grande: el ruido deja migajas flotando
    from scipy import ndimage as nd
    n, _ = nd.label(D.reshape(X.shape) < 0)
    t = np.bincount(n.ravel())
    t[0] = 0
    D = np.where((n.ravel() == t.argmax()) | (n.ravel() == 0), D, 0.02)
    V, T, _, _ = marching_cubes(D.reshape(X.shape).astype(np.float32), 0.0, spacing=(paso,) * 3)
    V = V + [x[0], y[0], z[0]]
    T = T[:, ::-1]
    ix = np.clip(((V - [x[0], y[0], z[0]]) / paso).round().astype(int), 0, np.array(X.shape) - 1)
    # la frontera entre lo cortado y lo vivo se alisa: voxel a voxel saldría en dientes
    c = (nd.gaussian_filter((corte > roca_ - 0.02).reshape(X.shape).astype(np.float32), 3.2) > 0.5)[ix[:, 0], ix[:, 1], ix[:, 2]]
    m = c[T].sum(1) >= 2
    k.malla("corte", V, T[m])
    k.malla("roca_c", V, T[~m])
    return H, bx, by, nx


def _grua(k, x, y, z, h=4.2, L=3.0, g=-40.0, carga=True, rueda_=False):
    with k.en(x, y, z, g):
        k.caja("viga", 1.5, 0.22, 0.22)
        k.caja("viga", 0.22, 1.5, 0.22)
        k.palo("viga", (0, 0, 0), (0, 0, h), 0.16, 0.13)
        for sx, sy in ((0.65, 0), (-0.65, 0), (0, 0.65), (0, -0.65)):
            k.viga("viga", (sx, sy, 0.2), (0, 0, 1.4), 0.10)
        k.viga("viga", (0, 0.5, h - 0.5), (0, -L, h + 0.9), 0.17)
        k.viga("viga", (0, -0.1, h * 0.5), (0, -L * 0.55, h + 0.35), 0.11)
        k.palo("hierro", (0, -L, h + 0.8), (0, -L, h * 0.42), 0.028)
        if carga:
            k.caja("corte", 0.75, 0.55, 0.5, 0, -L, h * 0.42 - 0.62)
            k.palo("hierro", (0, -L, h * 0.42), (0.3, -L, h * 0.42 - 0.12), 0.02)
            k.palo("hierro", (0, -L, h * 0.42), (-0.3, -L, h * 0.42 - 0.12), 0.02)
        if rueda_:
            _noria(k, 0.0, 1.0, 1.35, 1.25, 0, 0.8)


def cantera(k, t):
    g = k.g
    H, bx, by, nx = _frente(k, (2.9, 3.6, 4.3)[t - 1])
    for x, y, r in ((-5.0, 1.2, 0.75), (-5.4, 2.6, 0.95), (5.0, 0.9, 0.8), (5.5, 2.4, 1.0)):
        roca(k, r, x, y, 0.1, "roca_c", 0.9, n=3)
    for _ in range(9 + 3 * t):
        roca(k, 0.09 + 0.15 * g.random(), -4.2 + 8.4 * g.random(), -0.3 + 1.1 * g.random(), 0.02, "roca_c", 0.8, n=2)
    _bloques(k, [(-1.8, -1.6, 0, 0.95, 0.62, 0.52, 10), (-2.6, -2.5, 0, 0.95, 0.62, 0.52, -14), (-2.05, -1.75, 0.52, 0.9, 0.6, 0.5, 24), (1.0, -2.8, 0, 1.1, 0.6, 0.55, 6), (-3.6, -0.8, 0, 0.8, 0.6, 0.5, 50)], "corte")
    # escaleras de mano para subir a las terrazas
    for x, h in ((-2.2, 1.9), (2.6, 2.4))[: t]:
        for s in (-0.2, 0.2):
            k.palo("viga", (x + s, 0.6, 0), (x + s, 1.75, h), 0.045)
        for i in range(int(h / 0.3)):
            f = (i + 0.6) * 0.3 / h
            k.palo("viga", (x - 0.2, 0.6 + 1.15 * f, h * f), (x + 0.2, 0.6 + 1.15 * f, h * f), 0.03)
    _grua(k, 1.6, -0.4, 0, 3.4 + 0.5 * t, 2.6, -30, True, t >= 2)
    carreta(k, -0.2, -3.4, 0, 12, "piedra")
    if t >= 2:
        with k.en(-3.9, -2.4, 0, 20):
            for x in (-0.9, 0.9):
                for y in (-0.7, 0.7):
                    k.caja("viga", 0.14, 0.14, 1.6, x, y)
            tejado(k, "tabla", 1.8, 1.4, 0.7, z=1.6, muro="tabla2")
        _bloques(k, [(3.4, -2.6, 0, 1.0, 0.7, 0.6, 0), (3.4, -2.6, 0.6, 1.0, 0.7, 0.6, 4), (4.3, -2.2, 0, 1.0, 0.7, 0.6, -8)], "corte")
    if t == 3:
        _grua(k, -2.6, 0.2, 0, 5.2, 3.0, 35, True, True)
        # una columna labrada, lista para irse, y otra a medio labrar
        for x, y, h in ((3.0, -0.9, 2.2), (4.1, -0.7, 1.3)):
            k.caja("corte", 0.95, 0.95, 0.26, x, y)
            k.cil("corte", 0.35, 0.31, h, x, y, 0.26, 18)
        k.caja("corte", 0.92, 0.92, 0.26, 3.0, -0.9, 2.46)
        for x in (-4.9, 5.0):
            bandera(k, x, -3.2, 0, 2.6, 0.9, 0.5)


def mina(k, t):
    g = k.g
    # el cerro
    for x, y, r, a in ((-1.9, 2.2, 2.3, 1.15), (1.9, 2.4, 2.4, 1.25), (0, 3.4, 2.8, 1.35), (-3.6, 1.2, 1.4, 0.9), (3.7, 1.0, 1.5, 0.9), (0, 2.0, 1.9, 1.5)):
        roca(k, r, x, y, 0.4, "roca", a, n=4)
    with k.en(0, 0.1, 0):
        k.cara("sombra", [(-1.0, 0.0, 0), (1.0, 0.0, 0), (0.85, 0.0, 2.1), (-0.85, 0.0, 2.1)])
        for y in (-0.12, -0.7) if t == 1 else (-0.12, -0.75, -1.4):
            for s in (-1, 1):
                k.viga("viga", (s * 1.12, y, 0), (s * 0.92, y, 2.15), 0.26)
            k.viga("viga", (-1.35, y, 2.22), (1.35, y, 2.22), 0.30)
        k.caja("tabla2", 2.5, 1.0 if t == 1 else 1.7, 0.10, 0, -0.42 if t == 1 else -0.8, 2.36)
        antorcha(k, -1.5, -1.0, 0, 1.2)
    for s in (-1, 1):
        k.viga("hierro", (s * 0.34, 0.2, 0.09), (s * 0.34 + 0.5, -4.2, 0.09), 0.07)
    for i in range(9):
        k.viga("viga", (-0.6 + 0.05 * i, -0.2 - i * 0.48, 0.03), (0.6 + 0.05 * i, -0.2 - i * 0.48, 0.03), 0.16, 0.06)
    with k.en(0.35, -2.6, 0.08, -96):
        k.caja("tabla2", 1.1, 0.8, 0.55, z=0.24)
        for i in range(5):
            roca(k, 0.22, -0.35 + 0.17 * i, 0.12 * (-1) ** i, 0.85, "mineral", n=2)
        for a in (-0.35, 0.35):
            for b in (-0.4, 0.4):
                rueda(k, a, b, 0.17, 0.17, 0, "hierro", 0.05, 4)
    for i in range(7 + 4 * t):
        roca(k, 0.22 + 0.16 * g.random(), 2.5 + 1.1 * g.random(), -2.0 - 1.1 * g.random(), 0.1 + 0.35 * g.random(), "mineral", 0.8, n=2)
    barril(k, -2.4, -1.4, 0)
    cajon(k, -2.9, -2.0, 0, 0.55, 14)
    if t >= 2:
        # castillete con polea
        with k.en(-2.9, -0.2, 0, 10):
            for a in (-0.8, 0.8):
                for b in (-0.8, 0.8):
                    k.viga("viga", (a, b, 0), (a * 0.35, b * 0.35, 4.2), 0.16)
            for z in (1.3, 2.7):
                f = 1 - 0.65 * z / 4.2
                for p, q in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                    k.viga("viga", (p[0] * 0.8 * f, p[1] * 0.8 * f, z), (q[0] * 0.8 * f, q[1] * 0.8 * f, z), 0.09)
            rueda(k, 0, 0, 4.4, 0.5, 0, "viga", 0.1, 6)
            k.palo("hierro", (0.45, 0, 4.3), (0.45, 0, 0.3), 0.025)
            k.caja("sombra", 0.8, 0.8, 0.06)
    if t == 3:
        # horno de fundición
        with k.en(3.4, -0.4, 0, -12):
            k.caja("sillar", 2.2, 2.0, 1.9)
            k.caja("sillar2", 2.4, 2.2, 0.18, z=1.9)
            k.cil("sillar", 0.62, 0.46, 3.4, 0.2, 0.3, 2.0, 14, "sombra")
            k.cil("sillar2", 0.56, 0.56, 0.16, 0.2, 0.3, 5.2, 14)
            with k.en(0, -1.0):
                vano(k, 1.0, 1.1, "fuego", "sillar2", z=0.25, reja=False)
        for i in range(3):
            for j in range(3 - i):
                k.caja("hierro", 0.62, 0.24, 0.16, 1.2 + j * 0.3, -3.2, 0.02 + i * 0.17)


def casas(k, t):
    if t == 1:
        casa(k, 2.6, 2.1, 1.5, -3.2, 1.6, 0, 12, "paja", "cal2")
        casa(k, 2.6, 2.1, 1.5, 0.6, 2.8, 0, -6, "paja", "cal")
        casa(k, 2.4, 2.0, 1.5, 3.6, 0.2, 0, -20, "paja", "cal2")
        cerca(k, [(-5.0, -1.2), (-2.0, -1.8)])
        _campo(k, -2.8, -3.0, 2.8, 1.5, 6, "huerta")
    elif t == 2:
        casa(k, 2.6, 2.1, 1.6, -4.0, 1.4, 0, 14, "teja", "cal", 2)
        casa(k, 2.6, 2.2, 1.6, -0.8, 3.4, 0, 2, "teja", "cal2", 2, 1.7)
        casa(k, 2.6, 2.1, 1.6, 2.6, 2.6, 0, -8, "teja", "cal", 2)
        casa(k, 2.4, 2.0, 1.6, 4.4, -0.8, 0, -24, "teja", "cal2")
        casa(k, 2.4, 2.0, 1.5, -3.6, -2.6, 0, 18, "paja", "cal")
    else:
        casa(k, 2.6, 2.1, 1.6, -4.6, 1.8, 0, 12, "teja", "cal", 3, 1.7)
        casa(k, 2.6, 2.2, 1.6, -1.8, 4.0, 0, 4, "teja", "cal2", 3, 1.8)
        casa(k, 2.6, 2.1, 1.6, 1.4, 4.1, 0, -4, "teja", "cal", 3, 1.7)
        casa(k, 2.6, 2.1, 1.6, 4.4, 2.2, 0, -14, "teja", "cal2", 3, 1.8)
        casa(k, 2.4, 2.0, 1.6, 5.0, -1.2, 0, -28, "teja", "cal", 2)
        casa(k, 2.4, 2.0, 1.6, -4.6, -2.0, 0, 24, "teja", "cal2", 2)
        casa(k, 2.2, 1.9, 1.5, -1.4, -4.2, 0, 10, "teja", "cal")
    # pozo o fuente en la plaza
    if t < 3:
        k.anillo("sillar", 0.42, 0.62, 0.7, 0.4, -0.8, 0, 14)
        k.cil("agua_n", 0.42, 0.42, 0.45, 0.4, -0.8, 0, 14)
        for s in (-1, 1):
            k.palo("viga", (0.4 + s * 0.6, -0.8, 0), (0.4 + s * 0.6, -0.8, 1.7), 0.06)
        with k.en(0.4, -0.8, 1.65):
            tejado(k, "paja" if t == 1 else "teja", 1.3, 0.9, 0.55, muro="tabla2", gr=0.08)
    else:
        k.anillo("sillar2", 1.05, 1.30, 0.5, 0.6, -0.4, 0, 20)
        k.cil("agua", 1.05, 1.05, 0.36, 0.6, -0.4, 0, 20)
        k.cil("sillar2", 0.22, 0.16, 1.5, 0.6, -0.4, 0, 10)
        k.cil("sillar2", 0.2, 0.55, 0.22, 0.6, -0.4, 1.4, 14)
        k.malla("oro", esfera(2)[0] * 0.17 + [0.6, -0.4, 1.95], esfera(2)[1])
        # puestos de mercado
        for x, y, m in ((2.8, -3.2, "grana"), (1.0, -4.0, "lona")):
            with k.en(x, y, 0, 8):
                for a in (-0.7, 0.7):
                    for b, h in ((-0.45, 1.25), (0.45, 1.55)):
                        k.palo("viga", (a, b, 0), (a, b, h), 0.04)
                k.cara(m, [(-0.85, -0.65, 1.22), (0.85, -0.65, 1.22), (0.85, 0.55, 1.62), (-0.85, 0.55, 1.62)])
                k.caja("tabla", 1.5, 0.6, 0.62, 0, -0.1)
                for i in range(6):
                    copa(k, 0.10, -0.6 + 0.24 * i, -0.15, 0.68, "huerta" if i % 2 else "grana", 1, 1)
    barril(k, 1.6, 0.9, 0)
    carreta(k, -0.6 if t < 3 else 2.4, -2.6 if t < 3 else -5.2, 0, 15)


def _muneco(k, x, y, g=0.0):
    with k.en(x, y, 0, g):
        k.palo("viga", (0, 0, 0), (0, 0, 1.5), 0.06)
        k.palo("viga", (-0.5, 0, 1.05), (0.5, 0, 1.05), 0.05)
        copa(k, 0.26, 0, 0, 1.0, "heno", 1.25, 2)
        copa(k, 0.16, 0, 0, 1.55, "heno", 1, 2)


def _diana(k, x, y, g=0.0):
    with k.en(x, y, 0, g):
        for s in (-1, 1):
            k.viga("viga", (s * 0.5, 0.35, 0), (s * 0.25, 0, 1.6), 0.07)
        with k.en(0, -0.06, 1.05, 0, 1, 80):
            k.cil("heno", 0.62, 0.62, 0.16, n=20)
            for r, m, z in ((0.50, "lona", 0.165), (0.36, "grana", 0.172), (0.18, "oro", 0.18)):
                k.cara(m, [(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, 6.283, 21)[:-1]])


def _armero(k, x, y, g=0.0):
    with k.en(x, y, 0, g):
        for s in (-1, 1):
            k.caja("viga", 0.10, 0.5, 0.10, s * 0.7, 0)
            k.caja("viga", 0.10, 0.10, 1.1, s * 0.7, 0)
        k.caja("viga", 1.5, 0.08, 0.10, 0, 0, 0.95)
        for i in range(6):
            a = -0.58 + 0.23 * i
            k.palo("viga", (a, -0.25, 0), (a, 0.10, 1.8), 0.028)
            k.palo("hierro", (a, 0.10, 1.8), (a, 0.15, 2.08), 0.05, 0.005, 5)


def cuartel(k, t):
    W = (4.6, 5.4, 5.6)[t - 1]
    with k.en(-0.6 if t < 3 else 0, 2.6, 0):
        k.caja("sillar", W, 2.8, 2.1)
        z = 2.1
        if t > 1:
            k.caja("viga", W + 0.3, 3.1, 0.14, z=z)
            entramado(k, W + 0.24, 3.04, 1.8, z + 0.14, "cal")
            for i in range(4):
                with k.en((i - 1.5) * 1.25, -1.57, z + 0.6):
                    vano(k, 0.45, 0.75, marco="viga", arco=False)
            z += 1.94
        tejado(k, "teja", W + (0.24 if t > 1 else 0), 2.8 + (0.24 if t > 1 else 0), 1.9, z=z, muro="sillar" if t == 1 else "cal")
        with k.en(0, -1.4):
            puerta(k, 1.2, 1.7)
            for x in (-1.6, 1.6):
                vano(k, 0.5, 0.8, x=x, z=0.7)
            for x in (-0.95, 0.95):
                pendon(k, 0.42, 1.0, x, -0.08, 1.95)
    if t == 1:
        torre4(k, 1.7, 3.6, 3.4, 2.4, techo="pizarra", ht=1.6)
    else:
        for x, h in ((-3.9, 5.2), (3.9, 6.2 if t == 3 else 5.2)):
            torre4(k, 1.8, h, x, 2.4, techo="pizarra", ht=1.9)
    if t == 3:
        with k.en(-4.6, -1.2, 0, 90):
            k.caja("sillar", 3.6, 2.0, 2.0)
            tejado(k, "teja", 3.6, 2.0, 1.4, z=2.0, muro="sillar")
        for p, q in (((5.4, 1.6), (5.4, -3.6)), ((-5.6, -3.2), (-1.4, -4.6)), ((1.4, -4.6), (5.4, -3.6))):
            _muro(k, p, q, 1.4, 0.42)
        _entrada(k, 1.4, 1.7, 1.0, 0, -4.7)
        bandera(k, 3.9, 2.4, 9.6, 1.4, 1.1, 0.6)
    else:
        cerca(k, [(-5.0, -0.6), (-5.0, -4.0), (-1.2, -4.6)])
        cerca(k, [(1.2, -4.6), (5.0, -4.0), (5.0, -0.4)])
    for x, y, g in ((-2.4, -1.4, 10), (-3.4, -2.6, -20), (-1.2, -2.6, 30))[: 1 + t]:
        _muneco(k, x, y, g)
    for x in (1.6, 3.2) if t > 1 else (2.4,):
        _diana(k, x, -0.6, -8)
    _armero(k, 3.6, -2.8, -30)
    for x in (-1.0, 1.0):
        antorcha(k, x, 0.7, 0, 1.3)


def academia(k, t):
    if t == 1:
        with k.en(-0.6, 0.6):
            k.caja("sillar", 4.2, 2.8, 2.4)
            tejado(k, "pizarra", 4.2, 2.8, 2.2, z=2.4, muro="sillar")
            for i in range(3):
                with k.en((i - 1) * 1.3 - 0.1, -1.4, 0.7):
                    vano(k, 0.5, 1.35)
        torre(k, 1.15, 4.6, 2.6, 0.4, corona=False, techo="pizarra", ht=2.8, ventanas=2)
        with k.en(2.6, -0.75):
            puerta(k, 0.8, 1.4)
    elif t == 2:
        with k.en(-1.6, 1.0):
            k.caja("sillar", 4.6, 3.0, 3.0)
            tejado(k, "pizarra", 4.6, 3.0, 2.4, z=3.0, muro="sillar")
            for i in range(3):
                with k.en((i - 1) * 1.4, -1.5, 0.8):
                    vano(k, 0.6, 1.8)
            for i in range(4):
                k.caja("sillar", 0.34, 0.7, 2.4, (i - 1.5) * 1.4, -1.7)
        torre(k, 1.7, 5.6, 2.4, 1.0, corona=False, techo=None, ventanas=3)
        k.cil("sillar2", 1.95, 1.95, 0.3, 2.4, 1.0, 5.6, 24)
        V, T = esfera(4)
        m = V[:, 2] > -0.02
        P = V * 1.72
        P[:, 2] = np.maximum(P[:, 2], 0)
        k.malla("cobre", P + [2.4, 1.0, 5.9], T, np.column_stack([np.arctan2(V[:, 1], V[:, 0]) * 1.7, np.arcsin(np.clip(V[:, 2], -1, 1)) * 1.7]))
        with k.en(2.4, 1.0, 6.6, 30):
            k.palo("oro", (0, -0.6, 0.3), (0, -2.5, 1.3), 0.26, 0.20, 12)
            k.palo("oro", (0, -2.4, 1.25), (0, -2.6, 1.36), 0.27, 0.27, 12)
        with k.en(2.4, -0.68):
            puerta(k, 0.95, 1.6)
        for x in (-3.6, 0.6):
            pendon(k, 0.45, 1.2, x, -0.66, 2.7, "azul")
    else:
        k.cil("losa", 4.8, 4.6, 0.4, 0, 0.2, 0, 32)
        torre(k, 2.1, 10.4, 0, 1.4, 0.3, techo="pizarra", ht=5.4, ventanas=4)
        for s in (-1, 1):
            torre(k, 1.0, 6.4, s * 3.0, 0.6, 0.3, corona=False, techo="pizarra", ht=2.6, ventanas=3)
            with k.en(s * 3.0, 3.0, 0.3, 90):
                k.caja("sillar", 3.0, 2.0, 3.0)
                tejado(k, "pizarra", 3.0, 2.0, 1.6, z=3.0, muro="sillar")
            # arbotantes
            k.viga("sillar2", (s * 2.2, 0.8, 6.0), (s * 1.6, 1.2, 7.8), 0.28, 0.4)
        with k.en(0, -0.75, 0.3):
            puerta(k, 1.2, 2.0)
        for s in (-1, 1):
            pendon(k, 0.5, 1.7, s * 1.15, -0.80, 4.4, "azul")
        # esfera armilar con luz
        c = np.array([3.4, -2.6, 0.3])
        k.cil("sillar2", 0.5, 0.36, 1.0, *c, 12)
        o = c + [0, 0, 2.0]
        k.malla("magia", esfera(3)[0] * 0.30 + o, esfera(3)[1])
        for ax in ((90, 0), (30, 40), (-30, 80)):
            with k.en(*o, ax[1], 1, ax[0]):
                k.anillo("oro", 0.82, 0.90, 0.05, z=-0.025, n=28)
        for x, y in ((-3.4, -2.4), (-2.6, -3.2)):
            for j in range(4):
                with k.en(x, y, 0.3 + 0.14 * j, k.g.random() * 40):
                    k.caja("grana" if j % 2 else "azul", 0.6, 0.45, 0.13)
    for x, y in ((-4.6, -1.8), (4.8, 2.4), (-4.8, 3.6)):
        arbol(k, x, y, 0, 2.6, "hoja")
    if t < 3:
        for x in (-2.6, -1.4, 0.0):
            copa(k, 0.36, x, -2.2, 0.25, "seto", 0.9, 2)


def almacen(k, t):
    W, D, H = ((3.8, 2.8, 2.2), (4.6, 3.2, 2.6), (5.0, 3.4, 3.2))[t - 1]
    with k.en(0, 1.0):
        k.caja("sillar", W, D, H if t > 1 else 0.9)
        if t == 1:
            k.caja("tabla2", W, D, H - 0.9, z=0.9)
        z = H
        if t == 3:
            k.caja("sillar2", W + 0.2, D + 0.2, 0.18, z=z)
            entramado(k, W, D, 1.5, z + 0.18, "cal")
            z += 1.68
        tejado(k, "teja" if t > 1 else "paja", W, D, 2.0, z=z, muro="cal" if t == 3 else "sillar" if t == 2 else "tabla2")
        with k.en(0, -D / 2):
            puerta(k, 1.7, 1.9, hoja="tabla")
            for x in (-W * 0.37, W * 0.37):
                vano(k, 0.4, 0.6, x=x, z=1.1, mat="sombra" if t < 3 else "ventana")
        # pescante
        k.viga("viga", (0, -D / 2 + 0.3, z + 0.9), (0, -D / 2 - 1.2, z + 0.9), 0.16)
        k.palo("hierro", (0, -D / 2 - 1.1, z + 0.9), (0, -D / 2 - 1.1, 2.5), 0.025)
        saco(k, 0, -D / 2 - 1.1, 1.95, 0.32)
        if t >= 2:
            for x in (-W / 2, W / 2):
                k.caja("sillar", 0.5, 0.7, H, x, -D / 2)
    for i, (x, y) in enumerate(((-2.4, -1.8), (-2.9, -1.2), (-2.0, -2.5), (2.4, -1.6), (3.0, -2.1), (2.2, -2.5))[: 3 + t]):
        barril(k, x, y, 0) if i % 2 else cajon(k, x, y, 0, 0.62, 17 * i)
    cajon(k, -2.45, -1.75, 0.62, 0.5, 30)
    for i in range(3 + t):
        saco(k, 1.2 + 0.36 * i, -3.0 + 0.1 * (i % 2), 0, 0.27)
    if t == 3:
        for s in (-1, 1):
            torre4(k, 1.3, 5.6, s * 3.1, 1.2, techo="pizarra", ht=1.5, ventanas=2)
        for i in range(8):
            a, b = k.g.random(2)
            k.malla("oro", esfera(1)[0] * 0.10 + [-0.7 + 0.5 * a, -2.6 + 0.5 * b, 0.05 + 0.1 * a], esfera(1)[1])
    carreta(k, 0.2 if t < 3 else -0.9, -3.7, 0, 172, "")


def enfermeria(k, t):
    W = (3.2, 3.8, 4.2)[t - 1]
    H = (2.0, 2.5, 3.0)[t - 1]
    with k.en(0, 1.2):
        k.caja("sillar", W, 2.6, 0.6)
        k.caja("cal", W, 2.6, H - 0.6, z=0.6)
        tejado(k, "pizarra_v", W, 2.6, 1.9, z=H, muro="cal")
        for i in range(2 + (t > 1)):
            with k.en((i - (1 + (t > 1)) / 2) * 1.25 + (0.0 if t > 1 else 0.35), -1.3, 0.75):
                if not (t > 1 and i == 1):
                    vano(k, 0.5, 1.15)
        with k.en(0 if t > 1 else -0.9, -1.3):
            puerta(k, 0.95, 1.5)
        for s in (-1, 1):
            k.caja("sillar2", 0.3, 0.3, H, s * W / 2, -1.3)
        # espadaña con campana
        if t >= 2:
            k.caja("cal", 0.9, 0.9, 2.4, 0, 0.6, H + 0.6)
            cubierta(k, "pizarra_v", 0.9, 0.9, 1.3, 0, 0.6, H + 3.0, cumb=0.05)
            with k.en(0, 0.15, H + 1.9):
                vano(k, 0.42, 0.75, "sombra", reja=False)
            k.cil("oro", 0.18, 0.06, 0.28, 0, 0.12, H + 2.1, 10)
    # bancales de hierbas
    for x, y, g in ((-2.6, -2.0, 0), (2.4, -2.0, 0), (-2.6, -3.3, 0), (2.4, -3.3, 0))[: 2 + 2 * (t > 1)]:
        with k.en(x, y, 0, g):
            for s in (-1, 1):
                k.caja("tabla", 1.9, 0.08, 0.26, 0, s * 0.45)
                k.caja("tabla", 0.08, 0.9, 0.26, s * 0.95, 0)
            k.caja("surco", 1.85, 0.85, 0.18)
            for i in range(9):
                copa(k, 0.16, -0.8 + 0.2 * i, 0.18 * (-1) ** i, 0.28, ("huerta", "seto", "azul")[i % 3], 0.9, 1)
    if t == 3:
        for s in (-1, 1):
            with k.en(s * 3.4, 0.4, 0, 90):
                k.caja("cal", 3.4, 1.9, 2.0)
                tejado(k, "pizarra_v", 3.4, 1.9, 1.3, z=2.0, muro="cal")
                for i in range(3):
                    with k.en((i - 1) * 1.0, -0.95 if s > 0 else -0.95, 0.5):
                        vano(k, 0.45, 1.0)
        k.anillo("sillar2", 0.75, 0.95, 0.42, 0, -2.4, 0, 18)
        k.cil("agua", 0.75, 0.75, 0.32, 0, -2.4, 0, 18)
        k.cil("sillar2", 0.14, 0.10, 0.9, 0, -2.4, 0, 8)
    for x in (-0.9, 0.9) if t < 3 else (-1.4, 1.4):
        copa(k, 0.34, x, -0.75 if t < 3 else -3.6, 0.3, "seto", 1.1, 2)
    pendon(k, 0.42, 0.9, W * 0.40, -0.16, H - 0.15, "harapo", oro=False)
    arbol(k, -4.0, 2.6, 0, 2.6, "hoja2")


def _halcon(k, x, y, z, g=0.0):
    with k.en(x, y, z, g, 1.25):
        copa(k, 0.13, 0, 0, 0.16, "viga", 1.5, 2)
        copa(k, 0.075, 0, -0.05, 0.38, "tabla", 1, 1)
        k.palo("oro", (0, -0.10, 0.38), (0, -0.17, 0.34), 0.02, 0.004, 5)
        k.palo("viga", (0, 0.06, 0.1), (0, 0.20, -0.14), 0.07, 0.03, 5)


def atalaya(k, t):
    if t == 1:
        for a in (-1, 1):
            for b in (-1, 1):
                k.viga("viga", (a * 1.35, b * 1.35, 0), (a * 0.95, b * 0.95, 5.0), 0.20)
        for z in (1.4, 3.0):
            f = 1.35 - 0.4 * z / 5
            for p, q in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                k.viga("viga", (p[0] * f, p[1] * f, z), (q[0] * f, q[1] * f, z), 0.12)
                k.viga("viga", (p[0] * f, p[1] * f, z), (q[0] * (f - 0.13), q[1] * (f - 0.13), z + 1.5), 0.08)
        k.caja("tabla", 2.7, 2.7, 0.16, z=5.0)
        for p, q in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
            k.viga("tabla2", (p[0] * 1.28, p[1] * 1.28, 5.55), (q[0] * 1.28, q[1] * 1.28, 5.55), 0.08, 0.62)
        for a in (-1, 1):
            for b in (-1, 1):
                k.palo("viga", (a * 1.2, b * 1.2, 5.1), (a * 1.2, b * 1.2, 7.0), 0.07)
        cubierta(k, "paja", 2.6, 2.6, 1.5, z=7.0, cumb=0.05)
        for i in range(12):
            k.viga("tabla", (0.4, -1.75, 0.3 + i * 0.4), (1.0, -1.75 + 0.03 * i, 0.3 + i * 0.4), 0.06)
        for x in (0.38, 1.02):
            k.viga("viga", (x, -1.8, 0), (x, -1.4, 5.1), 0.07)
        _halcon(k, -1.28, -1.28, 5.9)
    else:
        h = 6.4 if t == 2 else 9.2
        r = 1.55 if t == 2 else 1.85
        torre(k, r, h, 0, 0.4, techo=None, ventanas=3 if t == 2 else 5)
        if t == 2:
            for i in range(6):
                a = i * math.pi / 3
                k.palo("viga", (1.25 * math.cos(a), 0.4 + 1.25 * math.sin(a), h + 0.3), (1.25 * math.cos(a), 0.4 + 1.25 * math.sin(a), h + 2.1), 0.07)
            cono(k, "pizarra", 1.35, 2.2, 0, 0.4, h + 2.1, 0.35)
        else:
            torre(k, 1.0, 3.0, 0, 0.7, h + 0.2, corona=False, techo=None, ventanas=1, base=0.05)
            for i in range(8):
                a = i * math.pi / 4
                k.palo("sillar2", (0.85 * math.cos(a), 0.7 + 0.85 * math.sin(a), h + 3.2), (0.85 * math.cos(a), 0.7 + 0.85 * math.sin(a), h + 4.5), 0.09)
            llama(k, 0, 0.7, h + 3.85, 0.62)
            cono(k, "oro_t", 0.95, 1.7, 0, 0.7, h + 4.5, 0.3)
        with k.en(0, 0.4 - r - 0.02):
            puerta(k, 0.95, 1.6)
        with k.en(2.7, 0.8, 0, -10):
            k.caja("sillar", 2.0, 1.8, 1.7)
            tejado(k, "teja", 2.0, 1.8, 1.2, z=1.7, muro="sillar")
            with k.en(0, -0.9):
                vano(k, 0.45, 0.7, z=0.6)
        for a in (-150, -90, -30):
            q = math.radians(a)
            _halcon(k, (r + 0.1) * math.cos(q), 0.4 + (r + 0.1) * math.sin(q), h + 0.82, a + 90)
        pendon(k, 0.6, 1.5, 0, 0.4 - r - 0.10, 3.9)
    # perchas
    for x in (-2.4, -1.5):
        k.palo("viga", (x, -1.9, 0), (x, -1.9, 1.2), 0.05)
        k.viga("viga", (x - 0.35, -1.9, 1.2), (x + 0.35, -1.9, 1.2), 0.08)
    _halcon(k, -2.4, -1.9, 1.25, 10)
    if t > 1:
        _halcon(k, -1.5, -1.9, 1.25, -20)
    bandera(k, -2.6, 1.4, 0, 3.4, 1.1, 0.6)


def muralla(k, t, P, piso=lambda x, y: 0.0):
    """P: vértices del cerco; entre el sexto y el séptimo va la puerta."""
    gy = P[5][1]
    H = (2.0, 2.7, 3.7)[t - 1]
    for i, (a, b) in enumerate(zip(P, P[1:])):
        if i == 5:
            continue
        z = min(piso(*a), piso(*b), piso((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
        with k.en(0, 0, z - 0.6):
            if t == 1:
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                n = int(L / 0.36)
                for j in range(n):
                    s = (j + 0.5) / n
                    x, y = a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s
                    h = H + 0.6 + 0.22 * k.g.random()
                    k.palo("tronco", (x, y, 0), (x, y, h), 0.19, 0.17, 7)
                    k.palo("corte", (x, y, h), (x, y, h + 0.36), 0.17, 0.01, 7)
                k.viga("viga", (*a, 1.6), (*b, 1.6), 0.14, 0.18)
            else:
                _muro(k, a, b, H + 0.6, (0.7, 0.8, 1.0)[t - 1])
    for i, (x, y) in enumerate(P):
        if i in (5, 6):
            continue
        z = piso(x, y) - 0.6
        with k.en(0, 0, z):
            if t == 1:
                torre4(k, 1.1, 3.4, x, y, mat="sillar", corona=False, techo="paja", ht=1.0, ventanas=1)
            elif t == 2:
                torre(k, 1.1, 4.5, x, y, techo=None if i % 2 else "pizarra", ventanas=1)
            else:
                torre(k, 1.3, 6.4, x, y, ventanas=2)
    z = piso(0, gy) - 0.3
    with k.en(0, gy, z):
        if t == 1:
            for s in (-1, 1):
                torre4(k, 1.6, 3.9, s * 2.1, 0, techo="paja", ht=1.2, corona=True)
            k.caja("sillar", 2.8, 1.0, 0.8, 0, 0.1, 2.5, "losa")
            almenas(k, "sillar", (-1.3, -0.35, 3.3), (1.3, -0.35, 3.3), 0.4, 0.42, 0.34, 0.22)
            with k.en(0, -0.2):
                k.cara("tabla2", [(-1.3, 0, 0), (1.3, 0, 0), (1.3, 0, 2.5), (-1.3, 0, 2.5)], [(-1.3, 0), (1.3, 0), (1.3, 2.5), (-1.3, 2.5)])
                for f in (0.5, 1.7):
                    k.caja("hierro", 2.5, 0.08, 0.12, 0, -0.05, f)
            pendon(k, 0.6, 0.8, 0, -0.55, 3.25)
        elif t == 2:
            _entrada(k, 2.4, 2.9, 2.0, 0, 0, torres=1.35, ht=6.0)
        else:
            _entrada(k, 2.6, 3.4, 2.6, 0, 0, torres=1.75, ht=8.2)
            for s in (-1, 1):
                pendon(k, 0.8, 2.6, s * 3.05, -2.25, 6.3)
            k.caja("sillar", 3.4, 2.0, 1.6, 0, 0.2, 4.3, "losa")
            tejado(k, "pizarra", 3.4, 2.0, 1.5, 0, 0.2, 5.9, muro="sillar")
            for s in (-1, 1):
                bandera(k, s * 2.9, -0.4, 13.4, 1.3, 1.2, 0.65)
        for s in (-1, 1):
            antorcha(k, s * (2.0 if t == 1 else 2.3), -1.9 if t < 3 else -2.6, 0, 1.6)


def andamio(k, r=4.0):
    """Obra en marcha: andamio, grúa y materiales alrededor del solar."""
    w = r * 1.05
    for z in (1.5, 3.0):
        for p, q in (((-w, -w * 0.6), (w, -w * 0.6)), ((w, -w * 0.6), (w, w * 0.7)), ((-w, w * 0.7), (-w, -w * 0.6))):
            k.viga("tabla", (*p, z), (*q, z), 0.55, 0.08)
    for x in np.linspace(-w, w, 5):
        for y in (-w * 0.6,):
            k.palo("tronco", (x, y - 0.3, 0), (x, y - 0.3, 3.9), 0.07)
            k.palo("tronco", (x, y + 0.3, 0), (x, y + 0.3, 3.9), 0.07)
    for x in (-w, w):
        for y in np.linspace(-w * 0.2, w * 0.7, 3):
            k.palo("tronco", (x - 0.3, y, 0), (x - 0.3, y, 3.9), 0.07)
            k.palo("tronco", (x + 0.3, y, 0), (x + 0.3, y, 3.9), 0.07)
    for i in range(4):
        a, b = -w + i * w / 2, -w + (i + 1) * w / 2
        k.viga("tronco", (a, -w * 0.6 - 0.3, 0.1), (b, -w * 0.6 - 0.3, 1.5), 0.07) if i % 2 == 0 else k.viga("tronco", (b, -w * 0.6 - 0.3, 1.6), (a, -w * 0.6 - 0.3, 3.0), 0.07)
    _grua(k, w * 0.55, w * 0.3, 0, 5.2, 2.8, 60, True)
    _bloques(k, [(-w * 0.5, -w * 1.0, 0, 0.8, 0.55, 0.45, 10), (-w * 0.3, -w * 1.05, 0, 0.8, 0.55, 0.45, -12), (-w * 0.42, -w * 1.0, 0.45, 0.8, 0.55, 0.45, 30)])
    lenos(k, w * 0.45, -w * 1.02, 0, 3, 0.15, 1.7, 8)


EDIFICIOS = {"fortaleza": fortaleza, "nido": nido, "granja": granja, "aserradero": aserradero, "cantera": cantera, "mina": mina, "casas": casas, "cuartel": cuartel, "academia": academia, "almacen": almacen, "enfermeria": enfermeria, "atalaya": atalaya, "muralla": muralla}
