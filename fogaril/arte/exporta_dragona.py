"""Saca las imágenes de una variante de la dragona para el juego.

python exporta_dragona.py linaje etapa carpeta_salida carpeta_temporal [retrato nido alta vuelo]
"""
import json
import os
import sys

import numpy as np
from PIL import Image

import dragona as D
from escena import Escena, limpia
from fondo import compon
from foto import camara, cielo, luz, reset, shoot

LUZ_FONDO = dict(brasa=(168, 62, 22), basalto=(120, 92, 58), tormenta=(74, 78, 168), cria=(150, 96, 50), nacar=(46, 128, 112))
LUMBRE = {1: 0.0, 2: 0.7, 3: 1.8, 4: 3.6, 5: 3.0}
ABRE = {1: 5.0, 2: 9.0}
LADO = {1: 0.35, 2: 0.87, 3: 1.31, 4: 1.62, 5: 1.72}  # corre la cámara para que las alas queden centradas en «alta»
ANCHO_VUELO = {1: 9.6, 2: 15.2, 3: 17.8, 4: 20.0, 5: 21.5}


def luces(f, az, r=16, k=1.0, frio=(0.55, 0.72, 1.0), contra=30, sube=50):
    limpia()
    luz(f, az - 60, sube, r, r * .3, 30 * k, (1.0, 0.88, 0.74))
    luz(f, az + 155, 34, r, r * .35, contra * k, (1.0, 0.66, 0.40))
    luz(f, az + 110, 20, r, r * .3, 9 * k, frio)
    luz(f, az + 20, 10, r, r * .5, 3 * k, (0.8, 0.75, 0.95))
    cielo((0.012, 0.010, 0.014), (0.10, 0.085, 0.10), (0.14, 0.15, 0.20), 0.8)


def patas(t):
    return {k + s: t[k] for k in "dt" for s in "+-"}


def main(lin, et, sal, tmp, que):
    os.makedirs(sal, exist_ok=True)
    os.makedirs(tmp, exist_ok=True)
    sc = reset()
    sc.cycles.max_bounces = 4
    sc.view_settings.look = "AgX - Punchy"
    sc.view_settings.exposure = 0.3
    rota = 0.9 if lin == "nacar" else 0.0
    nom = f"{lin}{et}"
    png = os.path.join(tmp, nom + ".png")
    fino = "retrato" in que or "alta" in que
    if que != ["vuelo"]:
        e = Escena(lin, et, 0.009 if fino else 0.012, 0.022 if fino else 0.030, cache=tmp, lumbre=LUMBRE[et], rota=rota, abre=ABRE.get(et, 13.0))
    if "retrato" in que:
        e.posa(D.Postura(D.erguida(20), etapa=et), D.alas_alto())
        k = D.ETAPAS[et]["grueso"][0]
        c = e.a_mundo((0, -0.30, 0.05))
        luces(c, -34, 14)
        camara(c + np.array([-0.30, 0.3, -0.24]) * k, -34, 1, 3.05 * k, 75, (800, 800), nitido=e.a_mundo((0.1, -0.5, 0.1)), f=1.4)
        shoot(png, (800, 800), 40)
        compon(png, os.path.join(sal, nom + "_retrato.webp"), luz=LUZ_FONDO[lin], calidad=84)
    if "nido" in que:
        e.posa(D.Postura(D.echada(-26), patas(D.PATAS_ECHADA), etapa=et, alto=-1.12 * D.ETAPAS[et]["pata"]), D.alas_plegadas())
        an = {1: 7.0, 2: 9.0, 3: 9.6, 4: 10.6, 5: 11}[et]
        c = (0.3, 2.2, -2.1)
        luces(c, -46)
        camara(c, -46, 26, an, 70, (720, 720))
        shoot(png, (720, 720), 32)
        guarda(png, os.path.join(sal, nom + "_nido.webp"))
    if "alta" in que:
        e.posa(D.Postura(D.erguida(16), etapa=et), D.alas_alto())
        an = {1: 7.6, 2: 11.4, 3: 13.0, 4: 14.4, 5: 15}[et]
        c = np.array([0, 2.4, 0.0 if et > 1 else -1.4])
        luces(c, -36)
        a = np.radians(-36)
        camara(c - np.array([np.cos(a), np.sin(a), 0]) * LADO[et], -36, 5, an, 60, (960, 960))
        shoot(png, (960, 960), 32)
        guarda(png, os.path.join(sal, nom + "_alta.webp"))
    if "vuelo" in que:
        # a 320 px basta una piel más gruesa; se posa una vez por cuadro y se retrata desde los tres lados
        if fino or any(x in que for x in ("nido", "alta")):
            sc = reset()
            sc.cycles.max_bounces = 4
            sc.view_settings.look = "AgX - Punchy"
            sc.view_settings.exposure = 0.3
        e = Escena(lin, et, 0.017, 0.042, cache=tmp, lumbre=LUMBRE[et], rota=rota, abre=ABRE.get(et, 13.0))
        S = 320
        hoja = Image.new("RGBA", (S * 8, S * 3))
        f = (0, 2.6, 0)
        for i in range(8):
            al, y, on = D.aleteo(i / 8)
            e.posa(D.Postura(D.volando(0, 0, on, 7 * np.sin(2 * np.pi * i / 8)), patas(D.PATAS_VUELO), etapa=et, alto=y + 2), al)
            for j, az in enumerate((180, -90, 0)):
                luces(f, az, k=0.75, contra=14, sube=58)
                camara(f, az, 44, ANCHO_VUELO[et], 85, (S, S))
                shoot(png, (S, S), 14)
                hoja.paste(Image.open(png).convert("RGBA"), (i * S, j * S))
        hoja.save(os.path.join(sal, nom + "_vuelo.webp"), quality=82, method=6)
        json.dump(dict(celda=S, cuadros=8, filas=["N", "E", "S"], ancho=ANCHO_VUELO[et]), open(os.path.join(sal, nom + "_vuelo.json"), "w"))
    print(nom, "listo", que)


def guarda(png, sal, q=84):
    Image.open(png).convert("RGBA").save(sal, quality=q, method=6)


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5:] or ["retrato", "nido", "alta", "vuelo"])
