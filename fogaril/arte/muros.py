"""Los muros de la batalla: de frente (h), por dentro (a) y a lo largo (v), enteros y derribados (_r).
Se arman en unidades de campo (el soldado mide ~1.7) y se dibujan con los rayos de rayos.py.

Uso: python3 arte/muros.py [h a v h_r a_r v_r] [--prueba]"""
import json
import sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
import rayos as R
from rayos import F, azar, caja, fbm, suave, une

E = 0.25  # una unidad de campo en la escena de rayos
K = 1.3 * E  # los soldados se dibujan más grandes que su sitio; el muro crece con ellos
ALTO = 2.7


def rep(x, c):
    i = np.round(x / c)
    return x - i * c, i


def torres(p, fuera):
    """Torreones cuadrados cada diez unidades y dos más juntos que abrazan la puerta."""
    ax = np.abs(p[:, 0])
    x = np.where(ax < 5.6, ax - 2.75, np.mod(ax - 9.4 + 3.6, 7.2) - 3.6)
    h = np.where(ax < 5.6, 4.3, 3.7)
    y = p[:, 1] - 0.25 * fuera
    ancho = np.where(ax < 5.6, 1.12, 1.3)
    talud = 0.12 * np.clip(1.4 - p[:, 2], 0, 1.4)
    q = np.maximum(np.abs(x) - ancho - talud, np.abs(y) - 1.3 - talud)
    cuerpo = np.maximum(q, p[:, 2] - h) * 0.92
    corona = np.maximum(np.maximum(np.abs(x) - ancho - 0.2, np.abs(y) - 1.5), np.abs(p[:, 2] - h - 0.28) - 0.34)
    # piso hundido y almenas de la corona
    hueco = np.maximum(np.maximum(np.abs(x) - ancho + 0.2, np.abs(y) - 1.1), h + 0.1 - p[:, 2])
    u, _ = rep(x, 0.95)
    v, _ = rep(y, 0.95)
    borde = np.maximum(np.maximum(np.abs(x) - ancho - 0.2, np.abs(y) - 1.5), -np.maximum(np.abs(x) - ancho + 0.14, np.abs(y) - 1.16))
    merlon = np.maximum(np.maximum(borde, np.maximum(np.abs(u) - 0.29, np.abs(v) - 0.29)), np.abs(p[:, 2] - h - 0.8) - 0.36)
    return np.minimum(cuerpo, np.minimum(np.maximum(corona, -hueco), merlon)), ((np.maximum(np.abs(x) - ancho, np.abs(y) - 1.1) < 0) & (p[:, 2] > h - 0.2) & (p[:, 2] < h + 0.2)) | (np.abs(p[:, 2] - h - 1.16) < 0.09) | (np.abs(p[:, 2] - h - 0.62) < 0.07)


def lienzo(p, fuera):
    y = p[:, 1] * fuera  # positivo hacia el enemigo
    talud = 0.16 * np.clip(1.2 - p[:, 2], 0, 1.2)
    cuerpo = np.maximum(np.abs(y) - 0.92 - talud, p[:, 2] - ALTO)
    pretil = np.maximum(np.abs(y - 0.8) - 0.24, np.abs(p[:, 2] - ALTO - 0.16) - 0.3)
    u, _ = rep(p[:, 0], 1.18)
    alm = np.maximum(np.maximum(np.abs(u) - 0.36, np.abs(y - 0.8) - 0.24), np.abs(p[:, 2] - ALTO - 0.66) - 0.42)
    return np.minimum(cuerpo, np.minimum(pretil, alm))


def piedras(p, piso, m=0.034):
    """Juntas de los sillares: hondura y número de cada piedra, siguiendo la hilada. En los pisos, losas."""
    v = np.where(piso, p[:, 1] + 0.2, p[:, 2])
    fila = np.floor(v / 0.46)
    z = v / 0.46 - fila
    s = np.where(piso, p[:, 0], p[:, 0] + p[:, 1])
    w = s / 0.86 + 0.5 * (np.mod(fila, 2)) + 0.24 * azar(fila + 20, fila * 0 + 3)
    j = np.floor(w)
    x = w - j
    b = np.minimum(np.minimum(z, 1 - z) * 0.46, np.minimum(x, 1 - x) * 0.86)
    return suave(0, m * 2.2, b), azar(fila + 7, j, 5)


def cerca_de(p, fuera):
    t, arriba = torres(p, fuera)
    piso = arriba | ((np.abs(p[:, 1] + 0.18 * fuera) < 0.76) & (p[:, 2] > ALTO - 0.1) & (np.abs(p[:, 2] - ALTO) < 0.3)) | (np.abs(p[:, 2] - ALTO - 1.08) < 0.09)
    return np.minimum(lienzo(p, fuera), t), piso


def puerta(p):
    arco = np.maximum(np.where(p[:, 2] < 1.7, np.abs(p[:, 0]) - 1.35, np.hypot(p[:, 0], p[:, 2] - 1.7) - 1.35), np.abs(p[:, 1]) - 1.6)
    return arco


