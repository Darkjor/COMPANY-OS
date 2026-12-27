"""Portada, imagen para compartir e iconos: la Gran Dragona sobre un risco de basalto, el mar de Bruma y los fogariles lejanos.

python portada.py escena carpeta_temporal      # Blender: una sola toma de 1600 × 1500 (PX=1600 MUESTRAS=64)
python portada.py arma carpeta_temporal        # compone, recorta y guarda public/arte/portada*.jpg y los iconos
"""
import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance

RAIZ = Path(__file__).resolve().parent.parent / "public"
ARTE = RAIZ / "arte"
F = np.float32
AZ, EL, ANCHO = -36, 3.0, 26.2       # cámara y ancho de la toma a la altura de la dragona
PIE = -4.18                          # donde pisa
BRUMA = PIE - 4.3                    # lomo de la Bruma


def nubes(cam, mat, seed=3):
    """Mar de nubes: malla cerrada de lomos algodonosos, rellena de volumen parejo."""
    from fino import fbm, suave
    from foto import objeto
    na, nr = 420, 520
    a = np.radians(AZ + 180 + np.linspace(-34, 34, na))
    r = np.geomspace(7, 420, nr)
    A, R = np.meshgrid(a, r, indexing="ij")
    X, Y = cam[0] + np.sin(A) * R, cam[1] - np.cos(A) * R
    P = np.column_stack([X.ravel(), Y.ravel(), np.full(X.size, seed * 1.0)]).astype(F)
    e = 0.030
    w = np.column_stack([fbm(P, e * 0.35, 21, 3), fbm(P, e * 0.35, 27, 3), np.zeros(len(P))]).astype(F) * 9
    q = P + w
    lomo = 1 - 2.8 * np.abs(fbm(q, e * 0.42, 31, 2))
    bola = 1 - 2.2 * np.abs(fbm(q, e * 1.5, 35, 2))
    rizo = 1 - 2.2 * np.abs(fbm(q, e * 5.0, 39, 3))
    d = R.ravel()
    lejos = suave(d, 20, 150)
    z = BRUMA + (0.9 + 3.8 * lejos) * (lomo - 0.35) + (1.0 + 1.5 * lejos) * (bola - 0.4) + 0.42 * (rizo - 0.4) * (1 - 0.5 * lejos) + 1.2 * suave(d, 12, 50) - 1.2
    V = np.column_stack([X.ravel(), Y.ravel(), z]).astype(F)
    n = len(V)
    B = V.copy()
    B[:, 2] = -34
    i, j = np.meshgrid(np.arange(na - 1), np.arange(nr - 1), indexing="ij")
    c = (i * nr + j).ravel()
    T = np.vstack([np.column_stack([c, c + nr, c + 1]), np.column_stack([c + 1, c + nr, c + nr + 1])])
    T = np.vstack([T, T[:, ::-1] + n])
    orl = np.r_[np.arange(nr), np.arange(1, na) * nr + nr - 1, (na - 1) * nr + np.arange(nr - 2, -1, -1), np.arange(na - 2, 0, -1) * nr]
    s = np.roll(orl, -1)
    T = np.vstack([T, np.column_stack([orl, s, s + n]), np.column_stack([orl, s + n, orl + n])])
    return objeto("bruma", np.vstack([V, B]), T[:, ::-1], {}, mat)


def vapor(dens=0.62, color=(0.80, 0.70, 0.90), aniso=0.35):
    import bpy
    m = bpy.data.materials.new("vapor")
    m.use_nodes = True
    T = m.node_tree
    T.nodes.remove(T.nodes["Principled BSDF"])
    v = T.nodes.new("ShaderNodeVolumeScatter")
    v.inputs["Color"].default_value = (*color, 1)
    v.inputs["Density"].default_value = dens
    v.inputs["Anisotropy"].default_value = aniso
    T.links.new(v.outputs[0], T.nodes["Material Output"].inputs["Volume"])
    return m


