const MAX_ORDER_AMOUNT = 99999999.99;

const state = {
  token: localStorage.getItem('soa_jwt_token') || '',
  userName: localStorage.getItem('soa_user_name') || '',
  authMode: 'login',
  products: [],
  orders: [],
  reportedOrderIds: new Set(),
  cart: [], // { productId, quantity }
  activeOrder: null,
  activeOrderReported: false,
  liveSteps: [],
};

// ===== TIỆN ÍCH =====
function fmtMoney(n) {
  return Number(n || 0).toLocaleString('vi-VN') + ' đ';
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString('vi-VN');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(message, type = 'info') {
  const box = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

async function apiFetch(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token && !options.skipAuth) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    if (res.status === 401 && !options.skipAuth) {
      toast('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại', 'error');
      logout(true);
    }
    const msg = Array.isArray(data?.message)
      ? data.message.join('; ')
      : data?.message || `Lỗi HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

// ===== HEALTH CHECK 4 SERVICES =====
async function refreshHealth() {
  try {
    const data = await apiFetch('/api/health', { skipAuth: true });
    const bar = document.getElementById('healthBar');
    bar.innerHTML = data.services
      .map(
        (s) => `
        <span class="health-pill ${s.online ? 'online' : 'offline'}" title="${escapeHtml(s.url)} (${s.latencyMs}ms)">
          <span class="health-dot"></span>
          ${escapeHtml(s.key.toUpperCase())} :${s.url.split(':').pop()}
        </span>`,
      )
      .join('');
  } catch {
    document.getElementById('healthBar').innerHTML =
      '<span class="health-pill offline"><span class="health-dot"></span>Không kiểm tra được dịch vụ</span>';
  }
}

// ===== ĐĂNG NHẬP / ĐĂNG KÝ =====
function switchAuthMode(mode) {
  state.authMode = mode;
  document.getElementById('tabLoginBtn').classList.toggle('active', mode === 'login');
  document.getElementById('tabRegisterBtn').classList.toggle('active', mode === 'register');
  document.getElementById('authSubmitBtn').textContent =
    mode === 'login' ? 'Đăng nhập & Lấy JWT Token' : 'Đăng ký tài khoản mới';
}

async function submitAuth(event) {
  event.preventDefault();
  const userName = document.getElementById('authUserName').value.trim();
  const password = document.getElementById('authPassword').value;
  if (!userName || !password) return;

  const btn = document.getElementById('authSubmitBtn');
  btn.disabled = true;
  try {
    if (state.authMode === 'register') {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        skipAuth: true,
        body: { userName, password },
      });
      toast(`Đăng ký tài khoản "${userName}" thành công! Đang đăng nhập...`, 'success');
    }

    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: { userName, password },
    });

    state.token = res.access_token;
    state.userName = userName;
    localStorage.setItem('soa_jwt_token', state.token);
    localStorage.setItem('soa_user_name', state.userName);
    toast(`Xin chào ${userName}! Xác thực JWT thành công.`, 'success');
    showApp();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

function logout(silent = false) {
  state.token = '';
  state.userName = '';
  localStorage.removeItem('soa_jwt_token');
  localStorage.removeItem('soa_user_name');
  document.getElementById('authSection').classList.remove('hidden');
  document.getElementById('appSection').classList.add('hidden');
  document.getElementById('userBadge').classList.add('hidden');
  document.getElementById('logoutBtn').classList.add('hidden');
  if (!silent) toast('Đã đăng xuất', 'info');
}

async function showApp() {
  document.getElementById('authSection').classList.add('hidden');
  document.getElementById('appSection').classList.remove('hidden');
  const badge = document.getElementById('userBadge');
  badge.textContent = `👤 ${state.userName || 'User'}`;
  badge.classList.remove('hidden');
  document.getElementById('logoutBtn').classList.remove('hidden');

  await Promise.all([loadProducts(), loadOrders(), loadReports(), loadHistory()]);
}

// ===== CHUYỂN TAB =====
function switchTab(tabName) {
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
  });
  if (tabName === 'shop') loadProducts();
  if (tabName === 'orders') loadOrders();
  if (tabName === 'reports') loadReports();
  if (tabName === 'history') loadHistory();
}

// ===== BƯỚC 1: SẢN PHẨM & GIỎ HÀNG =====
async function loadProducts() {
  try {
    state.products = await apiFetch('/workflow/products');
    renderProducts();
    renderCart();
  } catch (err) {
    document.getElementById('productGrid').innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

function renderProducts() {
  const q = (document.getElementById('productSearch')?.value || '').trim().toLowerCase();
  const list = state.products.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q),
  );

  const grid = document.getElementById('productGrid');
  if (list.length === 0) {
    grid.innerHTML = '<div class="empty-state">Không có sản phẩm nào phù hợp.</div>';
    return;
  }

  grid.innerHTML = list
    .map((p) => {
      const badgeClass =
        p.quantity <= 0
          ? 'badge-danger'
          : p.quantity <= 5
            ? 'badge-warning'
            : 'badge-success';
      const stockText =
        p.quantity <= 0 ? 'Hết hàng' : `Còn ${p.quantity} SP`;
      return `
        <div class="product-card">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:start;gap:6px">
              <h3 class="product-name">${escapeHtml(p.name)}</h3>
              <span class="badge badge-muted">#${p.id}</span>
            </div>
            <p class="product-desc">${escapeHtml(p.description || 'Không có mô tả')}</p>
          </div>
          <div>
            <div class="product-price">${fmtMoney(p.price)}</div>
            <div class="product-meta">
              <span class="badge ${badgeClass}">${stockText}</span>
              <div style="display:flex;gap:4px">
                <button class="btn btn-outline btn-sm" onclick="openProductModal(${p.id})" title="Sửa / Nhập kho">
                  Sửa
                </button>
                <button
                  class="btn btn-primary btn-sm"
                  ${p.quantity <= 0 ? 'disabled' : ''}
                  onclick="addToCart(${p.id})"
                >
                  + Giỏ
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function addToCart(productId) {
  const product = state.products.find((p) => p.id === productId);
  if (!product || product.quantity <= 0) return;

  const existing = state.cart.find((c) => c.productId === productId);
  if (existing) {
    if (existing.quantity >= product.quantity) {
      toast(`Sản phẩm "${product.name}" chỉ còn ${product.quantity} trong kho`, 'error');
      return;
    }
    existing.quantity += 1;
  } else {
    state.cart.push({ productId, quantity: 1 });
  }
  renderCart();
}

function updateCartQty(productId, delta) {
  const item = state.cart.find((c) => c.productId === productId);
  const product = state.products.find((p) => p.id === productId);
  if (!item || !product) return;

  const next = item.quantity + delta;
  if (next <= 0) {
    state.cart = state.cart.filter((c) => c.productId !== productId);
  } else if (next > product.quantity) {
    toast(`Vượt quá tồn kho (${product.quantity}) của "${product.name}"`, 'error');
    return;
  } else {
    item.quantity = next;
  }
  renderCart();
}

function clearCart() {
  state.cart = [];
  renderCart();
}

function renderCart() {
  const container = document.getElementById('cartItems');
  const totalEl = document.getElementById('cartTotal');
  const noteEl = document.getElementById('cartEstimateNote');

  if (state.cart.length === 0) {
    container.innerHTML = '<div class="empty-state">Chưa có sản phẩm nào trong giỏ hàng.</div>';
    totalEl.textContent = '0 đ';
    noteEl.textContent = 'Dự kiến lợi nhuận (30%): 0 đ';
    return;
  }

  let total = 0;
  container.innerHTML = state.cart
    .map((c) => {
      const p = state.products.find((x) => x.id === c.productId);
      if (!p) return '';
      const lineTotal = Number(p.price) * c.quantity;
      total += lineTotal;
      return `
        <div class="cart-item">
          <div>
            <div style="font-weight:600;font-size:13px">${escapeHtml(p.name)}</div>
            <div style="font-size:12px;color:var(--muted)">
              ${fmtMoney(p.price)} × ${c.quantity} = <strong>${fmtMoney(lineTotal)}</strong>
            </div>
          </div>
          <div class="cart-qty">
            <button onclick="updateCartQty(${p.id}, -1)">-</button>
            <span style="min-width:22px;text-align:center;font-weight:700">${c.quantity}</span>
            <button onclick="updateCartQty(${p.id}, 1)">+</button>
          </div>
        </div>
      `;
    })
    .join('');

  totalEl.textContent = fmtMoney(total);
  const estProfit = Math.round(total * 0.3 * 100) / 100;
  if (total > MAX_ORDER_AMOUNT) {
    noteEl.innerHTML = `<span style="color:var(--danger);font-weight:700">⚠ Vượt giới hạn 99.999.999,99 đ của cột DECIMAL(10,2)</span>`;
  } else {
    noteEl.textContent = `Dự kiến chi phí (70%): ${fmtMoney(total * 0.7)} · Lợi nhuận (30%): ${fmtMoney(estProfit)}`;
  }
}

function getCheckoutPayload() {
  if (state.cart.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 sản phẩm vào giỏ hàng');
  }
  const customerName = document.getElementById('customerName').value.trim();
  const customerEmail = document.getElementById('customerEmail').value.trim();
  if (!customerName || !customerEmail) {
    throw new Error('Vui lòng nhập đầy đủ Tên khách hàng và Email');
  }
  return {
    customerName,
    customerEmail,
    items: state.cart.map((c) => ({ productId: c.productId, quantity: c.quantity })),
    paymentMethod: document.getElementById('paymentMethod').value,
    shippingProvider: document.getElementById('shippingProvider').value,
    shippingAddress: document.getElementById('shippingAddress').value.trim(),
  };
}

function setStepperProgress(doneCount) {
  for (let i = 1; i <= 4; i++) {
    const el = document.getElementById(`stepBox${i}`);
    if (el) el.classList.toggle('done', i <= doneCount);
  }
}

function appendTrace(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return;
  state.liveSteps = [...steps, ...state.liveSteps].slice(0, 40);
  renderTrace();
}

function clearTrace() {
  state.liveSteps = [];
  renderTrace();
}

function renderTrace() {
  const box = document.getElementById('liveTrace');
  if (state.liveSteps.length === 0) {
    box.innerHTML =
      '<div class="empty-state">Thực hiện đặt hàng hoặc cập nhật trạng thái để xem chuỗi lời gọi API tại đây.</div>';
    return;
  }
  box.innerHTML = state.liveSteps
    .map(
      (s) => `
      <div class="trace-item">
        <span class="method-tag method-${s.method}">${s.method}</span>
        <div>
          <div style="font-weight:700">${escapeHtml(s.step)}</div>
          <div class="mono" style="color:var(--muted);font-size:11px">${escapeHtml(s.url)}</div>
          <div style="margin-top:2px">${escapeHtml(s.summary)}</div>
        </div>
        <div style="text-align:right">
          <span class="badge ${s.statusCode < 400 ? 'badge-success' : 'badge-danger'}">HTTP ${s.statusCode}</span>
          <div style="font-size:11px;color:var(--muted);margin-top:3px">${s.durationMs}ms</div>
        </div>
      </div>`,
    )
    .join('');
}

// Chế độ 1: Tạo đơn từng bước (Pending -> Thanh toán -> Báo cáo)
async function checkoutStepByStep() {
  let payload;
  try {
    payload = getCheckoutPayload();
  } catch (err) {
    toast(err.message, 'error');
    return;
  }

  const btn = document.getElementById('btnStepOrder');
  btn.disabled = true;
  try {
    const res = await apiFetch('/workflow/orders', {
      method: 'POST',
      body: {
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        items: payload.items,
      },
    });
    state.activeOrder = res.order;
    state.activeOrderReported = false;
    setStepperProgress(2);
    appendTrace(res.steps);
    clearCart();
    renderActiveOrderPanel();
    toast(`Đã tạo đơn hàng #${res.order.id} (pending) và cập nhật tồn kho!`, 'success');
    await Promise.all([loadProducts(), loadOrders(), loadHistory()]);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// Chế độ 2: Chạy trọn gói 4 bước trong 1 API call
async function checkoutFullWorkflow() {
  let payload;
  try {
    payload = getCheckoutPayload();
  } catch (err) {
    toast(err.message, 'error');
    return;
  }

  const btn = document.getElementById('btnFullWorkflow');
  btn.disabled = true;
  try {
    const res = await apiFetch('/workflow/purchase', {
      method: 'POST',
      body: payload,
    });
    state.activeOrder = res.order;
    state.activeOrderReported = true;
    setStepperProgress(4);
    appendTrace(res.steps);
    clearCart();
    renderActiveOrderPanel(res);
    toast(
      `Hoàn tất quy trình 4 bước cho đơn #${res.order.id}! Lợi nhuận: ${fmtMoney(res.orderReport.totalProfit)}`,
      'success',
    );
    await Promise.all([loadProducts(), loadOrders(), loadReports(), loadHistory()]);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

function renderActiveOrderPanel(fullResult = null) {
  const panel = document.getElementById('activeOrderPanel');
  const order = state.activeOrder;
  if (!order) {
    panel.classList.add('hidden');
    return;
  }

  panel.classList.remove('hidden');
  const statusBadge =
    order.status === 'completed'
      ? 'badge-success'
      : order.status === 'cancelled'
        ? 'badge-danger'
        : 'badge-warning';

  let actionsHtml = '';
  if (order.status === 'pending') {
    actionsHtml = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="btn btn-outline btn-sm" onclick="openAddItemModal(${order.id})">
          + Thêm SP (POST /order_items)
        </button>
        <button class="btn btn-success btn-sm" onclick="completeActiveOrder(${order.id})">
          Bước 3: Thanh toán &amp; Hoàn tất (completed)
        </button>
        <button class="btn btn-danger btn-sm" onclick="cancelOrder(${order.id})">
          Hủy đơn &amp; Hoàn kho
        </button>
      </div>
    `;
  } else if (order.status === 'completed' && !state.activeOrderReported) {
    actionsHtml = `
      <div style="margin-top:10px">
        <button class="btn btn-purple btn-sm" onclick="reportActiveOrder(${order.id})">
          Bước 4: Tạo Báo cáo Đơn hàng &amp; Sản phẩm
        </button>
      </div>
    `;
  } else if (state.activeOrderReported) {
    const rep = fullResult?.orderReport;
    actionsHtml = `
      <div style="margin-top:10px;padding:10px;border-radius:8px;background:var(--success-soft);color:#065f46;font-size:12px">
        ✅ Đã hoàn tất cả 4 bước quy trình!
        ${rep ? `Doanh thu: <strong>${fmtMoney(rep.totalRevenue)}</strong> · Lợi nhuận: <strong>${fmtMoney(rep.totalProfit)}</strong>.` : ''}
        <a href="#" onclick="switchTab('reports');return false" style="color:#047857;font-weight:700;margin-left:6px">
          Xem thống kê →
        </a>
      </div>
    `;
  }

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <strong>Đơn hàng đang xử lý #${order.id}</strong>
      <span class="badge ${statusBadge}">${order.status}</span>
    </div>
    <div style="font-size:12px;color:var(--muted);margin-top:4px">
      Khách: ${escapeHtml(order.customerName)} (${escapeHtml(order.customerEmail)}) · Tổng: <strong>${fmtMoney(order.totalAmount)}</strong>
    </div>
    ${actionsHtml}
  `;
}

async function completeActiveOrder(orderId) {
  try {
    const res = await apiFetch(`/workflow/orders/${orderId}/status`, {
      method: 'PUT',
      body: {
        status: 'completed',
        paymentMethod: document.getElementById('paymentMethod').value,
        shippingProvider: document.getElementById('shippingProvider').value,
        shippingAddress: document.getElementById('shippingAddress').value.trim(),
      },
    });
    state.activeOrder = res.order;
    setStepperProgress(3);
    appendTrace(res.steps);
    renderActiveOrderPanel();
    toast(`Đơn hàng #${orderId} đã hoàn tất thanh toán & vận chuyển!`, 'success');
    await Promise.all([loadOrders(), loadHistory()]);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function reportActiveOrder(orderId) {
  try {
    const res = await apiFetch(`/workflow/orders/${orderId}/reports`, {
      method: 'POST',
    });
    state.activeOrderReported = true;
    setStepperProgress(4);
    appendTrace(res.steps);
    renderActiveOrderPanel(res);
    toast(
      `Đã lập báo cáo đơn #${res.orderReport.id} và ${res.productReports.length} báo cáo sản phẩm!`,
      'success',
    );
    await Promise.all([loadOrders(), loadReports(), loadHistory()]);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ===== TAB 2: QUẢN LÝ ĐƠN HÀNG =====
async function loadOrders() {
  try {
    const [orders, summary] = await Promise.all([
      apiFetch('/workflow/orders'),
      apiFetch('/workflow/reports/summary').catch(() => ({ reportedOrderIds: [] })),
    ]);
    state.orders = orders;
    state.reportedOrderIds = new Set(summary.reportedOrderIds || []);
    renderOrders();
  } catch (err) {
    document.getElementById('ordersTableBody').innerHTML = `<tr><td colspan="7" class="empty-state">${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderOrders() {
  const filter = document.getElementById('orderStatusFilter')?.value || 'all';
  const rows = state.orders
    .filter((o) => filter === 'all' || o.status === filter)
    .slice()
    .reverse();

  const tbody = document.getElementById('ordersTableBody');
  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Chưa có đơn hàng nào.</td></tr>';
    return;
  }

  tbody.innerHTML = rows
    .map((o) => {
      const statusBadge =
        o.status === 'completed'
          ? 'badge-success'
          : o.status === 'cancelled'
            ? 'badge-danger'
            : 'badge-warning';
      const reported = state.reportedOrderIds.has(o.id);
      const itemsHtml = (o.items || [])
        .map(
          (i) =>
            `<div style="font-size:12px">• ${escapeHtml(i.productName)} × <strong>${i.quantity}</strong> (${fmtMoney(i.totalPrice)})</div>`,
        )
        .join('');

      let actions = '';
      if (o.status === 'pending') {
        actions = `
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn btn-outline btn-sm" onclick="openAddItemModal(${o.id})">+ Thêm SP</button>
            <button class="btn btn-success btn-sm" onclick="completeOrderFromTable(${o.id})">Hoàn tất</button>
            <button class="btn btn-danger btn-sm" onclick="cancelOrder(${o.id})">Hủy</button>
          </div>
        `;
      } else if (o.status === 'completed' && !reported) {
        actions = `<button class="btn btn-purple btn-sm" onclick="createReportFromTable(${o.id})">Tạo báo cáo</button>`;
      } else {
        actions = '<span style="font-size:12px;color:var(--muted)">Đã hoàn tất</span>';
      }

      return `
        <tr>
          <td><strong>#${o.id}</strong><div style="font-size:11px;color:var(--muted)">${fmtDate(o.createdAt)}</div></td>
          <td>
            <div style="font-weight:600">${escapeHtml(o.customerName)}</div>
            <div style="font-size:12px;color:var(--muted)">${escapeHtml(o.customerEmail)}</div>
          </td>
          <td>${itemsHtml || '—'}</td>
          <td><strong>${fmtMoney(o.totalAmount)}</strong></td>
          <td><span class="badge ${statusBadge}">${o.status}</span></td>
          <td>
            ${reported ? '<span class="badge badge-purple">Đã báo cáo</span>' : '<span class="badge badge-muted">Chưa</span>'}
          </td>
          <td>${actions}</td>
        </tr>
      `;
    })
    .join('');
}

async function completeOrderFromTable(orderId) {
  try {
    const res = await apiFetch(`/workflow/orders/${orderId}/status`, {
      method: 'PUT',
      body: {
        status: 'completed',
        paymentMethod: 'VNPay QR',
        shippingProvider: 'Giao Hàng Nhanh (GHN)',
      },
    });
    appendTrace(res.steps);
    if (state.activeOrder?.id === orderId) {
      state.activeOrder = res.order;
      renderActiveOrderPanel();
    }
    toast(`Đơn #${orderId} đã chuyển sang completed!`, 'success');
    await Promise.all([loadOrders(), loadHistory()]);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function cancelOrder(orderId) {
  if (!confirm(`Xác nhận hủy đơn #${orderId} và hoàn lại tồn kho sản phẩm?`)) return;
  try {
    const res = await apiFetch(`/workflow/orders/${orderId}/status`, {
      method: 'PUT',
      body: { status: 'cancelled' },
    });
    appendTrace(res.steps);
    if (state.activeOrder?.id === orderId) {
      state.activeOrder = res.order;
      renderActiveOrderPanel();
    }
    toast(`Đã hủy đơn #${orderId} và hoàn tồn kho ${res.restoredProducts.length} sản phẩm`, 'info');
    await Promise.all([loadProducts(), loadOrders(), loadHistory()]);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function createReportFromTable(orderId) {
  try {
    const res = await apiFetch(`/workflow/orders/${orderId}/reports`, {
      method: 'POST',
    });
    appendTrace(res.steps);
    toast(
      `Đã tạo báo cáo đơn #${res.orderReport.id} và ${res.productReports.length} báo cáo sản phẩm!`,
      'success',
    );
    await Promise.all([loadOrders(), loadReports(), loadHistory()]);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ===== TAB 3: THỐNG KÊ & BÁO CÁO =====
async function loadReports() {
  try {
    const [summary, orderReports, productReports] = await Promise.all([
      apiFetch('/workflow/reports/summary'),
      apiFetch('/workflow/reports/orders'),
      apiFetch('/workflow/reports/products'),
    ]);

    const ov = summary.overview;
    document.getElementById('kpiGrid').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Tổng Doanh thu</div>
        <div class="kpi-value" style="color:var(--primary)">${fmtMoney(ov.totalRevenue)}</div>
        <div class="kpi-sub">Từ ${ov.reportedOrders} đơn đã lập báo cáo</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Tổng Chi phí nhập</div>
        <div class="kpi-value" style="color:var(--warning)">${fmtMoney(ov.totalCost)}</div>
        <div class="kpi-sub">Tỷ lệ giá vốn chuẩn (COST_RATE)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Tổng Lợi nhuận</div>
        <div class="kpi-value" style="color:var(--success)">${fmtMoney(ov.totalProfit)}</div>
        <div class="kpi-sub">Biên lợi nhuận: ${ov.profitMarginPercent}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Tổng Sản phẩm đã bán</div>
        <div class="kpi-value">${ov.totalUnitsSold}</div>
        <div class="kpi-sub">Tồn kho hiện tại: ${ov.totalInventoryUnits} SP</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Trạng thái Đơn hàng</div>
        <div class="kpi-value">${ov.completedOrders} / ${ov.totalOrders}</div>
        <div class="kpi-sub">Pending: ${ov.pendingOrders} · Hủy: ${ov.cancelledOrders}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Giá trị Hàng tồn kho</div>
        <div class="kpi-value" style="color:var(--purple)">${fmtMoney(ov.inventoryValue)}</div>
        <div class="kpi-sub">${ov.totalProducts} mặt hàng trong kho</div>
      </div>
    `;

    // Biểu đồ thanh ngang theo sản phẩm
    const chartEl = document.getElementById('topProductsChart');
    if (summary.topProducts.length === 0) {
      chartEl.innerHTML = '<div class="empty-state">Chưa có dữ liệu báo cáo sản phẩm để vẽ biểu đồ.</div>';
    } else {
      const maxRev = Math.max(...summary.topProducts.map((p) => p.revenue), 1);
      chartEl.innerHTML = summary.topProducts
        .map((p) => {
          const widthPct = Math.max(4, Math.round((p.revenue / maxRev) * 100));
          const costPct = p.revenue > 0 ? Math.round((p.cost / p.revenue) * 100) : 70;
          const profitPct = 100 - costPct;
          return `
            <div class="chart-row">
              <div class="chart-row-head">
                <strong>${escapeHtml(p.productName)} <span class="badge badge-muted">Đã bán: ${p.totalSold} · Tồn: ${p.currentStock}</span></strong>
                <span>Doanh thu: <strong>${fmtMoney(p.revenue)}</strong> · Lãi: <strong style="color:var(--success)">${fmtMoney(p.profit)}</strong></span>
              </div>
              <div class="bar-track" style="width:${widthPct}%">
                <div class="bar-cost" style="width:${costPct}%" title="Chi phí: ${fmtMoney(p.cost)}"></div>
                <div class="bar-profit" style="width:${profitPct}%" title="Lợi nhuận: ${fmtMoney(p.profit)}"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Bảng báo cáo đơn hàng
    const ordBody = document.getElementById('orderReportsBody');
    ordBody.innerHTML =
      orderReports.length === 0
        ? '<tr><td colspan="7" class="empty-state">Chưa có báo cáo đơn hàng.</td></tr>'
        : orderReports
            .slice()
            .reverse()
            .map(
              (r) => `
            <tr>
              <td>#${r.id}</td>
              <td><strong>#${r.orderId}</strong></td>
              <td>${escapeHtml(r.customerName || '—')}</td>
              <td>${fmtMoney(r.totalRevenue)}</td>
              <td>${fmtMoney(r.totalCost)}</td>
              <td style="color:var(--success);font-weight:700">${fmtMoney(r.totalProfit)}</td>
              <td><button class="btn btn-outline btn-sm" onclick="viewOrderReportDetail(${r.id})">Chi tiết</button></td>
            </tr>`,
            )
            .join('');

    // Bảng báo cáo sản phẩm
    const prodBody = document.getElementById('productReportsBody');
    prodBody.innerHTML =
      productReports.length === 0
        ? '<tr><td colspan="7" class="empty-state">Chưa có báo cáo sản phẩm.</td></tr>'
        : productReports
            .slice()
            .reverse()
            .map(
              (r) => `
            <tr>
              <td>#${r.id}</td>
              <td><strong>${escapeHtml(r.productName)}</strong> <span style="font-size:11px;color:var(--muted)">(BC đơn #${r.orderReportId})</span></td>
              <td>${r.totalSold}</td>
              <td>${r.stockQuantity}</td>
              <td>${fmtMoney(r.revenue)}</td>
              <td style="color:var(--success);font-weight:700">${fmtMoney(r.profit)}</td>
              <td><button class="btn btn-outline btn-sm" onclick="viewProductReportDetail(${r.id})">Chi tiết</button></td>
            </tr>`,
            )
            .join('');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function viewOrderReportDetail(id) {
  try {
    const r = await apiFetch(`/workflow/reports/orders/${id}`);
    openModal(
      `Chi tiết Báo cáo Đơn hàng #${r.id} (Đơn #${r.orderId})`,
      `
        <div class="kpi-grid" style="margin-bottom:14px">
          <div class="kpi-card"><div class="kpi-label">Doanh thu</div><div class="kpi-value" style="font-size:17px">${fmtMoney(r.totalRevenue)}</div></div>
          <div class="kpi-card"><div class="kpi-label">Chi phí</div><div class="kpi-value" style="font-size:17px">${fmtMoney(r.totalCost)}</div></div>
          <div class="kpi-card"><div class="kpi-label">Lợi nhuận (${r.profitMarginPercent}%)</div><div class="kpi-value" style="font-size:17px;color:var(--success)">${fmtMoney(r.totalProfit)}</div></div>
        </div>
        ${
          r.order
            ? `<p style="font-size:13px"><strong>Khách hàng:</strong> ${escapeHtml(r.order.customerName)} (${escapeHtml(r.order.customerEmail)})</p>`
            : ''
        }
        <h4 style="margin:12px 0 8px">Báo cáo sản phẩm thuộc đơn này:</h4>
        <table>
          <thead><tr><th>ID</th><th>SP #</th><th>Đã bán</th><th>Tồn kho</th><th>Doanh thu</th><th>Lợi nhuận</th></tr></thead>
          <tbody>
            ${
              (r.products || [])
                .map(
                  (p) => `<tr><td>#${p.id}</td><td>#${p.productId}</td><td>${p.totalSold}</td><td>${p.stockQuantity}</td><td>${fmtMoney(p.revenue)}</td><td>${fmtMoney(p.profit)}</td></tr>`,
                )
                .join('') || '<tr><td colspan="6" class="empty-state">Chưa tạo báo cáo sản phẩm</td></tr>'
            }
          </tbody>
        </table>
      `,
    );
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function viewProductReportDetail(id) {
  try {
    const r = await apiFetch(`/workflow/reports/products/${id}`);
    openModal(
      `Chi tiết Báo cáo Sản phẩm #${r.id}`,
      `
        <p><strong>Sản phẩm:</strong> ${escapeHtml(r.productName)} (ID: #${r.productId})</p>
        <p><strong>Thuộc báo cáo đơn hàng:</strong> #${r.orderReportId}</p>
        <p><strong>Số lượng đã bán:</strong> ${r.totalSold} · <strong>Tồn kho lúc lập báo cáo:</strong> ${r.stockQuantity} · <strong>Tồn kho hiện tại:</strong> ${r.currentStock}</p>
        <div class="kpi-grid" style="margin-top:12px">
          <div class="kpi-card"><div class="kpi-label">Doanh thu</div><div class="kpi-value" style="font-size:17px">${fmtMoney(r.revenue)}</div></div>
          <div class="kpi-card"><div class="kpi-label">Chi phí nhập</div><div class="kpi-value" style="font-size:17px">${fmtMoney(r.cost)}</div></div>
          <div class="kpi-card"><div class="kpi-label">Lợi nhuận</div><div class="kpi-value" style="font-size:17px;color:var(--success)">${fmtMoney(r.profit)}</div></div>
        </div>
      `,
    );
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ===== TAB 4: LỊCH SỬ QUY TRÌNH =====
async function loadHistory() {
  try {
    const rows = await apiFetch('/workflow/history');
    const tbody = document.getElementById('historyTableBody');
    if (rows.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="9" class="empty-state">Chưa có phiên chạy quy trình nào trong workflow_db.</td></tr>';
      return;
    }
    tbody.innerHTML = rows
      .map((h) => {
        const badge =
          h.status === 'reported'
            ? 'badge-purple'
            : h.status === 'completed'
              ? 'badge-success'
              : h.status === 'cancelled'
                ? 'badge-danger'
                : 'badge-warning';
        return `
          <tr>
            <td>#${h.id}</td>
            <td>${h.orderId ? `#${h.orderId}` : '—'}</td>
            <td>${h.orderReportId ? `#${h.orderReportId}` : '—'}</td>
            <td>
              <div style="font-weight:600">${escapeHtml(h.customerName)}</div>
              <div style="font-size:11px;color:var(--muted)">${escapeHtml(h.customerEmail)}</div>
            </td>
            <td><strong>${fmtMoney(h.totalAmount)}</strong></td>
            <td style="font-size:12px">${escapeHtml(h.paymentMethod || '—')}<br/><span style="color:var(--muted)">${escapeHtml(h.shippingProvider || '')}</span></td>
            <td><span class="badge ${badge}">${escapeHtml(h.status)}</span></td>
            <td style="font-size:12px">${fmtDate(h.createdAt)}</td>
            <td><button class="btn btn-outline btn-sm" onclick="viewHistoryTrace(${h.id})">Xem (${(h.stepsLog || []).length} bước)</button></td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function viewHistoryTrace(id) {
  try {
    const h = await apiFetch(`/workflow/history/${id}`);
    const stepsHtml = (h.stepsLog || [])
      .map(
        (s) => `
        <div class="trace-item">
          <span class="method-tag method-${s.method}">${s.method}</span>
          <div>
            <div style="font-weight:700">${escapeHtml(s.step)}</div>
            <div class="mono" style="font-size:11px;color:var(--muted)">${escapeHtml(s.url)}</div>
            <div>${escapeHtml(s.summary)}</div>
          </div>
          <div style="text-align:right">
            <span class="badge ${s.statusCode < 400 ? 'badge-success' : 'badge-danger'}">HTTP ${s.statusCode}</span>
            <div style="font-size:11px;color:var(--muted)">${s.durationMs}ms</div>
          </div>
        </div>`,
      )
      .join('');

    openModal(
      `Nhật ký Quy trình #${h.id} (Đơn #${h.orderId || '—'})`,
      `<div class="trace-list">${stepsHtml || '<div class="empty-state">Không có bước ghi nhận.</div>'}</div>`,
    );
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ===== MODALS: THÊM/SỬA SẢN PHẨM & THÊM MẶT HÀNG VÀO ĐƠN PENDING =====
function openProductModal(productId = null) {
  const existing = productId ? state.products.find((p) => p.id === productId) : null;
  openModal(
    existing ? `Cập nhật / Nhập kho Sản phẩm #${existing.id}` : 'Thêm sản phẩm mới vào kho',
    `
      <form onsubmit="submitProductForm(event, ${existing ? existing.id : 'null'})">
        <div class="form-group">
          <label>Tên sản phẩm *</label>
          <input id="pName" class="form-control" value="${escapeHtml(existing?.name || '')}" required />
        </div>
        <div class="form-group">
          <label>Mô tả</label>
          <input id="pDesc" class="form-control" value="${escapeHtml(existing?.description || '')}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Giá bán (VNĐ) *</label>
            <input id="pPrice" type="number" min="0" step="1000" class="form-control" value="${existing ? existing.price : 500000}" required />
          </div>
          <div class="form-group">
            <label>Số lượng tồn kho *</label>
            <input id="pQty" type="number" min="0" class="form-control" value="${existing ? existing.quantity : 20}" required />
          </div>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%">
          ${existing ? 'Lưu thay đổi (PUT /products/:id)' : 'Tạo sản phẩm (POST /products)'}
        </button>
      </form>
    `,
  );
}

async function submitProductForm(event, productId) {
  event.preventDefault();
  const payload = {
    name: document.getElementById('pName').value.trim(),
    description: document.getElementById('pDesc').value.trim(),
    price: Number(document.getElementById('pPrice').value),
    quantity: Number(document.getElementById('pQty').value),
  };
  try {
    if (productId) {
      await apiFetch(`/workflow/products/${productId}`, { method: 'PUT', body: payload });
      toast(`Đã cập nhật sản phẩm #${productId}`, 'success');
    } else {
      await apiFetch('/workflow/products', { method: 'POST', body: payload });
      toast('Đã thêm sản phẩm mới vào Product Service', 'success');
    }
    closeModal();
    await loadProducts();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openAddItemModal(orderId) {
  const options = state.products
    .filter((p) => p.quantity > 0)
    .map(
      (p) =>
        `<option value="${p.id}">#${p.id} - ${escapeHtml(p.name)} (${fmtMoney(p.price)}, còn ${p.quantity})</option>`,
    )
    .join('');

  if (!options) {
    toast('Hiện không có sản phẩm nào còn tồn kho để thêm', 'error');
    return;
  }

  openModal(
    `Thêm sản phẩm vào Đơn hàng #${orderId} (POST /order_items)`,
    `
      <form onsubmit="submitAddItemForm(event, ${orderId})">
        <div class="form-group">
          <label>Chọn sản phẩm</label>
          <select id="addItemProductId" class="form-control">${options}</select>
        </div>
        <div class="form-group">
          <label>Số lượng</label>
          <input id="addItemQty" type="number" min="1" value="1" class="form-control" required />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%">
          Thêm vào đơn &amp; Cập nhật tồn kho
        </button>
      </form>
    `,
  );
}

async function submitAddItemForm(event, orderId) {
  event.preventDefault();
  const productId = Number(document.getElementById('addItemProductId').value);
  const quantity = Number(document.getElementById('addItemQty').value);
  try {
    const res = await apiFetch(`/workflow/orders/${orderId}/items`, {
      method: 'POST',
      body: { productId, quantity },
    });
    appendTrace(res.steps);
    if (state.activeOrder?.id === orderId) {
      state.activeOrder = res.order;
      renderActiveOrderPanel();
    }
    closeModal();
    toast(`Đã thêm sản phẩm vào đơn #${orderId} và trừ kho thành công!`, 'success');
    await Promise.all([loadProducts(), loadOrders(), loadHistory()]);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openModal(title, html) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
}

function closeModalOnBackdrop(event) {
  if (event.target.id === 'modalBackdrop') closeModal();
}

// ===== KHỞI TẠO =====
(async function init() {
  await refreshHealth();
  setInterval(refreshHealth, 15000);

  if (state.token) {
    try {
      await apiFetch('/api/auth/verify', { method: 'POST' });
      await showApp();
    } catch {
      logout(true);
    }
  }
})();
