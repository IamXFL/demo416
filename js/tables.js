// 桌台管理 - 前端逻辑
const API_BASE = '/api/tables';

// DOM 元素
const tableGrid = document.getElementById('tableGrid');
const addTableForm = document.getElementById('addTableForm');
const tableNameInput = document.getElementById('tableName');
const tablePriceInput = document.getElementById('tablePrice');
const tableDescriptionInput = document.getElementById('tableDescription');
const tableCount = document.getElementById('tableCount');

// 费用弹窗
const costModal = document.getElementById('costModal');
const modalTableName = document.getElementById('modalTableName');
const modalCost = document.getElementById('modalCost');
const modalDetail = document.getElementById('modalDetail');

// 开始计时弹窗
const startModal = document.getElementById('startModal');
const startModalTableName = document.getElementById('startModalTableName');
const startModalDesc = document.getElementById('startModalDesc');
const confirmStartBtn = document.getElementById('confirmStartBtn');
let pendingStartId = null; // 待开始的桌台 ID

// ---------- 工具函数 ---------- //
function formatTime(d) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function getNowString() {
    return formatTime(new Date());
}

// ---------- API 调用 ---------- //
async function fetchTables() {
    const res = await fetch(API_BASE, { headers: getHeaders() });
    if (res.status === 401) { logout(); return []; }
    return res.json();
}

async function addTable(name, pricePerHour, description) {
    const res = await fetch(API_BASE, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ name, pricePerHour, description })
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '添加失败');
    }
    return res.json();
}

