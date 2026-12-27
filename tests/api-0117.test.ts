import { beforeEach, describe, expect, it } from "vitest";

import {
  Address,
  Company,
  DocumentType,
  FiscalReference,
  Invoice,
  ValidationError,
  br,
  type IbsCbsCalculation,
  type IssueRequest,
} from "../src";

type Wire = { [key: string]: Wire };

let bodies: Wire[];

beforeEach(() => {
  bodies = [];
});

function transport(reply: unknown = { result: {} }) {
  return (async (_input: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));

    return new Response(JSON.stringify(reply), { status: 200 });
  }) as unknown as typeof fetch;
}

const invoice = () =>
  new Invoice({
    apiKey: "k",
    baseUrl: "https://sdk.test",
    fetch: transport(),
  });

const address = new Address({
  street: "Rua A",
  number: "1",
  neighborhood: "Centro",
  city: "Sao Paulo",
  state: "SP",
  zipCode: "01000000",
});

const KEY = "3".repeat(44);
const OTHER_KEY = "4".repeat(44);

const item = (fields: Partial<br.ProductFields> = {}) =>
  new br.Product({
    description: "Phone",
    unitPrice: 10,
    ncm: "85171231",
    cfop: "5102",
    ...fields,
  });

const nfe = (extra: Partial<IssueRequest> = {}): IssueRequest => ({
  documentType: DocumentType.NFE,
  clientName: "Maria",
  taxId: "12345678909",
  recipientAddress: address,
  items: [item()],
  ...extra,
});

describe("productIdentification", () => {
  it("is left out of product.br when unset", async () => {
    await invoice().issue(nfe());

    expect(bodies[0].items[0].product.br).not.toHaveProperty(
      "product_identification"
    );
  });

  it("sends one code", async () => {
    await invoice().issue(
      nfe({
        items: [
          item({
            productIdentification: { type: "04", code: " 356938035643809 " },
          }),
        ],
      })
    );

    expect(bodies[0].items[0].product.br.product_identification).toEqual({
      type: "04",
      code: "356938035643809",
    });
  });

  it("sends several codes and the automotive flag", async () => {
    await invoice().issue(
      nfe({
        items: [
          item({
            productIdentification: {
              type: "04",
              codes: ["356938035643809", "356938035643810"],
              automotive: false,
            },
          }),
        ],
      })
    );

    expect(bodies[0].items[0].product.br.product_identification).toEqual({
      type: "04",
      codes: ["356938035643809", "356938035643810"],
      automotive: false,
    });
  });

  it("goes without a code for types 91 and 99", () => {
    for (const type of ["91", "99"] as const) {
      expect(() => item({ productIdentification: { type } })).not.toThrow();
    }
  });

  it("refuses what the API refuses", () => {
    const refused: Array<br.ProductIdentification> = [
      {},
      { type: "04" },
      { type: "04", code: "12345", codes: ["12345"] },
      { type: "04", code: "1" },
      { type: "04", codes: [] },
      { type: "04", codes: ["12345", "9"] },
      { type: "04", codes: Array.from({ length: 501 }, () => "12345") },
      { type: "07" as br.IdentificationType, code: "12345" },
      { type: "99", automotive: "yes" as unknown as boolean },
    ];

    for (const productIdentification of refused) {
      expect(() => item({ productIdentification })).toThrow(ValidationError);
    }
  });
});

describe("governmentPurchase", () => {
  it("is left out when unset", async () => {
    await invoice().issue(nfe());

    expect(bodies[0]).not.toHaveProperty("government_purchase");
  });

  it("goes out in snake case", async () => {
    await invoice().issue(
      nfe({
        governmentPurchase: {
          entityType: "2",
          operationType: "3",
          previousDocumentKeys: [KEY, OTHER_KEY],
          reducerExempt: true,
        },
      })
    );

    expect(bodies[0].government_purchase).toEqual({
      entity_type: "2",
      operation_type: "3",
      previous_document_keys: [KEY, OTHER_KEY],
      reducer_exempt: true,
    });
  });

  it("sends only the required fields", async () => {
    await invoice().issue(
      nfe({ governmentPurchase: { entityType: "1", operationType: "1" } })
    );

    expect(bodies[0].government_purchase).toEqual({
      entity_type: "1",
      operation_type: "1",
    });
  });

  it("refuses what the API refuses", async () => {
    const refused = [
      { entityType: "7", operationType: "1" },
      { entityType: "1", operationType: "5" },
      { entityType: "1", operationType: "2", previousDocumentKeys: [] },
      { entityType: "1", operationType: "2", previousDocumentKeys: ["12"] },
      {
        entityType: "1",
        operationType: "3",
        previousDocumentKeys: [KEY, KEY],
      },
      { entityType: "1", operationType: "1", reducerExempt: "true" },
    ];

    for (const governmentPurchase of refused) {
      await expect(
        invoice().issue(
          nfe({
            governmentPurchase:
              governmentPurchase as unknown as IssueRequest["governmentPurchase"],
          })
        )
      ).rejects.toBeInstanceOf(ValidationError);
    }

    expect(bodies).toHaveLength(0);
  });
});

describe("ibsCbsOnly", () => {
  it("sends the setting under fiscal_fields", async () => {
    const company = new Company({
      apiKey: "k",
      baseUrl: "https://sdk.test",
      fetch: transport(),
    });

    await company.update({ fiscalFields: { ibsCbsOnly: "1" } });
    await company.update({ fiscalFields: { ibsCbsOnly: "" } });

    expect(bodies).toEqual([
      { fiscal_fields: { ibs_cbs_only: "1" } },
      { fiscal_fields: { ibs_cbs_only: "" } },
    ]);
  });

  it("refuses any other value", async () => {
    const company = new Company({
      apiKey: "k",
      baseUrl: "https://sdk.test",
      fetch: transport(),
    });

    await expect(
      company.update({ fiscalFields: { ibsCbsOnly: "2" } })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(bodies).toHaveLength(0);
  });
});

describe("rates_source", () => {
  it("types official_2027", async () => {
    const answer = {
      simulated: true,
      notice: "Simulation only",
      document_type: "nfe",
      operation_date: "2027-03-10",
      items: [
        {
          cst: "000",
          classification: "000001",
          indicators: { group: 1, reduction: 0, deferral: 0 },
          has_group: true,
          rates: {
            rate_state: "0.10",
            rate_city: "0.00",
            rate_federal: "0.90",
          },
          rates_source: "official_2027",
          reduction_ibs: null,
          reduction_cbs: null,
          effective_rates: null,
          deferral: null,
          amounts: {
            base: "100.00",
            ibs_state: "0.10",
            ibs_city: "0.00",
            ibs: "0.10",
            cbs: "0.90",
            deferred_ibs_state: "0.00",
            deferred_ibs_city: "0.00",
            deferred_cbs: "0.00",
          },
        },
      ],
      total: {},
    };

    const calculation: IbsCbsCalculation = await new FiscalReference({
      apiKey: "k",
      baseUrl: "https://sdk.test",
      fetch: transport(answer),
    }).calculateIbsCbs({
      operationDate: "2027-03-10",
      items: [{ cst: "000", classification: "000001", amount: 100 }],
    });

    const source: "caller" | "official_2026" | "official_2027" | null =
      calculation.items[0].rates_source;

    expect(source).toBe("official_2027");
  });
});
