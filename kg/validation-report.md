# Validation report

Generated 2026-12-20 by kg/build_kg.py.

## Counts

| Node type | n |
|---|---|
| Authority | 25 |
| Body | 8 |
| CostItem | 7 |
| Fact | 636 |
| LegalProvision | 82 |
| Lesson | 65 |
| Party | 12 |
| Phase | 10 |
| Requirement | 32 |
| Risk | 4 |
| Role | 47 |
| RoleGroup | 4 |
| Source | 316 |
| Threshold | 9 |

| Edge type | n |
|---|---|
| APPLIES_TO | 11 |
| BASED_ON | 87 |
| CITES | 636 |
| FILED_WITH | 32 |
| ILLUSTRATES | 21 |
| IN_PHASE | 39 |
| MEMBER_OF | 47 |
| REPORTS_TO | 46 |
| RESPONSIBLE_FOR | 33 |
| SUPPORTED_BY | 953 |
| UNLOCKS | 9 |

Trust verdicts applied to 306 sources; 1 on default tier.

## Checks

| Check | Status | Count |
|---|---|---|
| Structure: dangling ids | pass | 0 |
| Structure: duplicate ids | pass | 0 |
| Rule 1: every node has SUPPORTED_BY (or estimate with method) | pass | 0 |
| Rule 2: every Fact has exactly one CITES | pass | 0 |
| Rule 3: every Source has tier A/B/C/X and reason | pass | 0 |
| Rule 4: tier-C-only support on legal/fee/threshold/count nodes | warn | 11 |
| Rule 4b: unopened-only support on requirement/threshold/body/law nodes | warn | 61 |
| Rule 5: no node relies on a tier X source | pass | 0 |
| Rule 6: role tree: one root role:president, no cycles, group set | pass | 0 |
| Rule 7: ids stable vs previous graph.json | pass | 0 |
| Facts excluded (no URL and not estimate / superseded / tier X) | info | 155 |
| Facts superseded by hardening facts | info | 118 |
| Facts marked opened=false | info | 93 |
| Sources on default tier (no trust verdict yet) | info | 1 |
| Sources tiered by government-domain rule (no debate verdict) | info | 9 |
| Roles without matching WS10 ROLE fact | info | 0 |
| WS10 ROLE facts without matching role | info | 0 |
| Requirements marked verified=false | info | 6 |
| Requirements without a filed_by role | info | 11 |
| Requirements with unparseable fee or pro cost (raw text kept) | info | 5 |
| curated reference to excluded/superseded fact | warn | 3 |
| requirement skipped: no live support fact | warn | 2 |

### Rule 4: tier-C-only support on legal/fee/threshold/count nodes (11)

- law:symbols-order-para-6a (only tier C: WS3-028, WS3-029, WS3-030, WS3-031, WS3-032)
- law:symbols-order-para-6c (only tier C: WS3-033)
- thr:para6a-ii (only tier C: WS3-029, WS3-038)
- thr:para6a-iii (only tier C: WS3-030, WS3-034, WS3-035, WS1-041, WS1-042)
- thr:para6a-iv (only tier C: WS3-031, WS3-038)
- thr:lop (only tier C: WS3-026, WS3-027)
- body:rajya-sabha (only tier C: WS3-006, WS3-007)
- body:council (only tier C: WS3-008, WS3-009)
- body:ghmc (only tier C: WS3-039, WS3-041)
- law:rp-act-123 (only tier C: WS7-034, WS7-035)
- law:rp-act-8 (only tier C: WS7-038)

### Rule 4b: unopened-only support on requirement/threshold/body/law nodes (61)

