// user.js
// 用户认证 + 用户管理模块
const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const USERS_FILE = path.join(__dirname, 'data', 'user.json');
const SECRET = 'table-manager-secret-key-2026';

// ---------- 数据操作 ---------- //
function loadUsers() {
    try {
        const raw = fs.readFileSync(USERS_FILE, 'utf-8');
        const data = JSON.parse(raw);
        return Array.isArray(data) ? data : [];
    } catch (e) {
        return [];
    }
}

function saveUsers(users) {
    try {
        fs.mkdirSync(path.dirname(USERS_FILE), { recursive: true });
        fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
        console.log(`✅ 用户数据已保存, 共 ${users.length} 条记录`);
    } catch (error) {
        console.error(`❌ 保存用户数据失败: ${error.message}`);
        throw error;
    }
}

// ---------- Token 工具 ---------- //
function generateToken(user) {
    const payload = {
        id: user.id,
        username: user.username,
        role: user.role,
        exp: Date.now() + 24 * 60 * 60 * 1000 // 24小时过期
    };
    const data = JSON.stringify(payload);
    const base64 = Buffer.from(data).toString('base64');
    const hash = crypto.createHmac('sha256', SECRET).update(base64).digest('hex');
    return `${base64}.${hash}`;
}

function verifyToken(token) {
    try {
        const parts = token.split('.');
        if (parts.length !== 2) return null;
        const [base64, hash] = parts;
        const expectedHash = crypto.createHmac('sha256', SECRET).update(base64).digest('hex');
        if (hash !== expectedHash) return null;
        const data = Buffer.from(base64, 'base64').toString('utf-8');
        const payload = JSON.parse(data);
        if (Date.now() > payload.exp) return null;
        return payload;
    } catch (e) {
        return null;
    }
}

// ---------- 中间件 ---------- //

// 认证中间件
function authMiddleware(req, res, next) {
    const token = req.headers['authorization'] || req.headers['x-token'] || '';
    const payload = verifyToken(token.replace(/^Bearer\s+/i, ''));
    if (!payload) {
        return res.status(401).json({ error: '未登录或登录已过期，请重新登录' });
    }

    const users = loadUsers();
    const user = users.find(u => u.id === payload.id);
    if (!user) {
        return res.status(401).json({ error: '用户不存在' });
    }

    // 检查过期时间
    if (user.role === 'user' && user.expire_time) {
        const now = new Date();
        const expire = new Date(user.expire_time);
        if (now > expire) {
            return res.status(403).json({ error: '账号已过期，请联系管理员', expired: true });
        }
    }

    req.currentUser = user;
    next();
}

// 管理员中间件
function adminMiddleware(req, res, next) {
    if (req.currentUser.role !== 'admin') {
        return res.status(403).json({ error: '权限不足，需要管理员权限' });
    }
    next();
}

// ---------- 登录 ---------- //
router.post('/api/login', (req, res) => {
    console.log('🔑 登录请求:', req.body.phone);
    const { phone, password } = req.body;
    if (!phone || !password) {
        return res.status(400).json({ error: '请输入手机号和密码' });
    }

    const users = loadUsers();
    const user = users.find(u => u.phone === phone && u.password === password);
    if (!user) {
        return res.status(401).json({ error: '手机号或密码错误' });
    }

    // 检查过期时间
    if (user.role === 'user' && user.expire_time) {
        const now = new Date();
        const expire = new Date(user.expire_time);
        if (now > expire) {
            return res.status(403).json({ error: '账号已过期，请联系管理员', expired: true });
        }
    }

    const token = generateToken(user);
    console.log(`✅ 用户 "${user.username}" (${user.role}) 登录成功`);
    res.json({
        token,
        user: {
            id: user.id,
            username: user.username,
            role: user.role,
            phone: user.phone || '',
            email: user.email || '',
            expire_time: user.expire_time || ''
        }
    });
});

// ---------- 用户注册 (公开) ---------- //
router.post('/api/register', (req, res) => {
    console.log('📝 注册请求:', req.body.phone);
    const { phone, password, username } = req.body;

    if (!phone || !password || !username) {
        return res.status(400).json({ error: '手机号、密码、用户名都不能为空' });
    }

    if (!/^1\d{10}$/.test(phone)) {
        return res.status(400).json({ error: '手机号格式不正确' });
    }

    const users = loadUsers();
    if (users.find(u => u.phone === phone)) {
        return res.status(400).json({ error: '该手机号已注册' });
    }
    if (users.find(u => u.username === username)) {
        return res.status(400).json({ error: '用户名已存在' });
    }

    const maxId = users.reduce((max, u) => Math.max(max, u.id), 0);
    const now = new Date();
    const expireDate = new Date(now);
    expireDate.setDate(expireDate.getDate() + 3); // 默认3天有效期

    const pad = n => String(n).padStart(2, '0');
    const expireTime = `${expireDate.getFullYear()}-${pad(expireDate.getMonth()+1)}-${pad(expireDate.getDate())} ${pad(expireDate.getHours())}:${pad(expireDate.getMinutes())}:${pad(expireDate.getSeconds())}`;

    const newUser = {
        id: maxId + 1,
        username,
        password,
        role: 'user',
        phone,
        email: '',
        expire_time: expireTime,
        created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };

    users.push(newUser);
    saveUsers(users);

    // 创建用户桌台数据目录
    const userDir = path.join(__dirname, 'data', 'user', String(newUser.id));
    const userTableFile = path.join(userDir, 'table.json');
    const userOrderFile = path.join(userDir, 'order.json');
    try {
        fs.mkdirSync(userDir, { recursive: true });
        if (!fs.existsSync(userTableFile)) {
            fs.writeFileSync(userTableFile, '[]', 'utf-8');
        }
        if (!fs.existsSync(userOrderFile)) {
            fs.writeFileSync(userOrderFile, '[]', 'utf-8');
        }
    } catch (e) {
        console.error('创建用户目录失败:', e.message);
    }

    // 注册后自动登录，返回 token
    const token = generateToken(newUser);
    console.log(`🎉 新用户注册成功: ${username}, 手机号: ${phone}, 有效期至: ${expireTime}`);
    res.status(201).json({
        token,
        user: {
            id: newUser.id,
            username: newUser.username,
            role: newUser.role,
            phone: newUser.phone,
            email: newUser.email,
            expire_time: newUser.expire_time
        }
    });
});

