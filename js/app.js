const API = "https://vexmartbot.onrender.com", KEY = "vexmart-auth-token";
const app = document.getElementById("app");
let token = localStorage.getItem(KEY) || "", wallet = null, page = "catalog";
let stores = null, store = null, products = [], orders = null;
let message = "", link = "", busy = false;
const cart = new Map();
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
  catch (e) { if (e.status === 401) { token = ""; wallet = null; localStorage.removeItem(KEY); } }
}
const btn = (text, call, off) => `<button class="primary-button" onclick="VexMart.${call}" ${off || busy ? "disabled" : ""}>${text}</button>`;
const card = html => `<article class="product-card" style="margin-bottom:12px">${html}</article>`;
const input = (id, hint) => `<input id="${id}" placeholder="${hint}" style="width:100%;padding:12px;margin:8px 0;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text)">`;
const needLogin = () => card(`<p>Войдите, чтобы продолжить.</p>${link ? `<p><a style="color:var(--green)" href="${esc(link)}" target="_blank">Открыть бота и подтвердить</a></p>` : ""}${btn("Войти через Telegram", "login()")}`);

const STATUS = { queued: "ждёт открытия магазина", pending: "ждёт продавца", accepted: "принят", delivered: "доставлен", completed: "получен", done: "получен", cancelled: "отменён", rejected: "отклонён" };
const pages = {
  catalog() {
    if (store) return btn("⬅️ Магазины", "back()") + `<h2 class="section-title">${esc(store.name)}</h2>` +
      (products.map(p => card(`<b>${esc(p.name)}</b><p class="muted">${esc(p.description)}</p><p>${Number(p.price)} VXC</p>${btn("В корзину", `add(${Number(p.id)})`)}`)).join("") || `<p class="muted">Товаров пока нет.</p>`);
    return `<h2 class="section-title">Магазины</h2>` + (stores ? stores.map(s => card(`<b>${esc(s.name)}</b><p class="muted">${esc(s.description)}</p>${btn(s.status === "closed" ? "Смотреть (закрыт)" : "Открыть", `open(${Number(s.id)})`)}`)).join("") : btn("Загрузить магазины", "go('catalog')"));
  },
  cart() {
    const items = [...cart.values()], total = items.reduce((a, i) => a + i.price * i.qty, 0);
    return `<h2 class="section-title">Корзина</h2>` + items.map(i => card(`<b>${esc(i.name)}</b><p>${i.qty} × ${Number(i.price)} VXC</p>${btn("Убрать", `remove(${Number(i.id)})`)}`)).join("") +
      (items.length ? `<p>Итого: ${total} VXC</p>` + (token ? btn("💳 Оформить заказ", "buy()") : needLogin()) : `<p class="muted">Корзина пуста.</p>`);
  },
  orders() {
    if (!token) return `<h2 class="section-title">Заказы</h2>` + needLogin();
    return `<h2 class="section-title">Мои заказы</h2>` + ((orders || []).map(o => card(`<b>Заказ #${Number(o.id)}</b><p class="muted">${esc(STATUS[o.status] || o.status)}, ${Number(o.total_price)} VXC</p>${["pending", "queued"].includes(o.status) ? btn("Отменить", `order(${Number(o.id)},'cancel')`) : ""}${o.status === "delivered" ? btn("Подтвердить получение", `order(${Number(o.id)},'confirm')`) : ""}`)).join("") || `<p class="muted">Заказов пока нет.</p>`);
  },
  profile() {
    if (!wallet) return `<h2 class="section-title">Профиль</h2>` + needLogin();
    return `<h2 class="section-title">${esc(wallet.first_name || wallet.username)}</h2>` +
      card(`<h3>💸 Перевести VXC</h3>${input("to", "@username или Telegram ID")}${input("sum", "Сумма")}${btn("Перевести", "send()")}`) +
      card(`<h3>🏪 Создать магазин</h3>${input("shop", "Название")}${btn("Создать", "create()")}`) + btn("Выйти", "logout()");
  }
};
function render() {
  const nav = [["catalog", "▦ Каталог"], ["cart", `🛒 Корзина ${cart.size || ""}`], ["orders", "📦 Заказы"], ["profile", "● Профиль"]];
  app.innerHTML = `<header class="header"><div class="logo">VEXMART</div><div class="balance">◆ ${wallet ? Number(wallet.balance) : "—"} VXC</div></header>
    <section class="section">${message ? `<p role="status">${esc(message)}</p>` : ""}${pages[page]()}</section>
    <nav class="bottom-nav">${nav.map(([id, name]) => `<button class="nav-button ${page === id ? "active" : ""}" onclick="VexMart.go('${id}')">${name}</button>`).join("")}</nav>`;
}
const val = id => document.getElementById(id).value.trim();

window.VexMart = {
  go(next) {
    page = next; message = ""; render();
    if (next === "catalog" && !store) act(async () => { stores = (await api("/api/stores")).stores; });
    if (next === "orders" && token) act(async () => { orders = (await api("/api/orders")).orders; });
  },
  open: id => act(async () => { const j = await api(`/api/stores/${id}/products`); store = j.store; products = j.products; }),
  back() { store = null; VexMart.go("catalog"); },
  add(id) { const p = products.find(x => x.id === id), item = cart.get(id) || { ...p, qty: 0 }; item.qty++; cart.set(id, item); message = `Добавлено: ${p.name}`; render(); },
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
  create() { const name = val("shop"); if (name) act(async () => { await api("/api/stores", { name }); stores = null; message = "Магазин создан."; }); },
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
loadWallet().then(render);
