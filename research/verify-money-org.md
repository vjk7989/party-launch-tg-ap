# Verification: ws4 org/team, ws5 costs, ws6 case studies (2026-12-20)

Method: re-opened source URLs (WebFetch, PDFs text-extracted locally with pypdf) and ran second-source searches. Each checked fact got "verified:2026-12-20" or "verify_failed:<reason>" appended to notes.

| File | Checked | Confirmed | Corrected | Failed |
|---|---|---|---|---|
| ws4-org-team.json | 15 | 11 | 1 (WS4-020) | 3 (WS4-010, 011, 030) |
| ws5-costs.json | 15 | 13 | 0 | 2 (WS5-002, 019) |
| ws6-case-studies.json | 15 | 12 | 3 (WS6-007, 023, 055) | 0 |

New second-source objects: WS4-022v, WS5-008v, WS5-013v, WS5-021v, WS6-007v, WS6-023v, WS6-048v, WS6-055v.

## Corrections
- WS4-020: polling-station range replaced with official counts from WS3 (TG 35,655 in 2023; AP 46,389 in 2024). Source PDF is a scanned image and could not be re-read; WS3 values themselves not independently re-read.
- WS6-007: 6 Feb 2011 is the announcement of the PRP merger; formal merger accepted by the Speaker 12 Mar 2012.
- WS6-023: Jana Sena 2019 seats contested is 137 (TNM) vs 140 (PTI/Business Standard); recorded as 137-140.
- WS6-055: Kavitha party launch date/place confirmed (25 Apr 2026, Medchal). Launch-day coverage gives a 2028 target, not 2029; she is described as having parted ways with BRS in Sept 2025.
- WS6-049 (outside the 15, flagged): no source found confirming Vijay was sworn in as CM on 10 May 2026; confidence set low, re-check.

## Unresolved conflicts / failures
- WS5-013 BRS 2024 declared spend: Rs 103.262 cr (ADR Lok Sabha table) vs Rs 120.145 cr (ADR head-wise table), same report.
- WS5-008 CMS 2024 total: Rs 1.35 lakh cr projection (Apr 2024, originally 1.2) vs ~Rs 1 lakh cr cited later. Present as estimate range 1.0-1.35 lakh cr. The PTI copies are not independent.
- WS5-019 Telangana 2023 party spend (BRS 175.19 / BJP 117 / INC 98): The Hindu blocked; search found no corroboration; set low. ECI statements not opened.
- WS5-002 (News18 blocked), WS4-010 and WS4-011 (TOI blocked), WS4-030 (AmbitionBox 403): not re-verified.
- WS4-022 I-PAC Rs 37.57 cr: only news reports of the ECI filing (TNM; xappie is derivative); ECI document not located; set medium. WS4-025 is explicitly speculative (article extrapolates 5-10x declared); low.
- WS5-035 BRS electoral bonds: Rs 1,214.7 cr vs Rs 1,322 cr in another outlet, unresolved.
- WS6-042 Jan Suraaj vote share 3.40% (IndiaVotes) vs 3.34-3.44% (Wikipedia); ECI report needed.
- WS6-033/031 YSRTP founding: June 2021 in some coverage vs 8 Jul 2021 in WS6-031; check.
- WS6-048: 108 seats and 34.92% confirmed; some outlets say 107 seats; 233/234 contested not re-confirmed.
- WS4-008: recognised-party-only BLA rule rests on Tribune plus ECI Delhi note; primary ECI BLA guideline not opened.
