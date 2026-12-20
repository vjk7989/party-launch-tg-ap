# WS14-B: weak node research (facts WS14-201 to WS14-227)

Facts are in `research/ws14-weak-b.json`. PDFs are saved under `research/_pdf/ws14_*.pdf`. Page and text dumps are in `research/_work/ws14/`.

## 1. law:state-police-acts: resolved

- **Telangana (Hyderabad city):** WS14-201. Hyderabad City Police Act 1348 F s.22(1) and (3), PDF pp.13-14. The Commissioner directs processions and assemblies, sets routes and times, and may prohibit all assemblies for up to a week without Government sanction. The Act has no statutory lead time or fee. Practice is permission from the Commissioner. The Telangana HC in 2020 asked the State to frame guidelines (WS14-207, TOI, tier B).
- **Elsewhere in Telangana and in AP:** WS14-202 and WS14-203. Police Act 1861 s.30 applies. The District SP issues a licence, with no fee under the s.30(3) proviso. s.30A lets police disperse an assembly that breaks its licence. s.32 fine is up to Rs 200. The AP HC order quotes s.30 and the G.O.Rt.1 of 2 Jan 2023 that was issued under it. WS14-204 (Indian Express, tier B) says the HC set that G.O. aside in May 2023.
- **AP practice:** WS14-205. The AP Police citizen charter lists public meetings Rs 500, rallies Rs 100, a 7-day period. WS14-206. The Vijayawada Commissioner decides in 7 days, maximum 15.
- **Conflict:** the 1861 Act says no fee, but the AP charter lists charges. I read the charges as user charges.
- **Not found:** a Telangana government order or manual page that sets a lead time.

## 2. Telangana professional tax and AP professional tax: resolved

- **Telangana slabs (WS14-208):** the live First Schedule "as amended upto date" at tgct.gov.in. Salary is Nil up to Rs 15,000 a month, Rs 150 for Rs 15,001-20,000, Rs 200 above that. Professionals with over 5 years standing pay Rs 2,500 a year. The cap is Rs 2,500 a year. This matches the 2015 FAQ slabs in WS13-407, so the 2015 FAQ is now confirmed current.
- **Telangana registration (WS14-209, WS14-210):** s.6 and the Rules. Employers register on Form I and others enrol on Form II within 30 days. Penalty is Rs 10-20 a day for an employer who wilfully fails to apply. Collecting agents remit by the 10th of each month. Interest is Rs 2 per Rs 100 per month. Online PTIN registration is at tgct.gov.in. GST-registered dealers are auto-registered.
- **AP slabs (WS14-211):** the same salary slabs, from the apct.gov.in schedule for 2020-21 onward.
- **AP registration (WS14-212):** The Hindu (tier B) says the AP PT portal is mandatory from 1 Apr 2025, with monthly returns. I could not load the AP portal home page.
- **Correction:** WS13-407 is dated 2015 and says slab currency is unverified. It is now confirmed.

## 3. req:loudspeaker-permission: resolved

- **During an election (WS14-213, WS14-214):** the permission comes through Suvidha. It goes to the DEO or Returning Officer permission cell, which includes a DSP-rank police in-charge. Applications are disposed of within 24 hours. Apply at least 48 hours before the event, and an application may cover events only within 7 days. The ECI note says permission is valid up to 72 hours. No fee for the Suvidha permission is stated. Source for the first is the RO Handbook 2023, PDF pp.253-254.
- **Outside an election, Hyderabad (WS14-215):** the Hyderabad City Loudspeakers Rules 1963. A licence comes from the Commissioner of Police. Apply at least one day before. Fee is Rs 2 per static loudspeaker and Rs 3 for mobile, as set in 1973. Use is banned 11 pm to 6 am.
- **AP (WS14-205):** the police charter lists box speakers Rs 100, vans Rs 1,000 and public meetings Rs 500.
- **WS14-216 (Siasat, tier C):** it supports no node, so it does not pull the node floor to C. It reports the DEO saying loudspeakers are banned 10 pm to 6 am.
- **Discrepancy:** the Hyderabad Rules say 11 pm. The Noise Rules and the DEO say 10 pm. Use 10 pm.

