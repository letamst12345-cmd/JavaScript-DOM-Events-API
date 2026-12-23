const KEY = "recipebox";
const $ = (selector) => document.querySelector(selector);
const grid = $("#grid");
const form = $("#recipe-form");
const filters = { q: "", cat: "", difficulty: "", favOnly: false, sort: "new" };
let recipes = [];
let apiMeals = [];

// ---------- Dữ liệu ----------
const save = () => localStorage.setItem(KEY, JSON.stringify(recipes));

async function loadRecipes() {
  $("#status").textContent = "Đang tải…";
  $("#btn-retry").hidden = true;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) {
      recipes = JSON.parse(saved);
    } else {
      const res = await fetch("data/recipes.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      recipes = await res.json();
      save();
    }
    render();
  } catch (error) {
    $("#status").textContent = `Không tải được dữ liệu (${error.message}).`;
    $("#btn-retry").hidden = false;
  }
}

// ---------- Hiển thị ----------
const escapeHTML = (text) =>
  String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function formatTime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} phút`;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

function createCard(r) {
  return `<article data-id="${r.id}">
    <h3>${escapeHTML(r.name)}</h3>
    <p>${r.category}, ${r.cuisine}<br>${formatTime(r.time)}, ${r.difficulty}, ${r.ingredients.length} nguyên liệu</p>
    <button class="fav" data-action="fav" aria-label="Yêu thích">${r.favorite ? "♥" : "♡"}</button>
    <button data-action="view">Chi tiết</button>
    <button data-action="edit">Sửa</button>
    <button data-action="delete">Xóa</button>
  </article>`;
}

function getVisible() {
  const q = filters.q.trim().toLowerCase();
  const list = recipes.filter((r) =>
    `${r.name} ${r.ingredients.join(" ")}`.toLowerCase().includes(q) &&
    (!filters.cat || r.category === filters.cat) &&
    (!filters.difficulty || r.difficulty === filters.difficulty) &&
    (!filters.favOnly || r.favorite));
  return list.sort((a, b) => {
    switch (filters.sort) {
      case "name": return a.name.localeCompare(b.name, "vi");
      case "time": return a.time - b.time;
      default: return b.id - a.id;
    }
  });
}

function renderStats() {
  const total = recipes.length;
  const average = total ? Math.round(recipes.reduce((sum, r) => sum + r.time, 0) / total) : 0;
  $("#stats").textContent = `Tổng: ${total} món. Yêu thích: ${recipes.filter((r) => r.favorite).length}. Nấu ≤ 30 phút: ${recipes.filter((r) => r.time <= 30).length}. Trung bình: ${average} phút.`;
}

function render() {
  const list = getVisible();
  grid.innerHTML = list.map(createCard).join("");
  $("#status").textContent = list.length ? "" : "Không có món phù hợp. Hãy đổi từ khóa hoặc bộ lọc.";
  renderStats();
}

// ---------- Chi tiết và form ----------
function showDetail(r) {
  $("#detail-body").innerHTML = `<h2>${escapeHTML(r.name)}</h2>
    <p>${r.category}, ${r.cuisine}, ${formatTime(r.time)}, ${r.difficulty}, ${r.servings} người</p>
    <ul>${r.ingredients.map((i) => `<li>${escapeHTML(i)}</li>`).join("")}</ul>`;
  $("#detail").showModal();
}

function setError(name, message = "") {
  $(`[data-for="${name}"]`).textContent = message;
  form.elements[name].classList.toggle("invalid", message !== "");
}

function openForm(r) {
  form.reset();
  form.elements.id.value = r ? r.id : "";
  ["name", "category", "time", "ingredients"].forEach((n) => setError(n));
  if (r) {
    ["name", "category", "cuisine", "time", "difficulty", "servings"].forEach((n) => {
      form.elements[n].value = r[n];
    });
    form.elements.ingredients.value = r.ingredients.join("\n");
  }
  $("#servings-out").textContent = form.elements.servings.value;
  $("#editor").showModal();
}

function handleSubmit(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const recipe = {
    ...data,
    name: data.name.trim(),
    time: Number(data.time),
    servings: Number(data.servings),
    ingredients: data.ingredients.split("\n").map((s) => s.trim()).filter(Boolean),
  };
  const errors = {
    name: recipe.name.length < 2 ? "Tên cần ít nhất 2 ký tự." : "",
    category: recipe.category ? "" : "Hãy chọn loại món.",
    time: Number.isInteger(recipe.time) && recipe.time >= 1 && recipe.time <= 1440 ? "" : "Nhập số nguyên từ 1 đến 1440.",
    ingredients: recipe.ingredients.length ? "" : "Nhập ít nhất 1 nguyên liệu.",
  };
  Object.entries(errors).forEach(([name, message]) => setError(name, message));
  if (Object.values(errors).some(Boolean)) return;

  const old = recipes.find((r) => r.id === Number(data.id));
  if (old) Object.assign(old, recipe, { id: old.id });
  else recipes.push({ ...recipe, id: Date.now(), favorite: false });
  save();
  render();
  $("#editor").close();
}

// ---------- Public API ----------
const getIngredients = (meal) =>
  Array.from({ length: 20 }, (_, i) => meal[`strIngredient${i + 1}`]).filter((x) => x && x.trim());

async function searchMeals(event) {
  event.preventDefault();
  $("#api-results").innerHTML = "";
  $("#api-status").textContent = "Đang tìm…";
  try {
    const query = encodeURIComponent($("#api-query").value.trim());
    const res = await fetch(`https://www.themealdb.com/api/json/v1/1/search.php?s=${query}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    apiMeals = (data.meals ?? []).slice(0, 8);
    $("#api-status").textContent = apiMeals.length ? "" : "Không tìm thấy món nào.";
    $("#api-results").innerHTML = apiMeals.map((m) => `<article>
      <img src="${m.strMealThumb}/preview" alt="">
      <h3>${escapeHTML(m.strMeal)}</h3>
      <p>${escapeHTML(m.strArea)}, ${getIngredients(m).length} nguyên liệu</p>
      <button data-meal="${m.idMeal}">Thêm</button></article>`).join("");
  } catch (error) {
    $("#api-status").textContent = "Không kết nối được API. Kiểm tra mạng rồi thử lại.";
  }
}