async function updateTable(id, data) {
    const res = await fetch(`${API_BASE}/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '更新失败');
    }
    return res.json();
}

async function deleteTable(id) {
    const res = await fetch(`${API_BASE}/${id}`, { method: 'DELETE', headers: getHeaders() });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '删除失败');
    }
    return true;
}

async function startTiming(id) {
    const res = await fetch(`${API_BASE}/${id}/start`, { method: 'POST', headers: getHeaders() });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '开始计时失败');
    }
    return res.json();
}

async function endTiming(id) {
    const res = await fetch(`${API_BASE}/${id}/end`, { method: 'POST', headers: getHeaders() });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '结束计时失败');
    }
    return res.json();
}

// ---------- 渲染 ---------- //
function renderTables(tables) {
    if (!tables || tables.length === 0) {
        tableGrid.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1;">
                <i class="fas fa-box-open"></i>
                <p>暂无桌台，请在上方添加</p>
            </div>
        `;
        tableCount.textContent = '共 0 张桌台';
        return;
    }

    tableCount.textContent = `共 ${tables.length} 张桌台`;

    let html = '';
    tables.forEach(t => {
        const isAvailable = t.status === 'available';
        const isOccupied = t.status === 'occupied';
        const cardClass = isAvailable ? 'available' : 'occupied';
        const statusText = isAvailable ? '空闲' : '使用中';
        const statusClass = isAvailable ? 'status-available' : 'status-occupied';

        // 计算进行中的时长
        let durationDisplay = '';
        if (isOccupied && t.startTime) {
            const start = new Date(t.startTime);
            const now = new Date();
            const ms = now - start;
            const hours = Math.floor(ms / (1000 * 60 * 60));
            const mins = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
            durationDisplay = `${hours}小时${mins}分钟`;
        }

        // 上次消费记录
        let lastCostDisplay = '';
        if (t.cost !== undefined && t.cost !== null && !isOccupied) {
            lastCostDisplay = `
                <div class="info-row">
                    <span class="label">上次消费</span>
                    <span class="value cost-value">¥${t.cost.toFixed(2)}</span>
                </div>
                <div class="info-row">
                    <span class="label">使用时长</span>
                    <span class="value">${t.durationHours} 小时</span>
                </div>
            `;
        }

        const desc = t.description || '';
        const descHtml = desc ? `
                    <div class="info-row">
                        <span class="label">备注</span>
                        <span class="value"><span style="background:#e8f4fd;color:#0056b3;padding:0.15rem 0.6rem;border-radius:10px;font-size:0.85rem;">${desc}</span></span>
                    </div>
        ` : '';

        html += `
            <div class="table-card ${cardClass}" data-id="${t.id}">
                <div class="table-card-header">
                    <h3><i class="fas fa-chair"></i> ${t.name}</h3>
                    <div class="table-actions">
                        <button class="btn-edit-card" onclick="showEditForm(${t.id})" title="编辑">
                            <i class="fas fa-pen"></i>
                        </button>
                        <button class="btn-delete-card" onclick="confirmDelete(${t.id}, '${t.name}')" title="删除">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>

                <!-- 内联编辑表单 -->
                <div id="editForm-${t.id}" class="edit-form-card" style="display:none;">
                    <div class="form-row">
                        <input type="text" id="editName-${t.id}" value="${t.name}" placeholder="桌台名称">
                        <input type="number" id="editPrice-${t.id}" value="${t.pricePerHour}" step="0.1" min="0" placeholder="价格/小时">
                    </div>
                    <div class="form-row">
                        <input type="text" id="editDesc-${t.id}" value="${desc}" placeholder="备注描述（如：包天、VIP）" style="width:100%;">
                    </div>
                    <div class="form-actions">
                        <button class="btn-save-edit" onclick="saveEdit(${t.id})"><i class="fas fa-save"></i> 保存</button>
                        <button class="btn-cancel-edit" onclick="hideEditForm(${t.id})"><i class="fas fa-times"></i> 取消</button>
                    </div>
                </div>

                <div class="table-card-body">
                    <div class="info-row">
                        <span class="label">状态</span>
                        <span class="value"><span class="status-badge ${statusClass}">${statusText}</span></span>
                    </div>
                    <div class="info-row">
                        <span class="label">价格</span>
                        <span class="value">¥${t.pricePerHour}/小时</span>
                    </div>
                    ${descHtml}
                    ${isOccupied && t.startTime ? `
                    <div class="info-row">
                        <span class="label">开始时间</span>
                        <span class="value">${t.startTime}</span>
                    </div>
                    <div class="info-row">
                        <span class="label">已用时长</span>
                        <span class="value" id="duration-${t.id}">${durationDisplay}</span>
                    </div>
                    ` : ''}
                    ${lastCostDisplay}
                </div>

                <div class="table-card-footer">
                    ${isAvailable ? `
                        <button class="btn-start" onclick="handleStart(${t.id})">
                            <i class="fas fa-play"></i> 开始计时
                        </button>
                        <button class="btn-end" disabled>
                            <i class="fas fa-stop"></i> 结束计时
                        </button>
                    ` : `
                        <button class="btn-start" disabled>
                            <i class="fas fa-play"></i> 计时中
                        </button>
                        <button class="btn-end" onclick="handleEnd(${t.id})">
                            <i class="fas fa-stop"></i> 结束计时
                        </button>
                    `}
                </div>
            </div>
        `;
    });

    tableGrid.innerHTML = html;

    // 如果有占用中的桌台，启动定时器更新时长显示
    tables.forEach(t => {
        if (t.status === 'occupied' && t.startTime) {
            updateDuration(t.id, t.startTime);
        }
    });
}

// 更新进行中的时长显示
function updateDuration(id, startTimeStr) {
    const el = document.getElementById(`duration-${id}`);
    if (!el) return;

    const start = new Date(startTimeStr);
    const now = new Date();
    const ms = now - start;
    const hours = Math.floor(ms / (1000 * 60 * 60));
    const mins = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((ms % (1000 * 60)) / 1000);
    el.textContent = `${hours}小时${mins}分钟${secs}秒`;

    // 每秒更新
    setTimeout(() => updateDuration(id, startTimeStr), 1000);
}

// ---------- 事件处理 ---------- //

// 添加桌台
addTableForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = tableNameInput.value.trim();
    const pricePerHour = parseFloat(tablePriceInput.value);
    const description = tableDescriptionInput.value.trim();

    if (!name) {
        alert('请输入桌台名称');
        return;
    }
    if (isNaN(pricePerHour) || pricePerHour < 0) {
        alert('请输入有效的价格');
        return;
    }

    try {
        await addTable(name, pricePerHour, description);
        tableNameInput.value = '';
        tablePriceInput.value = '';
        tableDescriptionInput.value = '';
        await loadAndRender();
    } catch (err) {
        alert('添加失败: ' + err.message);
    }
});

