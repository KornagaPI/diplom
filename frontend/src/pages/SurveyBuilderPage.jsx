import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import client from "../api/client";
import QuestionEditor from "../components/QuestionEditor";

function emptyQuestion() {
  return {
    title: "",
    description: "",
    type: "text",
    options: [],
  };
}

export default function SurveyBuilderPage() {
  const navigate = useNavigate();
  const { surveyId } = useParams();
  const isEdit = useMemo(() => Boolean(surveyId), [surveyId]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    questions: [emptyQuestion()],
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isEdit) {
      return;
    }

    const loadSurvey = async () => {
      setLoading(true);
      try {
        const { data } = await client.get(`/surveys/${surveyId}`);
        setForm({
          title: data.title,
          description: data.description || "",
          questions: data.questions.map((question) => ({
            id: question.id,
            title: question.title,
            description: question.description || "",
            type: question.type,
            options: question.options.map((option) => ({ id: option.id, label: option.label })),
          })),
        });
      } catch (requestError) {
        setError(requestError.response?.data?.detail || "Не удалось загрузить опрос");
      } finally {
        setLoading(false);
      }
    };

    loadSurvey();
  }, [isEdit, surveyId]);

  const setQuestion = (index, nextQuestion) => {
    setForm({
      ...form,
      questions: form.questions.map((question, currentIndex) => (currentIndex === index ? nextQuestion : question)),
    });
  };

  const addQuestion = () => {
    setForm({
      ...form,
      questions: [...form.questions, emptyQuestion()],
    });
  };

  const removeQuestion = (index) => {
    setForm({
      ...form,
      questions: form.questions.filter((_, currentIndex) => currentIndex !== index),
    });
  };

  const validateForm = () => {
    if (!form.title.trim()) {
      return "Укажите название опроса";
    }

    if (!form.questions.length) {
      return "Добавьте хотя бы один вопрос";
    }

    for (const question of form.questions) {
      if (!question.title.trim()) {
        return "У каждого вопроса должен быть заголовок";
      }

      if (question.type !== "text") {
        const validOptions = question.options.filter((option) => option.label.trim());
        if (validOptions.length < 2) {
          return "Для вопросов с выбором нужно минимум два непустых варианта";
        }
      }
    }

    return "";
  };

  const submit = async (event) => {
    event.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError("");

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      questions: form.questions.map((question) => ({
        title: question.title.trim(),
        description: question.description.trim(),
        type: question.type,
        options:
          question.type === "text"
            ? []
            : question.options
                .filter((option) => option.label.trim())
                .map((option) => ({ label: option.label.trim() })),
      })),
    };

    try {
      if (isEdit) {
        await client.put(`/surveys/${surveyId}`, payload);
      } else {
        await client.post("/surveys", payload);
      }
      navigate("/surveys");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Не удалось сохранить опрос");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">Конструктор</p>
          <h2>{isEdit ? "Редактирование опроса" : "Новый опрос"}</h2>
          <p className="muted">
            Соберите структуру анкеты, проверьте вопросы и сохраните её без перезагрузки
            страницы.
          </p>
        </div>
        <Link to="/surveys" className="ghost-button">
          К списку
        </Link>
      </section>

      {loading ? <div className="panel">Загрузка...</div> : null}

      {!loading ? (
        <form className="page-stack" onSubmit={submit}>
          <section className="panel form-grid">
            <label>
              Название опроса
              <input
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="Например: Оценка качества обучения"
              />
            </label>

            <label>
              Описание
              <textarea
                rows={4}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder="Коротко опишите цель анкеты и кому она предназначена"
              />
            </label>
          </section>

          {form.questions.map((question, index) => (
            <QuestionEditor
              key={`question-${index}`}
              question={question}
              index={index}
              onChange={(nextQuestion) => setQuestion(index, nextQuestion)}
              onRemove={() => removeQuestion(index)}
            />
          ))}

          <div className="actions-row builder-actions">
            <button type="button" className="ghost-button" onClick={addQuestion}>
              Добавить вопрос
            </button>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? "Сохраняем..." : "Сохранить опрос"}
            </button>
          </div>

          {error ? <div className="error-banner">{error}</div> : null}
        </form>
      ) : null}
    </div>
  );
}
