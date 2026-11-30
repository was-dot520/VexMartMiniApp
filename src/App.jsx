import { useState, useEffect } from 'react'
import './index.css'

const products = [
  { name: 'Премиальный камень', price: 250, category: 'Ресурсы', emoji: '🪨' },
  { name: 'Коробка листьев', price: 100, category: 'Природа', emoji: '🍃' },
  { name: 'Золотая палка', price: 500, category: 'Редкости', emoji: '🪄' },
  { name: 'Воздух в банке', price: 75, category: 'Разное', emoji: '💨' },
]

function App() {
  const [page, setPage] = useState('Главная')
  const [cart, setCart] = useState([])
  const [search, setSearch] = useState('')
  const [autoClear, setAutoClear] = useState(
    () => localStorage.getItem('vexmart-auto-clear') === 'true'
  )
  const [order, setOrder] = useState(null)

  useEffect(() => {
    localStorage.setItem('vexmart-auto-clear', String(autoClear))
  }, [autoClear])

  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)

  const addToCart = (product) => {
    setCart(current => {
      const found = current.find(item => item.name === product.name)
      if (found) {
        return current.map(item =>
          item.name === product.name
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      }
      return [...current, { ...product, quantity: 1 }]
    })
  }

  const changeQuantity = (name, amount) => {
    setCart(current =>
      current.map(item =>
        item.name === name
          ? { ...item, quantity: item.quantity + amount }
          : item
      ).filter(item => item.quantity > 0)
    )
  }

  const checkout = () => {
    if (!cart.length) return
    setOrder({
      id: 'VM-' + Date.now().toString().slice(-6),
      items: cart.map(item => ({ ...item })),
      total,
      date: new Date().toLocaleString('ru-RU'),
    })
    if (autoClear) setCart([])
    setPage('Чек')
  }

  const renderProducts = (items) => (
    <div className="products">
      {items.map(product => (
        <article className="product" key={product.name}>
          <div className="product-image">{product.emoji}</div>
          <p className="category">{product.category}</p>
          <h3>{product.name}</h3>
          <div className="product-bottom">
            <strong>{product.price} VXC</strong>
            <button onClick={() => addToCart(product)}>+</button>
          </div>
        </article>
      ))}
    </div>
  )

  return (
    <div className="app">
      <header className="header">
        <div className="logo">VEX<span>MART</span></div>
        <div className="balance">🟢 100 VXC</div>
      </header>

      {page === 'Главная' && (
        <main>
          <section className="welcome">
            <p className="eyebrow">ДОБРО ПОЖАЛОВАТЬ</p>
            <h1>Покупай.<br /><span>Продавай.</span></h1>
            <p>Твой маленький маркетплейс больших возможностей.</p>
          </section>
          <section className="catalog">
            <div className="section-title">
              <h2>Популярное</h2>
              <span onClick={() => setPage('Каталог')}>Смотреть всё →</span>
            </div>
            {renderProducts(products)}
          </section>
        </main>
      )}

      {page === 'Каталог' && (
        <main>
          <h2>Каталог товаров</h2>
          {renderProducts(products)}
        </main>
      )}

      {page === 'Поиск' && (
        <main>
          <h2>Поиск товаров</h2>
          <input
            placeholder="Найти товар..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {renderProducts(products.filter(item =>
            item.name.toLowerCase().includes(search.toLowerCase())
          ))}
        </main>
      )}

      {page === 'Магазины' && (
        <main>
          <h2>Магазины</h2>
          <p>Скоро здесь появятся магазины VexMart!</p>
        </main>
      )}

      {page === 'Корзина' && (
        <main>
          <h2>Корзина ({cart.reduce((sum, item) => sum + item.quantity, 0)})</h2>
          {cart.length === 0 ? (
            <p>Корзина пока пуста.</p>
          ) : (
            <>
              {cart.map(item => (
                <article className="product" key={item.name}>
                  <div className="product-image">{item.emoji}</div>
                  <h3>{item.name}</h3>
                  <p>{item.price} VXC за штуку</p>
                  <div className="product-bottom">
                    <button onClick={() => changeQuantity(item.name, -1)}>−</button>
                    <strong>{item.quantity} шт.</strong>
                    <button onClick={() => changeQuantity(item.name, 1)}>+</button>
                    <strong>{item.price * item.quantity} VXC</strong>
                  </div>
                </article>
              ))}
              <section className="welcome">
                <h2>Итого: {total} VXC</h2>
                <p>Очищать корзину после заказа?</p>
                <button onClick={() => setAutoClear(!autoClear)}>
                  {autoClear ? '☑ Включено' : '□ Выключено'}
                </button>
                <button onClick={checkout}>Оформить заказ →</button>
              </section>
            </>
          )}
        </main>
      )}

      {page === 'Чек' && order && (
        <main>
          <section className="welcome">
            <p className="eyebrow">VEXMART • ЗАКАЗ</p>
            <h1>Заказ<br /><span>оформлен!</span></h1>
            <p>Номер: {order.id}</p>
            <p>{order.date}</p>
          </section>
          <h2>Ваш чек</h2>
          {order.items.map(item => (
            <p key={item.name}>
              {item.emoji} {item.name} × {item.quantity} — {item.price * item.quantity} VXC
            </p>
          ))}
          <h2>Итого: {order.total} VXC</h2>
          <button onClick={() => setPage('Главная')}>Вернуться на главную</button>
        </main>
      )}

      {page === 'Профиль' && (
        <main className="profile">
  <section className="welcome profile-card">
    <div className="profile-avatar">👤</div>
    <p className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</p>
    <h1>Мой профиль</h1>
    <p>Аккаунт VexMart</p>
    <div className="profile-balance">
      <h2>100 VXC</h2>
      <p>Баланс аккаунта</p>
    </div>
  </section>

  <section className="welcome profile-level">
    <h2>Уровень 1</h2>
    <p>0 / 100 XP до следующего уровня</p>
    <div className="profile-progress"><span></span></div>
  </section>

  <h2 className="section-title">Мой аккаунт</h2>
  <div className="profile-menu">
    <button className="profile-item" onClick={() => setPage('Мои покупки')}>🛍️ <span>Мои покупки</span><b>›</b></button>
    <button className="profile-item" onClick={() => setPage('Достижения')}>🏆 <span>Достижения</span><b>›</b></button>
    <button className="profile-item" onClick={() => setPage('Статистика')}>📊 <span>Статистика</span><b>›</b></button>
    <button className="profile-item" onClick={() => setPage('Настройки')}>⚙️ <span>Настройки</span><b>›</b></button>
  </div>
</main>
      )}


      {/* VEXMART_PROFILE_PAGES_V1 */}
      {page === 'Мои покупки' && (
        <main className="profile-subpage">
          <h2>Мои покупки</h2>
          {order ? (
            <section className="welcome">
              <p>Последний заказ: {order.id}</p>
              <p>{order.date}</p>
              {order.items.map(item => (
                <p key={item.name}>{item.emoji} {item.name} × {item.quantity} — {item.price * item.quantity} VXC</p>
              ))}
              <h2>Итого: {order.total} VXC</h2>
            </section>
          ) : <p>Пока заказов нет. Самое время заглянуть в каталог!</p>}
          <button className="profile-back" onClick={() => setPage('Профиль')}>← Назад в профиль</button>
        </main>
      )}

      {page === 'Достижения' && (
        <main className="profile-subpage">
          <h2>Достижения</h2>
          <section className="welcome">
            {order ? (
              <p>🏆 Первая покупка — заказ уже оформлен!</p>
            ) : (
              <p>🌱 Здесь появятся твои достижения после первых действий в VexMart.</p>
            )}
          </section>
          <button className="profile-back" onClick={() => setPage('Профиль')}>← Назад в профиль</button>
        </main>
      )}

      {page === 'Статистика' && (
        <main className="profile-subpage">
          <h2>Статистика</h2>
          <section className="welcome">
            <p>🛒 Товаров в корзине: {cart.reduce((sum, item) => sum + item.quantity, 0)}</p>
            <p>📦 Оформленный заказ: {order ? 'Есть' : 'Пока нет'}</p>
            <p>💰 Сумма последнего заказа: {order ? order.total : 0} VXC</p>
            <p>⭐ Уровень: 1</p>
          </section>
          <button className="profile-back" onClick={() => setPage('Профиль')}>← Назад в профиль</button>
        </main>
      )}

      {page === 'Настройки' && (
        <main className="profile-subpage">
          <h2>Настройки</h2>
          <section className="welcome">
            <p>Очищать корзину после оформления заказа?</p>
            <button onClick={() => setAutoClear(!autoClear)}>
              {autoClear ? '☑ Включено' : '□ Выключено'}
            </button>
          </section>
          <button className="profile-back" onClick={() => setPage('Профиль')}>← Назад в профиль</button>
        </main>
      )}

      <nav className="navigation">
        {[
          ['🏠', 'Главная'],
          ['🔍', 'Поиск'],
          ['🏪', 'Магазины'],
          ['🛒', 'Корзина'],
          ['👤', 'Профиль'],
        ].map(([icon, name]) => (
          <button
            key={name}
            className={page === name ? 'active' : ''}
            onClick={() => setPage(name)}
          >
            {icon}<small>{name}</small>
          </button>
        ))}
      </nav>
    </div>
  )
}

export default App