def entero(fuera):
    def campo(pe):
        p = pe / K
        cer, piso = cerca_de(p, fuera)
        d = cer.copy()
        k = cer < 0.5
        if k.any():
            q = p[k]
            h, _ = piedras(q, piso[k])
            a = puerta(q)
            d[k] = np.maximum(cer[k] - 0.05 * h - 0.04 * fbm(q * 1.7, 3) + 0.05, -a)
        hoja = np.maximum(np.maximum(np.abs(p[:, 0]) - 1.5, np.abs(p[:, 1]) - 0.16), p[:, 2] - 3.2)
        t, _ = rep(p[:, 0], 0.42)
        hoja = hoja + 0.05 * suave(0.06, 0.0, 0.21 - np.abs(t))
        fierro = np.maximum(np.maximum(np.abs(p[:, 0]) - 1.45, np.abs(np.abs(p[:, 2] - 1.35) - 0.72) - 0.1), np.abs(p[:, 1]) - 0.24)
        d, m = une([(np.maximum(d, -p[:, 2]), 0), (hoja, 1), (fierro, 2)])
        d = np.maximum(d, -p[:, 2])
        return d * K * 0.8, m
    return campo


def caido(fuera):
    def campo(pe):
        p = pe / K
        x = p[:, 0]
        raya = np.stack([x * 0.42, 0 * x + 3.3, 0 * x + 1.7], 1)
        corte = 0.25 + 2.5 * suave(0.5, 0.74, fbm(raya, 3)) + 0.7 * (fbm(p * np.array([1.6, 1.6, 0.0], F) + 5, 3) - 0.5)
        # junto a la puerta y en el centro ya no queda nada en pie
        corte = corte * suave(1.0, 4.2, np.abs(x)) + 0.05
        cer, piso = cerca_de(p, fuera)
        h, _ = piedras(p, piso)
        muro = np.maximum(cer - 0.05 * h + 0.05, (p[:, 2] - corte) * 0.7) - 0.05 * fbm(p * 2.2, 3)
        # cascajo: bloques girados en una rejilla movida, más juntos al pie del muro
        d = np.full(len(p), 9.0, F)
        n = np.zeros(len(p), F)
        c = 1.05
        g = np.floor(p[:, :2] / c)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                i, j = g[:, 0] + dx, g[:, 1] + dy
                a = azar(i, j, 21)
                cy = (j + 0.2 + 0.6 * azar(i, j, 23)) * c
                falta = suave(1.4, 3.1, np.abs(cy)) * 1.1
                r = (0.13 + 0.36 * a * a) * np.where(azar(i, j, 24) > falta, 1, 0)
                q = np.stack([x - (i + 0.2 + 0.6 * azar(i, j, 22)) * c, p[:, 1] - cy, p[:, 2] - r * 0.55 - 0.34 * np.clip(1 - np.abs(cy) / 1.5, 0, 1) * azar(i, j, 26)], 1)
                w = azar(i, j, 25) * 6.3
                co, se = np.cos(w), np.sin(w)
                q = np.stack([co * q[:, 0] + se * q[:, 1], -se * q[:, 0] + co * q[:, 1], q[:, 2] + 0.35 * q[:, 0] * (a - 0.5)], 1)
                e = np.where(r > 0, np.max(np.abs(q) - np.stack([r * 1.25, r * 0.85, r * 0.75], 1), 1), 9)
                k = e < d
                d, n = np.where(k, e, d), np.where(k, a, n)
        d = d - 0.05 * fbm(p * 3 + 4, 3)
        # vigas de la puerta
        v = R.gira(p - np.array([0.5, 0.2, 0.34], F), 0.7, 0.0, 0.12)
        w = R.gira(p - np.array([-0.9, -0.5, 0.3], F), -0.35, 0.0, -0.1)
        viga = np.minimum(caja(v, (1.5, 0.17, 0.15), 0.03), caja(w, (1.3, 0.2, 0.13), 0.03))
        d, m = une([(muro, 0), (d, 3), (viga, 1)])
        d = np.maximum(d, -p[:, 2])
        return d * K * 0.62, m
    return campo


