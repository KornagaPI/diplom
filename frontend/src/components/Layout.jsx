import { NavLink, Outlet, useNavigate } from "react-router-dom";

const navigationItems = [
  { to: "/surveys", label: "Опросы" },
  { to: "/surveys/new", label: "Новый опрос" },
];

export default function Layout() {
  const navigate = useNavigate();

  const logout = () => {
    localStorage.removeItem("access_token");
    navigate("/login", { replace: true });
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="sidebar-brand">
            <p className="eyebrow sidebar-eyebrow">Админ-панель</p>
            <h1>Управление опросами</h1>
            <p className="muted">
              Создавайте анкеты, копируйте deep-link, смотрите статистику и выгружайте
              результаты.
            </p>
          </div>

          <nav className="nav nav-fixed" aria-label="Основная навигация">
            {navigationItems.map((item) => (
              <NavLink key={item.to} to={item.to}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <button type="button" className="ghost-button sidebar-logout" onClick={logout}>
            Выйти
          </button>
        </div>
      </aside>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
