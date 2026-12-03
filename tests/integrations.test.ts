import { beforeEach, describe, expect, it } from "vitest";

import { COMPANY_HEADER, Integrations, ValidationError } from "../src";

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

function integrations(status = 200, reply: unknown = {}) {
  return new Integrations({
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

async function statuses(
  call: (client: Integrations) => Promise<unknown>,
  codes = [401, 403, 404]
) {
  for (const status of codes) {
    await expect(
      call(integrations(status, { detail: "no" }))
    ).rejects.toMatchObject({ statusCode: status });
  }
}

describe("Integrations.list", () => {
  const ROWS = [{ id: "i1", provider: "shop", status: "active" }];

  it("gets the plain list", async () => {
    const result = await integrations(200, ROWS).list();

    expect(result).toEqual(ROWS);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/integrations`);
  });

  it("sends the company per call", async () => {
    await integrations(200, []).list({ company: "11222333000181" });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("maps 401 and 403 to APIError", async () => {
    await statuses((client) => client.list(), [401, 403]);
  });
});

describe("Integrations.get", () => {
  it("gets one integration by id", async () => {
    const row = { id: "i1", provider: "shop" };
    const result = await integrations(200, row).get("i1");

    expect(result).toEqual(row);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/integrations/i1`);
  });

  it("keeps the id inside its segment", async () => {
    await integrations().get("a/b?c");
    expect(calls[0].url).toBe(`${BASE}/integrations/a%2Fb%3Fc`);

    await expect(integrations().get("..")).rejects.toThrow(ValidationError);
    await expect(integrations().get("")).rejects.toThrow(ValidationError);
    expect(calls).toHaveLength(1);
  });

  it("maps 401, 403 and 404 to APIError", async () => {
    await statuses((client) => client.get("i1"));
  });
});

describe("Integrations.orders", () => {
  const PAGE = { items: [{ id: "o1", status: "authorized" }], total: 1 };

  it("gets a page with no query by default", async () => {
    const result = await integrations(200, PAGE).orders("i1");

    expect(result).toEqual(PAGE);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/integrations/i1/orders`);
  });

  it("sends status, page and perPage as the API names them", async () => {
    await integrations(200, PAGE).orders("i1", {
      status: "authorized",
      page: 2,
      perPage: 50,
    });

    const url = new URL(calls[0].url);
    expect(url.pathname).toBe("/api/v1/integrations/i1/orders");
    expect(url.searchParams.get("status")).toBe("authorized");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("per_page")).toBe("50");
    expect(url.searchParams.has("limit")).toBe(false);
  });

  it.each([
    [{ page: 0 }],
    [{ page: 10001 }],
    [{ perPage: 0 }],
    [{ perPage: 101 }],
    [{ perPage: 1.5 }],
  ])("refuses %j before the call", async (options) => {
    await expect(integrations().orders("i1", options)).rejects.toThrow(
      ValidationError
    );
    expect(calls).toHaveLength(0);
  });

  it("keeps the id inside its segment", async () => {
    await integrations().orders("a/b");
    expect(calls[0].url).toBe(`${BASE}/integrations/a%2Fb/orders`);

    await expect(integrations().orders("..")).rejects.toThrow(ValidationError);
  });

  it("sends the company per call", async () => {
    await integrations().orders("i1", { company: "11222333000181" });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("maps 401, 403 and 404 to APIError", async () => {
    await statuses((client) => client.orders("i1"));
  });
});

describe("Integrations.dataRequests", () => {
  const ROWS = [{ id: "d1", kind: "access", status: "open" }];

  it("gets the plain list", async () => {
    const result = await integrations(200, ROWS).dataRequests("i1");

    expect(result).toEqual(ROWS);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/integrations/i1/data-requests`);
  });

  it("keeps the id inside its segment", async () => {
    await integrations(200, []).dataRequests("a/b");
    expect(calls[0].url).toBe(`${BASE}/integrations/a%2Fb/data-requests`);

    await expect(integrations().dataRequests("..")).rejects.toThrow(
      ValidationError
    );
  });

  it("maps 401, 403 and 404 to APIError", async () => {
    await statuses((client) => client.dataRequests("i1"));
  });
});
