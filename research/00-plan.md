# 00 - Research Plan: Starting a Regional Party in Telangana & Andhra Pradesh

Plan date: 2026-12-20. Planner did no web research. Every figure below marked `[H]` is a hypothesis from memory that researchers MUST verify against a primary source before it enters the dossier.

## A. Dossier outline (final chapters)

| # | Chapter | Key questions | Tables / charts (website-ready) |
|---|---------|---------------|---------------------------------|
| 1 | Executive summary & phase map | What does it take, in 4 phases: Register -> Recognise -> Relevance -> Power? | Phase timeline with cost, people, seats per phase |
| 2 | Legal path to registration | Sec 29A eligibility, documents, fee, newspaper notice, objection window, timeline, rejection reasons | Step-by-step flowchart; document checklist; timeline gantt |
| 3 | Recognition & symbol | State-party criteria (Para 6A), common symbol for unrecognised parties (Para 10B), benefits of recognition | Criteria matrix worked out for TG (119/17) and AP (175/25) |
| 4 | Money law & compliance | 13A tax exemption, 29C / Form 24A, audited accounts, cash donation cap, electoral bonds status, electoral trusts, FCRA, MCC, candidate caps | Compliance calendar; legal vs illegal funding table |
| 5 | Seat math | Houses, majority marks, local bodies, which tiers are party-based, polling station counts | Interactive seat maps; "how many ward members / MLAs / MPs" per phase |
| 6 | Party organisation | Office-bearers, committee tiers state->booth, wings, booth agents needed | Org-chart tree; headcount pyramid |
| 7 | Professional backend team | Roles, responsibilities, headcount, monthly INR cost at 3 scales (lean / state launch / election year) | Role cards; cost calculator inputs |
| 8 | Cost model | Registration, setup, running costs, per-candidate legal cap vs reported actual, statewide campaign totals | Stacked cost bars; cap-vs-actual chart |
| 9 | Case studies | PRP, TRS/BRS, YSRCP, Jana Sena, Lok Satta, YSRTP, AAP, Jan Suraaj + any 2025-26 entrants | Comparison table: founded, first contest, seats, vote %, spend, outcome; timelines |
| 10 | Illegal spending: risk & compliance | Documented seizures, cash-for-vote reporting, penalties, disqualification | Seizure bars by state/year; penalty table |
| 11 | Public sentiment | What Reddit / X say about new parties / third alternative in AP-TG | Theme clusters with quotes, labelled anecdotal |
| 12 | Source register | All sources, curated, by type and trust | Sortable table |

## B. Shared fact schema (JSON, one object per fact)

```json
{
  "id": "WS1-001",
  "section": "2-registration",
  "claim": "Application fee for registration under Sec 29A",
  "value": "10000",
  "unit": "INR",
  "state": "IN | TG | AP | TG+AP",
  "year": 2026,
  "source_title": "",
  "source_url": "",
  "publisher": "",
  "source_type": "official | legal | research | news | social",
  "accessed": "2026-12-20",
  "confidence": "high | medium | low",
  "notes": "quote <15 words, page/para no., is_estimate:true + reasoning, superseded_by, conflicts_with"
}
```

Rules: `id` = workstream prefix + 3 digits. `value` is always a string; ranges as "min-max". One claim per object. Each workstream writes `G:\kparty\research\wsN-<slug>.json` (array of facts) and `wsN-<slug>.md` (max 600 words: findings, gaps, conflicts, dead URLs). No fact without a URL the researcher actually opened.

## C. Workstreams (7 parallel Sonnet agents)

### WS1 - Registration, recognition, symbols (chapters 2-3)
Questions: exact Sec 29A text; time limit to apply after formation `[H: 30 days]`; fee and payment mode `[H: Rs 10,000 DD]`; minimum members and their affidavits `[H: 100 electors]`; mandatory clauses in the party constitution (allegiance to Constitution, internal elections, merger/dissolution); office-bearer affidavits; newspaper publication requirement and objection period `[H: 2 national + 2 local dailies, 30 days]`; bank account / PAN timing; typical processing time; whether ECI can deregister; Para 6A conditions verbatim; Para 10B common-symbol concession and its conditions; free-symbol list; privileges of recognised parties (star campaigners count, broadcast time, electoral roll copies).
Sources first: eci.gov.in (Guidelines and application format for registration under 29A; Political Parties Registration Tracking system; Election Symbols (Reservation and Allotment) Order 1968, latest amended), indiacode.nic.in (RP Act 1951), legislative.gov.in, ECI press notes on PIB, SC: Indian National Congress v. Institute of Social Welfare (2002).

