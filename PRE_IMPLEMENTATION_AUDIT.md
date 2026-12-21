# Auditoria de pre-implementacao - NutriFlow A2

Data da auditoria: 16 de novembro de 2026.

## Resultado executivo

O pacote de pre-implementacao e substancial e cobre o enunciado do A2, mas **nao existe ainda aplicacao, scaffold, dependencias, migracoes, configuracao cloud, testes executaveis, capturas ou PDF final**. A pasta tambem **nao e atualmente um repositorio Git**, logo ainda nao existe historico verificavel de agentic coding.

O gate de `AGENTS.md` continua ativo. A implementacao so pode comecar depois de aprovacao explicita dos artefactos e das decisoes pendentes abaixo.

## Enunciado confirmado

O PDF original tem uma pagina e exige:

- ecras e fluxos nucleares realmente funcionais;
- dados persistidos e lidos de uma base de dados;
- tabelas implementadas com atributos, PKs e FKs;
- testes automatizados e verificacao manual de todos os ecras;
- arquitetura, estrutura, SPEC, regras do agente e testes visiveis no repositorio;
- revisao de UX/UI e comparacao com os mockups do A1;
- URL funcional e publicamente acessivel;
- PDF com tabelas e screenshots;
- demonstracao ao vivo de cinco minutos.

O PDF original indica 15 de novembro. O utilizador comunicou adiamento para 23 de novembro de 2026; confirmar no Moodle. A nova janela da demonstracao tambem precisa de confirmacao porque a impressa no PDF era 16-20 de novembro.

## Inventario real

Existem: `SPEC.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `data/schema.sql`, `DECISIONS.md`, `TEST_PLAN.md`, `TRACEABILITY.md`, `AGENTS.md`, `A2_REQUIREMENTS.md`, `README.md` e os PDFs A1/A2.

Nao existem: codigo frontend/backend, `package.json`, lockfile, migracoes versionadas, fixtures, testes executaveis, CI, configuracao Cloudflare/Supabase, `.env.example`, repositorio Git, URL publicada, screenshots ou PDF de submissao.

## Cobertura e qualidade

- `SPEC.md` define quatro fluxos verticais coerentes: objetivos, interpretacao, revisao/confirmacao e correcao.
- O modelo separa rascunhos do diario, preserva snapshots nutricionais, usa transacoes e deriva totais; estas escolhas suportam os criterios centrais.
- O plano de testes cobre ownership negativo, idempotencia, rollback, concorrencia, fuso horario, responsividade e integracoes com fixtures.
- A rastreabilidade liga A1/A2 a modulos, tabelas e testes.
- O escopo exclui corretamente Firecrawl, voz, fotografia, micronutrientes e funcionalidades secundarias.

## Conflitos e decisoes bloqueantes

1. **Runtime/backend:** a arquitetura atual propoe Fastify/Node e containers; o pedido atual fixa Cloudflare Workers/Pages.
2. **Autenticacao:** o schema atual implementa passwords e sessoes proprias; a opcao recomendada para Supabase/Workers e Supabase Auth. As duas nao devem coexistir sem razao.
3. **Persistencia:** Workers pode aceder ao PostgreSQL Supabase por Hyperdrive, mas isto requer configuracao Cloudflare e credenciais de base. As queries privadas continuam obrigadas a filtrar `user_id`; RLS deve ser desenhado como defesa adicional, nao presumido.
4. **Evidencia Git:** sem repositorio Git nao ha prova temporal dos artefactos pre-codigo.
5. **A1 visual:** os mockups estao no PDF A1, mas ainda nao foram convertidos numa especificacao visual detalhada nem comparados com ecras reais.

## Arquitetura recomendada para aprovacao

- um Cloudflare Worker de mesma origem para assets React/Vite e API;
- Hono em vez de Fastify para handlers Web-standard no runtime Workers;
- Supabase Auth por email/password;
- PostgreSQL Supabase, acedido no backend por Hyperdrive e Drizzle/SQL;
- RLS e filtros `user_id` nas queries privadas;
- OpenAI Responses API com Structured Outputs no backend;
- OFF chamado no backend com fixtures deterministas em CI;
- segredos em Cloudflare Secrets, nunca no browser ou repositorio.

## Plano de execucao apos aprovacao

### Fase 0 - fundacao e evidencia

1. Inicializar Git e registar o pacote pre-implementacao como primeiro commit.
2. Ajustar arquitetura, modelo de identidade, schema e testes a Cloudflare/Supabase.
3. Criar monorepo minimo, configuracao local, `.env.example`, CI e migracao inicial.
4. Validar a migracao numa PostgreSQL vazia e guardar evidencia dos comandos.

### Fase 1 - US01

Implementar autenticacao, perfil, onboarding/objetivos e dashboard vazio. Testar registo/login/logout, objetivo ativo, isolamento e estados UI.

### Fase 2 - US02

Implementar criacao de rascunho, Structured Outputs OpenAI, procura OFF, normalizacao e fallback manual. Validar schemas, timeouts e ausencia de persistencia no diario.

### Fase 3 - US03

Implementar revisao editavel, proveniencia, candidatos, confirmacao transacional/idempotente, historico e dashboard atualizado.

### Fase 4 - US04

Implementar detalhe/correcao transacional com optimistic locking e recalculo derivado.

### Fase 5 - qualidade, deploy e entrega

Executar testes unitarios, componente, integracao e E2E; rever desktop e 390x844; comparar com A1; corrigir acessibilidade; publicar; fazer smoke test externo; produzir capturas, PDF de tabelas/screenshots e guiao de demo de cinco minutos.

## Acoes externas do utilizador

Depois da aprovacao, serao necessarios:

- conta/projeto Supabase e escolha de regiao;
- conta Cloudflare com permissao para Workers, secrets e Hyperdrive;
- chave OpenAI com credito/limites adequados;
- confirmacao da nova data e da janela de demonstracao no Moodle;
- decisao sobre repositorio remoto (por exemplo, GitHub) se a evidencia/CI for publicada.

Credenciais devem ser introduzidas pelo utilizador em secrets locais/cloud. Nao devem ser enviadas no chat nem gravadas em ficheiros versionados.
