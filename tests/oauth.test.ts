import { inspect } from "node:util";

import { beforeEach, describe, expect, it } from "vitest";

import { APIError, Invoice, OAuth, OAuthLock, OAuthTokens } from "../src";

const BASE = "https://sdk.test";

type Call = {
  url: string;
  headers: Record<string, string>;
  body: string;
};

let calls: Call[];
let tokenReplies: Array<{ status: number; body: unknown }>;
let apiReplies: number[];

beforeEach(() => {
  calls = [];
  tokenReplies = [];
  apiReplies = [];
});

function tokenBody(access: string, refresh: string, expiresIn = 3600) {
  return {
    status: 200,
    body: {
      access_token: access,
      token_type: "Bearer",
      expires_in: expiresIn,
      refresh_token: refresh,
    },
  };
}

const fakeFetch = (async (input: string, init: RequestInit) => {
  calls.push({
    url: String(input),
    headers: { ...(init.headers as Record<string, string>) },
    body: String(init.body ?? ""),
  });

  if (String(input).endsWith("/oauth/token")) {
    await new Promise((resolve) => setTimeout(resolve, 5));
    const reply = tokenReplies.shift() ?? tokenBody("a-default", "r-default");
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  }

  const status = apiReplies.shift() ?? 200;
  const body =
    status === 200 ? { result: { ok: true } } : { detail: "denied" };
  return new Response(JSON.stringify(body), { status });
}) as unknown as typeof fetch;

function oauth(options: Partial<ConstructorParameters<typeof OAuth>[0]> = {}) {
  return new OAuth({
    clientId: "client-1",
    refreshToken: "refresh-0",
    baseUrl: BASE,
    fetch: fakeFetch,
    ...options,
  });
}

function invoice(credential: string | OAuth) {
  return new Invoice({
    apiKey: credential,
    baseUrl: BASE,
    fetch: fakeFetch,
  });
}

const apiCalls = () => calls.filter((call) => !call.url.endsWith("/token"));
const tokenCalls = () => calls.filter((call) => call.url.endsWith("/token"));
const inFuture = (ms: number) => new Date(Date.now() + ms);

describe("OAuth token lifetime", () => {
  it("renews when no access token is held", async () => {
    tokenReplies.push(tokenBody("a-1", "r-1"));
    const credential = oauth();

    expect(await credential.getAccessToken()).toBe("a-1");

    const [call] = tokenCalls();
    expect(call.url).toBe(`${BASE}/oauth/token`);
    expect(call.headers["Content-Type"]).toBe(
      "application/x-www-form-urlencoded"
    );
    const form = new URLSearchParams(call.body);
    expect(form.get("grant_type")).toBe("refresh_token");
    expect(form.get("refresh_token")).toBe("refresh-0");
    expect(form.get("client_id")).toBe("client-1");
    expect(form.get("client_secret")).toBeNull();
  });

  it("keeps a token with more than 60 seconds left", async () => {
    const credential = oauth({
      accessToken: "a-live",
      expiresAt: inFuture(120_000),
    });

    expect(await credential.getAccessToken()).toBe("a-live");
    expect(tokenCalls()).toHaveLength(0);
  });

  it("renews early when under 60 seconds remain", async () => {
    tokenReplies.push(tokenBody("a-1", "r-1"));
    const credential = oauth({
      accessToken: "a-old",
      expiresAt: inFuture(30_000),
    });

    expect(await credential.getAccessToken()).toBe("a-1");
    expect(tokenCalls()).toHaveLength(1);
    expect(credential.expiresAt!.getTime()).toBeGreaterThan(
      Date.now() + 3_000_000
    );
  });

  it("targets the auth base URL when one is given", async () => {
    tokenReplies.push(tokenBody("a-1", "r-1"));
    const credential = oauth({ baseUrl: "https://auth.test/" });

    await credential.getAccessToken();

    expect(tokenCalls()[0].url).toBe("https://auth.test/oauth/token");
  });

  it("defaults the auth server to the client's host", async () => {
    tokenReplies.push(tokenBody("a-1", "r-1"));
    const client = invoice(oauth({ baseUrl: undefined }));

    await client.readiness();

    expect(tokenCalls()[0].url).toBe(`${BASE}/oauth/token`);
  });
});

