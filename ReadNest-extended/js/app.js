/* =========================================================
   ReadNest — app.js
   WDLab04: JavaScript, DOM, Events & API
   Mỗi khối được đánh số theo BƯỚC trong tài liệu Instruction.
   ========================================================= */

/* ---------- BƯỚC 05 · Hằng số và trạng thái ứng dụng ---------- */
const DATA_URL = "data/books.json";              // nguồn dữ liệu (file JSON cục bộ)
const STORAGE_KEY = "readnest.books";            // khóa lưu trong localStorage
const STATUS_LABELS = { want: "Muốn đọc", reading: "Đang đọc", done: "Đã đọc" };
const STATUS_ORDER = ["want", "reading", "done"];
const COVER_COLORS = ["#b5562f", "#3d6bb3", "#4f7d4a", "#c98a1d", "#7a4f9a", "#2f7d78"];

let books = [];                                  // mảng các object sách — "nguồn sự thật"
const filters = {                                // object gom mọi điều kiện lọc
  keyword: "",
  status: "all",
  category: "all",
  sort: "newest",
  yearFrom: "",
  yearTo: "",
  minRating: "",
};
const PAGE_SIZE = 8;
let page = 1;
let lastFilterKey = "";

/* ---------- BƯỚC 08 · Chọn phần tử DOM một lần, dùng nhiều lần ---------- */
const grid = document.querySelector("#book-grid");
const stateBox = document.querySelector("#state-box");
const resultCount = document.querySelector("#result-count");
const searchInput = document.querySelector("#search-input");
const statusFilter = document.querySelector("#status-filter");
const categoryFilter = document.querySelector("#category-filter");
const sortSelect = document.querySelector("#sort-select");
const form = document.querySelector("#book-form");
const formTitle = document.querySelector("#form-title");
const submitBtn = document.querySelector("#submit-btn");
const ratingInput = document.querySelector("#rating");
const ratingOutput = document.querySelector("#rating-output");
const descInput = document.querySelector("#description");
const descCount = document.querySelector("#desc-count");
const dialog = document.querySelector("#book-dialog");
const dialogBody = document.querySelector("#dialog-body");
const toastBox = document.querySelector("#toast");

