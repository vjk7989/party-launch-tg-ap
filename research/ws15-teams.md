# WS15 - Org chart by team (Telangana / Andhra Pradesh new regional party)

Facts: research/ws15-teams.json (WS15-001..045). Proposal for the KG: research/proposal-ws15-teams.json (8 teams, all 47 existing roles mapped, 19 new roles). Nothing under kg/ or site/ was edited.

## Narrative
- Real campaigns split into a public-facing layer (leaders, wings, booth-to-state cadre) and an unseen war room. I-PAC in Andhra 2019 ran 400+ people with central, data, technology, political-intelligence, research, media and social teams (WS15-002), and a 600-member team with an office in every district and assembly seat in 2024 (WS15-004). Telangana parties ran 119 constituency war rooms of 4-5 people each in 2023 (WS15-007).
- The existing 47 roles had no technical depth (one web developer, one designer), no CRM or security owner, no brand, ads or creator lead, and almost no research functions. The 19 new roles close those gaps; donor relations is already covered by role:fundraising and NRI work by role:nri-cell, so no duplicates were added.
- AI share method follows WS10: take the nearest occupation score from Microsoft Research "Working with AI" (occupation-level CSV, 785 occupations, median 0.143, 90th percentile 0.311, WS15-025), map to a band, then discount for legal sign-off, accountability and in-person trust work. Every figure is an estimate with is_estimate true. ILO 2025 / Eloundou et al. give only workforce-level shares (WS10-001, WS15-027).
- Headcounts for new roles are judgement scaled to cited team sizes; costs exist only where an AmbitionBox band or a WS4 salary fact exists (the monthly band is multiplied by headcount). Roles with no salary source have monthly_cost_inr null.

## Front end - public face and field cadre
Leaders, spokespeople, wings and the booth-to-state cadre that voters see: rallies, door-to-door contact, polling and counting day.  
Evidence: WS15-001, WS15-003, WS15-007, WS15-018, WS4-019, WS4-009, WS4-020

| Role | Status | Reports to | AI share % | Headcount lean/launch/election |
|---|---|---|---|---|
| Party president/founder (`role:president`) | existing | `None` | 3-8 | - |
| Working president (`role:working-president`) | existing | `role:president` | 5-10 | - |
| General secretary (`role:general-secretary`) | existing | `role:president` | 10-20 | - |
| Official spokesperson (`role:spokesperson`) | existing | `role:president` | 10-20 | - |
| Core/politburo member (`role:core-member`) | existing | `role:president` | 3-8 | - |
| State executive member (`role:state-exec`) | existing | `role:working-president` | 5-12 | - |
| Youth wing president (`role:youth-wing`) | existing | `role:working-president` | 5-12 | - |
| Women wing president (`role:women-wing`) | existing | `role:working-president` | 5-12 | - |
| SC/ST/BC cell head (`role:sc-st-bc-cell`) | existing | `role:working-president` | 5-12 | - |
| Students wing head (`role:students-wing`) | existing | `role:working-president` | 5-12 | - |
| Kisan cell head (`role:kisan-cell`) | existing | `role:working-president` | 5-10 | - |
| Parliamentary constituency in-charge (`role:pc-incharge`) | existing | `role:state-exec` | 5-12 | - |
| Assembly constituency in-charge (`role:ac-incharge`) | existing | `role:pc-incharge` | 5-12 | - |
| Mandal president (`role:mandal-president`) | existing | `role:ac-incharge` | 3-8 | - |
| Village/ward president (`role:village-president`) | existing | `role:mandal-president` | 2-6 | - |
| Cluster in-charge (`role:cluster-incharge`) | existing | `role:village-president` | 2-6 | - |
| Booth committee president (`role:booth-president`) | existing | `role:cluster-incharge` | 2-6 | - |
| Booth-level agent (BLA-2) (`role:bla2`) | existing | `role:booth-president` | 5-12 | - |
| Household leader (1 per ~30 families) (`role:household-leader`) | existing | `role:booth-president` | 1-4 | - |
| Election agent (`role:election-agent`) | existing | `role:ac-incharge` | 5-12 | - |
| Polling agent (`role:polling-agent`) | existing | `role:election-agent` | 0-2 | - |
| Counting agent (`role:counting-agent`) | existing | `role:election-agent` | 0-3 | - |
| Event & rally manager (`role:event-manager`) | existing | `role:campaign-manager` | 15-30 | - |
| Candidate selection and support coordinator (`role:candidate-coordinator`) | NEW | `role:general-secretary` | 20-35 | 0-1/1/2-4 (est.) |

