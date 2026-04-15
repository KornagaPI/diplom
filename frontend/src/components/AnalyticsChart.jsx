import { useMemo } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { analyzeTextResponses } from "../utils/textAnalytics";

ChartJS.register(ArcElement, BarElement, CategoryScale, Legend, LinearScale, Tooltip);

const COLORS = ["#ef6c57", "#f39c5e", "#2d8f85", "#355c7d", "#6c8a4f", "#c8553d", "#3d405b"];

function formatPercent(value, total) {
  if (!total) {
    return "0%";
  }

  return `${Math.round((value / total) * 100)}%`;
}

function formatTick(index, labels) {
  const label = labels[index] || "";
  return label.length > 22 ? `${label.slice(0, 22)}...` : label;
}

function BreakdownList({ rows, total }) {
  return (
    <div className="result-list">
      {rows.map((row, index) => (
        <div key={`${row.label}-${index}`} className="result-row">
          <div className="result-row-header">
            <span>{row.label}</span>
            <strong>
              {row.count} ({formatPercent(row.count, total)})
            </strong>
          </div>
          <div className="result-bar">
            <div
              className="result-fill"
              style={{
                width: formatPercent(row.count, total),
                background: COLORS[index % COLORS.length],
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function TextAnswersTable({ question }) {
  return (
    <div className="table-wrapper analytics-table">
      <table>
        <thead>
          <tr>
            <th className="answer-index-column">#</th>
            <th>Текстовые ответы</th>
          </tr>
        </thead>
        <tbody>
          {question.results.length ? (
            question.results.map((item, index) => (
              <tr key={`${question.question_id}-${index}`}>
                <td className="answer-index-column">{index + 1}</td>
                <td className="text-answer-cell">{item.text}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={2}>Пока нет ответов по этому вопросу.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function TextAnalyticsSummary({ question }) {
  const analytics = useMemo(() => analyzeTextResponses(question.results), [question.results]);
  const sentimentTotal = analytics.sentiment.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="text-analytics-stack">
      <div className="text-summary-grid">
        <div className="text-summary-card">
          <span>Комментариев</span>
          <strong>{analytics.total}</strong>
        </div>
        <div className="text-summary-card">
          <span>Средняя длина</span>
          <strong>{analytics.averageLength} симв.</strong>
        </div>
        <div className="text-summary-card">
          <span>Найдено тем</span>
          <strong>{analytics.topThemes.length || 0}</strong>
        </div>
      </div>

      <div className="text-insights-grid">
        <section className="text-analytics-card">
          <div className="text-card-header">
            <h4>Главные темы</h4>
            <p className="muted">О чём чаще всего пишут в ответах.</p>
          </div>
          {analytics.topThemes.length ? (
            <div className="theme-list">
              {analytics.topThemes.map((theme) => (
                <div key={theme.key} className="theme-row">
                  <div className="result-row-header">
                    <span>{theme.label}</span>
                    <strong>{theme.count}</strong>
                  </div>
                  <div className="result-bar">
                    <div
                      className="result-fill"
                      style={{ width: formatPercent(theme.count, analytics.total), background: "#2d8f85" }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Тем пока недостаточно, чтобы построить сводку.</p>
          )}
        </section>

        <section className="text-analytics-card">
          <div className="text-card-header">
            <h4>Тональность</h4>
            <p className="muted">Условная оценка настроения комментариев.</p>
          </div>
          <div className="sentiment-list">
            {analytics.sentiment.map((item) => (
              <div key={item.key} className="sentiment-row">
                <div className="result-row-header">
                  <span>{item.label}</span>
                  <strong>
                    {item.count} ({formatPercent(item.count, sentimentTotal)})
                  </strong>
                </div>
                <div className="result-bar">
                  <div
                    className={`result-fill sentiment-${item.key}`}
                    style={{ width: formatPercent(item.count, sentimentTotal) }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="text-insights-grid">
        <section className="text-analytics-card">
          <div className="text-card-header">
            <h4>Ключевые слова</h4>
            <p className="muted">Самые заметные слова в комментариях.</p>
          </div>
          <div className="tag-cloud">
            {analytics.topKeywords.length ? (
              analytics.topKeywords.map((item) => (
                <span key={item.label} className="tag-chip">
                  {item.label}
                  <strong>{item.count}</strong>
                </span>
              ))
            ) : (
              <span className="muted">Недостаточно данных</span>
            )}
          </div>
        </section>

        <section className="text-analytics-card">
          <div className="text-card-header">
            <h4>Частые фразы</h4>
            <p className="muted">Какие идеи и формулировки повторяются чаще всего.</p>
          </div>
          <div className="tag-cloud">
            {analytics.topPhrases.length ? (
              analytics.topPhrases.map((item) => (
                <span key={item.label} className="tag-chip tag-chip-wide">
                  {item.label}
                  <strong>{item.count}</strong>
                </span>
              ))
            ) : (
              <span className="muted">Пока мало повторяющихся фраз</span>
            )}
          </div>
        </section>
      </div>

      <section className="text-analytics-card">
        <div className="text-card-header">
          <h4>Показательные комментарии</h4>
          <p className="muted">Примеры ответов, которые хорошо отражают основные темы.</p>
        </div>
        <div className="highlights-grid">
          {analytics.highlights.length ? (
            analytics.highlights.map((item, index) => (
              <article key={`${item.theme}-${index}`} className="highlight-card">
                <span className="highlight-label">{item.theme}</span>
                <p>{item.text}</p>
              </article>
            ))
          ) : (
            <p className="muted">Пока нет комментариев для примеров.</p>
          )}
        </div>
      </section>

      <TextAnswersTable question={question} />
    </div>
  );
}

export default function AnalyticsChart({ question }) {
  if (question.type === "text") {
    return <TextAnalyticsSummary question={question} />;
  }

  const sortedResults = [...question.results].sort((left, right) => (right.count || 0) - (left.count || 0));
  const labels = sortedResults.map((item) => item.label);
  const values = sortedResults.map((item) => item.count || 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  const backgroundColor = sortedResults.map((_, index) => COLORS[index % COLORS.length]);
  const leader = sortedResults[0];

  const commonTooltip = {
    callbacks: {
      label(context) {
        const value = Number(context.raw || 0);
        return `${context.label}: ${value} (${formatPercent(value, total)})`;
      },
    },
  };

  const dataset = {
    labels,
    datasets: [
      {
        label: question.title,
        data: values,
        backgroundColor,
        borderColor: "#fffaf4",
        borderWidth: 2,
        borderRadius: 14,
        hoverOffset: 6,
        maxBarThickness: 64,
      },
    ],
  };

  const chart =
    question.type === "single_choice" ? (
      <Doughnut
        data={dataset}
        options={{
          maintainAspectRatio: false,
          cutout: "64%",
          plugins: {
            legend: {
              display: false,
            },
            tooltip: commonTooltip,
          },
        }}
      />
    ) : (
      <Bar
        data={dataset}
        options={{
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: false,
            },
            tooltip: commonTooltip,
          },
          scales: {
            x: {
              grid: {
                display: false,
              },
              ticks: {
                callback: (_, index) => formatTick(index, labels),
                maxRotation: 0,
                minRotation: 0,
                color: "#52606d",
                font: {
                  size: 11,
                },
              },
            },
            y: {
              beginAtZero: true,
              ticks: {
                precision: 0,
                color: "#52606d",
              },
              grid: {
                color: "rgba(53, 92, 125, 0.12)",
              },
            },
          },
        }}
      />
    );

  return (
    <div className="analytics-chart-layout">
      <div className="chart-stage">
        <div className="chart-stage-header">
          <h4>{question.type === "single_choice" ? "Распределение ответов" : "Сравнение вариантов"}</h4>
          <p className="muted">
            {question.type === "single_choice"
              ? "Круговая диаграмма показывает долю каждого варианта."
              : "Столбцы помогают быстро сравнить популярность каждого варианта."}
          </p>
        </div>
        <div className="chart-canvas">{chart}</div>
      </div>

      <div className="analytics-side">
        <div className="analytics-side-card">
          <span className="analytics-side-label">Всего ответов</span>
          <strong>{total}</strong>
        </div>
        <div className="analytics-side-card">
          <span className="analytics-side-label">Лидирующий вариант</span>
          <strong>{leader?.label || "Нет данных"}</strong>
          <small>{leader ? `${leader.count} ответов` : "Пока никто не ответил"}</small>
        </div>
        <BreakdownList rows={sortedResults} total={total} />
      </div>
    </div>
  );
}
