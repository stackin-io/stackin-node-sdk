/**
 * What a connector reports about the platform accounts it serves:
 * GET /integrations, read only.
 *
 * Company data, so every method takes company for one call over the
 * client's own. An OAuth credential needs integration:read; an API key
 * has it. Only the integrations of the credential's own environment are
 * returned.
 */
import { Client, CompanyOption } from "./client";
import { ValidationError } from "./errors";
import { segment } from "./segment";

/** Narrows the orders of one integration; the API pages by number, not offset. */
export interface OrderQuery extends CompanyOption {
  /** An order status such as authorized or pending_tax_id. */
  status?: string;
  /** 1 to 10000; the API's default is 1. */
  page?: number;
  /** 1 to 100; the API's default is 20. */
  perPage?: number;
}

function inRange(
  name: string,
  value: number,
  min: number,
  max: number
): string {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ValidationError(`${name} must be ${min} to ${max}`);
  }
  return String(value);
}

/** Client for the company's integrations. */
export class Integrations extends Client {
  /**
   * Every integration of the company in the credential's environment,
   * uninstalled ones included, with its order counts. A plain list.
   */
  async list(
    options: CompanyOption = {}
  ): Promise<Array<Record<string, unknown>>> {
    return this.requestList("GET", "/integrations", {
      company: options.company,
    });
  }

  /**
   * One integration, by the id list() returns. An id this company does
   * not have is an APIError 404.
   */
  async get(
    integrationId: string,
    options: CompanyOption = {}
  ): Promise<Record<string, unknown>> {
    return this.request("GET", `/integrations/${segment(integrationId)}`, {
      company: options.company,
    });
  }

  /**
   * The integration's orders, most recently updated first, a page.
   * status filters by order status; an unknown id is an APIError 404.
   */
  async orders(
    integrationId: string,
    options: OrderQuery = {}
  ): Promise<Record<string, unknown>> {
    const query: Record<string, string> = {};
    if (options.status !== undefined) query.status = options.status;
    if (options.page !== undefined) {
      query.page = inRange("page", options.page, 1, 10000);
    }
    if (options.perPage !== undefined) {
      query.per_page = inRange("perPage", options.perPage, 1, 100);
    }
    return this.request(
      "GET",
      `/integrations/${segment(integrationId)}/orders`,
      { query, company: options.company }
    );
  }

  /**
   * The personal-data requests the platform forwarded for this
   * integration, newest first. A plain list; an unknown id is an
   * APIError 404.
   */
  async dataRequests(
    integrationId: string,
    options: CompanyOption = {}
  ): Promise<Array<Record<string, unknown>>> {
    return this.requestList(
      "GET",
      `/integrations/${segment(integrationId)}/data-requests`,
      { company: options.company }
    );
  }
}
