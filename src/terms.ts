import { decimalString } from "./br/product";
import { NFE_ACCESS_KEY } from "./access-key";
import { ValidationError } from "./errors";

export const PRESENCES = ["0", "1", "2", "3", "4", "5", "9"] as const;
export const FREIGHT_MODES = ["0", "1", "2", "3", "4", "9"] as const;

export type Presence = (typeof PRESENCES)[number];
export type FreightMode = (typeof FREIGHT_MODES)[number];
export const IBS_CBS_REGIMES = ["1", "2", "3", "4"] as const;
export type IbsCbsRegime = (typeof IBS_CBS_REGIMES)[number];

/** The marketplace or platform the sale went through (infIntermed). */
export interface Intermediary {
  /** CNPJ of the intermediary, with or without punctuation. */
  taxId: string;
  /** The seller's user name or profile id there, 2 to 60 characters. */
  identifier: string;
}

/** One transp/vol group. Weights are kg, 0 or more, at most 3 decimal places. */
export interface TransportVolume {
  quantity?: number;
  species?: string;
  brand?: string;
  numbering?: string;
  netWeight?: number | string;
  grossWeight?: number | string;
}

/** The carrier (transp/transporta). Every field is optional; the API checks each. */
export interface Carrier {
  /** CNPJ or CPF, with or without punctuation. Left out for a carrier abroad (state EX). */
  taxId?: string;
  /** xNome, 2 to 60 characters. */
  name?: string;
  /** IE, 2 to 14 digits or ISENTO. Needs state. */
  stateRegistration?: string;
  /** xEnder, one line of 1 to 60 characters. */
  address?: string;
  /** xMun, 1 to 60 characters. */
  city?: string;
  /** UF: one of the 27 states, or EX. */
  state?: string;
}

/** The freight mode, the carrier and the volumes carried. */
export interface Transport {
  /** modFrete: 0 CIF, 1 FOB, 2 third party, 3 own transport (sender), 4 own transport (recipient), 9 none. */
  freightMode: FreightMode;
  /** NF-e only. Refused with freightMode 9; with 3 it must be the sender, with 4 the recipient. */
  carrier?: Carrier;
  /** Left out, the API derives one volume from the lines' weights; an empty array writes none. */
  volumes?: TransportVolume[];
}

/** The processor and authorization of an electronic payment. */
export interface PaymentCard {
  /** tpIntegra: 1 integrated (TEF, e-commerce), 2 not integrated. 1 needs taxId and authorization. */
  integration: string;
  taxId?: string;
  /** Code from the national card brand table, two digits. */
  brand?: string;
  authorization?: string;
}

/** One detPag. */
export interface Payment {
  /** tPag from the national table; 99 needs description. */
  method: string;
  /** In BRL, 0 or more, at most 2 decimal places; 0 for method 90. */
  amount: number | string;
  /** xPag, 2 to 60 characters, for method 99. */
  description?: string;
  /** Electronic payment methods only; the API checks which. */
  card?: PaymentCard;
}

/** One payment transaction the NF-e is tied to (gPgtoVinc/gPgto). */
export interface PaymentLink {
  /** idTransacao: the transaction id the payment provider gave, 2 to 35 characters, unique in the note. */
  transactionId: string;
  /** tpMeioPgto: the payment method code of the IT 2026.001 table, two digits. */
  method: string;
  /** CNPJReceb: CNPJ of who received the payment, numeric or alphanumeric, with or without punctuation. */
  receiverTaxId: string;
  /** CNPJBasePSP: the first 8 characters of the payment service provider's CNPJ. */
  pspTaxIdRoot: string;
}

export const GOVERNMENT_ENTITY_TYPES = ["1", "2", "3", "4", "5", "6"] as const;
export const GOVERNMENT_OPERATION_TYPES = ["1", "2", "3", "4"] as const;

export type GovernmentEntityType = (typeof GOVERNMENT_ENTITY_TYPES)[number];
export type GovernmentOperationType =
  (typeof GOVERNMENT_OPERATION_TYPES)[number];

