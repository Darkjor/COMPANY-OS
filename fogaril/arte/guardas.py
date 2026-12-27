"""Quién eres en Fogaril: ocho personas para elegir, hechas como Yesca y con la luz de los dragones.

MPFB_DATA=…/mpfb2/src/mpfb/data python guardas.py salida [nombre…]      (PX=480 MUESTRAS=56)
"""
import os
import sys

from retratos import arruga
from ropa import cuero, hierro, malla_hierro, rizos, torno
from rostros import *  # noqa: F403

NEGRO, CAFE, ROJO, TRIGO = (0.012, 0.010, 0.009), (0.040, 0.020, 0.011), (0.150, 0.042, 0.012), (0.200, 0.118, 0.050)


class Quien:
    """Una persona: la cara esculpida y lo que se le va poniendo."""

    def __init__(s, tono, iris, rojo=0.5, vieja=0.1, mugre=0.12, arrugas=0.0, grano=0.22, pecas=0.0, marcas=(), semilla=7, **cuerpo):
        escena()
        s.h = h = Humano("guarda", **cuerpo)
        s.k = k = mascaras(h)
        s.ca = ca = Cara(h, k, piel_mat(tono, rojo, vieja, mugre), semilla=semilla)
        s.V, s.B, s.u, s.M, s.rng = ca.V, ca.caras, ca.u, ca.M, ca.rng
        if arrugas:
            ca.vejez(arrugas, arrugas, arrugas, arrugas)
        ca.grano(grano)
        for pts, hondo in marcas:
            ca.surco(pts, hondo, 0.0015, realce=0.8)
        q = (ca.P - s.M) / s.u
        mejilla = np.exp(-((np.abs(q[:, 0]) - 0.022) / 0.026) ** 2 - ((q[:, 2] + 0.030) / 0.026) ** 2)
        ca.aplica(lambda P: pecas * mejilla * np.clip(fbm(q, 210.0, 77, 2) * 7 - 1.1, 0, 1) if pecas else 0)
        ca.ojos((-0.40, -0.92, 0.02), iris)
        s.cr = Craneo(s.V, s.B, s.M, s.u)
        s.borde, s.cab = orilla(h, k, s.V)
        s.Vn = normales(s.V, tri(h.group("body")))

    # ------------------------------------------------------------ pelo
    baja = 0.004  # cuánto baja el pelo sobre la frente, en metros

    def raiz(s, n, seed, dens=None):
        if dens is None:
            dens = np.clip((s.borde + s.baja * s.u) / (0.017 * s.u), 0, 1) ** 1.6 * s.cab * (s.V[:, 2] > s.M[2] - 0.055)
        return raices(s.V, s.B, dens, n, seed)[:2]

    def recogido(s, mat, alto=0.0085, n=25000):
        """Hacia atrás, con raya en medio, vello en la orilla y pelos sueltos."""
        V, M, u = s.V, s.M, s.u
        hebras("pelo", s.cr.recogido(s.raiz(n, 3)[0], alto=alto), mat, 0.00012, 0.00007)
        Q, _ = s.raiz(1500, 33, np.exp(-((s.borde + s.baja - 0.005) / (0.0045 * u)) ** 2) * s.cab * (V[:, 1] < M[1] + 0.09) * (V[:, 2] > M[2] - 0.01))
        hebras("vello", s.cr.recogido(Q, 16, 0.004, 34)[:, :9], mat, 0.00009, 0.00003)
        hebras("sueltos", s.cr.recogido(s.raiz(300, 13, s.k["casco"] * (V[:, 1] < M[1] + 0.10))[0], 26, 0.019, 44), mat, 0.00010, 0.00005)

    def suelto(s, mat, largo, abre=60, alto=0.017, junta=0.52, guias=420, n=30000, cruza=0.0):
        Q, _ = s.raiz(n, 3)
        hebras("pelo", s.cr.suelto(Q, largo * s.u, 3, abre, guias, junta, alto, cruza=cruza), mat, 0.00013, 0.00006)

    def corto(s, mat, largo, lado=0.35, frente=0.5, rizo=0.0006, junta=0.50, caos=0.22, n=30000, pega=0.55, nm=700):
        """Pelo corto que nace en la coronilla y se peina hacia delante y a un lado."""
        O, cor = s.cr.O, s.cr.O + np.array([0.012, 0.055, 0.105]) * s.u

        def hacia(P):
            r = (P - O) / np.linalg.norm(P - O, axis=1, keepdims=True)
            d = P - cor
            d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
            d = d + np.array([lado, -frente, -0.15]) * np.clip((P[:, 2:3] - s.M[2]) / 0.06, 0, 1)
            d -= r * (d * r).sum(1, keepdims=True)
            return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6) + r * 0.30
        Q, N = s.raiz(n, 3)
        alto = np.clip((Q[:, 2] - s.M[2] + 0.02) / 0.09, 0.22, 1)
        hebras("pelo", mechon(Q, N, hacia, largo * alto, 14, rizo, junta, nm, pega, 5, caos), mat, 0.00013, 0.00005)

    def rizado(s, mat, largo, rizo=0.0055, vueltas=2.3, caida=0.55, n=26000):
        """Pelo rizado: mechones en tirabuzón, más largos arriba que en la nuca."""
        Q, N = s.raiz(n, 3)
        alto = np.clip((Q[:, 2] - s.M[2] + 0.03) / 0.10, 0.30, 1)
        S = rizos(Q, N, largo, rizo, 18, 5, caida, vueltas)
        hebras("pelo", Q[:, None] + (S - Q[:, None]) * alto[:, None, None], mat, 0.00013, 0.00006)

    def rapado(s, mat, n=42000, largo=0.0032):
        Q, N = s.raiz(n, 3)
        hebras("pelo", mechon(Q, N, lambda P: np.tile([0.0, -0.4, -0.5], (len(P), 1)), largo, 4, 0.0, 0.0, 0, 0.10, 5, 0.5), mat, 0.00010, 0.00006)

    def cejas(s, mat, n=640, largo=0.0088, r=0.00012):
        Q, N = s.raiz(n, 5, s.k["ceja"] * (1 - step(np.abs(s.V[:, 0]) / s.u, 0.040, 0.054)))
        hebras("cejas", mechon(Q, N, peina_ceja, largo, 6, 0.0004, 0.25, 40, 0.90, 6, 0.16), mat, r)

    def pestanas(s, mat, n=64):
        """Las mallas de pestañas del modelo base dan la raíz y la punta; aquí se vuelven hebras."""
        cuerpo = cKDTree(s.V[np.unique(np.concatenate([np.ravel(f) for f in s.B]))])
        for g, largo in (("1", 1.0), ("2", 0.62)):
            for l in "lr":
                P = s.V[np.unique(np.concatenate([np.ravel(f) for f in s.h.group(f"helper-{l}-eyelashes-{g}")]))]
                d, x = cuerpo.query(P)[0], P[:, 0]
                cx = np.linspace(x.min(), x.max(), 14)
                R, T = [], []
                for c in cx:
                    i = np.argsort(np.abs(x - c))[:7]
                    R.append(P[i][np.argsort(d[i])[:2]].mean(0))
                    T.append(P[i][np.argsort(d[i])[-2:]].mean(0))
                R, T = np.array(R), np.array(T)
                t = np.sort(s.rng.uniform(cx[0], cx[-1], n))
                at = lambda A: np.column_stack([np.interp(t, cx, A[:, j]) for j in range(3)])
                r, p = at(R), at(T)
                v = (p - r) * (largo * s.rng.uniform(0.7, 1.1, n))[:, None] + s.rng.normal(size=(n, 3)) * 0.0005
                k = np.linspace(0, 1, 7)[None, :, None]
                hebras("pestanas", r[:, None] + v[:, None] * k + np.array([0, 0, 0.0016 if g == "1" else -0.0008]) * k * k, mat, 0.00009, 0.00002)

    def barba(s, mat, largo, n=6500, rizo=0.0010, junta=0.55, nm=260, ralo=0.0, pega=0.55, cae=1.0):
        def cuelga(P):
            return np.column_stack([-0.18 * (P[:, 0] - s.M[0]) / 0.04 + 0.10 * np.sin(P[:, 2] * 90 + P[:, 0] * 130), np.full(len(P), -0.42), np.full(len(P), -cae)])
        d = s.k["barba"] * (np.clip(0.6 + 2 * fbm(s.V / s.u, 16.0, 6, 2), 0, 1) if ralo else 1)
        Q, N = s.raiz(n, 6, d)
        # más largo en el mentón que en la patilla y el bigote
        q = (Q - s.k["boca"]) / s.u
        l = largo * np.clip(0.30 + 0.9 * np.exp(-(q[:, 0] / 0.032) ** 2) * np.clip(-q[:, 2] / 0.022, 0, 1), 0.3, 1.15)
        hebras("barba", mechon(Q, N, cuelga, l * s.u, 14, rizo, junta, nm, pega, 6, 0.16), mat, 0.00014, 0.00005)

    # ------------------------------------------------------------ ropa
    def viste(s, mat, tope=0.180, infla=0.022, orla=None, **kw):
        """Prenda de torso con el cuello rematado. Con orla=False no lleva remate: es para quien trae algo encima que lo tapa."""
        V, M, u = s.V, s.M, s.u
        abrigo(s.h, V, s.Vn, M, u, mat, tope=tope, infla=infla, **kw)
        if orla is False:
            return
        # la orilla del cuello: aristas de una sola cara, en orden alrededor del cuello
        ab = [f for f in s.h.group("body") if M[2] - 0.60 < V[f, 2].mean() < M[2] - tope * u and np.abs(V[f, 0]).max() < 0.34]
        lad = {}
        for f in ab:
            for i in range(len(f)):
                e = tuple(sorted((int(f[i]), int(f[(i + 1) % len(f)]))))
                lad[e] = lad.get(e, 0) + 1
        i = np.unique([v for e, n in lad.items() if n == 1 for v in e])
        i = i[(V[i, 2] > M[2] - tope * u - 0.10) & (np.abs(V[i, 0]) < 0.16)]
        P = V[i] + s.Vn[i] * (infla + 0.004)
        c = P.mean(0)
        an = np.arctan2(P[:, 1] - c[1], P[:, 0] - c[0])
        g = np.linspace(-np.pi, np.pi, 73)[:-1]
        o = np.argsort(an)
        L = np.column_stack([np.interp(g, an[o], P[o, j], period=2 * np.pi) for j in range(3)])
        k = np.hanning(15)[1:-1]
        L = np.column_stack([np.convolve(np.r_[L[-6:, j], L[:, j], L[:6, j]], k / k.sum(), "valid") for j in range(3)])
        barra("orla", np.vstack([L, L[:1]]), 0.0050, orla or mat, seg=18, n=420, forma=lambda a, t: 1 + 0.09 * np.sin(3 * a + t * 330))

    def embozo(s, color, r=0.027, abre=1.0):
        """Capucha caída sobre los hombros: vueltas de paño grueso que se encajan una en otra."""
        z, cy, u = s.M[2], s.M[1] + 0.080, s.u
        p = s.h.part("embozo", "lana", hexc(color), k=0.009, bone="neck")
        for i, (dz, rx, ry, g, inc) in enumerate(((-0.158, 0.068, 0.076, 0.70, 0.10), (-0.178, 0.081, 0.088, 0.86, -0.07), (-0.202, 0.097, 0.101, 1.0, 0.06), (-0.226, 0.113, 0.112, 1.08, -0.04))):
            an = np.linspace(0, 2 * np.pi, 29)[:-1] + i
            pts = [(rx * abre * np.cos(a), cy - ry * abre * np.sin(a), z + dz * u - 0.017 * max(0, np.sin(a)) - inc * 0.10 * np.cos(a) + 0.003 * np.cos(a * 3 + i)) for a in an]
            p.tube(pts + pts[:1], [r * g * (1 + 0.12 * np.sin(a * 2 + i * 1.7)) for a in an] + [r * g * (1 + 0.12 * np.sin(an[0] * 2 + i * 1.7))], n=64)
        p.ell((0.0, cy + 0.115, z - 0.165 * u), (0.080, 0.050, 0.052))
        # pliegues que cruzan cada vuelta en diagonal, y arrugas finas encima
        p.disp(lambda P: np.sin(np.arctan2(P[:, 1] - cy, P[:, 0]) * 11 + P[:, 2] * 60 + 4 * fbm(P, 5.0, 17, 2)) * 0.5, -0.0034)
        p.disp(arruga, -0.0030)
        p.disp(lambda P: np.sin(np.arctan2(P[:, 1] - cy, P[:, 0]) * 62) * np.sin(P[:, 2] * 560), -0.0008)

    def turbante(s, color, vueltas=9):
        """Paño enrollado: cada vuelta sigue el cráneo y queda más baja en la nuca."""
        A = np.array([0, 0.45, 0.90])
        A /= np.linalg.norm(A)
        X = np.array([1.0, 0, 0])
        Y = np.cross(A, X)
        p = s.h.part("turbante", "lana", hexc(color), k=0.007, bone="head")
        for i in range(vueltas):
            th = np.radians(84 - i * 9.2)
            f = np.linspace(0, 2 * np.pi, 29)[:-1]
            e = A * np.cos(th) + np.sin(th) * (np.cos(f)[:, None] * X + np.sin(f)[:, None] * Y)
            e = e + X * 0.10 * np.sin(f * 1 + i * 2.1)[:, None] * 0.6
            e /= np.linalg.norm(e, axis=1, keepdims=True)
            q = s.cr.O + e * (s.cr.radio(e) + 0.013 + 0.0035 * (i % 3) + 0.010 * (i / vueltas))[:, None]
            r = 0.0165 * (1 + 0.16 * np.sin(f * 2 + i * 1.7))
            p.tube([tuple(a) for a in q] + [tuple(q[0])], list(r) + [r[0]], n=64)
        o = s.cr.O + np.array([-0.030, -0.062, 0.128]) * s.u
        p.tube([tuple(o + [-0.040, 0.012, -0.016]), tuple(o + [-0.012, -0.022, 0.012]), tuple(o + [0.022, -0.014, 0.004]), tuple(o + [0.034, 0.012, -0.020])], [0.013, 0.021, 0.020, 0.012], n=30)
        p.disp(lambda P: 0.55 - 2.7 * np.abs(fbm(P @ np.array([[1, 0, 0], [0, 0.9, 0.4], [0, -0.4, 0.9]]) * [0.5, 0.5, 1.9], 17.0, 31, 3)), -0.0055)

    def gorjal(s, mat, orla):
        """Gorjal de acero con orla de bronce."""
        c, u = (0.0, s.M[1] + 0.080, s.M[2]), s.u
        pf = [(0.064, -0.132), (0.0645, -0.150), (0.071, -0.168), (0.090, -0.184), (0.120, -0.196), (0.150, -0.214), (0.153, -0.220)]
        cae_ = lambda v: v - np.column_stack([0 * v[:, 0], 0 * v[:, 0], 0.030 * np.clip(-v[:, 1] / 0.14, -0.4, 1) * np.clip(np.hypot(v[:, 0], v[:, 1]) / 0.12, 0, 1)])
        torno("gorjal", [(r * u, z * u) for r, z in pf], mat, c, fn=cae_, el=(1.06, 1.0), grosor=0.0032)
        for r, z, g in ((0.0655, -0.131, 0.0030), (0.154, -0.219, 0.0038)):
            a = np.linspace(0, 2 * np.pi, 73)
            v = cae_(np.column_stack([r * u * np.cos(a) * 1.06, r * u * np.sin(a), np.full(73, z * u)])) + c
            barra("orla", v, g, orla, seg=12, n=160)

    def cuentas(s, hilos, mat):
        """Collares de cuentas que caen sobre el pecho: (radio, caída, tamaño). Se ponen al final, porque se apoyan en la ropa."""
        bpy.context.view_layer.update()
        dep, esc = bpy.context.evaluated_depsgraph_get(), bpy.context.scene
        a = np.linspace(0, 2 * np.pi, 14, endpoint=False)
        t = np.linspace(0, np.pi, 8)
        bola = np.array([(np.sin(q) * np.cos(b), np.sin(q) * np.sin(b), np.cos(q)) for q in t for b in a])
        lados = [[i * 14 + j, i * 14 + (j + 1) % 14, (i + 1) * 14 + (j + 1) % 14, (i + 1) * 14 + j] for i in range(7) for j in range(14)]
        P, T = [], []
        for R, baja, g in hilos:
            f = np.linspace(np.pi, 2 * np.pi, 200)
            x, z = R * np.cos(f), s.M[2] - 0.172 * s.u + baja * np.sin(f)
            # desde el frente, lo primero que se toca bajo el mentón
            y = np.array([(lambda r: r[1][1] if r[0] else np.nan)(esc.ray_cast(dep, (a_, s.M[1] - 0.5, b_), (0, 1, 0))) for a_, b_ in zip(x, z)])
            t_ = np.arange(len(y))
            y = np.interp(t_, t_[~np.isnan(y)], y[~np.isnan(y)])
            y = np.minimum(y, np.convolve(np.r_[[y[0]] * 12, y, [y[-1]] * 12], np.ones(25) / 25, "valid"))
            L = np.column_stack([x, y - g * 0.8, z])
            e = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]
            for q in np.arange(0, e[-1], g * 1.96):
                T += [[c + len(P) * len(bola) for c in cc] for cc in lados]
                P.append(bola * g * [1, 1, 0.9] + [np.interp(q, e, L[:, j]) for j in range(3)])
        malla("cuentas", np.concatenate(P), T, mat)

    def foto(s, sal, nombre, seed):
        c, az = s.M + np.array([0.0, 0.03, -0.052]) * s.u, -24
        luz_cara(c, az)
        foto(sal, "guarda_" + nombre, c, az, 2, 0.40, s.M + np.array([0, -0.02, 0]), (150, 74, 34), seed)


