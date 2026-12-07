import { beforeEach, describe, expect, it } from "vitest";

import {
  Address,
  DocumentType,
  Invoice,
  ValidationError,
  br,
  type IssueRequest,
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

const address = new Address({
  street: "Rua A",
  number: "1",
  neighborhood: "Centro",
  city: "Sao Paulo",
  state: "SP",
  zipCode: "01000000",
});

const KEY = "3".repeat(44);

const nfeItem = (fields: Partial<br.ProductFields> = {}) =>
  new br.Product({
    description: "Cafe",
    unitPrice: 10,
    ncm: "09012100",
    cfop: "5102",
    ...fields,
  });

const nfe = (extra: Partial<IssueRequest> = {}): IssueRequest => ({
  documentType: DocumentType.NFE,
  clientName: "Maria",
  taxId: "12345678909",
  recipientAddress: address,
  items: [nfeItem()],
  ...extra,
});

describe("NF-e item level fields", () => {
  it("are left out of product.br when unset", async () => {
    await invoice().issue(nfe());

    const br = bodies[0].items[0].product.br;

    for (const key of [
      "simples_activity",
      "net_unit_price",
      "net_amount",
      "referenced_document",
    ]) {
      expect(br).not.toHaveProperty(key);
    }
  });

  it("go out under product.br", async () => {
    await invoice().issue(
      nfe({
        items: [
          nfeItem({
            simplesActivity: "03",
            netUnitPrice: 9.5,
            netAmount: 9.5,
            referencedDocument: { accessKey: KEY, itemNumber: 2 },
            ibsCbs: {
              cst: "000",
              classification: "000001",
              simples_national: { ibs_rate: 0.1, cbs_rate: 0.9 },
            },
          }),
        ],
      })
    );

    const item = bodies[0].items[0].product.br;

    expect(item.simples_activity).toBe("03");
    expect(item.net_unit_price).toBe(9.5);
    expect(item.net_amount).toBe(9.5);
    expect(item.referenced_document).toEqual({
      access_key: KEY,
      item_number: 2,
    });
    expect(item.ibs_cbs.simples_national).toEqual({
      ibs_rate: 0.1,
      cbs_rate: 0.9,
    });
  });

  it("send a referenced document without an item number", async () => {
    await invoice().issue(
      nfe({ items: [nfeItem({ referencedDocument: { accessKey: KEY } })] })
    );

    expect(bodies[0].items[0].product.br.referenced_document).toEqual({
      access_key: KEY,
    });
  });

  it("send simples_national without ibs_rate", async () => {
    await invoice().issue(
      nfe({
        items: [
          nfeItem({
            ibsCbs: {
              cst: "000",
              classification: "000001",
              simples_national: { cbs_rate: 0.9 },
            },
          }),
        ],
      })
    );

    expect(bodies[0].items[0].product.br.ibs_cbs.simples_national).toEqual({
      cbs_rate: 0.9,
    });
  });

  it.each([
    { simplesActivity: "05" },
    { netUnitPrice: 9.5 },
    { netAmount: 9.5 },
    { netUnitPrice: -1, netAmount: 1 },
    { referencedDocument: { accessKey: "123" } },
    { referencedDocument: { accessKey: KEY, itemNumber: 0 } },
    { referencedDocument: { accessKey: KEY, itemNumber: 991 } },
    {
      ibsCbs: {
        cst: "000",
        classification: "000001",
        simples_national: { ibs_rate: 1 },
      },
    },
    {
      ibsCbs: {
        cst: "000",
        classification: "000001",
        simples_national: { cbs_rate: 101 },
      },
    },
  ])("refuse a bad item %j when the product is built", (fields) => {
    expect(() =>
      nfeItem(fields as unknown as Partial<br.ProductFields>)
    ).toThrow(ValidationError);
  });
});
