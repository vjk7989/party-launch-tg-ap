# Verify WS10 (2026-12-20)
Checked 15 sourced facts (001-015) against live source pages.
- Verified OK: 001,002,003,005,006,007,008,009,010,012,014,015 (12), 011 verified with attribution fix.
- Corrections: 004 (mean 0.29/0.30 and SD not on cited ILO page) -> confidence low, verify_failed. 011 quote is by a consultant (Earn up), not a vendor. 014 adds metadata/entity-name duty. 015 notes final SGI rules dropped the 10% label size. 009 notes source's internal inconsistency (46% vs 52%).
- 013 stays "not recorded" (verify_failed, no volume on page).
- Estimates 016-062: checked ranges vs evidence (MSR manager 0.18 -> leadership 3-20%; clerks/media high -> content/call-centre/accountant 50-85%; physical roles 0-6%). No contradictions; no ITEM fee facts in this file. is_estimate:true flag added as a field to all 47 ROLE facts (was only in notes).
- JSON validated with python.
