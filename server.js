// server.js
// 桌台管理计时计费 API + 用户认证 + 限流保护
const express = require('express');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');

const app = express();
app.use(express.json({ limit: '1mb' }));  // 限制请求体最大 1MB，防大流量攻击

// ========== 全局限流（放最前面，覆盖所有请求，包括静态文件） ==========

// 全局限流 — 每个 IP 每分钟最多 200 次请求（含静态文件）
// 正常用户加载一次页面约 3-5 个请求，200/分钟绰绰有余
// 防止黑客疯狂刷 login.html / styles.css / js 等路径耗尽带宽
const globalLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 200,
    message: { error: '请求过于频繁，请稍后再试' },
    standardHeaders: true,
    legacyHeaders: false,
});
app.use(globalLimiter);

// ========== 静态文件 ==========
app.use(express.static(__dirname));

// ========== 安全增强 ==========

// 请求超时 — 防止慢速连接攻击（slowloris）
app.use((req, res, next) => {
    req.setTimeout(10000);
    res.setTimeout(10000);
    next();
});

// 安全响应头
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Cache-Control', 'no-store');
    next();
});

// ========== API 精细化限流 ==========

// 登录接口限流 — 防暴力破解（15分钟10次）
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { error: '登录尝试过于频繁，请 15 分钟后再试' },
    standardHeaders: true,
    legacyHeaders: false,
});

// 桌台操作接口限流 — 防止频繁操作（1分钟30次）
const tableLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 30,
    message: { error: '操作过于频繁，请稍后再试' },
    standardHeaders: true,
    legacyHeaders: false,
});

app.use('/api/login', loginLimiter);
app.use('/api/tables', tableLimiter);

// 注册接口限流 — 防批量注册（1小时5次）
const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    message: { error: '注册过于频繁，请 1 小时后再试' },
    standardHeaders: true,
    legacyHeaders: false,
});
app.use('/api/register', registerLimiter);

// 引入用户认证模块
const { router: userRouter, authMiddleware } = require('./user');
app.use(userRouter);

// ---------- 工具：获取当前用户的桌台数据 ---------- //
function getUserTableFile(userId) {
    return path.join(__dirname, 'data', 'user', String(userId), 'table.json');
}

function loadUserTables(userId) {
    const file = getUserTableFile(userId);
    try {
        const raw = fs.readFileSync(file, 'utf-8');
        const data = JSON.parse(raw);
        return Array.isArray(data) ? data : [];
    } catch (e) {
        return [];
    }
}

function saveUserTables(userId, tables) {
    const file = getUserTableFile(userId);
    try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(tables, null, 2), 'utf-8');
        console.log(`✅ 桌台数据已保存 (用户ID=${userId}), 共 ${tables.length} 条记录`);
    } catch (error) {
        console.error(`❌ 保存桌台数据失败: ${error.message}`);
        throw error;
    }
}

// ---------- 订单数据（按用户隔离） ---------- //
function getUserOrderFile(userId) {
    return path.join(__dirname, 'data', 'user', String(userId), 'order.json');
}

function loadUserOrders(userId) {
    const file = getUserOrderFile(userId);
    try {
        const raw = fs.readFileSync(file, 'utf-8');
        const data = JSON.parse(raw);
        return Array.isArray(data) ? data : [];
    } catch (e) {
        return [];
    }
}

function saveUserOrders(userId, orders) {
    const file = getUserOrderFile(userId);
    try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(orders, null, 2), 'utf-8');
    } catch (error) {
        console.error(`❌ 保存订单数据失败: ${error.message}`);
        throw error;
    }
}

// ---------- 桌台管理 API (需登录) ---------- //

// 获取所有桌台
app.get('/api/tables', authMiddleware, (req, res) => {
    const tables = loadUserTables(req.currentUser.id);
    res.json(tables);
});

// 新增桌台
app.post('/api/tables', authMiddleware, (req, res) => {
    console.log('📝 收到新增桌台请求:', req.body);
    const { name, pricePerHour, description } = req.body;
    if (!name || typeof pricePerHour !== 'number' || pricePerHour < 0) {
        return res.status(400).json({ error: '无效的桌台数据，需要 name 和 pricePerHour（正数）' });
    }

    const tables = loadUserTables(req.currentUser.id);
    const maxId = tables.reduce((max, t) => Math.max(max, t.id), 0);
    const newTable = {
        id: maxId + 1,
        name,
        pricePerHour,
        description: description || '',
        status: 'available',
        startTime: '',
        endTime: ''
    };
    tables.push(newTable);
    saveUserTables(req.currentUser.id, tables);
    console.log(`🪑 用户 ${req.currentUser.username} 创建桌台: ${name}`);
    res.status(201).json(newTable);
});

// 更新桌台信息
app.put('/api/tables/:id', authMiddleware, (req, res) => {
    const id = parseInt(req.params.id);
    const { name, pricePerHour, description } = req.body;
    const tables = loadUserTables(req.currentUser.id);
    const table = tables.find(t => t.id === id);
    if (!table) return res.status(404).json({ error: '桌台未找到' });

    if (name) table.name = name;
    if (typeof pricePerHour === 'number' && pricePerHour >= 0) table.pricePerHour = pricePerHour;
    if (description !== undefined) table.description = description;

    saveUserTables(req.currentUser.id, tables);
    res.json(table);
});

