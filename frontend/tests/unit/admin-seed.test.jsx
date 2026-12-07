// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Admin } from "../../src/pages/admin/Admin";

const mockGet = vi.hoisted(() => vi.fn());
const mockPost = vi.hoisted(() => vi.fn());
const mockToastSuccess = vi.hoisted(() => vi.fn());
const mockToastError = vi.hoisted(() => vi.fn());

vi.mock("../../src/services/api", () => ({
  api: { get: mockGet, post: mockPost },
  message: (err, fallback) => err?.message || fallback || "Error",
}));
vi.mock("../../src/context/Session", () => ({
  useSession: () => ({ user: { id: 1, firstName: "Admin", role: "ADMIN" } }),
}));
vi.mock("sonner", () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}));

afterEach(() => {
  cleanup();
  mockGet.mockReset();
  mockPost.mockReset();
  mockToastSuccess.mockReset();
  mockToastError.mockReset();
  vi.restoreAllMocks();
});

function renderAdmin() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(client, "invalidateQueries");
  return {
    invalidateSpy,
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route path="/admin/*" element={<Admin />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

test("Admin ManageCourses renders Seed catalog button and seeds after confirmation", async () => {
  mockGet.mockResolvedValue({
    data: {
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      first: true,
      last: true,
    },
  });
  mockPost.mockResolvedValue({
    data: {
      categoriesCreated: 0,
      coursesCreated: 15,
      coursesUpdated: 0,
      totalSeedCourses: 15,
    },
  });

  const confirmSpy = vi.spyOn(window, "confirm").mockReturnValueOnce(false);
  const { invalidateSpy } = renderAdmin();

  expect(
    await screen.findByText("No courses yet. Create one to get started."),
  ).toBeVisible();
  const buttons = screen.getAllByRole("button", {
    name: "Seed catalog",
  });
  expect(buttons).toHaveLength(2);

  fireEvent.click(buttons[0]);
  expect(confirmSpy).toHaveBeenCalledTimes(1);
  expect(mockPost).not.toHaveBeenCalled();

  confirmSpy.mockReturnValueOnce(true);
  fireEvent.click(buttons[0]);

  await waitFor(() => {
    expect(mockPost).toHaveBeenCalledWith("/courses/seed");
  });
  await waitFor(() => {
    expect(mockToastSuccess).toHaveBeenCalledWith(
      "Seeded 15 courses and 0 categories.",
    );
  });
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["manage-courses"] });
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["catalog"] });
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["categories"] });
});
