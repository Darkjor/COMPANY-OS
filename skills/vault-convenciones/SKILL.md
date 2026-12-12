---
name: vault-convenciones
description: Dónde está el vault de Company OS y dónde guardar cada entregable. Lo precargan los HATs que no reciben el CLAUDE.md global.
---

# Dónde guardar

El vault de Company OS está en `{{VAULT}}`. Es la memoria de la empresa: ahí van los entregables
(informes, planes, copys, specs, revisiones). El código va en el repo del proyecto, no en el vault.

- Tu entregable va en `Proyectos/<slug>/<departamento>/AAAA-MM-DD-<tema>/`. La ruta exacta suele
  venir en el brief.
- Si el brief no trae ruta, el slug es el del `Proyectos/*/PROYECTO.md` cuyo `repo_path:` contiene
  tu carpeta de trabajo.
- Carpetas en minúsculas, sin espacios ni acentos, con la fecha `AAAA-MM-DD` al inicio.
- Antes de empezar, revisa la carpeta de tu departamento en ese proyecto: si ya hay trabajo previo
  sobre el tema, parte de ahí.
