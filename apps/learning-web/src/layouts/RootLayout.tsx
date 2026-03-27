import { Link, Outlet } from "react-router";

export function RootLayout() {
  return (
    <>
      <div className="header-shell">
        <header className="container header">
          <Link to="/" className="brand">
            HSKAcademy
          </Link>
          <nav className="nav">
            <Link to="/">Home</Link>
            <Link to="/courses">Courses</Link>
          </nav>
        </header>
      </div>
      <main className="container" style={{ padding: "1rem 0 2rem" }}>
        <Outlet />
      </main>
    </>
  );
}