def piel(derribado, fuera):
    def f(pe, n, m):
        p = pe / K
        h, k = piedras(p, cerca_de(p, fuera)[1])
        g = fbm(p * 1.3, 4)
        arr = np.clip(n[:, 2], 0, 1)
        base = np.array([0.215, 0.2, 0.2])
        c = base * (0.55 + 0.5 * k)[:, None] * (0.5 + 1.0 * g)[:, None]
        c = np.where((m == 3)[:, None], base * (0.45 + 1.1 * fbm(p * 2 + 3))[:, None] * 0.7, c * (0.5 + 0.5 * h)[:, None])
        # losas pisadas arriba, musgo y escurrimientos abajo
        c = c + (np.array([0.23, 0.21, 0.2]) * (0.5 + 0.8 * g)[:, None] * (0.6 + 0.4 * h)[:, None] - c) * (0.6 * suave(0.6, 0.95, arr))[:, None]
        musgo = suave(0.55, 0.72, fbm(p * 0.9 + 11)) * suave(1.7, 0.1, p[:, 2]) * 0.6
        c = c + (np.array([0.1, 0.125, 0.045]) - c) * musgo[:, None]
        if derribado:
            tizne = suave(0.42, 0.66, fbm(p * 0.7 + 30)) * 0.75
            c = c * (1 - tizne)[:, None] + np.array([0.02, 0.016, 0.018]) * tizne[:, None]
        mad = np.array([0.19, 0.095, 0.045]) * (0.5 + 1.0 * fbm(p * np.array([5, 5, 0.8], F)))[:, None]
        if derribado:
            mad = mad * 0.55
        c = np.where((m == 1)[:, None], mad, c)
        c = np.where((m == 2)[:, None], np.array([0.07, 0.07, 0.085]), c)
        luz = 0 * c
        if derribado:
            b = suave(0.6, 0.75, fbm(p * 1.9 + 50)) * suave(0.7, 0.1, p[:, 2]) * np.where(m != 0, 1, 0.3)
            luz = np.array([1.0, 0.25, 0.04]) * (b * 0.7)[:, None]
        return c, luz, np.where(m == 2, 0.35, 0.8), np.where(m == 2, 0.9, 0.12)
    return f


def largo(campo):
    """El mismo muro, corriendo hacia el fondo: para la pantalla ancha. El enemigo queda a la derecha."""
    return lambda p: campo(np.stack([-p[:, 1], p[:, 0], p[:, 2]], 1))


def piel_larga(f):
    return lambda p, n, m: f(np.stack([-p[:, 1], p[:, 0], p[:, 2]], 1), np.stack([-n[:, 1], n[:, 0], n[:, 2]], 1), m)


# en el campo es de día: contraluz suave y cielo un poco más presente
R.LUCES = [((-0.62, -0.55, 0.8), (1.0, 0.88, 0.74), 1.35, True), ((0.5, 0.85, 0.55), (0.9, 0.72, 0.62), 0.45, False), ((0.9, -0.5, 0.3), (0.5, 0.56, 0.8), 0.32, False)]
INC = 51.3
W, H = 44.0, 13.0  # unidades de campo que cubre la imagen acostada
WV, HV = 9.0, 36.0
C = (0, 0, 0)
for s, hecho in (("", entero), ("_r", caido)):
    # h: nos da la cara (las almenas miran hacia nosotros); a: lo vemos por dentro
    R.ESCENAS["muro_h" + s] = (hecho(-1), piel(bool(s), -1), H / 2 * E, INC, C, 0)
    R.ESCENAS["muro_a" + s] = (hecho(1), piel(bool(s), 1), H / 2 * E, INC, C, 0)
    R.ESCENAS["muro_v" + s] = (largo(hecho(1)), piel_larga(piel(bool(s), 1)), HV / 2 * E, INC, C, 0)
    for v in "hav":
        R.MARCO[f"muro_{v}{s}"] = (9, 2.2, 16, 0.0)


def dibuja(n, ppu, sobra, pool):
    a, b = (WV, HV) if "_v" in n else (W, H)
    w, h = int(a * ppu * sobra), int(b * ppu * sobra)
    paso = max(6, h // 32)
    img = np.zeros((h, w, 4), F)
    for y0, f in pool.imap_unordered(R.franja, [(n, w, h, y, min(h, y + paso)) for y in range(0, h, paso)]):
        img[y0 : y0 + len(f)] = f
    c, al = R.tono(img[..., :3] * 1.45), img[..., 3:]
    pre = np.concatenate([c * al, al], 2).reshape(h // sobra, sobra, w // sobra, sobra, 4).mean((1, 3))
    pre[..., :3] /= np.maximum(pre[..., 3:], 1e-4)
    return Image.fromarray((np.clip(pre, 0, 1) * 255).astype(np.uint8), "RGBA")


if __name__ == "__main__":
    prueba = "--prueba" in sys.argv
    todos = [n for n in R.ESCENAS if n.startswith("muro_")]
    pide = [f"muro_{a}" for a in sys.argv[1:] if f"muro_{a}" in todos] or todos
    piezas = R.RAIZ / "src/client/piezas.json"
    with Pool(4) as pool:
        for n in pide:
            im = dibuja(n, *((20, 1) if prueba else (26, 2)), pool)
            if prueba:
                im.save(f"/tmp/prueba-{n}.png")
                continue
            d = R.RAIZ / "public/arte/anexos"
            d.mkdir(parents=True, exist_ok=True)
            im.save(d / f"{n}.webp", quality=84, method=6)
            j = json.loads(piezas.read_text())
            if n not in j["anexos"]:
                j["anexos"].append(n)
                piezas.write_text(json.dumps(j, ensure_ascii=False, separators=(",", ":")))
            print(n, im.size, (d / f"{n}.webp").stat().st_size)
