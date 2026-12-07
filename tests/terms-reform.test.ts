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
const OTHER_KEY = "4".repeat(44);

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

const link = {
  transactionId: "TX-1",
  method: "17",
  receiverTaxId: "11.222.333/0001-81",
  pspTaxIdRoot: "11222333",
};

describe("NF-e order level fields", () => {
  it("are left out of the body when unset", async () => {
    await invoice().issue(nfe());

    for (const key of [
      "supply_place_indicator",
      "advance_payment_keys",
      "issuer_ibs_cbs_regime",
      "issuer_suframa_registration",
      "payment_links",
    ]) {
      expect(bodies[0]).not.toHaveProperty(key);
    }
  });

  it("go out under the API names on issue and validate", async () => {
    const fields: Partial<IssueRequest> = {
      supplyPlaceIndicator: "010101",
      advancePaymentKeys: [KEY, OTHER_KEY],
      issuerIbsCbsRegime: "2",
      issuerSuframaRegistration: "123456789",
      paymentLinks: [link],
    };

    await invoice().issue(nfe(fields));
    await invoice({ valid: true }).validate(nfe(fields));

    for (const body of bodies) {
      expect(body.supply_place_indicator).toBe("010101");
      expect(body.advance_payment_keys).toEqual([KEY, OTHER_KEY]);
      expect(body.issuer_ibs_cbs_regime).toBe("2");
      expect(body.issuer_suframa_registration).toBe("123456789");
      expect(body.payment_links).toEqual([
        {
          transaction_id: "TX-1",
          method: "17",
          receiver_tax_id: "11.222.333/0001-81",
          psp_tax_id_root: "11222333",
        },
      ]);
    }
  });

  it("accept an alphanumeric receiver CNPJ", async () => {
    await invoice().issue(
      nfe({
        paymentLinks: [{ ...link, receiverTaxId: "12ABC34501DE35" }],
      })
    );

    expect(bodies[0].payment_links[0].receiver_tax_id).toBe("12ABC34501DE35");
  });

  it.each([
    ["supplyPlaceIndicator", "12345"],
    ["supplyPlaceIndicator", "010104"],
    ["supplyPlaceIndicator", "010105"],
    ["advancePaymentKeys", []],
    ["advancePaymentKeys", ["123"]],
    ["advancePaymentKeys", [KEY, KEY]],
    ["advancePaymentKeys", Array.from({ length: 100 }, () => KEY)],
    ["issuerIbsCbsRegime", "5"],
    ["issuerSuframaRegistration", "1234567"],
    ["issuerSuframaRegistration", "1234567890"],
    ["paymentLinks", []],
    ["paymentLinks", [{ ...link, transactionId: "X" }]],
    ["paymentLinks", [{ ...link, transactionId: "X".repeat(36) }]],
    ["paymentLinks", [{ ...link, method: "1" }]],
    ["paymentLinks", [{ ...link, receiverTaxId: "123" }]],
    ["paymentLinks", [{ ...link, pspTaxIdRoot: "1122233" }]],
    ["paymentLinks", [link, { ...link }]],
  ])("refuse a bad %s locally", async (field, value) => {
    await expect(
      invoice().issue(nfe({ [field]: value } as Partial<IssueRequest>))
    ).rejects.toThrow(ValidationError);

    expect(bodies).toHaveLength(0);
  });
});
