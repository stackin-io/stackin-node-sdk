import { APIError, ConnectionFailedError, InvoiceError } from "./errors";

export const EXPIRY_MARGIN_MS = 60_000;

/** The pair a refresh produced, for the caller to persist. */
export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

/** Serializes the refresh; supply one that spans processes to share a refresh token. */
export interface OAuthLock {
  acquire(): Promise<void>;
  release(): Promise<void> | void;
}

export interface OAuthOptions {
  clientId: string;
  refreshToken: string;
  accessToken?: string;
  expiresAt?: Date;

  /** The auth server. Defaults to the host of the client that uses it. */
  baseUrl?: string;

  /** Called with the new pair after every refresh, before the call that needed it goes out. */
  onRefresh?: (tokens: OAuthTokens) => Promise<void> | void;

  /** Defaults to an in-process lock. */
  lock?: OAuthLock;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export class MemoryLock implements OAuthLock {
  private held = false;
  private waiting: Array<() => void> = [];

  async acquire(): Promise<void> {
    if (!this.held) {
      this.held = true;
      return;
    }

    await new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  release(): void {
    const next = this.waiting.shift();
    if (next) {
      next();
      return;
    }

    this.held = false;
  }
}

/**
 * A public-client OAuth2 credential that renews itself.
 *
 * Pass it as the apiKey of any client. The access token is renewed
 * when under 60 seconds remain, or on a 401, and each renewal rotates
 * the refresh token: persist the new pair in onRefresh. The tokens
 * never appear in toString, inspect or JSON.
 */
export class OAuth {
  readonly clientId: string;
  baseUrl?: string;
  readonly onRefresh?: (tokens: OAuthTokens) => Promise<void> | void;
  readonly lock: OAuthLock;
  timeoutMs: number;
  fetchImpl?: typeof fetch;

  #refreshToken: string;
  #accessToken?: string;
  #expiresAt?: Date;

  constructor(options: OAuthOptions) {
    this.clientId = options.clientId;
    this.#refreshToken = options.refreshToken;
    this.#accessToken = options.accessToken;
    this.#expiresAt = options.expiresAt;
    this.baseUrl = options.baseUrl?.replace(/\/+$/, "");
    this.onRefresh = options.onRefresh;
    this.lock = options.lock ?? new MemoryLock();
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.fetchImpl = options.fetch;
  }

  get expiresAt(): Date | undefined {
    return this.#expiresAt;
  }

  /** The access token to send now, renewed first when it is missing or about to expire. */
  async getAccessToken(): Promise<string> {
    if (!this.needsRefresh()) return this.#accessToken as string;

    await this.lock.acquire();
    try {
      if (!this.needsRefresh()) return this.#accessToken as string;

      return await this.exchange();
    } finally {
      await this.lock.release();
    }
  }

  /**
   * Renews the access token after the server refused rejected. When
   * another caller already replaced it, that one is returned instead.
   */
  async refresh(rejected?: string): Promise<string> {
    await this.lock.acquire();
    try {
      if (
        rejected !== undefined &&
        this.#accessToken !== undefined &&
        this.#accessToken !== rejected
      ) {
        return this.#accessToken;
      }

      return await this.exchange();
    } finally {
      await this.lock.release();
    }
  }

  toString(): string {
    return `OAuth(clientId=${this.clientId})`;
  }

  toJSON(): Record<string, unknown> {
    return { clientId: this.clientId };
  }

  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return this.toString();
  }

  private needsRefresh(): boolean {
    if (!this.#accessToken) return true;
    if (!this.#expiresAt) return false;

    return this.#expiresAt.getTime() - Date.now() < EXPIRY_MARGIN_MS;
  }

  private async exchange(): Promise<string> {
    if (!this.baseUrl) {
      throw new InvoiceError("OAuth needs a baseUrl outside a client");
    }

    const fetchImpl = this.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      response = await fetchImpl(`${this.baseUrl}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: this.#refreshToken,
          client_id: this.clientId,
        }).toString(),
        signal: controller.signal,
      });
    } catch (err) {
      throw new ConnectionFailedError(
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      clearTimeout(timer);
    }

    const body = parseBody(await response.text());
    if (!response.ok) {
      throw new APIError(response.status, failureDetail(body));
    }

    const accessToken = body.access_token;
    if (typeof accessToken !== "string" || !accessToken) {
      throw new InvoiceError("unexpected token response");
    }

    const refreshToken =
      typeof body.refresh_token === "string" && body.refresh_token
        ? body.refresh_token
        : this.#refreshToken;
    const lifetime = typeof body.expires_in === "number" ? body.expires_in : 0;
    const expiresAt = new Date(Date.now() + lifetime * 1000);

    this.#accessToken = accessToken;
    this.#refreshToken = refreshToken;
    this.#expiresAt = expiresAt;

    if (this.onRefresh) {
      await this.onRefresh({ accessToken, refreshToken, expiresAt });
    }

    return accessToken;
  }
}

function parseBody(text: string): Record<string, unknown> {
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }

  return {};
}

function failureDetail(body: Record<string, unknown>): string {
  for (const key of ["error_description", "detail", "error", "message"]) {
    const value = body[key];
    if (typeof value === "string" && value) return value;
  }

  return "token refresh failed";
}
