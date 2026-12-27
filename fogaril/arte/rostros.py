"""Rostros de la historia, realistas como los dragones: Yesca, la vieja capitana, y el ahogado de la Bruma.

MPFB_DATA=…/mpfb2/src/mpfb/data python rostros.py yesca|ahogado salida.webp      (PX=480 MUESTRAS=56)
"""
import os
import sys
import time

from fondo import compon
from foto import camara, cielo, luz
from gente import *  # noqa: F403
from ropa import acaba, barra, bronce, normales, pano
from sdf import aim, spline
from taller import TMP, reset, sculpt, shoot

PX = int(os.environ.get("PX", 480))
MUESTRAS = int(os.environ.get("MUESTRAS", 56))


def escena():
    sc = reset()
    sc.cycles.max_bounces = 6
    sc.view_settings.look = "AgX - Punchy"
    sc.view_settings.exposure = 0.45


def marca(que, t0=time.time()):
    print(que, round(time.time() - t0, 1), flush=True)


def foto(sal, nombre, c, az, el, ancho, nitido, humo, seed, chispas=(44, 12)):
    camara(c, az, el, ancho, 85, (PX, PX * 5 // 4), nitido=nitido, f=4.0)
    png = os.path.join(TMP, nombre + ".png")
    shoot(png, (PX, PX * 5 // 4), MUESTRAS)
    compon(png, sal, luz=humo, chispas=chispas, seed=seed, calidad=88)


class Craneo:
    """Radio de la cabeza en cada dirección, para llevar el pelo pegado."""

    def __init__(s, V, caras, M, u):
        c = V[np.unique(np.concatenate([np.ravel(f) for f in caras]))]
        c = c[c[:, 2] > M[2] - 0.09]
        s.O = M + np.array([0, 0.088, 0.010]) * u
        d = c - s.O
        s.r = np.linalg.norm(d, axis=1)
        s.kd = cKDTree(d / s.r[:, None])

    def radio(s, d):
        q, i = s.kd.query(d, k=5)
        w = 1 / (q + 0.02)
        return (s.r[i] * w).sum(1) / w.sum(1)

    def recogido(s, Q, pts=26, alto=0.0075, seed=4):
        """Cada hebra va pegada al cráneo desde su raíz hasta el nudo de la nuca, con raya en medio."""
        g = np.random.default_rng(seed)
        n, O = len(Q), s.O
        uni = lambda a: a / np.linalg.norm(a, axis=1, keepdims=True)
        d0 = uni(Q - O)
        d1 = uni(np.array([0, 0.90, -0.42]) + g.normal(size=(n, 3)) * 0.075)
        lad = uni(d0 + np.column_stack([np.sign(d0[:, 0] + 1e-6) * 0.62, np.full(n, 0.75), np.full(n, -0.18)]))
        lev, ond = alto * g.uniform(0.25, 1.0, n), g.random(n) * 6.28
        guia = g.choice(n, min(n, 260), replace=False)
        _, j = cKDTree(Q[guia]).query(Q)
        out = np.zeros((n, pts, 3))
        for i, x in enumerate(np.linspace(0, 1, pts)):
            e = uni(d0 * (1 - x) ** 2 + lad * 2 * x * (1 - x) + d1 * x * x)
            f = min(1, x * 5) * (1 + 0.5 * np.sin(ond[guia][j] + x * 7))
            out[:, i] = O + e * (s.radio(e) + 0.0006 + lev * f)[:, None]
        out[:, 0] = Q
        k = (0.55 * np.sin(np.linspace(0, 1, pts) * np.pi) ** 0.6)[None, :, None]
        return out + (out[guia][j] - out) * k


    def suelto(s, Q, largo, seed=4, abre=58, guias=170, junta=0.70, alto=0.010, pts=34, cruza=0.04):
        """Pelo largo y mojado: baja pegado al cráneo, se abre a los lados de la cara y cuelga. cruza: parte que tapa la cara."""
        g = np.random.default_rng(seed)
        n, O = len(Q), s.O
        d0 = (Q - O) / np.linalg.norm(Q - O, axis=1, keepdims=True)
        th0, ph0 = np.arccos(np.clip(d0[:, 2], -1, 1)), np.arctan2(d0[:, 0], -d0[:, 1])
        ab = np.radians(abre) * np.where(g.random(n) < cruza, g.uniform(0.15, 0.6, n), 1.0)
        ph1 = np.sign(ph0) * (ab + np.abs(ph0) * (np.pi - ab) / np.pi) + g.normal(size=n) * 0.05
        th1 = np.maximum(th0 + 0.15, np.radians(98))
        gi = g.choice(n, min(n, guias), replace=False)
        _, j = cKDTree(Q[gi]).query(Q)
        # cada mecha con su largo y su camino, para que la orilla no quede pareja
        ml, mo = g.uniform(0.30, 1.15, len(gi))[j], g.normal(size=(len(gi), 2))[j]
        lev, L = alto * g.uniform(0.2, 1.0, n), largo * ml * g.uniform(0.75, 1.1, n)
        ph1 = ph1 + mo[:, 0] * 0.13
        th1 = th1 + np.abs(mo[:, 1]) * 0.10
        m = pts // 2
        out = np.zeros((n, pts, 3))
        for i, x in enumerate(np.linspace(0, 1, m)):
            q = x * x * (3 - 2 * x)
            th, ph = th0 + (th1 - th0) * x, ph0 + (ph1 - ph0) * min(1, q * 1.15)
            e = np.column_stack([np.sin(th) * np.sin(ph), -np.sin(th) * np.cos(ph), np.cos(th)])
            out[:, i] = O + e * (s.radio(e) + 0.0008 + lev * min(1, x * 4))[:, None]
        v = out[:, m - 1] - out[:, m - 2]
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        p, paso = out[:, m - 1], (L / (pts - m))[:, None]
        on = g.random(n) * 6.28
        for i in range(m, pts):
            v = v * 0.70 + np.array([0, 0.0, -1.0]) * 0.30 + np.column_stack([np.sin(on + i * 0.55), np.cos(on * 1.3 + i * 0.45), 0 * on]) * 0.035 + np.column_stack([np.sin(mo[:, 0] * 3 + i * 0.5), np.cos(mo[:, 1] * 3 + i * 0.4), 0 * on]) * 0.06
            v /= np.linalg.norm(v, axis=1, keepdims=True)
            p = p + v * paso
            out[:, i] = p
        k = (junta * np.linspace(0, 1, pts) ** 0.8)[None, :, None]
        out[:, 0] = Q
        return out + (out[gi][j] - out) * k


def orilla(h, k, V):
    """Distancia con signo al nacimiento del pelo, por vértice, y cuáles son de la cabeza."""
    ca = np.where(h.W[:, h.names.index("head")] > 0.5)[0]
    fu, de = ca[k["casco"][ca] < 0.5], ca[k["casco"][ca] >= 0.5]
    b = np.zeros(len(V))
    b[de] = cKDTree(V[fu]).query(V[de])[0]
    b[fu] = -cKDTree(V[de]).query(V[fu])[0]
    return b, np.isin(np.arange(len(V)), ca)


def peina_ceja(P):
    return np.column_stack([np.sign(P[:, 0]), np.full(len(P), 0.05), np.full(len(P), 0.10)])


def trenza(M, u, rng, mat, lado_=-1):
    """Trenza que baja por el hombro (-1 el de la izquierda de la imagen)."""
    eje = spline(np.array([[0.020, 0.165, -0.060], [0.085, 0.120, -0.120], [0.128, 0.030, -0.170], [0.126, -0.045, -0.225], [0.110, -0.085, -0.300], [0.104, -0.100, -0.380], [0.102, -0.102, -0.460]]) * [lado_, 1, 1] * u + M, 160)
    tg = np.gradient(eje, axis=0)
    tg /= np.linalg.norm(tg, axis=1, keepdims=True)
    lado = np.cross(tg, [0.25, -1, 0.1])
    lado /= np.linalg.norm(lado, axis=1, keepdims=True)
    fuera = np.cross(lado, tg)
    s, S = np.linspace(0, 1, len(eje)), []
    for i in range(3):
        fi = s * 2 * np.pi * 6.5 + i * 2 * np.pi / 3
        c = eje + lado * (np.sin(fi) * 0.0115)[:, None] + fuera * (np.sin(2 * fi) * 0.0062)[:, None]
        rr, an, e = 0.0078 * np.sqrt(rng.random(1500)), rng.random(1500) * 6.28, s[None, :] * 3.0
        of = rr[:, None, None] * (np.cos(an[:, None] + e)[..., None] * lado[None] + np.sin(an[:, None] + e)[..., None] * fuera[None])
        S.append(c[None] + of * (1 - 0.35 * s ** 3)[None, :, None] + rng.normal(size=(1500, 1, 3)) * 0.0004)
    hebras("trenza", np.concatenate(S)[:, ::2], mat, 0.00017, 0.00012)


def aro(V, B, M, u):
    """Aro de bronce en la oreja que se ve."""
    oj = V[np.unique(np.concatenate([np.ravel(f) for f in B]))]
    oj = oj[(oj[:, 0] < -0.066 * u) & (oj[:, 2] > M[2] - 0.075) & (oj[:, 2] < M[2] - 0.02) & (oj[:, 1] < M[1] + 0.11)]
    lo = oj[np.argmin(oj[:, 2])]
    barra("aro", [lo + np.array([-0.0035, 0.004 + 0.0085 * np.sin(q), -0.0055 + 0.0085 * np.cos(q)]) for q in np.linspace(0, 2 * np.pi, 40)], [0.0011] * 40, bronce(0.15))


def bufanda(h, M, u, color="#5a0d1a"):
    """Tres vueltas de lana y una punta que cae. Se esculpe con sculpt(h, None, 0.0030)."""
    z, cx, cy = M[2], 0.0, M[1] + 0.075
    bu = h.part("bufanda", "lana", hexc(color), k=0.010, bone="neck")
    for i, (dz, rx, ry, r, inc) in enumerate(((-0.166, 0.070, 0.076, 0.020, 0.13), (-0.188, 0.084, 0.088, 0.023, -0.10), (-0.212, 0.098, 0.098, 0.025, 0.08))):
        an = np.linspace(0, 2 * np.pi, 25)[:-1] + i
        pts = [(cx + rx * np.cos(a), cy - ry * np.sin(a), z + dz * u - inc * 0.17 * np.sin(a) * 0.55 - 0.012 * np.cos(a * 2 + i)) for a in an]
        bu.tube(pts + pts[:1], [r * (1 + 0.14 * np.sin(a * 3 + i * 2)) for a in an] + [r], n=60)
    bu.tube([(0.050, cy - 0.092, z - 0.196), (0.064, cy - 0.140, z - 0.25), (0.058, cy - 0.165, z - 0.34), (0.060, cy - 0.165, z - 0.48)], [0.024, 0.030, 0.034, 0.038], n=40)
    bu.disp(lambda P: 0.6 - 2.6 * np.abs(fbm(P + 0.3 * fbm(P, 3.0, 8, 2)[:, None], 13.0, 31, 3)), -0.0065)
    bu.disp(lambda P: np.sin(np.arctan2(P[:, 1] - cy, P[:, 0] - cx) * 58) * np.sin(P[:, 2] * 520), -0.0011)


def abrigo(h, V, Vn, M, u, mat, tope=0.180, infla=0.022, seed=41):
    """Prenda de torso: el cuerpo hinchado, con pliegues."""
    ab = [f for f in h.group("body") if M[2] - 0.60 < V[f, 2].mean() < M[2] - tope * u and np.abs(V[f, 0]).max() < 0.34]
    hon = fbm(V * [1, 1, 0.6] + 0.2 * fbm(V, 3.0, 8, 2)[:, None], 9.0, seed, 3)
    return acaba("abrigo", V + Vn * (infla + 0.020 * (0.35 - np.abs(hon)))[:, None], ab, mat, 0.006, 2, suavis=3)


def cuellera(h, V, Vn, M, mat, largo=0.046, n=34000):
    """Cuello de piel sobre los hombros."""
    cx = 0.0
    arr = np.where((Vn[:, 2] > 0.15) & (V[:, 2] < M[2] - 0.10) & (V[:, 2] > M[2] - 0.40))[0]
    kdc, pts = cKDTree(V[arr][:, :2]), []
    for a in np.linspace(-0.56 * np.pi, 1.56 * np.pi, 44):
        R = 0.112 + 0.012 * abs(np.cos(a))
        x, y = cx + R * np.cos(a), M[1] + 0.082 - 0.92 * R * np.sin(a)
        _, i = kdc.query([x, y], k=5)
        pts.append((x, y - 0.012 * max(0, np.sin(a)), V[arr][i, 2].mean() + 0.022))
    pts = np.array(pts)
    pts[:, 2] = np.convolve(np.r_[[pts[0, 2]] * 3, pts[:, 2], [pts[-1, 2]] * 3], np.ones(7) / 7, "valid")
    cu = h.part("cuellera", "cuero", hexc("#1d1518"), k=0.03, bone="chest")
    cu.tube([tuple(q) for q in pts], [0.030] * len(pts), n=90)
    v, f = cu.mesh(None, 0.007)
    Q, N, _, _ = raices(v.astype(float), f, np.ones(len(v)), n, 21)

    def pelaje(P):
        d = P - [cx, M[1] + 0.082, 0]
        d[:, 2] = -0.075 - 0.03 * np.sin(P[:, 0] * 90)
        return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
    hebras("piel", mechon(Q, N, pelaje, largo, 9, 0.002, 0.65, 900, 0.35, 22, 0.30), mat, 0.00022)


def luz_cara(c, az):
    """Las luces de los dragones, a la medida de una cara."""
    luz(c, az - 66, 40, 1.1, 0.24, 30, (1.0, 0.86, 0.70))
    luz(c, az + 150, 34, 1.1, 0.34, 62, (1.0, 0.62, 0.36))
    luz(c, az - 140, 30, 1.1, 0.30, 30, (1.0, 0.62, 0.36))
    luz(c, az + 100, 14, 1.1, 0.36, 7, (0.55, 0.70, 1.0))
    luz(c, az + 14, 6, 1.1, 0.5, 2.6, (0.95, 0.75, 0.62))
    cielo((0.012, 0.010, 0.014), (0.10, 0.085, 0.10), (0.14, 0.15, 0.20), 0.6)


# ---------------------------------------------------------------- Yesca
def yesca(sal):
    """La vieja capitana que guía a quien juega: arrugas esculpidas, canas trenzadas, bufanda grana y cuello de piel."""
    escena()
    h = Humano("yesca", "female", edad=0.92, musculo=0.5, peso=0.34, alto=0.5, raza=(0.18, 0.27, 0.55), talla=1.66, det={
        "nose/nose-hump-incr": 0.40, "nose/nose-scale-vert-incr": 0.2, "nose/nose-point-down": 0.3,
        "cheek/*-cheek-bones-incr": 0.75, "cheek/*-cheek-volume-decr": 0.6, "eyes/*-eye-bag-incr": 0.6, "eyes/*-eye-push1-in": 0.25,
        "chin/chin-bones-incr": 0.15, "chin/chin-triangle": 0.3, "head/head-age-incr": 0.8, "mouth/mouth-upperlip-volume-decr": 0.05, "mouth/mouth-lowerlip-volume-incr": 0.25, "eyes/*-eye-scale-incr": 0.25,
        "mouth/mouth-laugh-lines-in": 0.5, "expression/units/caucasian/eyebrows-%-down": 0.1, "expression/units/caucasian/mouth-corner-puller": 0.22,
        "neck/neck-scale-horiz-decr": 0.3, "head/head-scale-horiz-decr": 0.15,
    })
    k = mascaras(h)
    ca = Cara(h, k, piel_mat((0.44, 0.225, 0.135), 0.6, 0.75, 0.22))
    V, B, u, M, rng = ca.V, ca.caras, ca.u, ca.M, ca.rng
    ca.vejez()
    ca.grano()
    ca.aplica()
    ca.ojos((-0.40, -0.92, 0.02), (0.17, 0.075, 0.018))
    # canas recogidas en un nudo
    cana = pelo_mat((0.27, 0.25, 0.245), 0.42, 0.26)
    cr = Craneo(V, B, M, u)
    borde, cab = orilla(h, k, V)
    Q, N, _, _ = raices(V, B, np.clip((borde + 0.004 * u) / (0.017 * u), 0, 1) ** 1.6 * cab * (V[:, 2] > M[2] - 0.055), 24000, 3)
    hebras("pelo", cr.recogido(Q, alto=0.0085), cana, 0.00012, 0.00007)
    Q, N, _, _ = raices(V, B, np.exp(-((borde - 0.001) / (0.0045 * u)) ** 2) * cab * (V[:, 1] < M[1] + 0.09) * (V[:, 2] > M[2] - 0.01), 1500, 33)
    hebras("vello", cr.recogido(Q, 16, 0.004, 34)[:, :9], cana, 0.00009, 0.00003)
    Q, N, _, _ = raices(V, B, k["casco"] * (V[:, 1] < M[1] + 0.10), 260, 13)
    hebras("sueltos", cr.recogido(Q, 26, 0.019, 44), cana, 0.00010, 0.00005)

    def viento(P):
        d = np.tile([0.60, 0.42, -0.25], (len(P), 1))
        d[:, 0] += np.sign(P[:, 0]) * 0.30
        d[:, 2] += np.sin(P[:, 0] * 70 + P[:, 1] * 50) * 0.55
        return d
    Q, N, _, _ = raices(V, B, np.exp(-((borde - 0.002) / (0.006 * u)) ** 2) * (V[:, 1] < M[1] + 0.085) * (np.abs(V[:, 0]) > 0.045 * u) * (V[:, 2] > M[2] - 0.02), 46, 15)
    hebras("viento", mechon(Q, N, viento, 0.085 * u, 22, 0.002, 0.60, 7, 0.93, 16, 0.10), cana, 0.00010)
    Q, N, _, _ = raices(V, B, k["ceja"] * (1 - step(np.abs(V[:, 0]) / u, 0.040, 0.054)), 620, 5)
    hebras("cejas", mechon(Q, N, peina_ceja, 0.0088, 6, 0.0004, 0.25, 40, 0.90, 6, 0.16), pelo_mat((0.30, 0.27, 0.25), 0.3), 0.00012)
    trenza(M, u, rng, cana)
    aro(V, B, M, u)
    bufanda(h, M, u)
    sculpt(h, None, 0.0030)
    # abrigo de mar: el cuerpo hinchado, con pliegues, y cuello de piel encima
    Vn = normales(V, tri(h.group("body")))
    abrigo(h, V, Vn, M, u, pano((0.052, 0.040, 0.058), 1.0, 0.35))
    cuellera(h, V, Vn, M, pelo_mat((0.018, 0.012, 0.011), 0.0, 0.45))
    c, az = M + np.array([0.0, 0.03, -0.052]) * u, -24
    luz_cara(c, az)
    foto(sal, "yesca", c, az, 2, 0.40, M + np.array([0, -0.02, 0]), (150, 74, 34), 23)


def rota(m, esc=17.0, cuanto=0.60):
    """Tela rasgada: agujeros de orilla deshilachada en el propio material."""
    T = m.node_tree
    n1, n2, su, ra = (T.nodes.new("ShaderNode" + q) for q in ("TexNoise", "TexNoise", "Math", "ValToRGB"))
    co = T.nodes.new("ShaderNodeTexCoord")
    n1.inputs["Scale"].default_value, n1.inputs["Detail"].default_value, n1.inputs["Distortion"].default_value = esc, 5, 1.2
    n2.inputs["Scale"].default_value, n2.inputs["Detail"].default_value = 260, 2
    for q in (n1, n2):
        T.links.new(co.outputs["Object"], q.inputs["Vector"])
    su.operation = "MULTIPLY_ADD"
    su.inputs[1].default_value = 0.16
    T.links.new(n2.outputs["Fac"], su.inputs[0])
    T.links.new(n1.outputs["Fac"], su.inputs[2])
    e = ra.color_ramp.elements
    e[0].position, e[0].color = cuanto + 0.075, (1, 1, 1, 1)
    e[1].position, e[1].color = cuanto + 0.085, (0, 0, 0, 1)
    T.links.new(su.outputs[0], ra.inputs[0])
    T.links.new(ra.outputs[0], T.nodes["Principled BSDF"].inputs["Alpha"])
    return m


def percebe(c, n, r, mat, rng, seg=40):
    """Conito de cal con costillas y boca hundida, asentado en la piel."""
    pf = np.array([(0.02, 0.30), (0.30, 0.55), (0.40, 1.0), (0.50, 1.05), (0.60, 0.95), (0.88, 0.25), (1.0, -0.30), (1.05, -0.55)])
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    k = 1 + 0.09 * np.sin(a * 9 + rng.random() * 6) + 0.10 * np.sin(a * 2 + rng.random() * 6)
    v = np.vstack([np.column_stack([q * np.cos(a) * k, q * np.sin(a) * k, np.full(seg, z) + 0.06 * np.sin(a * 5) * (q > 0.35)]) for q, z in pf])
    f = [[i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg] for i in range(len(pf) - 1) for j in range(seg)] + [list(range(seg))]
    malla("percebe", v * r @ aim(n).astype(float).T + c, f, mat, sub=1)


# ---------------------------------------------------------------- ahogado
def ahogado(sal):
    """Marinero de la flota perdida: piel lívida con venas, percebes, pelo y barba empapados con algas, luz fría en los ojos."""
    escena()
    h = Humano("ahogado", "male", edad=0.60, musculo=0.40, peso=0.10, alto=0.5, raza=(0.25, 0.20, 0.55), talla=1.74, det={
        "cheek/*-cheek-bones-incr": 1.0, "cheek/*-cheek-volume-decr": 1.0, "cheek/*-cheek-inner-decr": 0.6, "eyes/*-eye-bag-incr": 0.9, "eyes/*-eye-push1-in": 0.6,
        "forehead/forehead-temple-decr": 0.7, "head/head-age-incr": 0.7, "nose/nose-hump-incr": 0.35, "nose/nose-scale-vert-incr": 0.2,
        "expression/units/caucasian/mouth-open": 0.55, "expression/units/caucasian/eyebrows-%-down": 0.45, "expression/units/caucasian/nose-%-elevation": 0.35, "expression/units/caucasian/eye-%-opened-up": 0.6,
        "neck/neck-scale-horiz-decr": 0.5,
    })
    k = mascaras(h)
    ca = Cara(h, k, piel_mat((0.175, 0.215, 0.185), 0.85, 1.0, 0.45, muerta=True), semilla=11)
    V, B, u, M, rng = ca.V, ca.caras, ca.u, ca.M, ca.rng
    ca.vejez(frente=1.2, patas=1.3, boca=0.8, mejilla=1.8)
    ca.grano(1.3)
    P = ca.P / u
    w = 0.35 * fbm(P, 9.0, 12, 2)[:, None]
    vena = np.clip(1 - np.abs(fbm(P * [1, 1, 0.6] + w * 0.1, 26.0, 61, 2)) * 11, 0, 1) * np.clip(fbm(P, 11.0, 15, 2) * 3 + 0.35, 0, 1)
    ca.D += vena * 0.00055
    # carne comida por la sal
    hoyo = np.clip(fbm(P, 30.0, 71, 3) * 3.2 - 0.62, 0, 1) * np.clip(fbm(P, 8.0, 72, 2) * 3, 0, 1)
    ca.D -= hoyo * 0.0022
    ojo = np.minimum(np.linalg.norm(ca.P - k["ojos"][0], axis=1), np.linalg.norm(ca.P - k["ojos"][1], axis=1)) / u
    ca.aplica(lambda q: 0.75 * vena + 0.6 * hoyo + 0.85 * np.exp(-(ojo / 0.026) ** 2))
    ca.ojos((-0.40, -0.92, -0.02), (0.06, 0.26, 0.21), 1.5, 0.22)
    malla("dientes", V, h.group("helper-upper-teeth") + h.group("helper-lower-teeth"), Nodos("dientes").set(Base_Color=(0.26, 0.21, 0.11), Roughness=0.35).m, sub=1)
    malla("garganta", V + [0, 0.012, 0], h.group("helper-tongue"), Nodos("lengua").set(Base_Color=(0.05, 0.02, 0.025), Roughness=0.3).m, sub=1)
    marca("cara")
    # pelo empapado que escurre, con algas
    borde, cab = orilla(h, k, V)
    negro, alga, alga2 = pelo_mat((0.012, 0.014, 0.012), 0.10, 0.16), pelo_mat((0.018, 0.032, 0.010), 0.0, 0.16), pelo_mat((0.050, 0.040, 0.012), 0.0, 0.2)
    cr = Craneo(V, B, M, u)
    den = np.clip((borde + 0.004 * u) / (0.015 * u), 0, 1) ** 1.4 * cab * (V[:, 2] > M[2] - 0.05) * np.clip(0.55 + 2.2 * fbm(V / u, 14.0, 5, 2), 0.05, 1)
    for nom, n, L, mt, r, nm, sd, al in (("pelo", 17000, 0.17, negro, 0.00015, 190, 3, 0.008), ("algas", 420, 0.21, alga, 0.0010, 60, 5, 0.013), ("algas2", 80, 0.19, alga2, 0.0012, 30, 8, 0.014)):
        Q, N, _, _ = raices(V, B, den, n, sd)
        hebras(nom, cr.suelto(Q, L * u, sd, guias=nm, alto=al, cruza=0.07, junta=0.82), mt, r, r * 0.45)

    def cuelga(P):
        return np.column_stack([-0.25 * (P[:, 0] - M[0]) / 0.04 + 0.12 * np.sin(P[:, 2] * 90 + P[:, 0] * 130), np.full(len(P), -0.30), np.full(len(P), -1.0)])
    for nom, n, L, mt, r, nm, sd in (("barba", 5200, 0.085, negro, 0.00013, 90, 6), ("barba_a", 110, 0.10, alga, 0.0010, 24, 9)):
        Q, N, _, _ = raices(V, B, k["barba"] * np.clip(0.6 + 2 * fbm(V / u, 16.0, 6, 2), 0, 1), n, sd)
        hebras(nom, mechon(Q, N, cuelga, L * u, 16, 0.0012, 0.70, nm, 0.55, sd, 0.14), mt, r, r * 0.4)
    Q, N, _, _ = raices(V, B, k["ceja"], 700, 5)
    hebras("cejas", mechon(Q, N, peina_ceja, 0.011, 6, 0.0004, 0.4, 30, 0.85, 6, 0.2), negro, 0.00013)
    marca("pelo")
    # percebes en la sien, el pómulo y el cuello
    cal = Nodos("percebe")
    cal.set(Base_Color=cal.mezcla(cal.ruido(300, 5), (0.10, 0.10, 0.075), (0.30, 0.30, 0.24)), Roughness=0.85, Normal=cal.relieve(cal.ruido(500, 5), 0.6, 0.0012))
    fr = np.where(ca.N[:, 1] < 0.35)[0]
    for (x, zz, r, m) in ((-0.052, 0.034, 0.0080, 7), (0.047, -0.030, 0.0064, 5), (-0.030, -0.135, 0.0085, 6)):
        c0 = fr[np.argmin(np.abs(ca.P[fr][:, [0, 2]] - [M[0] + x, M[2] + zz]).sum(1) + (ca.P[fr][:, 1] - M[1]) * 0.4)]
        for i in range(m):
            q = ca.P[c0] + rng.normal(size=3) * 0.0095 * (i > 0)
            j = np.argmin(((ca.P - q) ** 2).sum(1))
            a, nn, rr = ca.P[j], ca.N[j], r * (1 if i == 0 else rng.uniform(0.40, 0.8))
            percebe(a, nn, rr, cal.m, rng)
    # soga al hombro y camisa rota
    Vn = normales(V, tri(h.group("body")))
    cam = [f for f in h.group("body") if M[2] - 0.60 < V[f, 2].mean() < M[2] - 0.195 * u and np.abs(V[f, 0]).max() < 0.34]
    hon = fbm(V * [1, 1, 0.6] + 0.2 * fbm(V, 3.0, 8, 2)[:, None], 10.0, 41, 3)

    def rayas(Nn, base):
        z = Nn.n("SeparateXYZ")
        Nn.l(Nn.obj(), z.inputs[0])
        a = Nn.mate("SINE", Nn.mate("ADD", Nn.mate("MULTIPLY", z.outputs[2], 125.0), Nn.mate("MULTIPLY", Nn.ruido(7, 3), 3.0)))
        return Nn.mezcla(Nn.rampa(a, [(0.45, 0.0), (0.55, 1.0)]), base, (0.012, 0.024, 0.036))
    acaba("camisa", V + Vn * (0.009 + 0.012 * (0.35 - np.abs(hon)))[:, None], cam, rota(pano((0.050, 0.054, 0.045), 1.0, 0.7, rayas=rayas)), 0.0, 3, suavis=1)
    arr = np.where((Vn[:, 2] > -0.2) & (V[:, 2] < M[2] - 0.10) & (V[:, 2] > M[2] - 0.62))[0]
    kd2 = cKDTree(V[arr][:, [0, 1]])
    t = np.linspace(0, 1, 240)
    x, y = 0.100 + 0.020 * t - 0.055 * np.sin(t * np.pi), M[1] + 0.20 - 0.33 * t
    zz = np.array([V[arr][kd2.query([a, b], k=6)[1], 2].mean() for a, b in zip(x, y)])
    zz = np.convolve(np.r_[[zz[0]] * 20, zz, [zz[-1]] * 20], np.ones(41) / 41, "valid") + 0.020
    eje = np.column_stack([x, y, zz])
    tg = np.gradient(eje, axis=0)
    tg /= np.linalg.norm(tg, axis=1, keepdims=True)
    e1 = np.cross(tg, [0, 0, 1.0])
    e1 /= np.linalg.norm(e1, axis=1, keepdims=True)
    e2 = np.cross(tg, e1)
    for i in range(3):
        a = t * 2 * np.pi * 17 + i * 2 * np.pi / 3
        barra(f"soga{i}", eje + (e1 * np.cos(a)[:, None] + e2 * np.sin(a)[:, None]) * 0.0088, [0.0088] * 240, pano((0.115, 0.085, 0.050), 1.6, 0.6), seg=12, n=480)
    marca("ropa")
    c, az = M + np.array([0.0, 0.03, -0.060]) * u, -24
    luz(c, az - 66, 42, 1.1, 0.22, 30, (0.86, 0.98, 0.94))
    luz(c, az + 150, 34, 1.1, 0.34, 66, (0.42, 1.0, 0.82))
    luz(c, az - 140, 30, 1.1, 0.30, 34, (0.42, 1.0, 0.82))
    luz(c, az + 100, 14, 1.1, 0.36, 7, (0.55, 0.72, 1.0))
    luz(c, az + 14, 4, 1.1, 0.5, 2.0, (0.75, 0.85, 0.95))
    cielo((0.012, 0.010, 0.014), (0.10, 0.085, 0.10), (0.14, 0.15, 0.20), 0.6)
    foto(sal, "ahogado", c, az, 6, 0.42, M + np.array([0, -0.02, 0]), (40, 118, 104), 31, (44, 16))


if __name__ == "__main__":
    {"yesca": yesca, "ahogado": ahogado}[sys.argv[1]](sys.argv[2])
