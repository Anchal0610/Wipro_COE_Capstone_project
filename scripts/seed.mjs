#!/usr/bin/env node

const argUrl = process.argv
  .find((item) => item.startsWith("--url="))
  ?.slice("--url=".length);
const baseUrl = (
  argUrl ||
  process.env.SKILLBRIDGE_URL ||
  process.env.PUBLIC_APP_URL ||
  "http://localhost:5173"
).replace(/\/$/, "");

const email = process.env.ADMIN_EMAIL || process.env.DEMO_ADMIN_EMAIL || "";
const password =
  process.env.ADMIN_PASSWORD || process.env.DEMO_ADMIN_PASSWORD || "";

if (!email || !password) {
  console.error(
    "Set ADMIN_EMAIL and ADMIN_PASSWORD (or DEMO_ADMIN_EMAIL / DEMO_ADMIN_PASSWORD) before running seed.",
  );
  process.exit(1);
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!response.ok) {
    throw new Error(
      `${options.method || "GET"} ${path} failed (${response.status}): ${JSON.stringify(body)}`,
    );
  }
  return body;
}

const session = await request("/api/auth/login", {
  method: "POST",
  headers: { "X-SkillBridge-Session": "1" },
  body: JSON.stringify({ email, password }),
});

if (!session?.token || session?.user?.role !== "ADMIN") {
  console.error("Provided credentials must belong to an active ADMIN account.");
  process.exit(1);
}

const authHeaders = { Authorization: `Bearer ${session.token}` };

const usersResult = await request("/api/users/seed", {
  method: "POST",
  headers: authHeaders,
});
console.log("Users seeded:", {
  usersCreated: usersResult.usersCreated,
  totalDemoUsers: usersResult.totalDemoUsers,
});

const catalogResult = await request("/api/courses/seed", {
  method: "POST",
  headers: authHeaders,
});
console.log("Catalog seeded:", catalogResult);

const enrollmentTargets = (usersResult.users || []).map((u) => ({
  id: u.id,
  name: `${u.firstName} ${u.lastName}`.trim(),
}));

const enrollmentsResult = await request("/api/enrollments/seed", {
  method: "POST",
  headers: authHeaders,
  body: JSON.stringify({ users: enrollmentTargets }),
});
console.log("Enrollments seeded:", enrollmentsResult);

try {
  const announcement = await request("/api/notifications/announcements", {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      title: "Welcome to SkillBridge Learning Hub",
      message:
        "15 multi-module courses, hands-on mastery checks, and verified certificates are now live in the catalog.",
    }),
  });
  console.log("Announcement posted:", announcement?.id || "ok");
} catch (error) {
  console.warn("Announcement step skipped:", error.message);
}
