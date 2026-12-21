# Assignment 3 technical closure

## Demonstration environments

- [NutriFlow staging](https://nutriflow-a3-staging.davi-furtado-df.workers.dev). Running application revision `962b02d93c6eea452880cab8f960a322899666ff`. The final documentation and contract are on `codex/feat-educational-internal`, tracked by [NutriFlow draft PR #1](https://github.com/davidwhokilledgoliath/nutriflow/pull/1).
- [Iskra staging](https://iskra.alwaysdata.net/a3-staging/). Role fixes and final contract at `90f0bc3be82bb614d008dcc2ede8bafdc4f5a739` on `codex/feat-nutriflow-integration`, tracked by [Iskra draft PR #3](https://github.com/claudiacarvalhopro-cyber/iskra---ASI/pull/3).
- [OpenAPI 0.4.0](openapi.yaml) is the final technical contract for the two staging implementations. The two copies were parsed and checked for byte equality and four reciprocal operations.
- The production deployments and NutriFlow's `assignment-2-final` tag were preserved. The feature branches carry the demonstration release.

## Verification evidence

| Check | Result |
| --- | --- |
| Hosted, synthetic teaching activity | Five groups passed. The teacher saved a structured recipe in grams and millilitres, handed it off to NutriFlow, reviewed nutritional references and confirmed it. The confirmed results appeared in Iskra through the reciprocal HTTPS callback and the feedback persisted and returned to NutriFlow. |
| Hosted isolation and recovery | Replayed requests did not duplicate the association or recalculate the recipe. A different owner was refused. The personal diary and same-date dashboard were unchanged. |
| Workshop 4 acknowledgement and renewal | The confirmed analysis was matched across both applications. Renewing the expired access restored the latest reviewed feedback while preserving the original analysis. |
| Coordinator and Volunteer | The coordinator signed in and saved class logistics. The volunteer signed in, submitted an observation for an enrolled student and saw it under contributions. A malformed CSRF submission was refused. Coordinator class creation with enrolments was verified in the prior staging pass. |
| Local validation | PHP lint passed for the changed files and the 36-file staging package. The earlier NutriFlow full suite recorded 184 tests, and the acknowledgement correction recorded 15 focused partner tests. The final closure used targeted hosted checks and contract verification. |

## Limitations

Staging uses fictional data. The demonstration uses existing onboarded accounts, so confirmation-email delivery was outside the final hosted pass. A participation code conveys scoped bearer access, expires after five minutes and is single-use. The scoped grant lasts 24 hours and can be renewed without replacing a confirmed analysis. The flow supports one confirmed analysis per activity and structured metric ingredients. Reference availability still depends on the nutrition sources. Structured imports use the existing lookup and calculation pipeline without AI ingredient extraction. Destructive legacy class cancellation, account administration and student disenrolment are outside the staging role workflow.

## Individual contributions

- Cláudia Carvalho implemented the Iskra Cooking Class interface and workflow, contributed the participation-code and schema changes visible in Iskra's history, and reported independent human acceptance results, including the workshop 4 delivery discrepancy.
- Davi led the NutriFlow implementation and technical integration across both repositories, including structured import, scoped exchange, acknowledgement recovery, staging and hosted validation, with coding-agent assistance.
- Technical closure was authorised by the project collaborators. Human acceptance feedback and GitHub review status are distinct. The draft PR links record the technical changes and no GitHub approval is claimed.
