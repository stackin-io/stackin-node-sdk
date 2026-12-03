/**
 * The person behind an OAuth token: /me, their account and their
 * notifications.
 *
 * Connected app only. These routes read a person, and an API key belongs
 * to a company, so an API key gets a 403 APIError whose detail carries
 * user_required. An OAuth token needs account:read for profile() and
 * account(), billing:read for the usage, plans, ledger and credit packs,
 * and notifications for the bell; without the scope the 403 is
 * insufficient_scope. No company is named: the answers cover the
 * companies the token was granted.
 */
import { Client, PageQuery, pageQuery } from "./client";
import { ValidationError } from "./errors";
import { segment } from "./segment";

/** Narrows the account's ledger; limit, offset and sortBy/orderBy page it. */
export interface CreditTransactionQuery extends Omit<PageQuery, "company"> {
  /** Purchases, grants or consumption, as the ledger names the kind. */
  type?: string;
  /** Only the rows of one company the token covers. */
  companyId?: string;
  /** Only rows since this moment: a Date or an ISO 8601 string. */
  since?: Date | string;
}

/** A page of the notification inbox. */
export interface NotificationQuery {
  /** 1 to 100; the API's default applies when left out. */
  limit?: number;
  offset?: number;
}

function sinceValue(value: Date | string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new ValidationError("since is not a valid date");
    }
    return value.toISOString();
  }
  return value;
}

/** Client for the user's profile, paying account and notifications. */
export class Me extends Client {
  /** The user who approved the token: id, e-mail, name and language. */
  async profile(): Promise<Record<string, unknown>> {
    return this.request("GET", "/me");
  }

  /**
   * The account the user bills on and its balance, shared by every
   * company on it; companies lists only those the token covers.
   */
  async account(): Promise<Record<string, unknown>> {
    return this.request("GET", "/me/account");
  }

  /**
   * The plan and how much of it the account has used, account-wide;
   * companies_on_account counts only the companies the token covers.
   */
  async usage(): Promise<Record<string, unknown>> {
    return this.request("GET", "/me/account/usage");
  }

  /**
   * Usage by company and day, the money charged and the next renewal,
   * account-wide; companies holds only those the token covers.
   */
  async usageDetails(): Promise<Record<string, unknown>> {
    return this.request("GET", "/me/account/usage/details");
  }

  /** The plans the account can switch to without checkout. A plain list. */
  async plans(): Promise<Array<Record<string, unknown>>> {
    return this.requestList("GET", "/me/account/plans");
  }

  /**
   * The account's ledger of purchases, grants and consumption, a page.
   * Empty unless the user owns the account.
   */
  async creditTransactions(
    options: CreditTransactionQuery = {}
  ): Promise<Record<string, unknown>> {
    const query = pageQuery(options);
    if (options.type !== undefined) query.type = options.type;
    if (options.companyId !== undefined) query.company_id = options.companyId;
    if (options.since !== undefined) query.since = sinceValue(options.since);
    return this.request("GET", "/me/account/credit-transactions", { query });
  }

  /** The credit packs available for purchase. A plain list. */
  async creditPacks(): Promise<Array<Record<string, unknown>>> {
    return this.requestList("GET", "/me/account/credit-packs");
  }

  /**
   * A page of the user's notifications about the companies the token
   * covers, or about none, unread first, with the unread count and the
   * total.
   */
  async notifications(
    options: NotificationQuery = {}
  ): Promise<Record<string, unknown>> {
    const query: Record<string, string> = {};
    if (options.limit !== undefined) {
      if (
        !Number.isInteger(options.limit) ||
        options.limit < 1 ||
        options.limit > 100
      ) {
        throw new ValidationError("limit must be 1 to 100");
      }
      query.limit = String(options.limit);
    }
    if (options.offset !== undefined) {
      if (!Number.isInteger(options.offset) || options.offset < 0) {
        throw new ValidationError("offset must be 0 or more");
      }
      query.offset = String(options.offset);
    }
    return this.request("GET", "/me/notifications", { query });
  }

  /**
   * Marks one notification read. An id the inbox does not show, another
   * company's included, is an APIError 404.
   */
  async markNotificationRead(notificationId: string): Promise<void> {
    await this.send(
      "POST",
      `/me/notifications/${segment(notificationId)}/read`
    );
  }

  /** Marks every open notification the inbox shows as read. */
  async markAllNotificationsRead(): Promise<void> {
    await this.send("POST", "/me/notifications/read-all");
  }
}
