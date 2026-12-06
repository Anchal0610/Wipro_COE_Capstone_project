import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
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
  const { signIn, user } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(create ? registration : credentials),
  });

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
        <button className="button primary" disabled={formState.isSubmitting}>
          {create ? "Create account" : "Sign in"} <ArrowRight size={16} />
        </button>
      </form>
      <Link to={create ? "/login" : "/register"} state={location.state}>
        {create
          ? "Already have an account? Sign in"
          : "New here? Create an account"}
      </Link>
    </section>
  );
}