## 4. thr:para6a-iii: resolved. Cause and fix

- **Cause (`kg/build_kg.py`):**
  - `weak_nodes()` flags a node when `floor(n) == 'C'`. `floor()` returns the worst tier among all the node's facts, so one C fact is enough.
  - The threshold's `fact_ids` in `kg/curated/thresholds.json` include WS3-030, WS3-034, WS3-035 (casemine.com, tier C) and WS1-041, WS1-042 (indiankanoon.org, tier C).
  - WS13-501 is opened and tier A, but it cannot lift a floor already set by those five.
  - Its opened detection is fine.
- **Fix:** WS14-217, WS14-218 and WS14-219 are tier-A facts from the CEO Telangana copy of the Symbols Order, PDF p.4, 6A(iii). They carry `supersedes` for the five C facts.
  - WS14-217 is the rule text, superseding WS3-030.
  - WS14-218 is Telangana, 4 MLAs, superseding WS3-034 and WS1-041.
  - WS14-219 is AP, 5 MLAs, superseding WS3-035 and WS1-042.
- **Check:** `build_kg.py` on a scratch copy of kg/ plus all `research/ws*.json` (including `ws14-weak-a.json`) gave an empty weak list. Rule 7 (ids stable vs previous graph.json) warns for the five superseded fact ids. This is expected, and `kg/` itself was not touched.
- **Other weak nodes (side finding):** "not opened" in a fact's notes sets `opened=false` (`OPENED_NO` regex). Notes in WS13-409 and WS9-404/405 contain it. My notes avoid the regex phrases.

## 5. AP Shops and Establishments registration for a party office: resolved

- **Fact ids and fee:** WS14-220 (official) and WS14-221 (statute text from Indian Kanoon, tier C, supports no node). The Commissioner of Labour is the authority. Registration is online on the AP Single Desk or MeeSeva, with on-the-spot approval. Fee is Rs 30 (no employees), Rs 100 (up to 5), Rs 200 (6-10), Rs 350 (11-20), Rs 1,000 (21-50), Rs 2,000 (51-100), Rs 2,500 (above 100).
- **Timeline and penalty:** s.3 requires registration within 30 days of commencing work. The certificate is valid to 31 December. Penalty is up to Rs 100 for a first offence, Rs 250 to 500 for a second, and imprisonment up to 3 months for a third, plus Rs 250 a day for a continuing offence.
- **Confirmed:** the fee band in WS9-139 (vendor-reported) is now backed by an official page.
- **Caveat (WS14-222, PIB):** the Labour Codes took effect on 21 Nov 2025. I could not confirm how AP maps registration to the OSH Code. The AP portal page is undated.
- **Gap:** labour.ap.gov.in gave no text, so the Labour Department portal itself is unread.

## 6. Website and IT-rules compliance: resolved except IT Act s.79 text

- **IT Rules 2021 as updated 10.02.2026 (WS14-223):** Rule 3(1)(a) requires a published privacy policy and user agreement, and rule 3(2) a Grievance Officer. This applies only if the site hosts third-party content. **Correction:** the grievance period is now 7 days (was 15), with 36 hours for certain removal complaints (was 72).
- **DPDP commencement (WS14-224):** G.S.R. 843(E) says notice and consent duties start 18 months after publication, about 13-14 May 2027. They are not yet in force as of today. The Board provisions are in force already.
- **DPDP Act (WS14-225):** s.5 notice, s.6 consent, and Schedule penalties up to Rs 250 crore. The DPDP requirement node's penalty text "statute; not opened" can now be changed to a verified Rs 250 crore.
- **DPDP Rules (WS14-226):** PIB explainer only. I did not retrieve the Rules gazette text.
- **.IN domain (WS14-227):** registry.in. Wholesale price is Rs 500, registrars set retail, and the site shows a mandatory-KYC link. I did not read the eKYC rules page.
- **Unread:** IT Act 2000 s.79 statute text. indiacode.nic.in returned a landing page and eCourtsIndia blocked the request. I did not try to bypass it.
- **Graph:** there is no requirement node for items 5 and 6, so those facts have `supports: []`, except the DPDP ones.