// ---------- 用户管理 (Admin only) ---------- //

// 获取所有用户
router.get('/api/users', authMiddleware, adminMiddleware, (req, res) => {
    const users = loadUsers();
    const safeUsers = users.map(u => ({
        id: u.id,
        username: u.username,
        role: u.role,
        phone: u.phone || '',
        email: u.email || '',
        expire_time: u.expire_time || '',
        created_at: u.created_at || ''
    }));
    res.json(safeUsers);
});

// 新增用户
router.post('/api/users', authMiddleware, adminMiddleware, (req, res) => {
    console.log('📝 收到新增用户请求:', req.body.username);
    const { username, password, role, phone, email, expire_time } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: '用户名和密码不能为空' });
    }
    if (!phone) {
        return res.status(400).json({ error: '手机号不能为空' });
    }

    const users = loadUsers();
    if (users.find(u => u.username === username)) {
        return res.status(400).json({ error: '用户名已存在' });
    }
    if (users.find(u => u.phone === phone)) {
        return res.status(400).json({ error: '手机号已存在' });
    }

    const maxId = users.reduce((max, u) => Math.max(max, u.id), 0);
    const newUser = {
        id: maxId + 1,
        username,
        password,
        role: role || 'user',
        phone: phone || '',
        email: email || '',
        expire_time: expire_time || '',
        created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };

    users.push(newUser);
    saveUsers(users);

    // 创建用户的桌台数据目录
    const userDir = path.join(__dirname, 'data', 'user', String(newUser.id));
    const userTableFile = path.join(userDir, 'table.json');
    const userOrderFile = path.join(userDir, 'order.json');
    try {
        fs.mkdirSync(userDir, { recursive: true });
        if (!fs.existsSync(userTableFile)) {
            fs.writeFileSync(userTableFile, '[]', 'utf-8');
        }
        if (!fs.existsSync(userOrderFile)) {
            fs.writeFileSync(userOrderFile, '[]', 'utf-8');
        }
    } catch (e) {
        console.error('创建用户目录失败:', e.message);
    }

    console.log(`👤 创建新用户: ID=${newUser.id}, 用户名=${username}, 角色=${newUser.role}`);
    res.status(201).json({
        id: newUser.id,
        username: newUser.username,
        role: newUser.role,
        phone: newUser.phone,
        email: newUser.email,
        expire_time: newUser.expire_time
    });
});

// 更新用户信息
router.put('/api/users/:id', authMiddleware, adminMiddleware, (req, res) => {
    const id = parseInt(req.params.id);
    const { username, password, role, phone, email, expire_time } = req.body;
    const users = loadUsers();
    const user = users.find(u => u.id === id);

    if (!user) return res.status(404).json({ error: '用户未找到' });

    if (role && req.currentUser.id === id && role !== user.role) {
        return res.status(400).json({ error: '不能修改自己的角色' });
    }

    // 手机号唯一性校验
    if (phone !== undefined && phone !== user.phone) {
        if (users.find(u => u.phone === phone && u.id !== id)) {
            return res.status(400).json({ error: '手机号已被其他用户使用' });
        }
    }

    if (username) user.username = username;
    if (password) user.password = password;
    if (role) user.role = role;
    if (phone !== undefined) user.phone = phone;
    if (email !== undefined) user.email = email;
    if (expire_time !== undefined) user.expire_time = expire_time;

    saveUsers(users);
    console.log(`✏️ 更新用户 ID=${id}: ${username || user.username}`);
    res.json({
        id: user.id,
        username: user.username,
        role: user.role,
        phone: user.phone,
        email: user.email,
        expire_time: user.expire_time
    });
});

// 删除用户
router.delete('/api/users/:id', authMiddleware, adminMiddleware, (req, res) => {
    const id = parseInt(req.params.id);
    if (id === req.currentUser.id) {
        return res.status(400).json({ error: '不能删除自己的账号' });
    }

    const users = loadUsers();
    const idx = users.findIndex(u => u.id === id);
    if (idx === -1) return res.status(404).json({ error: '用户未找到' });

    users.splice(idx, 1);
    saveUsers(users);

    const userDir = path.join(__dirname, 'data', 'user', String(id));
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {}

    console.log(`🗑️ 删除用户 ID=${id}`);
    res.status(204).end();
});

// 获取当前登录用户信息
router.get('/api/me', authMiddleware, (req, res) => {
    res.json({
        id: req.currentUser.id,
        username: req.currentUser.username,
        role: req.currentUser.role,
        phone: req.currentUser.phone || '',
        email: req.currentUser.email || '',
        expire_time: req.currentUser.expire_time || ''
    });
});

module.exports = { router, authMiddleware, adminMiddleware };