### WS2 - Party finance law, MCC, expenditure caps (chapter 4)
Questions: IT Act Sec 13A conditions; Sec 29C + Form 24A threshold `[H: above Rs 20,000]`; cash donation cap `[H: Rs 2,000]`; annual audited accounts and election expenditure statement deadlines; Sec 77 and Rule 90 candidate limits for Assembly and LS in AP/TG `[H: Rs 40 lakh / Rs 95 lakh, 2022]`; no cap on party spending; electoral bonds verdict (ADR v. Union of India, 15 Feb 2024) and what replaced it; electoral trusts scheme; company donations (Companies Act Sec 182); FCRA Sec 3 bar; 80GGB/80GGC; MCC key rules; whether the Income-tax Act 2025 renumbers 13A.
Sources first: incometaxindia.gov.in, eci.gov.in (transparency guidelines, compendium on expenditure monitoring), indiacode, sci.gov.in judgment PDF, PRS, ADR.

### WS3 - Seat math, local bodies, polling stations (chapter 5)
Questions: Assembly / LS / Rajya Sabha / Council seats per state; SC/ST reserved counts; majority marks `[H: TG 60, AP 88]`; Leader of Opposition threshold; number of polling stations per state at the latest election; electors; districts, mandals, municipal corporations, municipalities, gram panchayats, wards, MPTCs, ZPTCs; which local tiers are contested on party symbols in each state; GHMC ward count and current structure; SEC registration needed for local polls; latest local-body election dates and results; then compute Para 6A thresholds per state.
Sources first: ceotelangana.nic.in, ceoandhra.nic.in, tsec.gov.in, sec.ap.gov.in, ECI statistical reports (2023 TG, 2024 AP, 2024 LS), state Panchayat Raj and MA&UD departments, The Hindu.

### WS4 - Organisation and professional backend team (chapters 6-7)
Questions: office-bearers ECI expects; real structures from party constitutions (TDP, BRS, YSRCP, Jana Sena, AAP); committee tiers and typical sizes; wings; booth-level agent rules (BLA-1/BLA-2, polling and counting agents per station); backend roles (web/app dev, campaign manager, social media, data/war room, content/video, PR, legal, CA, survey, call centre, volunteer management): responsibilities, headcount at 3 scales, monthly INR ranges.
Sources first: party constitutions on party sites / ECI, ECI handbook for polling agents and BLA instructions, reported consultancy staffing (I-PAC, ShowTime Consulting, Inclusive Minds, Rajneethi), salary data (AmbitionBox, Glassdoor, Naukri) as research, news features on war rooms. Salaries without a source: mark `is_estimate:true` with reasoning.

### WS5 - Campaign costs and consultancies (chapter 8)
Questions: CMS totals for 2019 and 2024 `[H: ~Rs 55-60k cr; ~Rs 1.35 lakh cr]`; AP/TG-specific estimates; party-declared election expenditure (TDP, YSRCP, BRS, INC, BJP, JSP) for 2019, 2023, 2024; party income and donor data; reported per-constituency actual spend vs cap; reported consultancy fees; cost lines (rallies, helicopters, ads, digital ads via Meta/Google transparency reports); office setup and running costs.
Sources first: cmsindia.org, adrindia.org, myneta.info, ECI party expenditure statements, Meta Ad Library report, Google Ads Transparency, The Hindu, Indian Express, ThePrint, Scroll, Carnegie (Vaishnav, "Costs of Democracy").

### WS6 - Case studies (chapter 9)
For each of PRP (2008), TRS/BRS (2001), YSRCP (2011), Jana Sena (2014), Lok Satta (2006), YSRTP (2021), AAP (2012), Jan Suraaj (2024): founding date, registration date, first election, seats contested/won, vote share per election, recognition date, declared funds/spend, organisational approach, merger/collapse or success factors, time to power. Also scan for 2025-26 entrants or splits in AP/TG and Vijay's TVK (Tamil Nadu) as a comparable.
Sources first: ECI statistical reports, ADR, Lokniti-CSDS post-poll, TCPD (Ashoka) data, major newspapers, EPW.