// 开始计时 — 弹出确认弹窗，可输入备注描述
async function handleStart(id) {
    // 获取当前桌台数据，回填已有备注
    try {
        const res = await fetch(API_BASE, { headers: getHeaders() });
        if (res.status === 401) { logout(); return; }
        const tables = await res.json();
        const table = tables.find(t => t.id === id);
        if (!table) {
            alert('桌台不存在');
            return;
        }
        if (table.status === 'occupied') {
            alert('该桌台正在使用中');
            return;
        }
        // 显示弹窗，回填现有备注
        pendingStartId = id;
        startModalTableName.textContent = table.name;
        startModalDesc.value = table.description || '';
        startModal.classList.add('active');
    } catch (err) {
        alert('获取桌台信息失败: ' + err.message);
    }
}

// 关闭开始计时弹窗
function closeStartModal() {
    startModal.classList.remove('active');
    pendingStartId = null;
}

// 确认开始计时
confirmStartBtn.addEventListener('click', async () => {
    const id = pendingStartId;
    if (!id) return;

    const description = startModalDesc.value.trim();
    closeStartModal();

    try {
        // 先更新备注描述（如果输入了内容）
        if (description) {
            await updateTable(id, { description });
        }
        // 再开始计时
        await startTiming(id);
        await loadAndRender();
    } catch (err) {
        alert('开始计时失败: ' + err.message);
    }
});

// 点击遮罩关闭开始弹窗
startModal.addEventListener('click', (e) => {
    if (e.target === startModal) closeStartModal();
});

// 结束计时
async function handleEnd(id) {
    if (!confirm('确定结束该桌台的计时并结算费用吗？')) return;
    try {
        const table = await endTiming(id);
        // 显示费用弹窗
        showCostModal(table);
        await loadAndRender();
    } catch (err) {
        alert('结束计时失败: ' + err.message);
    }
}

// 显示费用结算弹窗
function showCostModal(table) {
    modalTableName.textContent = table.name;
    modalCost.textContent = table.cost.toFixed(2);
    modalDetail.innerHTML = `
        <div>🕐 开始时间: ${table.startTime}</div>
        <div>⏹️ 结束时间: ${table.endTime}</div>
        <div>⏱️ 使用时长: ${table.durationHours} 小时</div>
        <div>💰 单价: ¥${table.pricePerHour}/小时</div>
        <div style="margin-top:0.5rem;font-size:1.2rem;font-weight:bold;color:#333;">
            合计: <span style="color:#28a745;">¥${table.cost.toFixed(2)}</span>
        </div>
    `;
    costModal.classList.add('active');
}

// 关闭费用弹窗
function closeCostModal() {
    costModal.classList.remove('active');
}

// 点击遮罩关闭弹窗
costModal.addEventListener('click', (e) => {
    if (e.target === costModal) closeCostModal();
});

// 显示编辑表单
function showEditForm(id) {
    document.getElementById(`editForm-${id}`).style.display = 'block';
}

// 隐藏编辑表单
function hideEditForm(id) {
    document.getElementById(`editForm-${id}`).style.display = 'none';
}

// 保存编辑
async function saveEdit(id) {
    const name = document.getElementById(`editName-${id}`).value.trim();
    const pricePerHour = parseFloat(document.getElementById(`editPrice-${id}`).value);
    const description = document.getElementById(`editDesc-${id}`).value.trim();

    if (!name) {
        alert('桌台名称不能为空');
        return;
    }
    if (isNaN(pricePerHour) || pricePerHour < 0) {
        alert('请输入有效的价格');
        return;
    }

    try {
        await updateTable(id, { name, pricePerHour, description });
        hideEditForm(id);
        await loadAndRender();
    } catch (err) {
        alert('更新失败: ' + err.message);
    }
}

// 确认删除
async function confirmDelete(id, name) {
    if (!confirm(`确定要删除桌台「${name}」吗？此操作不可撤销！`)) return;
    try {
        await deleteTable(id);
        await loadAndRender();
    } catch (err) {
        alert('删除失败: ' + err.message);
    }
}

// ---------- 加载与初始化 ---------- //
async function loadAndRender() {
    try {
        const tables = await fetchTables();
        renderTables(tables);
    } catch (err) {
        console.error('加载桌台数据失败:', err);
        tableGrid.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1;color:#dc3545;">
                <i class="fas fa-exclamation-triangle"></i>
                <p>加载数据失败: ${err.message}</p>
            </div>
        `;
    }
}

// 页面加载
document.addEventListener('DOMContentLoaded', () => {
    initNav('tables');
    loadAndRender();
});