import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { QueryState } from "../../components/common/QueryState";
import { useSession } from "../../context/Session";
import { api, message } from "../../services/api";
import { load } from "../Catalog";

export function Profile() {
  const { user: sessionUser } = useSession();
  const client = useQueryClient();
  const profileKey = ["profile", sessionUser?.id];
  const query = useQuery({
    queryKey: profileKey,
    enabled: Boolean(sessionUser?.id),
    queryFn: () => load("/auth/me"),
  });
  const [photo, setPhoto] = useState("");
  const imageKey = query.data?.profileImageKey;
  useEffect(() => {
    let active = true;
    let url;
    if (imageKey)
      api
        .get(`/storage/files/${imageKey}/metadata`)
        .then(async ({ data: meta }) => {
          if (!active) return;
          if (meta?.url) {
            setPhoto(`${meta.url}?tr=w-256,h-256,c-at_max`);
            return;
          }
          const { data } = await api.get(`/storage/files/${imageKey}`, {
            responseType: "blob",
          });
          if (active) {
            url = URL.createObjectURL(data);
            setPhoto(url);
          }
        })
        .catch(() => {
          if (active) setPhoto("");
        });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [imageKey]);
  const picture = useMutation({
    mutationFn: async (file) => {
      const { data } = await api.post("/storage/files", file, {
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-File-Name": "profile-image",
        },
      });
      return api.put("/auth/profile/image", { key: data.key });
    },
    onSuccess: ({ data }) => client.setQueryData(profileKey, data),
    onError: (error) => toast.error(message(error)),
  });
  const update = useMutation({
    mutationFn: (input) => api.put("/auth/profile", input),
    onSuccess: ({ data }) => {
      client.setQueryData(profileKey, data);
      toast.success("Profile updated");
    },
    onError: (error) => toast.error(message(error)),
  });
  const password = useMutation({
    mutationFn: (input) => api.put("/auth/password", input),
    onSuccess: () =>
      toast.success(
        "Password updated. Sign in again when your current session expires.",
      ),
    onError: (error) => toast.error(message(error)),
  });
  return (
    <section>
      <header className="section-heading">
        <h1>Your profile</h1>
      </header>
      <QueryState query={query}>
        {(user) => (
          <div className="panel">
            <h2>Account details</h2>
            <p>{user.email}</p>
            {photo && (
              <img
                src={photo}
                alt="Your profile"
                width="72"
                height="72"
                className="profile-photo"
              />
            )}
            <label>
              Profile image
              <input
                type="file"
                accept="image/png,image/jpeg"
                disabled={picture.isPending}
                onChange={(event) => {
                  if (event.target.files[0])
                    picture.mutate(event.target.files[0]);
                }}
              />
            </label>
            <form
              className="editor-form"
              onSubmit={(event) => {
                event.preventDefault();
                update.mutate(
                  Object.fromEntries(new FormData(event.currentTarget)),
                );
              }}
            >
              <label>
                First name
                <input
                  name="firstName"
                  required
                  maxLength="60"
                  defaultValue={user.firstName}
                />
              </label>
              <label>
                Last name
                <input
                  name="lastName"
                  required
                  maxLength="60"
                  defaultValue={user.lastName}
                />
              </label>
              <label>
                Department
                <input
                  name="department"
                  maxLength="100"
                  defaultValue={user.department || ""}
                />
              </label>
              <label>
                Designation
                <input
                  name="designation"
                  maxLength="100"
                  defaultValue={user.designation || ""}
                />
              </label>
              <label className="wide">
                Bio
                <textarea
                  name="bio"
                  maxLength="1000"
                  rows="4"
                  defaultValue={user.bio || ""}
                />
              </label>
              <button disabled={update.isPending} className="button primary">
                Save profile
              </button>
            </form>
          </div>
        )}
      </QueryState>
      <article className="panel editor">
        <h2>Change password</h2>
        <form
          className="editor-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            password.mutate(Object.fromEntries(new FormData(form)), {
              onSuccess: () => form.reset(),
            });
          }}
        >
          <label>
            Current password
            <input
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <label>
            New password
            <input
              name="newPassword"
              type="password"
              required
              minLength="10"
              maxLength="72"
              autoComplete="new-password"
            />
          </label>
          <button disabled={password.isPending} className="button">
            Update password
          </button>
        </form>
      </article>
    </section>
  );
}
