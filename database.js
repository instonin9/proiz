// ПОДКЛЮЧАЕМ БИБЛИОТЕКУ ДЛЯ РАБОТЫ С SQLite
// require() - команда "возьми библиотеку из папки node_modules"
const Database = require('better-sqlite3');

// СОЗДАЁМ ФАЙЛ БАЗЫ ДАННЫХ
// new - создаём новый объект
// Database('cleaning.db') - база сохранится в файл cleaning.db
const db = new Database('cleaning.db');

// ВЫПОЛНЯЕМ SQL-КОМАНДУ ДЛЯ СОЗДАНИЯ ТАБЛИЦ
// db.exec() - выполнить SQL-запрос
// ` ... ` - обратные кавычки позволяют писать текст в несколько строк
db.exec(`
  -- ТАБЛИЦА ПОЛЬЗОВАТЕЛЕЙ
  -- CREATE TABLE - создать таблицу
  -- IF NOT EXISTS - только если её ещё нет
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,   -- номер пользователя (сам растёт)
    full_name TEXT NOT NULL,                -- ФИО (обязательное поле)
    phone TEXT NOT NULL,                    -- телефон (обязательное)
    email TEXT NOT NULL,                    -- email (обязательное)
    login TEXT UNIQUE NOT NULL,             -- логин (уникальный, обязательный)
    password TEXT NOT NULL                  -- пароль (обязательный)
  );

  -- ТАБЛИЦА ЗАЯВОК
  -- FOREIGN KEY - связь с таблицей users
  CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,   -- номер заявки
    user_id INTEGER NOT NULL,               -- ID пользователя (кто создал)
    address TEXT NOT NULL,                  -- адрес уборки
    contact_phone TEXT NOT NULL,            -- контактный телефон
    service_type TEXT NOT NULL,             -- вид услуги
    preferred_date TEXT NOT NULL,           -- желаемая дата
    preferred_time TEXT NOT NULL,           -- желаемое время
    payment_type TEXT NOT NULL,             -- тип оплаты (наличные/карта)
    status TEXT DEFAULT 'новая заявка',     -- статус (по умолчанию "новая")
    cancel_reason TEXT,                     -- причина отмены (если отменена)
    created_at TEXT DEFAULT CURRENT_TIMESTAMP, -- дата создания
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// =============================================
// ФУНКЦИИ ДЛЯ РАБОТЫ С ПОЛЬЗОВАТЕЛЯМИ
// =============================================

// ОБЪЕКТ users - собираем все функции про пользователей в одну коробку
const users = {
  // ФУНКЦИЯ ДОБАВЛЕНИЯ НОВОГО ПОЛЬЗОВАТЕЛЯ
  // Принимает 6 параметров: ФИО, телефон, email, логин, пароль
  add: (full_name, phone, email, login, password) => {
    try {
      // prepare() - подготовить SQL-запрос (для безопасности)
      // VALUES (?, ?, ?, ?, ?) - вопросики вместо реальных данных
      const stmt = db.prepare(`
        INSERT INTO users (full_name, phone, email, login, password)
        VALUES (?, ?, ?, ?, ?)
      `);
      // run() - выполнить запрос, подставив значения вместо вопросиков
      stmt.run(full_name, phone, email, login, password);
      return { success: true };
    } catch (error) {
      // error.message.includes('UNIQUE') - проверяем, что ошибка из-за дубликата логина
      if (error.message.includes('UNIQUE')) {
        return { error: 'Пользователь с таким логином уже существует' };
      }
      return { error: 'Ошибка при регистрации' };
    }
  },

  // ФУНКЦИЯ ПОИСКА ПОЛЬЗОВАТЕЛЯ ПО ЛОГИНУ
  findByLogin: (login) => {
    // SELECT * - взять все колонки
    // WHERE login = ? - где логин равен подставленному значению
    const stmt = db.prepare('SELECT * FROM users WHERE login = ?');
    // get() - вернуть одну запись (или undefined, если не найдено)
    return stmt.get(login);
  },

  // ФУНКЦИЯ ПРОВЕРКИ ПАРОЛЯ
  checkPassword: (login, password) => {
    // Сначала находим пользователя по логину
    const user = users.findByLogin(login);
    if (!user) return { error: 'Пользователь не найден' };
    if (user.password !== password) return { error: 'Неверный пароль' };
    return { success: true, user: user };
  }
};

// =============================================
// ФУНКЦИИ ДЛЯ РАБОТЫ С ЗАЯВКАМИ
// =============================================

const requests = {
  // ДОБАВИТЬ НОВУЮ ЗАЯВКУ
  add: (userId, address, contact_phone, service_type, preferred_date, preferred_time, payment_type) => {
    const stmt = db.prepare(`
      INSERT INTO requests 
      (user_id, address, contact_phone, service_type, preferred_date, preferred_time, payment_type)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(userId, address, contact_phone, service_type, preferred_date, preferred_time, payment_type);
    return { success: true };
  },

  // ПОЛУЧИТЬ ВСЕ ЗАЯВКИ КОНКРЕТНОГО ПОЛЬЗОВАТЕЛЯ
  getUserRequests: (userId) => {
    // ORDER BY created_at DESC - сортируем от новых к старым (DESC = убывание)
    const stmt = db.prepare('SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC');
    // all() - вернуть ВСЕ записи (массив)
    return stmt.all(userId);
  },

  // ПОЛУЧИТЬ ВСЕ ЗАЯВКИ ДЛЯ АДМИНИСТРАТОРА (с именами пользователей)
  getAll: () => {
    // JOIN - объединяем таблицы requests и users
    // ON requests.user_id = users.id - по условию совпадения id
    const stmt = db.prepare(`
      SELECT 
        requests.*, 
        users.full_name, 
        users.phone as user_phone,
        users.email
      FROM requests 
      JOIN users ON requests.user_id = users.id 
      ORDER BY requests.created_at DESC
    `);
    return stmt.all();
  },

  // ИЗМЕНИТЬ СТАТУС ЗАЯВКИ
  updateStatus: (requestId, newStatus, cancelReason = null) => {
    // Если есть причина отмены - обновляем и её
    if (cancelReason) {
      const stmt = db.prepare('UPDATE requests SET status = ?, cancel_reason = ? WHERE id = ?');
      stmt.run(newStatus, cancelReason, requestId);
    } else {
      const stmt = db.prepare('UPDATE requests SET status = ? WHERE id = ?');
      stmt.run(newStatus, requestId);
    }
    return { success: true };
  }
};

// =============================================
// ЭКСПОРТИРУЕМ ФУНКЦИИ ДЛЯ ДРУГИХ ФАЙЛОВ
// =============================================
// module.exports - команда "сделать доступным снаружи"
module.exports = { users, requests };