/* ---------- BƯỚC 06 · Hàm tiện ích: toán tử, điều kiện, chuỗi ---------- */
// Chống chèn HTML: mọi dữ liệu người dùng nhập đều đi qua hàm này trước khi vào innerHTML
function escapeHTML(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getInitials(title) {
  return title
    .split(" ")
    .filter((word) => word.length > 0)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

function renderStars(rating) {
  if (rating === 0) return "Chưa chấm";
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

function getProgress(book) {
  if (book.status === "done") return 100;
  if (!book.pages) return 0;
  return Math.min(100, Math.round((book.pagesRead / book.pages) * 100));
}

/* ---------- BƯỚC 09 · Tạo HTML cho MỘT cuốn sách (template literal) ---------- */
function createBookCard(book) {
  const progress = getProgress(book);
  return `
    <article class="book-card" data-id="${book.id}">
      <div class="cover" style="background:${book.color}">
        <span class="badge status-${book.status}">${STATUS_LABELS[book.status]}</span>
        <span class="cover-initials">${escapeHTML(getInitials(book.title))}</span>
      </div>
      <div class="book-body">
        <h3>${escapeHTML(book.title)}</h3>
        <p class="author">${escapeHTML(book.author)} · ${book.year || "—"}</p>
        <div class="meta">
          <span>${escapeHTML(book.category)}</span>
          <span class="stars" title="${book.rating}/5">${renderStars(book.rating)}</span>
        </div>
        <div class="progress" title="Tiến độ ${progress}%"><span style="width:${progress}%"></span></div>
      </div>
      <div class="card-actions">
        ${book.status === "reading" ? `<button type="button" data-action="progress">+10 trang</button>` : ""}
        <button type="button" data-action="detail">Chi tiết</button>
        <button type="button" data-action="status">Đổi trạng thái</button>
        <button type="button" data-action="edit">Sửa</button>
        <button type="button" data-action="delete">Xóa</button>
      </div>
    </article>`;
}

/* ---------- BƯỚC 10 + 18 · Lọc, sắp xếp rồi render danh sách ---------- */
function getVisibleBooks() {
  const keyword = filters.keyword.trim().toLowerCase();

  const result = books.filter((book) => {
    const matchKeyword =
      book.title.toLowerCase().includes(keyword) ||
      book.author.toLowerCase().includes(keyword);
    const matchStatus = filters.status === "all" || book.status === filters.status;
    const matchCategory = filters.category === "all" || book.category === filters.category;
    const matchFrom = !filters.yearFrom || book.year >= Number(filters.yearFrom);
    const matchTo = !filters.yearTo || (book.year && book.year <= Number(filters.yearTo));
    const matchRating = book.rating >= Number(filters.minRating);
    return matchKeyword && matchStatus && matchCategory && matchFrom && matchTo && matchRating;
  });

  // sort() sửa trực tiếp mảng → result là mảng mới từ filter() nên an toàn
  switch (filters.sort) {
    case "title":
      result.sort((a, b) => a.title.localeCompare(b.title, "vi"));
      break;
    case "rating":
      result.sort((a, b) => b.rating - a.rating);
      break;
    case "year":
      result.sort((a, b) => (b.year || 0) - (a.year || 0));
      break;
    default: // newest: id lớn hơn = thêm sau
      result.sort((a, b) => b.id - a.id);
  }
  return result;
}

function renderBooks() {
  const visible = getVisibleBooks();
  resultCount.textContent = `${visible.length}/${books.length} cuốn`;

  if (renderPager(visible.length) === 0) {
    grid.innerHTML = "";
    showState("empty", "Không có cuốn sách nào khớp điều kiện lọc. Thử từ khóa khác nhé!");
    return;
  }
  hideState();
  const start = (page - 1) * PAGE_SIZE;
  grid.innerHTML = visible.slice(start, start + PAGE_SIZE).map(createBookCard).join("");
}

// F6: tính số trang, về trang 1 khi bộ lọc đổi; trả về số sách khớp
function renderPager(total) {
  const key = JSON.stringify(filters);
  if (key !== lastFilterKey) page = 1;
  lastFilterKey = key;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  page = Math.min(page, pages);
  document.querySelector("#pager").hidden = total === 0;
  document.querySelector("#page-info").textContent = `Trang ${page}/${pages}`;
  document.querySelector("#prev-page").disabled = page === 1;
  document.querySelector("#next-page").disabled = page === pages;
  return total;
}

/* ---------- BƯỚC 11 · Thống kê bằng reduce và cập nhật textContent ---------- */
function renderStats() {
  const total = books.length;
  const reading = books.filter((b) => b.status === "reading").length;
  const done = books.filter((b) => b.status === "done").length;
  const rated = books.filter((b) => b.rating > 0);
  const avg = rated.length
    ? rated.reduce((sum, b) => sum + b.rating, 0) / rated.length
    : 0;

  document.querySelector("#stat-total").textContent = total;
  document.querySelector("#stat-reading").textContent = reading;
  document.querySelector("#stat-done").textContent = done;
  document.querySelector("#stat-rating").textContent = avg.toFixed(1);
}

function renderCategoryOptions() {
  // Set loại bỏ phần tử trùng; [...new Set()] đổi lại thành mảng
  const categories = [...new Set(books.map((b) => b.category))].sort();
  categoryFilter.innerHTML =
    `<option value="all">Mọi thể loại</option>` +
    categories.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
  categoryFilter.value = categories.includes(filters.category) ? filters.category : "all";
}

// Gọi mỗi khi dữ liệu thay đổi: lưu + vẽ lại mọi phần phụ thuộc vào dữ liệu
function refresh() {
  saveBooks();
  renderCategoryOptions();
  renderStats();
  renderBooks();
}

/* ---------- BƯỚC 12 · Hiển thị trạng thái: đang tải / lỗi / rỗng ---------- */
function showState(type, message) {
  stateBox.hidden = false;
  stateBox.className = `state ${type}`;
  if (type === "loading") {
    stateBox.innerHTML = `<div class="spinner"></div><p>${message}</p>`;
  } else if (type === "error") {
    stateBox.innerHTML = `<p>⚠ ${message}</p><button class="btn btn-primary" id="retry-btn" type="button">Thử tải lại</button>`;
    document.querySelector("#retry-btn").addEventListener("click", loadBooks);
  } else {
    stateBox.innerHTML = `<p>${message}</p>`;
  }
}

function hideState() {
  stateBox.hidden = true;
}

/* ---------- BƯỚC 13 · Fetch API: tải JSON bất đồng bộ ---------- */
async function loadBooks() {
  showState("loading", "Đang tải tủ sách…");
  grid.innerHTML = "";
  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) {
      throw new Error(`Máy chủ trả về mã ${res.status}`);
    }
    books = await res.json();
    refresh();
    toast(`Đã tải ${books.length} cuốn sách từ ${DATA_URL}`);
  } catch (error) {
    console.error("Lỗi tải dữ liệu:", error);
    resultCount.textContent = "0 cuốn";
    showState("error", `Không tải được dữ liệu (${error.message}). Hãy mở trang bằng Live Server và kiểm tra đường dẫn file JSON.`);
  }
}

/* ---------- BƯỚC 14 · localStorage: dữ liệu còn nguyên sau khi tải lại trang ---------- */
function saveBooks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
}

