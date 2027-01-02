const API = "https://vexmartbot.onrender.com", KEY = "vexmart-auth-token";
const app = document.getElementById("app");
let token = localStorage.getItem(KEY) || "", wallet = null, page = "catalog";
let stores = null, store = null, products = [], orders = null, shop = null, all = null, more = null, cat = 0, inbox = null, admin = null, draft = null, editing = null, places = null, team = null, photos = {}, picked = "", info = "";
let message = "", link = "", busy = false;
const cart = new Map();
let trail = [], last = null, goingBack = false, enterUntil = 0;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

async function api(path, body, method = body ? "POST" : "GET") {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body) headers["Content-Type"] = "application/json";
  const r = await fetch(API + path, { method, headers, body: body && JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok || !j.ok) throw Object.assign(new Error(j.message || j.error || r.status), { status: r.status });
  return j;
}
async function act(job) {
  if (busy) return;
  busy = true; message = ""; render();
  try { await job(); } catch (e) { message = `Не получилось: ${e.message}`; }
  busy = false; render();
}
async function loadWallet() {
  if (!token) return;
  try { const j = await api("/api/wallet"); wallet = { ...j.user, balance: j.wallet.balance }; }
  catch (e) { if (e.status === 401) { token = ""; wallet = null; shop = null; orders = null; more = null; localStorage.removeItem(KEY); } }
}
const btn = (text, call, off) => `<button class="primary-button" onclick="VexMart.${call}" ${off || busy ? "disabled" : ""}>${text}</button>`;
const card = html => `<article class="product-card" style="margin-bottom:12px">${html}</article>`;
const input = (id, hint) => `<input id="${id}" placeholder="${hint}" style="width:100%;padding:12px;margin:8px 0;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text)">`;
const needLogin = () => card(`<p>Войдите, чтобы продолжить.</p>${link ? `<p><a style="color:var(--green)" href="${esc(link)}" target="_blank">Открыть бота и подтвердить</a></p>` : ""}${btn("Войти через Telegram", "login()")}`);