- law:symbols-order-para-6a (no opened tier A/B fact)
- law:symbols-order-para-6c (no opened tier A/B fact)
- thr:para6a-ii (no opened tier A/B fact)
- thr:para6a-iii (no opened tier A/B fact)
- thr:para6a-iv (no opened tier A/B fact)
- thr:lop (no opened tier A/B fact)
- body:rajya-sabha (no opened tier A/B fact)
- body:council (no opened tier A/B fact)
- body:ghmc (no opened tier A/B fact)
- law:rp-act-123 (no opened tier A/B fact)
- law:rp-act-8 (no opened tier A/B fact)
- law:income-tax-act-2025-pan-provisions (no opened tier A/B fact)
- law:rbi-kyc (no opened tier A/B fact)
- law:income-tax-act-2025-sec-12-sch-viii-formerly-139-4b-13a (no opened tier A/B fact)
- law:rp-act-s-33-s-34-s-158-4 (no opened tier A/B fact)
- law:deposit-amounts-search-snippet (no opened tier A/B fact)
- req:form-26-affidavit-assets-cases-education-social-me (no opened tier A/B fact)
- law:rp-act-s-33a-125a (no opened tier A/B fact)
- law:ce-rules-1961-rule-4a (no opened tier A/B fact)
- law:sc-pucl-pif (no opened tier A/B fact)
- law:social-media-field-is-in-form-26 (no opened tier A/B fact)
- law:2016-eci-view-that-omission-not-a-ground-to-reject-snippet-c (no opened tier A/B fact)
- req:form-a-b-party-authorisation-of-candidate-to-ro (no opened tier A/B fact)
- law:symbols-order-1968-para-13 (no opened tier A/B fact)
- law:general-knowledge (no opened tier A/B fact)
- req:police-permission-for-public-meetings-rallies (no opened tier A/B fact)
- law:state-police-acts (no opened tier A/B fact)
- law:bnss (no opened tier A/B fact)
- law:outside-election-period-apply-at-local-police (no opened tier A/B fact)
- req:loudspeaker-permission (no opened tier A/B fact)
- law:noise-pollution-rules-2000 (no opened tier A/B fact)
- req:printer-publisher-details-on-pamphlets-sec-127a (no opened tier A/B fact)
- law:rp-act-s-127a (no opened tier A/B fact)
- law:not-re-opened (no opened tier A/B fact)
- law:indiacode-gov-in-redirect (no opened tier A/B fact)
- req:professional-tax-registration-and-deduction-tg-ap (no opened tier A/B fact)
- law:telangana-tax-on-professions-trades-callings-and-employments (no opened tier A/B fact)
- req:epf-registration-20-employees (no opened tier A/B fact)
- law:epf-act-1952-code-on-social-security-2020-in-force-21-nov-20 (no opened tier A/B fact)
- law:threshold-not-confirmed-from-page (no opened tier A/B fact)
- req:esi-registration-10-employees-wages-up-to-rs-21-00 (no opened tier A/B fact)
- law:esi-act-1948-code-on-social-security-2020 (no opened tier A/B fact)
- law:threshold-unconfirmed (no opened tier A/B fact)
- req:gst-registration-if-applicable (no opened tier A/B fact)
- law:cgst-act-s-22-s-23-1-a-any-person-engaged-exclusively-in-sup (no opened tier A/B fact)
- law:membership-subscriptions-for-member-benefits-could-be-argued (no opened tier A/B fact)
- law:later-amendments-not-checked-penalty-for-unregistered-taxabl (no opened tier A/B fact)
- req:trademark-copyright-for-party-name-logo-song-optio (no opened tier A/B fact)
- law:trade-marks-act-1999 (no opened tier A/B fact)
- law:copyright-act-1957 (no opened tier A/B fact)
- law:optional (no opened tier A/B fact)
- req:dpdp-act-2023-rules-2025-for-member-voter-data (no opened tier A/B fact)
- law:dpdp-act-2023 (no opened tier A/B fact)
- law:dpdp-rules-2025 (no opened tier A/B fact)
- law:exemption-for-electoral-rolls-not-assumed (no opened tier A/B fact)
- req:state-election-commission-registration-symbol-for- (no opened tier A/B fact)
- law:tg-panchayat-raj-act-2018 (no opened tier A/B fact)
- law:tg-municipalities-act-2019 (no opened tier A/B fact)
- law:ap-panchayat-raj-act-1994 (no opened tier A/B fact)
- law:sec-orders-not-opened (no opened tier A/B fact)
- law:gap (no opened tier A/B fact)

