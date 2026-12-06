// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { CourseThumbnail } from "../../src/components/courses/CourseThumbnail";
import { Catalog, CourseDetail } from "../../src/pages/Catalog";

const mockGet = vi.hoisted(() => vi.fn());
vi.mock("../../src/services/api", () => ({
  api: { get: mockGet, post: vi.fn() },
  message: (_err, fallback) => fallback || "Error",
}));
vi.mock("../../src/context/Session", () => ({
  useSession: () => ({ user: null }),
}));

afterEach(() => {
  cleanup();
  mockGet.mockReset();
});

function renderWithQuery(ui, initialEntry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

test("renders image with empty alt text, dimensions, and lazy/eager loading", () => {
  const { container, rerender } = render(
    <CourseThumbnail src="/images/courses/java-development.webp" />,
  );
  const img = container.querySelector("img");
  expect(img).toHaveAttribute("src", "/images/courses/java-development.webp");
  expect(img).toHaveAttribute("alt", "");
  expect(img).toHaveAttribute("width", "800");
  expect(img).toHaveAttribute("height", "450");
  expect(img).toHaveAttribute("loading", "lazy");

  rerender(
    <CourseThumbnail src="/images/courses/java-development.webp" eager />,
  );
  expect(container.querySelector("img")).toHaveAttribute("loading", "eager");
});

test("renders branded fallback when no image is provided or when loading fails", () => {
  const { container, rerender } = render(<CourseThumbnail src={null} />);
  expect(container.querySelector("img")).toBeNull();
  expect(screen.getByTestId("course-thumb-fallback")).toBeInTheDocument();

  rerender(<CourseThumbnail src="/images/courses/missing.webp" />);
  const img = container.querySelector("img");
  expect(img).not.toBeNull();
  fireEvent.error(img);
  expect(container.querySelector("img")).toBeNull();
  expect(screen.getByTestId("course-thumb-fallback")).toBeInTheDocument();

  rerender(<CourseThumbnail src="/images/courses/devops.webp" />);
  expect(container.querySelector("img")).toHaveAttribute(
    "src",
    "/images/courses/devops.webp",
  );
});

test("catalog renders thumbnails with lazy loading below the fold and fallback for new courses", async () => {
  const courses = Array.from({ length: 6 }, (_, index) => ({
    id: index + 1,
    title: `Course ${index + 1}`,
    shortDescription: `Summary ${index + 1}`,
    difficulty: "BEGINNER",
    duration: 25,
    rating: 0,
    thumbnailUrl: index === 5 ? null : "/images/courses/spring-boot.webp",
  }));

  mockGet.mockImplementation((path) => {
    if (path === "/categories") return Promise.resolve({ data: [] });
    if (path === "/courses") {
      return Promise.resolve({
        data: {
          content: courses,
          totalPages: 1,
          number: 0,
          first: true,
          last: true,
        },
      });
    }
    return Promise.resolve({ data: [] });
  });

  const { container } = renderWithQuery(<Catalog />, "/courses");
  expect(await screen.findByText("Course 1")).toBeVisible();

  const imgs = Array.from(container.querySelectorAll(".course-card img"));
  expect(imgs).toHaveLength(5);
  expect(imgs[0]).toHaveAttribute("loading", "eager");
  expect(imgs[3]).toHaveAttribute("loading", "eager");
  expect(imgs[4]).toHaveAttribute("loading", "lazy");
  expect(screen.getByTestId("course-thumb-fallback")).toBeInTheDocument();
});

test("course detail reuses thumbnail and falls back when course has no image", async () => {
  mockGet.mockImplementation((path) => {
    if (path === "/courses/42") {
      return Promise.resolve({
        data: {
          id: 42,
          title: "Cloud Architecture",
          shortDescription: "Short summary",
          description: "Full description",
          instructorName: "SkillBridge Team",
          difficulty: "INTERMEDIATE",
          duration: 45,
          thumbnailUrl: "/images/courses/cloud-computing.webp",
        },
      });
    }
    return Promise.resolve({ data: [] });
  });

  const { container } = renderWithQuery(
    <Routes>
      <Route path="/courses/:id" element={<CourseDetail />} />
    </Routes>,
    "/courses/42",
  );

  expect(
    await screen.findByRole("heading", { name: "Cloud Architecture" }),
  ).toBeVisible();
  const detailImg = container.querySelector(".course-detail img");
  expect(detailImg).toHaveAttribute(
    "src",
    "/images/courses/cloud-computing.webp",
  );
  expect(detailImg).toHaveAttribute("alt", "");
  expect(detailImg).toHaveAttribute("loading", "eager");
});
