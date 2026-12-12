# Con qué se cuenta en la máquina del dueño (2026-12-12)

Inventario para otra sesión de Claude. **Esto está instalado en la máquina del dueño, no viene con el repo:**
si trabajas en la nube no lo tienes; pide que lo que lo necesite se haga allá.

## HATs (subagentes; definiciones en [hats/](../hats/))

copywriter, dev-frontend, dev-backend, qa-tester, disenador-ui, estratega-seo, especialista-ads,
investigador, revisor-calidad, director-proyecto, ceo-mentor.

## Plugins

superpowers, ponytail, skill-creator, vercel-plugin, floorplan, y de awesome-gamedev-agent-skills:
router, web-engines, disciplines, genres.

## Skills propias

agent-browser, banner-design, brand, design, design-system, high-end-visual-design, impeccable,
reverse-engineer-anything, slides, taste-skill, ui-styling, ui-ux-pro-max.

## MCP

- Usuario: tiktok-ads, rea, pixellab.
- Repo ([.mcp.json](../.mcp.json)): vercel, supabase, github, exa.
- Conectores de claude.ai: Gmail, Calendar, Drive, Docs, Sheets, Slides, Supabase, Vercel, Meta Ads, Supermetrics.

Tener un conector no autoriza a gastar, publicar, desplegar ni borrar: eso lo aprueba el dueño.

## Reglas globales (copia del CLAUDE.md del usuario, sin rutas ni recordatorios personales)

## Company OS — vault de la empresa

La memoria y los entregables de la empresa viven en el vault `~\COMPANY OS`
(convenciones completas en `_empresa/convenciones.md`).

**Dónde vive el código:** todos los repos en `~\Projects` (fuera de OneDrive, al lado
del vault). Worktrees de git en `Projects\_worktrees\`; lo viejo o reemplazado en `Projects\_archivo\`.
Nunca crees proyectos en OneDrive ni en el Escritorio.

- **Ubicar el proyecto:** busca en `Proyectos/*/PROYECTO.md` el que tenga un `repo_path:` que
  contenga tu carpeta de trabajo actual. Si no existe, créalo copiando
  `_empresa/plantillas/PROYECTO.md` a `Proyectos/<slug>/PROYECTO.md` (slug en minúsculas, sin
  espacios ni acentos) y llena `nombre:` y `repo_path:`.
- **Dónde va cada entregable que NO es código** (copys, briefs, campañas, investigación,
  propuestas, specs de diseño, decisiones de alto nivel): en
  `Proyectos/<slug>/<departamento>/AAAA-MM-DD-nombre/`, con departamento = `direccion`,
  `desarrollo`, `diseno`, `marketing` o `research`. Ej.:
  `Proyectos/<slug>/marketing/2026-09-30-carrusel-semanal/copys.md`.
- **El código nunca va al vault:** sigue en su repo (y su `.ai/` si existe). En
  `desarrollo/` solo van notas técnicas y decisiones que deban sobrevivir a la sesión.
- Antes de crear un entregable, revisa si ya existe uno en esa carpeta y actualízalo en vez de
  duplicarlo. Al terminar, di en tu respuesta la ruta exacta donde quedó.

### Delegar a agentes (reglas de Company OS)

- **Todo agente o sesión que lances lleva un HAT** de `_empresa/hats/` (copywriter, dev-frontend,
  dev-backend, qa-tester, disenador-ui, estratega-seo, especialista-ads, investigador,
  revisor-calidad, director-proyecto, ceo-mentor). Con la herramienta Agent: `subagent_type` = el HAT, nunca
  `general-purpose` para trabajo de un departamento. Sesiones aparte: `npm run spawn -- <hat> <brief.md>`
  en el repo COMPANY-OS (hace cumplir estas reglas).
- **Contexto justo, no exploración:** quien delega ya tiene el contexto y escribe un brief corto
  con `_empresa/plantillas/brief.md` (objetivo, contexto mínimo, tarea, por dónde empezar, fuera de
  alcance, presupuesto, entregable con ruta). El agente no lee el repo ni el vault completos: si
  algo que su tarea toca no le suena, lo busca puntualmente y lee solo esa parte.
- **Autonomía:** los agentes no se detienen a preguntar; ante una duda que no resuelven buscando,
  eligen lo más conservador, anotan la suposición y siguen. Solo paran ante algo irreversible o
  una decisión de negocio. Los HATs de desarrollo trabajan como senior (consola sin pedir
  permiso); lo irreversible (push, deploy, publicar, migraciones a producción, `rm -rf`) queda
  bloqueado y lo hace el humano.
- **Modelos:** Opus para dirección (planear, revisar, juzgar); Sonnet para el trabajo de los
  departamentos. **Haiku está vetado para investigación y revisión** (en el experimento del
  2026-10-01 inventó datos y fue rechazado 12/30 contra 29/30 de Sonnet).
- No uses un agente intermedio solo para delegar: lanza el HAT directamente.
- **Ponytail** (plugin, YAGNI/código mínimo) va solo en Dirección y en `dev-frontend`/`dev-backend`:
  subagentes vía `PONYTAIL_SUBAGENT_MATCHER` en `~/.claude/settings.json`; sesiones de `npm run spawn`
  vía `PONYTAIL_HATS` en `src/core/spawn.ts`. Para sumar otro HAT, agrégalo en ambos lugares.
- **Antes de lanzar, cruza las `tools:` del HAT con lo que pide el brief.** Los HATs de lectura
  (investigador, revisor, SEO, ads, copy) no tienen consola ni navegador: si hay que navegar sitios
  reales (portales, PROFECO, flujos con JS), esa parte va a `qa-tester` con `agent-browser`.
- Todo entregable que se use para decidir pasa por `revisor-calidad` antes de presentarse.
- Al cerrar un plan o una investigación estratégica, después del revisor, `ceo-mentor` (contexto
  nuevo, solo objetivo + entregables) evalúa si se puede implementar; Dirección aplica sus ajustes.

### Ahorro de tokens (Dirección)

- **Prompt del Agent empieza con `Tope: N llamadas.`**: Company OS cuenta las llamadas reales de
  cada subagente y niega las que pasen el tope (sin esa línea usa el tope del HAT).
- Pide a los HATs respuesta final telegráfica (≤10 líneas): todo lo que devuelven se relee en
  cada turno de Dirección. El detalle va al archivo del entregable, no al chat.
- No leas tú entregables largos ni transcripts: delega o usa Grep por rango.
- **Un agente por tarea, tope del brief ≤ tope del HAT (dev 60).** "Fase 1 completa" = varios
  briefs en secuencia. Antes de lanzar un Agent, revisa el número de `Tope:` contra el HAT.
- **Imágenes cuestan en cada turno siguiente:** máx. 2 por agente, <100 KB; capturas de
  verificación en QA. Specs/copys grandes: pasa rangos o secciones, nunca el archivo entero.
- Antes de armar un brief, confirma qué incluye el proyecto (¿backend/DB?); no copies la base de
  otro sitio entera "por si acaso".
- Al cerrar un plan, deja el estado en el vault y abre sesión nueva (`/clear`) en vez de seguir
  la misma: el contexto fijo (~60k en VS Code) se relee en cada turno.