# ---------------------------------------------------------------- las ocho personas
def capitana():
    q = Quien((0.300, 0.150, 0.088), (0.060, 0.030, 0.012), sexo="female", edad=0.28, musculo=0.55, peso=0.42, raza=(0.30, 0.18, 0.52), talla=1.72, arrugas=0.22, vieja=0.18,
              marcas=[([(-0.053, 0.034), (-0.0505, 0.022), (-0.0495, 0.012)], 0.0008), ([(-0.0485, -0.012), (-0.046, -0.026), (-0.041, -0.037)], 0.0008)], det={
        "cheek/*-cheek-bones-incr": 0.55, "chin/chin-jaw-drop-incr": 0.2, "nose/nose-hump-incr": 0.25, "nose/nose-scale-vert-incr": 0.15, "mouth/mouth-lowerlip-volume-incr": 0.35,
        "eyebrows/eyebrows-angle-up": 0.35, "expression/units/caucasian/eyebrows-%-down": 0.22, "expression/units/caucasian/mouth-corner-puller": 0.18, "head/head-oval": 0.4})
    m = pelo_mat(NEGRO, 0.0, 0.30, 1.30, 0.62)
    q.baja = 0.012
    q.recogido(m)
    trenza(q.M, q.u, q.rng, m, 1)
    q.cejas(m, 900, 0.0085)
    q.pestanas(m)
    aro(q.V, q.B, q.M, q.u)
    q.viste(pano((0.016, 0.024, 0.055), 1.0, 0.25), tope=0.142, infla=0.006, orla=False)
    q.gorjal(hierro(0.34, 0.10), bronce(0.12))
    return q, 11


