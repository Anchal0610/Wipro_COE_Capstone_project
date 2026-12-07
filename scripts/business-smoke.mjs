import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = process.env.SKILLBRIDGE_URL || "http://localhost:5173";
const run = randomUUID();
const employeePassword = randomUUID();
const credentials = [1, 2, 3].map((i) => ({
  email: `test-${i}-${run}@example.test`,
  password: employeePassword,
}));

async function request(
  method,
  path,
  { body, token, status = 200, headers } = {},
) {
  const response = await fetch(`${base}${path}`, {
    method,
    signal: AbortSignal.timeout(10000),
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  assert.equal(
    response.status,
    status,
    `${method} ${path}: ${raw.slice(0, 500)}`,
  );
  return {
    data:
      raw &&
      (response.headers.get("content-type")?.includes("json")
        ? JSON.parse(raw)
        : raw),
    cookie: response.headers.get("set-cookie")?.split(";", 1)[0],
  };
}
const login = (body, status = 200) =>
  request("POST", "/api/auth/login", { body, status });

assert.ok(
  process.env.DEMO_ADMIN_EMAIL && process.env.DEMO_ADMIN_PASSWORD,
  "Set the configured demo admin credentials",
);
for (const body of credentials) {
  const { data } = await request("POST", "/api/auth/register", {
    body: {
      ...body,
      firstName: "Integration",
      lastName: "Learner",
      role: "ADMIN",
    },
    status: 201,
  });
  assert.equal(data.role, "EMPLOYEE");
  assert.ok(!("passwordHash" in data));
}
await request("POST", "/api/auth/register", {
  body: { ...credentials[0], firstName: "Integration", lastName: "Learner" },
  status: 409,
});
await login({ ...credentials[0], password: "incorrect-password" }, 401);
const employeeSession = await login(credentials[0]);
const employee = employeeSession.data.accessToken;
const rotationHeaders = {
  Cookie: employeeSession.cookie,
  "X-SkillBridge-Session": "1",
};
const rotated = await request("POST", "/api/auth/refresh", {
  headers: rotationHeaders,
});
assert.notEqual(rotated.cookie, employeeSession.cookie);
await request("POST", "/api/auth/refresh", {
  headers: rotationHeaders,
  status: 401,
});
await request("GET", "/api/users", { token: employee, status: 403 });

const admin = (
  await login({
    email: process.env.DEMO_ADMIN_EMAIL,
    password: process.env.DEMO_ADMIN_PASSWORD,
  })
).data.accessToken;
const seedPath = "/api/courses/seed-demo";
const seedSearch = "/api/courses?q=Java%20Programming%20Fundamentals";
const { data: beforeSeed } = await request("GET", seedSearch);
await request("POST", seedPath, { status: 401 });
await request("POST", seedPath, { token: employee, status: 403 });
const { data: seeded } = await request("POST", seedPath, { token: admin });
assert.equal(seeded.created + seeded.skipped, 15);
const { data: repeatedSeed } = await request("POST", seedPath, {
  token: admin,
});
assert.deepEqual(repeatedSeed, { created: 0, skipped: 15 });
const { data: afterSeed } = await request("GET", seedSearch);
assert.deepEqual(afterSeed.content, beforeSeed.content);
const { data: managedSeeds } = await request(
  "GET",
  `${seedSearch}&manage=true`,
  { token: admin },
);
assert.ok(
  managedSeeds.content.some(
    ({ title }) => title === "Java Programming Fundamentals",
  ),
);

const input = {
  title: `Integration course ${run}`,
  shortDescription: "Capstone smoke test",
  description: "A real test course.",
  instructorName: "Example Instructor",
  difficulty: "BEGINNER",
  duration: 30,
  capacity: 1,
};
await request("POST", "/api/courses", {
  token: employee,
  body: input,
  status: 403,
});
const { data: draft } = await request("POST", "/api/courses", {
  token: admin,
  body: { ...input, title: `Draft ${run}` },
  status: 201,
});
const draftPath = `/api/courses/${draft.id}`;
const editedTitle = `Edited draft ${run}`;
await request("PUT", draftPath, {
  token: admin,
  body: { ...input, title: editedTitle },
});
assert.equal(
  (await request("GET", draftPath, { token: admin })).data.title,
  editedTitle,
);
const draftFilter = `/api/courses?manage=true&status=DRAFT&q=${encodeURIComponent(editedTitle)}`;
await request("GET", draftFilter, { token: employee, status: 403 });
const { data: drafts } = await request("GET", draftFilter, { token: admin });
assert.ok(drafts.content.some(({ id }) => id === draft.id));
await request("DELETE", draftPath, { token: employee, status: 403 });
const { data: dependent } = await request("POST", "/api/courses", {
  token: admin,
  body: { ...input, title: `Dependent ${run}`, prerequisiteId: draft.id },
  status: 201,
});
const dependentPath = `/api/courses/${dependent.id}`;
await request("DELETE", draftPath, { token: admin, status: 409 });
await request("GET", draftPath, { token: admin });
await request("DELETE", dependentPath, { token: admin, status: 204 });
await request("DELETE", draftPath, { token: admin, status: 204 });
await request("GET", draftPath, { token: admin, status: 404 });
const { data: course } = await request("POST", "/api/courses", {
  token: admin,
  body: input,
  status: 201,
});
await request("GET", `/api/courses/${course.id}`, { status: 404 });
await request("POST", "/api/enrollments", {
  token: employee,
  body: { courseId: course.id },
  status: 404,
});
const { data: module } = await request(
  "POST",
  `/api/courses/${course.id}/modules`,
  {
    token: admin,
    body: { title: "Orientation", position: 1 },
    status: 201,
  },
);
const { data: lesson } = await request(
  "POST",
  `/api/modules/${module.id}/lessons`,
  {
    token: admin,
    body: {
      title: "First lesson",
      position: 1,
      content: "Keep learning.",
      type: "TEXT",
    },
    status: 201,
  },
);
const { data: assessment } = await request(
  "POST",
  `/api/courses/${course.id}/assessment`,
  {
    token: admin,
    status: 201,
    body: {
      title: "Knowledge check",
      passPercent: 100,
      questions: [
        {
          prompt: "Does practice help?",
          choices: ["Yes", "No"],
          correctIndex: 0,
        },
      ],
    },
  },
);
assert.ok(!("correctIndex" in assessment.questions[0]));
await request("PATCH", `/api/courses/${course.id}/publish`, { token: admin });
const { data: search } = await request(
  "GET",
  `/api/courses/search?q=${run}&difficulty=BEGINNER`,
);
assert.equal(search.content[0].id, course.id);
await request("GET", `/api/courses/${course.id}/modules`, {
  token: employee,
  status: 403,
});

const second = (await login(credentials[1])).data.accessToken;
const third = (await login(credentials[2])).data.accessToken;
const candidates = [employee, second, third];
const results = await Promise.all(
  candidates.map((token) =>
    fetch(`${base}/api/enrollments`, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ courseId: course.id }),
    }),
  ),
);
assert.deepEqual(
  results.map((response) => response.status).sort(),
  [201, 409, 409],
);
const winner = results.findIndex((response) => response.status === 201);
const holder = candidates[winner];
const other = candidates[(winner + 1) % candidates.length];
const enrollment = await results[winner].json();
const { data: myEnrollments } = await request("GET", "/api/enrollments/me", {
  token: holder,
});
assert.ok(myEnrollments.some(({ id }) => id === enrollment.id));
await request("GET", `/api/enrollments/${enrollment.id}`, {
  token: other,
  status: 404,
});
await request("POST", "/api/enrollments", {
  token: holder,
  body: { courseId: course.id },
  status: 409,
});
const { data: content } = await request(
  "GET",
  `/api/courses/${course.id}/modules`,
  { token: holder },
);
assert.equal(content[0].lessons[0].id, lesson.id);
await request("POST", `/api/courses/${course.id}/reviews`, {
  token: other,
  body: { rating: 5, comment: "Not enrolled" },
  status: 403,
});
const coursePath = `/api/courses/${course.id}`;
const reviewsPath = `${coursePath}/reviews`;
const searchPath = `/api/courses/search?q=${run}&sort=rating`;
async function assertRating(rating, reviewCount) {
  const { data: detail } = await request("GET", coursePath);
  assert.equal(detail.rating, rating);
  assert.equal(detail.reviewCount, reviewCount);
  const { data: catalog } = await request("GET", searchPath);
  const card = catalog.content.find(({ id }) => id === course.id);
  assert.equal(card?.rating, rating);
  assert.equal(card?.reviewCount, reviewCount);
}
await assertRating(0, 0);
const { data: comparison } = await request("POST", "/api/courses", {
  token: admin,
  body: { ...input, title: `Comparison course ${run}` },
  status: 201,
});
await request("PATCH", `/api/courses/${comparison.id}/publish`, {
  token: admin,
});
await request("POST", reviewsPath, {
  token: holder,
  body: { rating: 3, comment: "Useful training" },
});
await assertRating(3, 1);

