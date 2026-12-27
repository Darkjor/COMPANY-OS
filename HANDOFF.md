# Handoff — 2026-12-12

Para la sesión de Claude que retome este repo desde fuera de la máquina del dueño.

## Qué hay

- Qué es e instalación: [README.md](README.md). Producto: [PRODUCT.md](PRODUCT.md). Diseño técnico: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- `src/` (core + servidor Hono), `web/` (dashboard React), `hats/` (agentes), `tests/`.
- Node 24+. Verificar: `npm run typecheck` y `npm test` (189 pruebas pasando al subir).
- Último cambio: en `npm run spawn`, solo `dev-frontend` y `dev-backend` llevan el plugin Ponytail (`src/core/spawn.ts`).

Herramientas, skills y reglas globales: [docs/ENTORNO.md](docs/ENTORNO.md).

## Otras ramas sin unir a `main`

- `research/agent-map`: investigación sobre el agent map de Anthropic.
- `claude/amazing-edison-2wgmmj`: imagen para LinkedIn con datos de demostración.

## Qué NO está en el repo (no lo tienes)

El vault `COMPANY OS` (memoria y entregables), la base local `data/` y la configuración de `~/.claude`.
Este repo es público: no agregues nombres de clientes, datos personales ni claves.

## Cómo regresar el trabajo

Sube a una rama `claude/<tema>` (no a `main`), actualiza este archivo con qué cambiaste y qué probaste.
En la máquina del dueño se revisa y se une con `git fetch` + `git merge origin/claude/<tema>`.

## Rama `hats/skills-compartidos` (PR #1, borrador)

- Qué cambió: el texto repetido de los HATs (presupuesto, dónde guardar) pasó a dos skills,
  `skills/presupuesto-agente` y `skills/vault-convenciones`, que cada HAT precarga con `skills:` en su
  frontmatter. `npm run hats` ahora también instala esos skills en `~/.claude/skills` y avisa si un HAT
  pide uno que no existe. Los 10 HATs del repo se reescribieron con los mismos topes.
- Ya trae `main` (Ponytail solo en devs, este handoff y `docs/ENTORNO.md`) unido, sin conflictos.
- Qué se probó en la nube (Node 22): `npm run typecheck` pasa; pruebas de hats, skills, spawn y caps,
  24 de 24. Falta correr `npm test` completo con Node 24 en la máquina del dueño.
- `ceo-mentor` vive en el vault pero no en `hats/` del repo, así que no se reescribió.
- Para traerlo: `git fetch` + `git merge origin/hats/skills-compartidos`; luego respaldar
  `_empresa/hats/`, copiar encima los `hats/` del repo y correr `npm run hats`.
- Decisión 12 dic: los HATs de desarrollo siguen cargando CLAUDE.md (sin `omitClaudeMd`), porque ese campo también les quitaría el CLAUDE.md de cada proyecto.

**12 dic, máquina del dueño:** rama unida a `main` con `npm test` completo en Node 24 (194 de 194).
Corregido al unir: `claude --agent` no precarga `skills:` (los subagentes sí), así que `npm run spawn`
pasa el texto de los skills con `--append-system-prompt`.

## Rama `claude/modest-clarke-2l5jxe` (juego Fogaril, en proceso)

- Qué es: juego de estrategia multijugador para el navegador, en `fogaril/`. No toca nada de `src/`, `web/` ni `hats/`.
- Qué hay: el motor de batalla y los datos (`fogaril/src/core`) y las herramientas para esculpir y pintar el arte
  (`fogaril/arte`, en Python con Blender como módulo, `bpy` 4.5.9 y Python 3.11). El juego ya está completo
  y aquí está junto con lo que se hizo en `claude/fogaril-juego`. Lo que sigue está en `fogaril/HANDOFF.md`.
- Qué se probó: `npm run revisa` dentro de `fogaril/` pasa (tipos, función al día y pruebas), y las pantallas se revisaron en Chromium en tamaño de teléfono y de computadora.
- Decisión del dueño: el arte se hace aquí, no con un generador de imágenes. Los dragones son el centro del juego.
