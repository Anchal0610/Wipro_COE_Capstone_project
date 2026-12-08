import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useSession } from "../../context/Session";
import { api, message } from "../../services/api";

const credentials = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
const registration = credentials.extend({
  firstName: z.string().trim().min(1, "Enter your first name").max(60),
  lastName: z.string().trim().min(1, "Enter your last name").max(60),
  password: z.string().min(10, "Use at least 10 characters").max(72),
});

function resolveRedirect(from, role) {
  const fallback = role === "ADMIN" ? "/admin" : "/employee";
  if (
    typeof from !== "string" ||
    !from.startsWith("/") ||
    from.startsWith("//")
  ) {
    return fallback;
  }
  if (from.startsWith("/login") || from.startsWith("/register")) {
    return fallback;
  }
  if (role === "ADMIN" && from.startsWith("/employee")) return fallback;
  if (role !== "ADMIN" && from.startsWith("/admin")) return fallback;
  return from;
}

export function AccountForm({ create = false }) {
  const { signIn, signInWithGoogle, user } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const [googleClientId, setGoogleClientId] = useState("");
  const googleButtonRef = useRef(null);
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(create ? registration : credentials),
  });

  useEffect(() => {
    let active = true;
    api
      .get("/auth/google/config")
      .then(({ data }) => {
        if (active && data?.enabled && data?.clientId) {
          setGoogleClientId(data.clientId);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleButtonRef.current) return undefined;
    let active = true;
    const renderButton = () => {
      if (!active || !window.google?.accounts?.id || !googleButtonRef.current)
        return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setError("");
          try {
            const signedInUser = await signInWithGoogle(response.credential);
            navigate(resolveRedirect(location.state?.from, signedInUser.role), {
              replace: true,
            });
          } catch (failure) {
            setError(
              message(failure, "Google sign-in failed. Please try again."),
            );
          }
        },
      });
      googleButtonRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        width: 340,
        text: create ? "signup_with" : "signin_with",
      });
    };

    if (window.google?.accounts?.id) {
      renderButton();
      return () => {
        active = false;
      };
    }

    const existing = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existing) {
      existing.addEventListener("load", renderButton);
      return () => {
        active = false;
        existing.removeEventListener("load", renderButton);
      };
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = renderButton;
    document.head.appendChild(script);
    return () => {
      active = false;
    };
  }, [googleClientId, create, signInWithGoogle, navigate, location.state]);

  if (user) {
    return (
      <Navigate to={resolveRedirect(location.state?.from, user.role)} replace />
    );
  }

  const fields = [
    ...(create
      ? [
          ["firstName", "First name", "text", "given-name"],
          ["lastName", "Last name", "text", "family-name"],
        ]
      : []),
    ["email", "Work email", "email", "email"],
    [
      "password",
      "Password",
      "password",
      create ? "new-password" : "current-password",
    ],
  ];

  async function submit(values) {
    setError("");
    try {
      if (create) await api.post("/auth/register", values);
      const signedInUser = await signIn({
        email: values.email,
        password: values.password,
      });
      navigate(resolveRedirect(location.state?.from, signedInUser.role), {
        replace: true,
      });
    } catch (failure) {
      setError(
        message(
          failure,
          create
            ? "Could not create the account."
            : "Sign-in failed. Check your email and password.",
        ),
      );
    }
  }

  return (
    <section className="auth panel">
      <p className="eyebrow">SkillBridge account</p>
      <h1>{create ? "Create your account" : "Welcome back"}</h1>
      <p className="muted auth-subtitle">
        {create
          ? "Start learning, track progress step-by-step, and earn verified certificates."
          : "Sign in with your work email or Google — using the same email always opens the same profile."}
      </p>

      <form onSubmit={handleSubmit(submit)} noValidate>
        {fields.map(([name, label, type, autocomplete]) => (
          <label key={name}>
            {label}
            <input
              type={type}
              autoComplete={autocomplete}
              aria-invalid={Boolean(formState.errors[name])}
              {...register(name)}
            />
            {formState.errors[name] && (
              <span className="error" role="alert">
                {formState.errors[name].message}
              </span>
            )}
          </label>
        ))}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          className="button primary wide-btn"
          disabled={formState.isSubmitting}
        >
          {create ? "Create account" : "Sign in"} <ArrowRight size={16} />
        </button>
      </form>

      {googleClientId && (
        <div className="google-auth-box">
          <div className="auth-divider">
            <span>or continue with Google</span>
          </div>
          <div ref={googleButtonRef} className="google-btn-slot" />
        </div>
      )}
      <p className="auth-note">
        <ShieldCheck size={15} /> Unified identity: Google &amp; email login
        with the same address share one account.
      </p>
      <Link to={create ? "/login" : "/register"} state={location.state}>
        {create
          ? "Already have an account? Sign in"
          : "New here? Create an account"}
      </Link>
    </section>
  );
}