/** A supply to a government buyer (ide/gCompraGov). */
export interface GovernmentPurchase {
  /** tpEnteGov: 1 Uniao, 2 state, 3 Distrito Federal, 4 municipality, 5 public consortium, 6 Comite Gestor do IBS. */
  entityType: GovernmentEntityType;
  /** tpOperGov: 1 supply to be paid later, 2 payment received for goods already supplied, 3 supply already paid, 4 payment received for a later supply. */
  operationType: GovernmentOperationType;
  /** refDFeAnt: access keys of the issuer's own earlier NF-e. Exactly one with operationType 2, 1 to 99 with 3, none with 1 and 4. */
  previousDocumentKeys?: string[];
  /** true writes pRedutor 0: a purchase at a nationally uniform rate, which takes no reducer. */
  reducerExempt?: boolean;
}

/** The sale terms an NF-e can carry. */
export interface SaleTerms {
  /** indPres: how the buyer took part. */
  presence?: Presence;
  intermediary?: Intermediary;
  transport?: Transport;
  /** 1 to 100 payments. On a note with ibsCbs the total they answer to is vNFTot, IBS and CBS included, from 2027-03-29 in homologation and 2027-04-26 in production. */
  payments?: Payment[];
  /** vTroco: what the payments exceed the total by, at most 2 decimal places. */
  change?: number | string;
  /** cIndOp, the place-of-supply indicator: reserved, leave it out: the API accepts no value today. NF-e only. */
  supplyPlaceIndicator?: string;
  /** gPagAntecipado/refNFe: access keys of the NF-e that billed advance payments this one settles, 1 to 99. NF-e only. */
  advancePaymentKeys?: string[];
  /**
   * tpRegimeIBSCBS, as NT 2026.005 item 2.1 defines it: 1 Simples Nacional
   * (CRT 1 or 2) that opted for the regular IBS/CBS regime; 2, 3 and 4 a
   * regime normal issuer (CRT 3) with a pending Simples Nacional option.
   * Left out for a Simples Nacional issuer outside the regular regime.
   * Refused in production before 2026-12-14. NF-e only.
   */
  issuerIbsCbsRegime?: IbsCbsRegime;
  /** ISUFEmit: the issuer's SUFRAMA registration, 8 or 9 digits. NF-e only. */
  issuerSuframaRegistration?: string;
  /** gPgtoVinc: the payment transactions the note is tied to, 1 to 99. Refused in production before 2026-12-14. NF-e only. */
  paymentLinks?: PaymentLink[];
  /** ide/gCompraGov: a purchase by a government body. The ordinary rates go in each line's ibsCbs. Production on notes issued from 2027-01-01. NF-e only. */
  governmentPurchase?: GovernmentPurchase;
}

const MAX_PAYMENTS = 100;
const MAX_PAYMENT_LINKS = 99;
const MAX_ADVANCE_PAYMENT_KEYS = 99;
const RETRIEVAL_SUPPLY_PLACES = ["010104", "010105"];

function oneOf(field: string, value: unknown, allowed: readonly string[]) {
  if (typeof value !== "string" || !allowed.includes(value)) {
    throw new ValidationError(
      `${field} must be one of ${allowed.join(", ")}, got ${String(value)}`
    );
  }
}

function decimal(
  field: string,
  value: number | string,
  places?: number
): string {
  const limit =
    places === undefined ? "" : ` with at most ${places} decimal places`;
  const fail = () =>
    new ValidationError(`${field} must be a number of at least 0${limit}`);
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) throw fail();
    return decimalString(value) as string;
  }
  const text = typeof value === "string" ? value.trim() : "";
  if (!/^\d+(\.\d+)?$/.test(text)) throw fail();
  return text;
}

export function checked(
  field: string,
  value: number | string,
  places: number
): string {
  const out = decimal(field, value, places);
  const fraction = out.split(".")[1] ?? "";
  if (fraction.length > places) {
    throw new ValidationError(
      `${field} must be a number of at least 0 with at most ${places} decimal places`
    );
  }
  return out;
}

function volume(
  path: string,
  entry: TransportVolume
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (entry.quantity !== undefined) out.quantity = entry.quantity;
  if (entry.species !== undefined) out.species = entry.species;
  if (entry.brand !== undefined) out.brand = entry.brand;
  if (entry.numbering !== undefined) out.numbering = entry.numbering;
  if (entry.netWeight !== undefined) {
    out.net_weight = checked(`${path}.netWeight`, entry.netWeight, 3);
  }
  if (entry.grossWeight !== undefined) {
    out.gross_weight = checked(`${path}.grossWeight`, entry.grossWeight, 3);
  }
  return out;
}

const CARRIER_FIELDS: Array<[keyof Carrier, string]> = [
  ["taxId", "tax_id"],
  ["name", "name"],
  ["stateRegistration", "state_registration"],
  ["address", "address"],
  ["city", "city"],
  ["state", "state"],
];

