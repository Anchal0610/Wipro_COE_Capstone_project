import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Pusher from "pusher-js";
import { toast } from "sonner";
import { QueryState } from "../../components/common/QueryState";
import { useSession } from "../../context/Session";
import {
  api,
  currentAccessToken,
  message,
  saveDownload,
} from "../../services/api";
import { load } from "../Catalog";

export function NotificationsConnection() {
  const { user } = useSession();
  const cache = useQueryClient();
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    let pusher;
    const emitCount = (count) => {
      window.dispatchEvent(
        new CustomEvent("skillbridge:online-count", { detail: count }),
      );
    };
    api
      .get("/notifications/pusher/config")
      .then(({ data }) => {
        if (!active || !data?.enabled || !data?.key) return;
        pusher = new Pusher(data.key, {
          cluster: data.cluster || "mt1",
          channelAuthorization: {
            endpoint: "/api/notifications/pusher/auth",
            headersProvider: () => ({
              Authorization: `Bearer ${currentAccessToken()}`,
            }),
          },
        });
        const channel = pusher.subscribe(`private-user-${user.id}`);
        channel.bind("notification:new", (item) => {
          cache.invalidateQueries({ queryKey: ["notifications", user.id] });
          if (item?.message) toast.info(item.message);
        });
        const presence = pusher.subscribe("presence-online-users");
        presence.bind("pusher:subscription_succeeded", (members) => {
          emitCount(members?.count ?? 1);
        });
        presence.bind("pusher:member_added", () => {
          emitCount(presence.members?.count ?? 1);
        });
        presence.bind("pusher:member_removed", () => {
          emitCount(presence.members?.count ?? 1);
        });
      })
      .catch(() => {});
    return () => {
      active = false;
      emitCount(null);
      if (pusher) pusher.disconnect();
    };
  }, [user, cache]);
  return null;
}

export function OnlineUsersBadge() {
  const { user } = useSession();
  const [count, setCount] = useState(null);
  useEffect(() => {
    const handler = (event) => setCount(event.detail);
    window.addEventListener("skillbridge:online-count", handler);
    return () =>
      window.removeEventListener("skillbridge:online-count", handler);
  }, []);
  if (!user) return null;
  const display = typeof count === "number" && count > 0 ? count : 1;
  return (
    <span
      className="online-pill"
      title="Students & team members currently online via Pusher"
    >
      <span className="pulse-dot" aria-hidden="true" />
      <span>
        {display} {display === 1 ? "online" : "online"}
      </span>
    </span>
  );
}

export function UnreadLink() {
  const { user } = useSession();
  const query = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => load("/notifications"),
    refetchInterval: 300_000,
  });
  return (
    <Link to="/notifications">
      Notifications{query.data?.unread ? ` (${query.data.unread})` : ""}
    </Link>
  );
}

