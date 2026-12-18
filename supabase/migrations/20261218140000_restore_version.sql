-- Restaurar uma versão torna-a a versão ATUAL (sem criar uma nova) e elimina as mais recentes.
-- Para que um separador antigo nunca possa sobrescrever em silêncio conteúdo diferente, o contador
-- de versões nunca recua: "top_revision" guarda o maior número já usado.

alter table public.site_content add column if not exists top_revision integer;
update public.site_content set top_revision = revision where top_revision is null;
alter table public.site_content alter column top_revision set not null;
alter table public.site_content alter column top_revision set default 1;

create or replace function public.save_site_content(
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

    insert into public.site_content (id, content, revision, top_revision, updated_by)
    values (1, p_content, 1, 1, p_user)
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

  v_new_rev := v_current.top_revision + 1;

  update public.site_content
     set content = p_content,
         revision = v_new_rev,
         top_revision = v_new_rev,
         updated_at = now(),
         updated_by = p_user
   where id = 1
  returning public.site_content.revision, public.site_content.updated_at
  into revision, updated_at;

  return next;
end;
$$;

create or replace function public.restore_site_content(
  p_history_id        bigint,
  p_expected_revision integer
)
returns table (revision integer, updated_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_current public.site_content%rowtype;
  v_target  public.site_content_history%rowtype;
begin
  select * into v_current from public.site_content where id = 1 for update;
  if not found or v_current.revision <> p_expected_revision then
    raise exception 'revision_conflict' using errcode = 'PT409';
  end if;

  select * into v_target from public.site_content_history where id = p_history_id;
  if not found then
    raise exception 'version_not_found' using errcode = 'PT404';
  end if;

  -- a versão escolhida passa a atual; ela e todas as mais recentes saem do histórico
  delete from public.site_content_history where id >= v_target.id;

  update public.site_content
     set content = v_target.content,
         revision = v_target.revision,
         updated_at = now(),
         updated_by = v_target.saved_by
   where id = 1
  returning public.site_content.revision, public.site_content.updated_at
  into revision, updated_at;

  return next;
end;
$$;

revoke execute on function public.restore_site_content(bigint, integer) from public, anon, authenticated;
grant execute on function public.restore_site_content(bigint, integer) to service_role;
