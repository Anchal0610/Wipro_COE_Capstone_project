// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryState } from "../../src/components/common/QueryState";
import { Catalog, CourseDetail } from "../../src/pages/Catalog";
import { Employee } from "../../src/pages/employee/Learning";

const mockGet = vi.hoisted(() => vi.fn());
const mockSession = vi.hoisted(() => ({ user: null }));

vi.mock("../../src/services/api", () => ({
  api: { get: mockGet, post: vi.fn() },
  message: (err, fallback) => err?.message || fallback || "Error",
}));
vi.mock("../../src/context/Session", () => ({
  useSession: () => mockSession.user ? { user: mockSession.user } : { user: null },
}));

afterEach(() => {
  cleanup();
  mockGet.mockReset();
  mockSession.user = null;
});

function LocationSpy() {
  const loc = useLocation();
  return <div data-testid="location-spy">{`${loc.pathname}${loc.search}`}</div>;
}

function renderApp(ui, initialEntries = ["/"]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={initialEntries}>
          <LocationSpy />
          {ui}
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

test("QueryState renders loading, error with retry, and data", () => {
  const refetch = vi.fn();
  const { rerender } = render(
    <QueryState query={{ isPending: true, isError: false }}>
      {() => <div>Ready</div>}
    </QueryState>,
  );
  expect(screen.getByRole("status")).toBeInTheDocument();

  rerender(
    <QueryState
      query={{
        isPending: false,
        isError: true,
        error: new Error("Network failure"),
        refetch,
      }}
      errorTitle="Failed load"
    >
      {() => <div>Ready</div>}
    </QueryState>,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("Failed load");
  fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

test("Catalog -> CourseDetail -> Back preserves filters and page via URL search params", async () => {
  const course = {
    id: 11,
    title: "Software Testing with JUnit",
    shortDescription: "Unit test fundamentals",
    description: "Full JUnit guide",
    instructorName: "SkillBridge Team",
    difficulty: "BEGINNER",
    duration: 25,
    rating: 0,
    thumbnailUrl: "/images/courses/java-development.webp",
  };

  mockGet.mockImplementation((path) => {
    if (path === "/categories") return Promise.resolve({ data: [] });
    if (path === "/courses") {
      return Promise.resolve({
        data: {
          content: [course],
          totalElements: 15,
          totalPages: 2,
          number: 1,
          first: false,
          last: true,
        },
      });
    }
    if (path === "/courses/11/reviews") return Promise.resolve({ data: [] });
    if (path === "/courses/11") return Promise.resolve({ data: course });
    return Promise.resolve({ data: [] });
  });

  renderApp(
    <Routes>
      <Route path="/courses" element={<Catalog />} />
      <Route path="/courses/:id" element={<CourseDetail />} />
    </Routes>,
    ["/courses?sort=title&page=1"],
  );

  expect(await screen.findByText("Software Testing with JUnit")).toBeVisible();
  expect(screen.getByLabelText("Sort by")).toHaveValue("title");
  // Wait for Catalog seeding into ["course", "11"] and verify opening detail triggers zero /courses/11 GET
  fireEvent.click(screen.getByRole("link", { name: "Software Testing with JUnit" }));
  expect(await screen.findByRole("heading", { name: "Software Testing with JUnit" })).toBeVisible();
  expect(mockGet).not.toHaveBeenCalledWith("/courses/11", expect.anything());

  fireEvent.click(screen.getByRole("link", { name: "← Course catalog" }));
  expect(await screen.findByTestId("location-spy")).toHaveTextContent(
    "/courses?sort=title&page=1",
  );
  expect(screen.getByLabelText("Sort by")).toHaveValue("title");
});

test("Employee workspace renders empty state and progress-aware learning labels", async () => {
  mockSession.user = { id: 7, firstName: "Ayush", role: "EMPLOYEE" };
  mockGet.mockImplementation((path) => {
    if (path === "/enrollments/me") return Promise.resolve({ data: [] });
    return Promise.resolve({ data: [] });
  });

  renderApp(<Employee />, ["/employee"]);
  expect(
    await screen.findByText("Your enrolled courses will appear here."),
  ).toBeVisible();
  expect(screen.getAllByRole("link", { name: "Browse catalog" }).length).toBeGreaterThanOrEqual(1);

  cleanup();
  mockGet.mockImplementation((path) => {
    if (path === "/enrollments/me") {
      return Promise.resolve({
        data: [
          { id: 1, courseId: 10, status: "ENROLLED", progress: 0 },
          { id: 2, courseId: 11, status: "IN_PROGRESS", progress: 50 },
          { id: 3, courseId: 12, status: "COMPLETED", progress: 100 },
        ],
      });
    }
    return Promise.resolve({
      data: { id: 10, title: "Demo Course", thumbnailUrl: null },
    });
  });

  renderApp(<Employee />, ["/employee"]);
  expect(await screen.findByRole("link", { name: "Start learning" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Continue learning" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Review course" })).toBeVisible();
});
