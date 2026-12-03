import { beforeEach, describe, expect, it } from "vitest";

import { APIError, Me, ValidationError } from "../src";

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

function me(status = 200, reply: unknown = {}) {
  return new Me({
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
      return new Response(status === 204 ? null : JSON.stringify(reply), {
        status,
      });
    }) as unknown as typeof fetch,
  });
}

const USER_REQUIRED = {
  detail: {
    error: "user_required",
    error_description: "This route reads a person's own data.",
  },
};

async function refusals(call: (client: Me) => Promise<unknown>) {
  const key = await call(me(403, USER_REQUIRED)).catch((e: unknown) => e);
  expect(key).toBeInstanceOf(APIError);
  expect((key as APIError).statusCode).toBe(403);
  expect((key as APIError).detail).toContain("user_required");

  await expect(
    call(me(403, { detail: { error: "insufficient_scope" } }))
  ).rejects.toMatchObject({ statusCode: 403 });
  await expect(
    call(me(401, { detail: "Invalid token" }))
  ).rejects.toMatchObject({ statusCode: 401 });
}

describe("Me.profile", () => {
  it("gets /me", async () => {
    const user = { id: "u1", email: "a@b.com", name: "Ana", locale: "pt-BR" };
    const result = await me(200, user).profile();

    expect(result).toEqual(user);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/me`);
    expect(calls[0].body).toBeUndefined();
  });

  it("maps 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.profile());
  });
});

describe("Me.account", () => {
  it("gets /me/account", async () => {
    const account = { id: "ac1", balance_cents: 1000, companies: [] };
    const result = await me(200, account).account();

    expect(result).toEqual(account);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/me/account`);
  });

  it("maps 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.account());
  });
});

describe("Me.usage", () => {
  it("gets /me/account/usage", async () => {
    const usage = { plan_name: "Pro", used_invoices: 3 };
    const result = await me(200, usage).usage();

    expect(result).toEqual(usage);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/me/account/usage`);
  });

  it("maps 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.usage());
  });
});

describe("Me.usageDetails", () => {
  it("gets /me/account/usage/details", async () => {
    const details = { daily: [], companies: [], next_renewal: null };
    const result = await me(200, details).usageDetails();

    expect(result).toEqual(details);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/me/account/usage/details`);
  });

  it("maps 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.usageDetails());
  });
});

describe("Me.plans and Me.creditPacks", () => {
  it("get a plain list from /plans", async () => {
    const rows = [{ slug: "pro", name: "Pro" }];
    const result = await me(200, rows).plans();

    expect(result).toEqual(rows);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/me/account/plans`);
  });

  it("get a plain list from /credit-packs", async () => {
    const rows = [{ id: "p1", credits_cents: 5000 }];
    const result = await me(200, rows).creditPacks();

    expect(result).toEqual(rows);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/me/account/credit-packs`);
  });

  it("refuse a non-list answer", async () => {
    await expect(me(200, { a: 1 }).plans()).rejects.toThrow("expected a list");
    await expect(me(200, { a: 1 }).creditPacks()).rejects.toThrow(
      "expected a list"
    );
  });

  it("map 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.plans());
    await refusals((client) => client.creditPacks());
  });
});

describe("Me.creditTransactions", () => {
  const PAGE = { items: [{ id: "t1", type: "purchase" }], total: 1 };

  it("gets a page with no query by default", async () => {
    const result = await me(200, PAGE).creditTransactions();

    expect(result).toEqual(PAGE);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/me/account/credit-transactions`);
  });

  it("passes pagination and the ledger filters through", async () => {
    await me(200, PAGE).creditTransactions({
      limit: 10,
      offset: 20,
      sortBy: "created_at",
      orderBy: "asc",
      type: "purchase",
      companyId: "c1",
      since: new Date("2026-12-01T03:00:00.000Z"),
    });

    const url = new URL(calls[0].url);
    expect(url.pathname).toBe("/api/v1/me/account/credit-transactions");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      limit: "10",
      offset: "20",
      sort_by: "created_at",
      order_by: "asc",
      type: "purchase",
      company_id: "c1",
      since: "2026-12-01T03:00:00.000Z",
    });
  });

  it("sends a string since as given", async () => {
    await me(200, PAGE).creditTransactions({ since: "2026-12-01T00:00:00Z" });

    expect(new URL(calls[0].url).searchParams.get("since")).toBe(
      "2026-12-01T00:00:00Z"
    );
  });

  it("refuses an invalid Date before the call", async () => {
    await expect(
      me().creditTransactions({ since: new Date("nope") })
    ).rejects.toThrow(ValidationError);
    expect(calls).toHaveLength(0);
  });

  it("maps 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.creditTransactions());
  });
});

describe("Me.notifications", () => {
  const INBOX = { items: [{ id: "n1", read: false }], unread: 1, total: 1 };

  it("gets the inbox with no query by default", async () => {
    const result = await me(200, INBOX).notifications();

    expect(result).toEqual(INBOX);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/me/notifications`);
  });

  it("passes limit and offset through", async () => {
    await me(200, INBOX).notifications({ limit: 100, offset: 5 });

    expect(calls[0].url).toBe(`${BASE}/me/notifications?limit=100&offset=5`);
  });

  it.each([[{ limit: 0 }], [{ limit: 101 }], [{ offset: -1 }]])(
    "refuses %j before the call",
    async (options) => {
      await expect(me().notifications(options)).rejects.toThrow(
        ValidationError
      );
      expect(calls).toHaveLength(0);
    }
  );

  it("maps 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.notifications());
  });
});

describe("Me.markNotificationRead", () => {
  it("posts to the notification's read route and returns nothing", async () => {
    const result = await me(204).markNotificationRead("n1");

    expect(result).toBeUndefined();
    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe(`${BASE}/me/notifications/n1/read`);
    expect(calls[0].body).toBeUndefined();
  });

  it("keeps the id inside its segment", async () => {
    await me(204).markNotificationRead("a/b?c");
    expect(calls[0].url).toBe(`${BASE}/me/notifications/a%2Fb%3Fc/read`);

    await expect(me().markNotificationRead("..")).rejects.toThrow(
      ValidationError
    );
    await expect(me().markNotificationRead("")).rejects.toThrow(
      ValidationError
    );
    expect(calls).toHaveLength(1);
  });

  it("maps 404 for an id the inbox does not show", async () => {
    await expect(
      me(404, { detail: "Notification not found." }).markNotificationRead("n9")
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("maps 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.markNotificationRead("n1"));
  });
});

describe("Me.markAllNotificationsRead", () => {
  it("posts to read-all and returns nothing", async () => {
    const result = await me(204).markAllNotificationsRead();

    expect(result).toBeUndefined();
    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe(`${BASE}/me/notifications/read-all`);
    expect(calls[0].body).toBeUndefined();
  });

  it("maps 401 and the 403 user_required to APIError", async () => {
    await refusals((client) => client.markAllNotificationsRead());
  });
});