function loadFromStorage() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === null) return false;           // chưa từng lưu
  try {
    books = JSON.parse(saved);
    return Array.isArray(books);
  } catch {
    return false;                             // dữ liệu hỏng → tải lại từ JSON
  }
}

/* ---------- BƯỚC 15 · Sự kiện input: tìm kiếm ngay khi gõ ---------- */
searchInput.addEventListener("input", (event) => {
  filters.keyword = event.target.value;
  renderBooks();
});

/* ---------- BƯỚC 16 · Sự kiện click trên nhóm nút lọc (event delegation) ---------- */
statusFilter.addEventListener("click", (event) => {
  const chip = event.target.closest(".chip");
  if (!chip) return;                          // bấm vào khoảng trống giữa các nút

  statusFilter.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  chip.classList.add("active");
  filters.status = chip.dataset.status;       // đọc data-status
  renderBooks();
});

/* ---------- BƯỚC 17 · Sự kiện change trên select ---------- */
categoryFilter.addEventListener("change", () => {
  filters.category = categoryFilter.value;
  renderBooks();
});

sortSelect.addEventListener("change", () => {
  filters.sort = sortSelect.value;
  renderBooks();
});

/* ---------- BƯỚC 19 · Một listener cho mọi nút trong mọi card ---------- */
grid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const card = button.closest(".book-card");
  const id = Number(card.dataset.id);
  const book = books.find((b) => b.id === id);
  if (!book) return;

  const action = button.dataset.action;
  if (action === "progress") addProgress(book);
  else if (action === "detail") openDetail(book);
  else if (action === "status") cycleStatus(book);
  else if (action === "edit") startEdit(book);
  else if (action === "delete") deleteBook(book);
});

/* ---------- BƯỚC 20 · Cập nhật và xóa phần tử trong mảng ---------- */
function cycleStatus(book) {
  const next = STATUS_ORDER[(STATUS_ORDER.indexOf(book.status) + 1) % STATUS_ORDER.length];
  book.status = next;
  if (next === "done") book.pagesRead = book.pages;
  if (next === "want") book.pagesRead = 0;
  refresh();
  toast(`“${book.title}” → ${STATUS_LABELS[next]}`);
}

function deleteBook(book) {
  const ok = confirm(`Xóa “${book.title}” khỏi tủ sách?`);
  if (!ok) return;
  books = books.filter((b) => b.id !== book.id);
  refresh();
  toast("Đã xóa 1 cuốn sách");
}

/* ---------- BƯỚC 21 · Hộp thoại chi tiết với <dialog> ---------- */
function openDetail(book) {
  dialogBody.innerHTML = `
    <div class="cover" style="background:${book.color}">
      <span class="badge status-${book.status}">${STATUS_LABELS[book.status]}</span>
      <span class="cover-initials">${escapeHTML(getInitials(book.title))}</span>
    </div>
    <div class="modal-content">
      <h2>${escapeHTML(book.title)}</h2>
      <dl>
        <dt>Tác giả</dt><dd>${escapeHTML(book.author)}</dd>
        <dt>Thể loại</dt><dd>${escapeHTML(book.category)}</dd>
        <dt>Năm xuất bản</dt><dd>${book.year || "—"}</dd>
        <dt>Tiến độ</dt><dd>${book.pagesRead}/${book.pages} trang (${getProgress(book)}%)</dd>
        <dt>Đánh giá</dt><dd class="stars">${renderStars(book.rating)}</dd>
      </dl>
      <p>${escapeHTML(book.description || "Chưa có ghi chú.")}</p>
    </div>`;
  dialog.showModal();                         // Esc tự đóng; backdrop xử lý bên dưới
}

dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close(); // bấm ra ngoài vùng nội dung
});

/* ---------- BƯỚC 23 · Phản hồi trực tiếp khi nhập: range + bộ đếm ký tự ---------- */
ratingInput.addEventListener("input", () => {
  ratingOutput.textContent = ratingInput.value;
});

descInput.addEventListener("input", () => {
  descCount.textContent = descInput.value.length;
});

