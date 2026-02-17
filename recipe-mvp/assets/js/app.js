const state = {
  ingredients: [],
  recipes: [],
};

const elements = {
  ingredientInput: document.getElementById("ingredientInput"),
  addIngredientBtn: document.getElementById("addIngredientBtn"),
  ingredientTags: document.getElementById("ingredientTags"),
  timeFilter: document.getElementById("timeFilter"),
  searchBtn: document.getElementById("searchBtn"),
  results: document.getElementById("results"),
  resultMeta: document.getElementById("resultMeta"),
  themeToggle: document.getElementById("themeToggle"),
};

init();

async function init() {
  applyInitialTheme();
  bindEvents();
  await loadRecipes();
}

function bindEvents() {
  elements.addIngredientBtn.addEventListener("click", addIngredientsFromInput);
  elements.searchBtn.addEventListener("click", searchRecipes);
  elements.themeToggle.addEventListener("click", toggleTheme);
  elements.ingredientInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addIngredientsFromInput();
    }
  });

  elements.ingredientTags.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-ingredient]");
    if (!button) {
      return;
    }
    removeIngredient(button.dataset.ingredient);
  });
}

function applyInitialTheme() {
  const storedTheme = localStorage.getItem("theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = storedTheme || (prefersDark ? "dark" : "light");
  setTheme(theme);
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  elements.themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
  elements.themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
}

function toggleTheme() {
  const current = document.documentElement.dataset.theme || "light";
  const nextTheme = current === "dark" ? "light" : "dark";
  setTheme(nextTheme);
  localStorage.setItem("theme", nextTheme);
}

async function loadRecipes() {
  try {
    const response = await fetch("./assets/data/recipes.json");
    if (!response.ok) {
      throw new Error("レシピデータの読み込みに失敗しました。");
    }
    state.recipes = await response.json();
  } catch (error) {
    elements.resultMeta.textContent = error.message;
    renderEmpty("現在レシピを表示できません。時間をおいて再度お試しください。");
  }
}

function addIngredientsFromInput() {
  const rawValue = elements.ingredientInput.value.trim();
  if (!rawValue) {
    return;
  }

  const parsed = rawValue
    .split(",")
    .map((item) => normalizeText(item))
    .filter(Boolean);

  parsed.forEach((ingredient) => {
    if (!state.ingredients.includes(ingredient)) {
      state.ingredients.push(ingredient);
    }
  });

  elements.ingredientInput.value = "";
  renderIngredientTags();
}

function removeIngredient(ingredient) {
  state.ingredients = state.ingredients.filter((item) => item !== ingredient);
  renderIngredientTags();
}

function renderIngredientTags() {
  if (state.ingredients.length === 0) {
    elements.ingredientTags.innerHTML = "<li class=\"hint\">まだ食材が入力されていません。</li>";
    return;
  }

  elements.ingredientTags.innerHTML = state.ingredients
    .map(
      (ingredient) => `
      <li class="tag">
        <span>${escapeHtml(ingredient)}</span>
        <button
          type="button"
          class="tag-remove"
          data-ingredient="${escapeAttribute(ingredient)}"
          aria-label="${escapeAttribute(ingredient)}を削除"
        >
          ×
        </button>
      </li>
    `
    )
    .join("");
}

function searchRecipes() {
  if (!Array.isArray(state.recipes) || state.recipes.length === 0) {
    renderEmpty("レシピデータがありません。");
    return;
  }

  const maxTime = Number(elements.timeFilter.value);
  const scoredRecipes = state.recipes
    .map((recipe) => scoreRecipe(recipe, state.ingredients))
    .filter((recipe) => recipe.time <= maxTime)
    .sort((a, b) => {
      const priorityDiff = getPriorityRank(a) - getPriorityRank(b);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      if (b.matchRate !== a.matchRate) {
        return b.matchRate - a.matchRate;
      }
      return a.missingCount - b.missingCount;
    });

  elements.resultMeta.textContent = `候補 ${scoredRecipes.length}件`;

  if (scoredRecipes.length === 0) {
    renderEmpty("条件に合う候補がありません。食材や時間条件を見直してください。");
    return;
  }

  renderCards(scoredRecipes);
}

function scoreRecipe(recipe, availableIngredients) {
  const normalizedIngredients = recipe.ingredients.map((item) => normalizeText(item));
  const matched = normalizedIngredients.filter((item) => availableIngredients.includes(item));
  const missing = normalizedIngredients.filter((item) => !availableIngredients.includes(item));
  const matchRate = normalizedIngredients.length === 0
    ? 0
    : Math.round((matched.length / normalizedIngredients.length) * 100);

  return {
    ...recipe,
    matched,
    missing,
    matchRate,
    missingCount: missing.length,
  };
}

function getPriorityRank(recipe) {
  if (recipe.missingCount === 0) {
    return 0;
  }
  if (recipe.missingCount <= 2) {
    return 1;
  }
  return 2;
}

function renderCards(list) {
  elements.results.innerHTML = list
    .map(
      (recipe) => `
      <article class="card" role="listitem">
        <h3>${escapeHtml(recipe.name)}</h3>
        <p class="meta">一致率: ${recipe.matchRate}% / 不足食材: ${recipe.missingCount}品 / 調理時間: ${recipe.time}分</p>
        ${recipe.missingCount >= 1 && recipe.missingCount <= 2 ? '<p class="priority-badge">不足食材1〜2品で作りやすい候補</p>' : ""}
        <details>
          <summary>材料の詳細を見る</summary>
          <p class="meta">必要食材: ${recipe.ingredients.map(escapeHtml).join("、")}</p>
          <p class="meta">不足食材: ${recipe.missing.length ? recipe.missing.map(escapeHtml).join("、") : "なし"}</p>
        </details>
      </article>
    `
    )
    .join("");
}

function renderEmpty(message) {
  elements.results.innerHTML = `<p class="empty">${escapeHtml(message)}</p>`;
}

function normalizeText(value) {
  return value.trim().replace(/\s+/g, " ");
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}

renderIngredientTags();
