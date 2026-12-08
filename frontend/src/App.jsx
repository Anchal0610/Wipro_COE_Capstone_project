import { lazy, Suspense, useEffect, useState } from "react";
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
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock3,
  FolderLock,
  GraduationCap,
  Home,
  Layers3,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useSession } from "./context/Session";
import { useTheme } from "./context/Theme";
import { Catalog, CourseDetail, load } from "./pages/Catalog";
import { CourseThumbnail } from "./components/courses/CourseThumbnail";
import { message } from "./services/api";
import heroImg1 from "./assets/14. Spring Boot Microservices.png";
import heroImg2 from "./assets/13. React Frontend Development.png";
import heroImg3 from "./assets/11. Docker for Developers.png";
import heroImg4 from "./assets/12. PostgreSQL Essentials.png";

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
const OnlineUsersBadge = lazy(() =>
  import("./pages/employee/Extras").then((m) => ({
    default: m.OnlineUsersBadge,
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

function Header({ sidebarOpen, onToggleSidebar }) {
  const { user, signOut, loading } = useSession();
  const { theme, toggleTheme } = useTheme();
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
        <div className="nav-brand-group">
          {user && (
            <button
              type="button"
              className="button icon-btn mobile-menu-btn"
              aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
              aria-expanded={sidebarOpen}
              onClick={onToggleSidebar}
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          )}
          <Link className="brand" to="/">
            <span>
              <Layers3 size={22} />
            </span>{" "}
            SkillBridge
          </Link>
        </div>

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

        <div className="nav-actions">
          {user && (
            <Suspense fallback={null}>
              <OnlineUsersBadge />
            </Suspense>
          )}
          <button
            type="button"
            className="button icon-btn"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          {!loading &&
            (user ? (
              <button type="button" className="button" onClick={logout}>
                <LogOut size={16} /> Sign out
              </button>
            ) : (
              <Link className="button primary" to="/login">
                Sign in
              </Link>
            ))}
        </div>
      </div>
    </header>
  );
}

function Sidebar({ open, onClose }) {
  const { user } = useSession();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  useEffect(() => {
    onClose();
  }, [location.pathname, onClose]);

  if (!user) return null;
  const isAdmin = user.role === "ADMIN";

  return (
    <>
      {open && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={open ? "sidebar open" : "sidebar"}
        aria-label="Workspace sidebar"
      >
        <div className="sidebar-user">
          <div className="sidebar-avatar" aria-hidden="true">
            {(user.firstName?.[0] || "S").toUpperCase()}
          </div>
          <div className="sidebar-user-meta">
            <strong>{user.name || `${user.firstName} ${user.lastName}`}</strong>
            <span className="tag">{user.role.toLowerCase()}</span>
          </div>
        </div>

        <div className="sidebar-group">
          <p className="sidebar-label">Discover</p>
          <NavLink className="sidebar-link" to="/" end>
            <Home size={16} /> Home
          </NavLink>
          <NavLink className="sidebar-link" to="/courses">
            <BookOpen size={16} /> Course Catalog
          </NavLink>
        </div>

        {isAdmin ? (
          <div className="sidebar-group">
            <p className="sidebar-label">Administration</p>
            <NavLink className="sidebar-link" to="/admin" end>
              <LayoutDashboard size={16} /> Courses &amp; Analytics
            </NavLink>
            <NavLink className="sidebar-link" to="/admin/users">
              <Users size={16} /> Manage Users
            </NavLink>
            <NavLink className="sidebar-link" to="/admin/categories">
              <Layers3 size={16} /> Categories
            </NavLink>
            <NavLink className="sidebar-link" to="/admin/enrollments">
              <GraduationCap size={16} /> Enrollments
            </NavLink>
            <NavLink className="sidebar-link" to="/admin/announcements">
              <Bell size={16} /> Announcements
            </NavLink>
          </div>
        ) : (
          <div className="sidebar-group">
            <p className="sidebar-label">My Learning</p>
            <NavLink className="sidebar-link" to="/employee" end>
              <GraduationCap size={16} /> My Enrollments
            </NavLink>
            <NavLink className="sidebar-link" to="/employee/certificates">
              <Award size={16} /> Certificates
            </NavLink>
            <NavLink className="sidebar-link" to="/notifications">
              <Bell size={16} /> Notifications
            </NavLink>
            <NavLink className="sidebar-link" to="/files">
              <FolderLock size={16} /> Private Files
            </NavLink>
          </div>
        )}

        <div className="sidebar-group">
          <p className="sidebar-label">Account</p>
          <NavLink className="sidebar-link" to="/profile">
            <UserCheck size={16} /> Profile &amp; Security
          </NavLink>
          <button
            type="button"
            className="sidebar-link sidebar-btn"
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
        </div>
      </aside>
    </>
  );
}

function Landing() {
  const { user } = useSession();
  const featured = useQuery({
    queryKey: ["landing-featured"],
    staleTime: 60_000,
    queryFn: () => load("/courses", { size: 6, sort: "newest" }),
  });

  return (
    <div className="landing-stack">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <Sparkles size={13} /> Enterprise Learning Platform
          </p>
          <h1>
            Build skills.
            <br />
            Make progress.
          </h1>
          <p className="hero-lead">
            SkillBridge is a structured enterprise upskilling workspace. Browse
            curated engineering &amp; leadership tracks, complete progressive
            step-by-step lessons, take assessments, and earn verified PDF
            certificates.
          </p>
          <div className="actions">
            <Link className="button primary" to="/courses">
              Explore courses <ArrowUpRight size={18} />
            </Link>
            {user ? (
              <Link
                className="button"
                to={user.role === "ADMIN" ? "/admin" : "/employee"}
              >
                Open workspace
              </Link>
            ) : (
              <Link className="button" to="/register">
                Create free account
              </Link>
            )}
          </div>
          <div className="hero-highlights">
            <span>
              <CheckCircle2 size={15} /> Progressive step-by-step modules
            </span>
            <span>
              <CheckCircle2 size={15} /> Verified PDF certificates
            </span>
            <span>
              <CheckCircle2 size={15} /> Real-time Pusher updates
            </span>
          </div>
        </div>

        <div className="hero-showcase" aria-hidden="true">
          <div className="showcase-card">
            <img src={heroImg1} alt="" />
            <span>Spring Boot Microservices</span>
          </div>
          <div className="showcase-card">
            <img src={heroImg2} alt="" />
            <span>React Frontend</span>
          </div>
          <div className="showcase-card">
            <img src={heroImg3} alt="" />
            <span>Docker for Developers</span>
          </div>
          <div className="showcase-card">
            <img src={heroImg4} alt="" />
            <span>PostgreSQL Essentials</span>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="split">
          <div>
            <p className="eyebrow">How it works</p>
            <h2>A clear 3-step learning journey</h2>
          </div>
          <Link className="button" to="/courses">
            Browse full catalog <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="steps-grid">
          <article className="panel step-card">
            <span className="step-num">01</span>
            <h3>Discover &amp; Enroll</h3>
            <p className="muted">
              Search by keyword, category, difficulty, or rating. Enroll in one
              click and track prerequisites automatically.
            </p>
          </article>
          <article className="panel step-card">
            <span className="step-num">02</span>
            <h3>Learn in Progressive Steps</h3>
            <p className="muted">
              Move through structured modules and lessons at your own pace. Your
              completion progress is saved per lesson.
            </p>
          </article>
          <article className="panel step-card">
            <span className="step-num">03</span>
            <h3>Assess, Share &amp; Certify</h3>
            <p className="muted">
              Pass the course assessment to unlock a downloadable, verifiable
              PDF certificate and share reviews with your team.
            </p>
          </article>
        </div>
      </section>

      <section className="landing-section">
        <div className="split">
          <div>
            <p className="eyebrow">Featured catalog</p>
            <h2>Popular courses ready to enroll</h2>
          </div>
          <Link className="button" to="/courses">
            View all courses <ArrowUpRight size={16} />
          </Link>
        </div>
        {featured.data?.content?.length ? (
          <div className="card-grid">
            {featured.data.content.map((course, index) => (
              <article className="course-card panel" key={course.id}>
                <CourseThumbnail src={course.thumbnailUrl} eager={index < 3} />
                <span className="tag">{course.difficulty.toLowerCase()}</span>
                <h3>
                  <Link to={`/courses/${course.id}`}>{course.title}</Link>
                </h3>
                <p>{course.shortDescription}</p>
                <footer>
                  <div className="course-card-meta">
                    <span>
                      <Clock3 size={15} /> {course.duration} min
                    </span>
                    {course.reviewCount > 0 && (
                      <span className="course-rating">
                        ★ {course.rating.toFixed(1)} ({course.reviewCount})
                      </span>
                    )}
                  </div>
                  <Link
                    className="button sm primary"
                    to={`/courses/${course.id}`}
                  >
                    Enroll <ArrowUpRight size={15} />
                  </Link>
                </footer>
              </article>
            ))}
          </div>
        ) : (
          <div className="panel empty-panel">
            <p>
              Explore the course catalog to view available training programs.
            </p>
            <Link className="button primary" to="/courses">
              Open Catalog
            </Link>
          </div>
        )}
      </section>

      <section className="landing-section">
        <div className="feature-grid">
          <div className="panel feature-tile">
            <ShieldCheck size={24} />
            <h3>Unified Google &amp; Email Sign-In</h3>
            <p className="muted">
              Sign in with your work email or Google account — matching emails
              open the exact same workspace and learning history.
            </p>
          </div>
          <div className="panel feature-tile">
            <Bell size={24} />
            <h3>Live Pusher Presence &amp; Alerts</h3>
            <p className="muted">
              See how many learners are online right now and receive instant
              real-time enrollment, certificate, and announcement alerts.
            </p>
          </div>
          <div className="panel feature-tile">
            <Award size={24} />
            <h3>Verifiable Certificates &amp; Storage</h3>
            <p className="muted">
              Download PDF certificates and store profile media securely via
              ImageKit CDN with shareable verification links.
            </p>
          </div>
        </div>
      </section>
    </div>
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

function MobileBottomNav() {
  const { user } = useSession();
  const isAdmin = user?.role === "ADMIN";
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      <NavLink className="mobile-bottom-link" to="/" end>
        <Home size={19} />
        <span>Home</span>
      </NavLink>
      <NavLink className="mobile-bottom-link" to="/courses">
        <BookOpen size={19} />
        <span>Catalog</span>
      </NavLink>
      {user ? (
        <>
          <NavLink
            className="mobile-bottom-link"
            to={isAdmin ? "/admin" : "/employee"}
          >
            {isAdmin ? (
              <LayoutDashboard size={19} />
            ) : (
              <GraduationCap size={19} />
            )}
            <span>{isAdmin ? "Admin" : "Learning"}</span>
          </NavLink>
          <NavLink className="mobile-bottom-link" to="/notifications">
            <Bell size={19} />
            <span>Alerts</span>
          </NavLink>
          <NavLink className="mobile-bottom-link" to="/profile">
            <User size={19} />
            <span>Profile</span>
          </NavLink>
        </>
      ) : (
        <NavLink className="mobile-bottom-link" to="/login">
          <User size={19} />
          <span>Sign in</span>
        </NavLink>
      )}
    </nav>
  );
}

export default function App() {
  const { user } = useSession();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <BrowserRouter>
      <Header
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
      />
      {user && (
        <Suspense fallback={null}>
          <NotificationsConnection />
        </Suspense>
      )}
      <div className={user ? "shell app-layout" : "shell"}>
        {user && (
          <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        )}
        <main id="main-content" className="main content-area" tabIndex={-1}>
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
      </div>
      <MobileBottomNav />
    </BrowserRouter>
  );
}