## Back end - campaign operations and people
Campaign command, political strategy, volunteer and staff operations, office and logistics: the unseen machinery of the war room.  
Evidence: WS15-001, WS15-002, WS15-004, WS15-006, WS15-033

| Role | Status | Reports to | AI share % | Headcount lean/launch/election |
|---|---|---|---|---|
| Campaign manager (`role:campaign-manager`) | existing | `role:president` | 10-20 | 1/2-3/5-8 |
| Political strategist/consultant (`role:strategist`) | existing | `role:campaign-manager` | 15-30 | - |
| Volunteer coordinator (`role:volunteer-coordinator`) | existing | `role:campaign-manager` | 25-40 | 1/4-6/30-60 |
| Office and logistics manager (`role:office-manager`) | NEW | `role:campaign-manager` | 15-30 | 1/1-2/2-4 (est.) |
| HR and volunteer people-ops lead (`role:hr-people-ops`) | NEW | `role:campaign-manager` | 25-45 | 0-1/1-2/3-6 (est.) |

## Technical - software, data platform and security
Product and engineering for the web site, cadre/member app, CRM, data pipelines, infrastructure and cyber-security.  
Evidence: WS15-002, WS15-010, WS15-011, WS15-012, WS15-015, WS15-016, WS15-028, WS15-029, WS9-182

| Role | Status | Reports to | AI share % | Headcount lean/launch/election |
|---|---|---|---|---|
| Web & app developer (`role:web-dev`) | existing | `role:campaign-manager` | 50-70 | 1/3/6 |
| UI/UX designer (`role:ux-designer`) | existing | `role:web-dev` | 35-55 | 1/3/6 |
| Tech lead / CTO (`role:tech-lead`) | NEW | `role:campaign-manager` | 25-45 | 0-1/1/1-2 (est.) |
| Mobile / web app developer (`role:app-developer`) | NEW | `role:tech-lead` | 45-65 | 0-1/1-2/2-4 (est.) |
| CRM and membership database administrator (`role:crm-admin`) | NEW | `role:tech-lead` | 45-65 | 0-1/1-2/3-6 (est.) |
| Data engineer (`role:data-engineer`) | NEW | `role:tech-lead` | 50-70 | 0-1/1-2/2-4 (est.) |
| Cybersecurity and data-protection lead (`role:cybersecurity-lead`) | NEW | `role:tech-lead` | 25-45 | 0-1/1/1-3 (est.) |
| DevOps / IT infrastructure engineer (`role:devops-engineer`) | NEW | `role:tech-lead` | 35-55 | 0-1/1-2/2-3 (est.) |

## Marketing and communications
Brand, social media, paid digital, content, video, design, creator outreach, speeches, press and fact-check / media monitoring.  
Evidence: WS15-005, WS15-008, WS15-009, WS15-013, WS15-014, WS15-032, WS10-014

| Role | Status | Reports to | AI share % | Headcount lean/launch/election |
|---|---|---|---|---|
| IT & social media cell head (`role:it-cell`) | existing | `role:campaign-manager` | 45-65 | - |
| Social media manager (`role:social-media-manager`) | existing | `role:it-cell` | 50-70 | 2/6-10/30-60 |
| District social media handler (`role:district-handler`) | existing | `role:social-media-manager` | 50-70 | 2/6-10/30-60 |
| Content writer (Telugu/English) (`role:content-writer`) | existing | `role:social-media-manager` | 60-80 | 2/6/15-25 |
| Video editor (`role:video-editor`) | existing | `role:social-media-manager` | 50-70 | 2/6/15-25 |
| Graphic designer (`role:graphic-designer`) | existing | `role:social-media-manager` | 55-75 | 2/6/15-25 |
| PR & media manager (`role:pr-manager`) | existing | `role:campaign-manager` | 35-55 | 1/3/8-12 |
| Speechwriter (`role:speechwriter`) | existing | `role:campaign-manager` | 50-70 | - |
| Brand and campaign creative lead (`role:brand-manager`) | NEW | `role:campaign-manager` | 20-40 | 0-1/1/1-2 (est.) |
| Digital ads and performance marketing manager (`role:digital-ads-manager`) | NEW | `role:brand-manager` | 45-65 | 0-1/1-2/2-5 (est.) |
| Influencer and creator outreach lead (`role:creator-outreach-lead`) | NEW | `role:brand-manager` | 30-50 | 0-1/1/2-4 (est.) |
| Media monitoring and fact-check lead (`role:fact-check-lead`) | NEW | `role:pr-manager` | 35-55 | 0-1/1-2/4-10 (est.) |

