<div align="center">

<img alt="stackin Node.js / TypeScript SDK for NF-e and NFS-e" src="https://raw.githubusercontent.com/stackin-io/stackin-node-sdk/master/docs/assets/stackin.png" width="120" />

**Integrate once. Issue everywhere.**

[![Node](https://img.shields.io/badge/node-20%2B-blue?style=flat-square)](package.json)
[![npm](https://img.shields.io/npm/v/@stackin-io/stackin-node-sdk?style=flat-square)](https://www.npmjs.com/package/@stackin-io/stackin-node-sdk)
[![License](https://img.shields.io/badge/license-MIT-informational?style=flat-square)](https://github.com/stackin-io/stackin-node-sdk)

[stackin API reference for NF-e and NFS-e](https://docs.stackin.io) · [Node.js / TypeScript SDK guide for NF-e and NFS-e](https://docs.stackin.io/blog/node-sdk)

</div>

---

# stackin — Node.js / TypeScript SDK for NF-e and NFS-e (nota fiscal eletrônica)

Official Node.js / TypeScript SDK for the stackin API: issue, consult, cancel, correct and reissue Brazilian electronic invoices — NF-e (nota fiscal eletrônica, authorized by the SEFAZ) and NFS-e (nota fiscal de serviço eletrônica) — with IBS/CBS tax reform fields and simulation. A handful of business fields, nothing about certificates, XML, XSD, signing or SOAP. The API resolves all of that from the issuer's own configuration, identified by `apiKey`.

> **Em português:** SDK Node.js e TypeScript para emitir NF-e e NFS-e com uma única chave de API, sem lidar com certificado digital, XML, assinatura ou SOAP. Emita, consulte, cancele e corrija notas fiscais eletrônicas, e use os campos e a simulação de IBS e CBS da reforma tributária. Instalação: `npm install @stackin-io/stackin-node-sdk`.

**One class, `Invoice`** — `issue()`/`consult()`/`cancel()`/`reissue()`/`correct()`/`invalidate()`/`pdf()`/`history()`/`received()`/`syncReceived()`/`manifest()`/`usage()`, nothing else to instantiate. Each line item is a `br.Product` — `description`/`amount` are universal, everything else (`ncm`/`cfop`/`cest`/tax groups...) is Brazil-specific and only required for NFE; NFSE ignores it.

## What a line item is worth

`unitPrice` is the price of **one unit**. `amount` is the **gross total of
the line's products**, before discount, freight, insurance and other
expenses. Send either; sending both asserts that they agree.

```ts
// More than one unit — the note's line is 2 x 120.00 = 240.00
new br.Product({ description: "Teclado", quantity: 2, unitPrice: 120.0, unit: "UN" });

// Legacy: amount alone still means the line's gross total
new br.Product({ description: "Servico", quantity: 3, amount: 150.0 });
```

Amounts that do not add up are refused before the authorizer sees them,
with a `422` naming the line and both numbers (`ITEM_TOTAL_MISMATCH`).

### Migrating

```text
Before:  quantity: 3, amount: 150.0
After:   quantity: 3, unitPrice: 50.0
```

Nothing has to migrate. `amount` keeps the meaning it always had and is
not deprecated in this release.

## Install

```bash
npm install @stackin-io/stackin-node-sdk
```

## Usage

Get an `apiKey` from the [stackin dashboard](https://app.stackin.io) — select the issuing company, then Management → Integrations → API keys (context `sdk`). One key per issuing company, shown once at creation. The API resolves the issuer (CNPJ, state, address, certificate, environment) entirely from it; nothing about the issuer is ever passed on a call. Defaults to `https://sdk.stackin.io`.

```ts
import {
  Invoice,
  DocumentType,
  Address,
  br,
} from "@stackin-io/stackin-node-sdk";

const client = new Invoice({ apiKey: "COMPANY_API_KEY" });

const invoice = await client.issue({
  documentType: DocumentType.NFSE,
  clientName: "John Doe",
  taxId: "00000000000",
  items: [new br.Product({ description: "Software development", unitPrice: 5000.0 })],
});

const status = await client.consult("ACCESS_KEY...", {
  documentType: DocumentType.NFSE,
});

await client.cancel("ACCESS_KEY...", {
  documentType: DocumentType.NFSE,
  reason: "Typo",
});

// The PDF, as bytes, for either document type: the API draws the DANFE for an
// NF-e and the DANFSe for an NFS-e itself. The XML stays the legally valid document.
const document = await client.pdf("ACCESS_KEY...", {
  documentType: DocumentType.NFSE,
});
await writeFile("nota.pdf", document);

// Retries a submission that never reached the authorizer, or was rejected by
// it. Takes the invoice's local id — not an access key, since a failed
// submission never got one. Consumes quota exactly like a fresh issue().
await client.reissue("9f2c1e3a-4b5d-6e7f-8a9b-0c1d2e3f4a5b");

// NFE requires ncm/cfop on every item, plus the buyer's full recipientAddress:
await client.issue({
  documentType: DocumentType.NFE,
  clientName: "Buyer Company Ltd",
  taxId: "11111111111111",
  items: [
    new br.Product({
      description: "Test product",
      unitPrice: 100.0,
      ncm: "84713012",
      cfop: "5102",
    }),
  ],
  recipientAddress: new Address({
    street: "Avenida Atlantica",
    number: "500",
    neighborhood: "Copacabana",
    city: "Rio de Janeiro",
    state: "RJ",
    zipCode: "22010000",
  }),
  externalReference: "order-1234",
});
```

`externalReference` is your own id for the document — an order number, a ticket, up to 255 characters. It is stored as sent, returned on every read and webhook, and `GET /invoices?external_reference=` finds the document by it. Left out of the request when unset.

`recipientAddress` is an `Address` — the buyer's address. **On an NFE it is required**, with `street`, `number`, `neighborhood`, `city`, `state` and `zipCode`: it becomes `enderDest` on the wire and the SEFAZ rejects a partial one. `cityCode` (the 7-digit IBGE municipality code) may be left out — the API resolves it from `city` and `state`, and answers `CITY_NOT_FOUND` (422) when it cannot; send it yourself when the name is ambiguous. `state` is also what resolves `idDest` — a buyer in another state is emitted as an interstate operation automatically. **On an NFSE it is the tomador's address: optional, except when any item has `taxRetained: true`** (the ISSQN retained by the tomador, where the city authorizer refuses the document without it, `E0237`); then it is required with every field except `cityCode` — `street`, `number`, `neighborhood`, `city`, `state`, `zipCode`. In both cases a missing or incomplete address raises a `ValidationError` locally, before the request goes out. `street` and `neighborhood`, when given, must have at least 2 characters once trimmed — `Address` refuses a shorter one when it is built.

`items` is an array of `br.Product` — `description`/`amount` apply to any document type; `ncm`/`cfop` (plus everything else on `Product`: `cest`, tax groups, presumed credits...) are Brazil-specific and required per item for NFE, ignored for NFSE (a service isn't a physical good). `ncm` is the full 8 digits, or `00` for a service line — any other 2-digit chapter is refused with a `ValidationError` when the `Product` is built, since the SEFAZ rejects it with `777`. `barcode` (cEAN) is `"SEM GTIN"` or a GTIN of 8, 12, 13 or 14 digits whose GS1 check digit is right, also checked when the `Product` is built. `recopiNumber` must be the 20-digit RECOPI number; the SDK checks its two modulo-11 check digits (MOC §8.5) before sending. On an NFE, each `description` is at most 120 characters (the layout's `xProd`), checked by `issue()`; an NFSE description has no such limit. Every text an NFE sends — item fields, `clientName`, every `recipientAddress` field, observations, purchase order — must fit ISO-8859-1 (latin1): accents like `ç`/`ã` are fine, and so are tab, newline and CR, which the API folds into a space. Anything the NF-e cannot carry (emoji, CJK, Cyrillic…) is refused, and `issue()` names the first offending field before the request goes out; typographic quotes, dashes, ellipsis, bullet, `€` and `™` are converted by the API, so they are sent as given. NFSE text is not restricted.

## Discount, emission time, returns and buyers abroad

These `issue()` fields are optional, and each is left out of the request when unset, so a call that does not use them sends exactly what it sent before.

```ts
import { Direction, Purpose } from "@stackin-io/stackin-node-sdk";

// A discount on the whole document, spread by the API over the lines, and an
// explicit emission moment.
await client.issue({
  ...request,
  discount: 15.0,
  issuedAt: "2026-11-15T10:30:00-03:00",
});

// A buyer returning goods: an incoming NF-e that references the original.
await client.issue({
  ...request,
  purpose: Purpose.RETURN,
  direction: Direction.IN,
  referencedKeys: ["35260611111111111111550010000000011000000014"],
});

// A buyer abroad: no taxId, state EX with the BACEN country code, and where the
// goods leave Brazil.
await client.issue({
  documentType: DocumentType.NFE,
  clientName: "Acme Inc.",
  foreignId: "P1234567",
  items: [new br.Product({ description: "Couro", unitPrice: 900.0, ncm: "41071200", cfop: "7101" })],
  recipientAddress: new Address({
    street: "5th Avenue",
    number: "350",
    neighborhood: "Midtown",
    city: "New York",
    state: "EX",
    countryCode: "2496",
    countryName: "Estados Unidos",
  }),
  export: { exitState: "SP", place: "Porto de Santos", dispatchPlace: "Alfandega de Santos" },
});
```

| Field | Wire name | What it is |
|---|---|---|
| `discount` | `discount` | A discount on the whole document in BRL, at least 0; sent as a decimal string like `amount`. |
| `issuedAt` | `issued_at` | The emission moment. A `Date` is sent as its UTC instant (`toISOString()`); a string must be ISO 8601 with an offset (`Z` or `±hh:mm`), and one without is a `ValidationError` before the request. NF-e: at most 30 days back and 5 minutes ahead; NFS-e: never ahead. The API defaults it to now. |
| `purpose` | `purpose` | `Purpose.NORMAL`, `COMPLEMENTARY`, `ADJUSTMENT` or `RETURN` (finNFe). NF-e only; the API defaults to `NORMAL`. |
| `direction` | `direction` | `Direction.OUT` or `IN` (tpNF). `IN` is an incoming NF-e the company issues itself, a sale returned by the buyer say. NF-e only; the API defaults to `OUT`. |
| `referencedKeys` | `referenced_keys` | Access keys of the NF-e, NFC-e or CF-e this one refers to. Required for `COMPLEMENTARY` (exactly one) and, but for a few CFOPs, for `RETURN`. NF-e only. |
| `foreignId` | `foreign_id` | The passport or other document of a buyer abroad, 5 to 20 letters, digits or `:.+-/()`. May be left out. |
| `export` | `export` | `{ exitState, place, dispatchPlace? }`: the Brazilian state and place the goods leave from, and the customs facility. Required on an outgoing NF-e abroad. |
| `contingency` | `contingency` | NF-e only: `true` sends the document through the UF's contingency authorizer (SVC-AN or SVC-RS, `tpEmis` 6/7) for when its own is down. Sent only when `true`. |
| `contingencyStartedAt` | `contingency_started_at` | NF-e only, with `contingency`: when the issuer entered contingency (`dhCont`). A `Date` is sent as its UTC instant; a string must be ISO 8601 with a timezone offset, or it is a `ValidationError`. Defaults to the emission moment; the API refuses one later than it. Left out when unset. |
| `contingencyReason` | `contingency_reason` | NF-e only, with `contingency`: why (`xJust`), 15 to 256 characters; the API has a default. Left out when unset. |

A buyer abroad is `recipientAddress.state` = `"EX"`, NF-e only. There `taxId` is left out (the API refuses one, rejection 720), `zipCode` and `cityCode` may be left out (the API writes `9999999` / EXTERIOR), and `countryCode` — the BACEN country code, 1 to 4 digits, anything but 1058 — is required in their place, beside an optional `countryName`. The SDK does not check the BACEN code's check digit: the official table has countries whose digit does not close. Everywhere else `taxId` and `zipCode` stay required, and a missing one is a `ValidationError` before the request.

The SDK checks locally only what is unambiguous — types, the two enums, an `issuedAt` without an offset, `export` without `exitState` or `place`. The fiscal rules (the emission window, which purpose needs which keys, when `export` is due) belong to the API, which answers them by name.

### Fuel

A product sold under a fuel CFOP needs the NF-e fuel group (`comb`), or the SEFAZ answers 660. Set it as `fuel` on `br.Product`; it is sent under `product.br.fuel` with snake_case keys:

```ts
new br.Product({
  description: "Oleo diesel B S10",
  unitPrice: 6.29,
  quantity: 1000,
  unit: "L",
  ncm: "27101921",
  cfop: "5656",
  fuel: {
    anpCode: "820101034",
    anpDescription: "OLEO DIESEL B S10 - COMUM",
    consumerState: "SP",
    biodieselPercent: 14,
  },
});
```

`anpCode` (9 digits, from the ANP SIMP table), `anpDescription` and `consumerState` are required; `glpPercent`, `naturalGasNationalPercent`, `naturalGasImportedPercent`, `startingValue`, `codif`, `temperatureQuantity` and `biodieselPercent` are optional. Parts of the group `fuel` does not cover (CIDE, encerrante, origComb) still go through `extraGroups.comb` — but never both at once: a `Product` with `fuel` and `extraGroups.comb` is refused with a `ValidationError` when it is built.

### IBS/CBS

`ibsCbs` on `br.Product` is the Reforma Tributária group, sent as is under `product.br.ibs_cbs`. Fields that are not set are not sent.

On an **NF-e** send `cst` (3 digits), `classification` (the 6-digit cClassTrib), `rate_state`, `rate_city` and `rate_federal` (percent); `base` defaults to the item amount. `reduction_ibs` and `reduction_cbs` (0 to 100) are the cClassTrib's pRedIBS and pRedCBS — the API requires them for CST 011, 200 and 515 and refuses them for any other, and checks the range. The three rates are optional in the type, and which of them a document type requires is the API's rule, not the SDK's:

```ts
new br.Product({
  description: "Arroz",
  unitPrice: 100.0,
  ncm: "10063021",
  cfop: "5102",
  ibsCbs: {
    cst: "200",
    classification: "200003",
    rate_state: 0.1,
    rate_city: 0.0,
    rate_federal: 0.9,
    reduction_ibs: 60,
    reduction_cbs: 60,
  },
});
```

On an **NFS-e** send `cst`, `classification` and `operation_indicator` (cIndOp, 6 digits, checked locally; mandatory on a production NFS-e), plus the optional groups `personal_use`, `government`, `referenced_nfse`, `recipient`, `real_estate`, `movable_goods`, `regular_taxation`, `deferral` and `presumed_credit`, each named as the API names it (snake_case inside `ibsCbs`) and checked for its own shape. The API refuses the rates, `base` and the reductions there. A company on the ME/EPP Simples Nacional needs `simplesApuracaoIbsCbs` set to `3` (see `Company.update`) for the NFS-e IBS/CBS group:

```ts
new br.Product({
  description: "Consultoria",
  unitPrice: 100.0,
  serviceCode: "01.07.00",
  nbs: "1.1502.10.00",
  ibsCbs: {
    cst: "000",
    classification: "000001",
    operation_indicator: "010101",
  },
});
```

`nbs` is the NBS code of the service (nine digits or dotted), a field of the line beside `serviceCode`, not of `product`. NFS-e only. The API requires it on a line that carries `ibsCbs` (`NBS_REQUIRED`) and refuses an unknown code (`NBS_UNKNOWN`), both as an ordinary `APIError`; the SDK sends it as given and leaves it out when unset. Catalog items take `nbs`, `municipalServiceCode` and `internalCode` too (`items.upsert`, `items.update`).

### NF-e transport and carrier

`transport` on `issue()` and `validate()` is NF-e only and left out of the body when unset. `freightMode` is `"0"`, `"1"`, `"2"`, `"3"`, `"4"` or `"9"` (modFrete); `carrier` writes `transp/transporta` from API 0.128.0 on:

```ts
await client.issue({
  ...request,
  transport: {
    freightMode: "0",
    carrier: {
      taxId: "11222333000181",
      name: "Transportes Exemplo Ltda",
      stateRegistration: "251234567",
      address: "Rua das Cargas, 100, Centro",
      city: "Joinville",
      state: "SC",
    },
  },
});
```

| Field | Wire name | What it is |
|---|---|---|
| `carrier.taxId` | `tax_id` | CNPJ or CPF, with or without punctuation. Left out for a carrier abroad (`state` `"EX"`). |
| `carrier.name` | `name` | 2 to 60 characters. |
| `carrier.stateRegistration` | `state_registration` | 2 to 14 digits, or `ISENTO`. Needs `state`. |
| `carrier.address` | `address` | One line, 1 to 60 characters. |
| `carrier.city` | `city` | 1 to 60 characters. |
| `carrier.state` | `state` | One of the 27 states, or `EX`. |

Every carrier field is optional and the unset ones are left out; an empty `carrier` is a `ValidationError` before the request. Nothing is inferred. The API answers `CARRIER_STATE_REQUIRED` (`stateRegistration` without `state`), `CARRIER_NOT_ALLOWED_WITHOUT_TRANSPORT` (`freightMode` `"9"`), `CARRIER_IS_NOT_THE_SENDER` (`freightMode` `"3"` with another carrier than the sender) and `CARRIER_IS_NOT_THE_RECEIVER` (`freightMode` `"4"` with another carrier than the recipient).

### NF-e fields of the tax reform

These optional fields mirror the ones the API takes for the tax reform; each is left out of the body when unset, and the SDK sends only what you set. Every one is NF-e only. The API accepts them in homologation, except `supplyPlaceIndicator`; in production `issuerIbsCbsRegime`, `paymentLinks`, `simplesActivity`, `netUnitPrice`, `netAmount` and `ibsCbs.simples_national` are refused with `FIELD_NOT_IN_PRODUCTION_YET` before 2026-12-14 (Brasília). `advancePaymentKeys`, `issuerSuframaRegistration` and `referencedDocument` reach production now.

On `issue()` and `validate()`:

| Field | Wire name | What it is |
|---|---|---|
| `supplyPlaceIndicator` | `supply_place_indicator` | cIndOp, reserved: leave it out. The API accepts no value on an NF-e today, because the only two codes the national table allows there, `010104` and `010105`, need the `retirada` group, which the API does not write; any other code answers `SUPPLY_PLACE_NOT_ALLOWED_IN_NFE`. |
| `advancePaymentKeys` | `advance_payment_keys` | Access keys of the NF-e that billed advance payments this one settles, 1 to 99, none twice. |
| `issuerIbsCbsRegime` | `issuer_ibs_cbs_regime` | tpRegimeIBSCBS, as NT 2026.005 item 2.1 defines it: `"1"` a Simples Nacional issuer (CRT 1 or 2) that opted for the regular IBS/CBS regime; `"2"` a regime normal issuer (CRT 3) with a pending Simples Nacional option (CRT 1), not in the regular IBS/CBS regime; `"3"` a regime normal issuer (CRT 3) with a pending Simples Nacional option over the gross revenue sublimit (CRT 2), not in the regular regime; `"4"` a regime normal issuer (CRT 3) with a pending Simples Nacional option (moving to CRT 1 or 2) that opted for the regular regime. Left out for a Simples Nacional issuer outside the regular regime (`IBS_CBS_REGIME_DOES_NOT_FIT_CRT`). |
| `issuerSuframaRegistration` | `issuer_suframa_registration` | ISUFEmit, 8 or 9 digits. |
| `governmentPurchase` | `government_purchase` | ide/gCompraGov, `{ entityType, operationType, previousDocumentKeys?, reducerExempt? }`: `entityType` 1 to 6 (tpEnteGov), `operationType` 1 to 4 (tpOperGov), `previousDocumentKeys` the issuer's earlier NF-e (exactly one with `operationType` 2, 1 to 99 with 3, none with 1 and 4), `reducerExempt: true` writes pRedutor 0. The ordinary rates go in each line's `ibsCbs`; the API applies the reducer. Production on notes issued from 2027-01-01. |
| `paymentLinks` | `payment_links` | gPgtoVinc, 1 to 99 of `{ transactionId, method, receiverTaxId, pspTaxIdRoot }`: the transaction id (2 to 35 characters, unique), the payment method code (two digits), the CNPJ that received it (alphanumeric accepted) and the first 8 characters of the payment service provider's CNPJ. |

On `br.Product`, sent under `product.br`:

| Field | Wire name | What it is |
|---|---|---|
| `simplesActivity` | `simples_activity` | cAtivSN: `"01"`, `"02"`, `"03"`, `"04"` or `"90"`. Only for CRT 1 or 2, or CRT 3 with `issuerIbsCbsRegime` 2 to 4 (`SIMPLES_ACTIVITY_NOT_ALLOWED`). |
| `netUnitPrice`, `netAmount` | `net_unit_price`, `net_amount` | vUnComLiq and vProdLiq, the price and the line value without taxes. Sent as a pair, or the `Product` is refused; on a normal note `netAmount` must equal `netUnitPrice` times `quantity` within 0.01 (`NET_AMOUNT_MISMATCH`). |
| `referencedDocument` | `referenced_document` | DFeReferenciado, `{ accessKey, itemNumber? }`: the item of another document the line refers to, any model, `itemNumber` 1 to 990. Not together with `referencedKeys`. |
| `productIdentification` | `product_identification` | identProd, `{ type?, code?, codes?, automotive? }`: `type` is tpIdentProd (`"01"` RENAVAM, `"02"` TIE/PRPM, `"03"` RAB, `"04"` IMEI, `"05"` serial number, `"90"`, `"91"`, `"99"`), `code` one identifier of 2 to 50 characters, `codes` 1 to 500 of them for a line with several units (one IMEI per phone). `code` or `codes`, not both; every type but `"91"` and `"99"` needs one. Not with `fuel`, `recopiNumber` or a veicProd, med, arma or comb extra group. |
| `ibsCbs.simples_national` | `ibs_cbs.simples_national` | gTribSN, `{ ibs_rate?, cbs_rate }` in percent, 0 to 100. Which issuers need or refuse `ibs_rate` and the other rates follows NT 2026.005, and is the API's to check. |

```ts
await client.issue({
  documentType: DocumentType.NFE,
  clientName: "Maria Silva",
  taxId: "12345678909",
  recipientAddress,
  issuerIbsCbsRegime: "2",
  paymentLinks: [
    {
      transactionId: "TX-1",
      method: "17",
      receiverTaxId: "11222333000181",
      pspTaxIdRoot: "11222333",
    },
  ],
  items: [
    new br.Product({
      description: "Cafe",
      unitPrice: 10,
      ncm: "09012100",
      cfop: "5102",
      simplesActivity: "01",
      netUnitPrice: 9.5,
      netAmount: 9.5,
      ibsCbs: {
        cst: "000",
        classification: "000001",
        simples_national: { ibs_rate: 0.1, cbs_rate: 0.9 },
      },
    }),
  ],
});
```

The SDK checks each field's own shape (patterns, lengths, ranges, code sets, duplicates); the access key's check digit, the CNPJ check digits and every rule between fields and the issuer's regime are the API's, answered as an `APIError`.

### NFS-e fields beyond the lines

`issue()` and `validate()` take, for an NFS-e only and each left out of the body when unset, `nfse` (an `NfseDetails`), `recipientMunicipalRegistration` (toma/IM, up to 15 letters or digits) and, for a recipient abroad, `foreignIdMissingReason` (`1` exempt from a NIF, `2` not required) instead of `foreignId`. A `br.Product` takes `municipalServiceCode` (cTribMun, three digits), `internalCode` (cIntContrib, up to 20 letters or digits) and `conditionalDiscount` (BRL, at most 2 decimal places). The recipient `Address` takes `complement` and, for state `EX`, `countryIso2` (ISO alpha-2), `postalCode` and `province`; a `complement` the document cannot carry is left out by the API with the warning `RECIPIENT_COMPLEMENT_OMITTED`.

`NfseDetails` holds `approximateTaxes`, `competenceDate` (`YYYY-MM-DD`), `serviceCityCode` or `serviceCountryCode`, `iss`, `federal`, `deductions`, `substitution`, `construction`, `event`, `references`, `provider` (an `NfseProvider`: the company's `caepf`, `phone` and `email`), `recipientCaepf` (toma/CAEPF, 14 digits), `intermediary` and `foreignTrade`, in camelCase, sent as the API's snake_case. Amounts and percentages take a number or a decimal string and go out as strings. An NFS-e takes one line: more is refused 422 `NFSE_SINGLE_ITEM`. The SDK checks each field's own shape (patterns, lengths, ranges, code sets) and refuses an unknown field with a `ValidationError`; which groups may travel together, and the MEI, Simples and layout rules, are the API's, answered as an `APIError`. The answer's `warnings` carry what did not stop the issuance (such as `APPROXIMATE_TAXES_MISSING` and the `*_RECOMMENDED` codes), and the invoice detail returns the stored `nfse` and `substituted_by_invoice_id`. `foreignTrade` also takes, for the NT 009 homologation layout, `invoiceNumber` (nFatura, up to 20 digits), `invoiceAmount` (vFatura), `importDuimp` (nDUIMP, 15 characters), `exportDue` (nDUE, 14 characters) and `exchangeContract` (nContCambio, up to 20 digits); `deductions` takes `foreignTradeAdjustment` (a signed amount, never 0, only with `iss.taxation` `"export"`, and it may be sent alone). On a `br.Product`, `ibsCbs.condominium` (`{ original_due_date, charges, discounts? }`, snake_case like the rest of `ibsCbs`) carries the charges of a condominium service, cTribNac 99.05 only. The production layout refuses all of these (`FOREIGN_TRADE_FIELD_LAYOUT_UNSUPPORTED`, `DEDUCTIONS_LAYOUT_UNSUPPORTED`, `IBS_CBS_FIELD_LAYOUT_UNSUPPORTED`), so use them in homologation only. With `temporaryGoods` 2 the `foreignTrade` group needs `importDeclaration` (production layout) or `importDuimp` (homologation layout), with 3 it needs `exportRegistration` or `exportDue`, and with 1 it takes none of the four; the SDK refuses a group that breaks this before the request (E0352, E0354, E0356). A deduction document also takes `otherDfe` (an `OtherDfe` with `key` and `description`) for a national-repository document that is not an NFS-e, NF-e or CT-e; the API accepts it only in the homologation layout.

```ts
await client.issue({
  documentType: DocumentType.NFSE,
  clientName: "Maria Silva",
  taxId: "12345678909",
  recipientMunicipalRegistration: "123456",
  items: [
    new br.Product({
      description: "Consultoria",
      unitPrice: 1500,
      serviceCode: "01.07",
      nbs: "1.1502.10.00",
      municipalServiceCode: "001",
      conditionalDiscount: 50,
    }),
  ],
  nfse: {
    competenceDate: "2026-11-01",
    approximateTaxes: { federalPercent: 13.45, statePercent: 0, municipalPercent: 2 },
    iss: { rate: 2.5, retention: "none" },
  },
});
```

An MEI cannot state `municipalServiceCode`, `iss.rate`, `federal`, `deductions`, a `specialTaxRegime` other than `0` or `approximateTaxes.simplesPercent`; the API refuses each (for instance `MUNICIPAL_SERVICE_CODE_NOT_FOR_MEI`, `DEDUCTIONS_NOT_FOR_MEI`, `FEDERAL_TAXES_NOT_FOR_MEI`). `Company.update({ fiscalFields })` also takes the company's defaults for these: `approximateTaxSimplesPercent`, `approximateTaxFederalPercent`, `approximateTaxStatePercent`, `approximateTaxMunicipalPercent`, `municipalRegistration`, `specialTaxRegime` (0 to 6 or 9) and `issRate`, as strings.

### Simulating IBS/CBS

`FiscalReference.calculateIbsCbs(request, { company })` calls `POST /ibs-cbs/calculate` and answers what the NF-e IBS/CBS group would carry for the items. It is a simulation: nothing is issued, stored or sent to a tax authority. It needs the `invoice:read` scope and no company.

```ts
import { FiscalReference } from "@stackin-io/stackin-node-sdk";

const calc = await new FiscalReference({ apiKey: "..." }).calculateIbsCbs({
  operationDate: "2026-03-10",
  items: [{ cst: "000", classification: "000001", amount: 100 }],
});

calc.items[0].amounts.ibs; // "0.10"
calc.total.cbs; // "0.90"
```

`items` takes 1 to 990 entries, each with `cst`, `classification` and `amount` or `base`, plus optional `rateState`, `rateCity`, `rateFederal`, `reductionIbs` and `reductionCbs`. `documentType` (`"nfe"` by default, `"nfce"` or `"nfse"`) only picks the model the classification is checked for: the amounts are always the NF-e's, and an NFS-e's are computed by the Sefin Nacional. `rates` (`rateState`, `rateCity`, `rateFederal`) applies to every item and an item's own rate wins. With no rates in 2026 the API uses the official ones (CBS 0.9%, IBS UF 0.1%, IBS Mun 0%); in any other year it answers 422 `IBS_CBS_RATES_REQUIRED` as an `APIError`.

Only set fields are sent. The patterns, ranges and the amount-or-base rule are checked locally with a `ValidationError`. The response is typed (`IbsCbsCalculation`, `IbsCbsCalculatedItem`, `IbsCbsIndicators`, `IbsCbsAppliedRates`, `IbsCbsAmounts`); money and rates stay decimal strings exactly as the API sends them, and fields a newer API adds come through untouched. `rates_source` is `"caller"` for the rates you sent, `"official_2026"` or `"official_2027"` for the official ones of the operation date's year, and `null` when the item has no group.

## Retrying safely

Issuing is the one call you must not repeat blindly. If the response is lost — a
timeout, a dropped connection — the document may well have been authorized, and a
second attempt issues a **second** fiscal document: another credit, another number
burned, and undoing it means cancelling, which has a deadline.

Pass an idempotency key to make the retry safe:

```ts
const key = randomUUID();

const result = await invoice.issue({
  documentType: DocumentType.NFSE,
  clientName: "Maria Silva",
  taxId: "12345678909",
  items: [new br.Product({ description: "Consultoria", unitPrice: 1500.0 })],
  idempotencyKey: key,
});
```

Retry with the **same key and the same body** and you get the first response back,
replayed — no second document, no credit consumed. Reissue takes the same argument.

| Situation | What the API does |
|---|---|
| New key | issues normally, records the response |
| Same key, same body | replays the recorded response |
| Same key, different body | API error 422 |
| Same key, first call still running | API error 409 |
| Previous attempt failed | key is released — the retry issues |
| Key older than 24 hours | treated as new |

Generate the key yourself and keep it for as long as you might retry — one UUID per
business event, not per HTTP call. The SDK never generates one, because a key minted
per call would protect nothing, and because two genuinely separate invoices for the
same customer and amount on the same day are a normal thing to issue.

## Activity warnings

`issue()` answers the result map plus a `warnings` list, always present and empty when there is nothing to report. Each entry is `{ code, message, field }` (`field` is `null` when there is none) and reports an activity finding: `MEI_ACTIVITY_NOT_ALLOWED`, `ACTIVITY_NOT_REGISTERED` or `MEI_NO_ICMS_ACTIVITY`. `reissue()` is unchanged.

```ts
const result = await client.issue({ ...request, acceptLanguage: "pt-BR" });
for (const warning of result.warnings as { code: string; message: string; field: string | null }[]) {
  console.log(warning.code, warning.field, warning.message);
}
```

`acceptLanguage` (`pt-BR`, `en` or `es`; the API falls back to English) localizes the warning messages on `issue()` and `validate()`. It is sent as the `Accept-Language` header only, never in the body, and the header is omitted when it is unset.

The company owner can make the API refuse these two findings, `MEI_ACTIVITY_NOT_ALLOWED` and `ACTIVITY_NOT_REGISTERED`, with a 422 instead of a warning: `new Company({ ... }).update({ blockActivityMismatch: true })`. `false` turns it back off.

## Checking a request before issuing it

`validate()` takes the same request as `issue()` and runs every check that happens before the authorizer, without sending anything: no number is taken, nothing is stored or charged, and an `idempotencyKey` is ignored.

```ts
const result = await client.validate(request); // the request you would pass to issue()
if (!result.valid) {
  for (const finding of result.errors) {
    console.log(finding.code, finding.field, finding.message, finding.sefaz_rejection);
  }
}
result.warnings; // [{ code, message, field }]: defaults and activity findings
```

It answers `{ valid, errors, warnings }` both when the request would pass and when the rules refuse it (a 422 with `valid: false`). Each finding has `code`, `field` (null for a blocker of the company itself, such as the certificate), `message` and, when there is one, `sefaz_rejection`, `expected`, `received` and `fix_url`. Anything else, such as a malformed body, a client or item the company does not have, a bad key or a rate limit, raises as usual. The authorizer can still reject what passes here on what only it knows.

## When an NFS-e answer is lost

An `OUTCOME_UNKNOWN` error means the request was sent and no answer came back. Its `documentId` is the DPS id: ask the authority whether it holds the note.

```ts
try {
  await client.issue(request);
} catch (error) {
  if (error instanceof APIError && error.code === "OUTCOME_UNKNOWN" && error.documentId) {
    const note = await client.consultByDps(error.documentId);
    // note.status may be "cancelled"; a 404 means nothing was issued
  }
}
```

`consultByDps()` answers what `consult()` does. A 400 means the id is not this company's; a 404 means the authority holds no note for it.

## Correcting a document

Some mistakes don't need a cancellation. A wrong product name, wrong
transport details, a typo in the extra information — a **CC-e** (carta de
correção) fixes those, and it is free: no new credit, no burned series
number, no reissue.

```ts
const result = await invoice.correct(
  "35240912345678000199550010000000011000000017",
  {
    documentType: DocumentType.NFE,
    correction: "Transportadora corrigida para Rapido Ltda",
  }
);
```

The correction text is 15 to 1000 characters, checked locally before the call.

What a CC-e **cannot** fix: anything that changes the tax owed (base, rate,
price, quantity, totals), the buyer or the seller, or the issue date. Those
still mean cancelling and reissuing. The API sends the legally fixed wording
that says exactly this, attached to every correction.

The original document does not change — the CC-e is an event attached to it, and
the authorized XML stays as it was. A document accepts at most 20 of them, and
they are numbered for you.

**NF-e only.** NFS-e has no correction letter — cancel and reissue an NFS-e
instead. The access key already tells them apart (an NF-e access key is 44
characters, an NFS-e key 50 characters), so `correct()` refuses a key that is not
an NF-e access key locally, before the call, with a `ValidationError`:
`correct is NFe only. NFSe has no correction letter — cancel and reissue
instead.` An NF-e key is all digits except the issuer CNPJ's first 12
positions, which may be uppercase letters once the CNPJ is alphanumeric (from
July 2026). What only the API can know stays an `APIError`: an NF-e key sent
with `documentType: DocumentType.NFSE`, or one for a document the API does not
hold, comes back as a `409`.

## Invalidating unused numbers

NF-e numbering is sequential and the SEFAZ expects it to have no gaps. A number
gets reserved the moment issuing starts, so a submission that fails afterwards —
a rejection, a timeout — leaves a hole in the series. Reporting that range is how
you close it.

```ts
const result = await invoice.invalidate({
  series: "1",
  numberStart: 10,
  numberEnd: 12,
  reason: "Numeracao reservada e nao utilizada por falha no ERP",
});
```

The reason is 15 to 255 characters and the range is inclusive; both are checked
locally, as is `number_end` not being below `number_start`.

A number that already reached the authorizer can't be invalidated. The API checks
its own records first and answers `409` naming the offending numbers, without a
round trip — and the authorizer checks again for what we can't see from here.

**NF-e only**, and it takes no access key: there is no document to point at.

Ranges already reported are listed, a page at a time, with the SEFAZ `status` and
`protocol` of each — read it before reporting the same range twice:

```ts
const page = await invoice.invalidations({ limit: 20 });
```

## Before the first document, and after a refusal

```ts
const ready = await client.readiness(); // GET /company
if (!ready.ready) {
  console.log(ready.missing); // certificate, certificate_expired, certificate_unreadable, address, state_registration, plan
  console.log(ready.by_document_type, ready.fix_url);
}

const why = await client.rejection(invoiceId); // a rejected document, by its local id
console.log(why.code, why.explanation, why.steps, why.suggested);

const stats = await client.stats({ days: 7 }); // totals, by type and status, this week against the last
```

`readiness()` says whether the company can issue right now and, when it cannot,
what is missing, plus the certificate's expiry, the tax regime (CRT) and the
default série per document type. `by_document_type` breaks it down per `nfe` and
`nfse` (`ready`, `missing`, `warnings`; an `address` issue lists its `fields`),
`fix_url` is the dashboard screen for the first blocker (null when nothing
blocks) and `suggested_fiscal_fields` is what the CNPJ registry suggests where
it differs from what the company holds — a suggestion, never applied. `rejection()` reads the authorizer's answer
(`submissions()` has it raw) in plain words, with the field to fix and, when there
is one, a suggested value; a document that is not rejected is an `APIError` 409.
`stats()` takes `days` from 1 to 365 (the API's default 30), checked locally.

### Fix the issuer

```ts
import { Company } from "@stackin-io/stackin-node-sdk";

const company = new Company({ apiKey: process.env.STACKIN_API_KEY! });
const fixed = await company.update({
  address: { municipalityCode: "3550308", zipCode: "01310-100" },
  fiscalFields: { taxRegime: "1", simplesNacional: "3" }, // the owner's alone
}); // PATCH /company
console.log(fixed.ready, fixed.missing, fixed.address, fixed.fiscal_fields);
```

`update()` fixes what `readiness()` reports missing and answers the same fields,
plus the stored `address` and `fiscal_fields`, so no second call is needed. Only
what is given is sent. `address` takes `street`, `number`, `neighborhood`,
`municipalityCode` (7-digit IBGE, a city in the company's state),
`municipalityName` (derived from the code when left out) and `zipCode` (8
digits, a mask is stripped) — no `complement`, and `state` changes only in the
dashboard; any other key is a `ValidationError`. `fiscalFields` (`taxRegime`
1–4, `simplesNacional` 1–3, `simplesApuracao` 1–3, `simplesApuracaoIbsCbs` 1 or 3, `stateRegistration`,
`serviceCode`, and for an NFS-e `municipalRegistration`, `specialTaxRegime`, `issRate` and the four `approximateTax*Percent`) and `blockActivityMismatch` (a boolean, see Activity warnings) are the owner's alone: anyone else gets an `APIError` 403. An
OAuth token needs `company:write` (`InsufficientPermissionError` without it); a
503 means the city could not be checked right now and nothing was written.

Two more settings are the owner's alone:

```ts
await company.update({
  receivedSyncEnabled: false, // stop reading received NF-e
  fiscalFields: { nfseRecipientCpfAddress: "0" }, // leave a CPF recipient's address out of the NFS-e
});
```

`receivedSyncEnabled: false` stops every read of received NF-e: nothing new is stored or
billed, and the notes already received stay listed. `true` resumes from where it stopped.
`nfseRecipientCpfAddress` is `"1"` to send the address of a recipient identified by CPF
(the default), `"0"` to leave it out and `""` to clear the setting; it is still sent when the
recipient withholds the ISS or the IBS/CBS group places the supply at the recipient's address.
`ibsCbsOnly` is `"1"` for a company that pays IBS/CBS but not ICMS and has no inscrição estadual: its NF-e goes out without the issuer's IE and without an ICMS group, needs a CNPJ and `ibsCbs` on every item, and has no contingency. It is ignored while `stateRegistration` holds a number; `"0"` or `""` turns it off.
`readiness()` answers both as stored: `received_sync_enabled` and `fiscal_fields`.

### Reading the issuer

```ts
const profile = await company.nfseProfile({ serviceCode: "1.07", competenceDate: "2026-12-01" });
const counters = await company.documentCounters(); // next number per document type and série
const apps = await company.connectedApps();        // apps authorized on the company, their scopes and expiry
```

`nfseProfile()` says which NFS-e fields and settings the company may fill; `serviceCode` defaults to the company's and `competenceDate` (`YYYY-MM-DD`) to today in its city. `documentCounters()` and `connectedApps()` answer plain lists. Who approved an app is dashboard-only. On an OAuth credential all three need `invoice:read`.

### Setting the next number

When the numbers were already used elsewhere, the owner sets the next one:

```ts
await company.setDocumentCounter({ documentType: DocumentType.NFE, series: "1", nextNumber: 1501 });
// PUT /company/document-counters: { document_type: "nfe", series: "1", next_number: 1501 }
```

`nextNumber` (1 to 999999999) replaces the current one, higher or lower, and is not checked against the authority. `series` (1 to 3 characters) defaults to `"1"`. The counter is shared by homologation and production. Anyone but the company owner gets an `APIError` 403, and an OAuth token needs `company:write`.

## Suggesting a classification

```ts
const suggestion = await client.classify({
  description: "Cerveja artesanal IPA 500ml",
  documentType: DocumentType.NFE,
  recipientState: "SP",
  answers: { purpose: "resale" }, // optional, from missing_information
});
const best = suggestion.primary_candidate; // ncm, cfop, cst/csosn, cest, confidence
```

**A suggestion, never a decision.** Every code in a candidate is read from the
published tables, but the NCM and CFOP decide the tax owed: show it, have someone
confirm it, and only then put it on an item. `missing_information` lists what
would settle it; answer through `answers` and ask again. `description` is 3 to
500 characters, checked locally.

`answers` takes `origin` — `"resale"` or `"own_production"` — to settle an NF-e's CFOP: a
resold product is `x102`, the company's own production `x101`. When the description does
not say which, `missing_information` asks for it. `classify()` takes `acceptLanguage`
(`pt-BR`, `en` or `es`), sent as the `Accept-Language` header only.

## Documents issued against you

Everything above serves the **issuer**. These two serve the **recipient**: what
suppliers billed to this CNPJ, and the formal answer to it.

Reading the list never calls the SEFAZ. The API collects on a schedule, every six
hours, and `syncReceived()` asks it to collect now. After a read that finds
nothing more, the SEFAZ makes the CNPJ wait one hour before asking again; a sync
inside that wait is refused with a `RateLimitedError` (429, `code`
`DISTRIBUTION_COOLDOWN`) whose `retryAt` and `retryAfter` say when to come back.

The first 50 received documents a month are included in every plan; each one
after that takes R$ 0,05 from the account credit. Some existing accounts are
exempt, and `usage().received_free` says whether yours is.

Besides `data`, the page carries a `sync` object that says how fresh the list is:

| Field | Meaning |
|---|---|
| `status` | `ok` (the last read worked), `cooling_down` (the SEFAZ asked for a wait), `failing` (reads keep failing) or `never` (nothing read yet: no certificate, or the first sweep is pending) |
| `next_sync_at` | no read is allowed before this instant (UTC) |
| `competing_reader` | `true` when the SEFAZ blocks the reads because another system reads the same CNPJ with the same certificate |
| `hint` | the usual cause and what to do, in the language of `acceptLanguage` (`pt-BR`, `en` or `es`) |

`received()` takes `acceptLanguage` for the `hint`; `last_synced_at`, `failing_since`, `error_code`, `error_message` and `gaps_pending` come in the same object.

```typescript
import { Manifestation } from "@stackin-io/stackin-node-sdk";

const page = await client.received({ limit: 20, acceptLanguage: "en" });
console.log(page.total);
console.log(page.sync);

const sync = await client.syncReceived();
console.log(sync.stored, sync.next_sync_at);

await client.manifest(accessKey, { manifestation: Manifestation.CIENCIA });
await client.manifest(accessKey, {
  manifestation: Manifestation.OPERACAO_NAO_REALIZADA,
  reason: "Mercadoria nunca chegou ao endereco",
});
```

Before you answer a document the SEFAZ sends only a **summary** (`resNFe`): access
key, issuer, amount, date. The **full document** (`nfeProc`) arrives after a
manifestation, and the `schema` field on each row says which one you hold.

The four answers are `210200` Confirmação da Operação, `210210` Ciência da
Operação, `210220` Desconhecimento da Operação and `210240` Operação não
Realizada. Only the last one takes a reason, and it requires one — both rules are
checked locally, before the request goes out, because a round trip to be told a
fixed rule is a round trip wasted.

### Reading the XML of a received document

```ts
const xml = await client.receivedXml("35260100000000000000550010000000011000000011");
// Uint8Array: the procNFe, as sent, never decoded
```

Only a document the SEFAZ released in full has an XML. A summary answers `ReceivedXmlNotAvailableError` (409, `code` `RECEIVED_XML_NOT_AVAILABLE`): manifest it with `manifest()` and read again. Reading is never billed; a 402 is a `PaymentRequiredError` with `code` `RECEIVED_PAYMENT_REQUIRED`.

### Reading the issued XML, and a received document up close

```ts
const xml = await client.xml("ACCESS_KEY...", { documentType: DocumentType.NFE });
// string: the nfeProc (NF-e) or what the ADN returned (NFS-e), read from what was stored

const stats = await client.receivedStats({ days: 90 });   // 1 to 365, default 30
const detail = await client.receivedDetail("RECEIVED_ID");   // the id received() lists
const danfe = await client.receivedPdf("RECEIVED_ID");         // Uint8Array
```

`xml()` needs the `documentType`, like `pdf()`, and never calls the authorizer. `receivedDetail()` and `receivedPdf()` take the `id` that `received()` returns, not the access key; the PDF is a 404 `APIError` until the full document arrived, and a 402 is a `PaymentRequiredError`. On an OAuth credential all of them need `invoice:read`.

## Looking up a code, or who a CNPJ belongs to

Two more clients, for the tables an issuer reads while filling a document. Neither writes anything.

```ts
import { FiscalReference, Taxpayer } from "@stackin-io/stackin-node-sdk";

const ref = new FiscalReference({ apiKey: "..." });   // country "BR" by default

await ref.ncm.get("84716052");                        // one code
await ref.ncm.search({ term: "teclado", limit: 5 });  // a page of matches
await ref.cfop.get("5102");
await ref.kinds();                                    // what this country has
await ref.kind("ibs_cbs_class").get("000001");        // any kind, named or not
await ref.search({ term: "teclado" });                // every kind at once

await new Taxpayer({ apiKey: "..." }).get("00000000000191");
```

`cfop`, `ncm`, `cest`, `cst`, `csosn`, `issService`, `icmsFuel` and `ibsCbsClass` have accessors. **`kind(name)` reaches anything else**, including a classification published after this release — ask `kinds()` rather than trusting this list.

`nbsSuggestions(serviceCode)` answers the NBS codes NFS-e Anexo VIII pairs with a service code (`1.07`, `1.03.02` or `010302`), as an `NbsSuggestions` whose `suggestions` each carry `nbs`, `description`, `operation_indicator` and `ibs_cbs_classification` for a line's `nbs` and `ibsCbs`, and, when the official cClassTrib table has them, `classification_name`, `classification_cst` (for `ibsCbs.cst`), `reduction_ibs` and `reduction_cbs` (percent reductions, `null` when the table gives none), `legal_reference` (the LC 214/2025 article), `incidence` (where Anexo VIII says the IBS is due) and `operation_variants`, the cIndOp for the same operation when it is not onerous or the acquirer is abroad (`onerous_domestic`, `onerous_abroad`, `free_domestic`, `free_abroad`). They are suggestions only: nothing is applied unless you send it.

```ts
const { suggestions } = await ref.nbsSuggestions("1.07");
const [found] = suggestions;
console.log(found.classification_cst, found.reduction_ibs, found.legal_reference);
console.log(found.operation_variants?.free_abroad);
```

`cities(name, { state })` lists the municipalities whose name starts with `name`, at most 20, each with its IBGE `code` — issuing resolves `cityCode` by itself, so this is for a name that matches more than one:

```ts
await ref.cities("santa rita", { state: "SP" }); // [{ country: "BR", code: "...", name: "...", state: "SP" }]
```

The reference data behind the dashboard's forms is on the same client, all plain lists but the CEP:

```ts
await ref.countries();                         // countries a company can be registered under
await ref.subdivisions("BR");                  // that country's states
await ref.fiscalFields("BR");                  // what Company.update's fiscalFields takes
await ref.itemFields("nfse");                  // the per-item fields of nfe or nfse
await ref.postalCode("01310-100");             // street, neighbourhood, IBGE city code, state
```

`postalCode()` strips a mask and refuses anything but 8 digits locally; an unknown CEP is an `APIError` 404, so type the address by hand.

`metadata` comes back as the API sends it and differs per kind: `utrib` on an NCM, `ncm_code` on a CEST, `tax_type` on a CST, `null` on an ISS service.

Three things worth knowing before you loop:

- **These share the invoice read allowance** — 600 calls a minute per key, the same bucket `consult()`, `history()`, `received()` and `pdf()` draw from. One `search()` page beats N `get()` calls.
- **Ordering is fixed** (kind, then code, ascending). Unlike `history()`, `SearchQuery` has no `sortBy`/`orderBy`.
- **A 404 from `Taxpayer` does not mean the company does not exist.** That registry reloads monthly, so a recently registered CNPJ is simply not in it yet. Do not build a validation rule on it.

`Taxpayer` has one method and keeps one: the registry holds the names and addresses of real people, so there is no search over it, by design.

## Saved clients

The company keeps the recipients it issues to. A successful issuance saves a new recipient on its own; `Clients` reads and edits them, and `issue({ clientId })` issues to one without retyping it.

```ts
import {
  ClientAlreadyExistsError,
  Clients,
  DocumentType,
  Invoice,
} from "@stackin-io/stackin-node-sdk";

const clients = new Clients({ apiKey: "..." });

await clients.list({ search: "acme", limit: 20 }); // active ones, by name
await clients.list({ isActive: false }); // the deactivated ones

let acme;
try {
  acme = await clients.create({ name: "ACME Ltda", taxId: "11.222.333/0001-81" });
} catch (error) {
  if (!(error instanceof ClientAlreadyExistsError)) throw error;
  acme = await clients.get(error.clientId); // it was there already
}
const id = String(acme.id);

await clients.update(id, { phone: "+5511999999999", notes: null }); // null clears
await clients.deactivate(id); // kept, hidden from list()
await clients.reactivate(id);
await clients.erase(id); // gone for good (erasure request)

await new Invoice({ apiKey: "..." }).issue({
  documentType: DocumentType.NFSE,
  clientId: id, // name, taxId, address from it
  items: [/* ... */],
});
```

- `list()` filters by `search` (part of the name, the tax id masked or not, or the foreign id), `source` (`manual`, `issued`, `issuance`) and `isActive` (the API lists active clients when it is left out), and pages with `limit`/`offset`. `sortBy` takes `name`, `last_used_at`, `created_at` or `uses_count`.
- `update()` sends only the keys present; `address` replaces the whole address. The API checks the client as a whole, so clearing a Brazilian client's `taxId` is refused like a create without one.
- On `issue()`, the client fills whichever of `clientName`, `taxId`, `foreignId` and `recipientAddress` are left out; the ones given win. The client's e-mail and phone likewise fill `clientEmail` and `clientPhone` when left out. With `clientId` none of those four is required by the SDK: the API checks the merged request. A deactivated client is refused there (422) until it is reactivated.
- `updateClient: true` on `issue()` rewrites an existing client with that request's recipient data. Left out, the issuance only counts one more use of it.
- `clientEmail` and `clientPhone` on `issue()` are the recipient's contact (e-mail; 8 to 15 digits with an optional leading `+`, the API drops spaces, dots, dashes and parentheses). They are saved on the Stackin client created after a successful issuance, and on an existing client only with `updateClient: true` (only the ones sent). They are also kept on the invoice and sent again on a reissue (which does not touch the client), and written into the fiscal document: NF-e `dest/email` (up to 60 characters) and `dest/enderDest/fone` (digits only, up to 14, only with a `recipientAddress`); NFS-e `toma/email` (up to 80) and `toma/fone` (up to 20 digits). The phone goes out digits only, area code first; a `+55` is dropped unless the recipient is abroad. A value the layout cannot carry (too long, an e-mail with characters beyond Latin-1) is left out of the document and the issuance goes on. Left out of the request when unset.
- `erase()` sends `DELETE /clients/{id}?permanent=true` and removes the saved client for good, active or not: its name, tax id, contacts, address and notes go, and it cannot be brought back. Documents already issued keep their own copy of the recipient. `deactivate()` is unchanged and never sends the flag.
- Reading needs `invoice:read`; creating, editing, deactivating and erasing need `invoice:issue`. `company` works here as on `Invoice`, on the client or per call.

## Catalog items

The company keeps the products and services it sells once. `Items` manages that catalog, and a line of `issue()` names an item with `itemId` instead of retyping it. An item is a `product` (NF-e) or a `service` (NFS-e), and the kind decides which fiscal fields it may carry.

```ts
import { Invoice, Items, DocumentType, br } from "@stackin-io/stackin-node-sdk";

const items = new Items({ apiKey: "..." });

// An upsert: the same externalReference (or, without one, the same code) updates the item.
const { item, created } = await items.upsert({
  kind: "product",
  description: "Cafe torrado 500g",
  code: "CAF-500",
  unitPrice: "18.90",
  unit: "UN",
  externalReference: "ns-variant-1",
  ncm: "09012100",
  cfop: "5102",
  taxSituation: "102",
  origin: "0",
});

await items.list({ kind: "product", search: "cafe", limit: 20 }); // active ones, by description
await items.update(item.id, { unitPrice: 19.9, notes: null }); // null clears
await items.deactivate(item.id); // kept, hidden from list()
await items.reactivate(item.id);

await new Invoice({ apiKey: "..." }).issue({
  documentType: DocumentType.NFE,
  clientId: "...",
  items: [new br.Product({ itemId: item.id, quantity: 2 })], // description, price, codes from the item
});
```

Each item holds up to 10 images, one of them the primary. Reading the gallery needs `product:read` or `service:read`; sending, ordering, choosing the primary and removing need `product:write` or `service:write`, by the item's kind.

```ts
const gallery = await items.images(item.id); // { enabled, max_images, max_file_bytes, data: [...] }
const { image, created } = await items.addImage(item.id, "./photo.jpg", { isPrimary: true });
await items.addImage(item.id, bytes, { filename: "photo.png", contentType: "image/png" });
await items.addImageUrl(item.id, "https://cdn.example.com/photo.jpg", { source: "nuvemshop", externalReference: "variant-1" });
await items.orderImages(item.id, [second.id, first.id]); // every id, once
await items.setPrimaryImage(item.id, second.id);
await items.deleteImage(item.id, first.id);
```

- `create()` is `POST /items`, an upsert, and answers the item alone; `upsert()` takes the same fields and answers `{ item, created }`: `created` is `true` for a 201 and `false` when an existing item was updated (200). The item keeps its `source` and `isActive`; `source` (`manual`, `import`, `nuvemshop`, `invoice`) only counts when the item is created.
- `unitPrice` takes a number or a decimal string (up to 10 places) and is sent as a decimal string, so `"18.9000000001"` keeps every digit. A key `create()`/`update()` does not know throws instead of being dropped.
- `list()` filters by `kind`, `search` (description, code or externalReference; digits also match `ncm` and `gtin`), `source` and `isActive` (the API lists active items when it is left out), and pages with `limit`/`offset`. `sortBy` takes `description`, `code`, `unit_price`, `last_used_at`, `created_at` or `uses_count`.
- `get()`, `update()` and `reactivate()` return a typed `CatalogItem` (the API's field names, `unit_price`, `external_reference`, `uses_count`, ...). `update()` sends only the keys present, and the API checks the item as a whole: turning a product into a service while it still has an `ncm` is refused.
- On `issue()`, a `Product` with `itemId` takes whatever it leaves out from the item (description, unit price, unit, barcode, `ncm`, `cfop`, `cest`, tax, service code, `taxRetained`); what the line sends wins. `description` is then optional, `unit` and `taxRetained` are sent only when you set them (so their defaults do not override the item's), and the SDK does not require `ncm`/`cfop` locally: the API checks the merged line.
- Nothing fiscal is required to save an item; an NF-e still refuses a line without `ncm`/`cfop` when it is issued.
- Reading needs `invoice:read`; saving, editing and deactivating need `invoice:issue`. `company` works here as on `Invoice`, on the client or per call.

## What you issued, and what it cost

`history()` lists what the company issued, newest first. Besides `documentType`,
`status`, `limit`/`offset` and `sortBy`/`orderBy`, it takes `externalReference`,
an exact match on the id you sent at issuance, and `fields: "summary"`, a lighter
item per invoice.

```ts
const page = await client.history({ externalReference: "PED-42", fields: "summary" });

const usage = await client.usage();
console.log(usage.plan_name, usage.used_invoices, usage.included_invoices);
console.log(usage.used_received, usage.included_received, usage.received_free);
console.log(usage.credit_balance); // cents
```

`usage()` (`GET /company/usage`) returns the plan and the current period's
consumption: `plan_name`, `plan_slug`, `included_invoices`, `used_invoices`,
`overage_price_cents` (null when the plan has none), `included_received`,
`used_received`, `received_price_cents`, `received_free`,
`current_period_start`, `current_period_end` (ISO 8601, the end may be null),
`credit_balance` and `companies_on_account`. Amounts are in cents. Fields the API
adds later come through as they are.

## Webhooks

`Webhooks` registers where the company's events are delivered: `invoice.authorized`,
`invoice.rejected`, `invoice.cancelled`, `invoice.corrected`, `received_invoice.stored` and
`received_invoice.full_document` (`WEBHOOK_EVENTS`). The two `received_invoice` events fire when a
document issued against the company is first stored, and when its full XML arrives.
An endpoint receives the events of the credential's own environment only.

```ts
import { Webhooks } from "@stackin-io/stackin-node-sdk";

const hooks = new Webhooks({ apiKey: "..." });

const endpoint = await hooks.create({
  url: "https://shop.example/stackin",
  secret: process.env.STACKIN_WEBHOOK_SECRET!, // 16 to 255 characters
  events: ["invoice.authorized", "invoice.rejected"], // left out: every event
});
await hooks.list(); // a plain list; secrets are never returned
await hooks.updateEvents(String(endpoint.id), ["invoice.authorized"]); // replaces the events, keeps queued deliveries
await hooks.deliveries({ limit: 20 }); // every attempt: status, attempts, last_error
await hooks.delete(String(endpoint.id)); // stops delivery, keeps the history
```

The secret signs every delivery and is not returned again, so keep it. An `https://`
URL, the secret's length and the event names are checked locally; the API also
refuses a URL that points at a private network. On an OAuth credential every call
needs `webhook:manage`. `company` works here as on `Invoice`, on the client or per call.

## Integrations

`Integrations` reads what a connector reported about the platform accounts it serves. It is read only.

```ts
import { Integrations } from "@stackin-io/stackin-node-sdk";

const integrations = new Integrations({ apiKey: "..." });

const all = await integrations.list();                       // plain list, uninstalled ones included
const one = await integrations.get(String(all[0].id));
const page = await integrations.orders(String(one.id), { status: "authorized", page: 1, perPage: 20 });
const requests = await integrations.dataRequests(String(one.id)); // personal-data requests, newest first
```

`orders()` pages by `page` (1 to 10000) and `perPage` (1 to 100), not `limit`/`offset`, most recently updated first. Only the credential's own environment is listed, and an id the company does not have is an `APIError` 404. On an OAuth credential every call needs `integration:read`; `company` works as on `Invoice`.

## The user behind a connected app

`Me` reads the person who approved an OAuth token: their profile, the account they bill on and their notifications. **Connected app only**: an API key belongs to a company, not a person, so every call answers a 403 `APIError` whose `detail` carries `user_required`; a token without the scope gets `insufficient_scope`.

```ts
import { Me } from "@stackin-io/stackin-node-sdk";

const me = new Me({ apiKey: oauthAccessToken });

await me.profile();                  // id, e-mail, name, language
await me.account();                  // the account, its balance, the companies it pays for
await me.usage();                    // the plan and how much of it is used
await me.usageDetails();             // by company and day
await me.plans();                    // plain list
await me.creditPacks();              // plain list
await me.creditTransactions({ type: "purchase", companyId: "...", since: new Date("2026-12-01"), limit: 20 });

const inbox = await me.notifications({ limit: 20 });   // unread first, 1 to 100
await me.markNotificationRead("NOTIFICATION_ID");      // 404 when the inbox does not show it
await me.markAllNotificationsRead();
```

The answers cover only the companies the token was granted, and no `company` is named. `profile()` and `account()` need `account:read`, the usage, plans, ledger and credit packs `billing:read`, the notifications `notifications`. The ledger is empty unless the user owns the account.

## OAuth2 and token renewal

An API key or fixed token is passed as `apiKey` and sent as is. A connected app
signs in with OAuth2 instead: pass an `OAuth` credential as `apiKey` and the SDK
keeps the access token fresh.

```ts
import { Invoice, OAuth } from "@stackin-io/stackin-node-sdk";

const oauth = new OAuth({
  clientId: "your-client-id",
  refreshToken: saved.refreshToken,
  accessToken: saved.accessToken, // optional
  expiresAt: saved.expiresAt, // optional, a Date
  onRefresh: async ({ accessToken, refreshToken, expiresAt }) => {
    await save({ accessToken, refreshToken, expiresAt });
  },
});

const client = new Invoice({ apiKey: oauth });
```

The access token is renewed through `POST /oauth/token` (`grant_type=refresh_token`,
a public client, no secret) when none is held or under 60 seconds remain, and
once on a `401`, after which the request is repeated once. A fixed key is never
repeated. Each renewal rotates the refresh token: the old one stops working, so
persist the new pair in `onRefresh`, which runs before the request goes out. With
an `accessToken` and no `expiresAt` the token is used until the API refuses it.

`baseUrl` is the auth server and defaults to the client's host. `lock` takes an
`OAuthLock` (`acquire()` and `release()`) that serializes the renewal; the default
holds within the process, so supply one backed by a shared store when several
processes use the same refresh token. `getAccessToken()` returns the token in force.

A refused renewal (`invalid_grant`, a revoked or reused token) raises an `APIError`
with the API's message. The tokens never appear in errors, `String()`, `util.inspect`
or `JSON.stringify`.

## One credential, several companies

An API key is one company and needs nothing here. A credential that covers several companies (an OAuth connection) has to say which one each call acts on, by company id (UUID) or CNPJ — punctuation is ignored. Set it on the client, or per call; the call's wins. It goes out as the `X-Stackin-Company` header, on every request, lookups included. Unset, no header is sent and the request is exactly what it was before.

```ts
import { Invoice, DocumentType } from "@stackin-io/stackin-node-sdk";

const client = new Invoice({ apiKey: "...", company: "11.222.333/0001-81" });

const { environment, companies } = await client.companies();
// companies: [{ company_id, name, tax_id, permissions: [...] }]

await client.consult("ACCESS_KEY...", {
  documentType: DocumentType.NFSE,
  company: companies[1].company_id,
});
```

`companies()` (`GET /me/companies`) lists what the credential reaches and with which permissions; an API key lists its one company with every permission. Every `Invoice` method takes `company` among its options (`issue()` in the request). `FiscalReference` and `Taxpayer` take it on the client; the API ignores it there.

## Errors

- `APIError` — the API responded with a non-2xx status (`statusCode`, `detail`) — a 401 here means `apiKey` is missing, wrong, or was rotated. It also carries what the body says, each `undefined` when absent: `code` (the API's stable code: a rule such as `NCM_NOT_FULL_CODE`, an authority outcome such as `OUTCOME_UNKNOWN` or `CONNECTION_FAILED`, or a SEFAZ cStat such as `"539"`), `field` (the request path a rule points at), `retryable`, `documentId` (the authority's id for an issuance whose outcome is unknown) and `sefazRejection` (the cStat a pre-SEFAZ check spares you); `expected` and `received` come with some rules. Every subclass below has them.
- `ReceivedXmlNotAvailableError` (409, an `APIError`) — `receivedXml()` on a document the company holds only as a summary; manifest it first.
- `CompanyRequiredError` (422) — the credential covers several companies and the call named none. `companies` lists them.
- `CompanyNotInScopeError` (403) — the company named is not one the credential covers. `companies` lists the ones it does.
- `InsufficientPermissionError` (403) — the credential reaches the company but lacks the permission; `detail` reads `needs X, has Y, company=<id>`.

  All three extend `APIError` and are never retried: the answer would not change.
- `ClientAlreadyExistsError` (409, an `APIError`) — `Clients.create()` or `update()` with a `taxId` or `foreignId` the company already has on another client. `clientId` names that client.
- `ClientInactiveError` (422, an `APIError`) — `issue()` with the `clientId` of a deactivated client. `clientId` names it; reactivate it first.
- `ClientNotFoundError` (404, an `APIError`) — a `clientId` the company has no client for. `clientId` names it.
- `ItemImageNotFoundError` (404), `ItemImageLimitReachedError` (409) and `ItemImagesUnavailableError` (503, images switched off: `images()` answers `enabled: false`) — `APIError` subclasses raised by the image methods. Type, size and dimension refusals (413, 422) arrive as a plain `APIError` with `code`, such as `ITEM_IMAGE_UNSUPPORTED_TYPE`. A `url` on an image is signed and lasts one hour: read the item again instead of storing it. Sending is limited to 120 requests per minute per company (`RateLimitedError`).
- `ItemAlreadyExistsError` (409, an `APIError`) — `Items.create()`, `upsert()` or `update()` with a `code` or `externalReference` another item already has (a deactivated item still holds its code). `itemId` names it and `field` says which collided.
- `ItemNotFoundError` (404, an `APIError`) — an `itemId` the company has no item for. `itemId` names it.
- `ItemInactiveError` (422, an `APIError`) — `issue()` with the `itemId` of a deactivated item; reactivate it first.
- `ItemKindMismatchError` (422, an `APIError`) — `issue()` naming a service on an NF-e or a product on an NFS-e. `itemId` names it and `index` the line.
- `ItemTaxRegimeMismatchError` (422, an `APIError`) — the item's `taxSituation` does not fit the company's tax regime (a CSOSN is for Simples Nacional, a CST for the rest), or is not allowed on an export CFOP. `itemId` and `index` say which.
- `ItemTaxRequiredError` (422, an `APIError`) — the item's `taxSituation` needs a base and a rate the catalog does not keep: send `tax` on that line. `itemId` and `index` say which.
- `PaymentRequiredError` (402, an `APIError`) — the account's plan or credit does not cover the call; `detail` says why.
- `RateLimitedError` (429, an `APIError`) — the call came too soon. `retryAfter` is the `Retry-After` header in seconds, `retryAt` the moment the body names and `code` the reason (`DISTRIBUTION_COOLDOWN` for `syncReceived()` inside the SEFAZ one-hour wait); each is undefined when the response does not carry it.
- `ConnectionFailedError` — the API didn't respond (network/DNS/timeout).
- `ValidationError` — `issue()` without `clientName` or `taxId` and no `clientId` (`taxId` may be left out for an NF-e to a buyer abroad), `items` is empty, missing `ncm`/`cfop` on an item for NFE, a missing/incomplete `recipientAddress` on NFE, an NFE item `description` over 120 characters, NFE text the NF-e cannot carry (outside ISO-8859-1, other than the typographic characters the API converts), a missing/incomplete `recipientAddress` on an NFSE with a `taxRetained` item, or a `correct()` access key that is not an NF-e access key (44 characters). Also `stats()` with `days` outside 1–365, `classify()` with a `description` outside 3–500 characters or a `recipientState` that is not two letters, `FiscalReference.cities()` with a `name` outside 2–100 characters, `Webhooks.create()` with a URL that is not `https://`, a secret outside 16–255 characters or an event name not in `WEBHOOK_EVENTS` (also `Webhooks.updateEvents()`), and an empty, `.` or `..` id where it becomes a path segment (`rejection()`, `submissions()`, `consultByDps()`, `receivedXml()`, `Webhooks.delete()`, `Webhooks.updateEvents()`). Building a `Product` with a malformed `ncm`, `barcode` or `recopiNumber`, or an `Address` with a `street`/`neighborhood` under 2 characters, raises it too.

Building the full fiscal document (issuer data, service code, tax groups, schema-accurate XML) is the API's job — configured once per company, not passed on every call.

## Examples

Runnable end-to-end scripts in [`examples/nfe/`](examples/nfe/) and [`examples/nfse/`](examples/nfse/) — one file per field variant, from the bare minimum to every field filled. `examples/consult_invoice.ts`, `examples/cancel_invoice.ts`, and `examples/reissue_invoice.ts` cover the operations that act on an already-issued document. `examples/lookup_fiscal_reference.ts` and `examples/lookup_taxpayer.ts` cover the two read-only clients.

Commit convention lives in [`CONTRIBUTING.md`](CONTRIBUTING.md), not here.
