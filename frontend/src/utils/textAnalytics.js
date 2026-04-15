const STOP_WORDS = new Set([
  "а",
  "без",
  "более",
  "больше",
  "будет",
  "бы",
  "был",
  "была",
  "были",
  "было",
  "быть",
  "в",
  "вам",
  "вас",
  "весь",
  "во",
  "вот",
  "все",
  "всё",
  "вы",
  "где",
  "да",
  "даже",
  "для",
  "до",
  "его",
  "ее",
  "её",
  "если",
  "есть",
  "еще",
  "ещё",
  "же",
  "за",
  "здесь",
  "и",
  "из",
  "или",
  "им",
  "их",
  "к",
  "как",
  "ко",
  "когда",
  "кто",
  "ли",
  "либо",
  "мне",
  "может",
  "можно",
  "мой",
  "мы",
  "на",
  "надо",
  "наш",
  "не",
  "него",
  "нее",
  "неё",
  "нет",
  "ни",
  "но",
  "ну",
  "о",
  "об",
  "однако",
  "он",
  "она",
  "они",
  "оно",
  "от",
  "очень",
  "по",
  "под",
  "при",
  "про",
  "раз",
  "с",
  "со",
  "сразу",
  "так",
  "также",
  "там",
  "те",
  "тем",
  "то",
  "того",
  "тоже",
  "только",
  "том",
  "тот",
  "у",
  "уже",
  "хотя",
  "чего",
  "чем",
  "что",
  "чтобы",
  "это",
  "эта",
  "эти",
  "этот",
  "я",
]);

const SENTIMENT_RULES = {
  positive: [
    "удоб",
    "понят",
    "полез",
    "хорош",
    "отлич",
    "быстр",
    "нрав",
    "стабил",
    "аккурат",
    "нагляд",
    "приятн",
  ],
  negative: [
    "медлен",
    "слож",
    "неудоб",
    "проблем",
    "ошиб",
    "плох",
    "задерж",
    "тормоз",
    "завис",
    "непонят",
    "нехват",
    "запут",
  ],
};

const THEMES = [
  { key: "speed", label: "Скорость", keywords: ["скорост", "быстр", "задерж", "медлен", "тормоз", "груз", "открыв"] },
  { key: "ui", label: "Интерфейс", keywords: ["интерф", "дизайн", "визуал", "оформл", "ui"] },
  { key: "navigation", label: "Навигация", keywords: ["навигац", "меню", "кнопк", "раздел", "маршрут"] },
  { key: "analytics", label: "Аналитика", keywords: ["аналит", "график", "статист", "отчет", "отчёт", "pdf", "экспорт"] },
  { key: "mobile", label: "Мобильная версия", keywords: ["мобиль", "телефон", "смартфон", "адапт"] },
  { key: "notifications", label: "Напоминания", keywords: ["уведом", "напомин", "сообщен"] },
  { key: "guidance", label: "Подсказки", keywords: ["инструк", "подсказ", "объясн", "старт", "начал", "пояснен"] },
  { key: "filters", label: "Фильтры", keywords: ["фильтр", "сортир", "поиск", "групп", "курс"] },
  { key: "telegram", label: "Telegram", keywords: ["telegram", "бот", "чат", "webhook"] },
  { key: "stability", label: "Стабильность", keywords: ["ошиб", "баг", "сбо", "стабил", "паден", "проблем"] },
];

const STEM_SUFFIXES = [
  "иями",
  "ями",
  "ами",
  "его",
  "ого",
  "ему",
  "ому",
  "ией",
  "ией",
  "ий",
  "ый",
  "ой",
  "ая",
  "яя",
  "ое",
  "ее",
  "ые",
  "ие",
  "ых",
  "их",
  "ую",
  "юю",
  "ом",
  "ем",
  "ах",
  "ях",
  "ия",
  "ья",
  "ии",
  "ьи",
  "ию",
  "ью",
  "иям",
  "ием",
  "ий",
  "иям",
  "иями",
  "ать",
  "ять",
  "ить",
  "еть",
  "ться",
  "ться",
  "ать",
  "ять",
  "ти",
  "ть",
  "ов",
  "ев",
  "ия",
  "ие",
  "ий",
  "иях",
  "иях",
  "ам",
  "ям",
  "ах",
  "ях",
  "а",
  "я",
  "ы",
  "и",
  "о",
  "е",
  "у",
  "ю",
];

