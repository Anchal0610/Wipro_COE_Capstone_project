import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('registers, enters the employee workspace and keeps the session after reload', async ({ page }) => {
  await page.goto('/register');
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Enter your first name')).toBeVisible();
  await page.getByLabel('First name').fill('E2E');
  await page.getByLabel('Last name').fill('Learner');
  await page.getByLabel('Work email').fill(`browser-${randomUUID()}@example.test`);
  await page.getByLabel('Password').fill(randomUUID());
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/employee$/);
  await expect(page.getByRole('heading', { name: 'Welcome, E2E' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Welcome, E2E' })).toBeVisible();
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/employee$/);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('public catalog supports search and an empty result', async ({ page }) => {
  await page.goto('/courses');
  await page.getByLabel('Search courses').fill(randomUUID());
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('No courses found. Try another search or filter.')).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.locator('.course-card').first()).toBeVisible();
});

test('direct protected link redirects to login and returns after sign-in, and sign-out isolates accounts', async ({ page }) => {
  const firstEmail = `acct-a-${randomUUID()}@example.test`;
  const secondEmail = `acct-b-${randomUUID()}@example.test`;
  const password = randomUUID();

  // Register account A
  await page.goto('/register');
  await page.getByLabel('First name').fill('Alice');
  await page.getByLabel('Last name').fill('One');
  await page.getByLabel('Work email').fill(firstEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/employee$/);
  await expect(page.getByRole('heading', { name: 'Welcome, Alice' })).toBeVisible();

  // Sign out and verify protected route redirects to login and returns after sign-in
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Work email').fill(firstEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText(firstEmail)).toBeVisible();

  // Switch to account B and ensure account A's profile/workspace data is cleared
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.goto('/register');
  await page.getByLabel('First name').fill('Bob');
  await page.getByLabel('Last name').fill('Two');
  await page.getByLabel('Work email').fill(secondEmail);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Bob' })).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByText(secondEmail)).toBeVisible();
  await expect(page.getByText(firstEmail)).toHaveCount(0);
});

test('course details return to the filtered catalog page', async ({ page }) => {
  const course = {
    id: 42,
    title: 'React fundamentals',
    shortDescription: 'Practice React',
    description: 'Build a React component.',
    difficulty: 'BEGINNER',
    duration: 30,
    rating: 0,
    instructorName: 'Demo instructor',
  };
  await page.route(/\/api\/courses(?:\?.*)?$/, async (route) => {
    const number = Number(new URL(route.request().url()).searchParams.get('page'));
    await route.fulfill({ json: { content: [course], number, totalElements: 13, totalPages: 2, first: number === 0, last: number === 1 } });
  });
  await page.route('**/api/courses/42', (route) => route.fulfill({ json: course }));

  await page.goto('/courses');
  await expect(page.getByRole('link', { name: course.title, exact: true })).toBeVisible();
  const waitForResults = (expected) => page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/courses' && response.ok() &&
      Object.entries(expected).every(([key, value]) => url.searchParams.get(key) === value);
  });
  await page.getByLabel('Search courses').fill('React');
  await Promise.all([
    waitForResults({ q: 'React' }),
    page.getByRole('button', { name: 'Search', exact: true }).click(),
  ]);
  await Promise.all([
    waitForResults({ q: 'React', sort: 'title' }),
    page.getByLabel('Sort by').selectOption('title'),
  ]);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible();
  const catalogUrl = page.url();
  expect(Object.fromEntries(new URL(catalogUrl).searchParams)).toEqual({ q: 'React', sort: 'title', page: '1' });

  await page.reload();
  await expect(page.getByLabel('Search courses')).toHaveValue('React');
  await expect(page.getByLabel('Sort by')).toHaveValue('title');
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: course.title, exact: true }).click();
  await page.getByRole('link', { name: '← Course catalog' }).click();
  await expect(page).toHaveURL(catalogUrl);
  await expect(page.getByLabel('Search courses')).toHaveValue('React');
  await expect(page.getByLabel('Sort by')).toHaveValue('title');
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: `View ${course.title}` }).click();
  await expect(page).toHaveURL(/\/courses\/42$/);
  await page.goBack();
  await expect(page).toHaveURL(catalogUrl);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page).toHaveURL(/\/courses$/);

  await page.goto('/courses/42');
  await page.getByRole('link', { name: '← Course catalog' }).click();
  await expect(page).toHaveURL(/\/courses$/);
});

