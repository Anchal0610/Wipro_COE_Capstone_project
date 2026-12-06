import { memo, useEffect, useMemo, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Clock3, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { api, message } from "../services/api";
import { QueryState } from "../components/common/QueryState";
import { CourseThumbnail } from "../components/courses/CourseThumbnail";
import { useSession } from "../context/Session";

export const load = (path, params) =>
  api.get(path, { params }).then((response) => response.data);

const CATEGORY_STALE_MS = 5 * 60_000;
const COURSE_STALE_MS = 60_000;

function parseFilters(searchParams) {
  const rawPage = Number.parseInt(searchParams.get("page") || "0", 10);
  return {
    q: searchParams.get("q") || "",
    categoryId: searchParams.get("categoryId") || "",
    difficulty: searchParams.get("difficulty") || "",
    minRating: searchParams.get("minRating") || "",
    maxDuration: searchParams.get("maxDuration") || "",
    sort: searchParams.get("sort") || "newest",
    page: Number.isNaN(rawPage) || rawPage < 0 ? 0 : rawPage,
  };
}

function CatalogSkeleton() {
  return (
    <div className="card-grid" role="status" aria-live="polite">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="panel course-card" key={index}>
          <div className="skeleton skeleton-thumb" />
          <div className="skeleton skeleton-tag" />
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
        </div>
      ))}
      <span className="sr-only">Loading courses…</span>
    </div>
  );
}

function CourseDetailSkeleton() {
  return (
    <div className="panel course-detail" role="status" aria-live="polite">
      <div className="course-detail-header">
        <div className="course-detail-body">
          <div className="skeleton skeleton-tag" />
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
        </div>
        <div className="skeleton skeleton-thumb" />
      </div>
      <span className="sr-only">Loading course details…</span>
    </div>
  );
}

