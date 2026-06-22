// users.js - 用户管理前端逻辑 (Admin only)

const API_USERS = '/api/users';

// 检查管理员权限
function checkAdmin() {
    const user = checkAuth();
    if (!user) return null;
    if (user.role !== 'admin') {
        window.location.href = '/tables.html';
        return null;
    }
    return user;
}

// 格式化时间
function formatDateTime(d) {
    if (!d) return '-';
    const date = new Date(d);
    const pad = n => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// ---------- API 调用 ---------- //
async function fetchUsers() {
    const res = await fetch(API_USERS, { headers: getHeaders() });
    if (res.status === 401) { logout(); return []; }
    if (!res.ok) throw new Error((await res.json()).error || '获取失败');
    return res.json();
}

async function addUser(data) {
    const res = await fetch(API_USERS, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error((await res.json()).error || '添加失败');
    return res.json();
}

async function updateUser(id, data) {
    const res = await fetch(`${API_USERS}/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error((await res.json()).error || '更新失败');
    return res.json();
}

async function deleteUser(id) {
    const res = await fetch(`${API_USERS}/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
    });
    if (!res.ok) throw new Error((await res.json()).error || '删除失败');
    return true;
}

// ---------- 渲染 ---------- //
function renderUsers(users) {
    const tbody = document.querySelector('#usersTable tbody');
    const count = document.getElementById('userCount');

    if (!users || users.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">暂无用户</td></tr>`;
        count.textContent = '(共 0 人)';
        return;
    }

    count.textContent = `(共 ${users.length} 人)`;
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

    let html = '';
    users.forEach(u => {
        const isExpired = u.role === 'user' && u.expire_time && new Date() > new Date(u.expire_time);
        const statusHtml = isExpired
            ? '<span class="expired"><i class="fas fa-times-circle"></i> 已过期</span>'
            : '<span class="active-status"><i class="fas fa-check-circle"></i> 正常</span>';
        const roleHtml = u.role === 'admin'
            ? '<span class="role-badge role-admin">管理员</span>'
            : '<span class="role-badge role-user">普通用户</span>';
        const isSelf = u.id === currentUser.id;

        html += `
            <tr>
                <td>${u.id}</td>
                <td><strong>${u.username}</strong></td>
                <td>${roleHtml}</td>
                <td>${u.phone || '-'}</td>
                <td>${u.expire_time ? formatDateTime(u.expire_time) : '-'}</td>
                <td>${statusHtml}</td>
                <td>
                    <div class="actions">
                        <button class="btn-sm btn-edit-user" onclick="showEditModal(${u.id}, '${u.username}', '${u.role}', '${u.phone || ''}', '${u.expire_time || ''}')">
                            <i class="fas fa-pen"></i> 编辑
                        </button>
                        ${!isSelf ? `
                        <button class="btn-sm btn-delete-user" onclick="confirmDelete(${u.id}, '${u.username}')">
                            <i class="fas fa-trash"></i> 删除
                        </button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

// ---------- 编辑弹窗 ---------- //
let editUserId = null;

function showEditModal(id, username, role, phone, expireTime) {
    editUserId = id;
    document.getElementById('editUsername').value = username;
    document.getElementById('editRole').value = role;
    document.getElementById('editPhone').value = phone || '';

    // 转换过期时间为 datetime-local 格式
    if (expireTime) {
        const d = new Date(expireTime);
        const pad = n => String(n).padStart(2, '0');
        const localStr = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
        document.getElementById('editExpire').value = localStr;
    } else {
        document.getElementById('editExpire').value = '';
    }

    document.getElementById('editPassword').value = '';
    document.getElementById('editModal').classList.add('active');
}

function closeEditModal() {
    document.getElementById('editModal').classList.remove('active');
    editUserId = null;
}

document.getElementById('editForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editUserId) return;

    const data = {
        username: document.getElementById('editUsername').value.trim(),
        role: document.getElementById('editRole').value,
        phone: document.getElementById('editPhone').value.trim(),
    };

    const password = document.getElementById('editPassword').value.trim();
    if (password) data.password = password;

    const expireInput = document.getElementById('editExpire').value;
    if (expireInput) {
        // 将 datetime-local 转成标准格式
        const d = new Date(expireInput);
        const pad = n => String(n).padStart(2, '0');
        data.expire_time = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:59`;
    } else {
        data.expire_time = '';
    }

    try {
        await updateUser(editUserId, data);
        closeEditModal();
        await loadAndRender();
    } catch (err) {
        alert('更新失败: ' + err.message);
    }
});

// 点击遮罩关闭
document.getElementById('editModal')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('editModal')) closeEditModal();
});

// ---------- 删除 ---------- //
async function confirmDelete(id, username) {
    if (!confirm(`确定要删除用户「${username}」吗？此操作不可撤销！`)) return;
    try {
        await deleteUser(id);
        await loadAndRender();
    } catch (err) {
        alert('删除失败: ' + err.message);
    }
}

// ---------- 新增用户 ---------- //
document.getElementById('addUserForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
        username: document.getElementById('newUsername').value.trim(),
        password: document.getElementById('newPassword').value.trim(),
        role: document.getElementById('newRole').value,
        phone: document.getElementById('newPhone').value.trim(),
    };

    const expireInput = document.getElementById('newExpire').value;
    if (expireInput) {
        const d = new Date(expireInput);
        const pad = n => String(n).padStart(2, '0');
        data.expire_time = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:59`;
    }

    try {
        await addUser(data);
        document.getElementById('addUserForm').reset();
        await loadAndRender();
    } catch (err) {
        alert('添加失败: ' + err.message);
    }
});

// ---------- 加载 ---------- //
async function loadAndRender() {
    try {
        const users = await fetchUsers();
        renderUsers(users);
    } catch (err) {
        console.error('加载用户列表失败:', err);
    }
}

// ---------- 初始化 ---------- //
document.addEventListener('DOMContentLoaded', () => {
    const user = checkAdmin();
    if (!user) return;
    initNav('users');
    loadAndRender();
});