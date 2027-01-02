import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { beforeEach, describe, expect, it } from "vitest";

import {
  APIError,
  COMPANY_HEADER,
  InvoiceError,
  ItemImageLimitReachedError,
  ItemImageNotFoundError,
  ItemImagesUnavailableError,
  Items,
  RateLimitedError,
} from "../src";

const BASE = "https://sdk.test/api/v1";
const ITEM_ID = "5c1f0a52-3b7e-4d18-8a26-9e4b7c2d1f03";
const IMAGE_ID = "9d2a6f10-1c44-4b5e-9a07-3f6e8b1c2d55";

const IMAGE = {
  id: IMAGE_ID,
  url: "https://files.test/a.jpg?sig=1",
  content_type: "image/jpeg",
  size: 48213,
  width: 1200,
  height: 1200,
  position: 0,
  is_primary: true,
  source: "manual",
  external_reference: null,
  checksum: "ab".repeat(32),
  created_at: "2027-01-01T22:00:00Z",
};

const GALLERY = {
  enabled: true,
  max_images: 10,
  max_file_bytes: 4194304,
  max_url_bytes: 5242880,
  content_types: ["image/jpeg", "image/png", "image/webp"],
  data: [IMAGE],
};

type Call = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
  form?: FormData;
};

let calls: Call[];

beforeEach(() => {
  calls = [];
});

function fakeFetch(status = 200, reply: unknown = {}): typeof fetch {
  return (async (input: string, init: RequestInit) => {
    const form = init.body instanceof FormData ? init.body : undefined;
    calls.push({
      method: String(init.method),
      url: String(input),
      headers: init.headers as Record<string, string>,
      body:
        init.body === undefined || form
          ? undefined
          : JSON.parse(String(init.body)),
      form,
    });
    if (status === 204) return new Response(null, { status });
    return new Response(JSON.stringify(reply), { status });
  }) as unknown as typeof fetch;
}

function items(status = 200, reply: unknown = {}, company?: string): Items {
  return new Items({
    apiKey: "k",
    baseUrl: "https://sdk.test",
    fetch: fakeFetch(status, reply),
    company,
  });
}