### Facts excluded (no URL and not estimate / superseded / tier X) (155)

- WS4-018: tier X source
- WS4-025: tier X source
- WS4-026: tier X source
- WS6-047: tier X source
- WS6-049: tier X source
- WS9-001: superseded by WS9-301, WS9-302
- WS9-007: superseded by WS9-304, WS9-305, WS9-306
- WS9-013: superseded by WS9-307
- WS9-014: no URL and not an estimate
- WS9-015: no URL and not an estimate
- WS9-016: no URL and not an estimate
- WS9-017: no URL and not an estimate
- WS9-019: superseded by WS9-308, WS9-309, WS9-310
- WS9-020: no URL and not an estimate
- WS9-021: no URL and not an estimate
- WS9-022: no URL and not an estimate
- WS9-023: no URL and not an estimate
- WS9-025: superseded by WS9-311
- WS9-031: superseded by WS9-309, WS9-312
- WS9-032: no URL and not an estimate
- WS9-033: no URL and not an estimate
- WS9-034: no URL and not an estimate
- WS9-035: no URL and not an estimate
- WS9-037: superseded by WS9-313
- WS9-038: no URL and not an estimate
- WS9-039: no URL and not an estimate
- WS9-040: no URL and not an estimate
- WS9-041: no URL and not an estimate
- WS9-043: superseded by WS9-314, WS9-315
- WS9-049: superseded by WS9-316
- WS9-055: superseded by WS9-317, WS9-318
- WS9-061: superseded by WS9-319
- WS9-067: superseded by WS9-320
- WS9-068: no URL and not an estimate
- WS9-069: no URL and not an estimate
- WS9-070: no URL and not an estimate
- WS9-071: no URL and not an estimate
- WS9-073: superseded by WS9-321, WS9-322
- WS9-079: superseded by WS9-323
- WS9-085: superseded by WS9-324
- WS9-086: no URL and not an estimate
- WS9-087: no URL and not an estimate
- WS9-088: no URL and not an estimate
- WS9-089: no URL and not an estimate
- WS9-091: superseded by WS9-325
- WS9-097: superseded by WS9-326, WS9-401
- WS9-098: superseded by WS9-401
- WS9-099: superseded by WS9-401
- WS9-100: superseded by WS9-401
- WS9-101: superseded by WS9-401
- WS9-102: superseded by WS9-401
- WS9-103: superseded by WS9-403
- WS9-104: superseded by WS9-403
- WS9-105: superseded by WS9-403
- WS9-106: superseded by WS9-403
- WS9-107: superseded by WS9-403
- WS9-108: superseded by WS9-403
- WS9-109: superseded by WS9-404
- WS9-110: superseded by WS9-404
- WS9-111: superseded by WS9-404
- WS9-112: superseded by WS9-404
- WS9-113: superseded by WS9-404
- WS9-114: superseded by WS9-404
- WS9-115: superseded by WS9-405
- WS9-116: superseded by WS9-405
- WS9-117: superseded by WS9-405
- WS9-118: superseded by WS9-405
- WS9-119: superseded by WS9-405
- WS9-120: superseded by WS9-405
- WS9-121: superseded by WS9-406
- WS9-122: superseded by WS9-406
- WS9-123: superseded by WS9-406
- WS9-124: superseded by WS9-406
- WS9-125: superseded by WS9-406
- WS9-126: superseded by WS9-406
- WS9-127: superseded by WS9-407
- WS9-128: superseded by WS9-407
- WS9-129: superseded by WS9-407
- WS9-130: superseded by WS9-407
- WS9-131: superseded by WS9-407
- WS9-132: superseded by WS9-407
- WS9-133: superseded by WS9-408
- WS9-134: superseded by WS9-408
- WS9-135: superseded by WS9-408
- WS9-136: superseded by WS9-408
- WS9-137: superseded by WS9-408
- WS9-138: superseded by WS9-408
- WS9-139: superseded by WS9-411
- WS9-140: superseded by WS9-411
- WS9-141: superseded by WS9-411
- WS9-142: superseded by WS9-411
- WS9-143: superseded by WS9-411
- WS9-144: superseded by WS9-411
- WS9-145: superseded by WS9-412
- WS9-146: superseded by WS9-412
- WS9-147: superseded by WS9-412
- WS9-148: superseded by WS9-412
- WS9-149: superseded by WS9-412
- WS9-150: superseded by WS9-412
- WS9-151: superseded by WS9-414
- WS9-152: superseded by WS9-414
- WS9-153: superseded by WS9-414
- WS9-154: superseded by WS9-414
- WS9-155: superseded by WS9-414
- WS9-156: superseded by WS9-414
- WS9-157: superseded by WS9-415
- WS9-158: superseded by WS9-415
- WS9-159: superseded by WS9-415
- WS9-160: superseded by WS9-415
- WS9-161: superseded by WS9-415
- WS9-162: superseded by WS9-415
- WS9-163: superseded by WS9-416
- WS9-164: superseded by WS9-416
- WS9-165: superseded by WS9-416
- WS9-166: superseded by WS9-416
- WS9-167: superseded by WS9-416
- WS9-168: superseded by WS9-416
- WS9-169: superseded by WS9-418
- WS9-170: superseded by WS9-418
- WS9-171: superseded by WS9-418
- WS9-172: superseded by WS9-418
- WS9-173: superseded by WS9-418
- WS9-174: superseded by WS9-418
- WS9-175: superseded by WS9-420
- WS9-176: superseded by WS9-420
- WS9-177: superseded by WS9-420
- WS9-178: superseded by WS9-420
- WS9-179: superseded by WS9-420
- WS9-180: superseded by WS9-420
- WS9-181: superseded by WS9-421
- WS9-182: superseded by WS9-421
- WS9-183: superseded by WS9-421
- WS9-184: superseded by WS9-421
- WS9-185: superseded by WS9-421
- WS9-186: superseded by WS9-421
- WS9-187: superseded by WS9-422
- WS9-188: superseded by WS9-422
- WS9-189: superseded by WS9-422
- WS9-190: superseded by WS9-422
- WS9-191: superseded by WS9-422
- WS9-192: superseded by WS9-422
- WS9-193: superseded by WS9-424
- WS9-194: superseded by WS9-424
- WS9-195: superseded by WS9-424
- WS9-196: superseded by WS9-424
- WS9-197: superseded by WS9-424
- WS9-198: superseded by WS9-424
- WS9-303: UNVERIFIED (kept as note on requirement)
- WS9-306: UNVERIFIED (kept as note on requirement)
- WS9-310: UNVERIFIED (kept as note on requirement)
- WS9-322: UNVERIFIED (kept as note on requirement)
- WS9-411: UNVERIFIED (kept as note on requirement)
- WS9-413: UNVERIFIED (kept as note on requirement)
- WS9-417: UNVERIFIED (kept as note on requirement)
- WS9-420: UNVERIFIED (kept as note on requirement)

