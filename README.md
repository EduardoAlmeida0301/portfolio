# Portfolio

Portfolio pessoal com **conteúdo 100% editável** num painel privado (`/admin`). O repositório não contém dados pessoais: traz apenas um perfil fictício de demonstração. O conteúdo real vive na base de dados (Supabase) e nos ficheiros do Storage.

---

## Conteúdo editável (painel de administração)

O site já não é estático: todo o conteúdo (textos, projetos, percurso, contactos, imagens) vive numa base de dados **Supabase** e é editado num painel escondido em `/admin` (sem ligações no site, `noindex`).

**Stack:** React + TypeScript + Vite + Tailwind (frontend) · funções serverless TypeScript em `/api` na Vercel (backend) · PostgreSQL + Auth + Storage no Supabase (base de dados) · Zod (validação partilhada entre frontend e backend) · Vitest + Playwright (testes).

### Como funciona
- O conteúdo é um documento JSON validado (`shared/content.ts`) guardado em `site_content`, com histórico das últimas 30 versões.
- O público lê `/api/content` (cache de CDN de 30 s). O site só aparece quando o conteúdo, as fontes e as imagens da página estiverem carregados. Se a API falhar ou não houver conteúdo guardado, mostra uma página de indisponível: nunca o perfil de demonstração.
- Todas as escritas passam pela API com a chave `service_role` (só no servidor). A base de dados tem RLS: o browser só consegue ler o conteúdo público.
- Login: email + palavra-passe verificados no Supabase Auth; o servidor emite um cookie próprio `HttpOnly`, `SameSite=Strict`, 8 h, revogável. Só o email `ADMIN_EMAIL` entra. Limite de tentativas por IP e por conta.
- Uploads: máx. 4 MB, tipo verificado pelos bytes (JPG/PNG/WebP/GIF/PDF; SVG recusado), nome gerado no servidor.
- Edição concorrente: controlo otimista de versões (avisa em vez de sobrescrever em silêncio).

### Desenvolvimento local
Requer Node 20+ e Docker (para o Supabase local).

```bash
npm install
npm run supabase:start     # Supabase local (Docker)
npm run setup:local        # gera .env.local
npm run admin:create       # cria o utilizador admin (pede a palavra-passe, mín. 12 caracteres)
npm run seed:demo          # (opcional) guarda o perfil de demonstração na base de dados
npm run dev                # http://localhost:5173  ·  painel em /admin
```

### Perfil de demonstração
O repositório traz um perfil **fictício** completo (Alex Moreira: foto, 7 projetos com galerias, percurso, competências, CV e manual em PDF). Nada é real: as imagens e PDFs são gerados por código (`node scripts/generate-demo-assets.mjs` → `public/demo/`). O teu conteúdo real entra pelo painel `/admin` e fica só na base de dados.

### Segurança (resumo)
- **Base de dados fechada:** RLS ligado em todas as tabelas e, a partir da migração `..._lock_down_anon`, a chave pública (`anon`) não lê nem escreve nada. Só o servidor (chave `service_role`, nunca enviada ao browser) acede aos dados; o site lê o conteúdo através de `/api/content`.
- **Sem registos públicos** no Supabase Auth e um único email autorizado (`ADMIN_EMAIL`). Sessões assinadas no servidor, revogáveis, com cookie `HttpOnly` + `SameSite=Strict` (+ `__Host-` em HTTPS).
- **Proteção contra força bruta** por IP e por conta, respostas iguais para qualquer falha de login, e proteção CSRF (Origin + Sec-Fetch-Site) em tudo o que altera dados.
- **Conteúdo validado** no servidor (Zod): ligações só `https:`, `mailto:`, `tel:` ou caminhos do site; nada de `javascript:`/`data:`. O React escapa todo o texto, por isso HTML guardado aparece como texto.
- **Uploads** verificados pelos bytes (SVG recusado), com nome gerado no servidor e limite de 4 MB.
- **Cabeçalhos** (`vercel.json`): CSP sem scripts inline/eval, `frame-ancestors none`, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP. O `/admin` não é indexado. Sem mapas de código no build.
- **Dependências:** `npm run audit:prod` falha se houver vulnerabilidades altas em produção. As que restam (moderadas, em `glob`/`minimatch`) vêm do Tailwind e só correm ao construir o site, nunca no servidor nem no browser.
- Há testes automáticos para tudo isto (`e2e/security.spec.ts`, `tests/integration/*`, `api/*.test.ts`), incluindo ataques diretos ao Supabase com a chave pública.

### Desempenho
O JavaScript inicial da página pública ronda os 130 KB (comprimido): o painel, a página de projeto e o 404 são descarregados só quando precisam, as animações usam só o essencial do `framer-motion`, as bibliotecas grandes ficam em ficheiros próprios com cache longo (`/assets` é `immutable`) e o ecrã de carregamento só sai quando as imagens da página tiverem chegado (no máximo 15 s). `e2e/performance.spec.ts` falha se o orçamento (tamanho, CLS, LCP) for ultrapassado.

### Testes
```bash
npm run test               # unitários + schema + bibliotecas da API
npm run test:integration   # API + RLS contra o Supabase local
npm run test:e2e           # Playwright: build de produção, segurança, desempenho, painel, a11y (axe), mobile
npm run audit:prod         # vulnerabilidades conhecidas nas dependências de produção
npm run typecheck && npm run lint
```
Os testes E2E recusam correr contra qualquer Supabase que não seja local.

### Deploy (Vercel + Supabase cloud)
1. Criar um projeto em supabase.com. Em *Authentication → Providers → Email* **desligar "Allow new users to sign up"**.
2. Aplicar a base de dados: `npx supabase link --project-ref <ref>` e `npx supabase db push` (ou colar `supabase/migrations/*.sql` no SQL Editor).
3. Criar o utilizador admin em *Authentication → Users* (email + palavra-passe forte, "Auto confirm").
4. Na Vercel, definir as variáveis (ver `.env.example`): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET` (≥ 32 caracteres aleatórios) e `ADMIN_EMAIL` (o email do passo 3).
5. Fazer deploy e abrir `https://<o-teu-site>/admin`.

`vercel.json` aplica CSP restritiva, HSTS, `X-Frame-Options: DENY` e `noindex` no `/admin`.

O plano gratuito do Supabase pausa projetos com pouca atividade na base de dados durante 7 dias. Para o evitar, um cron da Vercel (`crons` em `vercel.json`) lê `/api/content` uma vez por dia. Só corre no deploy de produção.
