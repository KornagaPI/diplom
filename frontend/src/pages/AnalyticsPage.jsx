import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import client from "../api/client";
import AnalyticsChart from "../components/AnalyticsChart";
import { exportAnalyticsPdf } from "../utils/exportAnalyticsPdf";

function getQuestionTypeLabel(type) {
  if (type === "single_choice") {
    return "Одиночный выбор";
  }

  if (type === "multiple_choice") {
    return "Множественный выбор";
  }

  return "Текстовый ответ";
}

function formatDate(value) {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

export default function AnalyticsPage() {
  const { surveyId } = useParams();
  const reportRef = useRef(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  const totals = useMemo(() => {
    if (!analytics) {
      return {
        questions: 0,
        textQuestions: 0,
        choiceQuestions: 0,
        interactions: 0,
        completedSubmissions: 0,
      };
    }

    const textQuestions = analytics.questions.filter((question) => question.type === "text").length;
    const choiceQuestions = analytics.questions.length - textQuestions;
    const interactions = analytics.questions.reduce((sum, question) => {
      if (question.type === "text") {
        return Math.max(sum, question.results.length);
      }

      const questionTotal = question.results.reduce((questionSum, item) => questionSum + (item.count || 0), 0);
      return Math.max(sum, questionTotal);
    }, 0);

    return {
      questions: analytics.questions.length,
      textQuestions,
      choiceQuestions,
      interactions,
      completedSubmissions: analytics.completed_submissions || 0,
    };
  }, [analytics]);

  useEffect(() => {
    const loadAnalytics = async () => {
      setLoading(true);
      setError("");
      try {
        const { data } = await client.get(`/analytics/${surveyId}`);
        startTransition(() => {
          setAnalytics(data);
        });
      } catch (requestError) {
        setError(requestError.response?.data?.detail || "Не удалось загрузить аналитику");
      } finally {
        setLoading(false);
      }
    };

    loadAnalytics();
  }, [surveyId]);

  const handleExportPdf = async () => {
    if (!analytics || !reportRef.current) {
      return;
    }

    setExporting(true);
    setError("");

    try {
      await exportAnalyticsPdf({
        element: reportRef.current,
        title: analytics.title || "Аналитика опроса",
      });
    } catch (exportError) {
      setError(exportError.message || "Не удалось подготовить PDF");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="page-stack">
      <section className="page-header analytics-toolbar">
        <div>
          <p className="eyebrow">Аналитика</p>
          <h2>{analytics?.title || "Отчёт по опросу"}</h2>
          <p className="muted">
            Сводка по прохождениям, распределение по вариантам и текстовые комментарии по
            каждому вопросу.
          </p>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="ghost-button"
            onClick={handleExportPdf}
            disabled={!analytics || exporting}
          >
            {exporting ? "Готовим PDF..." : "Экспорт в PDF"}
          </button>
          <Link to="/surveys" className="ghost-button">
            Назад
          </Link>
        </div>
      </section>

      {loading ? <div className="panel">Загрузка...</div> : null}
      {error ? <div className="error-banner">{error}</div> : null}

      {analytics ? (
        <div ref={reportRef} className="analytics-report">
          <section className="analytics-report-hero panel">
            <div>
              <p className="eyebrow">Отчёт</p>
              <h3>{analytics.title}</h3>
              <p className="muted">
                Отчёт сформирован {formatDate(new Date())}. Ниже собраны ключевые показатели и
                детальная разбивка по каждому вопросу.
              </p>
            </div>
            <div className="analytics-report-meta">
              <div className="analytics-meta-card">
                <span>Прошли опрос</span>
                <strong>{totals.completedSubmissions}</strong>
              </div>
              <div className="analytics-meta-card">
                <span>Вопросов</span>
                <strong>{totals.questions}</strong>
              </div>
            </div>
          </section>

          <section className="analytics-overview">
            <div className="analytics-metric">
              <span className="analytics-metric-label">Прошли опрос</span>
              <strong>{totals.completedSubmissions}</strong>
            </div>
            <div className="analytics-metric">
              <span className="analytics-metric-label">Всего взаимодействий</span>
              <strong>{totals.interactions}</strong>
            </div>
            <div className="analytics-metric">
              <span className="analytics-metric-label">Всего вопросов</span>
              <strong>{totals.questions}</strong>
            </div>
            <div className="analytics-metric">
              <span className="analytics-metric-label">Вопросов с выбором</span>
              <strong>{totals.choiceQuestions}</strong>
            </div>
            <div className="analytics-metric">
              <span className="analytics-metric-label">Текстовых вопросов</span>
              <strong>{totals.textQuestions}</strong>
            </div>
          </section>

          <div className="page-stack">
            {analytics.questions.map((question, index) => (
              <section key={question.question_id} className="panel analytics-question-panel">
                <div className="question-header">
                  <div>
                    <p className="question-order">Вопрос {index + 1}</p>
                    <h3>{question.title}</h3>
                    <p className="muted">{getQuestionTypeLabel(question.type)}</p>
                  </div>
                  <span className="badge">
                    {question.type === "text"
                      ? `${question.results.length} ответов`
                      : `${question.results.reduce((sum, item) => sum + (item.count || 0), 0)} выборов`}
                  </span>
                </div>
                <AnalyticsChart question={question} />
              </section>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
