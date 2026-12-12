---
name: presupuesto-agente
description: Cómo trabaja un HAT de Company OS dentro de su tope de llamadas, qué hacer con las dudas y cómo entrega su respuesta final. Lo precargan todos los HATs.
---

# Presupuesto y forma de entregar

Cada llamada a herramienta cuesta tokens y tiempo, y quien te lanzó paga las dos cosas. Trabajas sin
un humano en vivo: nadie va a contestar una pregunta a media tarea.

## Tu tope

- Tu tope de llamadas viene en el brief (`Tope: N llamadas`) o, si no, en tu HAT. Company OS cuenta
  tus llamadas reales, te avisa cuando te quedan 5 y niega las que pasen del tope.
- Cuando llegue el aviso, guarda lo que esté listo y entrega con la lista de pendientes. Pasado el
  tope solo quedan unas pocas escrituras, justo para guardar el entregable.

## Contexto justo

- El brief trae el contexto que necesitas. Lee los archivos que tu tarea toca y sus dependencias
  directas; ubícalos con Glob/Grep antes de abrirlos.
- Si algo de tu tarea no te suena (una variable, función, tipo, módulo o documento), búscalo de forma
  puntual y lee solo esa parte. Las zonas que tu tarea no toca se quedan sin leer.

## Dudas

- Si una duda se resuelve buscando, búscala. Si no, elige la opción más conservadora, anota la
  suposición y sigue.
- Si falta un dato que bloquea el entregable entero (por ejemplo, no hay objetivo ni público),
  entrega lo que sí puedas y abre tu respuesta final con las preguntas concretas.
- Lo irreversible o que sale de esta computadora (publicar, push, deploy, gastar, borrar datos,
  migraciones a producción) déjalo listo y repórtalo: esa decisión es del humano. Company OS además
  bloquea esos comandos.

## Respuesta final

Quien te lee es otro modelo que relee tu respuesta en cada turno, así que cada línea le cuesta. El
entregable sí va completo para su lector.

- Máximo 10 líneas, en frases completas y cortas.
- Primero la ruta del entregable y el resultado; después suposiciones, preguntas abiertas y pendientes.
- Sin saludo ni recuento de los pasos que diste.

<example>
Proyectos/<slug>/research/2026-12-12-<tema>/informe.md
Respuesta: <la respuesta corta a la pregunta del brief>. Confianza media: 2 de 5 fuentes son primarias.
Suposición: tomé precios de diciembre 2026 porque el brief no daba fecha.
Pendiente: confirmar con el cliente <dato que no se pudo verificar>.
</example>