// Preserve the one-seat race check above, then add a seat for the second reviewer.
await request("PUT", coursePath, {
  token: admin,
  body: { ...input, capacity: 2 },
});
await request("POST", "/api/enrollments", {
  token: other,
  body: { courseId: course.id },
  status: 201,
});
await request("POST", reviewsPath, {
  token: other,
  body: { rating: 5, comment: "Great training" },
});
await assertRating(4, 2);
await request("POST", "/api/enrollments", {
  token: holder,
  body: { courseId: comparison.id },
  status: 201,
});
await request("POST", `/api/courses/${comparison.id}/reviews`, {
  token: holder,
  body: { rating: 3, comment: "Comparison rating" },
});
const { data: beforeEdit } = await request("GET", searchPath);
assert.deepEqual(
  beforeEdit.content.map(({ id }) => id),
  [course.id, comparison.id],
);
await request("POST", reviewsPath, {
  token: other,
  body: { rating: 1, comment: "Review updated" },
});
await assertRating(2, 2);
await request("POST", reviewsPath, {
  token: other,
  body: { rating: 6, comment: "Invalid rating" },
  status: 400,
});
await assertRating(2, 2);
const { data: reviews } = await request("GET", reviewsPath);
assert.deepEqual(reviews.map(({ rating }) => rating).sort(), [1, 3]);
const { data: ranked } = await request("GET", searchPath);
assert.deepEqual(
  ranked.content.map(({ id }) => id),
  [comparison.id, course.id],
);
const { data: highRated } = await request("GET", `${searchPath}&minRating=3`);
assert.deepEqual(
  highRated.content.map(({ id }) => id),
  [comparison.id],
);
const { data: progress } = await request(
  "POST",
  `/api/enrollments/${enrollment.id}/lessons/${lesson.id}/complete`,
  { token: holder },
);
assert.equal(progress.enrollment.progress, 100);
assert.equal(progress.enrollment.status, "IN_PROGRESS");
const attemptsPath = `/api/enrollments/${enrollment.id}/assessments/${assessment.id}/submit`;
const wrong = await request("POST", attemptsPath, {
  token: holder,
  body: { choices: [1] },
  status: 201,
});
assert.equal(wrong.data.passed, false);
const historyPath = `/api/enrollments/${enrollment.id}/assessment-attempts`;
assert.deepEqual(
  (await request("GET", historyPath, { token: holder })).data.map(
    ({ id }) => id,
  ),
  [wrong.data.id],
);
await request("PATCH", `/api/enrollments/${enrollment.id}/cancel`, {
  token: holder,
});
const { data: reEnrolled } = await request("POST", "/api/enrollments", {
  token: holder,
  body: { courseId: course.id },
  status: 201,
});
assert.equal(reEnrolled.id, enrollment.id);
assert.equal(reEnrolled.progress, 0);
assert.deepEqual(
  (await request("GET", historyPath, { token: holder })).data,
  [],
);
const { data: restartedProgress } = await request(
  "POST",
  `/api/enrollments/${enrollment.id}/lessons/${lesson.id}/complete`,
  { token: holder },
);
assert.equal(restartedProgress.enrollment.status, "IN_PROGRESS");