export function Notifications() {
  const { user } = useSession();
  const cache = useQueryClient();
  const notificationsKey = ["notifications", user?.id];
  const query = useQuery({
    queryKey: notificationsKey,
    enabled: Boolean(user?.id),
    queryFn: () => load("/notifications"),
  });
  const mark = useMutation({
    mutationFn: (id) =>
      api.patch(id ? `/notifications/${id}/read` : "/notifications/read-all"),
    onSuccess: () => cache.invalidateQueries({ queryKey: notificationsKey }),
    onError: (error) => toast.error(message(error)),
  });
  return (
    <section>
      <header className="section-heading">
        <h1>Notifications</h1>
      </header>
      <QueryState query={query}>
        {(data) => (
          <div className="panel">
            <div className="split">
              <h2>{data.unread} unread</h2>
              <button
                className="button"
                disabled={!data.unread || mark.isPending}
                onClick={() => mark.mutate(null)}
              >
                Mark all read
              </button>
            </div>
            {data.items.length ? (
              <ul>
                {data.items.map((item) => (
                  <li className="split" key={item.id}>
                    <span>
                      {item.message}{" "}
                      <small>
                        {new Date(item.created_at).toLocaleDateString()}
                      </small>
                    </span>
                    {!item.read_at && (
                      <button
                        className="button"
                        disabled={mark.isPending}
                        onClick={() => mark.mutate(item.id)}
                      >
                        Mark read
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No notifications yet.</p>
            )}
          </div>
        )}
      </QueryState>
    </section>
  );
}

export function Assessment({ courseId, enrollmentId, ready }) {
  const { user } = useSession();
  const [choices, setChoices] = useState({});
  const cache = useQueryClient();
  const definition = useQuery({
    queryKey: ["assessment", courseId],
    queryFn: () =>
      load(`/courses/${courseId}/assessment`).catch((error) => {
        if (error.response?.status === 404) return null;
        throw error;
      }),
  });
  const submit = useMutation({
    mutationFn: ({ id, answers }) =>
      api.post(`/enrollments/${enrollmentId}/assessments/${id}/submit`, {
        choices: answers,
      }),
    onSuccess: () => {
      cache.invalidateQueries({
        queryKey: ["progress", user?.id, enrollmentId],
      });
      cache.invalidateQueries({ queryKey: ["enrollments", user?.id] });
      cache.invalidateQueries({ queryKey: ["certificates", user?.id] });
    },
    onError: (error) => toast.error(message(error)),
  });
  if (definition.isSuccess && !definition.data) return null;
  return (
    <QueryState query={definition}>
      {(assessment) => (
        <article className="panel editor">
          <h2>{assessment.title}</h2>
          <p>{assessment.passPercent}% required to pass.</p>
          {!ready ? (
            <p>Complete all lessons before submitting the assessment.</p>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submit.mutate({
                  id: assessment.id,
                  answers: assessment.questions.map(
                    (_, index) => choices[index],
                  ),
                });
              }}
            >
              {assessment.questions.map((question, index) => (
                <fieldset key={index} className="question">
                  <legend>
                    {index + 1}. {question.prompt}
                  </legend>
                  {question.choices.map((choice, option) => (
                    <label key={option}>
                      <input
                        type="radio"
                        name={`q${index}`}
                        required
                        checked={choices[index] === option}
                        onChange={() =>
                          setChoices((previous) => ({
                            ...previous,
                            [index]: option,
                          }))
                        }
                      />{" "}
                      {choice}
                    </label>
                  ))}
                </fieldset>
              ))}
              <button className="button primary" disabled={submit.isPending}>
                Submit assessment
              </button>
              {submit.data && (
                <p role="status">
                  Score {submit.data.data.score}%.{" "}
                  {submit.data.data.passed ? "Passed." : "Try again."}
                </p>
              )}
            </form>
          )}
        </article>
      )}
    </QueryState>
  );
}

export function Certificates() {
  const { user } = useSession();
  const query = useQuery({
    queryKey: ["certificates", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => load("/certificates/me"),
  });
  async function download(id) {
    try {
      const { data } = await api.get(`/certificates/${id}/download`, {
        responseType: "blob",
      });
      saveDownload(data, `skillbridge-${id}.pdf`);
    } catch (error) {
      toast.error(message(error, "Could not download the certificate."));
    }
  }
  return (
    <section>
      <Link className="back" to="/employee">
        ← My learning
      </Link>
      <header className="section-heading">
        <h1>Certificates</h1>
      </header>
      <QueryState query={query}>
        {(items) =>
          items.length ? (
            <div className="card-grid">
              {items.map((item) => (
                <article className="panel course-card" key={item.id}>
                  <h2>{item.courseTitle}</h2>
                  <p>Issued {new Date(item.issuedAt).toLocaleDateString()}</p>
                  <button
                    className="button primary"
                    onClick={() => download(item.id)}
                  >
                    Download PDF
                  </button>
                  <Link to={`/verify/${item.id}`}>Verify certificate</Link>
                </article>
              ))}
            </div>
          ) : (
            <p className="panel">Complete a course to earn a certificate.</p>
          )
        }
      </QueryState>
    </section>
  );
}

export function VerifyCertificate() {
  const { id } = useParams();
  const query = useQuery({
    queryKey: ["verify", id],
    queryFn: () => load(`/certificates/verify/${id}`),
  });
  return (
    <section>
      <header className="section-heading">
        <h1>Certificate verification</h1>
      </header>
      <QueryState query={query}>
        {(item) => (
          <article className="panel">
            <p className="eyebrow">Verified certificate</p>
            <h2>{item.courseTitle}</h2>
            <p>
              Issued {new Date(item.issuedAt).toLocaleDateString()} · {item.id}
            </p>
          </article>
        )}
      </QueryState>
    </section>
  );
}

export function MyFiles() {
  const [items, setItems] = useState([]);
  const [key, setKey] = useState("");
  const upload = useMutation({
    mutationFn: (file) =>
      api.post("/storage/files", file, {
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-File-Name": file.name.replace(/[^a-zA-Z0-9_.-]/g, "_"),
        },
      }),
    onSuccess: ({ data }) => {
      setItems((prev) => [...prev, data]);
      toast.success("File uploaded");
    },
    onError: (error) => toast.error(message(error)),
  });
  async function download(id) {
    try {
      const { data: metadata } = await api.get(`/storage/files/${id}/metadata`);
      const { data } = await api.get(`/storage/files/${id}`, {
        responseType: "blob",
      });
      saveDownload(data, metadata.filename);
    } catch (error) {
      toast.error(message(error, "File not available."));
    }
  }
  return (
    <section>
      <header className="section-heading">
        <h1>Private files</h1>
        <p>
          Upload a PNG, JPEG, or PDF. Keep its file key for later downloads.
        </p>
      </header>
      <div className="panel">
        <label>
          Select file
          <input
            type="file"
            accept="image/png,image/jpeg,application/pdf"
            disabled={upload.isPending}
            onChange={(event) => {
              if (event.target.files[0]) upload.mutate(event.target.files[0]);
            }}
          />
        </label>
        {items.map((item) => (
          <p key={item.key}>
            {item.filename} · <code>{item.key}</code>{" "}
            <button className="button" onClick={() => download(item.key)}>
              Download
            </button>
          </p>
        ))}
        <form
          className="editor-form"
          onSubmit={(event) => {
            event.preventDefault();
            download(key.trim());
          }}
        >
          <label>
            File key
            <input
              value={key}
              onChange={(event) => setKey(event.target.value)}
              required
            />
          </label>
          <button className="button">Find and download</button>
        </form>
      </div>
    </section>
  );
}