test('admin publishes a course and an employee completes it', async ({ browser, baseURL }) => {
  const email = process.env.DEMO_ADMIN_EMAIL;
  const password = process.env.DEMO_ADMIN_PASSWORD;
  test.skip(!email || !password, 'Set demo administrator credentials to run the business UI workflow');
  const adminContext = await browser.newContext({ baseURL });
  const employeeContext = await browser.newContext({ baseURL });
  const admin = await adminContext.newPage();
  const employee = await employeeContext.newPage();
  const title = `Browser course ${randomUUID()}`;
  try {
    await admin.goto('/login');
    await admin.getByLabel('Work email').fill(email);
    await admin.getByLabel('Password').fill(password);
    await admin.getByRole('button', { name: 'Sign in' }).click();
    await admin.getByRole('link', { name: 'New course' }).click();
    await admin.getByLabel('Title', { exact: true }).fill(title);
    await admin.getByLabel('Instructor', { exact: true }).fill('Demo instructor');
    await admin.getByLabel('Short description').fill('A verified browser workflow.');
    await admin.getByLabel('Course description').fill('Practice with a lesson and a short assessment.');
    await admin.getByRole('button', { name: 'Save course' }).click();
    await admin.getByLabel('Module title').fill('Orientation');
    await admin.getByRole('button', { name: 'Add module' }).click();
    await admin.getByText('Orientation · 0 lessons').click();
    await admin.getByLabel('Lesson title').fill('Getting started');
    await admin.getByLabel('Lesson content').fill('Study the example and take the knowledge check.');
    await admin.getByRole('button', { name: 'Add lesson' }).click();
    await expect(admin.getByText('Getting started', { exact: true })).toBeVisible();
    await admin.getByLabel('Assessment title').fill('Knowledge check');
    await admin.getByLabel('Prompt').fill('Choose the correct answer.');
    await admin.getByRole('textbox', { name: 'Choice one', exact: true }).fill('Correct answer');
    await admin.getByRole('textbox', { name: 'Choice two', exact: true }).fill('Incorrect answer');
    await admin.getByRole('button', { name: 'Save assessment' }).click();
    await expect(admin.getByRole('button', { name: 'Save assessment' })).toBeDisabled();
    await admin.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(admin.getByRole('button', { name: 'Archive' })).toBeVisible();

    await employee.goto('/register');
    await employee.getByLabel('First name').fill('Demo');
    await employee.getByLabel('Last name').fill('Learner');
    await employee.getByLabel('Work email').fill(`journey-${randomUUID()}@example.test`);
    await employee.getByLabel('Password').fill(randomUUID());
    await employee.getByRole('button', { name: 'Create account' }).click();
    await expect(employee).toHaveURL(/\/employee$/);
    await employee.getByRole('link', { name: 'Catalog', exact: true }).click();
    await employee.getByLabel('Search courses').fill(title);
    await employee.getByRole('button', { name: 'Search' }).click();
    const card = employee.locator('article.course-card').filter({ hasText: title });
    await expect(card.getByText('No reviews yet', { exact: true })).toBeVisible();
    await employee.getByRole('link', { name: title, exact: true }).click();
    const details = employee.locator('.course-detail');
    await expect(details.getByText('No reviews yet', { exact: true })).toBeVisible();
    await employee.getByRole('button', { name: 'Enroll in course' }).click();
    if (process.env.VERIFY_NOTIFICATIONS === 'true' && process.env.PUSHER_KEY) {
      await expect(employee.getByText(`You enrolled in ${title}`)).toBeVisible({ timeout: 12_000 });
    }
    await employee.getByText('Getting started', { exact: true }).click();
    await employee.getByRole('button', { name: 'Mark complete' }).click();
    await employee.getByRole('radio', { name: 'Correct answer', exact: true }).check();
    await employee.getByRole('button', { name: 'Submit assessment' }).click();
    await expect(employee.getByText('Score 100%. Passed.')).toBeVisible();
    await employee.getByRole('link', { name: 'View certificates' }).click();
    const download = employee.waitForEvent('download');
    await employee.getByRole('button', { name: 'Download PDF' }).click();
    expect((await download).suggestedFilename()).toMatch(/^skillbridge-.*\.pdf$/);
    await employee.getByRole('link', { name: 'Verify certificate' }).click();
    await expect(employee.getByText('Verified certificate')).toBeVisible();

    await employee.getByRole('link', { name: 'Catalog', exact: true }).click();
    await employee.getByLabel('Search courses').fill(title);
    await employee.getByRole('button', { name: 'Search', exact: true }).click();
    await employee.getByRole('link', { name: title, exact: true }).click();
    await employee.locator('select[name=rating]').selectOption('3');
    await employee.getByLabel('Comment').fill('Useful training');
    await employee.getByRole('button', { name: 'Save review' }).click();
    const threeStars = { name: '3.0 out of 5 from 1 review' };
    await expect(details.getByRole('img', threeStars)).toBeVisible();

    await employee.locator('select[name=rating]').selectOption('5');
    await employee.getByLabel('Comment').fill('   ');
    const rejected = employee.waitForResponse((response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/reviews')
    );
    await employee.getByRole('button', { name: 'Save review' }).click();
    expect((await rejected).status()).toBe(400);
    await expect(employee.locator('[data-sonner-toast][data-type=error]')).toBeVisible();
    await expect(details.getByRole('img', threeStars)).toBeVisible();

    await employee.getByRole('link', { name: '← Course catalog' }).click();
    await expect(employee.getByLabel('Search courses')).toHaveValue(title);
    await expect(card.getByRole('img', threeStars)).toBeVisible();
    await employee.setViewportSize({ width: 390, height: 844 });
    await card.getByRole('img', threeStars).scrollIntoViewIfNeeded();
    await expect(card.getByRole('img', threeStars)).toBeInViewport({ ratio: 1 });
    await employee.getByRole('link', { name: title, exact: true }).click();
    await employee.reload();
    await expect(details.getByRole('img', threeStars)).toBeVisible();
  } finally {
    await Promise.all([adminContext.close(), employeeContext.close()]);
  }
});