### WS7 - Illegal spending as documented risk, plus sentiment (chapters 10-11)
Part A (documentation only, no how-to): ECI seizure totals by category for AP 2019/2024, TG 2018/2023, LS 2024; reported cash-per-vote amounts in news/CMS/ADR surveys; notable cases (e.g. 2015 cash-for-vote, Vellore 2019 countermand); RP Act Sec 123, 8, 8A, 10A; BNS 170-177 with old IPC 171B-171I mapping; SC observations on freebies; convictions and disqualifications.
Part B: Reddit (r/india, r/hyderabad, r/andhra_pradesh, r/telangana, r/IndianPolitics) and X threads on new parties, third alternative, money in AP-TG politics. Capture 15-25 items: URL, date, upvotes, theme, short paraphrase. `source_type: social`, `confidence: low`, never used as evidence of fact.
Sources first: ECI press notes (PIB), CEO state sites, indiacode (BNS 2023), sci.gov.in, The Hindu, Deccan Chronicle, TOI, The News Minute.

## D. Cross-check rules

1. Legal requirements (fees, counts, deadlines, thresholds, caps): primary text (Act / Order / ECI document) is mandatory; a news article alone is `confidence: low`.
2. Any money figure not from an official filing needs 2 independent sources; if they differ, record both and report a range.
3. Seat, ward and polling-station counts: official source plus the year of the count; never mix pre- and post-reorganisation numbers.
4. Estimates: `is_estimate:true`, method in `notes`, shown on the site with an "estimate" badge. Never present an estimate as a sourced fact.
5. Illegal-spending claims: only as "reported by X" or "seized per ECI"; allegations against named people need a court record or 2 major outlets, and must be worded as allegations.
6. Social posts: sentiment only, quoted under 15 words, no usernames of private individuals.
7. Dates: record the document's own date; anything older than 2024 on a changeable rule needs a "still current as of Dec 2026" check.
8. Dead or paywalled URL: keep the fact only if an archive.org copy or second source exists.
9. Orchestrator dedups by claim, resolves conflicts in favour of official > legal > research > news, and logs unresolved conflicts in `99-conflicts.md`.

## E. Risks, pitfalls and things to re-check (as of Dec 2026)

- Registration guidelines: fee, objection period (temporarily shortened in 2020-21) and online portal steps may have been revised; use the latest ECI guideline PDF only.
- RUPP clean-up: ECI delisted several hundred unrecognised parties in 2025 `[H: 334 in Aug, 474 in Sep]`; verify counts, the 6-year no-contest rule, and consequences for filing defaults.
- Electoral bonds: struck down Feb 2024. Check for any successor scheme or new legislation in 2025-26.
- Criminal law: BNS replaced IPC on 1 July 2024; cite BNS sections with old IPC numbers in brackets.
- Income-tax Act 2025 (in force April 2026 `[H]`): Sec 13A, 80GGB/GGC may be renumbered.
- Candidate expenditure caps: last revised 2022 `[H]`; check for a newer notification.
- GHMC: reportedly expanded and restructured in 2025-26 `[H: merger of surrounding ULBs, ward count changed from 150, possible split into multiple corporations]`. The brief's "150 wards" may be outdated; verify.
- Telangana local bodies: panchayat polls held late 2025 `[H]`, BC 42% reservation litigation; check municipal/MPTC/ZPTC status. AP: local polls due 2026; check.
- Delimitation / Census 2027, women's reservation, AP Reorganisation Act Sec 26 seat increase (TG 153, AP 225 `[H]`), One Nation One Election bill: any of these can change seat math; report status only.
- Special Intensive Revision of rolls (2025-26): elector and polling-station counts may have changed.
- Case-study updates: Jan Suraaj's Bihar 2025 result, YSRTP's merger into Congress, BRS splits / new Telangana outfits, TVK in Tamil Nadu 2026, AP/TG by-polls. Verify all; do not rely on memory.
- CMS figures are estimates of total spend by all actors, often misquoted as party spend. Label precisely.
- State split: pre-2014 data refers to united Andhra Pradesh; label it.
- Consultancy fees are mostly unconfirmed press reports; always "reported".
- Chapter 10 must stay descriptive and deterrent in tone: what was seized, what the law says, what it costs to be caught.