### Facts superseded by hardening facts (118)

- WS9-001
- WS9-007
- WS9-013
- WS9-019
- WS9-025
- WS9-031
- WS9-037
- WS9-043
- WS9-049
- WS9-055
- WS9-061
- WS9-067
- WS9-073
- WS9-079
- WS9-085
- WS9-091
- WS9-097
- WS9-098
- WS9-099
- WS9-100
- WS9-101
- WS9-102
- WS9-103
- WS9-104
- WS9-105
- WS9-106
- WS9-107
- WS9-108
- WS9-109
- WS9-110
- WS9-111
- WS9-112
- WS9-113
- WS9-114
- WS9-115
- WS9-116
- WS9-117
- WS9-118
- WS9-119
- WS9-120
- WS9-121
- WS9-122
- WS9-123
- WS9-124
- WS9-125
- WS9-126
- WS9-127
- WS9-128
- WS9-129
- WS9-130
- WS9-131
- WS9-132
- WS9-133
- WS9-134
- WS9-135
- WS9-136
- WS9-137
- WS9-138
- WS9-139
- WS9-140
- WS9-141
- WS9-142
- WS9-143
- WS9-144
- WS9-145
- WS9-146
- WS9-147
- WS9-148
- WS9-149
- WS9-150
- WS9-151
- WS9-152
- WS9-153
- WS9-154
- WS9-155
- WS9-156
- WS9-157
- WS9-158
- WS9-159
- WS9-160
- WS9-161
- WS9-162
- WS9-163
- WS9-164
- WS9-165
- WS9-166
- WS9-167
- WS9-168
- WS9-169
- WS9-170
- WS9-171
- WS9-172
- WS9-173
- WS9-174
- WS9-175
- WS9-176
- WS9-177
- WS9-178
- WS9-179
- WS9-180
- WS9-181
- WS9-182
- WS9-183
- WS9-184
- WS9-185
- WS9-186
- WS9-187
- WS9-188
- WS9-189
- WS9-190
- WS9-191
- WS9-192
- WS9-193
- WS9-194
- WS9-195
- WS9-196
- WS9-197
- WS9-198

