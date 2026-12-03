import { beforeEach, describe, expect, it } from "vitest";

import { DocumentType, FiscalReference, ValidationError } from "../src";

const BASE = "https://sdk.test/api/v1";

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

function reference(status = 200, reply: unknown = []) {
  return new FiscalReference({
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
      return new Response(JSON.stringify(reply), { status });
    }) as unknown as typeof fetch,
  });
}

async function statuses(call: (client: FiscalReference) => Promise<unknown>) {
  for (const status of [401, 404]) {
    await expect(
      call(reference(status, { detail: "no" }))
    ).rejects.toMatchObject({ statusCode: status });
  }
}

describe("FiscalReference.countries", () => {
  it("gets the plain list", async () => {
    const rows = [{ code: "BR", name: "Brasil", documents: ["nfe", "nfse"] }];
    const result = await reference(200, rows).countries();

    expect(result).toEqual(rows);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/countries`);
  });

  it("maps 401 and 404 to APIError", async () => {
    await statuses((client) => client.countries());
  });
});

describe("FiscalReference.subdivisions", () => {
  it("gets a country's states", async () => {
    const rows = [{ code: "SP", name: "São Paulo" }];
    const result = await reference(200, rows).subdivisions("br");

    expect(result).toEqual(rows);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/countries/BR/subdivisions`);
  });

  it("refuses a code that is not two letters before the call", async () => {
    await expect(reference().subdivisions("BRA")).rejects.toThrow(
      ValidationError
    );
    await expect(reference().subdivisions("")).rejects.toThrow(
      ValidationError
    );
    await expect(reference().subdivisions("..")).rejects.toThrow(
      ValidationError
    );
    expect(calls).toHaveLength(0);
  });

  it("keeps the code inside its segment", async () => {
    await reference().subdivisions("a/");
    expect(calls[0].url).toBe(`${BASE}/countries/A%2F/subdivisions`);
  });

  it("maps 401 and 404 to APIError", async () => {
    await statuses((client) => client.subdivisions("BR"));
  });
});

describe("FiscalReference.fiscalFields", () => {
  it("gets the fields a country's company takes", async () => {
    const rows = [{ key: "tax_regime", label: "Regime", type: "select" }];
    const result = await reference(200, rows).fiscalFields("BR");

    expect(result).toEqual(rows);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/countries/BR/fiscal-fields`);
  });

  it("refuses a code that is not two letters before the call", async () => {
    await expect(reference().fiscalFields("B")).rejects.toThrow(
      ValidationError
    );
    expect(calls).toHaveLength(0);
  });

  it("maps 401 and 404 to APIError", async () => {
    await statuses((client) => client.fiscalFields("BR"));
  });
});

describe("FiscalReference.itemFields", () => {
  it("gets the per-item fields of a document type", async () => {
    const rows = [{ key: "ncm", label: "NCM" }];
    const result = await reference(200, rows).itemFields(DocumentType.NFE);

    expect(result).toEqual(rows);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/document-types/nfe/item-fields`);
  });

  it("keeps the type inside its segment", async () => {
    await reference().itemFields("a/b");
    expect(calls[0].url).toBe(`${BASE}/document-types/a%2Fb/item-fields`);

    await expect(reference().itemFields("..")).rejects.toThrow(
      ValidationError
    );
    await expect(reference().itemFields("")).rejects.toThrow(ValidationError);
    expect(calls).toHaveLength(1);
  });

  it("maps 401 and 404 to APIError", async () => {
    await statuses((client) => client.itemFields("nfse"));
  });
});

describe("FiscalReference.postalCode", () => {
  const ADDRESS = {
    zip_code: "01310100",
    street: "Avenida Paulista",
    neighborhood: "Bela Vista",
    city_code: "3550308",
    state: "SP",
  };

  it("gets the address of one CEP", async () => {
    const result = await reference(200, ADDRESS).postalCode("01310100");

    expect(result).toEqual(ADDRESS);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/postal-codes/01310100`);
  });

  it("strips a mask", async () => {
    await reference(200, ADDRESS).postalCode("01.310-100");

    expect(calls[0].url).toBe(`${BASE}/postal-codes/01310100`);
  });

  it("refuses anything but 8 digits before the call", async () => {
    await expect(reference().postalCode("0131010")).rejects.toThrow(
      ValidationError
    );
    await expect(reference().postalCode("../etc")).rejects.toThrow(
      ValidationError
    );
    await expect(reference().postalCode("")).rejects.toThrow(ValidationError);
    expect(calls).toHaveLength(0);
  });

  it("maps 401 and 404 to APIError", async () => {
    await statuses((client) => client.postalCode("01310100"));
  });

  it("maps the API's 422 to APIError", async () => {
    await expect(
      reference(422, { detail: "A CEP has 8 digits." }).postalCode("01310100")
    ).rejects.toMatchObject({ statusCode: 422 });
  });
});
