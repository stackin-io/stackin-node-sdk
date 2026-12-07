import { beforeEach, describe, expect, it } from "vitest";

import {
  DocumentType,
  Invoice,
  ValidationError,
  br,
  type IssueRequest,
  type NfseDetails,
} from "../src";

type Wire = { [key: string]: Wire };

let bodies: Wire[];

beforeEach(() => {
  bodies = [];
});

function invoice(reply: unknown = { result: {} }) {
  return new Invoice({
    apiKey: "k",
    baseUrl: "https://sdk.test",
    fetch: (async (_input: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));

      return new Response(JSON.stringify(reply), { status: 200 });
    }) as unknown as typeof fetch,
  });
}

const nfse = (
  details?: NfseDetails,
  product: Partial<br.ProductFields> = {}
): IssueRequest => ({
  documentType: DocumentType.NFSE,
  clientName: "Tomador",
  taxId: "11222333000181",
  items: [
    new br.Product({
      description: "Consultoria",
      unitPrice: 100,
      serviceCode: "1.07",
      ...product,
    }),
  ],
  nfse: details,
});

describe("NFS-e fields", () => {
  it("are left out when unset", async () => {
    await invoice().issue(
      nfse({
        foreignTrade: {
          serviceMode: 1,
          relationship: 0,
          currencyCode: "220",
          foreignAmount: 100,
          providerSupport: 1,
          recipientSupport: 1,
          temporaryGoods: 1,
        },
        deductions: { amount: 10 },
      })
    );

    const body = bodies[0];

    for (const key of [
      "invoice_number",
      "invoice_amount",
      "import_duimp",
      "export_due",
      "exchange_contract",
    ]) {
      expect(body.nfse.foreign_trade).not.toHaveProperty(key);
    }

    expect(body.nfse.deductions).not.toHaveProperty(
      "foreign_trade_adjustment"
    );
  });

  it("send the foreign trade fields in snake_case", async () => {
    await invoice().issue(
      nfse({
        foreignTrade: {
          serviceMode: 1,
          relationship: 0,
          currencyCode: "220",
          foreignAmount: 100,
          providerSupport: 1,
          recipientSupport: 1,
          temporaryGoods: 2,
          invoiceNumber: "123",
          invoiceAmount: 1500.5,
          importDuimp: "26BR0000000000A",
          exportDue: "26BR00000000AB",
          exchangeContract: "987",
        },
      })
    );

    expect(bodies[0].nfse.foreign_trade).toMatchObject({
      invoice_number: "123",
      invoice_amount: "1500.5",
      import_duimp: "26BR0000000000A",
      export_due: "26BR00000000AB",
      exchange_contract: "987",
    });
  });

  it("send the foreign trade adjustment alone, signed", async () => {
    await invoice().issue(
      nfse({ deductions: { foreignTradeAdjustment: "-12.50" } })
    );

    expect(bodies[0].nfse.deductions).toEqual({
      foreign_trade_adjustment: "-12.50",
    });

    await invoice().issue(nfse({ deductions: { foreignTradeAdjustment: 7 } }));

    expect(bodies[1].nfse.deductions).toEqual({
      foreign_trade_adjustment: "7",
    });
  });

  const trade = {
    serviceMode: 1,
    relationship: 0,
    currencyCode: "220",
    foreignAmount: 100,
    providerSupport: 1,
    recipientSupport: 1,
    temporaryGoods: 2,
    importDuimp: "26BR0000000000A",
  } as const;

  it.each([
    { invoiceNumber: "" },
    { invoiceNumber: "1".repeat(21) },
    { invoiceAmount: -1 },
    { invoiceAmount: "1.234" },
    { importDuimp: "26br0000000000a" },
    { importDuimp: "1234" },
    { exportDue: "123" },
    { exchangeContract: "ab" },
  ])("refuse a bad foreign trade field %j", async (fields) => {
    await expect(
      invoice().issue(
        nfse({ foreignTrade: { ...trade, ...fields } } as NfseDetails)
      )
    ).rejects.toThrow(ValidationError);
  });

  it.each([0, "0", "0.00", "abc", "1.234"])(
    "refuse a foreign trade adjustment of %j",
    async (value) => {
      await expect(
        invoice().issue(
          nfse({ deductions: { foreignTradeAdjustment: value } })
        )
      ).rejects.toThrow(ValidationError);
    }
  );
});

