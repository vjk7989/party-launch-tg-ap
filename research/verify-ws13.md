# WS13 adversarial verification (2026-12-20)

Scope: 21 facts from ws13-corroboration-1..4.json. Each source_url was downloaded again and the claim was checked against the page text. The checks were whether the page says it, whether it is current, whether the source is official or major, and whether it supports each node in `supports`.

Result: 20 verified, 1 refuted. In the verified group, 1 `supports` entry was removed and 6 facts were downgraded to medium confidence because of currency caveats. JSON was re-validated with Python. Pre-edit backups are in the session scratchpad.

| File#idx | ID | Topic | Verdict | Confidence | Notes |
|---|---|---|---|---|---|
| 1#5 | WS13-106 | Copyright fee Rs 500 / 2,000 | verified | high | The fee page does not itself say registration is optional |
| 1#6 | WS13-107 | TM-A fee 4,500/9,000 e-file; 5,000/10,000 physical | verified | high | The correction that a party pays Rs 9,000 holds |
| 1#10 | WS13-111 | RP Act s.8(1) 6-year periods | verified | high | The legislative.gov.in 2025 PDF is byte-identical to the CEO TG copy |
| 1#14 | WS13-115 | Para 6A(iv): 1 MP per 25 seats | verified | high | |
| 1#16 | WS13-117 | s.125A: 6 months / fine / both | verified | high | |
| 1#19 | WS13-120 | TVK announced 2 Feb 2024 | verified | high | TNM, dated 2024-02-02 |
| 1#20 | WS13-121 | TVK 108 seats, 34.92%, oath 10 May 2026 | verified | high | The poll months are not stated in the article |
| 1#21 | WS13-122 | 120 MLAs-elect support (AIR) | verified | medium -> high | |
| 1#22 | WS13-123 | Para 10B: 3 FY contribution reports + audited accounts | verified | high -> medium | See the 2026 caveat |
| 1#23 | WS13-124 | Para 10B: expenditure statements, last 2 elections | verified | high -> medium | See the 2026 caveat |
| 2#0 | WS13-201 | Deposit, Parliamentary constituency: Rs 25,000 / 12,500 | verified | high | |
| 2#1 | WS13-202 | Deposit, Assembly: Rs 10,000 / 5,000 | verified | high | |
| 2#3 | WS13-204 | s.127A "reasonable time"; CEO/DM; 6 months / Rs 2,000 | verified | high | The correction of the "3 days / DEO" wording stands |
| 2#15 | WS13-216 | DPDP penalty schedule | verified | high | |
| 3#2 | WS13-303 | Para 6A(ii) 6% + 1 MP | verified | high | |
| 3#3 | WS13-304 | Para 6A(iv)/(v) | verified; support removed | high | Removed `thr:para6a-ii`, which is off-topic for this fact; leaves `supports` empty |
| 3#18 | WS13-319 | CGST s.122(1)(xi): Rs 10,000 or tax evaded | verified | medium -> high | The source is the 2020 consolidation |
| 3#19 | WS13-320 | TG profession tax 150/200, cap 2,500 | verified | medium | FAQ dated 2015 (AP-era); the nil band is inferred |
| 4#7 | WS13-408 | ESI: 10+ persons, Rs 21,000, 3.25% + 0.75% | verified | high | ESIC note dated 01.01.2026 |
| 4#9 | WS13-410 | TSEC Rs 10,000 DD processing fee | verified | high | The form is undated |
| 4#10 | WS13-411 | State-party test: 3% or 3 seats | **refuted** | high -> low; `supports` set to [] | See below |

## Refuted: WS13-411 (4#10)
The CEO Puducherry PDF is a superseded compilation with amendments only up to 2000. In it, 6A is the National-party test and 6B is the State-party test. The current text (CEO Telangana 2011 edition) has the State-party test at Para 6A(i)-(v): the 3%-or-3-seats test is 6A(iii) and the 6% + 2 MLAs test is 6A(i). The fact's "correction" that the node label should read 6B(B) is therefore wrong; `thr:para6a-iii` is the correct label. The substance (3% or 3 seats) is true, but it should be cited to the current text.

## Caveat on currency (Para 10B)
ECI amended the Symbols Order on 28 Mar 2026 (ceodelhi.gov.in/PDFFolders/Amendment_in_Election_Symbols1april2026.pdf). Press reports (Tribune, Vision IAS) say a RUPP now qualifies for a common symbol with 1% of votes in one of its last two elections. The press note's filing conditions from January 2024 are not shown as superseded, but they were not re-confirmed for 2026.
