import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  GraduationCap,
  Layers3,
  LogOut,
} from "lucide-react";
import { toast } from "sonner";
import { useSession } from "./context/Session";
import { Catalog, CourseDetail } from "./pages/Catalog";
import { message } from "./services/api";

const AccountForm = lazy(() =>
  import("./pages/auth/AccountForm").then((m) => ({ default: m.AccountForm })),
);
const Employee = lazy(() =>
  import("./pages/employee/Learning").then((m) => ({ default: m.Employee })),
);
const Learning = lazy(() =>
  import("./pages/employee/Learning").then((m) => ({ default: m.Learning })),
);
const Admin = lazy(() =>
  import("./pages/admin/Admin").then((m) => ({ default: m.Admin })),
);
const Profile = lazy(() =>
  import("./pages/employee/Profile").then((m) => ({ default: m.Profile })),
);
const Certificates = lazy(() =>
  import("./pages/employee/Extras").then((m) => ({ default: m.Certificates })),
);
const MyFiles = lazy(() =>
  import("./pages/employee/Extras").then((m) => ({ default: m.MyFiles })),
);
const Notifications = lazy(() =>
  import("./pages/employee/Extras").then((m) => ({
    default: m.Notifications,
  })),
);
const NotificationsConnection = lazy(() =>
  import("./pages/employee/Extras").then((m) => ({
    default: m.NotificationsConnection,
  })),
);
const UnreadLink = lazy(() =>
  import("./pages/employee/Extras").then((m) => ({ default: m.UnreadLink })),
);
const VerifyCertificate = lazy(() =>
  import("./pages/employee/Extras").then((m) => ({
    default: m.VerifyCertificate,
  })),
);

function Header() {
  const { user, signOut, loading } = useSession();
  const navigate = useNavigate();
  async function logout() {
    try {
      await signOut();
      navigate("/");
    } catch (error) {
      toast.error(message(error, "Could not sign out. Please try again."));
    }
  }
  return (
    <header className="topbar">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="shell nav">
        <Link className="brand" to="/">
          <span>
            <Layers3 size={23} />
          </span>{" "}
          SkillBridge
        </Link>
        <nav aria-label="Main navigation">
          <NavLink to="/courses">Catalog</NavLink>
          {user && (
            <Suspense
              fallback={<NavLink to="/notifications">Notifications</NavLink>}
            >
              <UnreadLink />
            </Suspense>
          )}
          {user && <NavLink to="/files">Files</NavLink>}
          {user && <NavLink to="/profile">Profile</NavLink>}
          {user && (
            <NavLink to={user.role === "ADMIN" ? "/admin" : "/employee"}>
              {user.role === "ADMIN" ? "Administration" : "My Enrollments"}
            </NavLink>
          )}
        </nav>
        {!loading &&
          (user ? (
            <button type="button" className="button" onClick={logout}>
              <LogOut size={16} /> Sign out
            </button>
          ) : (
            <Link className="button" to="/login">
              Sign in
            </Link>
          ))}
      </div>
    </header>
  );
}

function Landing() {
  return (
    <section className="hero">
      <div>
        <p className="eyebrow">Enterprise learning</p>
        <h1>
          Build skills.
          <br />
          Make progress.
        </h1>
        <p>
          Discover training, work through lessons at your pace, and keep your
          learning history in one place.
        </p>
        <div className="actions">
          <Link className="button primary" to="/courses">
            Explore courses <ArrowUpRight size={18} />
          </Link>
          <Link className="button" to="/register">
            Create account
          </Link>
        </div>
      </div>
      <div className="hero-side">
        <div className="hero-tile">
          <BookOpen size={30} />
          <h2>Find your next course</h2>
          <p>Search the catalog and filter by category or difficulty.</p>
        </div>
        <div className="hero-tile">
          <GraduationCap size={30} />
          <h2>Continue learning</h2>
          <p>View your enrollment and course progress from your workspace.</p>
        </div>
      </div>
    </section>
  );
}

function Protected({ role, children }) {
  const { loading, user } = useSession();
  const location = useLocation();
  if (loading)
    return (
      <p className="panel" role="status">
        Checking your session…
      </p>
    );
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  if (role && user.role !== role)
    return (
      <Navigate to={user.role === "ADMIN" ? "/admin" : "/employee"} replace />
    );
  return children;
}

export default function App() {
  const { user } = useSession();
  return (
    <BrowserRouter>
      <Header />
      {user && (
        <Suspense fallback={null}>
          <NotificationsConnection />
        </Suspense>
      )}
      <main id="main-content" className="shell main" tabIndex={-1}>
        <Suspense
          fallback={
            <p className="panel" role="status">
              Loading page…
            </p>
          }
        >
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<AccountForm key="login" />} />
            <Route
              path="/register"
              element={<AccountForm key="register" create />}
            />
            <Route path="/courses" element={<Catalog />} />
            <Route path="/courses/:id" element={<CourseDetail />} />
            <Route
              path="/employee"
              element={
                <Protected role="EMPLOYEE">
                  <Employee />
                </Protected>
              }
            />
            <Route
              path="/employee/learning/:id"
              element={
                <Protected role="EMPLOYEE">
                  <Learning />
                </Protected>
              }
            />
            <Route
              path="/employee/certificates"
              element={
                <Protected role="EMPLOYEE">
                  <Certificates />
                </Protected>
              }
            />
            <Route path="/verify/:id" element={<VerifyCertificate />} />
            <Route
              path="/notifications"
              element={
                <Protected>
                  <Notifications />
                </Protected>
              }
            />
            <Route
              path="/files"
              element={
                <Protected>
                  <MyFiles />
                </Protected>
              }
            />
            <Route
              path="/profile"
              element={
                <Protected>
                  <Profile />
                </Protected>
              }
            />
            <Route
              path="/admin/*"
              element={
                <Protected role="ADMIN">
                  <Admin />
                </Protected>
              }
            />
            <Route
              path="*"
              element={
                <section className="panel">
                  <h1>Page unavailable</h1>
                  <p>The page you requested could not be found.</p>
                  <Link className="button" to="/">
                    Go home
                  </Link>
                </section>
              }
            />
          </Routes>
        </Suspense>
      </main>
    </BrowserRouter>
  );
}
