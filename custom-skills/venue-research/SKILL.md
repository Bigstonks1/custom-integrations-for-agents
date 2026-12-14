---
name: venue-research
description: Research papers for a project from peer-reviewed venues first, then normal sources. Defaults to NeurIPS, ICLR, ICML, WWW, KDD, CHI, UIST, CVPR, ACL and EMNLP, and suggests other venues that fit the project (for example SIGIR, NAACL, RecSys, CSCW). Always asks the user which venues (the user can add any), how to pull, what to look for and the scope, with recommendations for the project. Use when the user asks for literature, papers, prior work, related work or the state of the art for a project. Not for a quick docs or API lookup.
---

# Venue research

Find what the best peer-reviewed work says about a project's problem. The 10 default venues are a starting list, not a limit: suggest other venues that fit the project, and accept any venue the user names. Search the chosen venues first. Fall back to normal research only when they run dry. Every claim cites the source that owns it.

Read [`references/venues.md`](references/venues.md) for where each venue's papers live and how to pull them. Read [`references/recommendations.md`](references/recommendations.md) to build the recommendations in step 2.

## 1. Read the project, not the user

From the repo and the request, find:

- the problem and the field (for example entity extraction, graph retrieval, a notes UI);
- the methods the project uses now (models, libraries, data stores);
- any evaluation harness, where findings can be measured;
- where the repo keeps notes, if it has a convention.

Only ask the user what the repo cannot tell you.

## 2. Always ask before you search

Ask with one `AskUserQuestion` call. Put the recommended option first and add "(Recommended)" to its label. Say in each description why it fits this project. "Other" lets the user type a custom answer.

1. **Venues** (multiSelect). The tool allows four options, so group the venues:
   - the set recommended for this project, which can mix default venues and other venues from `recommendations.md`;
   - all 10 default venues;
   - other venues that fit the project and are not in the default list (name them in the description);
   - one more group from `recommendations.md`.

   In the question text, tell the user to type any other venues, journals or workshops in "Other". If a venue name is unclear, ask which one they mean.
2. **How to pull.** Open sources and APIs only (default); open sources plus the user's Chrome for OpenReview and the ACM Digital Library; titles and abstracts only, or full text (full text means PDF downloads, and you ask before each batch).
3. **What to look for** (multiSelect). Pick four from `recommendations.md` that fit the project, for example methods and baselines, datasets and metrics, papers with code, limitations and negative results, the newest state of the art.
4. **Scope and output.** Recommend a year range, a paper count and a location for the notes file in one option. Offer two other sizes.

Then ask how many subagents to use. Tell the user the number of venue groups (N), and recommend N when N ≤ 5, otherwise 5. The choices are the recommended number, one, none (you search in this session), or a number they type. Do not start any search or subagent before both answers.

## 3. Search the venues first

- Use the pull method from `venues.md` for each chosen venue. Use the main-track paper list for the year range first.
- For a venue that `venues.md` does not list, find its official proceedings page (the venue's own site, its publisher, or the ACL Anthology, CVF, PMLR or OpenReview). Test it with one request. If it is blocked, use Crossref, OpenAlex or arXiv for that venue, and say so in the report.
- If the user named a venue that is not peer-reviewed, or not about the topic, say so in the report and search it anyway.
- Match on the project's problem terms and their synonyms, not on the project's name.
- Keep main-track papers apart from Findings, workshop, demo and short papers. Label each.
- Subagents get the venues, terms, years, what to look for, and the return shape: title / venue / year / track / link / one-line finding / why it matters. Subagents never download files and never use Chrome.
- If a source fails (403, challenge page, 429), record it and move on. Do not retry in a loop.

## 4. Fall back to normal research

When the chosen venues give too few relevant papers, or a claim needs a source they do not have, use arXiv, Semantic Scholar, web search, official docs and GitHub. Give each result a tier: **main track**, **Findings or workshop**, **preprint**, or **docs or blog**. Show the tier next to each result.

## 5. Report

Write one Markdown file at the location the user chose. Do not commit it.

1. The question, the venues, the years and the pull method.
2. A table: title, venue, year, tier, link, what it found, why it matters here.
3. What it means for this project: two to five concrete ideas, each linked to its papers.
4. Disagreements between papers, and gaps where no venue paper answers the question.
5. Coverage: sources that failed, venues with no results, and what the next search should try.

Tell the user the file path and the top three findings in chat.

## Rules

- Never get past a bot check, CAPTCHA or rate limit. In the user's Chrome, the user clears any challenge.
- Use Chrome only if the user chose it in step 2.
- Ask before you download any PDF. Prefer abstract pages and HTML.
- Put only topic terms in queries and URLs. Never put project names, user data, server data or personal data there.
- Follow each claim back to the paper. Do not cite a secondary summary when the paper is available.
- Findings are hypotheses. If the project has an evaluation harness, say which findings to measure there before shipping.
- Do not copy long passages from papers. Summarize in your own words.

## Sources

The primary-source and citation rule follows Matt Pocock's `research` skill (github.com/mattpocock/skills, MIT), rewritten in our own words.