function carrier(entry: Carrier): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const [field, wire] of CARRIER_FIELDS) {
    const value = entry?.[field];

    if (value === undefined) continue;

    if (typeof value !== "string") {
      throw new ValidationError(`transport.carrier.${field} must be a string`);
    }

    out[wire] = value;
  }

  if (Object.keys(out).length === 0) {
    throw new ValidationError("transport.carrier needs at least one field");
  }

  return out;
}

function card(entry: PaymentCard): Record<string, unknown> {
  const out: Record<string, unknown> = { integration: entry.integration };
  if (entry.taxId !== undefined) out.tax_id = entry.taxId;
  if (entry.brand !== undefined) out.brand = entry.brand;
  if (entry.authorization !== undefined) {
    out.authorization = entry.authorization;
  }
  return out;
}

function payment(path: string, entry: Payment): Record<string, unknown> {
  if (typeof entry.method !== "string" || !/^\d{2}$/.test(entry.method)) {
    throw new ValidationError(`${path}.method must be two digits`);
  }
  if (entry.method === "99" && !entry.description) {
    throw new ValidationError(`${path}.description is required for method 99`);
  }
  const out: Record<string, unknown> = {
    method: entry.method,
    amount: checked(`${path}.amount`, entry.amount, 2),
  };
  if (entry.description !== undefined) out.description = entry.description;
  if (entry.card !== undefined) out.card = card(entry.card);
  return out;
}

function paymentLink(
  path: string,
  entry: PaymentLink
): Record<string, unknown> {
  const length =
    typeof entry?.transactionId === "string"
      ? [...entry.transactionId].length
      : 0;

  if (length < 2 || length > 35) {
    throw new ValidationError(
      `${path}.transactionId must be 2 to 35 characters`
    );
  }

  if (typeof entry.method !== "string" || !/^\d{2}$/.test(entry.method)) {
    throw new ValidationError(`${path}.method must be two digits`);
  }

  const receiver =
    typeof entry.receiverTaxId === "string"
      ? entry.receiverTaxId.replace(/[\s./-]/g, "").toUpperCase()
      : "";

  if (!/^[0-9A-Z]{14}$/.test(receiver)) {
    throw new ValidationError(
      `${path}.receiverTaxId must be a CNPJ of 14 characters`
    );
  }

  if (
    typeof entry.pspTaxIdRoot !== "string" ||
    !/^[0-9A-Z]{8}$/.test(entry.pspTaxIdRoot)
  ) {
    throw new ValidationError(
      `${path}.pspTaxIdRoot must be 8 digits or uppercase letters`
    );
  }

  return {
    transaction_id: entry.transactionId,
    method: entry.method,
    receiver_tax_id: entry.receiverTaxId,
    psp_tax_id_root: entry.pspTaxIdRoot,
  };
}

function documentKeys(field: string, keys: string[]): string[] {
  if (
    !Array.isArray(keys) ||
    keys.length < 1 ||
    keys.length > MAX_ADVANCE_PAYMENT_KEYS
  ) {
    throw new ValidationError(
      `${field} must be an array of 1 to ${MAX_ADVANCE_PAYMENT_KEYS} access keys`
    );
  }

  keys.forEach((key, index) => {
    if (typeof key !== "string" || !NFE_ACCESS_KEY.test(key)) {
      throw new ValidationError(
        `${field}[${index}] must be a 44-character NF-e access key`
      );
    }
  });

  if (new Set(keys).size !== keys.length) {
    throw new ValidationError(`${field} has the same key twice`);
  }

  return [...keys];
}

function advancePaymentKeys(keys: string[]): string[] {
  return documentKeys("advancePaymentKeys", keys);
}

function governmentPurchase(
  purchase: GovernmentPurchase
): Record<string, unknown> {
  const { entityType, operationType, previousDocumentKeys, reducerExempt } =
    purchase ?? ({} as GovernmentPurchase);

  oneOf("governmentPurchase.entityType", entityType, GOVERNMENT_ENTITY_TYPES);
  oneOf(
    "governmentPurchase.operationType",
    operationType,
    GOVERNMENT_OPERATION_TYPES
  );

  const out: Record<string, unknown> = {
    entity_type: entityType,
    operation_type: operationType,
  };

  if (previousDocumentKeys !== undefined) {
    out.previous_document_keys = documentKeys(
      "governmentPurchase.previousDocumentKeys",
      previousDocumentKeys
    );
  }

  if (reducerExempt !== undefined) {
    if (typeof reducerExempt !== "boolean") {
      throw new ValidationError(
        "governmentPurchase.reducerExempt must be a boolean"
      );
    }

    out.reducer_exempt = reducerExempt;
  }

  return out;
}