function normalizeText(value) {
  return value
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeToken(token) {
  const cleanToken = token.toLowerCase().replaceAll("ё", "е");
  for (const suffix of STEM_SUFFIXES) {
    if (cleanToken.length > suffix.length + 2 && cleanToken.endsWith(suffix)) {
      return cleanToken.slice(0, -suffix.length);
    }
  }
  return cleanToken;
}

function tokenize(text) {
  return normalizeText(text)
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

function countByKey(items) {
  return items.reduce((accumulator, item) => {
    accumulator.set(item, (accumulator.get(item) || 0) + 1);
    return accumulator;
  }, new Map());
}

function buildKeywordStats(texts) {
  const tokenMap = new Map();

  for (const text of texts) {
    for (const token of tokenize(text)) {
      const normalized = normalizeToken(token);
      if (normalized.length < 3) {
        continue;
      }

      const current = tokenMap.get(normalized) || { label: token, count: 0 };
      current.count += 1;
      if (token.length > current.label.length) {
        current.label = token;
      }
      tokenMap.set(normalized, current);
    }
  }

  return [...tokenMap.values()]
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "ru"))
    .slice(0, 8);
}

function buildPhraseStats(texts) {
  const phrases = [];

  for (const text of texts) {
    const tokens = tokenize(text);
    for (let index = 0; index < tokens.length - 1; index += 1) {
      const first = tokens[index];
      const second = tokens[index + 1];
      if (first.length < 4 || second.length < 4) {
        continue;
      }
      phrases.push(`${first} ${second}`);
    }
  }

  return [...countByKey(phrases).entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "ru"))
    .slice(0, 6);
}

function detectThemes(texts) {
  const themeCountMap = new Map();

  for (const text of texts) {
    const normalizedText = normalizeText(text);
    const normalizedTokens = tokenize(text).map(normalizeToken);

    for (const theme of THEMES) {
      const matchesTheme = theme.keywords.some(
        (keyword) =>
          normalizedText.includes(keyword) ||
          normalizedTokens.some((token) => token.startsWith(keyword)),
      );

      if (matchesTheme) {
        themeCountMap.set(theme.key, (themeCountMap.get(theme.key) || 0) + 1);
      }
    }
  }

  return THEMES.map((theme) => ({
    key: theme.key,
    label: theme.label,
    count: themeCountMap.get(theme.key) || 0,
  }))
    .filter((theme) => theme.count > 0)
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "ru"))
    .slice(0, 6);
}

function detectSentiment(texts) {
  const sentiment = {
    positive: 0,
    neutral: 0,
    negative: 0,
  };

  for (const text of texts) {
    const normalized = normalizeText(text);
    const score =
      SENTIMENT_RULES.positive.filter((stem) => normalized.includes(stem)).length -
      SENTIMENT_RULES.negative.filter((stem) => normalized.includes(stem)).length;

    if (score > 0) {
      sentiment.positive += 1;
    } else if (score < 0) {
      sentiment.negative += 1;
    } else {
      sentiment.neutral += 1;
    }
  }

  return [
    { key: "positive", label: "Позитивные", count: sentiment.positive },
    { key: "neutral", label: "Нейтральные", count: sentiment.neutral },
    { key: "negative", label: "Негативные", count: sentiment.negative },
  ];
}

function buildHighlights(texts, themes) {
  const topThemes = themes.slice(0, 3);
  const topThemeStems = new Map(
    topThemes.map((theme) => [theme.label, THEMES.find((item) => item.key === theme.key)?.keywords || []]),
  );

  const highlights = [];
  for (const text of texts) {
    const normalized = normalizeText(text);
    for (const [label, stems] of topThemeStems.entries()) {
      if (stems.some((stem) => normalized.includes(stem)) && !highlights.some((item) => item.text === text)) {
        highlights.push({ theme: label, text });
        break;
      }
    }

    if (highlights.length >= 4) {
      break;
    }
  }

  if (!highlights.length) {
    return texts.slice(0, 3).map((text) => ({ theme: "Комментарий", text }));
  }

  return highlights;
}

export function analyzeTextResponses(results) {
  const texts = results
    .map((item) => (item.text || "").trim())
    .filter(Boolean);

  if (!texts.length) {
    return {
      total: 0,
      averageLength: 0,
      topThemes: [],
      sentiment: [
        { key: "positive", label: "Позитивные", count: 0 },
        { key: "neutral", label: "Нейтральные", count: 0 },
        { key: "negative", label: "Негативные", count: 0 },
      ],
      topKeywords: [],
      topPhrases: [],
      highlights: [],
    };
  }

  const topThemes = detectThemes(texts);
  const sentiment = detectSentiment(texts);
  const topKeywords = buildKeywordStats(texts);
  const topPhrases = buildPhraseStats(texts);
  const highlights = buildHighlights(texts, topThemes);
  const averageLength = Math.round(
    texts.reduce((sum, text) => sum + text.length, 0) / texts.length,
  );

  return {
    total: texts.length,
    averageLength,
    topThemes,
    sentiment,
    topKeywords,
    topPhrases,
    highlights,
  };
}
