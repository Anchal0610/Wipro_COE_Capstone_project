import { lazy, Suspense, useState } from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useNavigate,
  useParams,
} from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
  GraduationCap,
  Layers3,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { QueryState } from "../../components/common/QueryState";
import { useSession } from "../../context/Session";
import { api, message } from "../../services/api";
import { load } from "../Catalog";

const CATEGORY_STALE_MS = 5 * 60_000;
const COURSE_STALE_MS = 60_000;

const EnrollmentChart = lazy(() => import("./EnrollmentChart"));

export function Admin() {
  return (
    <section className="admin-workspace">
      <header className="section-heading panel admin-hero">
        <p className="eyebrow">Administration</p>
        <h1>Learning operations</h1>
        <p className="muted">
          Manage courses, progressive modules, assessments, learners,
          categories, and organization-wide announcements.
        </p>
        <nav className="tabs admin-tabs" aria-label="Administration">
          <NavLink to="/admin" end>
            <BookOpen size={15} /> Courses
          </NavLink>
          <NavLink to="/admin/users">
            <Users size={15} /> Users
          </NavLink>
          <NavLink to="/admin/categories">
            <Layers3 size={15} /> Categories
          </NavLink>
          <NavLink to="/admin/enrollments">
            <GraduationCap size={15} /> Enrollments
          </NavLink>
          <NavLink to="/admin/announcements">
            <Bell size={15} /> Announcements
          </NavLink>
        </nav>
      </header>
      <Routes>
        <Route index element={<ManageCourses />} />
        <Route path="courses/new" element={<CourseEditor />} />
        <Route path="courses/:id" element={<EditCourse />} />
        <Route path="users" element={<ManageUsers />} />
        <Route path="categories" element={<ManageCategories />} />
        <Route path="enrollments" element={<ManageEnrollments />} />
        <Route path="announcements" element={<Announcements />} />
      </Routes>
    </section>
  );
}

function TableSkeleton({ rows = 5 }) {
  return (
    <div className="panel" role="status" aria-live="polite">
      {Array.from({ length: rows }, (_, i) => (
        <div className="skeleton skeleton-line" key={i} />
      ))}
      <span className="sr-only">Loading table…</span>
    </div>
  );
}

