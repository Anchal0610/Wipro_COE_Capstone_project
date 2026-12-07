const baseUrlArg = process.argv
  .slice(2)
  .find((arg) => arg.startsWith("--url="))
  ?.slice("--url=".length);

const base = (
  baseUrlArg ||
  process.env.SKILLBRIDGE_URL ||
  "http://localhost:5173"
).replace(/\/+$/, "");

const email = process.env.ADMIN_EMAIL || process.env.DEMO_ADMIN_EMAIL || "";
const password =
  process.env.ADMIN_PASSWORD || process.env.DEMO_ADMIN_PASSWORD || "";

if (!email.trim() || !password) {
  console.error(
    "Missing admin credentials. Set ADMIN_EMAIL and ADMIN_PASSWORD (or DEMO_ADMIN_EMAIL and DEMO_ADMIN_PASSWORD), plus SKILLBRIDGE_URL for production.",
  );
  process.exit(1);
}

async function postJson(path, body, token) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  const payload =
    raw && response.headers.get("content-type")?.includes("json")
      ? JSON.parse(raw)
      : raw;
  if (!response.ok) {
    const detail =
      typeof payload === "object" && payload !== null
        ? payload.detail || payload.message || JSON.stringify(payload)
        : raw;
    throw new Error(
      `${path} failed (${response.status}): ${detail || response.statusText}`,
    );
  }
  return payload;
}

const session = await postJson("/api/auth/login", {
  email: email.trim(),
  password,
});

if (session?.user?.role !== "ADMIN" || !session?.accessToken) {
  throw new Error("Configured account is not an administrator.");
}

const result = await postJson(
  "/api/courses/seed",
  undefined,
  session.accessToken,
);
console.log(
  `Catalog seed completed against ${base}: ${result.coursesCreated} courses created, ${result.coursesUpdated} updated, ${result.categoriesCreated} categories created (${result.totalSeedCourses} total catalog entries).`,
);
