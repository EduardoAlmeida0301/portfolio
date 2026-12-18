-- Endurecimento: a chave pública (anon) deixa de poder ler QUALQUER tabela.
-- O site só lê o conteúdo através da API (no servidor, com a chave de serviço), por isso
-- não há razão para a base de dados aceitar leituras anónimas. Assim, mesmo que alguém
-- descubra o endereço do Supabase e a chave pública, não consegue ler nada
-- (nem o email do administrador guardado em updated_by).

drop policy if exists "Qualquer pessoa pode ler o conteudo publico" on public.site_content;
revoke all on public.site_content from anon, authenticated;
grant select, insert, update, delete on public.site_content to service_role;

-- Funções novas nunca ficam executáveis por anon/authenticated por omissão.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

revoke execute on function public.restore_site_content(bigint, integer) from public, anon, authenticated;
grant  execute on function public.restore_site_content(bigint, integer) to service_role;

-- O limite de 25 MB só serviu para um carregamento em massa pontual; volta ao limite da API.
update storage.buckets set file_size_limit = 4194304 where id = 'site-media';
