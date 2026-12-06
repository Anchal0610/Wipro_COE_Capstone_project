import { createServer } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { trusted, userRoom, validUserId } from "./policy.js";
import express from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import pg from "pg";
import { createAdapter } from "@socket.io/redis-adapter";
import { createClient } from "redis";
import { Server } from "socket.io";

const publisher = createClient({
  url: process.env.REDIS_URL ?? "redis://localhost:6379",
  password: process.env.REDIS_PASSWORD || undefined,
});
const subscriber = publisher.duplicate();
for (const client of [publisher, subscriber])
  client.on("error", (error) =>
    console.error("Redis connection error", error.message),
  );
const db = new pg.Pool({
  connectionString:
    process.env.NOTIFICATION_DB_URL ||
    "postgresql://notifications_app:local_notifications_password@localhost:5432/notifications_db",
  connectionTimeoutMillis: 3000,
});
db.on("error", (error) =>
  console.error("Notification database connection error", error.code),
);
const jwks = createRemoteJWKSet(
  new URL(
    process.env.JWT_JWKS_URL ||
      `http://${process.env.AUTH_SERVICE_HOST || "localhost"}:8081/api/auth/jwks`,
  ),
);
const app = express();
app.disable("x-powered-by");
const server = createServer(app);
const io = new Server(server, { maxHttpBufferSize: 16_384 });

async function identity(token) {
  const { payload } = await jwtVerify(token, jwks, {
    issuer: "skillbridge",
    audience: "skillbridge-api",
    algorithms: ["RS256"],
  });
  if (!validUserId(payload.sub)) throw new Error("Invalid subject");
  return payload;
}
io.use(async (socket, next) => {
  try {
    const addressHash = createHash("sha256")
      .update(socket.handshake.address || "unknown")
      .digest("hex");
    const count = await publisher.eval(
      "local n=redis.call('incr', KEYS[1]); if n==1 then redis.call('expire', KEYS[1], 60) end; return n",
      { keys: [`skillbridge:socket:attempt:${addressHash}`] },
    );
    if (count > 300) return next(new Error("Too many connection attempts"));
    socket.data.identity = await identity(socket.handshake.auth.token);
    next();
  } catch {
    next(new Error("Unauthorized"));
  }
});
io.on("connection", (socket) => {
  const user = socket.data.identity;
  socket.join(userRoom(user.sub));
  const expires = setTimeout(
    () => socket.disconnect(true),
    Math.max(0, user.exp * 1000 - Date.now()),
  );
  socket.once("disconnect", () => clearTimeout(expires));
  if (process.env.HTTP_ACCESS_LOG === "true")
    console.info("Authenticated Socket.IO connection");
});

if (process.env.HTTP_ACCESS_LOG === "true") {
  server.prependListener("request", (request, response) => {
    const path = request.url.split("?", 1)[0];
    if (path === "/healthz") return;
    const started = performance.now();
    response.once("finish", () =>
      console.info(
        request.method,
        path,
        response.statusCode,
        Math.round(performance.now() - started) + "ms",
      ),
    );
  });
}
app.get("/healthz", async (_request, response) => {
  if (!publisher.isReady || !subscriber.isReady)
    return response.sendStatus(503);
  try {
    await db.query("SELECT 1");
    response.sendStatus(200);
  } catch {
    response.sendStatus(503);
  }
});
app.use("/api/notifications", async (request, response, next) => {
  try {
    const match = /^Bearer (\S+)$/.exec(request.get("authorization") || "");
    if (!match) return response.sendStatus(401);
    request.user = await identity(match[1]);
    next();
  } catch {
    response.sendStatus(401);
  }
});
app.get("/api/notifications", async (request, response) => {
  const { rows } = await db.query(
    "SELECT id,event,message,created_at,read_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100",
    [request.user.sub],
  );
  const { rows: counts } = await db.query(
    "SELECT count(*)::int AS unread FROM notifications WHERE user_id=$1 AND read_at IS NULL",
    [request.user.sub],
  );
  response.json({ items: rows, unread: counts[0].unread });
});
app.patch("/api/notifications/read-all", async (request, response) => {
  await db.query(
    "UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL",
    [request.user.sub],
  );
  response.sendStatus(204);
});
app.patch("/api/notifications/:id/read", async (request, response) => {
  if (!uuid(request.params.id)) return response.sendStatus(404);
  const result = await db.query(
    "UPDATE notifications SET read_at=coalesce(read_at, now()) WHERE id=$1 AND user_id=$2",
    [request.params.id, request.user.sub],
  );
  response.sendStatus(result.rowCount ? 204 : 404);
});
const authBase =
  process.env.AUTH_SERVICE_URL ||
  `http://${process.env.AUTH_SERVICE_HOST || "localhost"}:8081`;
