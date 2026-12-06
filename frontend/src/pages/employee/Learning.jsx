import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { api, message } from "../../services/api";
import { QueryState } from "../../components/common/QueryState";
import { load } from "../Catalog";
import { Assessment } from "./Extras";
import { useSession } from "../../context/Session";

export function Employee() {
  const { user } = useSession();
  const query = useQuery({
    queryKey: ["enrollments"],
    queryFn: () => load("/enrollments/me"),
  });
  return (
    <section>
      <header className="section-heading">
        <p className="eyebrow">Your workspace</p>
        <h1>Welcome, {user.firstName}</h1>
        <p>Pick up where you left off or find your next course.</p>
      </header>
      <QueryState query={query}>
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
                  {active.map((item) => (
                    <EnrollmentCard key={item.id} enrollment={item} />
                  ))}
                </div>
              ) : (
                <div className="panel">
                  <p>Your enrolled courses will appear here.</p>
                  <Link to="/courses" className="button primary">
                    Browse courses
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

function EnrollmentCard({ enrollment, featured = false }) {
  const course = useQuery({
    queryKey: ["course", String(enrollment.courseId)],
    queryFn: () => load(`/courses/${enrollment.courseId}`),
  });
  return (
    <article
      className={
        featured ? "panel course-card continue-card" : "panel course-card"
      }
    >
      {featured ? (
        <p className="eyebrow">Pick up where you left off</p>
      ) : (
        <GraduationCap size={24} />
      )}
      <h2>{course.data?.title || `Course #${enrollment.courseId}`}</h2>
      <progress
        max="100"
        value={enrollment.progress}
        aria-label="Course progress"
      />
      <p>{enrollment.progress}% complete</p>
      <Link
        className={featured ? "button primary" : "button"}
        to={`/employee/learning/${enrollment.id}`}
      >
        {featured ? "Continue learning" : "Open course"}
      </Link>
    </article>
  );
}

export function Learning() {
  const { id } = useParams();
  const cache = useQueryClient();
  const progress = useQuery({
    queryKey: ["progress", id],
    queryFn: () => load(`/enrollments/${id}/progress`),
  });
  const courseId = progress.data?.enrollment.courseId;
  const course = useQuery({
    queryKey: ["course", String(courseId)],
    enabled: Boolean(courseId),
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
      cache.setQueryData(["progress", id], data);
      cache.invalidateQueries({ queryKey: ["enrollments"] });
      toast.success("Progress saved");
    },
    onError: (error) => toast.error(message(error)),
  });
  return (
    <QueryState query={progress}>
      {(data) => (
        <section>
          <Link className="back" to="/employee">
            ← My learning
          </Link>
          <header className="section-heading">
            <p className="eyebrow">Course workspace</p>
            <h1>{course.data?.title || "Learning content"}</h1>
            <progress
              max="100"
              value={data.enrollment.progress}
              aria-label="Course progress"
            />
            <p>{data.enrollment.progress}% complete</p>
          </header>
          <QueryState query={modules}>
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
        </section>
      )}
    </QueryState>
  );
}