export function Catalog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const cache = useQueryClient();

  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const [keyword, setKeyword] = useState(filters.q);

  useEffect(() => {
    setKeyword(filters.q);
  }, [filters.q]);

  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => load("/categories"),
    staleTime: CATEGORY_STALE_MS,
  });

  const courses = useQuery({
    queryKey: ["catalog", filters],
    staleTime: COURSE_STALE_MS,
    queryFn: async () => {
      const page = await load(
        "/courses",
        Object.fromEntries(
          Object.entries(filters).filter(([, value]) => value !== ""),
        ),
      );
      for (const course of page.content) {
        cache.setQueryData(["course", String(course.id)], course);
      }
      return page;
    },
  });

  const hasActiveFilters = Boolean(
    filters.q ||
    filters.categoryId ||
    filters.difficulty ||
    filters.minRating ||
    filters.maxDuration ||
    filters.sort !== "newest",
  );

  function update(key, value) {
    const next = new URLSearchParams(searchParams);
    if (key !== "page") next.delete("page");
    if (
      value === "" ||
      value === null ||
      value === undefined ||
      (key === "page" && Number(value) === 0) ||
      (key === "sort" && value === "newest")
    ) {
      next.delete(key);
    } else {
      next.set(key, String(value));
    }
    setSearchParams(next);
  }

  function resetFilters() {
    setKeyword("");
    setSearchParams({});
  }

  const backTo = `${location.pathname}${location.search}`;

  return (
    <section>
      <header className="section-heading">
        <p className="eyebrow">Learning library</p>
        <h1>Course catalog</h1>
        <p>Find training by topic, skill level, or course name.</p>
      </header>
      <form
        className="filters panel"
        onSubmit={(event) => {
          event.preventDefault();
          update("q", keyword.trim());
        }}
      >
        <label className="search-field">
          Search courses
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="Search by keyword"
          />
        </label>
        <label>
          Category
          <select
            value={filters.categoryId}
            onChange={(event) => update("categoryId", event.target.value)}
          >
            <option value="">All categories</option>
            {categories.data?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Difficulty
          <select
            value={filters.difficulty}
            onChange={(event) => update("difficulty", event.target.value)}
          >
            <option value="">All levels</option>
            <option>BEGINNER</option>
            <option>INTERMEDIATE</option>
            <option>ADVANCED</option>
          </select>
        </label>
        <label>
          Sort by
          <select
            value={filters.sort}
            onChange={(event) => update("sort", event.target.value)}
          >
            <option value="newest">Newest</option>
            <option value="title">Title</option>
            <option value="shortest">Shortest</option>
            <option value="rating">Top rated</option>
          </select>
        </label>
        <label>
          Minimum rating
          <select
            value={filters.minRating}
            onChange={(event) => update("minRating", event.target.value)}
          >
            <option value="">Any rating</option>
            <option value="3">3 or more</option>
            <option value="4">4 or more</option>
          </select>
        </label>
        <label>
          Max minutes
          <input
            type="number"
            min="1"
            value={filters.maxDuration}
            onChange={(event) => update("maxDuration", event.target.value)}
          />
        </label>
        <div className="actions filter-actions">
          <button className="button primary">
            <Search size={17} /> Search
          </button>
          {hasActiveFilters && (
            <button type="button" className="button" onClick={resetFilters}>
              <RotateCcw size={15} /> Reset
            </button>
          )}
        </div>
      </form>
      <QueryState
        query={courses}
        loading={<CatalogSkeleton />}
        errorTitle="Could not load the course catalog"
      >
        {(page) => (
          <>
            <p className="results-summary" aria-live="polite">
              {page.totalElements === 1
                ? "1 course available"
                : `${page.totalElements} courses available`}
              {page.totalPages > 1
                ? ` · Page ${page.number + 1} of ${page.totalPages}`
                : ""}
            </p>
            {page.content.length ? (
              <div className="card-grid">
                {page.content.map((course, index) => (
                  <CourseCard
                    key={course.id}
                    course={course}
                    index={index}
                    backTo={backTo}
                  />
                ))}
              </div>
            ) : (
              <div className="panel empty-panel">
                <p>No courses found. Try another search or filter.</p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="button"
                    onClick={resetFilters}
                  >
                    <RotateCcw size={15} /> Reset filters
                  </button>
                )}
              </div>
            )}
            {page.totalPages > 1 && (
              <nav className="pagination" aria-label="Catalog pages">
                <button
                  type="button"
                  className="button"
                  disabled={page.first}
                  onClick={() => update("page", filters.page - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {page.number + 1} of {page.totalPages}
                </span>
                <button
                  type="button"
                  className="button"
                  disabled={page.last}
                  onClick={() => update("page", filters.page + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </QueryState>
    </section>
  );
}

function CourseRating({ rating, reviewCount }) {
  if (!reviewCount)
    return <span className="course-rating">No reviews yet</span>;
  const average = rating.toFixed(1);
  const reviews = `${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`;
  return (
    <span
      className="course-rating"
      role="img"
      aria-label={`${average} out of 5 from ${reviews}`}
    >
      <span aria-hidden="true">
        ★ {average} ({reviews})
      </span>
    </span>
  );
}

const CourseCard = memo(function CourseCard({ course, index, backTo }) {
  const linkState = useMemo(() => ({ backTo }), [backTo]);
  return (
    <article className="course-card panel">
      <CourseThumbnail src={course.thumbnailUrl} eager={index < 4} />
      <span className="tag">{course.difficulty.toLowerCase()}</span>
      <h2>
        <Link to={`/courses/${course.id}`} state={linkState}>
          {course.title}
        </Link>
      </h2>
      <p>{course.shortDescription}</p>
      <footer>
        <div className="course-card-meta">
          <span>
            <Clock3 size={16} /> {course.duration} min
          </span>
          <CourseRating
            rating={course.rating}
            reviewCount={course.reviewCount}
          />
        </div>
        <Link
          to={`/courses/${course.id}`}
          state={linkState}
          aria-label={`View ${course.title}`}
        >
          <ArrowUpRight size={20} />
        </Link>
      </footer>
    </article>
  );
});

export function CourseDetail() {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useSession();
  const navigate = useNavigate();
  const cache = useQueryClient();

  const rawBack = location.state?.backTo;
  const backTo =
    typeof rawBack === "string" && rawBack.startsWith("/courses")
      ? rawBack
      : "/courses";

  const course = useQuery({
    queryKey: ["course", id],
    staleTime: COURSE_STALE_MS,
    queryFn: () => load(`/courses/${id}`),
  });
  const enrollmentsKey = ["enrollments", user?.id];
  const access = useQuery({
    queryKey: enrollmentsKey,
    enabled: user?.role === "EMPLOYEE",
    queryFn: () => load("/enrollments/me"),
  });
  const enrollment = access.data?.find(
    (item) => item.courseId === Number(id) && item.status !== "CANCELLED",
  );
  const enroll = useMutation({
    mutationFn: () => api.post("/enrollments", { courseId: Number(id) }),
    onSuccess: ({ data }) => {
      cache.invalidateQueries({ queryKey: enrollmentsKey });
      toast.success("You are enrolled");
      navigate(`/employee/learning/${data.id}`);
    },
    onError: (error) =>
      toast.error(
        message(
          error,
          error.response?.status === 409
            ? "You are already enrolled or the course is full."
            : undefined,
        ),
      ),
  });

  const actionLabel =
    enrollment?.status === "COMPLETED"
      ? "Review course"
      : enrollment?.progress > 0
        ? "Continue learning"
        : "Start learning";

  return (
    <section>
      <Link className="back" to={backTo}>
        ← Course catalog
      </Link>
      <QueryState
        query={course}
        loading={<CourseDetailSkeleton />}
        errorTitle="Could not load course details"
      >
        {(item) => (
          <>
            <article className="panel course-detail">
              <div className="course-detail-header">
                <div className="course-detail-body">
                  <p className="eyebrow">
                    {item.difficulty.toLowerCase()} · {item.duration} min
                    {" · "}
                    <CourseRating
                      rating={item.rating}
                      reviewCount={item.reviewCount}
                    />
                  </p>
                  <h1>{item.title}</h1>
                  <p>{item.shortDescription}</p>
                  <p className="muted">Instructor · {item.instructorName}</p>
                  {item.prerequisiteId && (
                    <p>
                      Prerequisite:{" "}
                      <Link
                        to={`/courses/${item.prerequisiteId}`}
                        state={{ backTo }}
                      >
                        View required course
                      </Link>
                    </p>
                  )}
                  {enrollment && (
                    <p className="enrollment-meta">
                      <span className="tag">
                        {enrollment.status.toLowerCase().replace("_", " ")} ·{" "}
                        {enrollment.progress}%
                      </span>
                    </p>
                  )}
                  {!user ? (
                    <Link
                      className="button primary"
                      to="/login"
                      state={{ from: `${location.pathname}${location.search}` }}
                    >
                      Sign in to enroll
                    </Link>
                  ) : (
                    user.role === "EMPLOYEE" &&
                    (enrollment ? (
                      <Link
                        className="button primary"
                        to={`/employee/learning/${enrollment.id}`}
                      >
                        {actionLabel}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="button primary"
                        disabled={enroll.isPending || access.isPending}
                        onClick={() => enroll.mutate()}
                      >
                        Enroll in course
                      </button>
                    ))
                  )}
                </div>
                <CourseThumbnail
                  src={item.thumbnailUrl}
                  variant="detail"
                  eager
                />
              </div>
            </article>
            <section className="panel prose">
              <h2>About this course</h2>
              <p>{item.description}</p>
            </section>
            <Reviews id={id} canReview={Boolean(enrollment)} />
          </>
        )}
      </QueryState>
    </section>
  );
}

function Reviews({ id, canReview }) {
  const cache = useQueryClient();
  const reviews = useQuery({
    queryKey: ["reviews", id],
    queryFn: () => load(`/courses/${id}/reviews`),
  });
  const save = useMutation({
    mutationFn: (input) => api.post(`/courses/${id}/reviews`, input),
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["reviews", id] }),
        cache.invalidateQueries({ queryKey: ["course", id] }),
        cache.invalidateQueries({ queryKey: ["catalog"] }),
      ]);
      toast.success("Review saved");
    },
    onError: (error) => toast.error(message(error)),
  });
  return (
    <section className="panel editor">
      <h2>Course reviews</h2>
      {canReview && (
        <form
          className="editor-form"
          onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            save.mutate({
              rating: Number(values.get("rating")),
              comment: values.get("comment"),
            });
          }}
        >
          <label>
            Rating
            <select name="rating" defaultValue="5">
              {[5, 4, 3, 2, 1].map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </label>
          <label>
            Comment
            <input name="comment" required maxLength="1000" />
          </label>
          <button className="button" disabled={save.isPending}>
            Save review
          </button>
        </form>
      )}
      <QueryState query={reviews} errorTitle="Could not load course reviews">
        {(items) =>
          items.length ? (
            <ul>
              {items.map((item, index) => (
                <li key={index}>
                  <p>
                    <strong>{item.displayName}</strong> · {item.rating}/5
                  </p>
                  <p>{item.comment}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>No reviews yet.</p>
          )
        }
      </QueryState>
    </section>
  );
}
