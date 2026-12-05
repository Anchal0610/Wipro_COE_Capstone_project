import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.SKILLBRIDGE_URL || 'http://localhost:5173';
const run = randomUUID();
const employeePassword = randomUUID();
const credentials = [1, 2, 3].map(i => ({ email: `test-${i}-${run}@example.test`, password: employeePassword }));

async function request(method, path, { body, token, status = 200, headers } = {}) {
  const response = await fetch(`${base}${path}`, {
    method, signal: AbortSignal.timeout(10000),
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${raw.slice(0, 500)}`);
  return { data: raw && JSON.parse(raw), cookie: response.headers.get('set-cookie')?.split(';', 1)[0] };
}
const login = (body, status = 200) => request('POST', '/api/auth/login', { body, status });

assert.ok(process.env.DEMO_ADMIN_EMAIL && process.env.DEMO_ADMIN_PASSWORD, 'Set the configured demo admin credentials');
for (const body of credentials) {
  const { data } = await request('POST', '/api/auth/register', {
    body: { ...body, firstName: 'Integration', lastName: 'Learner', role: 'ADMIN' }, status: 201,
  });
  assert.equal(data.role, 'EMPLOYEE');
  assert.ok(!('passwordHash' in data));
}
await request('POST', '/api/auth/register', {
  body: { ...credentials[0], firstName: 'Integration', lastName: 'Learner' }, status: 409,
});
await login({ ...credentials[0], password: 'incorrect-password' }, 401);
const employeeSession = await login(credentials[0]);
const employee = employeeSession.data.accessToken;
const rotationHeaders = { Cookie: employeeSession.cookie, 'X-SkillBridge-Session': '1' };
const rotated = await request('POST', '/api/auth/refresh', { headers: rotationHeaders });
assert.notEqual(rotated.cookie, employeeSession.cookie);
await request('POST', '/api/auth/refresh', { headers: rotationHeaders, status: 401 });
await request('GET', '/api/users', { token: employee, status: 403 });

const admin = (await login({ email: process.env.DEMO_ADMIN_EMAIL, password: process.env.DEMO_ADMIN_PASSWORD })).data.accessToken;
const input = {
  title: `Integration course ${run}`, shortDescription: 'Capstone smoke test', description: 'A real test course.',
  instructorName: 'Example Instructor', difficulty: 'BEGINNER', duration: 30, capacity: 1,
};
await request('POST', '/api/courses', { token: employee, body: input, status: 403 });
const { data: course } = await request('POST', '/api/courses', { token: admin, body: input, status: 201 });
await request('GET', `/api/courses/${course.id}`, { status: 404 });
await request('POST', '/api/enrollments', { token: employee, body: { courseId: course.id }, status: 404 });
const { data: module } = await request('POST', `/api/courses/${course.id}/modules`, {
  token: admin, body: { title: 'Orientation', position: 1 }, status: 201,
});
const { data: lesson } = await request('POST', `/api/modules/${module.id}/lessons`, {
  token: admin, body: { title: 'First lesson', position: 1, content: 'Keep learning.', type: 'TEXT' }, status: 201,
});
await request('PATCH', `/api/courses/${course.id}/publish`, { token: admin });
const { data: search } = await request('GET', `/api/courses/search?q=${run}&difficulty=BEGINNER`);
assert.equal(search.content[0].id, course.id);
await request('GET', `/api/courses/${course.id}/modules`, { token: employee, status: 403 });

const second = (await login(credentials[1])).data.accessToken;
const third = (await login(credentials[2])).data.accessToken;
const candidates = [employee, second, third];
const results = await Promise.all(candidates.map(token => fetch(`${base}/api/enrollments`, {
  method: 'POST', signal: AbortSignal.timeout(10000),
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ courseId: course.id }),
})));
assert.deepEqual(results.map(response => response.status).sort(), [201, 409, 409]);
const winner = results.findIndex(response => response.status === 201);
const holder = candidates[winner];
const other = candidates[(winner + 1) % candidates.length];
const enrollment = await results[winner].json();
await request('GET', `/api/enrollments/${enrollment.id}`, { token: other, status: 404 });
await request('POST', '/api/enrollments', { token: holder, body: { courseId: course.id }, status: 409 });
const { data: content } = await request('GET', `/api/courses/${course.id}/modules`, { token: holder });
assert.equal(content[0].lessons[0].id, lesson.id);
const { data: progress } = await request('POST', `/api/enrollments/${enrollment.id}/lessons/${lesson.id}/complete`, { token: holder });
assert.equal(progress.enrollment.progress, 100);
assert.equal(progress.enrollment.status, 'COMPLETED');
await request('GET', '/api/enrollments', { token: admin });
console.log('Passed: registration, credential rejection, refresh rotation, role restrictions, publishing, search, ownership, concurrent capacity and lesson progression.');