// 删除桌台
app.delete('/api/tables/:id', authMiddleware, (req, res) => {
    const id = parseInt(req.params.id);
    const tables = loadUserTables(req.currentUser.id);
    const idx = tables.findIndex(t => t.id === id);
    if (idx === -1) return res.status(404).json({ error: '桌台未找到' });

    tables.splice(idx, 1);
    saveUserTables(req.currentUser.id, tables);
    res.status(204).end();
});

// 开始计时
app.post('/api/tables/:id/start', authMiddleware, (req, res) => {
    const id = parseInt(req.params.id);
    const tables = loadUserTables(req.currentUser.id);
    const table = tables.find(t => t.id === id);
    if (!table) return res.status(404).json({ error: '桌台未找到' });
    if (table.status === 'occupied') return res.status(400).json({ error: '该桌台正在使用中' });

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const formatTime = (d) =>
        `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    table.status = 'occupied';
    table.startTime = formatTime(now);
    table.endTime = '';
    saveUserTables(req.currentUser.id, tables);
    console.log(`⏱️ 桌台 "${table.name}" 开始计时`);
    res.json(table);
});

// 结束计时
app.post('/api/tables/:id/end', authMiddleware, (req, res) => {
    const id = parseInt(req.params.id);
    const tables = loadUserTables(req.currentUser.id);
    const table = tables.find(t => t.id === id);
    if (!table) return res.status(404).json({ error: '桌台未找到' });
    if (table.status === 'available') return res.status(400).json({ error: '该桌台未在计时中' });
    if (!table.startTime) return res.status(400).json({ error: '没有开始时间记录' });

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const formatTime = (d) =>
        `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    table.endTime = formatTime(now);
    const start = new Date(table.startTime);
    const durationHours = (now - start) / (1000 * 60 * 60);
    table.cost = Math.round(durationHours * table.pricePerHour * 100) / 100;
    table.durationHours = Math.round(durationHours * 100) / 100;
    table.status = 'available';

    saveUserTables(req.currentUser.id, tables);

    // 生成订单（按用户隔离）
    const orders = loadUserOrders(req.currentUser.id);
    const maxOrderId = orders.reduce((max, o) => Math.max(max, o.id), 0);
    const orderNo = `ORD-${formatTime(now).replace(/[-: ]/g, '').substring(0, 14)}-${String(maxOrderId + 1).padStart(3, '0')}`;
    const newOrder = {
        id: maxOrderId + 1,
        orderNo,
        userId: req.currentUser.id,
        userName: req.currentUser.username,
        tableId: table.id,
        tableName: table.name,
        pricePerHour: table.pricePerHour,
        description: table.description || '',
        startTime: table.startTime,
        endTime: table.endTime,
        durationHours: table.durationHours,
        cost: table.cost
    };
    orders.push(newOrder);
    saveUserOrders(req.currentUser.id, orders);

    console.log(`🧾 订单已生成: ${orderNo}, 桌台 "${table.name}", 费用 ¥${table.cost}`);
    res.json({ ...table, order: newOrder });
});

// ---------- 订单管理 API ---------- //

// 获取订单列表（支持分页、日期筛选、按结束时间倒序）
app.get('/api/orders', authMiddleware, (req, res) => {
    let orders = loadUserOrders(req.currentUser.id);

    // 日期筛选
    const { startDate, endDate, page = 1, pageSize = 20 } = req.query;
    if (startDate) {
        orders = orders.filter(o => o.endTime >= startDate);
    }
    if (endDate) {
        orders = orders.filter(o => o.endTime <= endDate + ' 23:59:59');
    }

    // 按结束时间倒序
    orders.sort((a, b) => b.endTime.localeCompare(a.endTime));

    const total = orders.length;
    const totalAmount = orders.reduce((sum, o) => sum + (o.cost || 0), 0);
    const p = parseInt(page);
    const ps = parseInt(pageSize);
    const totalPages = Math.ceil(total / ps) || 1;
    const list = orders.slice((p - 1) * ps, p * ps);

    res.json({ list, total, totalAmount: Math.round(totalAmount * 100) / 100, page: p, pageSize: ps, totalPages });
});

// 获取订单统计（按天汇总金额）
app.get('/api/orders/stats', authMiddleware, (req, res) => {
    const orders = loadUserOrders(req.currentUser.id);
    const { days = 7 } = req.query;
    const numDays = parseInt(days);

    // 计算日期范围
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const dateMap = {};
    for (let i = numDays - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        dateMap[key] = 0;
    }

    // 汇总金额
    orders.forEach(o => {
        if (!o.endTime) return;
        const day = o.endTime.substring(0, 10);
        if (dateMap[day] !== undefined) {
            dateMap[day] += o.cost || 0;
        }
    });

    // 转数组格式
    const stats = Object.entries(dateMap).map(([date, amount]) => ({
        date,
        amount: Math.round(amount * 100) / 100
    }));

    res.json({ stats, totalDays: numDays });
});

// ---------- 页面路由 ---------- //

// 登录页
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'html', 'login.html'));
});

// 桌台管理页
app.get('/tables.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'html', 'tables.html'));
});

// 用户管理页
app.get('/users.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'html', 'users.html'));
});

// 订单管理页
app.get('/orders.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'html', 'orders.html'));
});

// 其他未匹配路由 → 登录页
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'html', 'login.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server running at http://localhost:${PORT}`));