describe("Items images", () => {
  it("reads the gallery", async () => {
    const gallery = await items(200, GALLERY).images(ITEM_ID);

    expect(gallery.enabled).toBe(true);
    expect(gallery.data[0].id).toBe(IMAGE_ID);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe(`${BASE}/items/${ITEM_ID}/images`);
  });

  it("sends the company header", async () => {
    await items(200, GALLERY).images(ITEM_ID, { company: "co-1" });

    expect(calls[0].headers[COMPANY_HEADER]).toBe("co-1");
  });

  it("sends bytes as multipart without a JSON content type", async () => {
    const saved = await items(201, IMAGE).addImage(
      ITEM_ID,
      new Uint8Array([1, 2, 3]),
      { isPrimary: true, filename: "a.png", contentType: "image/png" }
    );

    const call = calls[0];
    expect(saved.created).toBe(true);
    expect(saved.image.id).toBe(IMAGE_ID);
    expect(call.method).toBe("POST");
    expect(call.url).toBe(`${BASE}/items/${ITEM_ID}/images`);
    expect(call.headers["Content-Type"]).toBeUndefined();
    expect(call.form?.get("is_primary")).toBe("true");
    const file = call.form?.get("file") as File;
    expect(file.name).toBe("a.png");
    expect(file.type).toBe("image/png");
    expect(file.size).toBe(3);
  });

  it("reads a path and keeps its name", async () => {
    const dir = await mkdtemp(join(tmpdir(), "img-"));
    const path = join(dir, "photo.jpg");
    await writeFile(path, Buffer.from([9, 9]));

    await items(200, IMAGE).addImage(ITEM_ID, path);

    const file = calls[0].form?.get("file") as File;
    expect(file.name).toBe("photo.jpg");
    expect(file.size).toBe(2);
    expect(calls[0].form?.get("is_primary")).toBe("false");
  });

  it("answers created false on a 200", async () => {
    const saved = await items(200, IMAGE).addImage(
      ITEM_ID,
      new Uint8Array([1])
    );

    expect(saved.created).toBe(false);
  });

  it("sends a blob under its own name", async () => {
    const blob = new Blob([new Uint8Array([1, 2])], { type: "image/webp" });

    await items(201, IMAGE).addImage(ITEM_ID, blob, { filename: "b.webp" });

    const file = calls[0].form?.get("file") as File;
    expect(file.name).toBe("b.webp");
    expect(file.type).toBe("image/webp");
  });

  it("asks the API to download a URL", async () => {
    const saved = await items(201, IMAGE).addImageUrl(
      ITEM_ID,
      "https://cdn.test/a.jpg",
      { source: "nuvemshop", externalReference: "v-1", isPrimary: true }
    );

    expect(saved.created).toBe(true);
    expect(calls[0].url).toBe(`${BASE}/items/${ITEM_ID}/images/url`);
    expect(calls[0].body).toEqual({
      url: "https://cdn.test/a.jpg",
      source: "nuvemshop",
      external_reference: "v-1",
      is_primary: true,
    });
  });

  it("defaults the URL body", async () => {
    await items(200, IMAGE).addImageUrl(ITEM_ID, "https://cdn.test/a.jpg");

    expect(calls[0].body).toEqual({
      url: "https://cdn.test/a.jpg",
      source: "manual",
      external_reference: null,
      is_primary: false,
    });
  });

  it("orders the gallery", async () => {
    const gallery = await items(200, GALLERY).orderImages(ITEM_ID, [IMAGE_ID]);

    expect(gallery.data).toHaveLength(1);
    expect(calls[0].method).toBe("PUT");
    expect(calls[0].url).toBe(`${BASE}/items/${ITEM_ID}/images/order`);
    expect(calls[0].body).toEqual({ image_ids: [IMAGE_ID] });
  });

  it("chooses the primary", async () => {
    await items(200, GALLERY).setPrimaryImage(ITEM_ID, IMAGE_ID);

    expect(calls[0].method).toBe("PUT");
    expect(calls[0].url).toBe(
      `${BASE}/items/${ITEM_ID}/images/${IMAGE_ID}/primary`
    );
  });

  it("deletes with no body to decode", async () => {
    const result = await items(204).deleteImage(ITEM_ID, IMAGE_ID);

    expect(result).toBeUndefined();
    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].url).toBe(`${BASE}/items/${ITEM_ID}/images/${IMAGE_ID}`);
  });

  it("escapes ids as one segment and refuses dots", async () => {
    await items(200, GALLERY).setPrimaryImage("a/b", "c d");

    expect(calls[0].url).toBe(`${BASE}/items/a%2Fb/images/c%20d/primary`);
    await expect(items().deleteImage(ITEM_ID, "..")).rejects.toThrow();
    await expect(items().images(".")).rejects.toThrow();
  });

  it("names the image errors", async () => {
    await expect(
      items(404, {
        detail: { code: "ITEM_IMAGE_NOT_FOUND", message: "no image" },
      }).deleteImage(ITEM_ID, IMAGE_ID)
    ).rejects.toBeInstanceOf(ItemImageNotFoundError);
    await expect(
      items(409, {
        detail: { code: "ITEM_IMAGE_LIMIT_REACHED", message: "full" },
      }).addImageUrl(ITEM_ID, "https://cdn.test/a.jpg")
    ).rejects.toBeInstanceOf(ItemImageLimitReachedError);
    await expect(
      items(503, {
        detail: { code: "ITEM_IMAGES_UNAVAILABLE", message: "off" },
      }).deleteImage(ITEM_ID, IMAGE_ID)
    ).rejects.toBeInstanceOf(ItemImagesUnavailableError);
  });

  it("keeps the other refusals as APIError with a code", async () => {
    const error = await items(422, {
      detail: { code: "ITEM_IMAGE_UNSUPPORTED_TYPE", message: "gif" },
    })
      .addImage(ITEM_ID, new Uint8Array([1]))
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(APIError);
    expect((error as APIError).code).toBe("ITEM_IMAGE_UNSUPPORTED_TYPE");

    const big = await items(413, {
      detail: { code: "ITEM_IMAGE_TOO_LARGE", message: "big" },
    })
      .addImage(ITEM_ID, new Uint8Array([1]))
      .catch((e: unknown) => e);
    expect((big as APIError).statusCode).toBe(413);
  });

  it("refuses a non-JSON answer to a send", async () => {
    const client = new Items({
      apiKey: "k",
      baseUrl: "https://sdk.test",
      fetch: (async () =>
        new Response("<html>", { status: 201 })) as unknown as typeof fetch,
    });

    await expect(
      client.addImageUrl(ITEM_ID, "https://cdn.test/a.jpg")
    ).rejects.toBeInstanceOf(InvoiceError);
  });

  it("surfaces the rate limit", async () => {
    await expect(
      items(429, { detail: { message: "slow" } }).addImageUrl(
        ITEM_ID,
        "https://cdn.test/a.jpg"
      )
    ).rejects.toBeInstanceOf(RateLimitedError);
  });

  it("keeps images on the catalog item type", async () => {
    const item = await items(200, {
      id: ITEM_ID,
      images: [IMAGE],
      primary_image_url: IMAGE.url,
    }).get(ITEM_ID);

    expect(item.images[0].id).toBe(IMAGE_ID);
    expect(item.primary_image_url).toBe(IMAGE.url);
  });
});
