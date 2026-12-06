import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Clock3, Search } from "lucide-react";
import { toast } from "sonner";
import { api, message } from "../services/api";
import { QueryState } from "../components/common/QueryState";
import { CourseThumbnail } from "../components/courses/CourseThumbnail";
import { useSession } from "../context/Session";

export const load = (path, params) =>
  api.get(path, { params }).then((response) => response.data);

const emptyFilters = {
  q: "",
  categoryId: "",
  difficulty: "",
  minRating: "",
  maxDuration: "",
  sort: "newest",
  page: 0,
};

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const filters = Object.fromEntries(
    Object.entries(emptyFilters).map(([key, fallback]) => [
      key,
      params.get(key) ?? fallback,
    ]),
  );
  const pageIndex = Number(filters.page);
  filters.page =
    Number.isSafeInteger(pageIndex) && pageIndex >= 0 ? pageIndex : 0;
  const [keyword, setKeyword] = useState(filters.q);
  useEffect(() => setKeyword(filters.q), [filters.q]);
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => load("/categories"),
  });
  const courses = useQuery({
    queryKey: ["catalog", filters],
    queryFn: () =>
      load(
        "/courses",
        Object.fromEntries(
          Object.entries(filters).filter(([, value]) => value !== ""),
        ),
      ),
  });
  function update(key, value) {
    const next = { ...filters, page: 0, [key]: value };
    setParams(
      Object.fromEntries(
        Object.entries(next).filter(
          ([name, selected]) => selected !== emptyFilters[name],
        ),
      ),
    );
  }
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
        <div className="actions">
          <button className="button primary">
            <Search size={17} /> Search
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              setKeyword("");
              setParams({});
            }}
          >
            Reset filters
          </button>
        </div>
      </form>
      <QueryState query={courses}>
        {(page) => (
          <>
            <p className="catalog-result-count" aria-live="polite">
              {page.totalElements}{" "}
              {page.totalElements === 1 ? "course" : "courses"}
            </p>
            {page.content.length ? (
              <div className="card-grid">
                {page.content.map((course, index) => (
                  <CourseCard
                    key={course.id}
                    course={course}
                    index={index}
                    catalogSearch={search}
                  />
                ))}
              </div>
            ) : (
              <p className="panel">
                No courses found. Try another search or filter.
              </p>
            )}
            {page.totalPages > 1 && (
              <nav className="pagination" aria-label="Catalog pages">
                <button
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

function CourseCard({ course, index, catalogSearch }) {
  const detailPath = `/courses/${course.id}`;
  const detailState = { catalogSearch };
  return (
    <article className="course-card panel">
      <CourseThumbnail src={course.thumbnailUrl} eager={index < 4} />
      <span className="tag">{course.difficulty.toLowerCase()}</span>
      <h2>
        <Link to={detailPath} state={detailState}>
          {course.title}
        </Link>
      </h2>
      <p>{course.shortDescription}</p>
      <footer>
        <span>
          <Clock3 size={16} /> {course.duration} min
          {course.rating > 0 ? ` · ${course.rating.toFixed(1)}/5` : ""}
        </span>
        <Link
          to={detailPath}
          state={detailState}
          aria-label={`View ${course.title}`}
        >
          <ArrowUpRight size={20} />
        </Link>
      </footer>
    </article>
  );
}

export function CourseDetail() {
  const { id } = useParams();
  const { state } = useLocation();
  const catalogSearch = state?.catalogSearch;
  const { user } = useSession();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const course = useQuery({
    queryKey: ["course", id],
    queryFn: () => load(`/courses/${id}`),
  });
  const access = useQuery({
    queryKey: ["enrollments"],
    enabled: user?.role === "EMPLOYEE",
    queryFn: () => load("/enrollments/me"),
  });
  const enrollment = access.data?.find(
    (item) => item.courseId === Number(id) && item.status !== "CANCELLED",
  );
  const enroll = useMutation({
    mutationFn: () => api.post("/enrollments", { courseId: Number(id) }),
    onSuccess: ({ data }) => {
      cache.invalidateQueries({ queryKey: ["enrollments"] });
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
  return (
    <QueryState query={course}>
      {(item) => (
        <section>
          <Link
            className="back"
            to={{ pathname: "/courses", search: catalogSearch }}
          >
            ← Course catalog
          </Link>
          <article className="panel course-detail">
            <div className="course-detail-header">
              <div className="course-detail-body">
                <p className="eyebrow">
                  {item.difficulty.toLowerCase()} · {item.duration} min
                </p>
                <h1>{item.title}</h1>
                <p>{item.shortDescription}</p>
                <p className="muted">Instructor · {item.instructorName}</p>
                {item.prerequisiteId && (
                  <p>
                    Prerequisite:{" "}
                    <Link
                      to={`/courses/${item.prerequisiteId}`}
                      state={{ catalogSearch }}
                    >
                      View required course
                    </Link>
                  </p>
                )}
                {!user ? (
                  <Link className="button primary" to="/login">
                    Sign in to enroll
                  </Link>
                ) : (
                  user.role === "EMPLOYEE" &&
                  (enrollment ? (
                    <Link
                      className="button primary"
                      to={`/employee/learning/${enrollment.id}`}
                    >
                      Open course
                    </Link>
                  ) : (
                    <button
                      className="button primary"
                      disabled={enroll.isPending || access.isPending}
                      onClick={() => enroll.mutate()}
                    >
                      Enroll in course
                    </button>
                  ))
                )}
              </div>
              <CourseThumbnail src={item.thumbnailUrl} variant="detail" eager />
            </div>
          </article>
          <section className="panel prose">
            <h2>About this course</h2>
            <p>{item.description}</p>
          </section>
          <Reviews id={id} canReview={Boolean(enrollment)} />
        </section>
      )}
    </QueryState>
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
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ["reviews", id] });
      cache.invalidateQueries({ queryKey: ["catalog"] });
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
      <QueryState query={reviews}>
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
