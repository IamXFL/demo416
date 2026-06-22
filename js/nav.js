// nav.js - 公共导航组件
// 所有页面共用同一套导航栏，方便维护

function initNav(pageName) {
    const user = checkAuth();
    if (!user) return;

    // 页面标题映射
    const titles = {
        tables: '桌台管理',
        orders: '订单中心',
        users: '用户管理'
    };

    // 当前页高亮 class
    const activeMap = {
        tables: { tables: 'active-tab', orders: '', users: '' },
        orders: { tables: '', orders: 'active-tab', users: '' },
        users: { tables: '', orders: '', users: 'active-tab' }
    };

    const act = activeMap[pageName] || activeMap.tables;
    const isAdmin = user.role === 'admin';

    // 替换占位符
    const html = `
    <div class="nav-bar" style="background:#f8f9fa;padding:0.8rem 1.2rem;border-radius:10px;margin-bottom:1.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
            <span style="font-weight:700;color:#333;"><i class="fas fa-utensils"></i> ${titles[pageName] || '桌台管理'}</span>
            <button onclick="logout()" style="background:#ff6b6b;color:white;border:none;padding:0.4rem 1rem;border-radius:8px;cursor:pointer;font-size:0.85rem;font-weight:600;">
                <i class="fas fa-sign-out-alt"></i> 退出
            </button>
        </div>
        <div style="display:flex;align-items:center;gap:1.2rem;margin-top:0.5rem;flex-wrap:wrap;color:#666;font-size:0.9rem;">
            <span><i class="fas fa-user"></i> <span id="currentUserName">${user.username}</span></span>
            <span id="expireInfo"><i class="fas fa-clock"></i> 账户有效期截止 <span id="expireTimeText">${user.role === 'admin' ? '永久有效' : (user.expire_time || '无')}</span></span>
            <span id="countdownInfo" style="display:none;font-weight:600;"></span>
        </div>
    </div>
    <div class="nav-tabs">
        <a href="/tables.html" class="nav-tab ${act.tables}"><i class="fas fa-chair"></i> 桌位管理</a>
        <a href="/orders.html" class="nav-tab ${act.orders}"><i class="fas fa-receipt"></i> 订单管理</a>
        <a href="/users.html" class="nav-tab ${act.users}" id="adminNavLink" style="${isAdmin ? '' : 'display:none;'}"><i class="fas fa-users-cog"></i> 用户管理</a>
    </div>`;

    document.getElementById('nav-placeholder').innerHTML = html;

    // 有效期倒计时（非管理员）
    if (user.role !== 'admin' && user.expire_time) {
        const expireDate = new Date(user.expire_time);
        const countdownInfo = document.getElementById('countdownInfo');

        function updateCountdown() {
            const now = new Date();
            const diff = expireDate - now;
            if (diff <= 0) {
                countdownInfo.style.display = 'inline';
                countdownInfo.textContent = '⚠️ 已过期';
                countdownInfo.style.color = '#dc3545';
                return;
            }
            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const secs = Math.floor((diff % (1000 * 60)) / 1000);

            countdownInfo.style.display = 'inline';
            if (days > 0) {
                countdownInfo.textContent = `还剩 ${days}天${hours}小时${mins}分${secs}秒`;
            } else {
                countdownInfo.textContent = `还剩 ${hours}小时${mins}分${secs}秒`;
            }
            if (days < 1) countdownInfo.style.color = '#dc3545';
            else if (days < 3) countdownInfo.style.color = '#e67e22';
            else countdownInfo.style.color = '#28a745';

            setTimeout(updateCountdown, 1000);
        }
        updateCountdown();
    }
}

// ---------- 认证工具（各页面共用） ---------- //
function getToken() {
    return localStorage.getItem('token') || '';
}

function getHeaders() {
    return { 'Content-Type': 'application/json', 'Authorization': getToken() };
}

function checkAuth() {
    const token = getToken();
    const userStr = localStorage.getItem('user');
    if (!token || !userStr) { window.location.href = '/'; return null; }
    return JSON.parse(userStr);
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/';
}