### Sources on default tier (no trust verdict yet) (1)

- khaitanco.com

### Sources tiered by government-domain rule (no debate verdict) (9)

- api.sci.gov.in
- cbic-gst.gov.in
- egazette.gov.in
- ipindia.gov.in
- labour.telangana.gov.in
- labour.telangana.gov.in
- roharyana.esic.gov.in
- tgct.gov.in
- tsec.gov.in

### Requirements marked verified=false (6)

- req:sec-29a-registration-application-annexures-public-
- req:party-pan-entity-pan-form-49a-is-for-individuals-e
- req:itr-7-political-party-return
- req:candidate-bank-account-expenditure-register-accoun
- req:professional-tax-registration-and-deduction-tg-ap
- req:gst-registration-if-applicable

### Requirements without a filed_by role (11)

- req:star-campaigner-list
- req:candidate-nomination-form-2b-assembly-2a-ls-securi
- req:form-a-b-party-authorisation-of-candidate-to-ro
- req:criminal-antecedents-publication-c1-c2-candidate-c
- req:printer-publisher-details-on-pamphlets-sec-127a
- req:shops-and-establishments-registration-telangana-pa
- req:professional-tax-registration-and-deduction-tg-ap
- req:epf-registration-20-employees
- req:esi-registration-10-employees-wages-up-to-rs-21-00
- req:state-election-commission-registration-symbol-for-
- req:social-media-online-campaign-content-is-subject-to

### Requirements with unparseable fee or pro cost (raw text kept) (5)

- req:loudspeaker-permission fee='nominal' pro='nil'
- req:vehicle-permits-for-campaign fee='nominal' pro='nil'
- req:epf-registration-20-employees fee="12 percent contribution each (S.O. 3582(E) dated 1 Jul 2026 under s.16(1)(a) first proviso, deemed in force from 21 Nov 2025, 'Employees Provident Funds Scheme, 2026')" pro='Rs 10,000-30,000 per year (estimate)'
- req:esi-registration-10-employees-wages-up-to-rs-21-00 fee='3.25 percent employer contribution' pro='Rs 10,000-25,000 per year (estimate)'
- req:social-media-online-campaign-content-is-subject-to fee='' pro=''

### curated reference to excluded/superseded fact (3)

- role:village-president -> WS4-018 (tier X source)
- party:tvk -> WS6-047 (tier X source)
- party:tvk -> WS6-049 (tier X source)

### requirement skipped: no live support fact (2)

- WS9-139 Shops and Establishments registration - Andhra Pradesh (party office)
- WS9-175 Domain, website and IT-Rules compliance
