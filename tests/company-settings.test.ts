import { beforeEach, describe, expect, it } from "vitest";

import { Company, ValidationError } from "../src";

let bodies: unknown[];

beforeEach(() => {
  bodies = [];
});

function company(status = 200) {
  return new Company({
    apiKey: "k",
    baseUrl: "https://sdk.test",
    fetch: (async (_input: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response("{}", { status });
    }) as unknown as typeof fetch,
  });
}

describe("receivedSyncEnabled", () => {
  it("sends true and false", async () => {
    await company().update({ receivedSyncEnabled: true });
    await company().update({ receivedSyncEnabled: false });

    expect(bodies).toEqual([
      { received_sync_enabled: true },
      { received_sync_enabled: false },
    ]);
  });

  it("refuses a non-boolean", async () => {
    for (const value of ["true", 1, 0, {}]) {
      await expect(
        company().update({ receivedSyncEnabled: value as unknown as boolean })
      ).rejects.toBeInstanceOf(ValidationError);
    }

    expect(bodies).toHaveLength(0);
  });

  it("leaves it out when unset", async () => {
    await company().update({ fiscalFields: { taxRegime: "4" } });

    expect(bodies).toEqual([{ fiscal_fields: { tax_regime: "4" } }]);
  });

  it("maps a non-owner to a 403 APIError", async () => {
    await expect(
      company(403).update({ receivedSyncEnabled: false })
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("nfseRecipientCpfAddress", () => {
  it("sends 1, 0 and the empty string", async () => {
    for (const value of ["1", "0", ""]) {
      await company().update({
        fiscalFields: { nfseRecipientCpfAddress: value },
      });
    }

    expect(bodies).toEqual(
      ["1", "0", ""].map((value) => ({
        fiscal_fields: { nfse_recipient_cpf_address: value },
      }))
    );
  });

  it("refuses any other value", async () => {
    await expect(
      company().update({ fiscalFields: { nfseRecipientCpfAddress: "2" } })
    ).rejects.toBeInstanceOf(ValidationError);
    expect(bodies).toHaveLength(0);
  });
});