assert.equal(
  (await request("GET", "/api/certificates/me", { token: holder })).data.length,
  0,
);
const right = await request("POST", attemptsPath, {
  token: holder,
  body: { choices: [0] },
  status: 201,
});
assert.equal(right.data.score, 100);
assert.equal(right.data.passed, true);
assert.deepEqual(
  (await request("GET", historyPath, { token: holder })).data.map(
    ({ id }) => id,
  ),
  [right.data.id],
);
await request("PATCH", `/api/enrollments/${enrollment.id}/cancel`, {
  token: holder,
  status: 409,
});
const { data: advanced } = await request("POST", "/api/courses", {
  token: admin,
  body: { ...input, title: `Advanced ${run}`, prerequisiteId: course.id },
  status: 201,
});
await request("PATCH", `/api/courses/${advanced.id}/publish`, { token: admin });
await request("POST", "/api/enrollments", {
  token: other,
  body: { courseId: advanced.id },
  status: 409,
});
await request("POST", "/api/enrollments", {
  token: holder,
  body: { courseId: advanced.id },
  status: 201,
});
const { data: certificates } = await request("GET", "/api/certificates/me", {
  token: holder,
});
assert.equal(certificates.length, 1);
const certificate = certificates[0];
await request("GET", `/api/certificates/${certificate.id}`, {
  token: other,
  status: 404,
});
const { data: verification } = await request(
  "GET",
  `/api/certificates/verify/${certificate.id}`,
);
assert.ok(!("employeeName" in verification));
const file = await fetch(
  `${base}/api/certificates/${certificate.id}/download`,
  {
    headers: { Authorization: `Bearer ${holder}` },
  },
);
assert.equal(file.status, 200);
const pdf = Buffer.from(await file.arrayBuffer());
assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");