def herrero():
    q = Quien((0.105, 0.050, 0.030), (0.040, 0.020, 0.010), rojo=0.35, sexo="male", edad=0.42, musculo=0.90, peso=0.55, raza=(0.88, 0.05, 0.07), talla=1.82, arrugas=0.40, vieja=0.30, mugre=0.25, det={
        "head/head-square": 0.4, "chin/chin-width-incr": 0.35, "nose/nose-scale-horiz-incr": 0.2, "cheek/*-cheek-bones-incr": 0.35, "neck/neck-scale-horiz-incr": 0.3,
        "expression/units/caucasian/mouth-corner-puller": 0.30, "eyes/*-eye-bag-incr": 0.2})
    m = pelo_mat((0.014, 0.012, 0.011), 0.10, 0.34, 1.38)
    q.rapado(m, 30000)
    q.barba(m, 0.034, 15000, 0.0030, 0.35, 900, pega=0.35)
    q.cejas(m, 820, 0.0080)
    q.pestanas(m)
    aro(q.V, q.B, q.M, q.u)
    q.viste(pano((0.27, 0.215, 0.145), 1.0, 0.55), infla=0.012)
    cinchos(q, cuero((0.060, 0.026, 0.012), uso=0.15), bronce(0.2))
    return q, 12


def cazadora():
    q = Quien((0.560, 0.335, 0.235), (0.075, 0.110, 0.050), rojo=0.75, sexo="female", edad=0.06, musculo=0.5, peso=0.40, raza=(0.02, 0.06, 0.92), talla=1.68, pecas=0.9, vieja=0.0, grano=0.12, det={
        "nose/nose-point-up": 0.30, "nose/nose-scale-vert-decr": 0.15, "chin/chin-triangle": 0.35, "cheek/*-cheek-bones-incr": 0.35, "eyes/*-eye-scale-incr": 0.20, "mouth/mouth-scale-horiz-incr": 0.15,
        "expression/units/caucasian/mouth-corner-puller": 0.35, "expression/units/caucasian/eyebrows-%-down": 0.08})
    m = pelo_mat(ROJO, 0.0, 0.26)
    q.baja = 0.010
    q.suelto(m, 0.25, abre=60, junta=0.66, guias=230, n=34000, cruza=0.006)
    Q, N = q.raiz(260, 13, q.k["casco"] * (q.V[:, 1] < q.M[1] + 0.12))
    hebras("sueltos", q.cr.suelto(Q, 0.20 * q.u, 9, 62, 200, 0.2, 0.030), m, 0.00011, 0.00005)
    q.cejas(pelo_mat((0.095, 0.034, 0.013), 0.0, 0.3), 760, 0.0085)
    q.pestanas(pelo_mat((0.045, 0.020, 0.010)))
    q.embozo("#27331f")
    sculpt(q.h, None, 0.0030)
    q.viste(cuero((0.055, 0.028, 0.014), uso=0.0), tope=0.150, orla=False)
    return q, 13


