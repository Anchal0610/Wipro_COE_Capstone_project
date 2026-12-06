import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { api, message } from "../../services/api";
import { QueryState } from "../../components/common/QueryState";
import { CourseThumbnail } from "../../components/courses/CourseThumbnail";
import { load } from "../Catalog";
import { Assessment } from "./Extras";
import { useSession } from "../../context/Session";

const COURSE_STALE_MS = 60_000;

function EnrollmentsSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <div className="stat-grid">
        {Array.from({ length: 3 }, (_, i) => (
          <div className="panel stat" key={i}>
            <div className="skeleton skeleton-line short" />
            <div className="skeleton skeleton-title" />
          </div>
        ))}
      </div>
      <div className="card-grid">
        {Array.from({ length: 3 }, (_, i) => (
          <div className="panel course-card" key={i}>
            <div className="skeleton skeleton-thumb" />
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-line" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading your enrollments…</span>
    </div>
  );
}

export function Employee() {
  const { user } = useSession();
  const query = useQuery({
    queryKey: ["enrollments", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => load("/enrollments/me"),
  });
  return (
    <section>
      <header className="section-heading">
        <p className="eyebrow">Your workspace</p>
        <h1>Welcome, {user.firstName}</h1>
        <p>Pick up where you left off or find your next course.</p>
      </header>
      <QueryState
        query={query}
        loading={<EnrollmentsSkeleton />}
        errorTitle="Could not load your enrollments"
      >
        {(all) => {
          const active = all.filter((item) => item.status !== "CANCELLED");
          const continuing =
            active.find((item) => item.status === "IN_PROGRESS") ??
            active.find((item) => item.status === "ENROLLED");
          return (
            <>
              {continuing && (
                <EnrollmentCard enrollment={continuing} featured />
              )}
              <div className="stat-grid">
                <div className="panel stat">
                  <span>My courses</span>
                  <strong>{active.length}</strong>
                </div>
                <div className="panel stat">
                  <span>Completed</span>
                  <strong>
                    {
                      active.filter((item) => item.status === "COMPLETED")
                        .length
                    }
                  </strong>
                </div>
                <div className="panel stat">
                  <span>In progress</span>
                  <strong>
                    {
                      active.filter((item) => item.status === "IN_PROGRESS")
                        .length
                    }
                  </strong>
                </div>
              </div>
              <div className="split">
                <h2>My Enrollments</h2>
                <div className="actions">
                  <Link to="/employee/certificates">Certificates</Link>
                  <Link to="/courses">Browse catalog</Link>
                </div>
              </div>
              {active.length ? (
                <div className="card-grid">
                  {active.map((item, index) => (
                    <EnrollmentCard
                      key={item.id}
                      enrollment={item}
                      index={index}
                    />
                  ))}
                </div>
              ) : (
                <div className="panel empty-panel">
                  <p>Your enrolled courses will appear here.</p>
                  <Link className="button primary" to="/courses">
                    Browse catalog
                  </Link>
                </div>
              )}
            </>
          );
        }}
      </QueryState>
    </section>
  );
}

function EnrollmentCard({ enrollment, index, featured = false }) {
  const course = useQuery({
    queryKey: ["course", String(enrollment.courseId)],
    staleTime: COURSE_STALE_MS,
    queryFn: () => load(`/courses/${enrollment.courseId}`),
  });

  const actionLabel =
    enrollment.status === "COMPLETED"
      ? "Review course"
      : enrollment.progress > 0
        ? "Continue learning"
        : "Start learning";

  return (
    <article
      className={
        featured ? "panel course-card continue-card" : "panel course-card"
      }
    >
      {featured && <p className="eyebrow">Pick up where you left off</p>}
      <CourseThumbnail
        src={course.data?.thumbnailUrl}
        eager={featured || index < 4}
      />
      <span className="tag">
        {enrollment.status.toLowerCase().replace("_", " ")}
      </span>
      <h2>
        {course.isPending ? (
          <span className="muted">Loading course…</span>
        ) : (
          course.data?.title || `Course #${enrollment.courseId}`
        )}
      </h2>
      {course.isError && (
        <p className="muted">
          Course details are not listed in the public catalog.
        </p>
      )}
      <progress
        max="100"
        value={enrollment.progress}
        aria-label="Course progress"
      />
      <p>{enrollment.progress}% complete</p>
      <footer>
        <span>{enrollment.progress}%</span>
        <Link
          className="button primary"
          to={`/employee/learning/${enrollment.id}`}
        >
          {featured ? "Resume course" : actionLabel}
        </Link>
      </footer>
    </article>
  );
}

export function Learning() {
  const { id } = useParams();
  const { user } = useSession();
  const cache = useQueryClient();
  const progressKey = ["progress", user?.id, id];
  const enrollmentsKey = ["enrollments", user?.id];

  const progress = useQuery({
    queryKey: progressKey,
    enabled: Boolean(user?.id),
    queryFn: () => load(`/enrollments/${id}/progress`),
  });
  const courseId = progress.data?.enrollment.courseId;
  const course = useQuery({
    queryKey: ["course", String(courseId)],
    enabled: Boolean(courseId),
    staleTime: COURSE_STALE_MS,
    queryFn: () => load(`/courses/${courseId}`),
  });
  const modules = useQuery({
    queryKey: ["modules", courseId],
    enabled: Boolean(courseId),
    queryFn: () => load(`/courses/${courseId}/modules`),
  });
  const complete = useMutation({
    mutationFn: (lesson) =>
      api.post(`/enrollments/${id}/lessons/${lesson}/complete`),
    onSuccess: ({ data }) => {
      cache.setQueryData(progressKey, data);
      cache.invalidateQueries({ queryKey: enrollmentsKey });
      toast.success("Progress saved");
    },
    onError: (error) => toast.error(message(error)),
  });
  return (
    <section>
      <Link className="back" to="/employee">
        ← My learning
      </Link>
      <QueryState
        query={progress}
        errorTitle="Could not load learning workspace"
      >
        {(data) => (
          <>
            <header className="section-heading">
              <p className="eyebrow">Course workspace</p>
              <h1>
                {course.data?.title ||
                  (course.isPending ? "Loading course…" : "Learning content")}
              </h1>
              <progress
                max="100"
                value={data.enrollment.progress}
                aria-label="Course progress"
              />
              <p>{data.enrollment.progress}% complete</p>
            </header>
            <QueryState
              query={modules}
              errorTitle="Could not load course lessons"
            >
              {(items) =>
                items.length ? (
                  items.map((module) => (
                    <article className="panel module" key={module.id}>
                      <h2>{module.title}</h2>
                      {module.lessons.map((lesson) => (
                        <details key={lesson.id}>
                          <summary>
                            {lesson.title}{" "}
                            {data.completedLessons.includes(lesson.id) && (
                              <Check size={16} aria-label="Completed" />
                            )}
                          </summary>
                          <p className="lesson-text">{lesson.content}</p>
                          <button
                            type="button"
                            className="button"
                            onClick={() => complete.mutate(lesson.id)}
                            disabled={
                              complete.isPending ||
                              data.completedLessons.includes(lesson.id)
                            }
                          >
                            {data.completedLessons.includes(lesson.id)
                              ? "Completed"
                              : "Mark complete"}
                          </button>
                        </details>
                      ))}
                    </article>
                  ))
                ) : (
                  <p className="panel">
                    The instructor hasn’t added lessons yet.
                  </p>
                )
              }
            </QueryState>
            <Assessment
              courseId={courseId}
              enrollmentId={id}
              ready={data.enrollment.progress === 100}
            />
            {data.enrollment.status === "COMPLETED" && (
              <Link className="button primary" to="/employee/certificates">
                View certificates
              </Link>
            )}
          </>
        )}
      </QueryState>
    </section>
  );
}
