import { Readable } from "node:stream";

const privateKey = process.env.IMAGEKIT_PRIVATE_KEY || "";
const urlEndpoint = (process.env.IMAGEKIT_URL_ENDPOINT || "").replace(
  /\/+$/,
  "",
);
const folder = (process.env.IMAGEKIT_FOLDER || "/skillbridge").replace(
  /\/+$/,
  "",
);

function assertConfigured() {
  if (!privateKey || !urlEndpoint) {
    const error = new Error(
      "ImageKit is not configured. Set IMAGEKIT_PRIVATE_KEY and IMAGEKIT_URL_ENDPOINT in .env.",
    );
    error.status = 503;
    throw error;
  }
}

function authHeader() {
  return `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;
}

async function ikRequest(url, options = {}) {
  assertConfigured();
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: authHeader(),
      ...options.headers,
    },
    signal: options.signal || AbortSignal.timeout(15_000),
  });
  if (response.status === 404) {
    const notFound = new Error("ImageKit file not found");
    notFound.status = 404;
    throw notFound;
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    const error = new Error(
      `ImageKit API error (${response.status}): ${text.slice(0, 200)}`,
    );
    error.status = 502;
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

async function findByKey(Key) {
  const query = encodeURIComponent(`name="${Key}"`);
  const path = encodeURIComponent(folder);
  const results = await ikRequest(
    `https://api.imagekit.io/v1/files?searchQuery=${query}&path=${path}&limit=1`,
  );
  const file = Array.isArray(results) ? results[0] : null;
  if (!file) {
    const notFound = new Error("File not found in ImageKit");
    notFound.status = 404;
    throw notFound;
  }
  return file;
}

export const files = {
  isConfigured: () => Boolean(privateKey && urlEndpoint),
  ready: async () => Boolean(privateKey && urlEndpoint),
  upload: async (Key, Body, ContentType, filename) => {
    assertConfigured();
    const form = new FormData();
    form.append("file", new Blob([Body], { type: ContentType }), filename);
    form.append("fileName", Key);
    form.append("folder", folder);
    form.append("useUniqueFileName", "false");
    form.append(
      "customMetadata",
      JSON.stringify({ filename, contentType: ContentType }),
    );
    const data = await ikRequest(
      "https://upload.imagekit.io/api/v1/files/upload",
      {
        method: "POST",
        body: form,
      },
    );
    return {
      key: Key,
      fileId: data.fileId,
      url: data.url,
      size: data.size ?? Body.length,
    };
  },
  metadata: async (Key) => {
    const file = await findByKey(Key);
    return {
      Metadata: {
        filename: file.customMetadata?.filename || file.name,
      },
      ContentType:
        file.customMetadata?.contentType ||
        file.mime ||
        "application/octet-stream",
      ContentLength: file.size,
      url: file.url,
    };
  },
  download: async (Key) => {
    const file = await findByKey(Key);
    const response = await fetch(file.url, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok || !response.body) {
      const error = new Error(
        `ImageKit CDN fetch failed (${response.status})`,
      );
      error.status = response.status === 404 ? 404 : 502;
      throw error;
    }
    return {
      ContentType:
        file.customMetadata?.contentType ||
        response.headers.get("content-type") ||
        "application/octet-stream",
      Metadata: {
        filename: file.customMetadata?.filename || file.name,
      },
      Body: Readable.fromWeb(response.body),
    };
  },
  remove: async (Key) => {
    const file = await findByKey(Key);
    await ikRequest(`https://api.imagekit.io/v1/files/${file.fileId}`, {
      method: "DELETE",
    });
  },
  signed: async (Key) => {
    const file = await findByKey(Key);
    return file.url;
  },
};
