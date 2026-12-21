# Modelo de dados - NutriFlow MVP

O modelo fisico esta em `data/schema.sql`. Este documento explica as relacoes e as decisoes que nao ficam evidentes apenas no DDL.

## Relacoes

```mermaid
erDiagram
    AUTH_USERS ||--|| USER_PROFILES : has
    AUTH_USERS ||--o{ NUTRITION_GOALS : defines
    AUTH_USERS ||--o{ MEAL_DRAFTS : owns
    MEAL_DRAFTS ||--o{ MEAL_DRAFT_ITEMS : contains
    MEAL_DRAFT_ITEMS ||--o{ MEAL_DRAFT_CANDIDATES : considers
    MEAL_DRAFT_ITEMS o|--o| MEAL_DRAFT_CANDIDATES : selects
    AUTH_USERS ||--o{ MEALS : owns
    MEAL_DRAFTS o|--o| MEALS : confirms_as
    MEALS ||--|{ MEAL_ITEMS : contains
    AUTH_USERS ||--o{ IDEMPOTENCY_KEYS : submits
```

## Entidades e chaves

| Entidade | Chave primaria | Chaves estrangeiras | Papel |
|---|---|---|---|
| `auth.users` (Supabase) | `id` UUID | - | identidade, email/password e sessoes geridos pelo Supabase Auth |
| `user_profiles` | `user_id` | `user_id -> auth.users` | foco, nome e fuso IANA |
| `nutrition_goals` | `id` UUID | `user_id -> auth.users` | objetivos com intervalo de vigencia |
| `meal_drafts` | `id` UUID | `user_id -> auth.users` | interpretacao temporaria, ainda fora do diario |
| `meal_draft_items` | `id` UUID | `draft_id -> meal_drafts`; candidato selecionado composto | alimentos em revisão e estado `nutrition_lookup_status` |
| `meal_draft_candidates` | `id` UUID | `draft_item_id -> meal_draft_items` | candidatos de OFF, PortFIR/INSA e USDA com proveniência e base por 100 g ou 100 ml |
| `meals` | `id` UUID | `user_id -> auth.users`; `(source_draft_id,user_id) -> meal_drafts` | refeicao confirmada |
| `meal_items` | `id` UUID | `meal_id -> meals` | snapshot nutricional confirmado |
| `idempotency_keys` | `(user_id, operation, key)` | `user_id -> auth.users` | deduplicacao de confirmacoes |
| `meal_totals` | view, uma linha por `meal_id` | derivada | agregado sem segunda fonte de verdade |

## Constraints essenciais

- email e unico sem distinguir maiusculas e e guardado normalizado;
- um utilizador tem no maximo um objetivo aberto e intervalos de objetivos nao se sobrepoem;
- cada posicao de item e unica dentro do respetivo rascunho/refeicao;
- o candidato escolhido pertence obrigatoriamente ao proprio item, garantido por FK composta;
- uma refeicao ligada a rascunho pertence ao mesmo utilizador e cada rascunho confirma no maximo uma refeicao;
- quantidades devem ser positivas e nutrientes nao negativos;
- fontes automaticas exigem referencia, URL e, quando confirmadas, instante de consulta;
- versoes sao inteiros positivos para optimistic locking;
- a idempotencia e isolada por utilizador e operacao.

## Decisoes de persistencia

### Rascunho versus diario

`meal_drafts` e tabelas filhas persistem o trabalho de interpretacao/revisao, mas nunca entram nos totais. A confirmacao cria `meals` e `meal_items` numa unica transacao. Esta separacao prova o criterio do A1: uma refeicao so e guardada no diario depois da confirmacao.

### Snapshots nutricionais

`meal_items` preserva o nome, os nutrientes calculados, os valores por 100 g/ml, a fonte, a referência, o URL e o instante da consulta. `source_snapshot` contém os campos necessários para identificar a versão, a base e os valores usados. As correções preservam a proveniência do item quando mantêm a fonte original.

`nutrition_source` inclui `open_food_facts`, `usda_food_data_central`, `portfir_insa` e `manual`. O estado facultativo `meal_draft_items.nutrition_lookup_status` distingue `matched`, `no_match`, `unavailable` e `incomplete`. Um estado nulo identifica rascunhos anteriores às migrações `0003`/`0004` sem diagnóstico guardado. As colunas nutricionais do rascunho continuam nulas quando a base não permite calcular o valor.

### Totais

Calorias e macros diarios sao calculados a partir de `meal_items` confirmados. A aplicacao converte o inicio/fim do dia local do perfil em intervalo UTC e filtra `meals.eaten_at`. Nao ha coluna de total diario mutavel no MVP, evitando drift apos correcoes.

### Datas e fuso

Instantes usam `timestamptz`; a preferencia usa um identificador IANA validado na aplicacao. O objetivo nutricional usa `date`, porque a sua vigencia e definida por dia local, nao por instante global.

### Numeros

Quantidades e nutrientes usam `numeric` para arredondamento previsível. A apresentação do saldo diário subtrai o consumo exibido ao objetivo exibido; os cálculos de progresso e a persistência continuam a usar os valores precisos.

O `source_snapshot` dos candidatos pode registar a distinção entre correspondência direta, alternativa comercial e referência genérica, bem como as medidas documentadas de fatia, unidade e porção. Os valores do diário mantêm a origem, a base por 100 g ou 100 ml e a quantidade resolvida.

### Eliminacao e retencao

As FKs usam cascata a partir de `users` para permitir futura eliminacao integral da conta. Rascunhos expirados, sessoes e chaves de idempotencia precisam de limpeza periodica. O MVP nao oferece ainda UI de eliminacao; antes de producao real deve existir politica de retencao e operacao segura.

## Transacoes obrigatorias

- substituir objetivo ativo: fechar anterior + criar novo;
- confirmar rascunho: validar versao/propriedade + reservar idempotencia + criar refeicao/itens + marcar confirmado;
- corrigir refeicao: verificar versao + atualizar cabecalho + substituir/atualizar itens;
- revogar sessoes em operacoes de seguranca.

## Validacoes fora da base

O PostgreSQL garante integridade estrutural, mas a aplicacao valida tambem: existencia real do fuso IANA, unidades suportadas/conversoes, coerencia do schema OpenAI, limites de payload, propriedade do recurso, transicoes permitidas de `draft_status` e politica de arredondamento.

