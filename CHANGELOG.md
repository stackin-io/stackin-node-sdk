# Changelog

## v0.41.0 — 2027-01-02

### Features
- **items:** imagens de item (#116)

## v0.40.0 — 2026-12-31

### Features
- **nfe:** accept transport.carrier on issue and validate (#113)

### Docs
- **nfe:** describe supplyPlaceIndicator as reserved (#111)

## v0.39.1 — 2026-12-31

### Bug Fixes
- **nfse:** accept NFS-e access keys with letters (#108)
- **br:** export IdentificationType and ProductIdentification from the barrel (#105) (#106)

## v0.39.0 — 2026-12-29

### Features
- **clients:** add erase to delete a saved client for good (#103)

## v0.38.0 — 2026-12-29

### Features
- **oauth:** renew OAuth2 access tokens from a rotating refresh token (#100)

### Chores
- **platform:** restore platform.toml (#94) (#98)

## v0.37.0 — 2026-12-27

### Bug Fixes
- **types:** bring the SDK in line with stackin-api 0.117.3 (#93) (#96)

### Chores
- **platform:** remove platform.toml (#94) (#95)

## v0.36.0 — 2026-12-25

### Features
- **company:** received sync, CPF address setting and document counter updates (#90) (#91)

### Bug Fixes
- **security:** bump 3 vulnerable dependencies (#87)

### CI
- **platform:** add test scope publishing candidates to npm next (#89)

## v0.35.1 — 2026-12-08

### Docs
- improve search discoverability of the node SDK (#85)

### Chores
- remove internal references (#83)

## v0.35.0 — 2026-12-07

### Features
- NF-e reform and NFS-e NT 009 optional fields (#80)

## v0.34.0 — 2026-12-03

### Features
- **clients:** methods for the public read routes of the API 0.75.0 (#77)

## v0.33.0 — 2026-12-03

### Features
- **webhooks:** update the events of an endpoint (#73) (#74)

### Bug Fixes
- **deps:** bump vitest to 4.1.12 (CVE-2026-112949, CVE-2026-84373) (#72)

## v0.32.0 — 2026-11-29

### Breaking Changes
- require Node 20, drop Node 18 from the test matrix

### Bug Fixes
- **deps:** scope brace-expansion and minimatch overrides by parent so npm 10 lockfile stays in sync
- **deps:** bump vitest to 3.2.7 and undici to 6.29.1, override vulnerable transitives

### Docs
- **readme:** node badge to 20+

## v0.31.1 — 2026-11-26

### Docs
- **readme:** name the new API keys menu path (#67)

### CI
- **conventional-commit:** name the job conventional-commit, the check the platform requires

## v0.31.0 — 2026-11-25

### Features
- NBS reduction fields, contingency moment and reason, Accept-Language on classify and received (#62)

### Docs
- received sync object, classify origin answer and the new NBS fields (#62)

### CI
- **publish:** build and publish the release tag, commit nothing back (#59)
- **publish:** publish when a release is deployed (#59)

### Chores
- **platform:** declare scopes and the deploy targets the platform observes

## v0.30.0 — 2026-11-24

### Features
- **nfse:** provider, recipient_caepf and other_dfe on deduction documents

### Docs
- provider, recipient_caepf and other_dfe

### Tests
- **nfse:** provider, recipient_caepf and other_dfe shapes

## v0.29.0 — 2026-11-24

### Features
- **reference:** nbsSuggestions for a service code
- **company:** NFS-e fiscal fields on update
- **items:** municipalServiceCode and internalCode on catalog items
- **nfse:** DPS fields and typed models on the issuance request

### Docs
- NFS-e DPS fields, NBS suggestions and company defaults

### Tests
- **nfse:** DPS fields, NBS suggestions and shape checks

## v0.28.0 — 2026-11-24

### Features
- **company:** blockActivityMismatch on update
- **invoice:** warnings on the issue result and acceptLanguage
- **items:** nbs on NFS-e lines and catalog items

### Docs
- **invoice:** shorten the issue docstring
- document nbs, activity warnings and blockActivityMismatch

### Tests
- nbs, warnings, acceptLanguage and blockActivityMismatch

## v0.27.0 — 2026-11-23

### Features
- NF-e sale terms, line weights and catalog IBS/CBS fields

### Bug Fixes
- refuse an empty payments list and drop the unreturned detail types
- limit catalog item weights to 6 decimals
- cap amount and change at 2 decimals and volume weights at 3

## v0.26.0 — 2026-11-22

### Features
- error fields, receivedXml, consultByDps, validate and received_invoice events

## v0.25.0 — 2026-11-22

### Features
- **ibs-cbs:** add calculateIbsCbs, optional NFS-e ibs_cbs shape and simplesApuracaoIbsCbs

### Docs
- **issue:** client_id also fills the recipient's e-mail and phone

## v0.24.1 — 2026-11-22

### Docs
- **readme:** client email and phone are written into the fiscal document

## v0.24.0 — 2026-11-22

### Features
- **invoice:** add clientEmail and clientPhone to issue()

### Docs
- **readme:** document clientEmail and clientPhone

### Tests
- **invoice:** cover client_email and client_phone body mapping

## v0.23.0 — 2026-11-22

### Features
- **items:** upsert() answers { item, created }, create() the item; ITEM_TAX_REGIME_MISMATCH
- **items:** items catalog resource and item_id on issue lines

### Bug Fixes
- **items:** unitPrice accepts a decimal string, unknown fields throw

### Chores
- **gitignore:** block certificate, key and .env files

## v0.22.0 — 2026-11-21

### Features
- **company:** update the issuer's address and fiscal fields

### Docs
- **readme:** fix the issuer, and the readiness breakdown
- **invoice:** readiness by document type, fix_url and suggested fields

### Tests
- **company:** update body, local refusals and API errors

## v0.21.0 — 2026-11-20

### Features
- **invoice:** stats(), readiness(), rejection(), classify() and invalidations()
- **invoice:** contingency on issue()
- **reference:** cities() on FiscalReference
- **webhooks:** Webhooks client — create, list, delete and deliveries

### Bug Fixes
- **client:** no trailing ? when a call has no query
- **invoice:** submissions() escapes the invoice id as one path segment

### Docs
- **readme:** readiness, rejection, classification, cities, webhooks and contingency

### Tests
- **invoice:** public routes, contingency and cities
- **webhooks:** create, list, delete and deliveries

## v0.20.0 — 2026-11-18

### Features
- **client:** usage(), syncReceived() and history filters (#36)
- **errors:** typed payment, rate-limit and client errors (#36)

### Docs
- **readme:** usage, received sync and billing, PDF for both document types (#36)

### Tests
- **client:** usage, received sync, history filters and typed errors (#36)

## v0.19.0 — 2026-11-17

### Features
- **clients:** clients resource and client_id on issue

### Docs
- **readme:** saved clients section

## v0.18.0 — 2026-11-17

### Features
- **br:** add reduction_ibs and reduction_cbs to IbsCbsFields

## v0.17.0 — 2026-11-16

### Features
- **client:** company option sent as X-Stackin-Company, and companies() (#31)
- **errors:** typed company and permission errors (#31)

### Docs
- **readme:** one credential, several companies (#31)

### Tests
- **company:** header, companies() and the three company errors (#31)

## v0.16.0 — 2026-11-15

### Features
- **issue:** discount, issuedAt, purpose, direction, referencedKeys, foreignId and export
- **product:** send the NF-e fuel group under fuel
- **address:** country code and name for a buyer abroad

### Docs
- **readme:** API v0.8-v0.9 issue fields and the fuel group

## v0.15.0 — 2026-11-15

### Features
- **product:** validate the RECOPI check digits

## v0.14.0 — 2026-11-15

### Features
- **client:** externalReference on issue(), cityCode optional on an NF-e address

### Docs
- **readme:** document externalReference and an optional cityCode

## v0.13.0 — 2026-11-15

### Features
- **invoice:** require recipient address for retained ISS on NFS-e
- **product:** validate the GTIN check digit on barcode
- **validation:** reject non-latin1 text on NF-e before sending
- **validation:** mirror NF-e 4.00 XSD rules for cEAN, xProd and address

### Bug Fixes
- **validation:** refuse only what the API cannot convert to latin1
- **invoice:** accept an alphanumeric CNPJ in the correct() access key
- **invoice:** require a complete address for retained ISS on NFS-e
- **invoice:** require a 44-digit NF-e key on correct()
- **product:** accept only 8-digit NCM or 00

### Docs
- **invoice:** document local key check and remaining 409 on correct()

### CI
- pin Node 20 in .nvmrc for the code-quality setup

### Chores
- **platform:** add project manifest
