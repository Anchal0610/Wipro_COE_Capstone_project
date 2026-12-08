import { createHash, createHmac, randomUUID } from "node:crypto";
import { trusted, validUserId } from "./policy.js";
import express from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import pg from "pg";

const pusherAppId = process.env.PUSHER_APP_ID || "";
const pusherKey = process.env.PUSHER_KEY || "";
const pusherSecret = process.env.PUSHER_SECRET || "";
const pusherCluster = process.env.PUSHER_CLUSTER || "mt1";
const pusherConfigured = Boolean(pusherAppId && pusherKey && pusherSecret);

const userChannel = (id) => `private-user-${id}`;

async function triggerPusher(channels, event, data) {
  if (!pusherConfigured || !channels.length) return;
  const path = `/apps/${pusherAppId}/events`;
  for (let i = 0; i < channels.length; i += 100) {
    const batch = channels.slice(i, i + 100);
    const body = JSON.stringify({
      name: event,
      channels: batch,
      data: JSON.stringify(data),
    });
    const bodyMd5 = createHash("md5").update(body).digest("hex");
    const timestamp = Math.floor(Date.now() / 1000);
    const query = `auth_key=${pusherKey}&auth_timestamp=${timestamp}&auth_version=1.0&body_md5=${bodyMd5}`;
    const signature = createHmac("sha256", pusherSecret)
      .update(`POST\n${path}\n${query}`)
      .digest("hex");
    const url = `https://api-${pusherCluster}.pusher.com${path}?${query}&auth_signature=${signature}`;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        console.error("Pusher trigger failed", response.status);
      }
    } catch (error) {
      console.error("Pusher trigger error", error.message);
    }
  }
}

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

async function identity(token) {
  const { payload } = await jwtVerify(token, jwks, {
    issuer: "skillbridge",
    audience: "skillbridge-api",
    algorithms: ["RS256"],
  });
  if (!validUserId(payload.sub)) throw new Error("Invalid subject");
  return payload;
}

if (process.env.HTTP_ACCESS_LOG === "true") {
  app.use((request, response, next) => {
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
}

app.get("/healthz", async (_request, response) => {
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

app.get("/api/notifications/pusher/config", (_request, response) => {
  response.json({
    enabled: pusherConfigured,
    key: pusherKey,
    cluster: pusherCluster,
  });
});

app.post(
  "/api/notifications/pusher/auth",
  express.urlencoded({ extended: false, limit: "4kb" }),
  express.json({ limit: "4kb" }),
  (request, response) => {
    if (!pusherConfigured) return response.sendStatus(503);
    const socketId = request.body?.socket_id;
    const channelName = request.body?.channel_name;
    if (typeof socketId !== "string" || !/^\d+\.\d+$/.test(socketId)) {
      return response.sendStatus(403);
    }
    if (channelName === "presence-online-users") {
      const channelData = JSON.stringify({
        user_id: String(request.user.sub),
        user_info: {
          name: request.user.name || "Learner",
          role: request.user.role || "EMPLOYEE",
        },
      });
      const signature = createHmac("sha256", pusherSecret)
        .update(`${socketId}:${channelName}:${channelData}`)
        .digest("hex");
      return response.json({
        auth: `${pusherKey}:${signature}`,
        channel_data: channelData,
      });
    }
    if (channelName !== userChannel(request.user.sub)) {
      return response.sendStatus(403);
    }
    const signature = createHmac("sha256", pusherSecret)
      .update(`${socketId}:${channelName}`)
      .digest("hex");
    response.json({ auth: `${pusherKey}:${signature}` });
  },
);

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
    if (users.length) {
      await triggerPusher(users.map(userChannel), "notification:new", {
        event: "announcement:created",
        message,
      });
    }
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
    if (rows.length) {
      await triggerPusher([userChannel(userId)], "notification:new", rows[0]);
    }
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

const server = app.listen(Number(process.env.PORT || 8084), "0.0.0.0");
async function shutdown() {
  server.close();
  await db.end();
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
