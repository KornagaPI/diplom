import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import client from "../api/client";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: "admin", password: "admin12345" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const { data } = await client.post("/auth/login", form);
      localStorage.setItem("access_token", data.access_token);
      const redirectTo = location.state?.from?.pathname || "/surveys";
      navigate(redirectTo, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Не удалось войти");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <p className="eyebrow">Доступ администратора</p>
        <h1>Вход в систему опросов</h1>
        <p className="muted">
          Используйте учётные данные администратора из файла <code>.env</code>.
        </p>

        <label>
          Логин
          <input
            value={form.username}
            onChange={(event) => setForm({ ...form, username: event.target.value })}
            autoComplete="username"
          />
        </label>

        <label>
          Пароль
          <input
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            autoComplete="current-password"
          />
        </label>

        {error ? <div className="error-banner">{error}</div> : null}

        <button type="submit" className="primary-button" disabled={loading}>
          {loading ? "Входим..." : "Войти"}
        </button>
      </form>
    </div>
  );
}