app.get("/api/notifications/announcements", async (request, response) => {
  if (request.user.role !== "ADMIN") return response.sendStatus(403);
  const { rows } = await db.query(
    "SELECT id,message,created_at,recipient_count FROM announcements ORDER BY created_at DESC LIMIT 100",
  );
  response.json(rows);
});
app.post(
  "/api/notifications/announcements",
  express.json({ limit: "4kb" }),
  async (request, response) => {
    if (request.user.role !== "ADMIN") return response.sendStatus(403);
    const message =
      typeof request.body?.message === "string"
        ? request.body.message.trim()
        : "";
    if (!message || message.length > 250)
      return response
        .status(400)
        .json({ detail: "Enter a message between 1 and 250 characters" });
    const users = [];
    let page = 0;
    for (;;) {
      const result = await fetch(new URL(`/api/users?page=${page}`, authBase), {
        headers: { Authorization: request.get("authorization") },
        signal: AbortSignal.timeout(4000),
      });
      if (!result.ok) return response.sendStatus(503);
      const data = await result.json();
      users.push(
        ...data.content
          .filter((user) => user.active && user.role === "EMPLOYEE")
          .map((user) => user.id),
      );
      if (data.last) break;
      if (++page >= 100)
        return response
          .status(422)
          .json({ detail: "Recipient list exceeds the announcement limit" });
    }
    const client = await db.connect();
    const id = randomUUID();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO announcements(id,message,recipient_count) VALUES ($1,$2,$3)",
        [id, message, users.length],
      );
      if (users.length)
        await client.query(
          `INSERT INTO notifications(id,user_id,event,message) SELECT gen_random_uuid(),user_id,'announcement:created',$1
       FROM unnest($2::bigint[]) AS user_id`,
          [message, users],
        );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    if (users.length)
      io.to(users.map(userRoom)).emit("notification:new", {
        event: "announcement:created",
        message,
      });
    response.status(201).json({ id, recipientCount: users.length });
  },
);

const events = new Set([
  "enrollment:created",
  "enrollment:cancelled",
  "lesson:completed",
  "assessment:completed",
  "certificate:generated",
]);
function uuid(value) {
  return (
    typeof value === "string" &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
  );
}
app.post(
  "/internal/events",
  express.json({ limit: "8kb" }),
  async (request, response) => {
    if (
      !trusted(
        request.get("x-internal-token"),
        process.env.NOTIFICATION_INTERNAL_TOKEN,
      )
    )
      return response.sendStatus(403);
    const { id, userId, event, message } = request.body || {};
    if (
      !uuid(id) ||
      !validUserId(userId) ||
      !events.has(event) ||
      typeof message !== "string" ||
      message.length < 1 ||
      message.length > 280
    )
      return response.sendStatus(400);
    const { rows } = await db.query(
      `INSERT INTO notifications(id,user_id,event,message) VALUES ($1,$2,$3,$4)
     ON CONFLICT (id) DO NOTHING RETURNING id,event,message,created_at,read_at`,
      [id, userId, event, message],
    );
    if (rows.length) io.to(userRoom(userId)).emit("notification:new", rows[0]);
    response.sendStatus(204);
  },
);
app.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  console.error("Notification request failed", error.code || error.name);
  response.sendStatus(error.status || 503);
});

await db.query(`CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY, user_id bigint NOT NULL, event varchar(50) NOT NULL,
  message varchar(280) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz
)`);
await db.query(
  "CREATE INDEX IF NOT EXISTS notifications_user_created ON notifications(user_id, created_at DESC)",
);
await db.query(`CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY, message varchar(250) NOT NULL, recipient_count integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
)`);
await Promise.all([publisher.connect(), subscriber.connect()]);
io.adapter(createAdapter(publisher, subscriber));
server.listen(Number(process.env.PORT || 8084), "0.0.0.0");
async function shutdown() {
  await io.close();
  publisher.destroy();
  subscriber.destroy();
  await db.end();
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
