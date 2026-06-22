// orders.js - 订单管理前端逻辑

const API_ORDERS = '/api/orders';
const API_ORDERS_STATS = '/api/orders/stats';

// ---------- 状态 ---------- //
let currentPage = 1;
let currentPageSize = 20;
let currentStartDate = '';
let currentEndDate = '';
let currentTotal = 0;
let currentList = [];
let statsOffset = 0; // 统计日期偏移

// ---------- DOM ---------- //
const tbody = document.querySelector('#ordersTable tbody');
const pagination = document.getElementById('pagination');
const orderCount = document.getElementById('orderCount');
const pageTotal = document.getElementById('pageTotal');
const filterTotal = document.getElementById('filterTotal');
const filterAmount = document.getElementById('filterAmount');
const totalSummary = document.getElementById('totalSummary');
const statsGrid = document.getElementById('statsGrid');
const statsDateRange = document.getElementById('statsDateRange');

// ---------- API ---------- //
async function fetchOrders(page = 1, pageSize = 20, startDate = '', endDate = '') {
    const params = new URLSearchParams({ page, pageSize });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const res = await fetch(`${API_ORDERS}?${params}`, { headers: getHeaders() });
    if (res.status === 401) { logout(); return null; }
    if (!res.ok) throw new Error((await res.json()).error || '获取失败');
    return res.json();
}

async function fetchStats(days = 7) {
    const res = await fetch(`${API_ORDERS_STATS}?days=${days}`, { headers: getHeaders() });
    if (!res.ok) throw new Error('获取统计失败');
    return res.json();
}

// ---------- 渲染统计 ---------- //
async function loadStats(dir) {
    if (dir) statsOffset += dir;
    if (statsOffset < 0) statsOffset = 0;
    const days = 7;

    try {
        const data = await fetchStats(days + statsOffset * days);
        // 取最近 days 天
        const allStats = data.stats || [];
        const totalDays = data.totalDays || days;
        const showStats = allStats.slice(-days);

        if (showStats.length === 0) {
            statsGrid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;padding:1rem;"><p>暂无统计数据</p></div>';
            statsDateRange.textContent = '暂无数据';
            return;
        }

        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;

        let html = '';
        showStats.forEach(s => {
            const isToday = s.date === todayStr;
            html += `
                <div class="stat-day ${isToday ? 'today' : ''}">
                    <div class="day-date">${s.date} ${isToday ? '<span class="day-label">今天</span>' : ''}</div>
                    <div class="day-amount">¥${s.amount.toFixed(2)}</div>
                </div>
            `;
        });
        statsGrid.innerHTML = html;

        if (showStats.length > 0) {
            statsDateRange.textContent = `${showStats[0].date} ~ ${showStats[showStats.length-1].date}`;
        }
    } catch (err) {
        statsGrid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#dc3545;padding:1rem;">加载统计失败: ${err.message}</div>`;
    }
}

function resetStats() {
    statsOffset = 0;
    loadStats(0);
}

// ---------- 渲染订单列表 ---------- //
function renderOrders(data) {
    const { list, total, page, pageSize, totalPages } = data;
    currentList = list;
    currentTotal = total;

    orderCount.textContent = `(共 ${total} 条)`;

    if (!list || list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" class="empty-state"><i class="fas fa-box-open"></i><p>暂无订单</p></td></tr>`;
        pagination.innerHTML = '';
        totalSummary.style.display = 'none';
        return;
    }

    // 计算当前页合计
    let pageSum = 0;
    let html = '';
    list.forEach(o => {
        pageSum += o.cost || 0;
        html += `
            <tr>
                <td style="font-family:monospace;font-size:0.8rem;">${o.orderNo || '-'}</td>
                <td><strong>${o.tableName}</strong></td>
                <td>${o.userName}</td>
                <td>${o.description || '-'}</td>
                <td>${o.startTime || '-'}</td>
                <td>${o.endTime || '-'}</td>
                <td class="text-right">${o.durationHours != null ? o.durationHours.toFixed(2) : '-'}</td>
                <td class="text-right">¥${(o.pricePerHour || 0).toFixed(2)}</td>
                <td class="text-right cost-cell">¥${(o.cost || 0).toFixed(2)}</td>
            </tr>
        `;
    });
    tbody.innerHTML = html;

    // 汇总
    pageTotal.textContent = `¥${pageSum.toFixed(2)}`;
    filterAmount.textContent = `¥${(data.totalAmount || 0).toFixed(2)}`;
    filterTotal.textContent = `共 ${total} 条`;
    totalSummary.style.display = 'flex';

    // 分页
    renderPagination(page, totalPages);
}

function renderPagination(page, totalPages) {
    if (totalPages <= 1) {
        pagination.innerHTML = '';
        return;
    }

    let html = '';
    html += `<button onclick="goPage(${page - 1})" ${page <= 1 ? 'disabled' : ''}><i class="fas fa-chevron-left"></i> 上一页</button>`;

    // 显示页码
    const maxShow = 5;
    let start = Math.max(1, page - Math.floor(maxShow / 2));
    let end = Math.min(totalPages, start + maxShow - 1);
    if (end - start + 1 < maxShow) {
        start = Math.max(1, end - maxShow + 1);
    }

    if (start > 1) {
        html += `<button onclick="goPage(1)">1</button>`;
        if (start > 2) html += `<span style="color:#999;padding:0 0.3rem;">…</span>`;
    }
    for (let i = start; i <= end; i++) {
        html += `<button onclick="goPage(${i})" style="${i === page ? 'background:#667eea;color:white;border-color:#667eea;' : ''}">${i}</button>`;
    }
    if (end < totalPages) {
        if (end < totalPages - 1) html += `<span style="color:#999;padding:0 0.3rem;">…</span>`;
        html += `<button onclick="goPage(${totalPages})">${totalPages}</button>`;
    }

    html += `<button onclick="goPage(${page + 1})" ${page >= totalPages ? 'disabled' : ''}>下一页 <i class="fas fa-chevron-right"></i></button>`;
    html += `<span class="page-info">第 ${page}/${totalPages} 页</span>`;

    pagination.innerHTML = html;
}

function goPage(p) {
    currentPage = p;
    loadOrders();
}

// ---------- 加载订单 ---------- //
async function loadOrders() {
    try {
        const data = await fetchOrders(currentPage, currentPageSize, currentStartDate, currentEndDate);
        if (data) renderOrders(data);
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:#dc3545;padding:2rem;">加载失败: ${err.message}</td></tr>`;
    }
}

// ---------- 筛选 ---------- //
function searchOrders() {
    currentStartDate = document.getElementById('filterStart').value;
    currentEndDate = document.getElementById('filterEnd').value;
    currentPage = 1;
    loadOrders();
}

function resetFilters() {
    document.getElementById('filterStart').value = '';
    document.getElementById('filterEnd').value = '';
    currentStartDate = '';
    currentEndDate = '';
    currentPage = 1;
    loadOrders();
}

// ---------- 初始化 ---------- //
document.addEventListener('DOMContentLoaded', () => {
    initNav('orders');
    loadOrders();
    loadStats(0);
});