import { memo, useEffect, useMemo, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Clock3,
  Heart,
  RotateCcw,
  Search,
  Share2,
  ThumbsUp,
} from "lucide-react";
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

  const engagementKey = ["course-engagement", id, user?.id];
  const engagement = useQuery({
    queryKey: engagementKey,
    queryFn: () => load(`/courses/${id}/engagement`),
  });
  const toggleLike = useMutation({
    mutationFn: () => api.post(`/courses/${id}/like`),
    onSuccess: ({ data }) => cache.setQueryData(engagementKey, data),
    onError: (error) => toast.error(message(error, "Sign in to like courses.")),
  });

  async function shareCourse(title) {
    const shareUrl = `${window.location.origin}/courses/${id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Course link copied to clipboard");
      }
    } catch {
      // User cancelled share sheet.
    }
  }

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
                  <div className="actions course-detail-actions">
                    {!user ? (
                      <Link
                        className="button primary"
                        to="/login"
                        state={{
                          from: `${location.pathname}${location.search}`,
                        }}
                      >
                        Sign in to enroll
                      </Link>
                    ) : user.role === "ADMIN" ? (
                      <span className="tag">
                        Admin preview — switch to an Employee account to enroll
                      </span>
                    ) : enrollment ? (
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
                    )}
                    <button
                      type="button"
                      className={
                        engagement.data?.likedByMe ? "button liked" : "button"
                      }
                      disabled={toggleLike.isPending}
                      onClick={() => {
                        if (!user) {
                          toast.info("Sign in to like this course");
                          return;
                        }
                        toggleLike.mutate();
                      }}
                    >
                      <Heart
                        size={15}
                        fill={
                          engagement.data?.likedByMe ? "currentColor" : "none"
                        }
                      />{" "}
                      Like ({engagement.data?.likesCount ?? 0})
                    </button>
                    <button
                      type="button"
                      className="button"
                      onClick={() => shareCourse(item.title)}
                    >
                      <Share2 size={15} /> Share
                    </button>
                  </div>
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
            <Reviews
              id={id}
              canReview={Boolean(enrollment)}
              courseRating={item.rating}
              reviewCount={item.reviewCount}
            />
          </>
        )}
      </QueryState>
    </section>
  );
}

function Reviews({ id, canReview, courseRating = 0, reviewCount = 0 }) {
  const { user } = useSession();
  const cache = useQueryClient();
  const reviewsKey = ["reviews", id, user?.id];
  const reviews = useQuery({
    queryKey: reviewsKey,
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
  const toggleHelpful = useMutation({
    mutationFn: (reviewUserId) =>
      api.post(`/courses/${id}/reviews/${reviewUserId}/helpful`),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["reviews", id] }),
    onError: (error) =>
      toast.error(message(error, "Sign in to mark reviews as helpful.")),
  });

  const distribution = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of reviews.data || []) {
      if (counts[r.rating] !== undefined) counts[r.rating] += 1;
    }
    const total = (reviews.data || []).length || 1;
    return [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: counts[stars],
      percent: Math.round((counts[stars] / total) * 100),
    }));
  }, [reviews.data]);

  return (
    <section className="panel editor">
      <h2>Customer &amp; student reviews</h2>
      {reviewCount > 0 && (
        <div className="review-summary">
          <div className="review-score-box">
            <strong>{courseRating.toFixed(1)}</strong>
            <span>out of 5</span>
            <p className="muted">
              {reviewCount} {reviewCount === 1 ? "rating" : "ratings"}
            </p>
          </div>
          <div className="rating-bars">
            {distribution.map((row) => (
              <div className="rating-bar-row" key={row.stars}>
                <span>{row.stars} star</span>
                <div className="rating-bar-track" aria-hidden="true">
                  <div
                    className="rating-bar-fill"
                    style={{ width: `${row.percent}%` }}
                  />
                </div>
                <span className="muted">{row.percent}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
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
            <input
              name="comment"
              required
              maxLength="1000"
              placeholder="Share what you learned or who this course helps"
            />
          </label>
          <button className="button primary" disabled={save.isPending}>
            Save review
          </button>
        </form>
      )}
      <QueryState query={reviews} errorTitle="Could not load course reviews">
        {(items) =>
          items.length ? (
            <ul className="review-list">
              {items.map((item) => (
                <li className="review-card" key={item.userId}>
                  <div className="split">
                    <p>
                      <strong>{item.displayName}</strong> ·{" "}
                      <span className="review-stars">
                        {"★".repeat(item.rating)}
                        {"☆".repeat(5 - item.rating)}
                      </span>{" "}
                      ({item.rating}/5)
                    </p>
                    {item.updatedAt && (
                      <span className="muted">
                        {new Date(item.updatedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p>{item.comment}</p>
                  <div className="actions">
                    <button
                      type="button"
                      className={
                        item.helpfulByMe ? "button sm liked" : "button sm"
                      }
                      disabled={toggleHelpful.isPending}
                      onClick={() => {
                        if (!user) {
                          toast.info("Sign in to mark reviews as helpful");
                          return;
                        }
                        toggleHelpful.mutate(item.userId);
                      }}
                    >
                      <ThumbsUp size={13} /> Helpful ({item.helpfulCount ?? 0})
                    </button>
                  </div>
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
