/**
 * The issuer itself: PATCH /company and the reads around it.
 *
 * Fixes what Invoice.readiness() reports missing; readiness itself
 * stays Invoice.readiness(). Company data, so every method takes
 * company for one call over the client's own.
 */
import { Client, CompanyOption } from "./client";
import { ValidationError } from "./errors";

/**
 * The issuer address fields an API credential may fix. There is no
 * complement, and the state changes only in the dashboard: it decides
 * the authorizer.
 */
export interface CompanyAddress {
  street?: string;
  number?: string;
  neighborhood?: string;
  /** 7-digit IBGE code of a city in the company's state. */
  municipalityCode?: string;
  /**
   * Derived from municipalityCode when left out; resolved to its code
   * when sent alone; must be that city's when both are sent.
   */
  municipalityName?: string;
  /** CEP, 8 digits; a mask (01310-100) is accepted and stripped. */
  zipCode?: string;
}

/** The fiscal fields only the company owner may set. */
export interface FiscalFields {
  /** CRT: 1 Simples, 2 Simples excesso, 3 normal, 4 MEI. */
  taxRegime?: string;
  /** NFS-e opSimpNac: 1 no, 2 MEI, 3 ME/EPP. */
  simplesNacional?: string;
  /** NFS-e regApTribSN for ME/EPP: 1 to 3. */
  simplesApuracao?: string;
  /** Simples Nacional IBS/CBS assessment: 1 or 3 (3 for the NFS-e group). */
  simplesApuracaoIbsCbs?: string;
  /** Inscrição estadual (IE), or ISENTO. */
  stateRegistration?: string;
  /** Default cTribNac, e.g. 1.07 or 01.07.00. */
  serviceCode?: string;
  /** NFS-e: approximate tax of the Simples Nacional (pTotTribSN), a percentage from 0 to 99.99. */
  approximateTaxSimplesPercent?: string;
  /** NFS-e: approximate federal tax (pTotTribFed), a percentage from 0 to 100. */
  approximateTaxFederalPercent?: string;
  /** NFS-e: approximate state tax (pTotTribEst), a percentage from 0 to 100. */
  approximateTaxStatePercent?: string;
  /** NFS-e: approximate municipal tax (pTotTribMun), a percentage from 0 to 100. */
  approximateTaxMunicipalPercent?: string;
  /** NFS-e: the company's inscrição municipal, up to 15 letters or digits. */
  municipalRegistration?: string;
  /** NFS-e regEspTrib: 0 to 6 or 9. */
  specialTaxRegime?: string;
  /** NFS-e: the default ISSQN rate in percent, above 0 and at most 5. */
  issRate?: string;
}

/** What update changes; only what is given is sent. */
export interface CompanyUpdate {
  address?: CompanyAddress;
  fiscalFields?: FiscalFields;
  /**
   * Owner only (anyone else gets a 403 APIError). true makes the API
   * refuse an issuance with MEI_ACTIVITY_NOT_ALLOWED or
   * ACTIVITY_NOT_REGISTERED as a 422 instead of a warning. false is sent.
   */
  blockActivityMismatch?: boolean;
}

const ADDRESS_KEYS: Record<string, string> = {
  street: "street",
  number: "number",
  neighborhood: "neighborhood",
  municipalityCode: "municipality_code",
  municipalityName: "municipality_name",
  zipCode: "zip_code",
};

const FISCAL_KEYS: Record<string, string> = {
  taxRegime: "tax_regime",
  simplesNacional: "simples_nacional",
  simplesApuracao: "simples_apuracao",
  simplesApuracaoIbsCbs: "simples_apuracao_ibs_cbs",
  stateRegistration: "state_registration",
  serviceCode: "service_code",
  approximateTaxSimplesPercent: "approximate_tax_simples_percent",
  approximateTaxFederalPercent: "approximate_tax_federal_percent",
  approximateTaxStatePercent: "approximate_tax_state_percent",
  approximateTaxMunicipalPercent: "approximate_tax_municipal_percent",
  municipalRegistration: "municipal_registration",
  specialTaxRegime: "special_tax_regime",
  issRate: "iss_rate",
};

const UPDATE_KEYS = ["address", "fiscalFields", "blockActivityMismatch"];

const ENUMS: Record<string, readonly string[]> = {
  taxRegime: ["1", "2", "3", "4"],
  simplesNacional: ["1", "2", "3"],
  simplesApuracao: ["1", "2", "3"],
  simplesApuracaoIbsCbs: ["1", "3"],
  specialTaxRegime: ["0", "1", "2", "3", "4", "5", "6", "9"],
};