describe("the NFS-e condominium group", () => {
  const condominium = {
    original_due_date: "2026-12-10",
    charges: [
      {
        type: "01" as const,
        amount: 100,
        details: [
          { type: "001", amount: 60 },
          { type: "999", description: "Other", amount: "40.00" },
        ],
      },
      { type: "99" as const, description: "Garage", amount: "20.5" },
    ],
    discounts: [{ type: "2" as const, amount: 5, description: "Prompt" }],
  };

  const service = (group: unknown) =>
    nfse(undefined, {
      ibsCbs: {
        cst: "000",
        classification: "000001",
        operation_indicator: "010101",
        condominium: group,
      } as br.IbsCbsFields,
    });

  it("is left out when unset", async () => {
    await invoice().issue(nfse());

    expect(bodies[0].items[0].product.br).toBeUndefined();
  });

  it("goes out under product.br.ibs_cbs with amounts as strings", async () => {
    await invoice().issue(service(condominium));

    expect(bodies[0].items[0].product.br.ibs_cbs.condominium).toEqual({
      original_due_date: "2026-12-10",
      charges: [
        {
          type: "01",
          amount: "100",
          details: [
            { type: "001", amount: "60" },
            { type: "999", description: "Other", amount: "40.00" },
          ],
        },
        { type: "99", description: "Garage", amount: "20.5" },
      ],
      discounts: [{ type: "2", amount: "5", description: "Prompt" }],
    });
  });

  it.each([
    ["no due date", { charges: condominium.charges }],
    ["a bad due date", { ...condominium, original_due_date: "10/12/2026" }],
    ["no charges", { ...condominium, charges: [] }],
    [
      "21 charges",
      {
        ...condominium,
        charges: Array.from({ length: 21 }, () => ({ type: "99", amount: 1 })),
      },
    ],
    [
      "an unknown charge type",
      { ...condominium, charges: [{ type: "06", amount: 1 }] },
    ],
    [
      "an unknown detail type",
      {
        ...condominium,
        charges: [
          { type: "01", amount: 1, details: [{ type: "037", amount: 1 }] },
        ],
      },
    ],
    [
      "a negative amount",
      { ...condominium, charges: [{ type: "01", amount: -1 }] },
    ],
    [
      "three decimal places",
      { ...condominium, charges: [{ type: "01", amount: "1.234" }] },
    ],
    [
      "a discount without description",
      { ...condominium, discounts: [{ type: "1", amount: 1 }] },
    ],
    [
      "a discount of unknown type",
      {
        ...condominium,
        discounts: [{ type: "3", amount: 1, description: "x" }],
      },
    ],
    ["an unknown field", { ...condominium, extra: 1 }],
  ])("refuses %s", (_name, group) => {
    expect(() => service(group)).toThrow(ValidationError);
  });
});

describe("the foreign trade declarations of temporaryGoods", () => {
  const base = {
    serviceMode: 1,
    relationship: 0,
    currencyCode: "220",
    foreignAmount: 100,
    providerSupport: 1,
    recipientSupport: 1,
  } as const;

  const trade = (fields: Record<string, unknown>) =>
    nfse({ foreignTrade: { ...base, ...fields } } as NfseDetails);

  it.each([
    { temporaryGoods: 1 },
    { temporaryGoods: 2, importDeclaration: "123456789012" },
    { temporaryGoods: 2, importDuimp: "26BR0000000000A" },
    { temporaryGoods: 3, exportRegistration: "123456789012" },
    { temporaryGoods: 3, exportDue: "26BR00000000AB" },
  ])("accepts %j", async (fields) => {
    await invoice().issue(trade(fields));

    expect(bodies).toHaveLength(1);
  });

  it.each([
    { temporaryGoods: 2 },
    { temporaryGoods: 2, exportDue: "26BR00000000AB" },
    { temporaryGoods: 3 },
    { temporaryGoods: 3, importDuimp: "26BR0000000000A" },
    { temporaryGoods: 1, importDeclaration: "123456789012" },
    { temporaryGoods: 1, exportRegistration: "123456789012" },
    { temporaryGoods: 1, importDuimp: "26BR0000000000A" },
    { temporaryGoods: 1, exportDue: "26BR00000000AB" },
  ])("refuses %j before the request", async (fields) => {
    await expect(invoice().issue(trade(fields))).rejects.toThrow(
      ValidationError
    );

    expect(bodies).toHaveLength(0);
  });
});
