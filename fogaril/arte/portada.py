"""Portada, imagen para compartir e iconos, armados con las piezas ya publicadas en public/arte.
Uso: python3 arte/portada.py   (necesita Pillow y numpy; no usa Blender ni ningún generador de imágenes)."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent / "public"
ARTE = RAIZ / "arte"
azar = np.random.default_rng(11)


def ruido(w, h, celda, capas=5):
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for i in range(capas):
        c = max(2, celda / 2**i)
        g = azar.random((int(h / c) + 3, int(w / (c * 2.2)) + 3), np.float32)
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        out += np.asarray(im, np.float32) / 255 * amp
        tot += amp
        amp *= 0.52
    return out / tot


def suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def niebla(im, y0, y1, color, fuerza, celda):
    w, h = im.size
    n = ruido(w, h, celda)
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    a = suave(n, 0.34, 0.72) * suave(y, y0, y1) * fuerza
    capa = Image.new("RGB", im.size, color)
    im.paste(capa, (0, 0), Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)))


def resplandor(im, cx, cy, r, color, fuerza):
    w, h = im.size
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.exp(-(((x - cx) / r) ** 2 + ((y - cy) / (r * 0.8)) ** 2)) * fuerza
    base = np.asarray(im, np.float32) / 255
    c = np.array(color, np.float32) / 255
    out = 1 - (1 - base) * (1 - d[..., None] * c)
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def pon(im, pieza, ancho, cx, abajo, luz=1.0, tinte=None, desenfoque=0):
    p = Image.open(ARTE / pieza).convert("RGBA")
    p = p.crop(p.getbbox())
    p = p.resize((ancho, round(p.height * ancho / p.width)), Image.LANCZOS)
    a = p.getchannel("A")
    c = ImageEnhance.Brightness(p.convert("RGB")).enhance(luz)
    if tinte:
        c = Image.blend(c, ImageChops.multiply(c, Image.new("RGB", c.size, tinte)), 0.7)
    if desenfoque:
        c, a = c.filter(ImageFilter.GaussianBlur(desenfoque)), a.filter(ImageFilter.GaussianBlur(desenfoque))
    im.paste(c, (round(cx - p.width / 2), round(abajo - p.height)), a)


def pavesas(im, n, cx, cy, rx, ry):
    capa = Image.new("RGB", im.size)
    d = ImageDraw.Draw(capa)
    for _ in range(n):
        x, y = azar.normal(cx, rx), azar.normal(cy, ry)
        r = abs(azar.normal(0, 1.5)) + 0.7
        k = azar.uniform(0.35, 1)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(int(255 * k), int(150 * k), int(60 * k)))
    borrosa = capa.filter(ImageFilter.GaussianBlur(5))
    return ImageChops.screen(ImageChops.screen(im, borrosa), capa)


def escena(w, h, cx, suelo, ancho):
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    arriba, medio, bajo = (np.array(c, np.float32) for c in ((25, 18, 32), (78, 52, 72), (30, 22, 38)))
    cielo = np.where(y < 0.5, arriba + (medio - arriba) * (y / 0.5), medio + (bajo - medio) * ((y - 0.5) / 0.5))
    im = Image.fromarray(np.broadcast_to(cielo, (h, w, 3)).astype(np.uint8))
    niebla(im, 0, 0.4, (122, 92, 112), 0.5, w / 5)
    im = resplandor(im, cx - ancho * 0.05, suelo - ancho * 0.5, ancho * 0.75, (255, 118, 48), 0.62)
    for pieza, k, dx, dy, luz in (("mapa/cumbre2.webp", 0.34, -0.86, 0.16, 0.42), ("mapa/cumbre3.webp", 0.3, 0.88, 0.1, 0.4), ("mapa/fogaril1.webp", 0.2, 0.62, -0.02, 0.6)):
        pon(im, pieza, round(ancho * k), cx + ancho * dx, suelo + ancho * dy, luz, (190, 150, 200), 2.2)
    niebla(im, 0.35, 0.8, (108, 84, 112), 0.75, w / 4)
    pon(im, "mapa/cumbre1.webp", round(ancho * 1.35), cx - ancho * 0.02, suelo + ancho * 0.72, 0.5, (200, 150, 170), 0.8)
    pon(im, "dra/brasa3_alta.webp", ancho, cx, suelo + ancho * 0.03, 1.12)
    niebla(im, 0.62, 1.0, (60, 45, 70), 0.95, w / 3)
    im = pavesas(im, 130, cx, suelo - ancho * 0.35, ancho * 0.6, ancho * 0.4)
    v = np.asarray(im, np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v *= (1 - 0.5 * np.clip(((xx / w - 0.5) ** 2 + (yy / h - 0.45) ** 2) * 1.6, 0, 1))[..., None]
    return Image.fromarray(np.clip(v, 0, 255).astype(np.uint8))


def icono(n):
    k = 4
    im = Image.new("RGB", (n * k, n * k), (27, 21, 32))
    r = Image.open(ARTE / "dra/brasa3_retrato.webp").convert("RGB")
    s = r.width
    r = r.crop((round(s * 0.3), round(s * 0.12), round(s * 0.98), round(s * 0.8))).resize(im.size, Image.LANCZOS)
    im.paste(ImageEnhance.Contrast(ImageEnhance.Brightness(r).enhance(1.25)).enhance(1.08))
    return im.resize((n, n), Image.LANCZOS)


if __name__ == "__main__":
    escena(1600, 1000, 940, 690, 780).save(ARTE / "portada.jpg", quality=84, optimize=True, progressive=True)
    escena(900, 1500, 470, 800, 860).save(ARTE / "portada-movil.jpg", quality=82, optimize=True, progressive=True)
    for n in (180, 192, 512):
        icono(n).save(RAIZ / f"icono-{n}.png", optimize=True)
    print({p.name: p.stat().st_size for p in (*ARTE.glob("portada*.jpg"), *RAIZ.glob("icono-*.png"))})
