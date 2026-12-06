import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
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
import { AccountForm } from "./pages/auth/AccountForm";
import { Catalog, CourseDetail } from "./pages/Catalog";
import { Employee, Learning } from "./pages/employee/Learning";
import { Admin } from "./pages/admin/Admin";
import { Profile } from "./pages/employee/Profile";
import {
  Certificates,
  MyFiles,
  Notifications,
  NotificationsConnection,
  UnreadLink,
  VerifyCertificate,
} from "./pages/employee/Extras";
import { message } from "./services/api";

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
      <div className="shell nav">
        <Link className="brand" to="/">
          <span>
            <Layers3 size={23} />
          </span>{" "}
          SkillBridge
        </Link>
        <nav aria-label="Main navigation">
          <NavLink to="/courses">Catalog</NavLink>
          {user && <UnreadLink />}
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
            <button className="button" onClick={logout}>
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
  if (loading) return <p role="status">Checking your session…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role)
    return (
      <Navigate to={user.role === "ADMIN" ? "/admin" : "/employee"} replace />
    );
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Header />
      <NotificationsConnection />
      <main className="shell main">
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
                <Link to="/">Go home</Link>
              </section>
            }
          />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