function addMeal(event) {
  const button = event.target.closest("[data-meal]");
  if (!button) return;
  const meal = apiMeals.find((m) => m.idMeal === button.dataset.meal);
  // API không có thời gian, độ khó, khẩu phần nên dùng giá trị mặc định
  recipes.push({
    id: Date.now(), name: meal.strMeal,
    category: meal.strCategory === "Dessert" ? "Tráng miệng" : "Món chính",
    cuisine: "Khác", time: 30, difficulty: "Vừa", servings: 2, favorite: false,
    ingredients: getIngredients(meal),
  });
  save();
  render();
  button.textContent = "Đã thêm";
  button.disabled = true;
}

// ---------- Sự kiện ----------
grid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const id = Number(button.closest("article").dataset.id);
  const recipe = recipes.find((r) => r.id === id);
  if (button.dataset.action === "view") showDetail(recipe);
  else if (button.dataset.action === "edit") openForm(recipe);
  else if (button.dataset.action === "fav") recipe.favorite = !recipe.favorite;
  else if (confirm(`Xóa món "${recipe.name}"?`)) recipes = recipes.filter((r) => r.id !== id);
  save();
  render();
});
$("#cats").addEventListener("click", (event) => {
  const button = event.target.closest("[data-cat]");
  if (!button) return;
  filters.cat = button.dataset.cat;
  document.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b === button));
  render();
});
$("#search").addEventListener("input", (e) => { filters.q = e.target.value; render(); });
$("#difficulty").addEventListener("change", (e) => { filters.difficulty = e.target.value; render(); });
$("#sort").addEventListener("change", (e) => { filters.sort = e.target.value; render(); });
$("#fav-only").addEventListener("change", (e) => { filters.favOnly = e.target.checked; render(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !e.target.matches("input, textarea")) {
    e.preventDefault();
    $("#search").focus();
  }
});
form.addEventListener("input", (e) => {
  if (e.target.name === "servings") $("#servings-out").textContent = e.target.value;
  if ($(`[data-for="${e.target.name}"]`)) setError(e.target.name);
});
form.addEventListener("submit", handleSubmit);
$("#btn-add").addEventListener("click", () => openForm());
$("#btn-cancel").addEventListener("click", () => $("#editor").close());
$("#btn-retry").addEventListener("click", loadRecipes);
$("#btn-reset").addEventListener("click", () => {
  if (!confirm("Bỏ mọi thay đổi và tải lại dữ liệu gốc?")) return;
  localStorage.removeItem(KEY);
  loadRecipes();
});
$("#api-form").addEventListener("submit", searchMeals);
$("#api-results").addEventListener("click", addMeal);
loadRecipes();
