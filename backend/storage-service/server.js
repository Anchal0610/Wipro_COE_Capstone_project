import { randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";
import express from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { allowedType, safeFilename } from "./file-policy.js";
import { files } from "./provider.js";

const app = express();
app.disable("x-powered-by");
const jwks = createRemoteJWKSet(
  new URL(
    process.env.JWT_JWKS_URL ||
      `http://${process.env.AUTH_SERVICE_HOST || "localhost"}:8081/api/auth/jwks`,
  ),
);
const limit = Number(process.env.MAX_UPLOAD_BYTES || 8_388_608);
if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50_000_000)
  throw new Error("Invalid upload limit");
const keyPattern =
  /^[1-9]\d{0,18}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

app.use((request, response, next) => {
  response.set("X-Content-Type-Options", "nosniff");
  if (request.path === "/healthz") return next();
  const started = performance.now();
  response.on("finish", () =>
    console.info(
      request.method,
      request.path,
      response.statusCode,
      Math.round(performance.now() - started) + "ms",
    ),
  );
  next();
});
app.get("/healthz", (_request, response) => {
  response.status(200).json({
    status: "ok",
    provider: "imagekit",
    configured: files.isConfigured(),
  });
});
app.use("/api/storage/files", async (request, response, next) => {
  const match = /^Bearer (\S+)$/.exec(request.get("authorization") || "");
  if (!match) return response.sendStatus(401);
  try {
    const { payload } = await jwtVerify(match[1], jwks, {
      issuer: "skillbridge",
      audience: "skillbridge-api",
      algorithms: ["RS256"],
    });
    if (!/^[1-9]\d{0,18}$/.test(payload.sub || ""))
      return response.sendStatus(401);
    request.user = payload;
    next();
  } catch {
    response.sendStatus(401);
  }
});

app.post(
  "/api/storage/files",
  express.raw({ type: () => true, limit }),
  async (request, response) => {
    const type = (request.get("content-type") || "")
      .split(";", 1)[0]
      .toLowerCase();
    if (!Buffer.isBuffer(request.body) || !allowedType(request.body, type)) {
      return response.status(415).json({
        detail: "Upload a PNG, JPEG or PDF with a matching file signature",
      });
    }
    const key = `${request.user.sub}-${randomUUID()}`;
    const filename = safeFilename(request.get("x-file-name"));
    const uploaded = await files.upload(key, request.body, type, filename);
    response.status(201).json({
      key,
      filename,
      type,
      size: request.body.length,
      url: uploaded.url,
    });
  },
);

function owner(request, response, next) {
  const key = request.params.key;
  if (!keyPattern.test(key) || !key.startsWith(`${request.user.sub}-`))
    return response.sendStatus(404);
  next();
}

app.get(
  "/api/storage/files/:key/metadata",
  owner,
  async (request, response) => {
    const data = await files.metadata(request.params.key);
    response.json({
      key: request.params.key,
      filename: data.Metadata?.filename,
      type: data.ContentType,
      size: data.ContentLength,
      url: data.url,
    });
  },
);
app.get(
  "/api/storage/files/:key/signed-url",
  owner,
  async (request, response) => {
    await files.metadata(request.params.key);
    response
      .set("Cache-Control", "no-store")
      .json({ url: await files.signed(request.params.key), expiresIn: 120 });
  },
);
app.get("/api/storage/files/:key", owner, async (request, response) => {
  const object = await files.download(request.params.key);
  response.type(object.ContentType || "application/octet-stream");
  response.attachment(safeFilename(object.Metadata?.filename));
  await pipeline(object.Body, response);
});
app.delete("/api/storage/files/:key", owner, async (request, response) => {
  await files.remove(request.params.key);
  response.sendStatus(204);
});
app.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  if (error.status === 413)
    return response
      .status(413)
      .json({ detail: "Upload exceeds the configured limit" });
  if (error.status === 404 || error.$metadata?.httpStatusCode === 404)
    return response.sendStatus(404);
  if (error.status === 503)
    return response.status(503).json({ detail: error.message });
  console.error("Storage request failed", error.message || error.name);
  response
    .status(502)
    .json({ detail: "ImageKit storage could not complete the request" });
});

const server = app.listen(Number(process.env.PORT || 8085), "0.0.0.0");
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close());
