# Deploy - Cloudflare Worker + Supabase

## Dependencias externas

- projeto Supabase numa regiao escolhida pelo utilizador;
- conta Cloudflare com Workers e Hyperdrive;
- chave OpenAI com credito e limite de gasto;
- repositorio remoto para CI/deploy automatico, se desejado.

Nunca colocar passwords, connection strings ou chaves no Git ou no chat.

Para desenvolvimento local, o frontend le `apps/web/.env.local` e o Worker le `apps/api/.dev.vars`. Os ficheiros `.example` mostram apenas os nomes esperados.

## Supabase

1. Criar projeto e guardar o Project URL e publishable key.
2. Aplicar `data/migrations/0001_supabase_initial.sql` no SQL Editor.
3. Aplicar `data/migrations/0002_worker_access.sql` uma vez no SQL Editor. Cria `nutriflow_app` sem login, concede apenas as operacoes necessarias e restringe cada transacao ao utilizador validado pelo Worker. Nao altera dados existentes nem reabre a Data API.
4. Provisionar separadamente uma password exclusiva para `nutriflow_app` e ativar o login por um canal seguro. Nunca colar a password no SQL Editor, num argumento do terminal ou no chat. Nao usar `postgres` como credencial do Worker ou Hyperdrive.
   Em Windows, com a CA do Supabase ja registada na Cloudflare, executar `apps/api/scripts/provision-hyperdrive.ps1` no PowerShell 7 local. A entrada oculta usa a password administrativa unicamente para ativar a role e auditar a persistencia com dados descartaveis; a credencial do Hyperdrive e gerada aleatoriamente, em memoria. O script para se ja existir uma configuracao com esse nome.
5. Ativar email/password em Auth e configurar Site URL/redirect URLs com o dominio do NutriFlow.
6. Confirmar que `anon` e `authenticated` nao conseguem aceder diretamente as tabelas de negocio.

Para a versão com múltiplas fontes nutricionais, aplicar `0003_nutrition_sources.sql`, `0004_portfir_source.sql` e `0005_refresh_draft_candidates.sql` pela ordem indicada antes de publicar o Worker. São alterações aditivas. A última migração permite atualizar dados de candidatos do próprio rascunho. Os catálogos INSA e USDA fazem parte da compilação e dispensam chaves. O Open Food Facts usa o `User-Agent` identificado da aplicação.

### Confirmação do registo em produção

- Em **Authentication → URL Configuration**, usar `https://nutriflow.davi-furtado-df.workers.dev` como **Site URL** e adicionar `https://nutriflow.davi-furtado-df.workers.dev/auth/confirm` em **Redirect URLs**. O registo e o reenvio indicam `/auth/confirm` na origem do frontend.
- Manter **Confirm Email** ativo e o modelo **Confirm signup** padrão. Num browser sem sessão, criar uma conta com uma caixa de correio de teste acessível. Abrir a ligação da mensagem recebida e confirmar que leva ao domínio público e abre a configuração dos objetivos. Terminar sessão e verificar o login com a password original.
- Com um registo pendente, usar **Reenviar email de confirmação** e abrir a ligação da mensagem mais recente. Num browser sem sessão, voltar a abrir um link já usado e verificar que aparece a recuperação. Se um link anterior abrir `localhost`, aceder diretamente à página de confirmação em produção. Se o email já tiver sido confirmado, iniciar sessão com a password original.
- O [SMTP padrão do Supabase](https://supabase.com/docs/guides/auth/auth-smtp) está sujeito a restrições de destinatários e volume. Desde 3 de junho de 2026, projetos Free novos com esse SMTP também [não podem editar modelos](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier). Se a entrega externa ficar bloqueada ou se os filtros continuarem a consumir links, avaliar SMTP próprio gratuito. Aí é possível manter **Confirm Email** e enviar um código com um link estático, conforme a [documentação do Supabase](https://supabase.com/docs/guides/auth/auth-email-templates#email-prefetching).

## Cloudflare

URL do MVP: https://nutriflow.davi-furtado-df.workers.dev.

1. Criar `nutriflow-postgres` no Hyperdrive com o endpoint direto do Supabase (porta 5432, TLS, role `nutriflow_app`), sem cache de consultas. O cache deve permanecer desativado: as politicas RLS dependem do contexto da transacao e o historico deve refletir as escritas imediatamente. Nao contratar um add-on IPv4 sem aprovacao.
   Origem configurada neste projeto: Session pooler gratuito (porta 5432), porque o Hyperdrive rejeitou a origem direta com o codigo 2015. Confirmar o host em Connect → Direct → Session pooler; para reproduzir usar `provision-hyperdrive.ps1 -SessionPooler`. A configuracao ativa valida o hostname e a CA, liga como `nutriflow_app.<project-ref>` e tem cache desativada.
2. Adicionar a referencia `HYPERDRIVE` ao Worker usando o ID da configuracao, nao a string de ligacao. A validacao da configuracao no Hyperdrive nao substitui os testes de acesso reais atraves do Worker.
3. Usar um Worker exclusivo `nutriflow` com endereco proprio em `workers.dev`; confirmar primeiro que o nome esta livre. Nao alterar rotas, DNS, Pages ou dominios da Alencarina.
4. Configurar `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` na compilacao do frontend; manter `VITE_API_BASE_URL` vazio em producao para usar a API na mesma origem. No Worker definir `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_ORIGIN`, `OPENAI_MODEL` e `OFF_USER_AGENT`.
5. Preparar `OPENAI_API_KEY` como segredo exclusivo do Worker (Windows: `apps/api/scripts/install-openai-secret.ps1` no PowerShell 7; entrada oculta). Usar um projeto API separado com saldo e limite rigido baixo; modelo por defeito `gpt-5.6-luna`. O Worker nao chama a OpenAI sem o limitador de interpretacoes.
6. Informar o utilizador antes de publicar; executar verificacoes e dry-run primeiro. Apos o deploy aprovado, confirmar que `APP_ORIGIN` e os redirects Supabase coincidem com a URL final.

Publicacao local autenticada: `pnpm build`, `node apps/api/scripts/deploy-nutriflow.mjs --dry-run` e depois `node apps/api/scripts/deploy-nutriflow.mjs`. O script usa apenas a rota workers.dev e injeta a configuracao publica de Auth sem copiar segredos do ambiente local.

Para verificar o Hyperdrive real antes de publicar, usar uma sessao remota temporaria (`wrangler dev --remote`), sem rotas publicas e sem chamar fornecedores pagos. `wrangler dev` local com o URL direto do PostgreSQL nao prova que o Hyperdrive funciona.
Para desenvolvimento exclusivamente local, o binding precisa de um URL local fornecido pela variavel `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` no ambiente do processo; nunca o colocar em `wrangler.jsonc`.

## Smoke test externo

- health check responde sem depender de OpenAI/OFF;
- registo/login/logout;
- onboarding e objetivo ativo;
- descricao -> revisao -> confirmacao;
- dashboard e historico atualizados;
- correcao altera totais;
- utilizador B nao acede a recursos de A;
- viewport 390x844 e desktop;
- logs nao contem tokens, chaves ou texto integral da refeicao.

## Rollback

Cloudflare permite reverter o deploy do Worker. Alteracoes de base usam novas migracoes forward; nao editar o schema de producao manualmente. Fazer backup/export antes de migracoes destrutivas.

