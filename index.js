
const express = require('express');     
const session = require('express-session'); 
const fs = require('fs');              
const path = require('path');           

const { users, requests } = require('./database.js');

const app = express();  
const PORT = 3000;      

app.use(express.urlencoded({ extended: true }));

app.use(express.static('public'));

app.use(session({
    secret: 'cleaning-portal-secret-key-2025',
    resave: false,    
    saveUninitialized: false 
}));

function renderPage(templateName, data = {}) {
    const filePath = path.join(__dirname, 'views', `${templateName}.html`);
    let html = fs.readFileSync(filePath, 'utf8');

    for (let key in data) {
        
        const pattern = new RegExp(`{{${key}}}`, 'g');
       
        html = html.replace(pattern, data[key] || '');
    }

    return html;
}

function checkAuth(req, res, next) {
   
    if (req.session.userId !== undefined) {
        next();   
    } else {
        res.redirect('/login'); 
    }
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth()+1).toString().padStart(2, '0')}.${d.getFullYear()}`;
}

app.get('/', (req, res) => {
    
    const isLoggedIn = req.session.userId !== undefined;
    const userName = req.session.userName || '';
    
    res.send(`
        <!DOCTYPE html>
        <html lang="ru">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Мой Не Сам | Клининг</title>
            <link rel="stylesheet" href="/style.css">
        </head>
        <body>
            <nav>
                <a href="/">Главная</a>
                ${isLoggedIn ? '<a href="/dashboard">Мои заявки</a>' : ''}
                ${isLoggedIn ? '<a href="/logout">Выход</a>' : '<a href="/login">Вход</a>'}
                ${!isLoggedIn ? '<a href="/register">Регистрация</a>' : ''}
            </nav>
            
            <h1>🧼 Клининговый портал «Мой Не Сам»</h1>
            
            <div class="card">
                <p>Профессиональная уборка жилых и производственных помещений.</p>
                <p>Оставьте заявку — и мы наведём порядок!</p>
                ${!isLoggedIn ? '<p style="margin-top:16px;"><a href="/register" class="btn">Начать</a></p>' : ''}
                ${isLoggedIn ? `<p style="margin-top:16px;">👋 Здравствуйте, ${userName}! <a href="/request/new">Создать заявку</a></p>` : ''}
            </div>
        </body>
        </html>
    `);
});

app.get('/register', (req, res) => {
    res.send(renderPage('register', { ERROR: '' }));
});

app.post('/register', (req, res) => {
  
    const { full_name, phone, email, login, password } = req.body;

    if (!full_name || !phone || !email || !login || !password) {
        return res.send(renderPage('register', {
            ERROR: '<div class="error">Все поля обязательны для заполнения</div>'
        }));
    }

    if (login.length < 4) {
        return res.send(renderPage('register', {
            ERROR: '<div class="error">Логин должен быть не короче 4 символов</div>'
        }));
    }
    if (password.length < 4) {
        return res.send(renderPage('register', {
            ERROR: '<div class="error">Пароль должен быть не короче 4 символов</div>'
        }));
    }

    const result = users.add(full_name, phone, email, login, password);

    if (result.error) {
        return res.send(renderPage('register', {
            ERROR: `<div class="error">${result.error}</div>`
        }));
    }

    res.redirect('/login?registered=1');
});

app.get('/login', (req, res) => {
    let successMsg = '';
    if (req.query.registered) {
        successMsg = '<div class="success">Регистрация успешна! Теперь войдите.</div>';
    }
    res.send(renderPage('login', { ERROR: successMsg }));
});

app.post('/login', (req, res) => {
    const { login, password } = req.body;

    if (login === 'adminka' && password === 'password') {
        req.session.userId = 0;        
        req.session.userName = 'Администратор';
        req.session.isAdmin = true;
        return res.redirect('/admin');  
    }

    const result = users.checkPassword(login, password);

    if (result.error) {
        return res.send(renderPage('login', {
            ERROR: `<div class="error">${result.error}</div>`
        }));
    }

    req.session.userId = result.user.id;
    req.session.userName = result.user.full_name;
    req.session.userPhone = result.user.phone;
    req.session.isAdmin = false;

    res.redirect('/dashboard');
});

app.get('/dashboard', checkAuth, (req, res) => {
    // Получаем список заявок текущего пользователя
    const userRequests = requests.getUserRequests(req.session.userId);
    
    let requestsHTML = '';
    
    if (userRequests.length === 0) {
        requestsHTML = '<div class="card"><p>📭 У вас пока нет заявок. Создайте первую!</p></div>';
    } else {
       
        for (let reqItem of userRequests) {
           
            let statusClass = '';
            if (reqItem.status === 'новая заявка') statusClass = 'status-new';
            else if (reqItem.status === 'услуга оказана') statusClass = 'status-done';
            else if (reqItem.status === 'услуга отменена') statusClass = 'status-cancel';
            
            const formattedDate = formatDate(reqItem.preferred_date);
            
            requestsHTML += `
                <div class="card">
                    <p><strong>📅 ${formattedDate} в ${reqItem.preferred_time}</strong></p>
                    <p>📍 Адрес: ${reqItem.address}</p>
                    <p>🧹 Услуга: ${reqItem.service_type}</p>
                    <p>💳 Оплата: ${reqItem.payment_type}</p>
                    <p>Статус: <span class="${statusClass}">${reqItem.status}</span></p>
                    ${reqItem.cancel_reason ? `<p>❌ Причина отмены: ${reqItem.cancel_reason}</p>` : ''}
                </div>
            `;
        }
    }
    
    let successMsg = '';
    if (req.query.created === '1') {
        successMsg = '<div class="success"> Заявка успешно создана!</div>';
    }
    
    res.send(renderPage('dashboard', {
        REQUESTS_LIST: requestsHTML,
        SUCCESS: successMsg
    }));
});

app.get('/request/new', checkAuth, (req, res) => {
    res.send(renderPage('request', { ERROR: '' }));
});

app.post('/request/new', checkAuth, (req, res) => {
    const { address, contact_phone, service_type, preferred_date, preferred_time, payment_type } = req.body;
    
    if (!address || !contact_phone || !service_type || !preferred_date || !preferred_time || !payment_type) {
        return res.send(renderPage('request', {
            ERROR: '<div class="error">Все поля обязательны для заполнения</div>'
        }));
    }
    
    requests.add(
        req.session.userId,
        address,
        contact_phone,
        service_type,
        preferred_date,
        preferred_time,
        payment_type
    );
    
    res.redirect('/dashboard?created=1');
});

app.get('/admin', checkAuth, (req, res) => {
    // Проверка: точно ли админ?
    if (!req.session.isAdmin) {
        return res.redirect('/dashboard');
    }
 
    const allRequests = requests.getAll();
    
    let newCount = 0;
    let tableRows = '';
    
    for (let r of allRequests) {
        if (r.status === 'новая заявка') newCount++;
        
        let statusClass = '';
        if (r.status === 'новая заявка') statusClass = 'status-new';
        else if (r.status === 'услуга оказана') statusClass = 'status-done';
        else statusClass = 'status-cancel';
        
        tableRows += `
            <tr>
                <td>${r.id}</td>
                <td>${r.full_name}</td>
                <td>${r.phone || r.contact_phone}</td>
                <td>${r.address}</td>
                <td>${r.service_type}</td>
                <td>${formatDate(r.preferred_date)} ${r.preferred_time}</td>
                <td class="${statusClass}">${r.status}</td>
                <td>
                    <form action="/admin/update" method="POST">
                        <input type="hidden" name="request_id" value="${r.id}">
                        <select name="new_status">
                            <option value="">-- изменить статус --</option>
                            <option value="услуга оказана">✅ Услуга оказана</option>
                            <option value="услуга отменена">❌ Отменить</option>
                        </select>
                        <input type="text" name="cancel_reason" placeholder="Причина отмены (если отмена)" style="margin-top:8px;">
                        <button type="submit" style="margin-top:8px;">Обновить</button>
                    </form>
                </td>
            </tr>
        `;
    }
    
    const fullTable = `
        <table>
            <thead>
                <tr>
                    <th>ID</th><th>Клиент</th><th>Телефон</th><th>Адрес</th>
                    <th>Услуга</th><th>Дата/время</th><th>Статус</th><th>Действие</th>
                </tr>
            </thead>
            <tbody>
                ${tableRows}
            </tbody>
        </table>
    `;
    
    res.send(renderPage('admin', {
        TABLE_ROWS: fullTable,
        TOTAL: allRequests.length,
        NEW_COUNT: newCount,
        USER_LOGIN: req.session.userName || 'admin'
    }));
});

app.post('/admin/update', checkAuth, (req, res) => {
    if (!req.session.isAdmin) {
        return res.redirect('/dashboard');
    }
    
    const { request_id, new_status, cancel_reason } = req.body;
    
    if (new_status === 'услуга отменена' && cancel_reason) {
        requests.updateStatus(request_id, new_status, cancel_reason);
    } else if (new_status) {
        requests.updateStatus(request_id, new_status);
    }
    
    res.redirect('/admin');
});

app.get('/logout', (req, res) => {
    
    req.session.destroy();
    res.redirect('/');
});

app.listen(PORT, () => {
    console.log(`✅ Сервер запущен! Открой браузер: http://localhost:${PORT}`);
    console.log(`📋 Админ: логин "adminka", пароль "password"`);
});