"""Arma la dragona completa en Blender y la mueve de postura en postura sin volver a esculpirla."""
import os
import pickle

import bpy
from mathutils import Matrix

import draco
import dragona as D
from fino import *
from foto import m_diente, m_membrana, m_piel, m_queratina, objeto, ojo
from sdf import hexc

CUELLO_CABEZA = draco.CUELLO[:5]


def recorta(V, T, at, vivo):
    """Quita las caras fuera de vivo y los vértices sueltos. Devuelve también los índices que quedan."""
    T = T[vivo[T].all(1)]
    u, inv = np.unique(T, return_inverse=True)
    return V[u], inv.reshape(-1, 3).astype(np.int32), {k: v[u] for k, v in at.items()}, u


def mueve_obj(o, V):
    o.data.vertices.foreach_set("co", np.asarray(V, F).ravel())
    o.data.update()


FUEGO = dict(brasa=(1.0, 0.20, 0.025), basalto=(1.0, 0.13, 0.015), tormenta=(0.16, 0.36, 1.0), cria=(1.0, 0.28, 0.05), nacar=(0.06, 1.0, 0.66))


def enciende(piel, at, nivel):
    """Lumbre por dentro: se asoma entre las placas del pecho y las escamas del cuello."""
    if nivel <= 0:
        return at
    a = piel.arc
    zona = suave(a, 0.35, 0.9) * suave(a, 4.2, 2.4)
    q = fbm(piel.P0, 1.4, 77, 3)
    b = (1 - piel.bplaca) * piel.vent * zona * suave(q, -0.35, 0.25)
    b = b + 0.55 * (1 - piel.placa) * (1 - piel.vent) * suave(piel.ang, 118, 62) * zona * suave(q, 0.0, 0.35)
    return {**at, "Bri": (nivel * b).astype(F)}


