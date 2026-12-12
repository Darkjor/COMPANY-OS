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