/** The wire form of the sale terms; only what was set. */
export function termsPayload(terms: SaleTerms): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (terms.presence !== undefined) {
    oneOf("presence", terms.presence, PRESENCES);
    out.presence = terms.presence;
  }
  if (terms.intermediary !== undefined) {
    const { taxId, identifier } = terms.intermediary ?? {};
    if (!taxId) throw new ValidationError("intermediary.taxId is required");
    const length = typeof identifier === "string" ? [...identifier].length : 0;
    if (length < 2 || length > 60) {
      throw new ValidationError(
        "intermediary.identifier must be 2 to 60 characters"
      );
    }
    out.intermediary = { tax_id: taxId, identifier };
  }
  if (terms.transport !== undefined) {
    oneOf(
      "transport.freightMode",
      terms.transport?.freightMode,
      FREIGHT_MODES
    );
    const transport: Record<string, unknown> = {
      freight_mode: terms.transport.freightMode,
    };
    if (terms.transport.carrier !== undefined) {
      transport.carrier = carrier(terms.transport.carrier);
    }
    const volumes = terms.transport.volumes;
    if (volumes !== undefined) {
      transport.volumes = volumes.map((entry, index) =>
        volume(`transport.volumes[${index}]`, entry)
      );
    }
    out.transport = transport;
  }
  if (terms.payments !== undefined) {
    if (
      !Array.isArray(terms.payments) ||
      terms.payments.length < 1 ||
      terms.payments.length > MAX_PAYMENTS
    ) {
      throw new ValidationError(
        `payments must be an array of 1 to ${MAX_PAYMENTS} entries`
      );
    }
    out.payments = terms.payments.map((entry, index) =>
      payment(`payments[${index}]`, entry)
    );
  }
  if (terms.change !== undefined) {
    out.change = checked("change", terms.change, 2);
  }

  if (terms.supplyPlaceIndicator !== undefined) {
    const place = terms.supplyPlaceIndicator;

    if (typeof place !== "string" || !/^\d{6}$/.test(place)) {
      throw new ValidationError(
        "supplyPlaceIndicator must have exactly 6 digits"
      );
    }

    if (RETRIEVAL_SUPPLY_PLACES.includes(place)) {
      throw new ValidationError(
        `supplyPlaceIndicator ${place} needs the retirada group, which the API does not write`
      );
    }

    out.supply_place_indicator = place;
  }

  if (terms.advancePaymentKeys !== undefined) {
    out.advance_payment_keys = advancePaymentKeys(terms.advancePaymentKeys);
  }

  if (terms.issuerIbsCbsRegime !== undefined) {
    oneOf("issuerIbsCbsRegime", terms.issuerIbsCbsRegime, IBS_CBS_REGIMES);

    out.issuer_ibs_cbs_regime = terms.issuerIbsCbsRegime;
  }

  if (terms.issuerSuframaRegistration !== undefined) {
    const registration = terms.issuerSuframaRegistration;

    if (typeof registration !== "string" || !/^\d{8,9}$/.test(registration)) {
      throw new ValidationError(
        "issuerSuframaRegistration must have 8 or 9 digits"
      );
    }

    out.issuer_suframa_registration = registration;
  }

  if (terms.paymentLinks !== undefined) {
    const links = terms.paymentLinks;

    if (
      !Array.isArray(links) ||
      links.length < 1 ||
      links.length > MAX_PAYMENT_LINKS
    ) {
      throw new ValidationError(
        `paymentLinks must be an array of 1 to ${MAX_PAYMENT_LINKS} entries`
      );
    }

    const ids = links.map((entry) => entry?.transactionId);

    if (new Set(ids).size !== ids.length) {
      throw new ValidationError(
        "paymentLinks has the same transactionId twice"
      );
    }

    out.payment_links = links.map((entry, index) =>
      paymentLink(`paymentLinks[${index}]`, entry)
    );
  }

  if (terms.governmentPurchase !== undefined) {
    out.government_purchase = governmentPurchase(terms.governmentPurchase);
  }

  return out;
}
