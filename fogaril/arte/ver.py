"""Láminas de revisión. Uso: python ver.py modulo.figura [reposo] [fino]"""
import importlib
import sys
import time
from taller import *
mod, name = sys.argv[1].split(".")
f = getattr(importlib.import_module(mod), name)()
t = time.time()
fino = "fino" in sys.argv
q = [None] if "reposo" in sys.argv else [f.poses.get("retrato")]
sheet(f, q, TMP + f"/{name}.jpg", h=0.011 if fino else 0.0145, size=640 if fino else 400, samples=40 if fino else 8, views=((-30, 8), (62, 6), (165, 10)) if fino else ((-30, 8), (75, 8)))
print(name, round(time.time() - t, 1), "s")
