const QUESTION_TYPES = [
  { value: "text", label: "Текстовый ответ" },
  { value: "single_choice", label: "Одиночный выбор" },
  { value: "multiple_choice", label: "Множественный выбор" },
];

export default function QuestionEditor({ question, index, onChange, onRemove }) {
  const requiresOptions = question.type !== "text";

  const updateOption = (optionIndex, patch) => {
    onChange({
      ...question,
      options: question.options.map((option, currentIndex) =>
        currentIndex === optionIndex ? { ...option, ...patch } : option,
      ),
    });
  };

  const addOption = () => {
    onChange({
      ...question,
      options: [...question.options, { label: "" }],
    });
  };

  const removeOption = (optionIndex) => {
    onChange({
      ...question,
      options: question.options.filter((_, currentIndex) => currentIndex !== optionIndex),
    });
  };

  return (
    <section className="question-card">
      <div className="question-header">
        <div>
          <h3>Вопрос {index + 1}</h3>
          <p className="muted">Настройте текст вопроса и формат ответа.</p>
        </div>
        <button type="button" className="danger-link" onClick={onRemove}>
          Удалить
        </button>
      </div>

      <label>
        Заголовок вопроса
        <input
          value={question.title}
          onChange={(event) => onChange({ ...question, title: event.target.value })}
          placeholder="Например: Как вы оцениваете сервис?"
        />
      </label>

      <label>
        Подсказка
        <textarea
          value={question.description || ""}
          onChange={(event) => onChange({ ...question, description: event.target.value })}
          placeholder="Коротко поясните, как лучше ответить на вопрос"
          rows={3}
        />
      </label>

      <label>
        Тип вопроса
        <select
          value={question.type}
          onChange={(event) =>
            onChange({
              ...question,
              type: event.target.value,
              options:
                event.target.value === "text"
                  ? []
                  : question.options.length
                    ? question.options
                    : [{ label: "" }, { label: "" }],
            })
          }
        >
          {QUESTION_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
      </label>

      {requiresOptions ? (
        <div className="options-block">
          <div className="question-header">
            <div>
              <h4>Варианты ответа</h4>
              <p className="muted">Добавьте минимум два варианта.</p>
            </div>
            <button type="button" className="ghost-button small" onClick={addOption}>
              Добавить вариант
            </button>
          </div>

          {question.options.map((option, optionIndex) => (
            <div key={`${index}-${optionIndex}`} className="option-row">
              <input
                value={option.label}
                onChange={(event) => updateOption(optionIndex, { label: event.target.value })}
                placeholder={`Вариант ${optionIndex + 1}`}
              />
              <button type="button" className="danger-link" onClick={() => removeOption(optionIndex)}>
                Удалить
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
