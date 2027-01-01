const API = "https://vexmartbot.onrender.com";
const app = document.getElementById("app");
let data = null, forToken = "", busy = false, message = "";
const token = () => localStorage.getItem("vexmart-auth-token") || "";

async function call(path, method = "GET") {
  const r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${token()}` } });
  const j = await r.json();
  if (!r.ok || !j.ok) throw new Error(j.error || r.status);
  return j;
}

function draw() {
  const active = app.querySelector(".nav-button.active");
  const section = app.querySelector(".section");
  if (!active?.getAttribute("onclick").includes("profile") || !section || !token()) return;
  if (forToken !== token()) { data = null; message = ""; forToken = token(); load(); }
  let box = document.getElementById("hero");
  if (!box) {
    box = document.createElement("article");
    box.id = "hero"; box.className = "product-card hero";
    section.querySelector(".section-title").after(box);
  }
  const ready = data && (!data.next_bonus_at || Date.parse(data.next_bonus_at) <= Date.now());
  const html = data ? `
    <div class="level">Уровень ${Number(data.level)}</div>
    <div class="xp"><i style="width:${Number(data.xp) % 100}%"></i></div>
    <p class="muted">${Number(data.xp) % 100}/100 XP. Серия: ${Number(data.streak)} дн.</p>
    <button class="primary-button" ${ready && !busy ? "" : "disabled"}>${ready ? "🎁 Забрать бонус" : "Бонус уже получен"}</button>
    <p>${message}</p>` : `<p class="muted">${message || "Загружаю профиль…"}</p>`;
  if (box.dataset.html !== html) {
    box.dataset.html = html; box.innerHTML = html;
    box.querySelector("button")?.addEventListener("click", claim);
  }
}

async function load() {
  try { data = await call("/api/profile"); }
  catch { message = "Профиль не загрузился. Обновите страницу."; }
  draw();
}

async function claim() {
  busy = true; draw();
  try {
    const result = await call("/api/bonus/daily", "POST");
    message = `Получено +${Number(result.reward)} VXC`;
    await load();
    await window.VexMart.refreshBalance();
  } catch { message = "Бонус не получен. Обновите страницу и проверьте."; }
  busy = false; draw();
}

new MutationObserver(draw).observe(app, { childList: true });
draw();
