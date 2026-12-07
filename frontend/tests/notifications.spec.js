import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("recovers an offline announcement once and keeps its read status", async ({
  browser,
  baseURL,
}) => {
  const email = process.env.DEMO_ADMIN_EMAIL;
  const password = process.env.DEMO_ADMIN_PASSWORD;
  test.skip(
    process.env.VERIFY_NOTIFICATIONS !== "true" || !email || !password,
    "Enable notification verification and supply demo administrator credentials",
  );

  const adminContext = await browser.newContext({ baseURL });
  const learnerContext = await browser.newContext({ baseURL });
  try {
    const admin = await adminContext.newPage();
    const learner = await learnerContext.newPage();
    const run = randomUUID();
    const liveMessage = `Live notification ${run}`;
    const offlineMessage = `Offline notification ${run}`;

    await admin.goto("/login");
    await admin.getByLabel("Work email").fill(email);
    await admin.getByLabel("Password").fill(password);
    await admin.getByRole("button", { name: "Sign in" }).click();
    await admin.getByRole("link", { name: "Announcements" }).click();

    await learner.goto("/register");
    await learner.getByLabel("First name").fill("Offline");
    await learner.getByLabel("Last name").fill("Learner");
    await learner.getByLabel("Work email").fill(`offline-${run}@example.test`);
    await learner.getByLabel("Password").fill(randomUUID());
    await learner.getByRole("button", { name: "Create account" }).click();
    await expect(learner).toHaveURL(/\/employee$/);

    const publish = async (message) => {
      await admin.getByLabel("Message to active employees").fill(message);
      await admin.getByRole("button", { name: "Publish announcement" }).click();
      await expect(
        admin.getByRole("listitem").filter({ hasText: message }),
      ).toHaveCount(1);
    };

    if (process.env.PUSHER_KEY) {
      await publish(liveMessage);
      await expect(learner.getByText(liveMessage, { exact: true })).toBeVisible({
        timeout: 12_000,
      });
    }
    await learner.close();
    await publish(offlineMessage);

    // A new page uses the same browser session with a fresh notification cache.
    const reconnected = await learnerContext.newPage();
    await reconnected.goto("/notifications");
    const announcement = reconnected
      .getByRole("listitem")
      .filter({ hasText: offlineMessage });
    await expect(announcement).toHaveCount(1);
    await expect(announcement).toBeVisible();
    await announcement
      .getByRole("button", { name: "Mark read", exact: true })
      .click();
    await expect(
      announcement.getByRole("button", { name: "Mark read", exact: true }),
    ).toHaveCount(0);

    await reconnected.reload();
    await expect(announcement).toHaveCount(1);
    await expect(announcement).toBeVisible();
    await expect(
      announcement.getByRole("button", { name: "Mark read", exact: true }),
    ).toHaveCount(0);
  } finally {
    await Promise.all([adminContext.close(), learnerContext.close()]);
  }
});
