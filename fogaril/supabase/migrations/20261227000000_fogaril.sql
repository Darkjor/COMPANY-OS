-- Fogaril: un solo almacén de documentos, en un esquema privado que la API pública de Supabase no expone.
-- Solo el servidor del juego (función "fogaril") lo lee y lo escribe.
create schema if not exists fogaril;
revoke all on schema fogaril from public;

create table if not exists fogaril.docs (
  k text not null,                 -- tipo: cty ciudad, mar marcha, sit sitio, pst guarnición, rep informe, cha charla…
  id text not null,
  w text not null default '',      -- mundo
  a text not null default '',
  b text not null default '',
  n bigint not null default 0,     -- fecha o poder: sirve para ordenar y para saber qué ya venció
  d jsonb not null,
  primary key (k, id)
);
create index if not exists docs_mundo on fogaril.docs (k, w, n);
create index if not exists docs_a on fogaril.docs (k, a, n);
create index if not exists docs_b on fogaril.docs (k, b, n);
alter table fogaril.docs enable row level security;
