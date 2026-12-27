"""Fondos pintados con código: humo, luz y pavesas para poner detrás de los retratos."""
import numpy as np
from PIL import Image, ImageFilter

from fino import fbm

F = np.float32


def humo(w, h, abajo=(10, 9, 13), arriba=(30, 27, 38), luz=(150, 62, 26), foco=(0.28, 0.62), fuerza=0.75, seed=0):
    """Penumbra con humo y un resplandor cálido. Devuelve un arreglo float de 0 a 255."""
    y, x = np.mgrid[0:h // 2, 0:w // 2].astype(F)
    u, v = x / (w / 2), y / (h / 2)
    P = np.column_stack([u.ravel() * w / h, v.ravel(), np.full(u.size, seed * 1.7, F)]).astype(F)
    n = fbm(P + 0.35 * np.column_stack([fbm(P, 1.6, seed + 4, 3)] * 3), 2.1, seed, 5).reshape(u.shape)
    n = np.clip(0.5 + 1.25 * n, 0, 1)
    d = np.sqrt(((u - foco[0]) * w / h) ** 2 + ((v - foco[1]) * 1.15) ** 2)
    g = np.exp(-(d / 0.52) ** 2) * fuerza * (0.35 + 0.95 * n)
    b = np.array(abajo, F) + (np.array(arriba, F) - np.array(abajo, F)) * (np.clip(0.75 - v * 0.6, 0, 1) * (0.35 + 0.9 * n))[..., None]
    im = b + np.array(luz, F) * g[..., None]
    im = Image.fromarray(np.clip(im + np.random.default_rng(seed).normal(size=im.shape) * 1.2, 0, 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(im, F)


def pavesas(im, n=70, seed=1, color=(255, 138, 48), zona=(0, 0, 1, 1), tam=1.0):
    """Chispas flotando, unas nítidas y otras desenfocadas."""
    h, w = im.shape[:2]
    rng = np.random.default_rng(seed)
    capa = np.zeros((h, w, 3), F)
    for _ in range(n):
        x, y = w * rng.uniform(zona[0], zona[2]), h * rng.uniform(zona[1], zona[3])
        r = tam * w / 1000 * (rng.uniform(0.7, 2.0) if rng.random() < 0.8 else rng.uniform(4, 10))
        a = rng.uniform(0.35, 1.0) * min(1, (2.2 / r) ** 1.2)
        x0, x1, y0, y1 = int(max(0, x - r * 5)), int(min(w, x + r * 5)), int(max(0, y - r * 5)), int(min(h, y + r * 5))
        if x1 <= x0 or y1 <= y0:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(F)
        an = rng.uniform(-0.6, 0.6)
        e = 1 + rng.uniform(0, 1.4)
        q = ((xx - x) * np.cos(an) + (yy - y) * np.sin(an)) ** 2 + (((yy - y) * np.cos(an) - (xx - x) * np.sin(an)) / e) ** 2
        capa[y0:y1, x0:x1] += (np.exp(-q / (r * r)) * 1.0 + 0.22 * np.exp(-q / (r * r * 7)))[..., None] * a * np.array(color, F)
    return 255 - (255 - im) * (1 - np.clip(capa, 0, 255) / 255)


def compon(figura, salida, bruma=0.0, chispas=(60, 26), seed=0, brillo=0.10, calidad=93, **kw):
    """Pone la figura (RGBA) sobre humo, con pavesas detrás y delante."""
    fig = Image.open(figura).convert("RGBA") if isinstance(figura, str) else figura
    w, h = fig.size
    col = np.array(kw.get("luz", (150, 62, 26)), F)
    col = tuple(col / col.max() * 255 * 0.72 + 255 * 0.28)
    im = pavesas(humo(w, h, seed=seed, **kw), chispas[0], seed + 1, col)
    f = np.asarray(fig, F)
    a = f[..., 3:] / 255
    im = im * (1 - a) + f[..., :3] * a
    if bruma:
        m = np.linspace(0, 1, h)[:, None, None] ** 3 * bruma
        im = im * (1 - m) + humo(w, h, seed=seed + 5, **kw) * m
    im = pavesas(im, chispas[1], seed + 2, col, tam=1.5)
    if brillo:
        g = Image.fromarray(np.clip((im - 150) * 1.6, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(w / 45))
        im = 255 - (255 - im) * (1 - np.asarray(g, F) / 255 * brillo * 3)
    yy, xx = np.mgrid[0:h, 0:w].astype(F)
    v = 1 - 0.34 * np.clip(((xx / w - 0.5) ** 2 + (yy / h - 0.5) ** 2) * 2.1, 0, 1)
    Image.fromarray(np.clip(im * v[..., None], 0, 255).astype(np.uint8)).save(salida, quality=calidad)