def aire(m, k=0.0062, desde=45):
    """Perspectiva del aire: lo lejano se funde con el cielo pintado. Solo cuenta la primera cara que ve la cámara."""
    T = m.node_tree
    sal = next(n for n in T.nodes if n.type == "OUTPUT_MATERIAL")
    if not sal.inputs["Surface"].links:
        return
    viejo = sal.inputs["Surface"].links[0].from_socket
    N = lambda t, **q: [(n := T.nodes.new("ShaderNode" + t)), [setattr(n, a, b) for a, b in q.items()]][0]
    cam, lp, tr, mx = N("CameraData"), N("LightPath"), N("BsdfTransparent"), N("MixShader")
    res, mul, ex, una, dos, may = N("Math", operation="SUBTRACT"), N("Math", operation="MULTIPLY"), N("Math", operation="EXPONENT"), N("Math", operation="SUBTRACT"), N("Math", operation="MAXIMUM"), N("Math", operation="GREATER_THAN")
    T.links.new(cam.outputs["View Distance"], res.inputs[0])
    res.inputs[1].default_value = desde
    T.links.new(res.outputs[0], mul.inputs[0])
    mul.inputs[1].default_value = -k
    T.links.new(mul.outputs[0], ex.inputs[0])
    una.inputs[0].default_value = 1.0
    T.links.new(ex.outputs[0], una.inputs[1])
    T.links.new(lp.outputs["Transparent Depth"], may.inputs[0])
    may.inputs[1].default_value = 0.5
    T.links.new(una.outputs[0], dos.inputs[0])
    T.links.new(may.outputs[0], dos.inputs[1])
    T.links.new(dos.outputs[0], mx.inputs[0])
    T.links.new(viejo, mx.inputs[1])
    T.links.new(tr.outputs[0], mx.inputs[2])
    T.links.new(mx.outputs[0], sal.inputs["Surface"])


def aguja(name, x, y, alto, r, seed, mat, paso=1.5, corona=0.0):
    """Risco lejano: haz de columnas que sube desde la Bruma. corona: radio plano arriba, para una torre."""
    from basalto import columnas, sitios
    from fino import fbm
    P, c, v = sitios(r * 2.1, r * 2.1, paso, seed)
    g = np.random.default_rng(seed)
    a = np.arctan2(P[:, 1], P[:, 0])
    b = r * (1 + 0.35 * fbm(np.column_stack([np.cos(a), np.sin(a), np.full(len(a), seed * 1.7)]), 0.35, seed, 3))
    d = np.hypot(*P.T) / b
    z = alto * (1 - np.clip((d - corona) / (1.75 - corona), 0, 1) ** 0.62) + g.uniform(-0.9, 0.5, len(P)) * paso * (d > corona) * 1.3
    z = np.where(d < corona, alto, z)
    z = np.where(d > 1.9, -1e9, z) + np.where(d > 1.9, 0, BRUMA)
    o = columnas(name, P, c, v, z, np.full(len(P), BRUMA - 9.0), mat, paso, 14, 8, 0.6, seed)
    o.location = (x, y, 0)
    return o


def torre(x, y, z, esc, on, giro=0.0):
    """El fogaril del mapa, puesto de pie sobre un risco lejano."""
    import bpy
    import mapa
    from kit import Kit
    mapa.risco = lambda *a, **k: None
    antes = set(bpy.data.objects)
    k = Kit(41)
    mapa.m_fogaril(k, on)
    k.objetos("torre")
    e = bpy.data.objects.new("torre", None)
    bpy.context.scene.collection.objects.link(e)
    nuevas = set(bpy.data.objects) - antes - {e}
    for o in nuevas:
        o.parent = e
    for m in {m.material for o in nuevas for m in o.material_slots if m.material and m.material.use_nodes}:
        aire(m)
    e.location, e.scale, e.rotation_euler = (x, y, z), (esc,) * 3, (0, 0, math.radians(giro))
    return e


def ejes():
    """Frente, derecha y arriba de la cámara."""
    a, e = math.radians(AZ), math.radians(EL)
    fr = -np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
    de = np.array([math.cos(a), math.sin(a), 0])
    return fr, de, np.cross(de, fr)