def veterano():
    q = Quien((0.470, 0.265, 0.180), (0.105, 0.150, 0.190), rojo=0.8, sexo="male", edad=0.80, musculo=0.60, peso=0.45, raza=(0.04, 0.06, 0.90), talla=1.78, arrugas=0.95, vieja=0.7, mugre=0.20, grano=0.8,
              marcas=[([(0.052, 0.020), (0.044, 0.000), (0.040, -0.022), (0.043, -0.042)], 0.0019)], det={
        "nose/nose-hump-incr": 0.45, "nose/nose-scale-horiz-incr": 0.15, "head/head-rectangular": 0.35, "eyes/*-eye-bag-incr": 0.5, "eyes/*-eye-push1-in": 0.25, "forehead/forehead-temple-decr": 0.3,
        "head/head-age-incr": 0.5, "expression/units/caucasian/eyebrows-%-down": 0.30})
    m = pelo_mat((0.200, 0.190, 0.185), 0.42, 0.28)
    q.suelto(m, 0.10, abre=66, alto=0.012, junta=0.62, guias=260)
    q.barba(m, 0.090, 13000, 0.0014, 0.62, 260)
    q.cejas(m, 760, 0.0115, 0.00014)
    q.viste(malla_hierro(150), tope=0.120, infla=0.012)
    abrigo(q.h, q.V, q.Vn, q.M, q.u, pano((0.130, 0.012, 0.020), 1.0, 0.35), tope=0.245, infla=0.026, seed=43)
    return q, 14