## Sales, outreach and growth
Membership drive, telecalling, fundraising and donor relations, community and alliance outreach and NRI outreach.  
Evidence: WS15-011, WS15-012, WS15-019, WS15-031, WS2-024, WS2-056, WS2-057

| Role | Status | Reports to | AI share % | Headcount lean/launch/election |
|---|---|---|---|---|
| Call-centre agent (`role:call-centre`) | existing | `role:volunteer-coordinator` | 65-85 | 0/10-20/100-300 |
| Fundraising & donor relations lead (`role:fundraising`) | existing | `role:treasurer` | 25-40 | - |
| NRI cell coordinator (`role:nri-cell`) | existing | `role:working-president` | 20-35 | - |
| Membership drive lead (`role:membership-drive-lead`) | NEW | `role:general-secretary` | 25-45 | 1/2-3/5-10 (est.) |
| Alliances and community outreach lead (`role:alliances-lead`) | NEW | `role:general-secretary` | 8-20 | 0-1/1/2-3 (est.) |

## Analysis and research
Data analytics, surveys and polling, booth-level GIS, policy and manifesto research, opposition research and sentiment analysis.  
Evidence: WS15-002, WS15-007, WS15-017, WS15-030, WS4-028, WS4-029

| Role | Status | Reports to | AI share % | Headcount lean/launch/election |
|---|---|---|---|---|
| Data analyst (`role:data-analyst`) | existing | `role:war-room-lead` | 55-75 | 1-2/5-8/25-60 |
| War-room / data-science lead (`role:war-room-lead`) | existing | `role:campaign-manager` | 30-50 | 1-2/5-8/25-60 |
| Survey & field researcher (`role:surveyor`) | existing | `role:war-room-lead` | 15-30 | 0/20-60/300-1000 (part-time, ~1-3 per assembly seat plus supervisors) |
| Policy research and manifesto lead (`role:policy-researcher`) | NEW | `role:general-secretary` | 45-65 | 1/2-4/4-8 (est.) |
| Opposition and political-intelligence researcher (`role:opposition-researcher`) | NEW | `role:strategist` | 40-60 | 0-1/1-2/3-6 (est.) |
| GIS and booth data analyst (`role:gis-analyst`) | NEW | `role:war-room-lead` | 35-55 | 0-1/1-2/3-8 (est.) |
| Sentiment and social-listening analyst (`role:sentiment-analyst`) | NEW | `role:war-room-lead` | 50-70 | 0-1/1-2/4-10 (est.) |

## Legal and compliance
Registration, candidate paperwork, ECI and MCC compliance, defamation and election-petition defence, data-protection law.  
Evidence: WS15-006, WS1-006, WS1-020, WS4-040, WS4-051, WS9-182

| Role | Status | Reports to | AI share % | Headcount lean/launch/election |
|---|---|---|---|---|
| Legal cell head (`role:legal-cell`) | existing | `role:general-secretary` | 20-35 | - |
| Legal counsel (`role:legal-counsel`) | existing | `role:legal-cell` | 20-35 | Legal headcount 1 / 3 / 10+; Rs 0.5-1 lakh / 2-3 lakh / 6-12 lakh. Accounts/CA headcount 1 + outsourced CA / 3 / 6-8; Rs 0.3-0.5 lakh / 1.5-2.5 lakh / 4-7 lakh |

## Finance and accounts
Treasury, books of account, donation record-keeping, audit and election expenditure returns.  
Evidence: WS15-006, WS2-024, WS2-025, WS2-032, WS4-041, WS4-051