def en_vista(px, py, dist, camara, foco, w=1600, h=1500):
    """Punto del mundo que cae en el pixel (px, py) de la toma, a dist metros de la cámara."""
    fr, de, ar = ejes()
    k = ANCHO / w / np.linalg.norm(foco - camara)
    d = fr + de * (px - w / 2) * k + ar * (h / 2 - py) * k
    return camara + d * dist


def escena(tmp):
    import bpy
    import dragona as D
    from basalto import basalto_mat, columnas, matas, sitios
    from escena import Escena
    from fino import fbm, suave
    from foto import camara, cielo, luz, reset, shoot
    from pelo import hebras, pelo_mat
    from scipy.spatial import cKDTree
    px, mu = int(os.environ.get("PX", 1600)), int(os.environ.get("MUESTRAS", 64))
    os.makedirs(tmp, exist_ok=True)
    sc = reset()
    sc.cycles.max_bounces = 5
    sc.cycles.volume_bounces = 2
    sc.cycles.transparent_max_bounces = 96
    sc.view_settings.look = "AgX - Punchy"
    sc.view_settings.exposure = 0.3
    fina = px > 900
    e = Escena("brasa", 4, 0.009, 0.022, cache=tmp, lumbre=3.6, abre=13.0)
    e.posa(D.Postura(D.erguida(16), etapa=4), D.alas_alto())
    marca("dragona")
    # dónde pisa
    W = _co(e.piezas[1][0]).reshape(-1, 3)
    pie = W[W[:, 2] < PIE + 0.12][:, :2]
    kd = cKDTree(pie)
    # risco: columnas al ras bajo las patas y cada vez más rotas hacia fuera
    paso = 0.80
    P, c, v = sitios(13, 14, paso, 4, (0, 3.0))
    g = np.random.default_rng(8)
    d = kd.query(P)[0]
    q = P - [0.2, 2.9]
    q = np.column_stack([q[:, 0] / 3.3, q[:, 1] / 4.4])
    ang = np.arctan2(q[:, 1], q[:, 0])
    m = np.hypot(*q.T) / (1 + 0.62 * fbm(np.column_stack([np.cos(ang), np.sin(ang), 0 * ang]), 0.42, 9, 4))
    z = PIE + 0.10 * fbm(np.column_stack([P, 0 * ang]), 0.2, 3, 3) - 0.10 * g.random(len(P)) + 0.40 * (g.random(len(P)) < 0.12) * (d > 1.7)
    z = np.where(d < 0.75, PIE + 0.015 - 0.03 * g.random(len(P)), z)
    # tres cantiles: la cima, un descanso roto y el pie que se hunde en la Bruma
    m2 = m + 0.12 * g.normal(size=len(P))
    baja = 1.7 * suave(m2, 1.04, 1.12) + 2.4 * suave(m2, 1.40, 1.50) + 3.0 * suave(m2, 1.92, 2.05)
    z = z - baja * (0.75 + 0.55 * g.random(len(P))) - 0.7 * (m2 > 1.09) * g.random(len(P)) ** 2
    z = np.where(m > 2.9, -1e9, z)
    mat = basalto_mat(paso, 0.85, 1.25)
    risco = columnas("risco", P, c, v, z, np.full(len(P), BRUMA - 5.0), mat, paso, 60 if fina else 30, 22 if fina else 12, 1.0, 8, largo=(1.6, 4.6), quieta=d < 1.5)
    junta = (P[:, None] + P[np.array([x[:2] if len(x) > 1 else [0, 0] for x in v])]).reshape(-1, 2) / 2
    jd = kd.query(junta)[0]
    jm = np.hypot((junta[:, 0] - 0.2) / 3.3, (junta[:, 1] - 2.9) / 4.4)
    donde = junta[(jd > 0.45) & (jm < 1.7)]
    hebras("pasto", matas(P, c, v, z, paso, donde, 20, 46, 0.34), pelo_mat((0.014, 0.011, 0.006), 0.0, 0.7), 0.0060, 0.002)
    marca("risco")
    # cámara
    foco = np.array([0, 2.4, PIE + 0.8]) - np.array([math.cos(math.radians(AZ)), math.sin(math.radians(AZ)), 0]) * 2.75 - np.array([0, 0, 1.40])
    co = camara(foco, AZ, EL, ANCHO, 60, (px, px * 15 // 16), nitido=e.a_mundo((0, -0.3, 0)), f=0.55)
    cam = np.array(co.location)
    antes = set(bpy.data.objects)
    bruma, fuegos = nubes(cam, vapor()), []
    marca("bruma")
    fr, de, ar = ejes()
    lejos = basalto_mat(1.5, 0.9, 0.5)
    aire(lejos)
    for i, (x, y, dist, alto, r, cor, t) in enumerate((
            (560, 660, 125, 3.4, 3.2, 0.62, (1.35, True)), (1490, 660, 120, 7.6, 4.0, 0.55, (1.75, False)), (1330, 660, 210, 12.0, 6.5, 0.0, None),
            (330, 660, 175, 15.0, 6.0, 0.0, None), (170, 660, 120, 6.0, 5.0, 0.0, None), (20, 660, 230, 24.0, 9.0, 0.0, None), (730, 660, 260, 12.0, 7.0, 0.0, None))):
        p = en_vista(x, y, dist, cam, foco)
        aguja(f"aguja{i}", p[0], p[1], alto, r, 11 + i * 7, lejos, 1.5 if dist < 130 else 2.2, cor)
        if t:
            torre(p[0], p[1], BRUMA + alto - 0.1, t[0], t[1], AZ - 8)
            if t[1]:
                b = bpy.data.lights.new("fuego", "POINT")
                b.energy, b.color, b.shadow_soft_size = 26000, (1.0, 0.45, 0.14), 1.0
                o = bpy.data.objects.new("fuego", b)
                o.location = (p[0], p[1], BRUMA + alto + 5.0 * t[0])
                sc.collection.objects.link(o)
                q = np.array([p[0], p[1], BRUMA + alto + 3.7 * t[0]]) - cam
                k = q / (q @ fr) * np.linalg.norm(foco - cam) / ANCHO * 1600
                fuegos.append([800 + float(k @ de), 750 - float(k @ ar), 1600 / ANCHO * 40 / dist * t[0]])
    lejanas = set(bpy.data.objects) - antes - {bruma}
    marca("lejos")
    # las tres luces de la línea alumbran a la dragona y su risco; el resplandor que viene de detrás, a la Bruma y lo lejano
    cerca = bpy.data.collections.new("cerca")
    fuera = bpy.data.collections.new("fuera")
    for o in bpy.data.objects:
        if o.type in ("MESH", "CURVES", "CURVE"):
            (cerca if o not in lejanas and o is not bruma else fuera).objects.link(o)
    fuera.objects.link(risco)
    c0 = (0, 2.4, 0)
    for az, el, tam, fu, col in ((-60, 50, 4.8, 30, (1.0, 0.88, 0.74)), (155, 34, 5.6, 34, (1.0, 0.62, 0.36)), (110, 20, 4.8, 9, (0.55, 0.72, 1.0)), (20, 10, 8.0, 3, (0.8, 0.75, 0.95))):
        l = luz(c0, AZ + az, el, 16, tam, fu, col)
        l.visible_camera = False
        l.light_linking.receiver_collection = cerca
    s = bpy.data.lights.new("alba", "SUN")
    s.energy, s.angle, s.color = 3.4, math.radians(7), (1.0, 0.36, 0.13)
    o = bpy.data.objects.new("alba", s)
    from mathutils import Vector
    a = math.radians(AZ + 172)
    o.rotation_euler = Vector((-math.sin(a), math.cos(a), -math.tan(math.radians(6)))).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    o.light_linking.receiver_collection = fuera
    cielo((0.020, 0.014, 0.022), (0.075, 0.048, 0.080), (0.082, 0.066, 0.122), 1.0)
    json.dump(fuegos, open(os.path.join(tmp, "portada.json"), "w"))
    if os.environ.get("RECORTE"):  # para mirar de cerca una parte: x0,y0,x1,y1 en fracciones desde arriba a la izquierda
        x0, y0, x1, y1 = map(float, os.environ["RECORTE"].split(","))
        R = sc.render
        R.use_border = R.use_crop_to_border = True
        R.border_min_x, R.border_max_x, R.border_min_y, R.border_max_y = x0, x1, 1 - y1, 1 - y0
        return shoot(os.path.join(tmp, "recorte.png"), (px, px * 15 // 16), mu)
    shoot(os.path.join(tmp, "portada.png"), (px, px * 15 // 16), mu, franjas=16 if fina else 1)
    print("portada lista", flush=True)


def marca(que, t0=time.time()):
    print(que, round(time.time() - t0, 1), flush=True)


def _co(o):
    a = np.empty(len(o.data.vertices) * 3, F)
    o.data.vertices.foreach_get("co", a)
    return a


def arma(tmp):
    from fondo import humo, pavesas
    from PIL import ImageFilter
    fig = Image.open(os.path.join(tmp, "portada.png")).convert("RGBA")
    if fig.width != 1600:
        fig = fig.resize((1600, 1500), Image.LANCZOS)
    w, h = fig.size
    im = humo(w, h, (13, 9, 15), (46, 30, 44), (196, 78, 30), (0.60, 0.40), 1.0, 4)
    y = np.arange(h)[:, None, None] / h
    im = im * (0.55 + 0.45 * np.clip(y / 0.16, 0, 1))
    im = pavesas(im, 90, 7, (255, 150, 62), (0.25, 0, 1, 0.55), 0.8)
    f = np.asarray(fig, F)
    a = f[..., 3:] / 255
    im = im * (1 - a) + f[..., :3] * a
    yy, xx = np.mgrid[0:h, 0:w].astype(F)
    for x, y, q in json.load(open(os.path.join(tmp, "portada.json"))):
        d2 = (xx - x) ** 2 + ((yy - y) * 1.15) ** 2
        luz = np.exp(-d2 / (q * 0.9) ** 2) * 1.0 + np.exp(-d2 / (q * 3.2) ** 2) * 0.55 + np.exp(-d2 / (q * 11) ** 2) * 0.22
        im = 255 - (255 - im) * (1 - np.clip(luz[..., None] * np.array([1.0, 0.56, 0.22], F), 0, 1))
    im = pavesas(im, 46, 9, (255, 142, 52), (0.30, 0.05, 1, 0.75), 1.1)
    g = Image.fromarray(np.clip((im - 140) * 1.5, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(w / 48))
    im = 255 - (255 - im) * (1 - np.asarray(g, F) / 255 * 0.34)
    im = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8))

    def corta(caja, nombre, q):
        r = np.asarray(im.crop(caja), F)
        hh, ww = r.shape[:2]
        yy, xx = np.mgrid[0:hh, 0:ww].astype(F)
        r = r * (1 - 0.42 * np.clip(((xx / ww - 0.55) ** 2 + (yy / hh - 0.45) ** 2) * 1.9, 0, 1))[..., None]
        Image.fromarray(np.clip(r, 0, 255).astype(np.uint8)).save(ARTE / nombre, quality=q, optimize=True, progressive=True)
    corta((0, 0, 1600, 1000), "portada.jpg", 84)
    corta((500, 0, 1400, 1500), "portada-movil.jpg", 82)


def icono(n):
    k = 4
    im = Image.new("RGB", (n * k, n * k), (27, 21, 32))
    r = Image.open(ARTE / "dra/brasa3_retrato.webp").convert("RGB")
    s = r.width
    r = r.crop((round(s * 0.3), round(s * 0.12), round(s * 0.98), round(s * 0.8))).resize(im.size, Image.LANCZOS)
    im.paste(ImageEnhance.Contrast(ImageEnhance.Brightness(r).enhance(1.25)).enhance(1.08))
    return im.resize((n, n), Image.LANCZOS)


if __name__ == "__main__":
    if sys.argv[1] == "escena":
        escena(sys.argv[2])
    else:
        arma(sys.argv[2])
        for n in (180, 192, 512):
            icono(n).save(RAIZ / f"icono-{n}.png", optimize=True)
        print({p.name: p.stat().st_size for p in (*ARTE.glob("portada*.jpg"), *RAIZ.glob("icono-*.png"))})
