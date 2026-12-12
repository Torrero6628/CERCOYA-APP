# TAXIYA — Legal and regulatory launch gate

**Status: working checklist, not legal approval. Do not treat this file as a published legal notice or a lawyer's opinion.**

## 1. Launch scope and transport categories

Initial technical coverage: Madrid; Barcelona, Girona, Lleida, Tarragona; Alicante, Castellón, Valencia; Almería, Cádiz, Córdoba, Granada, Huelva, Jaén, Málaga and Sevilla.

Taxi and VTC are separate regulated service types. A platform-wide 16-province list is not, by itself, proof that a particular driver, vehicle, licence or journey is authorised in every municipality.

Before activation, the reviewer must verify the vehicle's actual operating area and the current requirements applicable to that municipality/autonomous community. The application stores a manual local-compliance review and requires approved documents before dispatch.

Required documents configured in code:
- Taxi: driver identity, driving licence, taxi licence, vehicle registration, insurance and ITV.
- VTC: driver identity, driving licence, VTC authorisation, vehicle registration, insurance and ITV.

The checklist is a minimum platform gate, not a substitute for checking additional local/provincial requirements, validity dates, vehicle restrictions or the legal relationship between the licence holder and driver.

## 2. VTC pre-contract and location visibility

TAXIYA's default public map exposes Taxi availability only. It does not expose live VTC vehicle positions before a booking is contracted. VTC positions must be revealed only through the passenger's assigned-trip flow after booking.

This is deliberately conservative because VTC pre-contracting and geolocation requirements differ by territory. The current default must remain restrictive until a transport lawyer signs off a province/municipality-specific matrix. Never enable public pre-booking VTC markers merely because a tariff or map marker exists.

## 3. Personal data and geolocation

The application processes account and contact data, driver and vehicle details, permit/insurance/ITV documents, trip addresses, payment references and location data.

Current technical safeguards:
- Driver GPS is sent while the driver panel is active and the vehicle is online; active trips have a separate driver-location update.
- Dispatch accepts only fresh GPS (maximum age 120 seconds) and a maximum 25 km pickup radius.
- The nearby map uses a 15 km search radius and returns approximate vehicle coordinates, not exact live coordinates.
- Public pre-booking VTC markers are disabled.
- A vehicle going offline deletes its current location row.
- A trip's driver GPS fields are cleared when the trip becomes completed or cancelled.
- Stale vehicle GPS rows are scheduled for deletion after 24 hours.

The legal basis, exact retention periods, controller information, data-subject rights process, processor roles, international transfers and any DPIA requirement still need formal review. A browser/device location permission is not, by itself, the full GDPR information or legal basis.

## 4. Required controller and public notice details

Before public launch, fill and verify:
- Full legal name of the data controller/operator.
- NIF/CIF and registered/business address.
- Contact email and effective channel for GDPR rights requests.
- Data-protection officer/contact, if required.
- Privacy notice and terms versions, publication dates and language versions.
- Specific lawful bases and purposes for each data category.
- Retention schedule for account, trip, GPS, driver documents, support and payment records.
- Recipients/processors: Supabase, Stripe, Google Maps/Geocoding and map-tile provider, as actually configured.
- Hosting/data-region locations, international transfer safeguards and signed processor agreements.
- Cookie/storage inventory and consent controls if non-essential analytics, advertising or tracking are added.
- Procedure for access, rectification, erasure, restriction, portability, objection and complaints to the AEPD.
- Incident/breach response and support escalation procedure.

Do not invent company details or publish template placeholders as if they were real legal information.

## 5. Taxi/VTC commercial terms

A Spanish transport lawyer must review:
- Whether TAXIYA acts as an intermediary, agent, marketplace or another legally relevant role in each service.
- Who is the contracting transport provider and who issues invoices/receipts.
- Fare display, fare source, taximeter use and regulated taxi tariffs.
- VTC pre-contract, journey records, vehicle/driver disclosure and local operating restrictions.
- Platform fee: 10% of the completed journey, driver payout: 90%, including treatment of VAT/taxes and refunds.
- Cancellation fee, refund policy, disputes, chargebacks and consumer rights.
- Driver onboarding, self-employed/employment status and social-security requirements.
- Insurance, liability, complaints, accessibility and safety obligations.

The 10% split is a platform calculation, not a determination of tax treatment or the legal identity of the transport supplier.\n\nThe current cancellation code requests a EUR 5 fee when a passenger cancels after a driver has accepted or is on the way. This fee must be expressly approved by the business owner and Spanish counsel, disclosed before booking and configured in the terms. The production health gate remains blocked until `TAXIYA_CANCELLATION_FEE_APPROVED=true`.

## 6. Authoritative review sources

- GDPR (Regulation (EU) 2016/679) and Spain's Organic Law 3/2018 (LOPDGDD).
- LSSI-CE 34/2002 and Spanish consumer/consumer-contract rules.
- LOTT 16/1987 and ROTT 1211/1990.
- Current autonomous-community, provincial and municipal Taxi/VTC legislation and licence conditions.
- AEPD guidance for mobile applications, geolocation, transparency and data minimisation.

Useful official references:
- AEPD: https://www.aepd.es/
- BOE: https://www.boe.es/
- European GDPR text: https://eur-lex.europa.eu/eli/reg/2016/679/oj

## 7. Release gate

**Do not enable public paid rides** until the legal identity and public notices are complete, the local regulatory matrix is approved, driver/vehicle checks are operational, processor agreements and data regions are verified, and the production payment/GPS tests have passed.
