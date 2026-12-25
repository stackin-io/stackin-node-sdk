import { beforeEach, describe, expect, it } from "vitest";

import {
  COMPANY_HEADER,
  Company,
  DocumentType,
  ValidationError,
} from "../src";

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

function issuer(status = 200, reply: unknown = {}, company?: string) {
  return new Company({
    apiKey: "k",
    baseUrl: "https://sdk.test",
    company,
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

describe("Company.nfseProfile", () => {
  const PROFILE = { service_code: "1.07", fields: [], settings: {} };

  it("gets the profile with no query by default", async () => {
    const result = await issuer(200, PROFILE).nfseProfile();

    expect(result).toEqual(PROFILE);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/company/nfse-profile`);
    expect(calls[0].body).toBeUndefined();
  });

  it("sends serviceCode and competenceDate in snake_case", async () => {
    await issuer(200, PROFILE).nfseProfile({
      serviceCode: "01.07",
      competenceDate: "2026-12-01",
    });

    const url = new URL(calls[0].url);
    expect(url.pathname).toBe("/api/v1/company/nfse-profile");
    expect(url.searchParams.get("service_code")).toBe("01.07");
    expect(url.searchParams.get("competence_date")).toBe("2026-12-01");
  });

  it("accepts the six-digit service code", async () => {
    await issuer(200, PROFILE).nfseProfile({ serviceCode: "010700" });

    expect(calls[0].url).toBe(
      `${BASE}/company/nfse-profile?service_code=010700`
    );
  });

  it("refuses a malformed service code or date before the call", async () => {
    await expect(
      issuer().nfseProfile({ serviceCode: "1.07.00.1" })
    ).rejects.toThrow(ValidationError);
    await expect(
      issuer().nfseProfile({ competenceDate: "01/12/2026" })
    ).rejects.toThrow(ValidationError);
    expect(calls).toHaveLength(0);
  });

  it("uses the client's company, and a call's company wins", async () => {
    await issuer(200, PROFILE, "11222333000181").nfseProfile();
    await issuer(200, PROFILE, "11222333000181").nfseProfile({
      company: "99888777000166",
    });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
    expect(calls[1].headers[COMPANY_HEADER]).toBe("99888777000166");
  });

  it("maps 401, 403 and 404 to APIError", async () => {
    for (const status of [401, 403, 404]) {
      await expect(
        issuer(status, { detail: "no" }).nfseProfile()
      ).rejects.toMatchObject({ statusCode: status });
    }
  });
});

describe("Company.documentCounters", () => {
  const COUNTERS = [
    { document_type: "nfe", series: "1", next_number: 42 },
    { document_type: "nfse", series: "1", next_number: 7 },
  ];

  it("gets the plain list", async () => {
    const result = await issuer(200, COUNTERS).documentCounters();

    expect(result).toEqual(COUNTERS);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/company/document-counters`);
  });

  it("answers [] for an empty body and refuses a non-list", async () => {
    expect(await issuer(200, []).documentCounters()).toEqual([]);
    await expect(issuer(200, { a: 1 }).documentCounters()).rejects.toThrow(
      "expected a list"
    );
  });

  it("sends the company per call", async () => {
    await issuer(200, []).documentCounters({ company: "11222333000181" });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("maps 401, 403 and 404 to APIError", async () => {
    for (const status of [401, 403, 404]) {
      await expect(
        issuer(status, { detail: "no" }).documentCounters()
      ).rejects.toMatchObject({ statusCode: status });
    }
  });
});

describe("Company.setDocumentCounter", () => {
  const ROW = { document_type: "nfe", series: "2", next_number: 1501 };

  it("puts the counter in snake_case and answers it", async () => {
    const result = await issuer(200, ROW).setDocumentCounter({
      documentType: DocumentType.NFE,
      series: "2",
      nextNumber: 1501,
    });

    expect(result).toEqual(ROW);
    expect(calls[0].method).toBe("PUT");
    expect(calls[0].url).toBe(`${BASE}/company/document-counters`);
    expect(calls[0].body).toEqual(ROW);
  });

  it("defaults the series to 1 and sends the company per call", async () => {
    await issuer().setDocumentCounter(
      { documentType: DocumentType.NFSE, nextNumber: 999_999_999 },
      { company: "11222333000181" }
    );

    expect(calls[0].body).toEqual({
      document_type: "nfse",
      series: "1",
      next_number: 999_999_999,
    });
    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("refuses what the API refuses before the call", async () => {
    const good = { documentType: DocumentType.NFE, nextNumber: 5 };
    const cases = [
      { ...good, documentType: "nfce" as DocumentType },
      { ...good, series: "" },
      { ...good, series: "1234" },
      { ...good, nextNumber: 0 },
      { ...good, nextNumber: 1.5 },
      { ...good, nextNumber: 1_000_000_000 },
      { ...good, nextNumber: "5" as unknown as number },
    ];

    for (const counter of cases) {
      await expect(
        issuer().setDocumentCounter(counter)
      ).rejects.toBeInstanceOf(ValidationError);
    }

    expect(calls).toHaveLength(0);
  });

  it("maps 401, 403 and 404 to APIError", async () => {
    for (const status of [401, 403, 404]) {
      await expect(
        issuer(status, { detail: "no" }).setDocumentCounter({
          documentType: DocumentType.NFE,
          nextNumber: 5,
        })
      ).rejects.toMatchObject({ statusCode: status });
    }
  });
});

describe("Company.connectedApps", () => {
  const APPS = [
    {
      id: "a1",
      name: "Assistant",
      scopes: ["invoice:read"],
      expires_at: null,
    },
  ];

  it("gets the plain list", async () => {
    const result = await issuer(200, APPS).connectedApps();

    expect(result).toEqual(APPS);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/company/connected-apps`);
  });

  it("sends the company per call", async () => {
    await issuer(200, []).connectedApps({ company: "11222333000181" });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("11222333000181");
  });

  it("maps 401, 403 and 404 to APIError", async () => {
    for (const status of [401, 403, 404]) {
      await expect(
        issuer(status, { detail: "no" }).connectedApps()
      ).rejects.toMatchObject({ statusCode: status });
    }
  });
});