const STATUS = { queued: "ждёт открытия магазина", pending: "ждёт продавца", accepted: "принят", delivered: "доставлен", completed: "получен", done: "получен", cancelled: "отменён", rejected: "отклонён" };
const item = p => card(`<div class="product-image">${photos[p.id] ? `<img src="${esc(photos[p.id])}" alt="" style="width:100%;height:100%;object-fit:cover">` : "🎁"}</div><b>${esc(p.name)}</b><p class="muted">${esc(p.description)}</p><p class="price">${Number(p.price)} VXC</p>${btn("В корзину", `add(${Number(p.id)})`)}${token ? btn(more?.favorites.includes(p.id) ? "❤️" : "🤍", `extra('favorite',${Number(p.id)})`) + btn("⭐ Оценить", `rate(${Number(p.id)})`) : ""}${token ? btn("💬 Спросить", `write('ask',${Number(p.id)})`) + btn("✍️ Отзыв", `write('review',${Number(p.id)})`) : ""}${btn("📖 Отзывы", `read('reviews',${Number(p.id)})`)}`);
const grid = list => list.length ? `<div class="product-grid">${list.map(item).join("")}</div>` : `<p class="muted">Здесь пока пусто.</p>`;
const list = (title, rows, line) => `<details><summary class="price">${title} (${rows.length})</summary>${card(rows.map(x => `<p>${line(x)}</p>`).join("") || "Пусто")}</details>`;
const pages = {
  team: () => `<h2 class="section-title">👥 Команда</h2>` + (!team ? `<p class="muted">${busy ? "Загружаю…" : "Нет данных."}</p>` :
    team.requests.map(q => card(`<p>Магазин #${Number(q.store)}, от ${Number(q.from)}</p>${btn("Принять", `teamAction('accept',${Number(q.id)})`)}${btn("Отклонить", `teamAction('reject',${Number(q.id)})`)}`)).join("") +
    (team.stats ? card(`<h3>📊 Статистика</h3><p>Заказов: ${team.stats.orders}<br>Выполнено: ${team.stats.done}<br>Выручка: ${team.stats.revenue} VXC</p>`) + card(`<h3>Продавцы</h3>${team.sellers.map(x => `<p>${Number(x)}</p>`).join("") || "<p>Пока никого</p>"}${input("friend", "Telegram ID друга")}${btn("Пригласить", "invite()")}`) + btn("🗑 Удалить магазин", "deleteStore()") : "")),
  map: () => `<h2 class="section-title">🗺 Магазины на карте</h2>${btn("📍 Сначала ближайшие", "nearby()")}` + ((places || []).map(s => card(`<b>${esc(s.name)}</b><p><a style="color:var(--green)" target="_blank" href="https://www.openstreetmap.org/?mlat=${Number(s.latitude)}&mlon=${Number(s.longitude)}#map=17/${Number(s.latitude)}/${Number(s.longitude)}">Показать на карте</a></p>${btn("Открыть магазин", `open(${Number(s.id)})`)}`)).join("") || `<p class="muted">${busy ? "Загружаю…" : "Магазинов с адресом пока нет."}</p>`),
  edit: () => `<h2 class="section-title">${editing.action === "store" ? "Мой магазин" : "Товар"}</h2><p class="muted">Заполните только то, что хотите изменить.</p>${input("ename", "Новое название")}${input("edesc", "Новое описание")}${editing.action === "product" ? input("eprice", "Новая цена") + input("cashback", "Кэшбэк в VXC") + card(`<label class="primary-button" style="display:block;text-align:center">📷 Загрузить фото товара<input type="file" accept="image/*" hidden onchange="VexMart.pick(this.files[0])"></label><img id="preview" alt="Выбранное фото" hidden style="width:100%;margin-top:8px;border-radius:12px">${btn("✅ Готово", "upload()")}<p id="photoNote" class="muted"></p>`) + `<select id="category" class="search" aria-label="Категория"><option value="">Категория без изменений</option>${(all?.categories || []).map(c => `<option value="${Number(c.id)}">${esc(c.name)}</option>`).join("")}</select>` : ""}${btn("Сохранить", "saveEdit()")}${btn("Отмена", "go('seller')")}`,
  info: () => card(`<p style="white-space:pre-wrap">${esc(info)}</p>`),
  write: () => `<h2 class="section-title">${esc(draft.title)}</h2>${input("text", "Ваш текст")}${btn("Отправить", "sendText()")}${btn("Отмена", "go('catalog')")}`,
  inbox: () => `<h2 class="section-title">💬 Вопросы</h2>` + ((inbox?.questions || []).map(q => card(`<b>${esc(q.question)}</b><p class="muted">${esc(q.answer || "Ждёт ответа")}</p>${q.can_answer ? btn("Ответить", `write('answer',${Number(q.id)})`) : ""}`)).join("") || `<p class="muted">Вопросов пока нет.</p>`),
  admin: () => !admin ? `<p class="muted">${busy ? "Загружаю…" : "Нет данных."}</p>` : `<h2 class="section-title">🛠 Админка</h2>` + card(`<p>Пользователи: ${admin.counts.users}<br>Магазины: ${admin.counts.stores}<br>Товары: ${admin.counts.products}<br>Заказы: ${admin.counts.orders}</p>`) +
    (admin.super ? card(`<h3>💰 Разовая зарплата</h3>${input("who", "Telegram ID админа")}${input("pay", "Сумма")}${btn("Выдать", "salary()")}<select id="period" class="search" aria-label="Период"><option value="daily">Каждый день (09:00)</option><option value="weekly">Каждую неделю (1 09:00, где 1 = пн)</option><option value="monthly">Каждый месяц (число, напр. 15)</option></select>${input("when", "Когда, время омское")}${btn("Создать расписание", "plan()")}`) + admin.plans.map(p => card(`<b>${Number(p.recipient_id)}: ${Number(p.amount)} VXC</b><p class="muted">${esc(p.period)}, ${p.active ? "включено" : "выключено"}</p>${btn(p.active ? "Выключить" : "Включить", `planAction('plan_toggle',${Number(p.id)})`)}${btn("Удалить", `planAction('plan_delete',${Number(p.id)})`)}${btn("Сумма", `planAmount(${Number(p.id)})`)}`)).join("") + card(`<h3>История</h3>${admin.payments.map(p => `<p>${Number(p.recipient_id)}: ${Number(p.amount)} VXC</p>`).join("")}`) : "") +
    list("👥 Пользователи", admin.users, u => `${Number(u.id)} @${esc(u.username)}: ${Number(u.balance)} VXC`) + list("🏪 Магазины", admin.stores, s => `${esc(s.name)}: ${esc(s.status)}`) +
    list("📦 Товары", admin.products, p => `${esc(p.name)}: ${Number(p.price)} VXC`) + list("🧾 Заказы", admin.orders, o => `#${Number(o.id)} ${esc(STATUS[o.status] || o.status)}, ${Number(o.total_price)} VXC`) + list("🗂 Категории", admin.categories, c => esc(c.name)) +
    card(`<h3>🧪 Проверки</h3>${btn("Диагностика", "check()")}${input("test", "ID товара")}${btn("Тестовая покупка", "testBuy()")}`),
  all() {
    const title = `<h2 class="section-title">Все товары</h2>`;
    if (!all) return title + btn("Загрузить", "go('all')");
    return title + `<input class="search" placeholder="🔎 Найти товар" aria-label="Найти товар" oninput="VexMart.find(this.value)">` +
      `<select class="search" aria-label="Категория" onchange="VexMart.category(this.value)"><option value="0">Все категории</option>${all.categories.map(c => `<option value="${Number(c.id)}" ${c.id === cat ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>` +
      grid(all.products.filter(p => !cat || p.category_id === cat));
  },
  more() {
    if (!token) return `<h2 class="section-title">Ещё</h2>` + needLogin();
    if (!more || !all) return btn("Загрузить", "go('more')");
    return `<h2 class="section-title">❤️ Избранное</h2>${grid(all.products.filter(p => more.favorites.includes(p.id)))}<h2 class="section-title">📋 Задания</h2>` +
      (more.tasks.map(t => card(`<b>${esc(t.task)}</b><p class="price">${Number(t.reward)} VXC</p>${t.completed ? "✅ Получено" : btn("Получить награду", `extra('claim',${Number(t.id)})`)}`)).join("") || `<p class="muted">Откройте «Задания» в боте, и они появятся здесь.</p>`) +
      `<h2 class="section-title">🏆 Достижения</h2>` + more.achievements.map(a => card(`<b>${a.earned ? esc(a.icon || "🏆") : "🔒"} ${esc(a.name)}</b><p class="muted">${esc(a.description)}</p>`)).join("") +
      `<h2 class="section-title">📊 Лидеры по XP</h2>` + card(more.leaders.map((l, i) => `<p>${i + 1}. ${esc(l.name)}: ${Number(l.xp)}</p>`).join("")) +
      [["🛒 Покупатели", more.buyers], ["🏪 Продавцы", more.sellers]].map(([t, rows]) => `<h2 class="section-title">${t}</h2>` + card(rows.map((l, i) => `<p>${i + 1}. ${esc(l.name)}: ${Number(l.count)}</p>`).join(""))).join("");
  },
  catalog() {
    if (store) return `<h2 class="section-title">${esc(store.name)}</h2>` + (token ? btn("💼 Хочу продавать здесь", `teamAction('apply',${Number(store.id)})`) : "") + (token ? card(`<p>Оцените магазин</p>${[1, 2, 3, 4, 5].map(n => btn(n + "★", `rateStore(${n})`)).join("")}`) : "") +
      grid(products);
    return btn("🗺 Карта и рядом", "go('map')") + btn("🗂 Все товары и категории", "go('all')") + `<h2 class="section-title">Магазины</h2><input class="search" placeholder="🔎 Найти магазин" aria-label="Найти магазин" oninput="VexMart.find(this.value)">` + (stores ? stores.map(s => card(`<b>🏪 ${esc(s.name)}</b><p class="muted">${esc(s.description)}</p>${btn(s.status === "closed" ? "Смотреть (закрыт)" : "Открыть", `open(${Number(s.id)})`)}`)).join("") : btn("Загрузить магазины", "go('catalog')"));
  },
  cart() {
    const items = [...cart.values()], total = items.reduce((a, i) => a + i.price * i.qty, 0);
    return `<h2 class="section-title">Корзина</h2>` + items.map(i => card(`<b>${esc(i.name)}</b><p>${i.qty} × ${Number(i.price)} VXC</p>${btn("Убрать", `remove(${Number(i.id)})`)}`)).join("") +
      (items.length ? `<p>Итого: ${total} VXC</p>` + (token ? btn("💳 Оформить заказ", "buy()") : needLogin()) : `<p class="muted">Корзина пуста.</p>`);
  },
  orders() {
    if (!token) return `<h2 class="section-title">Заказы</h2>` + needLogin();
    return `<h2 class="section-title">Мои заказы</h2>` + ((orders || []).map(o => card(`<b>Заказ #${Number(o.id)}</b><p class="muted">${esc(STATUS[o.status] || o.status)}, ${Number(o.total_price)} VXC</p>${["pending", "queued"].includes(o.status) ? btn("Отменить", `order(${Number(o.id)},'cancel')`) : ""}${o.status === "delivered" ? btn("Подтвердить получение", `order(${Number(o.id)},'confirm')`) : ""}${btn("🧾 Чек", `read('receipt',${Number(o.id)})`)}${["completed", "done"].includes(o.status) ? btn("🔁 Повторить", `repeat(${Number(o.id)})`) : ""}`)).join("") || `<p class="muted">Заказов пока нет.</p>`);
  },
  seller() {
    const title = `<h2 class="section-title">Мой магазин</h2>`;
    if (!token) return title + needLogin();
    if (!shop) return title + btn("Загрузить", "go('seller')");
    if (!shop.store) return title + btn("👥 Приглашения", "go('team')") + card(`<p>Магазина пока нет.</p>${input("shop", "Название")}${btn("Создать", "create()")}`);
    return title + card(`<b>${esc(shop.store.name)}</b><p class="muted">${shop.store.open ? "Открыт" : "Закрыт"}</p>${btn(shop.store.open ? "🔴 Закрыть" : "🟢 Открыть", "seller('toggle')")}${btn("✏️ Изменить магазин", "edit('store')")}${btn("👥 Команда и статистика", "go('team')")}`) +
      shop.orders.filter(o => ["queued", "pending", "accepted", "delivered"].includes(o.status)).map(o => card(`<b>Заказ #${Number(o.id)}</b><p class="muted">${esc(STATUS[o.status])}, ${Number(o.total_price)} VXC</p>${o.status === "pending" ? btn("Принять", `seller('accept',${Number(o.id)})`) + " " + btn("Отклонить", `seller('reject',${Number(o.id)})`) : ""}${o.status === "accepted" ? btn("Доставлен", `seller('deliver',${Number(o.id)})`) : ""}`)).join("") +
      card(`<h3>Новый товар</h3>${input("pname", "Название")}${input("pdesc", "Описание")}${input("pprice", "Цена в VXC")}${btn("Добавить", "addProduct()")}`) +
      shop.products.map(p => card(`<b>${esc(p.name)}</b><p>${Number(p.price)} VXC</p>${btn("Удалить", `seller('delete',${Number(p.id)})`)}${btn("✏️ Изменить", `edit('product',${Number(p.id)})`)}`)).join("");
  },
  profile() {
    if (!wallet) return `<h2 class="section-title">Профиль</h2>` + needLogin();
    return `<h2 class="section-title">${esc(wallet.first_name || wallet.username)}</h2>` +
      card(`<h3>💸 Перевести VXC</h3>${input("to", "@username или Telegram ID")}${input("sum", "Сумма")}${btn("Перевести", "send()")}`) +
      btn("💬 Вопросы", "go('inbox')") + btn("🛠 Админка", "go('admin')") + btn("Выйти", "logout()");
  }
};
function render() {
  const key = `${page}:${store?.id || 0}`;
  if (last?.key !== key) {
    if (last && !goingBack) trail.push(last);
    enterUntil = Date.now() + 300;
  }
  last = { key, page, store, products }; goingBack = false;
  const nav = [["catalog", "▦ Каталог"], ["cart", `🛒 Корзина ${cart.size || ""}`], ["orders", "📦 Заказы"], ["seller", "🏪 Продажи"], ["more", "🎯 Ещё"], ["profile", "● Профиль"]];
  app.innerHTML = `<header class="header"><div class="logo">VEXMART <span class="beta">бета</span></div><div class="balance">◆ ${wallet ? Number(wallet.balance) : "—"} VXC</div></header>
    <section class="section ${Date.now() < enterUntil ? "enter" : ""}"><button class="back" onclick="VexMart.navBack()">⬅️ Назад</button>${message ? `<p role="status">${esc(message)}</p>` : ""}${pages[page]()}</section>${busy ? `<div class="loader" role="status">Загрузка<i>.</i><i>.</i><i>.</i></div>` : ""}
    <nav class="bottom-nav">${nav.map(([id, name]) => `<button class="nav-button ${page === id ? "active" : ""}" onclick="VexMart.go('${id}')">${name}</button>`).join("")}</nav>`;
}
const val = id => document.getElementById(id).value.trim();

window.VexMart = {
  go(next) {
    page = next; message = ""; render();
    if (next === "catalog" && !store) act(async () => { stores = (await api("/api/stores")).stores; });
    if (next === "seller" && token) act(async () => { shop = await api("/api/seller"); });
    if (next === "all" || next === "more") act(async () => { all = await api("/api/catalog"); if (token) more = await api("/api/more"); });
    if (next === "team") act(async () => { team = await api("/api/team"); });
    if (next === "map") act(async () => { places = (await api("/api/map")).stores; });
    if (next === "inbox") act(async () => { inbox = await api("/api/inbox"); });
    if (next === "admin") act(async () => { admin = null; admin = await api("/api/admin"); });
    if (next === "orders" && token) act(async () => { orders = (await api("/api/orders")).orders; });
  },
  seller(action, id) {
    if (action === "delete" && !confirm("Удалить товар?")) return;
    act(async () => { await api("/api/seller", { action, id }); shop = await api("/api/seller"); });
  },
  addProduct() {
    const body = { action: "add", name: val("pname"), description: val("pdesc"), price: Number(val("pprice")) };
    if (!body.name || !Number.isInteger(body.price) || body.price < 1) { message = "Укажите название и целую цену."; return render(); }
    act(async () => { await api("/api/seller", body); shop = await api("/api/seller"); message = "Товар добавлен."; });
  },
  open: id => act(async () => { const j = await api(`/api/stores/${id}/products`); store = j.store; products = j.products; }),
  category(value) { cat = Number(value); render(); },
  extra: (action, id, rating) => act(async () => { await api("/api/more", { action, id, rating }); more = await api("/api/more"); await loadWallet(); message = "Готово."; }),
  rate(id) { const n = Number(prompt("Оценка от 1 до 5")); if (n >= 1 && n <= 5) VexMart.extra("rate", id, Math.round(n)); },
  write(action, id) { draft = { action, id, title: { ask: "Вопрос продавцу", answer: "Ответ", review: "Отзыв" }[action] }; page = "write"; message = ""; render(); },
  sendText() {
    const text = val("text");
    if (text) act(async () => { await api("/api/do", { ...draft, text }); page = "catalog"; message = "Отправлено."; });
  },
  read: (action, id) => act(async () => { info = (await api("/api/do", { action, id })).text; page = "info"; }),
  repeat: id => act(async () => { for (const i of (await api("/api/do", { action: "repeat", id })).items) cart.set(i.id, i); page = "cart"; }),
  salary() {
    const to = Number(val("who")), amount = Number(val("pay"));
    if (to && amount > 0 && confirm(`Выдать ${amount} VXC админу ${to}?`)) act(async () => { await api("/api/admin", { to, amount }); admin = await api("/api/admin"); await loadWallet(); message = "Зарплата выдана."; });
  },
  edit(action, id) { picked = ""; editing = { action, id }; page = "edit"; message = ""; render(); },
  saveEdit() {
    const body = { ...editing, name: val("ename"), description: val("edesc"), price: editing.action === "product" ? Number(val("eprice")) || 0 : 0 };
    const extra = editing.action === "product" ? { action: "product_extra", id: editing.id, cashback: val("cashback"), category: val("category") } : null;
    act(async () => {
      if (body.name || body.description || body.price) await api("/api/edit", body);
      if (extra && (extra.cashback || extra.category)) { await api("/api/team", extra); await loadPhotos(); } shop = await api("/api/seller"); all = null; page = "seller"; message = "Сохранено."; });
  },
  rateStore: rating => act(async () => { await api("/api/edit", { action: "rate", id: store.id, rating }); message = "Оценка сохранена."; }),
  nearby() {
    if (!navigator.geolocation) { message = "Геолокация недоступна."; return render(); }
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      const d = s => Math.hypot(s.latitude - c.latitude, (s.longitude - c.longitude) * Math.cos(c.latitude * Math.PI / 180));
      places?.sort((a, b) => d(a) - d(b)); message = "Ближайшие сверху."; render();
    }, () => { message = "Разрешите доступ к геолокации."; render(); });
  },
  plan() {
    const body = { action: "plan_add", to: Number(val("who")), amount: Number(val("pay")), period: document.getElementById("period").value, when: val("when") };
    if (body.to && body.amount > 0 && body.when && confirm(`Создать выплату ${body.amount} VXC для ${body.to}?`)) act(async () => { await api("/api/admin", body); admin = await api("/api/admin"); message = "Расписание создано."; });
  },
  planAction(action, id) {
    if (action === "plan_delete" && !confirm("Удалить расписание?")) return;
    act(async () => { await api("/api/admin", { action, id }); admin = await api("/api/admin"); });
  },
  teamAction: (action, id) => act(async () => { await api("/api/team", { action, id }); if (page === "team") team = await api("/api/team"); message = "Готово."; }),
  invite() { const id = Number(val("friend")); if (id) VexMart.teamAction("invite", id); },
  deleteStore() {
    if (confirm("Удалить магазин и все его товары?")) act(async () => { await api("/api/team", { action: "delete_store" }); shop = stores = store = all = null; page = "catalog"; message = "Магазин удалён."; });
  },
  planAmount(id) { const amount = Number(val("pay")); if (amount > 0) act(async () => { await api("/api/admin", { action: "plan_amount", id, amount }); admin = await api("/api/admin"); message = "Сумма изменена."; }); else { message = "Сначала впишите новую сумму в поле «Сумма»."; render(); } },
  check: () => act(async () => { info = (await api("/api/check")).text; page = "info"; }),
  testBuy() { const id = Number(val("test")); if (id) act(async () => { info = (await api(`/api/check?product=${id}`)).text; page = "info"; }); },
  async pick(file) {
    if (!file) return;
    const note = document.getElementById("photoNote");
    try {
      const bitmap = await createImageBitmap(file), k = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * k); canvas.height = Math.round(bitmap.height * k);
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.8), preview = document.getElementById("preview");
      picked = url.split(",")[1]; preview.src = url; preview.hidden = false; note.textContent = "Нажми «Готово».";
    } catch { picked = ""; note.textContent = "Это фото открыть не получилось, выбери другое."; }
  },
  upload() {
    if (!picked) { document.getElementById("photoNote").textContent = "Сначала выбери фото."; return; }
    act(async () => { await api("/api/photo", { id: editing.id, image: picked }); picked = ""; await loadPhotos(); page = "seller"; message = "Фото загружено."; });
  },
  navBack() {
    const prev = trail.pop() || { page: "catalog", store: null, products: [] };
    goingBack = true; message = "";
    ({ page, store, products } = prev);
    render();
  },
  find(text) {
    const q = text.trim().toLowerCase();
    app.querySelectorAll(".section > article, .product-grid > article").forEach(a => { a.hidden = !a.textContent.toLowerCase().includes(q); });
  },
  back() { store = null; VexMart.go("catalog"); },
  add(id) { const p = [...products, ...(all?.products || [])].find(x => x.id === id), item = cart.get(id) || { ...p, qty: 0 }; item.qty++; cart.set(id, item); message = `Добавлено: ${p.name}`; render(); },
  remove(id) { cart.delete(id); render(); },
  buy: () => act(async () => {
    await api("/api/checkout", { items: [...cart.values()].map(i => ({ product_id: i.id, quantity: i.qty })) });
    cart.clear(); await loadWallet(); message = "Заказ оформлен. Смотрите вкладку «Заказы».";
  }),
  order: (id, action) => act(async () => { await api(`/api/orders/${id}/${action}`, {}); orders = (await api("/api/orders")).orders; await loadWallet(); }),
  send() {
    const to = val("to"), amount = Number(val("sum"));
    if (!to || !Number.isInteger(amount) || amount < 1) { message = "Укажите получателя и целую сумму."; return render(); }
    if (!confirm(`Перевести ${amount} VXC пользователю ${to}?`)) return;
    act(async () => { await api("/api/transfer", { to, amount }); await loadWallet(); message = "Перевод выполнен."; });
  },
  create() { const name = val("shop"); if (name) act(async () => { await api("/api/stores", { name }); stores = null; shop = await api("/api/seller"); message = "Магазин создан."; }); },
  login: () => act(async () => {
    const j = await api("/api/auth/telegram/start", null, "POST");
    link = j.bot_link;
    const challenge = new URL(link).searchParams.get("start").slice(5);
    window.Telegram?.WebApp?.openTelegramLink?.(link);
    let tries = 0;
    const check = async () => {
      try {
        const s = await api(`/api/auth/telegram/status?challenge=${encodeURIComponent(challenge)}`);
        if (s.token) { token = s.token; localStorage.setItem(KEY, token); link = ""; await loadWallet(); return render(); }
      } catch (e) { if (e.status === 410) { link = ""; message = "Ссылка истекла. Войдите ещё раз."; return render(); } }
      if (++tries < 100) setTimeout(check, 3000);
    };
    setTimeout(check, 3000);
  }),
  logout: () => act(async () => { try { await api("/api/auth/logout", null, "POST"); } finally { token = ""; wallet = null; localStorage.removeItem(KEY); } }),
  async refreshBalance() { await loadWallet(); render(); }
};
window.Telegram?.WebApp?.ready();
window.Telegram?.WebApp?.expand();
VexMart.go("catalog");
async function loadPhotos() {
  try { all = await api("/api/catalog"); photos = Object.fromEntries(all.products.filter(p => p.image_url).map(p => [p.id, p.image_url])); render(); } catch (e) { console.warn(e.message); }
}
loadPhotos();
async function autoLogin() {
  const initData = window.Telegram?.WebApp?.initData;
  if (initData) try {
    token = (await api("/api/auth/webapp", { init_data: initData })).token;
    localStorage.setItem(KEY, token);
  } catch (e) { console.warn(e.message); }
  await loadWallet();
  render();
}
autoLogin();
