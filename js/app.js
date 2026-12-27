
import { PRODUCTS, START_BALANCE } from "./data.js";

const app = document.getElementById("app");

let balance = Number(localStorage.getItem("vexmart-balance"));
if (!Number.isFinite(balance) || balance < 0) {
  balance = START_BALANCE;
}

let cart = [];
let currentPage = "home";
let purchases = [];

try {
  purchases = JSON.parse(localStorage.getItem("vexmart-purchases") || "[]");
  if (!Array.isArray(purchases)) purchases = [];
} catch {
  purchases = [];
}

function saveData() {
  localStorage.setItem("vexmart-balance", String(balance));
  localStorage.setItem("vexmart-purchases", JSON.stringify(purchases));
}

function money(value) {
  return `${value} VXC`;
}

function productCard(product) {
  return `
    <article class="product-card">
      <div class="product-image">
        <img
          src="${product.image}"
          alt="${product.name}"
          onerror="this.style.display='none'; this.parentElement.textContent='📦'"
        >
      </div>
      <div class="product-name">${product.name}</div>
      <div class="product-description">${product.description}</div>
      <div class="product-price">${money(product.price)}</div>
      <button class="primary-button" onclick="addToCart(${product.id})">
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
      ${items.map(([page, icon, label]) => `
        <button
          class="nav-button ${currentPage === page ? "active" : ""}"
          onclick="navigate('${page}')"
        >
          <div>${icon}</div>
          ${label}
        </button>
      `).join("")}
    </nav>
  `;
}

function homePage() {
  return `
    <section class="section">
      <h2 class="section-title">Добро пожаловать в VexMart</h2>
      <p class="muted">Твой виртуальный маркетплейс.</p>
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
    (sum, item) => sum + item.price * item.quantity, 0
  );

  return `
    <section class="section">
      <h2 class="section-title">Корзина</h2>
      <p class="muted">Баланс: ${money(balance)}</p>
      ${cart.length ? cart.map(item => `
        <article class="product-card" style="margin-top:12px">
          <div class="product-name">${item.name}</div>
          <div class="product-description">
            ${item.quantity} шт. × ${money(item.price)}
          </div>
          <div class="product-price">
            ${money(item.price * item.quantity)}
          </div>
          <button class="primary-button"
            onclick="removeFromCart(${item.id})">
            Удалить
          </button>
        </article>
      `).join("") : `
        <div class="empty-state">Корзина пока пуста</div>
      `}
      <div style="margin-top:20px">
        <h3>Итого: ${money(total)}</h3>
        <p class="muted" style="margin:10px 0">
          ${total > balance ? "Недостаточно средств" : "Средств достаточно"}
        </p>
        <button
          class="primary-button"
          style="margin-top:10px"
          onclick="checkout()"
          ${!cart.length || total > balance ? "disabled" : ""}
        >
          Оформить покупку
        </button>
      </div>
    </section>
  `;
}

function profilePage() {
  return `
    <section class="section">
      <h2 class="section-title">Мой профиль</h2>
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
          Потрачено: ${money(
            purchases.reduce((sum, item) => sum + item.total, 0)
          )}
        </p>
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
    (pages[currentPage] || homePage)() +
    navigation();
}

window.navigate = function(page) {
  currentPage = page;
  render();
};

window.addToCart = function(id) {
  const product = PRODUCTS.find(item => item.id === id);
  if (!product) return;

  const existing = cart.find(item => item.id === id);

  if (existing) {
    existing.quantity++;
  } else {
    cart.push({ ...product, quantity: 1 });
  }

  render();
};

window.removeFromCart = function(id) {
  cart = cart.filter(item => item.id !== id);
  render();
};

window.checkout = function() {
  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity, 0
  );

  if (!cart.length || total > balance) return;

  balance -= total;

  purchases.push({
    date: new Date().toLocaleString("ru-RU"),
    items: cart.map(item => ({
      name: item.name,
      quantity: item.quantity,
      price: item.price
    })),
    total
  });

  saveData();
  cart = [];
  currentPage = "profile";
  render();

  alert(`Покупка оформлена! Остаток: ${money(balance)}`);
};

render();
