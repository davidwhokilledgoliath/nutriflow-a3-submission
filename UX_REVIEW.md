# Revisao UX/UI e comparacao com A1

Data: 16 de novembro de 2026.

## Fontes e metodo

- mockups A1 nas paginas 7-11 de `references/Assignment 1 - Product Specification.pdf`;
- implementacao local revista visualmente em 1440x900 e 390x844;
- criterios: hierarquia, contraste, espacamento, consistencia, acessibilidade, estados e comportamento mobile.

## Correspondencia com os mockups A1

| Fluxo | Elementos preservados | Ajustes da implementacao |
|---|---|---|
| Landing/auth | verde escuro + branco, proposta conversacional, CTA claro, painel dividido no login | hero mais editorial e exemplo da revisao mais visivel |
| Onboarding | escolha wellness/fitness, metas editaveis e um unico percurso partilhado | inclui todos os macros e fuso horario para consistencia do dashboard |
| Dashboard | calorias/macros, refeicoes do dia, CTA de registo e acesso a historico/objetivos | navegacao superior no desktop em vez da sidebar do mockup; navegacao inferior no mobile |
| Registo | texto natural, explicacao do que acontece e revisao posterior | campo amplo em vez de bolhas de chat; reduz complexidade sem perder o valor P0 |
| Revisao | candidatos selecionaveis, fonte, quantidades, nutrientes e confirmacao explicita | todos os itens aparecem numa lista editavel; fallback manual e incerteza ficam explicitos |
| Historico/correcao | lista de refeicoes, detalhe editavel e recalculo | correcao por formulario estruturado em vez de chat, para reduzir ambiguidade e risco no MVP |

## Resultado da primeira revisao visual

- landing e registo sem overflow horizontal observado em 390x844;
- CTA principal mantem contraste e area tatil adequada;
- hierarquia desktop clara, com conteudo principal dentro de largura maxima consistente;
- labels explicitas em autenticacao, objetivos e refeicoes;
- foco visivel global e suporte a `prefers-reduced-motion`;
- estados de loading, vazio e erro implementados nos fluxos principais;
- links externos de fonte abrem separadamente e identificam Open Food Facts;
- confirmacao permanece visivel no fundo durante a revisao/correcao.

## Pontos a verificar no ambiente real

- executar axe e navegacao completa por teclado em todos os ecras autenticados;
- rever textos longos de produtos OFF, muitos candidatos e refeicoes com 10+ itens;
- capturar dashboard, registo, revisao, historico e correcao em desktop e mobile;
- confirmar contraste com ferramenta automatizada e zoom a 200%;
- verificar latencia/loading com chamadas OpenAI/OFF reais;
- comparar novamente com os mockups depois de existirem dados realistas.

## Decisao de design

As diferencas face ao A1 sao deliberadas e preservam o comportamento P0. A navegacao superior ocupa menos espaco num MVP com tres destinos e adapta-se a uma barra inferior no mobile. O registo usa uma caixa conversacional unica e a correcao usa campos estruturados: o utilizador continua a falar naturalmente na entrada, mas dados persistentes sao sempre revistos de forma explicita antes de gravar.