class Escena:
    def __init__(s, lin="brasa", etapa=3, h_cab=0.009, h_tro=0.026, cache=None, fina=0.7, abre=13.0, lumbre=0.0, rota=0.0):
        pal = draco.PALETA[lin]
        s.etapa, E = etapa, D.ETAPAS[etapa]
        nin = lambda V: D.infantil(V, E["nino"])
        f = cache and os.path.join(cache, f"cuerpo_{h_cab}_{h_tro}_{abre}.pkl")
        if f and os.path.exists(f):
            cab, tro, de = pickle.load(open(f, "rb"))
        else:
            with ThreadPoolExecutor(2) as ex:
                a, b = ex.submit(draco.Piel, h_cab, 1, abre, CUELLO_CABEZA), ex.submit(D.Tronco, h_tro)
                cab, tro = a.result(), b.result()
            de, ba = draco.dentadura(cab)
            draco.encia(cab, ba)
            if f:
                with open(f"{f}.{os.getpid()}", "wb") as h:
                    pickle.dump((cab, tro, de), h)
                os.replace(f"{f}.{os.getpid()}", f)
        s.cab, s.tro = cab, tro
        cab.arc = D.arco(cab.P0)
        mp, mq, md, mm = m_piel(brasa=FUEGO[lin]), m_queratina(), m_diente(), m_membrana()
        s.piezas = []
        # la cabeza termina bajo la piel del cuerpo y al revés: la unión queda entre escamas
        V = nin(cab.V) - cab.N * (0.030 * suave(cab.arc, 0.57, 0.655))[:, None]
        V, T, at, u = recorta(V, cab.T, enciende(cab, draco.pinta(cab, pal), lumbre), cab.arc < 0.66)
        s.pon("cabeza", V, T, at, mp, cab, u)
        V = tro.V - tro.N * (0.030 * suave(tro.arc, 0.55, 0.465))[:, None]
        V, T, at, u = recorta(V, tro.T, enciende(tro, draco.pinta(tro, pal), lumbre), tro.arc > 0.46)
        s.pon("tronco", V, T, at, mp, tro, u)
        for n, L, m in (("cuernos", draco.adornos(cab, pal, cuello=False, linaje=lin, esc=E["cuernos"], puas=E["puas"] / 1.25), mq), ("dientes", de, md), ("lengua", draco.lengua(cab), mp)):
            V, T, at = L.saca()
            s.pon(n, nin(V), T, at, m, None, None)
        arb = cKDTree(tro.P0)
        for n, (L, anc) in (("cresta", D.cresta(pal, fina=fina, esc=E["puas"])), ("garras", D.garras(pal))):
            s.pon(n, *L.saca(), mq, tro, arb.query(anc)[1])
        s.ojos = []
        for sg in (1, -1):
            c = nin(draco.OJO[None] * [sg, 1, 1])[0]
            s.ojos += ojo(c, draco.OJO_R * (1 + 0.45 * E["nino"]), draco.MIRA * [sg, 1, 1], [hexc(x) for x in pal["iris"]], "ojo%d" % sg, brillo=0.35, giro=-8 * sg)
        s.ala = D.Ala(pal, rota=rota)
        s.aw = float(np.interp(cKDTree(D.eje()[0]).query(D.HOMBRO)[1], np.arange(901), D.eje()[2]))
        s.mats = mp, mq, mm
        c = [np.array(hexc(x), F) for x in pal["cuerno"]]
        s.pulgar = draco.pieza_cuerno(Pila(), [(0, -0.05, 0), (0, 0.20, 0.05), (0, 0.40, 0.03), (0, 0.52, -0.06)], [0.085, 0.066, 0.036, 0.002], c, 7, 0.05, 77, 80, 40, espejo=False).saca()
        s.oalas = None

    def pon(s, n, V, T, at, mat, piel, ix):
        s.piezas.append((objeto(n, V, T, at, mat), V, piel, ix, n in ("cresta", "garras")))

    def posa(s, p, alas=None, alas_i=None):
        """p: Postura. alas: derecha (y alas_i: izquierda, si va distinta)."""
        s.p = p
        for o, V, piel, ix, rigida in s.piezas:
            if piel is None:
                W = p.tronco(np.asarray(V, float), np.zeros(len(V)))
            elif rigida:
                # cada púa gira con su punto de anclaje, sin deformarse
                A = piel.P0[ix].astype(float)
                e = 0.02
                O = p.mueve(A, piel, ix)
                M = np.stack([(p.mueve(A + np.eye(3)[k] * e, piel, ix) - O) / e for k in range(3)], 2)
                W = O + np.einsum("nij,nj->ni", M, V - A)
            else:
                W = p.mueve(V, piel, ix)
            mueve_obj(o, W)
        B = p.tronco(np.vstack([np.zeros(3), np.eye(3)]), np.zeros(4))
        M = np.eye(4)
        M[:3, :3], M[:3, 3] = (B[1:] - B[0]).T, B[0]
        s.M_cab = M
        for o in s.ojos:
            o.matrix_world = Matrix(M.tolist())
        if alas is None:
            return s
        nuevas = []
        for sg, q in ((1, alas), (-1, alas_i or alas)):
            piel, mem, (W, d) = s.ala.arma(q)
            m = np.array([sg, 1, 1])
            ea = D.ETAPAS[s.etapa]["ala"]
            Vg, Tg, ag = s.pulgar
            R = D.alinea([0, 1, 0], d)
            for n, (V, T, at), mat in (("brazo", piel.saca(), s.mats[0]), ("membrana", mem.saca(), s.mats[2]), ("pulgar", (Vg @ R.T + W, Tg, ag), s.mats[1])):
                V = D.HOMBRO + (V - D.HOMBRO) * ea
                V = p.tronco((V * m).astype(float), np.full(len(V), s.aw))
                nuevas.append((n + str(sg), V, T if sg > 0 else T[:, ::-1], at, mat))
        if s.oalas is None:
            s.oalas = [objeto(*x) for x in nuevas]
        else:
            for o, x in zip(s.oalas, nuevas):
                mueve_obj(o, x[1])
        return s

    def objetos(s):
        return [q[0] for q in s.piezas] + (s.oalas or [])

    def a_mundo(s, p):
        return s.M_cab[:3, :3] @ np.asarray(p, float) + s.M_cab[:3, 3]


def limpia():
    for o in list(bpy.data.objects):
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o)
