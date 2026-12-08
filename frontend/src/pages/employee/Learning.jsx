import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Share2,
} from "lucide-react";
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
  const [selectedLessonId, setSelectedLessonId] = useState(null);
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

  const flatLessons = useMemo(() => {
    const list = [];
    for (const mod of modules.data || []) {
      for (const lesson of mod.lessons || []) {
        list.push({ ...lesson, moduleTitle: mod.title });
      }
    }
    return list;
  }, [modules.data]);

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

  async function shareCourse() {
    if (!courseId) return;
    const shareUrl = `${window.location.origin}/courses/${courseId}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: course.data?.title || "SkillBridge Course",
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Course link copied to clipboard");
      }
    } catch {
      // User cancelled share sheet.
    }
  }

  return (
    <section>
      <Link className="back" to="/employee">
        ← My learning
      </Link>
      <QueryState
        query={progress}
        errorTitle="Could not load learning workspace"
      >
        {(data) => {
          const completedSet = new Set(data.completedLessons);
          const defaultLesson =
            flatLessons.find((l) => !completedSet.has(l.id)) || flatLessons[0];
          const activeIndex = flatLessons.findIndex(
            (l) => l.id === (selectedLessonId ?? defaultLesson?.id),
          );
          const activeLesson =
            activeIndex >= 0 ? flatLessons[activeIndex] : null;
          const prevLesson =
            activeIndex > 0 ? flatLessons[activeIndex - 1] : null;
          const nextLesson =
            activeIndex >= 0 && activeIndex < flatLessons.length - 1
              ? flatLessons[activeIndex + 1]
              : null;

          return (
            <>
              <header className="section-heading panel learning-header">
                <div className="split">
                  <div>
                    <p className="eyebrow">Progressive course workspace</p>
                    <h1>
                      {course.data?.title ||
                        (course.isPending
                          ? "Loading course…"
                          : "Learning content")}
                    </h1>
                  </div>
                  <div className="actions">
                    {courseId && (
                      <button
                        type="button"
                        className="button sm"
                        onClick={shareCourse}
                      >
                        <Share2 size={15} /> Share course
                      </button>
                    )}
                    {courseId && (
                      <Link className="button sm" to={`/courses/${courseId}`}>
                        Course details
                      </Link>
                    )}
                  </div>
                </div>
                <div className="progress-row">
                  <progress
                    max="100"
                    value={data.enrollment.progress}
                    aria-label="Course progress"
                  />
                  <span className="tag">
                    {data.enrollment.progress}% complete (
                    {data.completedLessons.length}/{flatLessons.length || 0}{" "}
                    steps)
                  </span>
                </div>
              </header>

              <QueryState
                query={modules}
                errorTitle="Could not load course lessons"
              >
                {(items) =>
                  items.length ? (
                    <div className="learning-layout">
                      <aside
                        className="panel step-sidebar"
                        aria-label="Course steps"
                      >
                        <h2>Course steps</h2>
                        {items.map((module, mIdx) => (
                          <div className="step-module-group" key={module.id}>
                            <p className="step-module-title">
                              Module {mIdx + 1}: {module.title}
                            </p>
                            <div className="step-list">
                              {module.lessons.map((lesson) => {
                                const done = completedSet.has(lesson.id);
                                const isCurrent =
                                  activeLesson?.id === lesson.id;
                                return (
                                  <button
                                    key={lesson.id}
                                    type="button"
                                    className={
                                      isCurrent
                                        ? "step-item active"
                                        : "step-item"
                                    }
                                    onClick={() =>
                                      setSelectedLessonId(lesson.id)
                                    }
                                  >
                                    {done ? (
                                      <CheckCircle2
                                        size={16}
                                        className="step-done-icon"
                                        aria-label="Completed"
                                      />
                                    ) : (
                                      <Circle size={16} aria-hidden="true" />
                                    )}
                                    <span>{lesson.title}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </aside>

                      {activeLesson && (
                        <article className="panel step-stage">
                          <div className="split">
                            <p className="eyebrow">
                              Step {activeIndex + 1} of {flatLessons.length} ·{" "}
                              {activeLesson.moduleTitle}
                            </p>
                            {completedSet.has(activeLesson.id) && (
                              <span className="tag">
                                <Check size={13} /> Completed
                              </span>
                            )}
                          </div>
                          <h2>Lesson: {activeLesson.title}</h2>
                          <p className="lesson-text">{activeLesson.content}</p>
                          <div className="step-nav">
                            <div className="actions">
                              <button
                                type="button"
                                className="button"
                                disabled={!prevLesson}
                                onClick={() =>
                                  prevLesson &&
                                  setSelectedLessonId(prevLesson.id)
                                }
                              >
                                <ArrowLeft size={15} /> Previous
                              </button>
                              <button
                                type="button"
                                className="button primary"
                                onClick={() =>
                                  complete.mutate(activeLesson.id, {
                                    onSuccess: () => {
                                      if (nextLesson)
                                        setSelectedLessonId(nextLesson.id);
                                    },
                                  })
                                }
                                disabled={
                                  complete.isPending ||
                                  completedSet.has(activeLesson.id)
                                }
                              >
                                {completedSet.has(activeLesson.id)
                                  ? "Completed"
                                  : "Mark complete"}
                              </button>
                            </div>
                            <button
                              type="button"
                              className="button"
                              disabled={!nextLesson}
                              onClick={() =>
                                nextLesson && setSelectedLessonId(nextLesson.id)
                              }
                            >
                              Next <ArrowRight size={15} />
                            </button>
                          </div>
                        </article>
                      )}
                    </div>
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
                <div className="panel split">
                  <div>
                    <h3>Course completed!</h3>
                    <p className="muted">
                      Your verified PDF certificate is ready to download and
                      share.
                    </p>
                  </div>
                  <Link className="button primary" to="/employee/certificates">
                    View certificates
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