def escudera():
    q = Quien((0.500, 0.300, 0.190), (0.034, 0.018, 0.010), rojo=0.5, sexo="female", edad=0.05, musculo=0.6, peso=0.45, raza=(0.03, 0.92, 0.05), talla=1.64, vieja=0.0, grano=0.10, det={
        "eyes/*-eye-epicanthus-in": 0.55, "nose/nose-scale-depth-decr": 0.15, "cheek/*-cheek-volume-incr": 0.20, "chin/chin-height-decr": 0.15, "mouth/mouth-upperlip-volume-incr": 0.25,
        "expression/units/caucasian/mouth-corner-puller": 0.16, "expression/units/caucasian/eyebrows-%-down": 0.12})
    m = pelo_mat(NEGRO, 0.0, 0.22, 1.32, 0.50)
    q.baja = 0.010
    q.suelto(m, 0.030, abre=66, alto=0.014, junta=0.45, guias=700, n=34000)
    q.cejas(m, 760, 0.0080)
    q.pestanas(m)
    bufanda(q.h, q.M, q.u, "#7a1020")
    sculpt(q.h, None, 0.0030)
    q.viste(cuero((0.030, 0.020, 0.018), uso=0.0), tope=0.150, orla=False)
    return q, 15


def marinero():
    q = Quien((0.360, 0.190, 0.115), (0.085, 0.045, 0.018), rojo=0.6, sexo="male", edad=0.18, musculo=0.70, peso=0.45, raza=(0.20, 0.34, 0.46), talla=1.77, arrugas=0.16, vieja=0.12, mugre=0.16, det={
        "chin/chin-width-incr": 0.20, "chin/chin-cleft-incr": 0.3, "nose/nose-scale-horiz-incr": 0.15, "nose/nose-hump-incr": 0.20, "cheek/*-cheek-bones-incr": 0.30, "head/head-oval": 0.2,
        "expression/units/caucasian/mouth-corner-puller": 0.42, "expression/units/caucasian/eyebrows-%-down": 0.06})
    m = pelo_mat(CAFE, 0.0, 0.26, 1.28, 0.66)
    q.baja = 0.007
    q.rizado(m, 0.036)
    q.barba(m, 0.008, 12000, 0.0002, 0.0, 0, pega=0.45)
    q.cejas(m, 980, 0.0090)
    q.pestanas(m)
    q.embozo("#17324a", r=0.024)
    sculpt(q.h, None, 0.0030)
    q.viste(pano((0.42, 0.36, 0.28), 1.0, 0.35), tope=0.150, infla=0.012, orla=False)
    return q, 16


