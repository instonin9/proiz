
const Database = require('better-sqlite3');

const db = new Database('cleaning.db');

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

const users = {
 
  add: (full_name, phone, email, login, password) => {
    try {
      
      const stmt = db.prepare(`
        INSERT INTO users (full_name, phone, email, login, password)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      stmt.run(full_name, phone, email, login, password);
      return { success: true };
    } catch (error) {
     
      if (error.message.includes('UNIQUE')) {
        return { error: 'Пользователь с таким логином уже существует' };
      }
      return { error: 'Ошибка при регистрации' };
    }
  },

 
  findByLogin: (login) => {
   
    const stmt = db.prepare('SELECT * FROM users WHERE login = ?');
    
    return stmt.get(login);
  },

  checkPassword: (login, password) => {
  
    const user = users.findByLogin(login);
    if (!user) return { error: 'Пользователь не найден' };
    if (user.password !== password) return { error: 'Неверный пароль' };
    return { success: true, user: user };
  }
};


const requests = {
 
  add: (userId, address, contact_phone, service_type, preferred_date, preferred_time, payment_type) => {
    const stmt = db.prepare(`
      INSERT INTO requests 
      (user_id, address, contact_phone, service_type, preferred_date, preferred_time, payment_type)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(userId, address, contact_phone, service_type, preferred_date, preferred_time, payment_type);
    return { success: true };
  },

  getUserRequests: (userId) => {
   
    const stmt = db.prepare('SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC');
   
    return stmt.all(userId);
  },

  getAll: () => {
   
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

  updateStatus: (requestId, newStatus, cancelReason = null) => {
    /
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

module.exports = { users, requests };