/* ---------- BƯỚC 25 · Kiểm tra dữ liệu form ---------- */
function validate(data) {
  const errors = {};
  const currentYear = new Date().getFullYear();

  if (data.title.length < 2) errors.title = "Tên sách cần ít nhất 2 ký tự.";
  if (data.author === "") errors.author = "Vui lòng nhập tác giả.";
  if (data.category === "") errors.category = "Hãy chọn một thể loại.";
  if (data.year !== null && (data.year < 1000 || data.year > currentYear)) {
    errors.year = `Năm phải từ 1000 đến ${currentYear}.`;
  }
  if (!Number.isInteger(data.pages) || data.pages <= 0) {
    errors.pages = "Số trang phải là số nguyên dương.";
  }
  return errors;
}

function showErrors(errors) {
  form.querySelectorAll(".error").forEach((el) => {
    const field = el.dataset.errorFor;
    el.textContent = errors[field] || "";
    form.elements[field].classList.toggle("invalid", Boolean(errors[field]));
  });
}

// Người dùng sửa lại ô đang báo lỗi → xóa thông báo lỗi của riêng ô đó
form.addEventListener("input", (event) => {
  const field = event.target.name;
  const errorEl = form.querySelector(`[data-error-for="${field}"]`);
  if (errorEl) {
    errorEl.textContent = "";
    event.target.classList.remove("invalid");
  }
});

/* ---------- BƯỚC 24 + 26 · Sự kiện submit: thêm mới hoặc cập nhật ---------- */
form.addEventListener("submit", (event) => {
  event.preventDefault();                     // chặn tải lại trang mặc định

  const fd = new FormData(form);
  const data = {
    title: fd.get("title").trim(),
    author: fd.get("author").trim(),
    category: fd.get("category"),
    year: fd.get("year") === "" ? null : Number(fd.get("year")),
    pages: Number(fd.get("pages")),
    rating: Number(fd.get("rating")),
    status: fd.get("status"),
    description: fd.get("description").trim(),
  };

  const errors = validate(data);
  showErrors(errors);
  if (Object.keys(errors).length > 0) {
    form.querySelector(".invalid").focus();
    return;
  }

  const editingId = Number(fd.get("id"));
  if (editingId) {
    const book = books.find((b) => b.id === editingId);
    Object.assign(book, data);                // ghi đè các thuộc tính đã sửa
    if (book.status === "done") book.pagesRead = book.pages;
    toast(`Đã cập nhật “${book.title}”`);
  } else {
    const newBook = {
      id: Date.now(),                         // id đơn giản, không trùng
      ...data,
      pagesRead: data.status === "done" ? data.pages : 0,
      color: COVER_COLORS[books.length % COVER_COLORS.length],
    };
    books.push(newBook);
    toast(`Đã thêm “${newBook.title}” vào tủ sách`);
  }

  form.reset();                               // kích hoạt luôn sự kiện reset bên dưới
  refresh();
  document.querySelector("#shelf").scrollIntoView();
});

function startEdit(book) {
  form.elements.id.value = book.id;
  form.elements.title.value = book.title;
  form.elements.author.value = book.author;
  form.elements.category.value = book.category;
  form.elements.year.value = book.year ?? "";
  form.elements.pages.value = book.pages;
  form.elements.rating.value = book.rating;
  form.elements.status.value = book.status;   // RadioNodeList: chọn đúng radio
  form.elements.description.value = book.description || "";
  ratingOutput.textContent = book.rating;
  descCount.textContent = descInput.value.length;

  formTitle.textContent = `Sửa sách: ${book.title}`;
  submitBtn.textContent = "✓ Lưu thay đổi";
  showErrors({});
  document.querySelector("#book-form-section").scrollIntoView();
  form.elements.title.focus();
}

// Nút "Làm mới form" (type=reset) → quay về chế độ thêm mới
form.addEventListener("reset", () => {
  // reset chạy TRƯỚC khi trình duyệt xóa giá trị → chờ một nhịp rồi mới cập nhật
  setTimeout(() => {
    form.elements.id.value = "";
    formTitle.textContent = "Thêm sách mới";
    submitBtn.textContent = "＋ Thêm vào tủ sách";
    ratingOutput.textContent = ratingInput.value;
    descCount.textContent = descInput.value.length;
    showErrors({});
  });
});

/* ---------- BƯỚC 27 · Thông báo toast tự ẩn ---------- */
let toastTimer;
function toast(message) {
  toastBox.textContent = message;
  toastBox.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastBox.hidden = true), 2500);
}

/* ---------- BƯỚC 28 + 29 · Gọi Public API: Open Library ---------- */
const exploreForm = document.querySelector("#explore-form");
const exploreInput = document.querySelector("#explore-input");
const exploreState = document.querySelector("#explore-state");
const exploreList = document.querySelector("#explore-list");
let exploreResults = [];

exploreForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const keyword = exploreInput.value.trim();
  if (!keyword) return;

  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(keyword)}&limit=8&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i`;
  exploreList.innerHTML = "";
  exploreState.hidden = false;
  exploreState.className = "state loading";
  exploreState.innerHTML = `<div class="spinner"></div><p>Đang gọi Open Library…</p>`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();           // { numFound, docs: [...] }

    exploreResults = json.docs.map((doc) => ({
      title: doc.title,
      author: doc.author_name ? doc.author_name[0] : "Không rõ",
      year: doc.first_publish_year ?? null,
      pages: doc.number_of_pages_median ?? 200,
      coverId: doc.cover_i,
    }));

    if (exploreResults.length === 0) {
      exploreState.className = "state";
      exploreState.innerHTML = `<p>Không tìm thấy sách nào cho “${escapeHTML(keyword)}”.</p>`;
      return;
    }
    exploreState.hidden = true;
    exploreList.innerHTML = exploreResults.map((item, index) => `
      <li>
        ${item.coverId
          ? `<img src="https://covers.openlibrary.org/b/id/${item.coverId}-S.jpg" alt="Bìa ${escapeHTML(item.title)}" loading="lazy">`
          : `<span class="no-cover">📖</span>`}
        <div class="info">
          <strong>${escapeHTML(item.title)}</strong>
          <span>${escapeHTML(item.author)} · ${item.year ?? "—"}</span>
        </div>
        <button class="btn btn-ghost btn-small" type="button" data-index="${index}">＋ Thêm</button>
      </li>`).join("");
  } catch (error) {
    exploreState.className = "state error";
    exploreState.innerHTML = `<p>⚠ Không gọi được API (${error.message}). Kiểm tra kết nối Internet rồi thử lại.</p>`;
  }
});

exploreList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-index]");
  if (!button) return;
  const item = exploreResults[Number(button.dataset.index)];

  books.push({
    id: Date.now(),
    title: item.title,
    author: item.author,
    category: "Công nghệ",
    year: item.year,
    pages: item.pages,
    pagesRead: 0,
    status: "want",
    rating: 0,
    color: COVER_COLORS[books.length % COVER_COLORS.length],
    description: "Thêm từ Open Library.",
  });
  button.disabled = true;
  button.textContent = "✓ Đã thêm";
  refresh();
  toast(`Đã thêm “${item.title}” vào tủ sách`);
});

/* ---------- Khôi phục dữ liệu gốc ---------- */
document.querySelector("#reset-data").addEventListener("click", () => {
  if (!confirm("Xóa mọi thay đổi và tải lại dữ liệu gốc từ books.json?")) return;
  localStorage.removeItem(STORAGE_KEY);
  loadBooks();
});

/* ---------- BƯỚC 14 · Khởi động ứng dụng ---------- */
if (loadFromStorage()) {
  refresh();
} else {
  loadBooks();
}

/* ---------- F1 · Chế độ tối, nhớ lựa chọn ---------- */
const THEME_KEY = "readnest.theme";
document.body.classList.toggle("dark", localStorage.getItem(THEME_KEY) === "dark");
document.querySelector("#theme-btn").addEventListener("click", () => {
  const isDark = document.body.classList.toggle("dark");
  localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
});

/* ---------- F2 · Cập nhật tiến độ đọc ---------- */
function addProgress(book) {
  book.pagesRead = Math.min(book.pages, book.pagesRead + 10);
  if (book.pagesRead === book.pages) book.status = "done";
  refresh();
  toast(`“${book.title}”: ${book.pagesRead}/${book.pages} trang`);
}

/* ---------- F3 · Phím tắt / và Esc ---------- */
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !event.target.matches("input, textarea, select")) {
    event.preventDefault();
    searchInput.focus();
  } else if (event.key === "Escape" && event.target === searchInput) {
    event.preventDefault();
    searchInput.value = "";
    filters.keyword = "";
    renderBooks();
  }
});

/* ---------- F5 · Lọc theo năm và số sao ---------- */
[["#year-from", "yearFrom"], ["#year-to", "yearTo"], ["#min-rating", "minRating"]].forEach(([selector, key]) => {
  document.querySelector(selector).addEventListener("input", (event) => {
    filters[key] = event.target.value;
    renderBooks();
  });
});

/* ---------- F6 · Phân trang ---------- */
document.querySelector("#prev-page").addEventListener("click", () => { page--; renderBooks(); });
document.querySelector("#next-page").addEventListener("click", () => { page++; renderBooks(); });