def curandera():
    q = Quien((0.150, 0.073, 0.044), (0.036, 0.018, 0.009), rojo=0.35, sexo="female", edad=0.52, musculo=0.4, peso=0.62, raza=(0.82, 0.04, 0.14), talla=1.66, arrugas=0.46, vieja=0.30, grano=0.4, det={
        "cheek/*-cheek-volume-incr": 0.25, "cheek/*-cheek-bones-incr": 0.40, "mouth/mouth-lowerlip-volume-incr": 0.2, "head/head-round": 0.3,
        "expression/units/caucasian/mouth-corner-puller": 0.55, "eyes/*-eye-bag-incr": 0.15})
    m = pelo_mat(NEGRO, 0.12, 0.34, 1.35)
    Q, N = q.raiz(2600, 21, np.exp(-((q.borde - 0.003) / (0.008 * q.u)) ** 2) * q.cab * (q.V[:, 1] < q.M[1] + 0.10) * (q.V[:, 2] > q.M[2] - 0.02))
    hebras("rizos", rizos(Q, N, 0.016, 0.0022, 12, 4, 0.3, 2.4), m, 0.00012, 0.00006)
    q.cejas(m, 560, 0.0075)
    q.pestanas(m)
    aro(q.V, q.B, q.M, q.u)
    q.turbante("#c07a14")
    sculpt(q.h, None, 0.0030)
    q.viste(pano((0.012, 0.090, 0.085), 1.0, 0.22), infla=0.014)
    q.cuentas([(0.078, 0.062, 0.0046), (0.094, 0.112, 0.0058)], bronce(0.10))
    return q, 17