| Role | Status | Reports to | AI share % | Headcount lean/launch/election |
|---|---|---|---|---|
| Treasurer (`role:treasurer`) | existing | `role:president` | 20-35 | - |
| Compliance officer / CA (`role:compliance-ca`) | existing | `role:treasurer` | 30-45 | Legal headcount 1 / 3 / 10+; Rs 0.5-1 lakh / 2-3 lakh / 6-12 lakh. Accounts/CA headcount 1 + outsourced CA / 3 / 6-8; Rs 0.3-0.5 lakh / 1.5-2.5 lakh / 4-7 lakh |
| Accountant (`role:accountant`) | existing | `role:compliance-ca` | 55-75 | - |

## Existing roles whose AI share looks off against the occupation scores (flags only; nothing changed)
Caveat: Microsoft scores come from text chat usage, so they understate image/video generation; treat video/graphics flags as soft.

- `role:fundraising` (25-40): Fundraisers 0.123 (42nd pct), Fundraising Managers 0.143 (50th): probably too high; 10-25 fits the relationship-heavy work (donor databases and thank-you drafts are automatable).
- `role:accountant` (55-75): Accountants and Auditors 0.195 (68th), Bookkeeping clerks 0.244 (78th): high end; 40-60 would match, books of account still need a signatory.
- `role:video-editor` (50-70): Film and Video Editors 0.116 (39th pct), the lowest of the media roles; soft flag since video generation is under-measured. 35-55 is safer.
- `role:graphic-designer` (55-75): Graphic Designers 0.228 (75th): 40-60 fits better; soft flag for the same reason.
- `role:it-cell` (45-65): Head of cell is a manager role (Computer & Info Systems Managers 0.152, Marketing Managers 0.189): 25-45 fits better than the staff-level 45-65.
- `role:pr-manager` (35-55): PR Managers 0.222 (74th) vs PR Specialists 0.365 (98th): range is defensible; no change.
- `role:strategist` (15-30): Political Scientists 0.391 and Management Analysts 0.353 suggest the research part is highly automatable; 20-35 is arguable, but advisory trust keeps it low. Low-confidence flag.
- `role:call-centre` (65-85): Telemarketers 0.404 and Customer Service Reps 0.408 (99th): consistent.
- `role:content-writer` (60-80): Writers and Authors 0.454 (100th): consistent. Speechwriter 50-70 also consistent.
- `role:web-dev` (50-70): Web Developers 0.353 (97th), Software Developers 0.278: consistent.

## Sourcing gaps and caveats
- Not sourced at all (judgement only): per-role headcounts for the 19 new roles; AI share ranges themselves (anchored to scores but not measured).
- monthly_cost_inr is null for role:brand-manager, role:fact-check-lead, role:alliances-lead, role:candidate-coordinator (no salary page opened; AmbitionBox slugs for brand manager, performance marketing, fundraiser, GIS, community manager and office administrator returned errors).
- Proxy salary bands: CRM admin uses CRM Executive; membership lead uses Business Development Executive; GIS and sentiment analyst use Data Analyst (WS4-031); cybersecurity uses Information Security Analyst (not lead); policy researcher uses Policy Analyst (n=56 only).
- Alliances and seat-sharing negotiation duties have no opened Indian source on a staff role for it; only the wing-coordination structure (WS15-018) and outreach practice (WS15-001, WS15-004) are sourced. Treat as the weakest role.
- NRI outreach: sourced (WS15-019) but money cannot come from abroad (FCRA, WS2-056), so the role is volunteers, events and advocacy.
- Not opened or blocked: IMF SDN 2024/001 (access denied), Indian Express 2024/2019 war-room pieces (403), Times of India Oct 2026 seat-sharing report (access denied), The Hindu Talent Hunt follow-up (paywall), ILO WP140 per-occupation tables (PDF, as in WS10), WEF primary pages. Felten AIOE scores not opened.
- The Microsoft CSV is the current v1.1 on GitHub main; the arXiv v6 text may differ slightly. Scores are US-SOC and Bing Copilot usage, not India or party work.
- Facts about third-party app vendors (IT Grids) are police allegations, not findings.