describe("OAuth rotation", () => {
  it("hands the new pair to onRefresh and uses it next time", async () => {
    tokenReplies.push(tokenBody("a-1", "r-1"), tokenBody("a-2", "r-2"));
    const seen: OAuthTokens[] = [];
    const credential = oauth({
      accessToken: "a-old",
      expiresAt: inFuture(1_000),
      onRefresh: (tokens) => {
        seen.push(tokens);
      },
    });

    await credential.getAccessToken();
    await credential.refresh("a-1");

    expect(seen.map((t) => [t.accessToken, t.refreshToken])).toEqual([
      ["a-1", "r-1"],
      ["a-2", "r-2"],
    ]);
    expect(seen[0].expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(
      new URLSearchParams(tokenCalls()[1].body).get("refresh_token")
    ).toBe("r-1");
  });

  it("serializes concurrent refreshes through the lock", async () => {
    tokenReplies.push(tokenBody("a-1", "r-1"));
    const credential = oauth();

    const tokens = await Promise.all([
      credential.getAccessToken(),
      credential.getAccessToken(),
      credential.getAccessToken(),
    ]);

    expect(tokens).toEqual(["a-1", "a-1", "a-1"]);
    expect(tokenCalls()).toHaveLength(1);
  });

  it("uses an injected lock around the refresh", async () => {
    tokenReplies.push(tokenBody("a-1", "r-1"));
    const events: string[] = [];
    const lock: OAuthLock = {
      acquire: async () => {
        events.push("acquire");
      },
      release: async () => {
        events.push("release");
      },
    };

    await oauth({ lock }).getAccessToken();

    expect(events).toEqual(["acquire", "release"]);
  });

  it("raises the API error with its message when the refresh is refused", async () => {
    tokenReplies.push({
      status: 400,
      body: { error: "invalid_grant", error_description: "token revoked" },
    });
    const credential = oauth();

    const failure = await credential.getAccessToken().catch((e) => e);

    expect(failure).toBeInstanceOf(APIError);
    expect(failure.statusCode).toBe(400);
    expect(failure.detail).toBe("token revoked");
  });
});

describe("Client with an OAuth credential", () => {
  it("sends the current access token on every request", async () => {
    const client = invoice(
      oauth({ accessToken: "a-live", expiresAt: inFuture(120_000) })
    );

    await client.readiness();

    expect(apiCalls()[0].headers.Authorization).toBe("Bearer a-live");
  });

  it("renews once on a 401 and repeats the request once", async () => {
    tokenReplies.push(tokenBody("a-new", "r-1"));
    apiReplies.push(401, 200);
    const client = invoice(
      oauth({ accessToken: "a-old", expiresAt: inFuture(120_000) })
    );

    const result = await client.readiness();

    expect(result).toEqual({ ok: true });
    expect(apiCalls().map((c) => c.headers.Authorization)).toEqual([
      "Bearer a-old",
      "Bearer a-new",
    ]);
    expect(tokenCalls()).toHaveLength(1);
  });

  it("raises the authentication error when the retry is also refused", async () => {
    tokenReplies.push(tokenBody("a-new", "r-1"));
    apiReplies.push(401, 401);
    const client = invoice(
      oauth({ accessToken: "a-old", expiresAt: inFuture(120_000) })
    );

    const failure = await client.readiness().catch((e) => e);

    expect(failure).toBeInstanceOf(APIError);
    expect(failure.statusCode).toBe(401);
    expect(apiCalls()).toHaveLength(2);
    expect(tokenCalls()).toHaveLength(1);
  });

  it("raises the refresh error when the renewal on a 401 is refused", async () => {
    tokenReplies.push({
      status: 400,
      body: { error: "invalid_grant", error_description: "token revoked" },
    });
    apiReplies.push(401);
    const client = invoice(
      oauth({ accessToken: "a-old", expiresAt: inFuture(120_000) })
    );

    const failure = await client.readiness().catch((e) => e);

    expect(failure).toBeInstanceOf(APIError);
    expect(failure.detail).toBe("token revoked");
    expect(apiCalls()).toHaveLength(1);
  });

  it("does not refresh again when another call already replaced the token", async () => {
    tokenReplies.push(tokenBody("a-new", "r-1"));
    apiReplies.push(401, 401, 200, 200);
    const client = invoice(
      oauth({ accessToken: "a-old", expiresAt: inFuture(120_000) })
    );

    await Promise.all([client.readiness(), client.readiness()]);

    expect(tokenCalls()).toHaveLength(1);
  });

  it("never retries a fixed key", async () => {
    apiReplies.push(401);
    const client = invoice("fixed-key");

    const failure = await client.readiness().catch((e) => e);

    expect(failure).toBeInstanceOf(APIError);
    expect(failure.statusCode).toBe(401);
    expect(apiCalls()).toHaveLength(1);
    expect(tokenCalls()).toHaveLength(0);
    expect(apiCalls()[0].headers.Authorization).toBe("Bearer fixed-key");
  });
});

describe("OAuth secrecy", () => {
  it("keeps tokens out of string, inspect and JSON forms", () => {
    const credential = oauth({
      accessToken: "a-secret-access",
      expiresAt: inFuture(120_000),
    });

    const shown = [
      String(credential),
      inspect(credential),
      JSON.stringify(credential),
    ].join(" ");

    expect(shown).not.toContain("a-secret-access");
    expect(shown).not.toContain("refresh-0");
    expect(shown).toContain("client-1");
  });

  it("keeps tokens out of errors", async () => {
    tokenReplies.push(tokenBody("a-new", "r-secret-new"));
    apiReplies.push(401, 401);
    const client = invoice(
      oauth({
        accessToken: "a-secret-old",
        refreshToken: "r-secret-old",
        expiresAt: inFuture(120_000),
      })
    );

    const failure = await client.readiness().catch((e) => e);
    const shown = `${failure.message} ${inspect(failure)}`;

    for (const secret of ["a-secret-old", "r-secret-old", "a-new"]) {
      expect(shown).not.toContain(secret);
    }
  });
});