function companyBody(given: CompanyUpdate | null): Record<string, unknown> {
  const changes = given ?? {};
  refuseUnknown("update", changes as Record<string, unknown>, UPDATE_KEYS);
  const body: Record<string, unknown> = {};

  const address = group(
    "address",
    changes.address as Record<string, unknown>,
    ADDRESS_KEYS
  );
  if (address) {
    if (address.municipality_code !== undefined) {
      if (!/^[0-9]{7}$/.test(address.municipality_code)) {
        throw new ValidationError(
          "municipalityCode must be the 7-digit IBGE code"
        );
      }
    }
    if (address.zip_code !== undefined) {
      const digits = address.zip_code.replace(/[\s.-]/g, "");
      if (!/^[0-9]{8}$/.test(digits)) {
        throw new ValidationError("zipCode must be the 8-digit CEP");
      }
      address.zip_code = digits;
    }
    body.address = address;
  }

  const fiscal = group(
    "fiscalFields",
    changes.fiscalFields as Record<string, unknown>,
    FISCAL_KEYS
  );
  if (fiscal) {
    for (const [name, allowed] of Object.entries(ENUMS)) {
      const value = fiscal[FISCAL_KEYS[name]];
      if (value !== undefined && !allowed.includes(value)) {
        throw new ValidationError(
          `${name} must be one of ${allowed.join(", ")}`
        );
      }
    }
    body.fiscal_fields = fiscal;
  }

  if (
    changes.blockActivityMismatch !== undefined &&
    changes.blockActivityMismatch !== null
  ) {
    if (typeof changes.blockActivityMismatch !== "boolean") {
      throw new ValidationError("blockActivityMismatch must be a boolean");
    }
    body.block_activity_mismatch = changes.blockActivityMismatch;
  }

  return body;
}

/** One group on the wire, or undefined when nothing in it is set. */
function group(
  name: string,
  fields: Record<string, unknown> | undefined | null,
  keys: Record<string, string>
): Record<string, string> | undefined {
  if (fields === undefined || fields === null) {
    return undefined;
  }
  if (typeof fields !== "object" || Array.isArray(fields)) {
    throw new ValidationError(`${name} must be an object`);
  }
  refuseUnknown(name, fields, Object.keys(keys));
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== "string") {
      throw new ValidationError(`${name}.${key} must be a string`);
    }
    out[keys[key]] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function refuseUnknown(
  name: string,
  fields: Record<string, unknown>,
  known: readonly string[]
): void {
  const unknown = Object.keys(fields)
    .filter((key) => !known.includes(key))
    .sort();
  if (unknown.length > 0) {
    throw new ValidationError(
      `${name} does not take ${unknown.join(", ")}. Known: ${known.join(", ")}`
    );
  }
}

/** What nfseProfile narrows by; both are left to the API's defaults. */
export interface NfseProfileQuery extends CompanyOption {
  /** LC 116 service code: six digits, or 1.07 / 1.03.02. Default: the company's. */
  serviceCode?: string;
  /** YYYY-MM-DD. Default: today in the company's city. */
  competenceDate?: string;
}

const SERVICE_CODE = /^(\d{6}|\d{1,2}\.\d{1,2}(\.\d{1,2})?)$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Client for the issuer's own address and fiscal fields. */
export class Company extends Client {
  /**
   * Fixes the issuer's address and, for the owner, its fiscal fields,
   * and answers whether the company can issue now.
   *
   * The result is every readiness() field (ready, missing,
   * by_document_type, fix_url, ...) plus address (the six fields and
   * state) and fiscal_fields (where set). A call with nothing sends {}:
   * the API changes nothing and answers the company as it is.
   *
   * fiscalFields are the owner's alone: anyone else gets a 403 APIError,
   * even when the address in the same call would pass. An OAuth token
   * without company:write is an InsufficientPermissionError. A city the
   * IBGE table cannot be read for right now is a 503 with Retry-After;
   * nothing was written.
   */
  async update(
    changes: CompanyUpdate = {},
    options: CompanyOption = {}
  ): Promise<Record<string, unknown>> {
    return this.request("PATCH", "/company", {
      body: companyBody(changes),
      company: options.company,
    });
  }

  /**
   * Which NFS-e request fields and company settings this company may
   * fill, in the credential's environment, from the checks an issuance
   * runs. serviceCode defaults to the company's and competenceDate to
   * today in the company's city; a malformed one is a ValidationError
   * here. Needs invoice:read on an OAuth credential.
   */
  async nfseProfile(
    options: NfseProfileQuery = {}
  ): Promise<Record<string, unknown>> {
    const query: Record<string, string> = {};
    if (options.serviceCode !== undefined) {
      if (!SERVICE_CODE.test(options.serviceCode)) {
        throw new ValidationError(
          "serviceCode must be six digits or an item.subitem such as 1.07"
        );
      }
      query.service_code = options.serviceCode;
    }
    if (options.competenceDate !== undefined) {
      if (!ISO_DATE.test(options.competenceDate)) {
        throw new ValidationError("competenceDate must be YYYY-MM-DD");
      }
      query.competence_date = options.competenceDate;
    }
    return this.request("GET", "/company/nfse-profile", {
      query,
      company: options.company,
    });
  }

  /**
   * Where the automatic numbering stands: one row per document type and
   * série with the number the next document takes. A plain list.
   */
  async documentCounters(
    options: CompanyOption = {}
  ): Promise<Array<Record<string, unknown>>> {
    return this.requestList("GET", "/company/document-counters", {
      company: options.company,
    });
  }

  /**
   * The apps authorized on this company in the credential's
   * environment, with their scopes and expiry. Who approved each one is
   * dashboard-only. A plain list; needs invoice:read on an OAuth
   * credential.
   */
  async connectedApps(
    options: CompanyOption = {}
  ): Promise<Array<Record<string, unknown>>> {
    return this.requestList("GET", "/company/connected-apps", {
      company: options.company,
    });
  }
}