def aprendiz():
    q = Quien((0.590, 0.365, 0.265), (0.090, 0.140, 0.180), rojo=0.85, sexo="male", edad=0.0, musculo=0.42, peso=0.36, raza=(0.04, 0.10, 0.86), talla=1.70, vieja=0.0, grano=0.08, pecas=0.35, det={
        "head/head-age-decr": 0.25, "nose/nose-point-up": 0.15, "ears/*-ear-wing-incr": 0.45, "chin/chin-triangle": 0.25, "eyes/*-eye-scale-incr": 0.15, "cheek/*-cheek-volume-incr": 0.10,
        "expression/units/caucasian/mouth-corner-puller": 0.28})
    m = pelo_mat(TRIGO, 0.0, 0.30)
    q.baja = 0.008
    q.corto(m, 0.060, lado=-0.45, frente=0.85, rizo=0.0014, junta=0.80, caos=0.17, nm=210, pega=0.50)
    q.cejas(pelo_mat((0.105, 0.062, 0.028), 0.0, 0.3), 700, 0.0085)
    q.pestanas(pelo_mat((0.060, 0.034, 0.018)))
    q.embozo("#5e3f1a")
    sculpt(q.h, None, 0.0030)
    q.viste(pano((0.36, 0.30, 0.21), 1.0, 0.40), tope=0.150, infla=0.012, orla=False)
    return q, 18


