import axios from "axios";

export const api = axios.create({ baseURL: "/api", timeout: 10_000 });
let accessToken;
let refreshing;

export function setAccessToken(token) {
  accessToken = token;
}

api.interceptors.request.use((config) => {
  if (accessToken && !config.url.startsWith("/auth/refresh")) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

export const refreshSession = () => {
  refreshing ??= api
    .post("/auth/refresh", null, { headers: { "X-SkillBridge-Session": "1" } })
    .then(({ data }) => {
      setAccessToken(data.accessToken);
      return data;
    })
    .finally(() => {
      refreshing = undefined;
    });
  return refreshing;
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    if (
      error.response?.status !== 401 ||
      !request ||
      request.retried ||
      request.url.startsWith("/auth/")
    )
      throw error;
    request.retried = true;
    try {
      await refreshSession();
    } catch {
      setAccessToken(undefined);
      window.dispatchEvent(new Event("skillbridge:session-expired"));
      throw error;
    }
    return api(request);
  },
);

export function message(
  error,
  fallback = "The request could not be completed.",
) {
  return (
    error.response?.data?.detail || error.response?.data?.message || fallback
  );
}

export function currentAccessToken() {
  return accessToken;
}

export function saveDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
