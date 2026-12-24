# Venues: where the papers are and how to pull them

Access was checked with curl on 2026-12-05. "Open" means a script got the page. "Blocked" means a bot check or challenge page. Check again if a result looks wrong.

| Venue | Field | Paper list (open) | Full text | Notes |
|---|---|---|---|---|
| NeurIPS | ML | `neurips.cc/virtual/<year>/papers.html`; `proceedings.neurips.cc/paper_files/paper/<year>` | proceedings PDFs | On 2026-12-23 the proceedings page for 2025 had only 64 papers of the Creative AI track, and no main track. Use the virtual page for the list. OpenReview is blocked. Datasets and Benchmarks is a separate track. |
| ICLR | ML | `iclr.cc/virtual/<year>/papers.html` (titles, abstracts) | OpenReview only (blocked) | Use the arXiv copy for full text, or the user's Chrome for OpenReview. |
| ICML | ML | `proceedings.mlr.press/v<vol>/`; `icml.cc/virtual/<year>/papers.html` | PMLR PDFs | Volume 235 = 2024, 267 = 2025. Find newer volumes on the PMLR index. |
| CVPR | Vision | `openaccess.thecvf.com/CVPR<year>?day=all`; `cvpr.thecvf.com/virtual/<year>/papers.html` | CVF PDFs | Workshops are listed apart. |
| ACL | NLP | `aclanthology.org/events/acl-<year>/` | Anthology PDFs | The event page lists main, Findings, short and workshop volumes. Label which. |
| EMNLP | NLP | `aclanthology.org/events/emnlp-<year>/` | Anthology PDFs | Same layout as ACL. |
| WWW | Web, graphs, IR | Crossref or OpenAlex metadata | ACM DL (blocked) | Site: `www<year>.thewebconf.org`. Use arXiv copies for full text. |
| KDD | Data mining | Crossref or OpenAlex metadata | ACM DL (blocked) | Site: `kdd.org`. Research and Applied Data Science tracks. |
| CHI | HCI | Crossref or OpenAlex metadata | ACM DL (blocked) | Site: `chi<year>.acm.org`. Late-Breaking Work is not a full paper. |
| UIST | HCI, interaction | Crossref or OpenAlex metadata | ACM DL (blocked) | Site: `uist.acm.org`. Demos and posters are not full papers. |

## Other venues

These are not defaults. Suggest them when they fit the project, and add any venue the user names. Pages marked "open" answered a script on 2026-12-05.

| Venue or family | Where the papers are | Access |
|---|---|---|
| NAACL, EACL, COLING, CoNLL, TACL, Findings | `aclanthology.org/venues/<name>/` | open |
| ICCV | `openaccess.thecvf.com/ICCV<year>` | open |
| ECCV | `www.ecva.net/papers.php` | open |
| AAAI | `ojs.aaai.org/index.php/AAAI/issue/archive` | open |
| IJCAI | `www.ijcai.org/proceedings/<year>/` | open |
| JMLR | `jmlr.org/papers/` | open |
| TMLR | OpenReview | blocked; use arXiv or Chrome |
| VLDB (PVLDB) | `www.vldb.org/pvldb/` | open |
| USENIX Security, OSDI, NSDI, ATC | `www.usenix.org` conference pages | open |
| ACM venues: SIGIR, CIKM, WSDM, RecSys, CSCW, IUI, SIGMOD, ICSE, FSE, CCS | ACM DL | blocked; use Crossref or OpenAlex metadata and arXiv copies |
| IEEE venues: ICDE, S&P, VIS | IEEE Xplore | not checked; test it, else use Crossref and arXiv |

For any venue not listed, find the official proceedings page and test it with one request before you rely on it.

## Metadata APIs

- **Crossref:** `https://api.crossref.org/works?query.bibliographic=<terms>&query.container-title=<venue full name>&filter=from-pub-date:<year>,type:proceedings-article,prefix:10.1145&rows=20&select=title,container-title,DOI,abstract`. The container-title query is fuzzy. Keep only items whose `container-title` names the venue (for example "ACM SIGKDD Conference on Knowledge Discovery and Data Mining", "ACM Web Conference", "CHI Conference on Human Factors in Computing Systems", "ACM Symposium on User Interface Software and Technology").
- **OpenAlex:** `https://api.openalex.org/works?search=<terms>&filter=publication_year:<from>-<to>&per-page=25`. Check `primary_location.source.display_name` for the venue. Without a key, all users on the IP share a small daily budget. Keep calls few.
- **arXiv:** `https://export.arxiv.org/api/query?search_query=all:<terms>&max_results=20`. Wait 3 seconds between calls. Use it to find full text for WWW, KDD, CHI, UIST and ICLR papers.
- **Semantic Scholar:** `https://api.semanticscholar.org/graph/v1/paper/search?query=<terms>&venue=<venue>&year=<from>-<to>&fields=title,venue,year,externalIds,abstract`. Returned 429 without a key. Try once; do not loop.

## Blocked from scripts

- `openreview.net` and its APIs: "Challenge verification required".
- `dl.acm.org`: Cloudflare "Just a moment...".
- `dblp.org`: "Making sure you're not a bot".

Reach these only through the user's Chrome, and only if the user chose it. The user clears any challenge.
