"""Pasa los renders a public/arte en WebP y escribe src/client/piezas.json con medidas y posiciones.

python publica.py carpeta_de_renders      (usa la versión final; si aún no existe, la previa)

Se suma a lo ya publicado: basta con que la carpeta traiga las piezas nuevas.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(AQUI, "..", "public", "arte")
F = np.float32
EDIF = "fortaleza nido granja aserradero cantera mina casas cuartel academia almacen enfermeria atalaya muralla".split()
FINAL = 2048


def guarda(im, nombre, q=82, alfa=90):
    p = os.path.join(DEST, nombre + ".webp")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, quality=q, method=6, alpha_quality=alfa)
    return os.path.getsize(p)


# hasta dónde puede entrar la Bruma por cada lado de la base (fracción del ancho) sin tapar un solar
LADO_Y = [0.0, 0.2, 0.34, 0.41, 0.52, 0.58, 0.68, 0.76, 0.86, 1.0]
LADO_I = [0.17, 0.15, 0.10, 0.035, 0.035, 0.09, 0.10, 0.12, 0.17, 0.2]
LADO_D = [0.17, 0.13, 0.10, 0.075, 0.055, 0.07, 0.085, 0.12, 0.17, 0.2]


def orilla(im, semilla=5):
    """La base de la ciudad se pierde en la Bruma con lenguas y jirones, no con una línea recta."""
    from scipy import ndimage as nd
    A = np.asarray(im.convert("RGBA")).astype(F)
    H, W = A.shape[:2]
    rng = np.random.default_rng(semilla)

    def ruido(alto, ancho, suave):
        m = nd.zoom(rng.random((alto, ancho)).astype(F), (H / alto, W / ancho), order=3)[:H, :W]
        m = nd.gaussian_filter(m, suave)
        return (m - m.min()) / (m.max() - m.min())
    n = 0.6 * ruido(9, 6, 6) + 0.28 * ruido(24, 18, 3) + 0.12 * ruido(70, 56, 1)
    n = np.clip((n - 0.5) * 2.1 + 0.55, 0, 1)
    y = np.linspace(0, 1, H)
    x = np.arange(W) / W
    for lado, d in ((LADO_I, x), (LADO_D, 1 - x)):
        tope = np.interp(y, LADO_Y, lado).astype(F)[:, None]
        t = np.clip((d[None, :] - n * tope) / (0.018 + 0.4 * tope), 0, 1)
        A[..., 3] *= t * t * (3 - 2 * t)
    return Image.fromarray(A.clip(0, 255).astype(np.uint8))


def aclara(im, k=1.4, g=0.86):
    """Sube medios sin quemar las luces: las hojas de vuelo se ven chicas y sobre campo claro."""
    a = np.asarray(im.convert("RGBA"), F) / 255
    c = a[..., :3] ** g * k
    c = np.where(c > 0.75, 0.75 + (1 - np.exp(-(c - 0.75) * 2.2)) * 0.25, c)
    return Image.fromarray((np.dstack([c, a[..., 3]]).clip(0, 1) * 255).astype(np.uint8))


def redondo(im, lado=176):
    """La cara de un retrato, recortada en círculo y un poco más clara: se ve desde 30 puntos."""
    W, H = im.size
    k = 0.80 * W
    x, y = 0.05 * W, 0.045 * H
    a = np.asarray(im.crop((round(x), round(y), round(x + k), round(y + k))).resize((lado * 2, lado * 2), Image.LANCZOS), F) / 255
    a = np.clip(a ** 0.80 * 1.10, 0, 1)
    j, i = np.mgrid[0:lado * 2, 0:lado * 2] + 0.5
    d = np.hypot(i - lado, j - lado)
    al = np.clip(lado - 1.0 - d, 0, 1)
    out = Image.fromarray((np.dstack([a, al]) * 255 + 0.5).astype(np.uint8))
    return out.resize((lado, lado), Image.LANCZOS)


def main(R):
    from sprites import U
    lista = os.path.join(AQUI, "..", "src", "client", "piezas.json")
    pz = json.load(open(lista)) if os.path.exists(lista) else dict(ciudad={}, mapa={}, uni={}, dra={}, campo=[], ret=[], ico=[], anexos=[], guarda=[], cara=[])
    tot = 0
    # ciudad: todo en píxeles de la base a 2048
    fin = os.path.join(R, "ciudad", "base.png")
    if os.path.exists(fin):
        b = Image.open(fin).convert("RGBA")
        if b.width != FINAL:
            b = b.resize((FINAL, FINAL * 5 // 4), Image.LANCZOS)
        tot += guarda(orilla(b), "ciudad/base", 84)
    for e in [*(x + str(t) for x in EDIF for t in (1, 2, 3)), "andamio1"]:
        for d in ("fin", "prev"):
            p = os.path.join(R, "ciudad", d, e if e != "andamio1" else "andamio")
            if os.path.exists(p + ".png"):
                j = json.load(open(p + ".json"))
                k = FINAL / j["px"]
                im = Image.open(p + ".png").convert("RGBA")
                if k != 1:
                    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
                tot += guarda(im, "ciudad/" + e, 84)
                pz["ciudad"][e] = dict(x=round(j["x"] * k), y=round(j["y"] * k), w=im.width, h=im.height, f=[[round(q[0] * k), round(q[1] * k), round(q[2] * k), q[3]] for q in j.get("fuego", [])])
                break
    from ciudad import CAMINOS, LUGAR, a_px, altura

    def via(L):
        out = []
        for (x0, y0), (x1, y1) in zip(L, L[1:]):
            n = max(2, int(np.hypot(x1 - x0, y1 - y0) / 1.2))
            t = np.linspace(0, 1, n, endpoint=False)
            out += list(zip(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
        P = np.array(out + [L[-1]], float)
        z = altura(P[:, 0], P[:, 1])[0]
        return [[round(float(c)) for c in a_px(x, y, h, FINAL)] for (x, y), h in zip(P, z)]
    pz["via"] = [via(L) for L in CAMINOS]
    pz["solar"] = {n: [*(round(float(c)) for c in a_px(x, y, z, FINAL)), round(r * FINAL / 60)] for n, (x, y, z, r) in LUGAR.items()}
    # mapa
    for d in ("prev", "fin"):
        q = os.path.join(R, "mapa", d)
        for f in sorted(os.listdir(q)) if os.path.isdir(q) else []:
            if f.endswith(".json"):
                n = f[:-5]
                j = json.load(open(os.path.join(q, f)))
                im = Image.open(os.path.join(q, n + ".png")).convert("RGBA")
                tot += guarda(im, "mapa/" + n, 82)
                pz["mapa"][n] = j
    # campos
    for d in ("prev", "fin"):
        q = os.path.join(R, "campo", d)
        for f in sorted(os.listdir(q)) if os.path.isdir(q) else []:
            if f.endswith(".png"):
                im = Image.open(os.path.join(q, f)).convert("RGB")
                if im.width < 1600:
                    im = im.resize((1280, round(1280 * im.height / im.width)), Image.LANCZOS)
                tot += guarda(im, "campo/" + f[:-4], 76)
                if f[:-4] not in pz["campo"]:
                    pz["campo"].append(f[:-4])
    # tropas
    for u, (_, m, px, zc, *_r) in U.items():
        p = os.path.join(R, "sprites", u + ".png")
        if os.path.exists(p):
            tot += guarda(Image.open(p).convert("RGBA"), "uni/" + u, 84)
            pz["uni"][u] = dict(m=m, c=px, z=zc)
    # dragones
    q = os.path.join(R, "juego")
    for f in sorted(os.listdir(q)) if os.path.isdir(q) else []:
        if f.endswith("_vuelo.webp"):
            im = Image.open(os.path.join(q, f)).convert("RGBA")
            tot += guarda(aclara(im), "dra/" + f[:-5], 82)
            j = json.load(open(os.path.join(q, f[:-5] + ".json")))
            pz["dra"].setdefault(f.split("_")[0], {})["vuelo"] = j["ancho"]
        elif f.endswith(".webp"):
            n, k = f[:-5].split("_")
            im = Image.open(os.path.join(q, f))
            if k == "nido":
                # recorte justo: el juego solo necesita saber dónde pisa
                im = aclara(im.convert("RGBA"), 1.25, 0.9)
                bx = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
                pz["dra"].setdefault(n, {})["nido"] = [bx[2] - bx[0], bx[3] - bx[1]]
                im = im.crop(bx)
            tot += guarda(im, "dra/" + f[:-5], 84)
            pz["dra"].setdefault(n, {}).setdefault(k, 1)
    for d, k in (("retr/prev", "ret"), ("retr/fin", "ret"), ("ico/fin", "ico"), ("anexos", "anexos")):
        q = os.path.join(R, d)
        for f in sorted(os.listdir(q)) if os.path.isdir(q) else []:
            if f.endswith((".webp", ".png")):
                n = f.rsplit(".", 1)[0]
                tot += guarda(Image.open(os.path.join(q, f)), k + "/" + n, 84)
                if n not in pz[k]:
                    pz[k].append(n)
    # personajes: el retrato, y su cara en redondo para listas, charla y mapa
    q = os.path.join(R, "guardas", "fin")
    for f in sorted(os.listdir(q)) if os.path.isdir(q) else []:
        n = f.rsplit(".", 1)[0]
        im = Image.open(os.path.join(q, f)).convert("RGB")
        tot += guarda(im, "guarda/" + n, 80) + guarda(redondo(im), "cara/" + n, 86)
        for k in ("guarda", "cara"):
            pz.setdefault(k, [])
            if n not in pz[k]:
                pz[k].append(n)
    json.dump(pz, open(lista, "w"), ensure_ascii=False, separators=(",", ":"))
    print("total", tot // 1024, "KB", {k: len(v) for k, v in pz.items()})


if __name__ == "__main__":
    main(sys.argv[1])