def cinta(name, pts, nor, ancho, grosor, mat):
    """Correa plana: sigue unos puntos y se recuesta según la normal de cada uno."""
    c = spline(np.column_stack([pts, np.ones(len(pts))]), 90)[:, :3]
    n = len(c)
    t = np.linspace(0, 1, len(pts))
    N = np.column_stack([np.interp(np.linspace(0, 1, n), t, np.asarray(nor)[:, j]) for j in range(3)])
    N = np.column_stack([np.convolve(np.r_[[N[0, j]] * 6, N[:, j], [N[-1, j]] * 6], np.ones(13) / 13, "valid") for j in range(3)])
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    tg = np.gradient(c, axis=0)
    tg /= np.linalg.norm(tg, axis=1, keepdims=True)
    l = np.cross(tg, N)
    l /= np.linalg.norm(l, axis=1, keepdims=True)
    q = [(-1, 0), (-0.94, 1), (-0.5, 1.15), (0.5, 1.15), (0.94, 1), (1, 0)]
    V = np.concatenate([c + l * a * ancho / 2 + N * b * grosor for a, b in q])
    F = [[j * n + i, j * n + i + 1, ((j + 1) % 6) * n + i + 1, ((j + 1) % 6) * n + i] for j in range(6) for i in range(n - 1)]
    malla(name, V, F, mat, sub=1)
    return c, N, l


def cinchos(q, mat, metal):
    """Tirantes de delantal: dos correas del cuello al pecho, con su hebilla."""
    W, arr = q.V + q.Vn * 0.020, np.where((q.V[:, 2] < q.M[2] - 0.12) & (q.V[:, 2] > q.M[2] - 0.55) & (np.abs(q.V[:, 0]) < 0.22) & (q.Vn[:, 1] < 0.75))[0]
    kd = cKDTree(W[arr] / [1, 2.5, 1])
    for l in (-1, 1):
        cam = [(0.074, 0.115, -0.150), (0.088, 0.070, -0.160), (0.094, 0.020, -0.180), (0.092, -0.025, -0.215), (0.086, -0.055, -0.260), (0.080, -0.070, -0.310), (0.076, -0.075, -0.370), (0.074, -0.075, -0.440)]
        pts, nor = [], []
        for x, y, z in cam:
            d, i = kd.query(np.array([q.M[0] + x * l, q.M[1] + y, q.M[2] + z]) / [1, 2.5, 1], k=5)
            w = (1 / (d + 0.004))[:, None]
            pts.append((W[arr[i]] * w).sum(0) / w.sum())
            nor.append((q.Vn[arr[i]] * w).sum(0))
        c, N, lat = cinta(f"tirante{l}", np.array(pts), nor, 0.036, 0.0042, mat)
        i = 52
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            e = c[i] + N[i] * 0.0065
            tg = np.cross(N[i], lat[i])
            p0, p1 = e + lat[i] * a * 0.022 + tg * b * 0.013, e + lat[i] * (-a if a * b > 0 else a) * 0.022 + tg * (b if a * b > 0 else -b) * 0.013
            barra("hebilla", [p0, (p0 + p1) / 2, p1], 0.0024, metal, seg=10, n=8)


GENTE = (capitana, herrero, cazadora, veterano, escudera, marinero, curandera, aprendiz)

if __name__ == "__main__":
    sal = sys.argv[1]
    os.makedirs(sal, exist_ok=True)
    for fn in GENTE:
        n = fn.__name__
        if (sys.argv[2:] and n not in sys.argv[2:]) or os.path.exists(f"{sal}/{n}.webp"):
            continue
        q, humo_ = fn()
        q.foto(f"{sal}/{n}.webp", n, humo_)
        marca(n)
