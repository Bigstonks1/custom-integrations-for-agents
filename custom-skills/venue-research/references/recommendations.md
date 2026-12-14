# Recommendations for the step 2 questions

Use these tables to build the options. Pick what fits the project you read in step 1, and say why in each option's description.

## Venues by project signal

| The project has | Recommend first | Then | Other venues to suggest |
|---|---|---|---|
| LLM prompts, extraction, NER, summarization, dialogue | ACL, EMNLP | NeurIPS, ICLR | NAACL, EACL, COLING, TACL |
| Retrieval, RAG, embeddings, knowledge graphs, recommendation | WWW, KDD | ACL, EMNLP (for text retrieval) | SIGIR, CIKM, WSDM, RecSys, ISWC |
| New model training, optimization, learning theory, benchmarks | NeurIPS, ICLR, ICML | the field's applied venue | JMLR, TMLR, AAAI |
| Images, video, OCR, multimodal input | CVPR | NeurIPS, ICLR | ICCV, ECCV |
| User interface, interaction, personal tools, user studies | CHI, UIST | WWW (for web products) | CSCW, IUI, DIS |
| Data pipelines, tabular data, anomaly detection, forecasting | KDD | ICML, NeurIPS | VLDB, SIGMOD, ICDE |
| Agents, tool use | ICLR, NeurIPS, ACL | CHI, UIST (for human-agent interaction) | AAAI, IJCAI, AAMAS |
| Databases, graph stores, query engines | none of the 10 | KDD | VLDB, SIGMOD, ICDE |
| Software engineering, code generation, testing | ICLR, NeurIPS (for models) | ACL | ICSE, FSE, ASE |
| Security, privacy, multi-tenancy | none of the 10 | WWW | USENIX Security, CCS, IEEE S&P, PETS |
| Health, education or another domain | the 10 that fit the method | | the domain's main venues and journals |

If the project's field is outside the 10 default venues, recommend its own venues first, and say why.

## Venue groups for the venues question

- **ML core:** NeurIPS, ICLR, ICML
- **NLP:** ACL, EMNLP
- **Web and data:** WWW, KDD
- **HCI:** CHI, UIST
- **Vision:** CVPR

- **Other venues:** the "Other venues to suggest" column for the project's field

Make the first option the project's recommended set, which can mix groups and other venues. Offer "All 10", the other venues, and the group that fits next best. The user types any further venues in "Other".

## How to pull

| Option | Recommend when |
|---|---|
| Open sources and APIs only | Default. Fast, no user action. |
| Open sources plus the user's Chrome | ICLR is central (OpenReview), or WWW, KDD, CHI or UIST full text matters and arXiv lacks it. |
| Titles and abstracts only | A broad survey, or many venues and years. |
| Full text (PDF downloads, asked per batch) | A few papers that the project will copy a method or metric from. |

## What to look for

| Focus | Recommend when |
|---|---|
| Methods and baselines | The project is choosing or replacing an approach. |
| Datasets and evaluation metrics | The project has, or needs, an evaluation harness. |
| Papers with released code | The project wants to try a method soon. |
| Limitations and negative results | The project is about to commit to an approach. |
| Newest state of the art | The project's current method is more than two years old. |
| User studies and design guidance | The work changes what users see or do. |
| Efficiency (small models, latency, cost) | The project runs on limited hardware or local models. |
| Privacy, safety and multi-tenant concerns | The project stores personal or tenant data. |

## Scope

| Size | Years | Papers | Use when |
|---|---|---|---|
| Quick scan | last 2 | 5 to 10 | One decision, soon. |
| Standard (default) | last 3 | 10 to 20 | A feature or design choice. |
| Survey | last 5 | 20 to 40 | A new project area or a roadmap. |

For the notes file, recommend the repo's convention if it has one (for example `docs/research/`). Otherwise recommend the session scratchpad, and say that it is temporary.
