-- Permite ficheiros maiores no bucket (ex.: manuais em PDF carregados pelo script de seed).
-- O painel continua limitado a 4 MB por upload (limite do body das funções da Vercel).
update storage.buckets set file_size_limit = 26214400 where id = 'site-media'; -- 25 MB
