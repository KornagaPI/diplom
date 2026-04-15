import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";

export default function SurveysPage() {
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSurveys = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await client.get("/surveys");
      setSurveys(data);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Не удалось загрузить опросы");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSurveys();
  }, []);

  const removeSurvey = async (surveyId) => {
    if (!window.confirm("Удалить опрос?")) {
      return;
    }

    await client.delete(`/surveys/${surveyId}`);
    await loadSurveys();
  };

  const copyLink = async (link) => {
    await navigator.clipboard.writeText(link);
    window.alert("Ссылка на опрос скопирована");
  };

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">Опросы</p>
          <h2>Список анкет</h2>
          <p className="muted">
            Управляйте опубликованными опросами, быстро копируйте deep-link и переходите к
            аналитике.
          </p>
        </div>
        <Link to="/surveys/new" className="primary-button">
          Создать опрос
        </Link>
      </section>

      {loading ? <div className="panel">Загрузка...</div> : null}
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="survey-grid">
        {surveys.map((survey) => (
          <article key={survey.id} className="panel survey-card">
            <div className="question-header">
              <div>
                <h3>{survey.title}</h3>
                <p className="muted">{survey.description || "Без описания"}</p>
              </div>
              <span className="badge">{survey.total_questions} вопросов</span>
            </div>

            <label className="read-only-field">
              Deep-link
              <input value={survey.deep_link} readOnly />
            </label>

            <div className="actions-row">
              <button type="button" className="ghost-button small" onClick={() => copyLink(survey.deep_link)}>
                Копировать ссылку
              </button>
              <Link to={`/surveys/${survey.id}/edit`} className="ghost-button small">
                Редактировать
              </Link>
              <Link to={`/surveys/${survey.id}/analytics`} className="ghost-button small">
                Аналитика
              </Link>
              <button type="button" className="danger-link" onClick={() => removeSurvey(survey.id)}>
                Удалить
              </button>
            </div>
          </article>
        ))}
      </div>

      {!loading && !surveys.length ? (
        <div className="panel">Опросов пока нет. Создайте первый в конструкторе.</div>
      ) : null}
    </div>
  );
}
