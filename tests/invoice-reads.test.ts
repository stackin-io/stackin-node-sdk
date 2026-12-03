import { beforeEach, describe, expect, it } from "vitest";

import {
  APIError,
  COMPANY_HEADER,
  DocumentType,
  Invoice,
  PaymentRequiredError,
  ValidationError,
} from "../src";

type Call = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
};

let calls: Call[];

beforeEach(() => {
  calls = [];
});

function invoice(
  status = 200,
  reply: unknown = {},
  headers: Record<string, string> = {}
) {
  const payload =
    typeof reply === "string" || reply instanceof Uint8Array
      ? (reply as BodyInit)
      : JSON.stringify(reply);
  return new Invoice({
    apiKey: "k",
    baseUrl: "https://sdk.test",
    fetch: (async (input: string, init: RequestInit) => {
      calls.push({
        method: String(init.method),
        url: String(input),
        headers: init.headers as Record<string, string>,
        body:
          init.body === undefined ? undefined : JSON.parse(String(init.body)),
      });
      return new Response(payload, { status, headers });
    }) as unknown as typeof fetch,
  });
}

const BASE = "https://sdk.test/api/v1";
const KEY = "35260100000000000000550010000000011000000011";

describe("Invoice.xml", () => {
  it("gets the stored XML as text with the document type", async () => {
    const xml = "<nfeProc><NFe/></nfeProc>";
    const result = await invoice(200, xml, {
      "Content-Type": "application/xml",
    }).xml(KEY, { documentType: DocumentType.NFE });

    expect(result).toBe(xml);
    expect(typeof result).toBe("string");
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/invoices/${KEY}/xml?document_type=nfe`);
    expect(calls[0].body).toBeUndefined();
  });

  it("decodes UTF-8 text", async () => {
    const result = await invoice(200, "<x>São Paulo</x>").xml(KEY, {
      documentType: DocumentType.NFSE,
    });

    expect(result).toBe("<x>São Paulo</x>");
    expect(calls[0].url).toContain("document_type=nfse");
  });

  it("sends the company per call", async () => {
    await invoice(200, "<x/>").xml(KEY, {
      documentType: DocumentType.NFE,
      company: "11222333000181",
    });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("escapes the access key as one path segment", async () => {
    await invoice(200, "<x/>").xml("a/b c", {
      documentType: DocumentType.NFE,
    });

    expect(calls[0].url).toBe(
      `${BASE}/invoices/a%2Fb%20c/xml?document_type=nfe`
    );
  });

  it("refuses dot segments and a bad document type before the call", async () => {
    await expect(
      invoice().xml("..", { documentType: DocumentType.NFE })
    ).rejects.toThrow(ValidationError);
    await expect(
      invoice().xml(KEY, { documentType: "mdfe" as DocumentType })
    ).rejects.toThrow(ValidationError);
    expect(calls).toHaveLength(0);
  });

  it("maps 401 and 404 to APIError", async () => {
    await expect(
      invoice(401, { detail: "Invalid API key" }).xml(KEY, {
        documentType: DocumentType.NFE,
      })
    ).rejects.toMatchObject({ statusCode: 401 });
    await expect(
      invoice(404, { detail: "Not found" }).xml(KEY, {
        documentType: DocumentType.NFE,
      })
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("Invoice.receivedStats", () => {
  const STATS = { total: 3, amount: "120.50", suppliers: [], pending: 1 };

  it("gets the stats with the API's default period", async () => {
    const result = await invoice(200, STATS).receivedStats();

    expect(result).toEqual(STATS);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/received-invoices/stats`);
  });

  it("passes days and the company through", async () => {
    await invoice(200, STATS).receivedStats({
      days: 90,
      company: "11222333000181",
    });

    expect(calls[0].url).toBe(`${BASE}/received-invoices/stats?days=90`);
    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("unwraps a result envelope", async () => {
    expect(await invoice(200, { result: STATS }).receivedStats()).toEqual(
      STATS
    );
  });

  it.each([0, 366, 1.5, Number.NaN])(
    "refuses days=%s locally",
    async (days) => {
      await expect(invoice().receivedStats({ days })).rejects.toThrow(
        ValidationError
      );
      expect(calls).toHaveLength(0);
    }
  );

  it("maps 401 to APIError", async () => {
    await expect(
      invoice(401, { detail: "Invalid API key" }).receivedStats()
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it("maps a 403 for a missing scope to APIError", async () => {
    await expect(
      invoice(403, { detail: "forbidden" }).receivedStats()
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("Invoice.receivedDetail", () => {
  const DETAIL = {
    id: "r1",
    summary: { access_key: KEY },
    document: null,
    events: [],
  };

  it("gets one received document by id", async () => {
    const result = await invoice(200, DETAIL).receivedDetail("r1");

    expect(result).toEqual(DETAIL);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/received-invoices/r1/detail`);
  });

  it("sends the company per call", async () => {
    await invoice(200, DETAIL).receivedDetail("r1", {
      company: "11222333000181",
    });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("keeps the id inside its segment", async () => {
    await invoice(200, DETAIL).receivedDetail("a/b?c");
    expect(calls[0].url).toBe(`${BASE}/received-invoices/a%2Fb%3Fc/detail`);

    await expect(invoice().receivedDetail("..")).rejects.toThrow(
      ValidationError
    );
    await expect(invoice().receivedDetail("")).rejects.toThrow(
      ValidationError
    );
    expect(calls).toHaveLength(1);
  });

  it("maps 401 and 404 to APIError", async () => {
    await expect(
      invoice(401, { detail: "Invalid API key" }).receivedDetail("r1")
    ).rejects.toMatchObject({ statusCode: 401 });
    await expect(
      invoice(404, { detail: "Not found" }).receivedDetail("r1")
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("Invoice.receivedPdf", () => {
  it("returns the raw bytes without decoding them", async () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff, 0x00, 0x80]);
    const result = await invoice(200, pdf, {
      "Content-Type": "application/pdf",
    }).receivedPdf("r1");

    expect(result).toBeInstanceOf(Uint8Array);
    expect(Array.from(result)).toEqual(Array.from(pdf));
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/received-invoices/r1/pdf`);
  });

  it("sends the company per call", async () => {
    await invoice(200, new Uint8Array([1])).receivedPdf("r1", {
      company: "11222333000181",
    });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("keeps the id inside its segment", async () => {
    await invoice(200, new Uint8Array([1])).receivedPdf("a/b");
    expect(calls[0].url).toBe(`${BASE}/received-invoices/a%2Fb/pdf`);

    await expect(invoice().receivedPdf("..")).rejects.toThrow(ValidationError);
    expect(calls).toHaveLength(1);
  });

  it("maps 404 until the full document arrived", async () => {
    await expect(
      invoice(404, { detail: "Full document not received" }).receivedPdf("r1")
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("raises PaymentRequiredError on a 402", async () => {
    const error = await invoice(402, {
      detail: { code: "RECEIVED_PAYMENT_REQUIRED", message: "Add credit" },
    })
      .receivedPdf("r1")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PaymentRequiredError);
    expect((error as APIError).code).toBe("RECEIVED_PAYMENT_REQUIRED");
  });

  it("maps 401 to APIError", async () => {
    await expect(
      invoice(401, { detail: "Invalid API key" }).receivedPdf("r1")
    ).rejects.toMatchObject({ statusCode: 401 });
  });
});
