-- ============================================================================
-- Portfolio CMS: schema inicial
--
-- Modelo de segurança
--   * O site público só pode LER `site_content` (RLS + GRANT SELECT).
--   * Tudo o resto (escrita, histórico, sessões, rate limit) só é acessível
--     pelo role `service_role`, que existe apenas no servidor (API na Vercel).
--   * O browser nunca recebe a service key.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Conteúdo do site (documento único, validado com Zod na API)
-- ---------------------------------------------------------------------------
create table public.site_content (
  id          smallint    primary key default 1 check (id = 1),
  content     jsonb       not null check (jsonb_typeof(content) = 'object'),
  revision    integer     not null default 1 check (revision >= 1),
  updated_at  timestamptz not null default now(),
  updated_by  text
);

comment on table public.site_content is
  'Linha única (id = 1) com todo o conteúdo editável do portfolio.';

-- ---------------------------------------------------------------------------
-- Histórico de versões (para restaurar)
-- ---------------------------------------------------------------------------
create table public.site_content_history (
  id        bigint      generated always as identity primary key,
  revision  integer     not null,
  content   jsonb       not null,
  saved_at  timestamptz not null default now(),
  saved_by  text
);

create index site_content_history_revision_idx
  on public.site_content_history (revision desc);

-- ---------------------------------------------------------------------------
-- Segurança do admin: versão de sessão (permite revogar todas as sessões)
-- ---------------------------------------------------------------------------
create table public.admin_security (
  id               smallint primary key default 1 check (id = 1),
  session_version  integer  not null default 1
);

insert into public.admin_security (id, session_version) values (1, 1);

-- ---------------------------------------------------------------------------
-- Proteção contra força bruta no login
-- ---------------------------------------------------------------------------
create table public.login_attempts (
  key              text        primary key,
  failures         integer     not null default 0,
  window_started   timestamptz not null default now(),
  locked_until     timestamptz
);

-- ---------------------------------------------------------------------------
-- RLS: ligado em TODAS as tabelas; sem políticas = ninguém (exceto service_role)
-- ---------------------------------------------------------------------------
alter table public.site_content         enable row level security;
alter table public.site_content_history enable row level security;
alter table public.admin_security       enable row level security;
alter table public.login_attempts       enable row level security;

revoke all on public.site_content         from anon, authenticated;
revoke all on public.site_content_history from anon, authenticated;
revoke all on public.admin_security       from anon, authenticated;
revoke all on public.login_attempts       from anon, authenticated;

grant select on public.site_content to anon, authenticated;

create policy "Qualquer pessoa pode ler o conteudo publico"
  on public.site_content
  for select
  to anon, authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Guardar conteúdo de forma atómica, com controlo de concorrência otimista
-- ---------------------------------------------------------------------------
create function public.save_site_content(
  p_expected_revision integer,
  p_content           jsonb,
  p_user              text
)
returns table (revision integer, updated_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_current  public.site_content%rowtype;
  v_new_rev  integer;
begin
  select * into v_current from public.site_content where id = 1 for update;

  if not found then
    if p_expected_revision <> 0 then
      raise exception 'revision_conflict' using errcode = 'PT409';
    end if;

    insert into public.site_content (id, content, revision, updated_by)
    values (1, p_content, 1, p_user)
    returning public.site_content.revision, public.site_content.updated_at
    into revision, updated_at;
    return next;
    return;
  end if;

  if v_current.revision <> p_expected_revision then
    raise exception 'revision_conflict' using errcode = 'PT409';
  end if;

  insert into public.site_content_history (revision, content, saved_by)
  values (v_current.revision, v_current.content, v_current.updated_by);

  -- mantém apenas as 30 versões mais recentes
  delete from public.site_content_history
  where id in (
    select h.id from public.site_content_history h
    order by h.id desc
    offset 30
  );

  v_new_rev := v_current.revision + 1;

  update public.site_content
     set content = p_content,
         revision = v_new_rev,
         updated_at = now(),
         updated_by = p_user
   where id = 1
  returning public.site_content.revision, public.site_content.updated_at
  into revision, updated_at;

  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rate limit do login (atómico)
-- ---------------------------------------------------------------------------

-- Devolve até quando a chave está bloqueada (ou null se não está).
create function public.login_lock_status(p_key text)
returns timestamptz
language sql
security invoker
set search_path = ''
as $$
  select la.locked_until
    from public.login_attempts la
   where la.key = p_key
     and la.locked_until is not null
     and la.locked_until > now();
$$;

-- Regista uma falha; bloqueia quando atinge p_max falhas dentro da janela.
create function public.login_register_failure(
  p_key    text,
  p_max    integer,
  p_window interval,
  p_lock   interval
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.login_attempts%rowtype;
begin
  insert into public.login_attempts as la (key, failures, window_started)
  values (p_key, 1, now())
  on conflict (key) do update
    set failures = case
          when la.window_started < now() - p_window then 1
          else la.failures + 1
        end,
        window_started = case
          when la.window_started < now() - p_window then now()
          else la.window_started
        end
  returning * into v_row;

  if v_row.failures >= p_max then
    update public.login_attempts
       set locked_until = now() + p_lock
     where key = p_key
    returning locked_until into v_row.locked_until;
  end if;

  return v_row.locked_until;
end;
$$;

create function public.login_clear_failures(p_key text)
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.login_attempts where key = p_key;
$$;

-- Revoga todas as sessões de admin existentes.
create function public.bump_admin_session_version()
returns integer
language sql
security invoker
set search_path = ''
as $$
  update public.admin_security
     set session_version = session_version + 1
   where id = 1
  returning session_version;
$$;

-- Funções só executáveis pelo servidor
revoke execute on function public.save_site_content(integer, jsonb, text)           from public, anon, authenticated;
revoke execute on function public.login_lock_status(text)                           from public, anon, authenticated;
revoke execute on function public.login_register_failure(text, integer, interval, interval) from public, anon, authenticated;
revoke execute on function public.login_clear_failures(text)                        from public, anon, authenticated;
revoke execute on function public.bump_admin_session_version()                      from public, anon, authenticated;

grant execute on function public.save_site_content(integer, jsonb, text)           to service_role;
grant execute on function public.login_lock_status(text)                           to service_role;
grant execute on function public.login_register_failure(text, integer, interval, interval) to service_role;
grant execute on function public.login_clear_failures(text)                        to service_role;
grant execute on function public.bump_admin_session_version()                      to service_role;

grant select, insert, update, delete on public.site_content         to service_role;
grant select, insert, update, delete on public.site_content_history to service_role;
grant select, insert, update, delete on public.admin_security       to service_role;
grant select, insert, update, delete on public.login_attempts       to service_role;
grant usage, select on all sequences in schema public               to service_role;

-- ---------------------------------------------------------------------------
-- Storage: bucket público só de leitura (uploads só via service_role)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-media',
  'site-media',
  true,
  4194304, -- 4 MB (limite de body das funções serverless da Vercel é 4,5 MB)
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
