# Verification report: legal / finance / seat-math / illegal-spending files (2026-12-20)

Method: primary texts re-read where machine-readable (RP Act 1951 PDF, Symbols Order via Indian Kanoon, ECI Gazette O.N.14(E) 28 Mar 2026, ECI Expenditure Monitoring deck, ECI statistical reports TG 2023 / AP 2024, ECI Atlas 2024 pp117/129/135, IT Act 2025 Sch VIII, FCRA text, ADR FY2024-25 report). Second sources via web search. Limits: agent-reach was rate-limited; PIB pages returned 403; several ECI/ADR PDFs are scans or binary (guideline PDF not OCR-able).

| File | Checked | Confirmed | Corrected | Failed / unresolved |
|---|---|---|---|---|
| ws1-registration.json | 17 | 17 | 0 | 0 (WS1-010/011 confirmed via secondary only; primary is a scan) |
| ws2-finance-law.json | 25 | 24 | 0 | 1 |
| ws3-seat-math.json | 29 | 26 | 0 | 3 |
| ws7-illegal-sentiment.json | 18 | 17 | 0 | 1 |

New second-source facts added: WS1-010v, WS2-003v, WS2-004v, WS2-052v.

## Corrections
None of the values were found wrong. Confidence changes: WS2-003/004, WS2-052, WS3-006..009, WS3-018, WS3-043, WS3-049, WS3-052, WS7-014 set to medium; WS3-033, WS3-040 set to low; WS2-016 set to medium.

## Failed / unresolved
- WS2-016: all-India 7,190 forfeited deposits not re-found; only Secunderabad 43 confirmed.
- WS3-033: "one-cycle grace" under Para 6C not found; text read says continued recognition depends on meeting 6A/6B at later general election. Treat as unverified.
- WS3-040: GHMC "split into 3 corporations" not corroborated; reports show a unified 300-ward GHMC (12 zones, 60 circles). Conflict with WS3-039.
- WS3-042: municipality figures (116, 2,582 wards) confirmed; combined ward total 2,994 vs 2,996 differs by source; 412 corporation wards unverified.
- WS7-012: New Indian Express fetch blocked; DGP police figures not re-checked (WS7-013, 016 likewise unchecked).

## Conflicts (record both)
- Per-candidate LS cap: Rs 95 lakh (ECI deck, RS reply) vs Rs 90 lakh (ThePrint, LatestLY). Use 95. Telangana tier placement rests on news sources; gazette table not opened.
- BJP electoral-trust receipts FY2024-25: ADR 3,157.65 cr vs ADR node 3,142.65 vs Wire/IE 3,112.50 cr. Range 3,112.50-3,157.65.
- Telangana municipal 2026 INC wards: 1,537 of ~2,996 (Siasat) vs 1,347 of 2,582 municipality wards only (Deccan Chronicle); different scopes.
- AP ULBs: 123 total consistent with 100 polled + 23 deferred, but outlets cite 87/92/100.
- Jana Sena recognition date 22 Jan (ETV) vs 23 Jan 2025 (OneIndia).
- WS7-018: Rs 239.15 cr (2018) is five states combined, not Telangana.

## Not re-verified (outside top picks)
WS1 timeline items (WS1-023..028), WS2-027, 031, 034, 035, 037, 039-042, WS3-016/017, 019, 021-023, 044-047, 050-051, WS7-019..033 (news-sourced, low/medium by design).