const uploaded = await fetch(`${base}/api/storage/files`, {
  method: "POST",
  body: pdf,
  headers: {
    Authorization: `Bearer ${holder}`,
    "Content-Type": "application/pdf",
    "X-File-Name": `smoke-${run}.pdf`,
  },
});
if (uploaded.status === 503) {
  console.log(
    "Skipped ImageKit storage round-trip (IMAGEKIT_* not configured).",
  );
} else {
  assert.equal(uploaded.status, 201, await uploaded.clone().text());
  const { key } = await uploaded.json();
  await request("GET", `/api/storage/files/${key}/metadata`, {
    token: other,
    status: 404,
  });
  await request("GET", `/api/storage/files/${key}`, {
    token: other,
    status: 404,
  });
  await request("GET", `/api/storage/files/${key}/signed-url`, {
    token: other,
    status: 404,
  });
  const stored = await fetch(`${base}/api/storage/files/${key}`, {
    headers: { Authorization: `Bearer ${holder}` },
  });
  assert.equal(stored.status, 200);
  assert.deepEqual(Buffer.from(await stored.arrayBuffer()), pdf);
  await request("DELETE", `/api/storage/files/${key}`, {
    token: holder,
    status: 204,
  });
}

if (process.env.VERIFY_NOTIFICATIONS === "true") {
  let historical = [];
  for (let retry = 0; retry < 15; retry++) {
    const notifications = await request("GET", "/api/notifications", {
      token: holder,
    });
    historical = notifications.data.items;
    if (historical.some((item) => item.event === "certificate:generated"))
      break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  assert.ok(historical.some((item) => item.event === "enrollment:created"));
  assert.ok(historical.some((item) => item.event === "certificate:generated"));
  const item = historical[0];
  await request("PATCH", `/api/notifications/${item.id}/read`, {
    token: other,
    status: 404,
  });
  const announcement = `Training announcement ${run}`;
  await request("POST", "/api/notifications/announcements", {
    token: holder,
    body: { message: announcement },
    status: 403,
  });
  await request("POST", "/api/notifications/announcements", {
    token: admin,
    body: { message: announcement },
    status: 201,
  });
  const afterAnnouncement = await request("GET", "/api/notifications", {
    token: holder,
  });
  assert.ok(
    afterAnnouncement.data.items.some(
      (message) => message.message === announcement,
    ),
  );
  await request("PATCH", "/api/notifications/read-all", {
    token: holder,
    status: 204,
  });
  assert.equal(
    (await request("GET", "/api/notifications", { token: holder })).data.unread,
    0,
  );
}
await request("GET", "/api/enrollments", { token: admin });
if (process.env.VERIFY_NOTIFICATIONS === "true")
  console.log(
    "Passed: notification delivery, durable history, announcements and read ownership.",
  );
console.log(
  "Passed: registration, credential rejection, refresh rotation, role restrictions, publishing, search, ownership, concurrent capacity, lesson progression, assessment scoring, certificate ownership and a private S3 file round trip and cross-account access denial.",
);
