
import { PRODUCTS } from "./data.js";

const app = document.getElementById("app");

const API_BASE = "https://vexmartbot.onrender.com";
const TOKEN_KEY = "vexmart-auth-token";

const icons = {
  1: "🪨",
  2: "🍃",
  3: "🪄",
  4: "🫙"
};

let balance = null;
let currency = "VXC";
let username = "";
let telegramName = "";

let cart = [];
let page = "home";
let purchases = [];

let authMessage = "Подключи Telegram, чтобы загрузить свой настоящий баланс.";
let authError = false;
let authBusy = false;
let botLink = "";
let loginTimer = null;

let storeName = "";
let storeBusy = false;
let storeMessage = "";
let storeError = false;
let myStore = null;

let token = localStorage.getItem(TOKEN_KEY) || "";

try {
  const saved = JSON.parse(
    localStorage.getItem("vexmart-purchases") || "[]"
  );
  purchases = Array.isArray(saved) ? saved : [];
} catch {
  purchases = [];
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function money(value) {
  if (value === null || value === undefined) {
    return "— VXC";
  }

  return `${Number(value).toLocaleString("ru-RU")} ${currency}`;
}

function save() {
  localStorage.setItem(
    "vexmart-purchases",
    JSON.stringify(purchases)
  );
}

async function apiRequest(path, options = {}) {
  const headers = {
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Сервер вернул некорректный ответ.");
  }

  if (!response.ok || data.ok === false) {
    const error = new Error(
      data.message || data.error || `Ошибка ${response.status}`
    );

    error.status = response.status;
    error.code = data.error;
    error.store = data.store || null;

    throw error;
  }

  return data;
}

function stopLoginPolling() {
  if (loginTimer) {
    clearTimeout(loginTimer);
    loginTimer = null;
  }
}

function clearAuth() {
  token = "";
  balance = null;
  username = "";
  telegramName = "";
  myStore = null;
  storeName = "";
  storeMessage = "";

  localStorage.removeItem(TOKEN_KEY);
}

async function loadWallet() {
  if (!token) return false;

  try {
    const data = await apiRequest("/api/wallet");

    balance = Number(data.wallet.balance);
    currency = data.wallet.currency || "VXC";

    telegramName =
      data.user.first_name ||
      data.user.username ||
      "Пользователь Telegram";

    username = data.user.username || "";

    authMessage = "Telegram подключён. Баланс загружен с сервера.";
    authError = false;

    render();
    return true;
  } catch (error) {
    if (error.status === 401 || error.status === 409) {
      clearAuth();

      authMessage =
        "Сессия недействительна. Подключи Telegram заново.";
    } else {
      authMessage =
        `Не удалось загрузить баланс: ${error.message}`;
    }

    authError = true;
    render();
    return false;
  }
}

async function checkExistingSession() {
  if (!token) {
    render();
    return;
  }

  authMessage = "Проверяем авторизацию...";
  render();

  try {
    await apiRequest("/api/auth/me");
    await loadWallet();
  } catch {
    clearAuth();
    authMessage = "Нужно снова подключить Telegram.";
    authError = true;
    render();
  }
}

async function connectTelegram() {
  if (authBusy) return;

  authBusy = true;
  authError = false;
  botLink = "";
  authMessage = "Создаём ссылку для входа...";
  render();

  stopLoginPolling();

  try {
    const data = await apiRequest(
      "/api/auth/telegram/start",
      { method: "POST" }
    );

    if (!data.bot_link) {
      throw new Error("Сервер не вернул ссылку Telegram.");
    }

    const parsedLink = new URL(data.bot_link);
    const startPayload = parsedLink.searchParams.get("start");

    if (!startPayload || !startPayload.startsWith("auth_")) {
      throw new Error("Некорректная ссылка авторизации.");
    }

    const challenge = startPayload.slice(5);

    botLink = data.bot_link;
    authBusy = false;

    authMessage =
      "Открой Telegram-бота по ссылке ниже и подтверди вход. После подтверждения баланс загрузится автоматически.";

    render();

    const tg = window.Telegram?.WebApp;

    if (tg && typeof tg.openTelegramLink === "function") {
      tg.openTelegramLink(botLink);
    }

    pollTelegramLogin(challenge, Number(data.expires_in) || 300);
  } catch (error) {
    authBusy = false;
    authError = true;
    authMessage = `Не удалось начать вход: ${error.message}`;
    render();
  }
}

function pollTelegramLogin(challenge, expiresIn) {
  stopLoginPolling();

  const startedAt = Date.now();

  async function check() {
    const elapsed = (Date.now() - startedAt) / 1000;

    if (elapsed >= expiresIn) {
      authBusy = false;
      authError = true;
      authMessage =
        "Время входа истекло. Нажми кнопку и запроси новую ссылку.";
      botLink = "";
      render();
      return;
    }

    try {
      const data = await apiRequest(
        `/api/auth/telegram/status?challenge=${encodeURIComponent(challenge)}`
      );

      if (data.confirmed && data.token) {
        stopLoginPolling();

        token = data.token;
        localStorage.setItem(TOKEN_KEY, token);

        authBusy = false;
        botLink = "";

        authMessage = "Вход подтверждён! Загружаем баланс...";
        render();

        const loaded = await loadWallet();

        if (loaded) {
          page = "profile";
          render();
        }

        return;
      }

      authMessage =
        "Ждём подтверждения в Telegram-боте...";
      authBusy = true;
      render();
    } catch (error) {
      stopLoginPolling();

      authBusy = false;
      authError = true;

      if (error.status === 410) {
        authMessage =
          "Ссылка входа истекла или уже использована. Запроси новую.";
      } else {
        authMessage =
          `Ошибка проверки входа: ${error.message}`;
      }

      botLink = "";
      render();
      return;
    }

    loginTimer = setTimeout(check, 2500);
  }

  loginTimer = setTimeout(check, 1500);
}

async function logout() {
  stopLoginPolling();

  if (token) {
    try {
      await apiRequest("/api/auth/logout", {
        method: "POST"
      });
    } catch {
      // Локально завершаем сессию даже при сетевой ошибке.
    }
  }

  clearAuth();

  authBusy = false;
  authError = false;
  botLink = "";
  authMessage = "Ты вышел из аккаунта.";

  render();
}

function authPanel() {
  return `
    <article class="product-card" style="margin-bottom:16px">
      <h3>🔐 Аккаунт VexMart</h3>

      <p class="muted" style="margin-top:10px">
        ${escapeHTML(authMessage)}
      </p>

      ${
        token && balance !== null
          ? `
            <p style="margin-top:12px">
              <strong>${escapeHTML(telegramName)}</strong>
            </p>

            <button class="primary-button"
              style="margin-top:12px"
              onclick="VexMart.refreshBalance()">
              Обновить баланс
            </button>

            <button class="primary-button"
              style="margin-top:8px"
              onclick="VexMart.logout()">
              Выйти
            </button>
          `
          : `
            ${
              botLink
                ? `
                  <a class="primary-button"
                    style="display:block;text-align:center;text-decoration:none;margin-top:12px"
                    href="${escapeHTML(botLink)}"
                    target="_blank"
                    rel="noopener">
                    Открыть Telegram-бота
                  </a>
                `
                : ""
            }

            <button class="primary-button"
              style="margin-top:12px"
              onclick="VexMart.connectTelegram()"
              ${authBusy ? "disabled" : ""}>
              ${authBusy ? "Ожидание..." : "Войти через Telegram"}
            </button>
          `
      }
    </article>
  `;
}

function storePanel() {
  if (!token || balance === null) {
    return `
      <article class="product-card" style="margin-top:12px">
        <h3>🏪 Мой магазин</h3>
        <p class="muted" style="margin-top:8px">
          Подключи Telegram, чтобы создать свой магазин.
        </p>
      </article>
    `;
  }

  if (myStore) {
    return `
      <article class="product-card" style="margin-top:12px">
        <h3>🏪 Мой магазин</h3>
        <p style="margin-top:10px"><strong>${escapeHTML(myStore.name)}</strong></p>
        <p class="muted" style="margin-top:6px">
          Статус: ${escapeHTML(myStore.status || "open")}
        </p>
        <p class="muted" style="margin-top:8px">
          Магазин создан. Следующим этапом добавим управление магазином и товарами.
        </p>
      </article>
    `;
  }

  return `
    <article class="product-card" style="margin-top:12px">
      <h3>🏪 Создать магазин</h3>

      <p class="muted" style="margin-top:8px">
        Создай свой магазин VexMart. Название — от 1 до 100 символов.
        На один аккаунт можно создать один магазин.
      </p>

      <input
        id="vexmart-store-name"
        type="text"
        maxlength="100"
        placeholder="Название магазина"
        value="${escapeHTML(storeName)}"
        style="box-sizing:border-box;width:100%;margin-top:12px;padding:12px;border-radius:10px;border:1px solid var(--border,#444);background:var(--card,#171717);color:inherit;font:inherit"
        oninput="VexMart.setStoreName(this.value)"
        ${storeBusy ? "disabled" : ""}
      >

      ${
        storeMessage
          ? `
            <p class="${storeError ? "error" : "muted"}"
              style="margin-top:10px;color:${storeError ? "var(--red,#e05252)" : "var(--green,#45b36b)"}">
              ${escapeHTML(storeMessage)}
            </p>
          `
          : ""
      }

      <button class="primary-button"
        style="margin-top:12px;width:100%"
        onclick="VexMart.createStore()"
        ${storeBusy ? "disabled" : ""}>
        ${storeBusy ? "Создаём магазин..." : "Создать магазин"}
      </button>
    </article>
  `;
}

function productCard(product) {
  return `
    <article class="product-card">
      <div class="product-image">
        ${icons[product.id] || "📦"}
      </div>

      <div class="product-name">
        ${escapeHTML(product.name)}
      </div>

      <div class="product-description">
        ${escapeHTML(product.description)}
      </div>

      <div class="product-price">
        ${money(product.price)}
      </div>

      <button class="primary-button"
        onclick="VexMart.addToCart(${Number(product.id)})">
        В корзину
      </button>
    </article>
  `;
}

function header() {
  return `
    <header class="header">
      <div class="logo">VEXMART</div>
      <div class="balance">◆ ${money(balance)}</div>
    </header>
  `;
}

function navigation() {
  const items = [
    ["home", "⌂", "Главная"],
    ["catalog", "▦", "Каталог"],
    ["cart", "🛒", "Корзина"],
    ["profile", "●", "Профиль"]
  ];

  return `
    <nav class="bottom-nav">
      ${items.map(([id, icon, name]) => `
        <button class="nav-button ${page === id ? "active" : ""}"
          onclick="VexMart.navigate('${id}')">
          <div>${icon}</div>
          ${name}
        </button>
      `).join("")}
    </nav>
  `;
}

function homePage() {
  return `
    <section class="section">
      <h2 class="section-title">Добро пожаловать!</h2>
      <p class="muted">
        VexMart — твой виртуальный маркетплейс.
      </p>
    </section>

    <section class="section">
      ${authPanel()}
    </section>

    <section class="section">
      <h2 class="section-title">Популярные товары</h2>

      <div class="product-grid">
        ${PRODUCTS.slice(0, 4).map(productCard).join("")}
      </div>
    </section>
  `;
}

function catalogPage() {
  return `
    <section class="section">
      <h2 class="section-title">Каталог</h2>

      <div class="product-grid">
        ${PRODUCTS.map(productCard).join("")}
      </div>
    </section>
  `;
}

function cartPage() {
  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  return `
    <section class="section">
      <h2 class="section-title">Корзина</h2>

      <p class="muted">Баланс: ${money(balance)}</p>

      ${
        cart.length
          ? cart.map(item => `
              <article class="product-card" style="margin-top:12px">
                <div class="product-name">
                  ${icons[item.id] || "📦"}
                  ${escapeHTML(item.name)}
                </div>

                <div class="product-description">
                  ${item.quantity} шт. × ${money(item.price)}
                </div>

                <div class="product-price">
                  ${money(item.price * item.quantity)}
                </div>

                <button class="primary-button"
                  onclick="VexMart.removeFromCart(${Number(item.id)})">
                  Удалить
                </button>
              </article>
            `).join("")
          : `
              <div class="empty-state">
                Корзина пока пуста
              </div>
            `
      }

      <div style="margin-top:20px">
        <h3>Итого: ${money(total)}</h3>

        <p class="muted" style="margin:10px 0">
          Серверное оформление покупок пока не подключено.
        </p>

        <button class="primary-button" disabled>
          Покупки скоро появятся
        </button>
      </div>
    </section>
  `;
}

function profilePage() {
  const spent = purchases.reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );

  return `
    <section class="section">
      <h2 class="section-title">Мой профиль</h2>

      ${authPanel()}
      ${storePanel()}

      <article class="product-card">
        <p class="muted">Мой баланс</p>

        <h2 style="color:var(--green);margin-top:8px">
          ${money(balance)}
        </h2>
      </article>

      <article class="product-card" style="margin-top:12px">
        <h3>Мои покупки</h3>

        <p class="muted" style="margin-top:8px">
          Всего покупок: ${purchases.length}
        </p>
      </article>

      <article class="product-card" style="margin-top:12px">
        <h3>Статистика</h3>

        <p class="muted" style="margin-top:8px">
          Потрачено: ${money(spent)}
        </p>
      </article>

      <article class="product-card" style="margin-top:12px">
        <h3>История покупок</h3>

        ${
          purchases.length
            ? purchases.slice().reverse().map(item => `
                <p class="muted" style="margin-top:10px">
                  ${escapeHTML(item.date)} — ${money(item.total)}
                </p>
              `).join("")
            : `
                <p class="muted" style="margin-top:8px">
                  Покупок пока нет
                </p>
              `
        }
      </article>
    </section>
  `;
}

function render() {
  const pages = {
    home: homePage,
    catalog: catalogPage,
    cart: cartPage,
    profile: profilePage
  };

  app.innerHTML =
    header() +
    (pages[page] || homePage)() +
    navigation();
}

const VexMart = {
  navigate(nextPage) {
    page = nextPage;
    render();
  },

  addToCart(id) {
    const product = PRODUCTS.find(item => item.id === id);
    if (!product) return;

    const existing = cart.find(item => item.id === id);

    if (existing) {
      existing.quantity++;
    } else {
      cart.push({
        ...product,
        quantity: 1
      });
    }

    render();
  },

  removeFromCart(id) {
    cart = cart.filter(item => item.id !== id);
    render();
  },

  connectTelegram,

  async refreshBalance() {
    authMessage = "Обновляем баланс...";
    render();
    await loadWallet();
  },

  setStoreName(value) {
    storeName = String(value || "").slice(0, 100);
  },

  async createStore() {
    if (!token) {
      storeMessage = "Сначала подключи Telegram.";
      storeError = true;
      render();
      return;
    }

    const name = storeName.trim();

    if (!name) {
      storeMessage = "Введи название магазина.";
      storeError = true;
      render();
      return;
    }

    if (name.length > 100) {
      storeMessage = "Название не должно быть длиннее 100 символов.";
      storeError = true;
      render();
      return;
    }

    if (storeBusy) return;

    storeBusy = true;
    storeMessage = "Отправляем запрос серверу...";
    storeError = false;
    render();

    try {
      const data = await apiRequest("/api/stores", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ name })
      });

      myStore = data.store || { name };
      storeName = "";
      storeMessage = data.message || "Магазин успешно создан!";
      storeError = false;
    } catch (error) {
      if (error.code === "store_already_exists") {
        myStore = error.store || null;
        storeMessage = myStore
          ? `У тебя уже есть магазин «${myStore.name}».`
          : "У тебя уже есть магазин. Второй создать нельзя.";
      } else if (error.code === "unauthorized" || error.status === 401) {
        storeMessage = "Сессия истекла. Подключи Telegram заново.";
      } else if (error.code === "telegram_user_not_found") {
        storeMessage = "Аккаунт Telegram не найден в базе. Напиши /start боту и попробуй снова.";
      } else if (error.code === "too_many_attempts") {
        storeMessage = "Слишком много попыток. Подожди немного и попробуй снова.";
      } else {
        storeMessage = `Не удалось создать магазин: ${error.message}`;
      }

      storeError = !myStore;
    } finally {
      storeBusy = false;
      render();
    }
  },

  logout
};

window.VexMart = VexMart;

const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
}

render();
checkExistingSession();