function ManageCourses() {
  const { user } = useSession();
  const cache = useQueryClient();
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const courses = useQuery({
    queryKey: ["manage-courses", user?.id, page, search, statusFilter],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const result = await load("/courses", {
        manage: true,
        page,
        q: search,
        status: statusFilter === "ALL" ? undefined : statusFilter,
      });
      for (const course of result.content) {
        cache.setQueryData(["course", String(course.id)], course);
      }
      return result;
    },
  });
  const seed = useMutation({
    mutationFn: () => api.post("/courses/seed"),
    onSuccess: async ({ data }) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["manage-courses"] }),
        cache.invalidateQueries({ queryKey: ["catalog"] }),
        cache.invalidateQueries({ queryKey: ["categories"] }),
      ]);
      if (data.coursesCreated > 0 || data.categoriesCreated > 0) {
        toast.success(
          `Seeded ${data.coursesCreated} courses and ${data.categoriesCreated} categories.`,
        );
      } else if (data.coursesUpdated > 0) {
        toast.success(
          `Enriched ${data.coursesUpdated} courses (${data.modulesCreated || 0} modules, ${data.assessmentsCreated || 0} quizzes).`,
        );
      } else {
        toast.success(
          `Catalog ready: ${data.totalSeedCourses} courses, ${data.modulesCreated || 0} modules, ${data.assessmentsCreated || 0} quizzes added.`,
        );
      }
    },
    onError: (error) => toast.error(message(error)),
  });
  const seedFull = useMutation({
    mutationFn: async () => {
      const { data: usersData } = await api.post("/users/seed");
      const { data: coursesData } = await api.post("/courses/seed");
      const targets = (usersData?.users || []).map((item) => ({
        id: item.id,
        name: `${item.firstName} ${item.lastName}`.trim(),
      }));
      const { data: enrollmentsData } = await api.post("/enrollments/seed", {
        users: targets,
      });
      try {
        await api.post("/notifications/announcements", {
          title: "SkillBridge Demo Workspace Ready",
          message:
            "Multi-module courses, learner progress, reviews, and certificates have been seeded for your team.",
        });
      } catch {
        // Non-blocking if realtime service is temporarily unavailable
      }
      return { usersData, coursesData, enrollmentsData };
    },
    onSuccess: async ({ usersData, coursesData, enrollmentsData }) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["manage-courses"] }),
        cache.invalidateQueries({ queryKey: ["catalog"] }),
        cache.invalidateQueries({ queryKey: ["categories"] }),
        cache.invalidateQueries({ queryKey: ["users"] }),
        cache.invalidateQueries({ queryKey: ["enrollments"] }),
        cache.invalidateQueries({ queryKey: ["summary"] }),
      ]);
      toast.success(
        `Full demo seeded: ${usersData.usersCreated} users, ${coursesData.coursesCreated} courses, ${coursesData.modulesCreated || 0} modules, ${enrollmentsData.enrollmentsCreated} enrollments, ${enrollmentsData.certificatesCreated} certificates.`,
      );
    },
    onError: (error) => toast.error(message(error)),
  });
  function runSeed() {
    if (
      window.confirm(
        "Seed the default SkillBridge course catalog? Existing courses will be enriched with modules, quizzes, and reviews.",
      )
    ) {
      seed.mutate();
    }
  }
  function runFullSeed() {
    if (
      window.confirm(
        "Seed full production demo data (demo employees & admin, 15 multi-module courses, quizzes, reviews, enrollments, certificates, and an announcement)?",
      )
    ) {
      seedFull.mutate();
    }
  }
  return (
    <>
      <div className="split">
        <h2>Manage courses</h2>
        <div className="actions">
          <label className="inline-filter">
            <span className="sr-only">Filter by status</span>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(event) => {
                setPage(0);
                setStatusFilter(event.target.value);
              }}
            >
              <option value="ALL">All statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </label>
          <button
            type="button"
            className="button"
            disabled={seed.isPending || seedFull.isPending}
            onClick={runSeed}
          >
            <Sparkles size={15} />{" "}
            {seed.isPending ? "Seeding…" : "Seed catalog"}
          </button>
          <button
            type="button"
            className="button"
            disabled={seed.isPending || seedFull.isPending}
            onClick={runFullSeed}
          >
            <Sparkles size={15} />{" "}
            {seedFull.isPending ? "Seeding demo…" : "Seed full demo"}
          </button>
          <Link className="button primary" to="courses/new">
            <Plus size={15} /> New course
          </Link>
        </div>
      </div>
      <form
        className="filters panel"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(0);
          setSearch(keyword.trim());
        }}
      >
        <label className="search-field">
          Search courses
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            maxLength={120}
          />
        </label>
        <button className="button">Search</button>
      </form>
      <QueryState
        query={courses}
        loading={<TableSkeleton />}
        errorTitle="Could not load courses"
      >
        {(result) => {
          const rows = result.content;
          const filtered = Boolean(search) || statusFilter !== "ALL";
          return (
            <>
              <div className="panel table-wrap">
                {rows.length ? (
                  <table>
                    <caption className="sr-only">Managed courses</caption>
                    <thead>
                      <tr>
                        <th scope="col">Course</th>
                        <th scope="col">Difficulty</th>
                        <th scope="col">Duration</th>
                        <th scope="col">Status</th>
                        <th scope="col">Capacity</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((course) => (
                        <tr key={course.id}>
                          <td>
                            <strong>{course.title}</strong>
                          </td>
                          <td>{course.difficulty.toLowerCase()}</td>
                          <td>{course.duration} min</td>
                          <td>
                            <span className="tag">
                              {course.status.toLowerCase()}
                            </span>
                          </td>
                          <td>{course.capacity}</td>
                          <td>
                            <div className="actions">
                              <Link to={`courses/${course.id}`}>Edit</Link>
                              {course.status === "PUBLISHED" && (
                                <Link to={`/courses/${course.id}`}>View</Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="empty-panel">
                    <p>
                      {filtered
                        ? "No courses match your filters."
                        : "No courses yet. Create one to get started."}
                    </p>
                    {!filtered && (
                      <div className="actions">
                        <Link className="button primary" to="courses/new">
                          New course
                        </Link>
                        <button
                          type="button"
                          className="button"
                          disabled={seed.isPending}
                          onClick={runSeed}
                        >
                          {seed.isPending ? "Seeding…" : "Seed catalog"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {result.totalPages > 1 && (
                <nav className="pagination" aria-label="Managed course pages">
                  <button
                    type="button"
                    className="button"
                    disabled={result.first}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    Page {result.number + 1} of {result.totalPages}
                  </span>
                  <button
                    type="button"
                    className="button"
                    disabled={result.last}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          );
        }}
      </QueryState>
    </>
  );
}

function EditCourse() {
  const { id } = useParams();
  const course = useQuery({
    queryKey: ["course", id],
    staleTime: COURSE_STALE_MS,
    queryFn: () => load(`/courses/${id}`),
  });
  return (
    <>
      <Link className="back" to="/admin">
        ← Manage courses
      </Link>
      <QueryState query={course} errorTitle="Could not load course">
        {(item) => (
          <>
            <CourseEditor course={item} />
            <ContentEditor course={item} />
            {item.status === "DRAFT" && <AssessmentEditor course={item} />}
          </>
        )}
      </QueryState>
    </>
  );
}

function CourseEditor({ course }) {
  const categories = useQuery({
    queryKey: ["categories"],
    staleTime: CATEGORY_STALE_MS,
    queryFn: () => load("/categories"),
  });
  const navigate = useNavigate();
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ action, input }) => {
      if (action === "delete") return api.delete(`/courses/${course.id}`);
      if (action) return api.patch(`/courses/${course.id}/${action}`);
      return course
        ? api.put(`/courses/${course.id}`, input)
        : api.post("/courses", input);
    },
    onSuccess: ({ data }, { action }) => {
      cache.invalidateQueries({ queryKey: ["manage-courses"] });
      cache.invalidateQueries({ queryKey: ["catalog"] });
      if (action === "delete") {
        cache.removeQueries({ queryKey: ["course", String(course.id)] });
        toast.success("Draft deleted");
        navigate("/admin");
      } else {
        cache.setQueryData(["course", String(data.id)], data);
        toast.success("Course saved");
        if (!course) navigate(`/admin/courses/${data.id}`);
      }
    },
    onError: (error) => toast.error(message(error)),
  });
  function save(event) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    for (const key of ["duration", "capacity", "categoryId", "prerequisiteId"])
      input[key] = input[key] ? Number(input[key]) : null;
    input.thumbnailUrl = input.thumbnailUrl?.trim() || null;
    mutation.mutate({ input });
  }
  return (
    <div className="panel editor">
      {!course && (
        <Link className="back" to="/admin">
          ← Manage courses
        </Link>
      )}
      <div className="split">
        <h2>{course ? "Edit course" : "New course"}</h2>
        {course && <span className="tag">{course.status.toLowerCase()}</span>}
      </div>
      <form className="editor-form" onSubmit={save}>
        <label>
          Title
          <input
            name="title"
            required
            maxLength="200"
            defaultValue={course?.title}
          />
        </label>
        <label>
          Instructor
          <input
            name="instructorName"
            required
            maxLength="120"
            defaultValue={course?.instructorName}
          />
        </label>
        <label className="wide">
          Short description
          <input
            name="shortDescription"
            required
            maxLength="280"
            defaultValue={course?.shortDescription}
          />
        </label>
        <label className="wide">
          Course description
          <textarea
            name="description"
            required
            maxLength="12000"
            rows="4"
            defaultValue={course?.description}
          />
        </label>
        <label>
          Category
          <select
            key={categories.data?.length ?? 0}
            name="categoryId"
            defaultValue={course?.categoryId ?? ""}
          >
            <option value="">Uncategorized</option>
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
            name="difficulty"
            defaultValue={course?.difficulty || "BEGINNER"}
          >
            <option>BEGINNER</option>
            <option>INTERMEDIATE</option>
            <option>ADVANCED</option>
          </select>
        </label>
        <label>
          Duration (minutes)
          <input
            name="duration"
            type="number"
            min="1"
            max="30000"
            required
            defaultValue={course?.duration || 60}
          />
        </label>
        <label>
          Capacity
          <input
            name="capacity"
            type="number"
            min="1"
            max="100000"
            required
            defaultValue={course?.capacity || 30}
          />
        </label>
        <label>
          Prerequisite course ID (optional)
          <input
            name="prerequisiteId"
            type="number"
            min="1"
            defaultValue={course?.prerequisiteId || ""}
          />
        </label>
        <label className="wide">
          Thumbnail URL (optional)
          <input
            name="thumbnailUrl"
            maxLength="500"
            placeholder="/images/courses/java-development.webp"
            defaultValue={course?.thumbnailUrl || ""}
          />
        </label>
        <div className="actions wide">
          <button className="button primary" disabled={mutation.isPending}>
            Save course
          </button>
          {course && (
            <button
              type="button"
              className="button"
              disabled={mutation.isPending}
              onClick={() =>
                mutation.mutate({
                  action: course.status === "PUBLISHED" ? "archive" : "publish",
                })
              }
            >
              {course.status === "PUBLISHED" ? "Archive" : "Publish"}
            </button>
          )}
          {course?.status === "DRAFT" && (
            <button
              type="button"
              className="button"
              disabled={mutation.isPending}
              onClick={() => {
                if (window.confirm(`Delete the draft “${course.title}”?`))
                  mutation.mutate({ action: "delete" });
              }}
            >
              Delete draft
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function ContentEditor({ course }) {
  const cache = useQueryClient();
  const key = ["modules", course.id];
  const modules = useQuery({
    queryKey: key,
    queryFn: () => load(`/courses/${course.id}/modules`),
  });
  const add = useMutation({
    mutationFn: ({ path, body }) => api.post(path, body),
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: key });
      toast.success("Content added");
    },
    onError: (error) => toast.error(message(error)),
  });
  function submit(event, path, additions = {}) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = { ...Object.fromEntries(new FormData(form)), ...additions };
    body.position = Number(body.position);
    add.mutate({ path, body }, { onSuccess: () => form.reset() });
  }
  return (
    <article className="panel editor">
      <h2>Course content</h2>
      <form
        className="editor-form"
        onSubmit={(event) => submit(event, `/courses/${course.id}/modules`)}
      >
        <label>
          Module title
          <input name="title" maxLength="160" required />
        </label>
        <label>
          Position
          <input
            name="position"
            type="number"
            min="1"
            defaultValue="1"
            required
          />
        </label>
        <button className="button" disabled={add.isPending}>
          Add module
        </button>
      </form>
      <QueryState query={modules}>
        {(items) =>
          items.map((module) => (
            <details key={module.id}>
              <summary>
                {module.title} · {module.lessons.length} lessons
              </summary>
              <ul>
                {module.lessons.map((lesson) => (
                  <li key={lesson.id}>{lesson.title}</li>
                ))}
              </ul>
              <form
                className="editor-form"
                onSubmit={(event) =>
                  submit(event, `/modules/${module.id}/lessons`, {
                    type: "TEXT",
                  })
                }
              >
                <label>
                  Lesson title
                  <input name="title" maxLength="160" required />
                </label>
                <label>
                  Position
                  <input
                    name="position"
                    type="number"
                    min="1"
                    defaultValue="1"
                    required
                  />
                </label>
                <label className="wide">
                  Lesson content
                  <textarea
                    name="content"
                    maxLength="20000"
                    rows="3"
                    required
                  />
                </label>
                <button className="button" disabled={add.isPending}>
                  Add lesson
                </button>
              </form>
            </details>
          ))
        }
      </QueryState>
    </article>
  );
}

function AssessmentEditor({ course }) {
  const [count, setCount] = useState(1);
  const add = useMutation({
    mutationFn: (body) => api.post(`/courses/${course.id}/assessment`, body),
    onSuccess: () => toast.success("Assessment created"),
    onError: (error) => toast.error(message(error)),
  });
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const questions = Array.from({ length: count }, (_, i) => ({
      prompt: form.get(`prompt-${i}`),
      choices: [form.get(`first-${i}`), form.get(`second-${i}`)],
      correctIndex: Number(form.get(`correct-${i}`)),
    }));
    add.mutate({
      title: form.get("title"),
      passPercent: Number(form.get("passPercent")),
      questions,
    });
  }
  return (
    <article className="panel editor">
      <h2>Add an assessment</h2>
      <form onSubmit={submit}>
        <div className="editor-form">
          <label>
            Assessment title
            <input name="title" maxLength="160" required />
          </label>
          <label>
            Passing score (%)
            <input
              name="passPercent"
              type="number"
              min="1"
              max="100"
              defaultValue="70"
              required
            />
          </label>
        </div>
        {Array.from({ length: count }, (_, i) => (
          <fieldset key={i} className="question">
            <legend>Question {i + 1}</legend>
            <label>
              Prompt
              <input name={`prompt-${i}`} maxLength="500" required />
            </label>
            <label>
              Choice one
              <input name={`first-${i}`} maxLength="200" required />
            </label>
            <label>
              Choice two
              <input name={`second-${i}`} maxLength="200" required />
            </label>
            <label>
              Correct choice
              <select name={`correct-${i}`}>
                <option value="0">Choice one</option>
                <option value="1">Choice two</option>
              </select>
            </label>
          </fieldset>
        ))}
        <div className="actions">
          <button
            className="button"
            type="button"
            disabled={count >= 40}
            onClick={() => setCount(count + 1)}
          >
            Add question
          </button>
          <button
            className="button primary"
            disabled={add.isPending || add.isSuccess}
          >
            Save assessment
          </button>
        </div>
      </form>
    </article>
  );
}

function ManageUsers() {
  const { user } = useSession();
  const cache = useQueryClient();
  const [page, setPage] = useState(0);
  const usersKey = ["users", user?.id, page];
  const users = useQuery({
    queryKey: usersKey,
    enabled: Boolean(user?.id),
    queryFn: () => load("/users", { page }),
  });
  const update = useMutation({
    mutationFn: (target) =>
      api.patch(`/users/${target.id}/status`, { active: !target.active }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["users", user?.id] }),
    onError: (error) => toast.error(message(error)),
  });
  return (
    <QueryState query={users}>
      {(data) => (
        <>
          <div className="panel table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Access</th>
                </tr>
              </thead>
              <tbody>
                {data.content.map((user) => (
                  <tr key={user.id}>
                    <td>
                      {user.firstName} {user.lastName}
                    </td>
                    <td>{user.email}</td>
                    <td>{user.role}</td>
                    <td>
                      <button
                        className="button"
                        disabled={update.isPending}
                        onClick={() => update.mutate(user)}
                      >
                        {user.active ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.totalPages > 1 && (
            <div className="pagination">
              <button
                disabled={data.first}
                className="button"
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>
                Page {data.number + 1} of {data.totalPages}
              </span>
              <button
                disabled={data.last}
                className="button"
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </QueryState>
  );
}

function ManageCategories() {
  const cache = useQueryClient();
  const categories = useQuery({
    queryKey: ["categories"],
    staleTime: CATEGORY_STALE_MS,
    queryFn: () => load("/categories"),
  });
  const save = useMutation({
    mutationFn: ({ method, id, name }) =>
      api.request({
        method,
        url: id ? `/categories/${id}` : "/categories",
        data: name ? { name } : undefined,
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["categories"] }),
    onError: (error) =>
      toast.error(
        message(
          error,
          "Could not update the category. Categories in use cannot be deleted.",
        ),
      ),
  });
  function submit(event, id) {
    event.preventDefault();
    const form = event.currentTarget;
    save.mutate(
      { method: id ? "PUT" : "POST", id, name: new FormData(form).get("name") },
      {
        onSuccess: () => {
          if (!id) form.reset();
        },
      },
    );
  }
  return (
    <article className="panel">
      <h2>Categories</h2>
      <form className="editor-form" onSubmit={submit}>
        <label>
          New category
          <input name="name" required maxLength="100" />
        </label>
        <button className="button primary" disabled={save.isPending}>
          Add category
        </button>
      </form>
      <QueryState query={categories}>
        {(items) =>
          items.map((category) => (
            <form
              className="filters"
              key={category.id}
              onSubmit={(event) => submit(event, category.id)}
            >
              <label>
                Category name
                <input
                  name="name"
                  required
                  maxLength="100"
                  defaultValue={category.name}
                />
              </label>
              <button className="button" disabled={save.isPending}>
                Rename
              </button>
              <button
                type="button"
                className="button"
                disabled={save.isPending}
                onClick={() => {
                  if (window.confirm(`Delete ${category.name}?`))
                    save.mutate({ method: "DELETE", id: category.id });
                }}
              >
                Delete
              </button>
            </form>
          ))
        }
      </QueryState>
    </article>
  );
}

function ManageEnrollments() {
  const { user } = useSession();
  const [page, setPage] = useState(0);
  const rows = useQuery({
    queryKey: ["admin-enrollments", user?.id, page],
    enabled: Boolean(user?.id),
    queryFn: () => load("/enrollments", { page }),
  });
  return (
    <>
      <Suspense fallback={<p role="status">Loading enrollment chart…</p>}>
        <EnrollmentChart />
      </Suspense>
      <QueryState query={rows}>
        {(items) => (
          <>
            <div className="panel table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Employee</th>
                    <th>Course</th>
                    <th>Status</th>
                    <th>Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.id}</td>
                      <td>{item.userId}</td>
                      <td>{item.courseId}</td>
                      <td>{item.status}</td>
                      <td>{item.progress}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!items.length && <p>No enrollments on this page.</p>}
            </div>
            {(page > 0 || items.length === 30) && (
              <div className="pagination">
                <button
                  className="button"
                  disabled={!page}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <span>Page {page + 1}</span>
                <button
                  className="button"
                  disabled={items.length < 30}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </QueryState>
    </>
  );
}

function Announcements() {
  const { user } = useSession();
  const cache = useQueryClient();
  const announcementsKey = ["announcements", user?.id];
  const list = useQuery({
    queryKey: announcementsKey,
    enabled: Boolean(user?.id),
    queryFn: () => load("/notifications/announcements"),
  });
  const publish = useMutation({
    mutationFn: (text) =>
      api.post("/notifications/announcements", { message: text }),
    onSuccess: ({ data }) => {
      cache.invalidateQueries({ queryKey: announcementsKey });
      toast.success(
        `Announcement delivered to ${data.recipientCount} employees`,
      );
    },
    onError: (error) => toast.error(message(error)),
  });
  return (
    <article className="panel">
      <h2>Announcements</h2>
      <form
        className="editor-form"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          publish.mutate(new FormData(form).get("message"), {
            onSuccess: () => form.reset(),
          });
        }}
      >
        <label className="wide">
          Message to active employees
          <textarea name="message" rows="3" maxLength="250" required />
        </label>
        <button className="button primary" disabled={publish.isPending}>
          Publish announcement
        </button>
      </form>
      <QueryState query={list}>
        {(items) =>
          items.length ? (
            <ul>
              {items.map((item) => (
                <li key={item.id}>
                  <p>
                    {item.message} · {item.recipient_count} recipients
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p>No announcements yet.</p>
          )
        }
      </QueryState>
    </article>
  );
}
