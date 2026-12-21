# Requisitos confirmados do Assignment 2 - MVP

Fonte: `references/Assignment 2 - MVP.pdf`, uma pagina, revista por extracao de texto e inspecao visual.

## Informacao administrativa

- trabalho individual;
- o PDF original indica entrega no Moodle ate domingo, 15 de novembro, 23:59;
- o utilizador comunicou que o professor adiou a entrega para **23 de novembro de 2026**; esta passa a ser a data operacional do projeto, devendo ser confirmada no Moodle;
- demonstracao virtual de 5 minutos, entre 16 e 20 de novembro, em horario a marcar com o Professor Armindo;
- demonstracao ao vivo da aplicacao real, nao uma gravacao.

O enunciado nao imprime o ano junto das datas. O ficheiro foi criado em outubro de 2026 e o calendario indicado e consistente com 2026. A nova data de 23 de novembro nao consta do PDF original e deve ser confirmada no Moodle. A janela de demonstracao impressa no PDF tambem ficou anterior ao novo prazo, pelo que o novo horario da demonstracao precisa de confirmacao com o professor.

## Produto que tem de existir

- MVP do produto especificado no A1;
- apenas ecras principais e funcionalidades nucleares, mas realmente funcionais;
- formularios gravam, listas apresentam dados e erros sao tratados;
- dados sao gravados e lidos de uma base de dados;
- produto deve parecer proximo de final, nao um mockup.

## Base de dados

- identificar e implementar tabelas necessarias;
- apresentar atributos, chaves primarias e chaves estrangeiras;
- qualidade e coerencia das tabelas e criterio de avaliacao.

## Testes e verificacao

- testes automatizados para logica principal e fluxos criticos;
- verificacao manual de cada ecra antes da entrega;
- cada mudanca produzida com LLM deve ser verificada antes de ser aceite;
- evidencia de testes automatizados e manuais e avaliada.

## Boas praticas com LLM

Devem estar visiveis no repositorio:

- arquitetura e estrutura de pastas definidas antes do primeiro prompt de implementacao;
- `SPEC.md` baseado nas user stories do A1;
- `CLAUDE.md` ou `AGENTS.md` com regras do projeto;
- testes e evidencia de verificacao.

## UX/UI

- usar o LLM tambem para rever/melhorar, nao apenas gerar;
- rever hierarquia, contraste, espacamento, consistencia, acessibilidade e comportamento em ecra de telemovel;
- comparar o resultado com os mockups A1;
- qualidade de UX/UI e criterio de avaliacao.

## Alojamento e disponibilidade

- e permitido alojamento externo, sob responsabilidade do aluno;
- a aplicacao tem de estar na internet e ser alcancavel por outras aplicacoes;
- deve ser fornecido um endereco funcional onde a app esta a correr.

“Publica” significa aqui **URL publicamente alcancavel**. Nao significa que diarios ou dados pessoais sejam publicos; esses permanecem privados e autenticados.

## Submissao

- link para a aplicacao;
- PDF com as tabelas de dados e screenshots da aplicacao web;
- ambos submetidos no Moodle ate ao prazo.

## Criterios de avaliacao

1. funcionalidades nucleares corretas ponta a ponta;
2. qualidade/coerencia das tabelas;
3. testes automatizados e manuais;
4. boas praticas de uso do LLM visiveis no repositorio;
5. UX/UI;
6. app online e acessivel no endereco fornecido;
7. demonstracao clara e focada.

## Implicacoes para o plano

- o gate documental atual preserva evidencia de que stack, arquitetura, estrutura, SPEC e dados foram definidos antes do codigo;
- a implementacao deve seguir poucos fluxos completos, US01-US04, e nao funcionalidades P1;
- o alojamento precisa de ser escolhido cedo o suficiente para testar o percurso real fora da maquina local;
- o PDF de submissao e o guiao de demo serao artefactos posteriores, baseados na aplicacao implementada.

