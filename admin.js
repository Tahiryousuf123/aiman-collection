/**
 * AIMAN COLLECTION ATELIER — EXECUTIVE ADMIN DASHBOARD CONTROLLER
 * Handles Auth, Routing (/admin & #admin), Overview Analytics, Sales Ledger,
 * Expenses P&L, Inventory Management, Orders/Reviews, and Hero/Category Settings.
 */
(function () {
  'use strict';

  const ADMIN_PASSCODE = '40461';
  const AUTH_STORAGE_KEY = 'aiman_admin_auth';

  let currentAdminTab = 'overview';
  let overviewChartMode = 'daily';
  let confirmResolver = null;
  let confirmRequiredText = '';

  function store() {
    return window.AimanStore;
  }

  function B() {
    return window.AimanStore && window.AimanStore._bridge;
  }

  function esc(v) {
    const b = B();
    return b && b.escapeHtml ? b.escapeHtml(v) : String(v ?? '');
  }

  function todayIso() {
    return new Date().toISOString().split('T')[0];
  }

  function categoryLabel(cat) {
    const map = {
      'heavy-rida': '👑 Heavy Rida / Bridal',
      'silk-rida': '🥻 Silk Rida',
      'new-arrivals': '✨ New Arrivals',
      'cotton-pret': '🌸 Cotton Pret',
      'boski-fabric': '🧵 Boski Fabric',
      'bags-batwas': '👜 Bags & Batwas',
      'pouches': '💄 Vanity & Topi Pouches'
    };
    return map[cat] || cat || 'Bohra Couture';
  }

  function isAuthenticated() {
    try {
      return sessionStorage.getItem(AUTH_STORAGE_KEY) === ADMIN_PASSCODE ||
        localStorage.getItem(AUTH_STORAGE_KEY) === ADMIN_PASSCODE;
    } catch (e) {
      return false;
    }
  }

  async function apiJson(url, options = {}) {
    const opts = { cache: 'no-store', ...options };
    if (opts.body && typeof opts.body === 'string' && opts.body.length > 4150000) {
      throw new Error('Image payload 4MB limit se zyada hai. Chhoti ya kam images select karein.');
    }
    const res = await fetch(url, opts);
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      if (!res.ok) throw new Error(`Server error (${res.status})`);
    }
    if (!res.ok || (data && data.success === false)) {
      throw new Error((data && data.error) || `Request failed (${res.status})`);
    }
    return data;
  }

  // Unified Sales Financial Helpers
  function parseSaleMetrics(s) {
    const qty = Math.max(1, Number(s.quantity) || 1);
    const totalRevenue = (s.totalRevenue !== undefined && s.totalRevenue !== null && !isNaN(Number(s.totalRevenue)))
      ? Number(s.totalRevenue)
      : ((s.amount !== undefined && s.amount !== null && !isNaN(Number(s.amount)))
        ? Number(s.amount)
        : ((Number(s.unitPrice ?? s.sellingPrice ?? 0) || 0) * qty));

    const unitPrice = (s.unitPrice !== undefined && s.unitPrice !== null && Number(s.unitPrice) > 0)
      ? Number(s.unitPrice)
      : ((s.sellingPrice !== undefined && s.sellingPrice !== null && Number(s.sellingPrice) > 0 && qty === 1)
        ? Number(s.sellingPrice)
        : (qty > 0 ? Math.round(totalRevenue / qty) : totalRevenue));

    let totalCost = 0;
    if (s.totalCost !== undefined && s.totalCost !== null && !isNaN(Number(s.totalCost))) {
      totalCost = Number(s.totalCost);
    } else if (s.costPrice !== undefined && s.costPrice !== null && !isNaN(Number(s.costPrice))) {
      totalCost = Number(s.costPrice);
    } else if (s.unitCost !== undefined && s.unitCost !== null && !isNaN(Number(s.unitCost))) {
      totalCost = Number(s.unitCost) * qty;
    }

    const unitCost = (s.unitCost !== undefined && s.unitCost !== null && !isNaN(Number(s.unitCost)) && Number(s.unitCost) * qty === totalCost)
      ? Number(s.unitCost)
      : (qty > 0 ? Math.round(totalCost / qty) : totalCost);

    const netProfit = totalRevenue - totalCost;
    const margin = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;

    return { qty, totalRevenue, unitPrice, totalCost, unitCost, netProfit, margin };
  }

  /* ==========================================================================
     1. TOAST NOTIFICATIONS & STYLED CONFIRMATION DIALOG
     ========================================================================== */
  function showToast(message, type = 'success', durationMs = 3600) {
    const container = document.getElementById('adminToastContainer');
    if (!container) return;

    const icon = type === 'error' ? 'fa-circle-xmark' : (type === 'warning' ? 'fa-triangle-exclamation' : 'fa-circle-check');
    const toast = document.createElement('div');
    toast.className = `admin-toast ${type}`;
    toast.innerHTML = `<i class="fas ${icon}"></i><span>${esc(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-6px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, durationMs);
  }

  function confirmDialog({ title = 'Confirm Action', message = 'Are you sure?', okText = 'Confirm', requireText = '' }) {
    const modal = document.getElementById('adminConfirmModal');
    const titleEl = document.getElementById('adminConfirmTitle');
    const msgEl = document.getElementById('adminConfirmMessage');
    const typeWrap = document.getElementById('adminConfirmTypeWrap');
    const typeLabel = document.getElementById('adminConfirmTypeLabel');
    const typeInput = document.getElementById('adminConfirmTypeInput');
    const okBtn = document.getElementById('adminConfirmOkBtn');

    if (!modal) return Promise.resolve(window.confirm(message));

    titleEl.innerHTML = `<i class="fas fa-triangle-exclamation" style="color:#dc2626;"></i> ${esc(title)}`;
    msgEl.textContent = message;
    okBtn.textContent = okText;
    confirmRequiredText = requireText || '';

    if (confirmRequiredText) {
      typeWrap.style.display = 'block';
      typeLabel.textContent = `Confirm karne ke liye "${confirmRequiredText}" type karein:`;
      typeInput.value = '';
    } else {
      typeWrap.style.display = 'none';
      typeInput.value = '';
    }

    modal.style.display = 'flex';
    return new Promise(resolve => {
      confirmResolver = resolve;
    });
  }

  function resolveAdminConfirm(confirmed) {
    const modal = document.getElementById('adminConfirmModal');
    const typeInput = document.getElementById('adminConfirmTypeInput');

    if (confirmed && confirmRequiredText) {
      const val = (typeInput ? typeInput.value : '').trim().toUpperCase();
      if (val !== confirmRequiredText.toUpperCase()) {
        showToast(`Please type "${confirmRequiredText}" to proceed.`, 'warning');
        if (typeInput) typeInput.focus();
        return;
      }
    }

    if (modal) modal.style.display = 'none';
    const r = confirmResolver;
    confirmResolver = null;
    confirmRequiredText = '';
    if (typeof r === 'function') r(Boolean(confirmed));
  }

  /* ==========================================================================
     2. ADMIN SHELL OPEN / AUTH / ROUTING / NAVIGATION
     ========================================================================== */
  function toggleAdminSidebar(forceOpen) {
    const sb = document.getElementById('adminSidebar');
    const bd = document.getElementById('adminSidebarBackdrop');
    if (!sb) return;
    const willOpen = typeof forceOpen === 'boolean' ? forceOpen : !sb.classList.contains('mobile-open');
    sb.classList.toggle('mobile-open', willOpen);
    if (bd) bd.classList.toggle('active', willOpen);
  }

  function normalizeTabName(raw) {
    const map = {
      overview: 'overview',
      adminTabOverview: 'overview',
      sales: 'sales',
      adminTabSales: 'sales',
      products: 'products',
      adminTabProducts: 'products',
      expenses: 'expenses',
      adminTabExpenses: 'expenses',
      orders: 'orders',
      adminTabOrders: 'orders',
      hero: 'hero',
      adminTabHero: 'hero'
    };
    return map[raw] || 'overview';
  }

  function switchAdminTab(tabName) {
    const tab = normalizeTabName(tabName);
    currentAdminTab = tab;

    document.querySelectorAll('.admin-tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.admin-mob-nav-item').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.admin-tab-pane').forEach(pane => { pane.style.display = 'none'; });

    const tabMeta = {
      overview: {
        btn: 'tabBtnOverview',
        mob: 'mobNavOverview',
        pane: 'adminTabOverview',
        title: 'Overview & Business Health',
        sub: 'Real-time MongoDB Atlas revenue, profit margins, and inventory analytics'
      },
      sales: {
        btn: 'tabBtnSales',
        mob: 'mobNavSales',
        pane: 'adminTabSales',
        title: 'Sales Dashboard & Profit Ledger',
        sub: 'Record sales, edit cost/dispatch status, and export ledger reports'
      },
      products: {
        btn: 'tabBtnProducts',
        mob: 'mobNavProducts',
        pane: 'adminTabProducts',
        title: 'Products & Inventory Manager',
        sub: 'Add products, optimize photos, search stock, and update availability live'
      },
      expenses: {
        btn: 'tabBtnExpenses',
        mob: 'mobNavExpenses',
        pane: 'adminTabExpenses',
        title: 'Operating Expenses & Net P&L',
        sub: 'Track kapra, karigari, TCS courier & marketing expenses for true profit'
      },
      orders: {
        btn: 'tabBtnOrders',
        mob: null,
        pane: 'adminTabOrders',
        title: 'Orders, Stitching & Reviews',
        sub: 'Manage customer orders, bespoke measurements, and product reviews'
      },
      hero: {
        btn: 'tabBtnHero',
        mob: 'mobNavHero',
        pane: 'adminTabHero',
        title: 'Storefront Banners & Category Cards',
        sub: 'Customize announcement bar, homepage hero slides, and category pictures'
      }
    };

    const cfg = tabMeta[tab] || tabMeta.overview;
    const btnEl = document.getElementById(cfg.btn);
    if (btnEl) btnEl.classList.add('active');
    if (cfg.mob) {
      const mEl = document.getElementById(cfg.mob);
      if (mEl) mEl.classList.add('active');
    }
    const paneEl = document.getElementById(cfg.pane);
    if (paneEl) paneEl.style.display = 'block';

    const titleEl = document.getElementById('adminActiveViewTitle');
    const subEl = document.getElementById('adminActiveViewSubtitle');
    if (titleEl) titleEl.textContent = cfg.title;
    if (subEl) subEl.textContent = cfg.sub;

    toggleAdminSidebar(false);

    if (tab === 'overview') updateOverviewDashboard();
    else if (tab === 'sales') updateSalesDashboard();
    else if (tab === 'products') renderAdminProducts();
    else if (tab === 'expenses') renderExpensesTab();
    else if (tab === 'orders') renderOrdersTab();
    else if (tab === 'hero') {
      renderAdminHeroSlides();
      renderAdminCategoryCards();
    }
  }

  function showAdminShell(initialTab) {
    const modal = document.getElementById('adminSuiteModal');
    if (!modal) return;
    modal.style.display = 'flex';
    document.body.classList.add('admin-open');

    // Set default date pickers cleanly
    const saleDateEl = document.getElementById('saleDateInput');
    if (saleDateEl && !saleDateEl.value) saleDateEl.value = todayIso();
    const expDateEl = document.getElementById('expDateInput');
    if (expDateEl && !expDateEl.value) expDateEl.value = todayIso();

    switchAdminTab(initialTab || currentAdminTab || 'overview');
    syncCloudNow();
  }

  function openAdminSuite(initialTab) {
    if (isAuthenticated()) {
      showAdminShell(initialTab);
    } else {
      const authModal = document.getElementById('adminAuthModal');
      if (authModal) {
        authModal.style.display = 'flex';
        const input = document.getElementById('adminPasscodeInput');
        if (input) {
          input.value = '';
          setTimeout(() => input.focus(), 100);
        }
      }
    }
  }

  function authenticateAdmin(pass) {
    const val = String(pass || '').trim();
    if (val === ADMIN_PASSCODE) {
      sessionStorage.setItem(AUTH_STORAGE_KEY, ADMIN_PASSCODE);
      const authModal = document.getElementById('adminAuthModal');
      if (authModal) authModal.style.display = 'none';
      showAdminShell();
      return true;
    }
    return false;
  }

  function submitAdminPasscode(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('adminPasscodeInput');
    const err = document.getElementById('adminAuthError');
    const rememberEl = document.getElementById('adminRememberDevice');
    const val = (input ? input.value : '').trim();

    if (val === ADMIN_PASSCODE) {
      try {
        sessionStorage.setItem(AUTH_STORAGE_KEY, ADMIN_PASSCODE);
        if (rememberEl && rememberEl.checked) {
          localStorage.setItem(AUTH_STORAGE_KEY, ADMIN_PASSCODE);
        } else {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        }
      } catch (storageErr) {}

      if (input) input.value = '';
      if (err) err.style.display = 'none';
      const authModal = document.getElementById('adminAuthModal');
      if (authModal) authModal.style.display = 'none';
      showAdminShell();
      showToast('Admin Dashboard unlocked!');
    } else {
      if (err) {
        err.innerHTML = '<i class="fas fa-circle-exclamation"></i> Galat password! Sahi passcode darj karein.';
        err.style.display = 'block';
      }
      if (input) {
        input.value = '';
        input.focus();
      }
    }
  }

  function closeAdminAuthModal() {
    const modal = document.getElementById('adminAuthModal');
    if (modal) modal.style.display = 'none';
    const err = document.getElementById('adminAuthError');
    if (err) err.style.display = 'none';
  }

  function closeAdminSuite() {
    const modal = document.getElementById('adminSuiteModal');
    if (modal) modal.style.display = 'none';
    document.body.classList.remove('admin-open');
    toggleAdminSidebar(false);

    if (window.location.hash && window.location.hash.startsWith('#admin')) {
      try { history.replaceState(null, '', window.location.pathname || '/'); } catch (e) {}
    }
  }

  function lockAdminSuite() {
    try {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch (e) {}
    closeAdminSuite();
    showToast('Admin console locked securely.');
  }

  /* ==========================================================================
     3. FULL MONGODB ATLAS SYNCHRONIZATION
     ========================================================================== */
  async function syncCloudNow() {
    const bridge = B();
    if (!bridge) return;

    const badge = document.getElementById('adminCloudSyncBadge');
    const btn = document.getElementById('btnManualCloudSync');
    const sidePill = document.getElementById('adminSidebarAtlasPill');

    if (badge) badge.innerHTML = '<i class="fas fa-spinner fa-spin" style="color:#eab308;"></i> Syncing Atlas...';
    if (btn) btn.disabled = true;

    try {
      const [health] = await Promise.all([
        fetch('/api/health', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        typeof bridge.syncViaMeta === 'function'
          ? bridge.syncViaMeta({ includeSales: true, force: true })
          : Promise.all([
              bridge.fetchLocalApiProducts(),
              bridge.fetchLocalApiSales(),
              bridge.fetchLocalApiSettings(),
              bridge.fetchAdminExtras()
            ])
      ]);

      const state = bridge.getState();
      const mongoOk = health && health.mongo && health.mongo.isConnected;

      if (badge) {
        if (mongoOk) {
          badge.innerHTML = `<i class="fas fa-circle-check" style="color:#10b981;"></i> Atlas Synced (${state.products.length} • ${state.salesLedger.length})`;
          badge.style.background = '#ecfdf5';
          badge.style.color = '#065f46';
          badge.style.borderColor = '#a7f3d0';
        } else {
          badge.innerHTML = `<i class="fas fa-circle-exclamation" style="color:#d97706;"></i> Local Mode (${state.products.length})`;
          badge.style.background = '#fffbeb';
          badge.style.color = '#92400e';
          badge.style.borderColor = '#fde68a';
        }
      }

      if (sidePill) {
        sidePill.innerHTML = mongoOk
          ? '<span class="admin-atlas-dot"></span><span>MongoDB Atlas Connected</span>'
          : '<span class="admin-atlas-dot" style="background:#f59e0b;"></span><span>Local Fallback Mode</span>';
      }

      refreshAllAdminViews();
    } catch (err) {
      console.warn('syncCloudNow warning:', err);
      if (badge) badge.innerHTML = '<i class="fas fa-circle-exclamation" style="color:#ef4444;"></i> Sync Retry Needed';
      showToast('Cloud sync failed: ' + err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function updateSidebarBadges() {
    const bridge = B();
    if (!bridge) return;
    const { products, salesLedger, expensesList, ordersList, stitchingList } = bridge.getState();

    const pEl = document.getElementById('navProductsCountBadge');
    const sEl = document.getElementById('navSalesCountBadge');
    const eEl = document.getElementById('navExpensesCountBadge');
    const oEl = document.getElementById('navOrdersCountBadge');

    if (pEl) pEl.textContent = products.length;
    if (sEl) sEl.textContent = salesLedger.length;
    if (eEl) eEl.textContent = (expensesList || []).length;
    if (oEl) oEl.textContent = (ordersList || []).length + (stitchingList || []).length;
  }

  function refreshAllAdminViews() {
    updateSidebarBadges();
    updateOverviewDashboard();
    updateSalesDashboard();
    renderAdminProducts();
    renderExpensesTab();
    renderOrdersTab();
    if (currentAdminTab === 'hero') {
      // Only re-render hero/cat inputs if user is not currently editing one
      const ae = document.activeElement;
      const inHeroPane = ae && document.getElementById('adminTabHero') && document.getElementById('adminTabHero').contains(ae);
      if (!inHeroPane) {
        renderAdminHeroSlides();
        renderAdminCategoryCards();
      }
    }
  }

  /* ==========================================================================
     4. OVERVIEW ANALYTICS DASHBOARD & CHART ENGINE
     ========================================================================== */
  function setOverviewChartMode(mode) {
    overviewChartMode = mode === 'monthly' ? 'monthly' : 'daily';
    const dBtn = document.getElementById('btnChartModeDaily');
    const mBtn = document.getElementById('btnChartModeMonthly');
    if (dBtn) dBtn.style.background = overviewChartMode === 'daily' ? '#f1f5f9' : '#ffffff';
    if (mBtn) mBtn.style.background = overviewChartMode === 'monthly' ? '#f1f5f9' : '#ffffff';
    updateOverviewDashboard();
  }

  function updateOverviewDashboard() {
    const bridge = B();
    if (!bridge) return;
    const { products, salesLedger, expensesList } = bridge.getState();

    updateSidebarBadges();

    let totalRev = 0;
    let totalCost = 0;
    let totalUnits = 0;
    salesLedger.forEach(s => {
      const m = parseSaleMetrics(s);
      totalRev += m.totalRevenue;
      totalCost += m.totalCost;
      totalUnits += m.qty;
    });

    const grossProfit = totalRev - totalCost;
    const totalExpenses = (expensesList || []).reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
    const trueNetProfit = grossProfit - totalExpenses;
    const marginPct = totalRev > 0 ? ((grossProfit / totalRev) * 100).toFixed(1) : '0.0';
    const avgPerUnit = totalUnits > 0 ? Math.round(grossProfit / totalUnits) : 0;

    const catalogCost = products.reduce((sum, p) => sum + (Number(p.costPrice) || 0), 0);
    const catalogRetail = products.reduce((sum, p) => sum + (Number(p.price) || 0), 0);

    const el = (id, text) => { const n = document.getElementById(id); if (n) n.textContent = text; };
    el('ovTotalRevenue', `Rs. ${totalRev.toLocaleString()}`);
    el('ovTotalOrdersSub', `${salesLedger.length} Orders • ${totalUnits} Pcs Sold`);
    el('ovGrossProfit', `${grossProfit >= 0 ? '' : '-'}Rs. ${Math.abs(grossProfit).toLocaleString()}`);
    el('ovMarginBadge', `${marginPct}% margin`);
    el('ovAvgUnitSub', `Avg Rs. ${avgPerUnit.toLocaleString()}/pc`);
    el('ovTrueNetProfit', `${trueNetProfit >= 0 ? '' : '-'}Rs. ${Math.abs(trueNetProfit).toLocaleString()}`);
    el('ovExpensesSub', `After Rs. ${totalExpenses.toLocaleString()} Expenses`);
    el('ovCatalogItems', `${products.length} Items`);
    el('ovCatalogCapSub', `Lagaye: Rs. ${catalogCost.toLocaleString()} • Worth: Rs. ${catalogRetail.toLocaleString()}`);

    // 1. Revenue vs Profit Chart
    const chartWrap = document.getElementById('overviewRevenueChart');
    if (chartWrap) {
      const buckets = {};
      salesLedger.forEach(s => {
        const d = (s.date || todayIso()).slice(0, overviewChartMode === 'monthly' ? 7 : 10);
        if (!buckets[d]) buckets[d] = { label: d, rev: 0, profit: 0 };
        const m = parseSaleMetrics(s);
        buckets[d].rev += m.totalRevenue;
        buckets[d].profit += m.netProfit;
      });
      const series = Object.values(buckets).sort((a, b) => a.label.localeCompare(b.label)).slice(-10);

      if (series.length === 0) {
        chartWrap.innerHTML = '<div style="text-align:center; padding:50px 10px; color:#94a3b8; font-size:0.86rem;">No sales records yet to chart.</div>';
      } else {
        const maxVal = Math.max(100, ...series.map(x => Math.max(x.rev, x.profit)));
        chartWrap.innerHTML = `
          <div class="admin-chart-bars">
            ${series.map(item => {
              const revH = Math.max(4, Math.round((item.rev / maxVal) * 100));
              const profH = Math.max(4, Math.round((Math.max(0, item.profit) / maxVal) * 100));
              const shortLabel = overviewChartMode === 'monthly' ? item.label : item.label.slice(5);
              return `
                <div class="admin-chart-col" title="${esc(item.label)}: Revenue Rs. ${item.rev.toLocaleString()} | Profit Rs. ${item.profit.toLocaleString()}">
                  <span class="admin-chart-val-tip">Rs. ${Math.round(item.rev / 1000)}k</span>
                  <div class="admin-chart-pair">
                    <div class="admin-bar admin-bar-rev" style="height:${revH}%"></div>
                    <div class="admin-bar admin-bar-profit" style="height:${profH}%"></div>
                  </div>
                  <span class="admin-chart-xlabel">${esc(shortLabel)}</span>
                </div>
              `;
            }).join('')}
          </div>
        `;
      }
    }

    // 2. Stock & Category Mix
    const mixWrap = document.getElementById('overviewStockMix');
    if (mixWrap) {
      const inStock = products.filter(p => (p.stockStatus || 'in-stock') === 'in-stock').length;
      const booked = products.filter(p => p.stockStatus === 'booked').length;
      const soldOut = products.filter(p => p.stockStatus === 'sold-out').length;
      const totP = Math.max(1, products.length);

      const catCounts = {};
      products.forEach(p => {
        const c = p.category || 'heavy-rida';
        catCounts[c] = (catCounts[c] || 0) + 1;
      });
      const topCats = Object.entries(catCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

      mixWrap.innerHTML = `
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
          <span class="ad-pill ad-pill-green">🟢 ${inStock} In Stock</span>
          <span class="ad-pill ad-pill-amber">🟡 ${booked} Booked</span>
          <span class="ad-pill ad-pill-red">🔴 ${soldOut} Sold Out</span>
        </div>
        <div class="admin-breakdown-list">
          ${topCats.map(([cat, count]) => {
            const pct = Math.round((count / totP) * 100);
            return `
              <div class="admin-breakdown-item">
                <div class="admin-breakdown-top">
                  <span>${esc(categoryLabel(cat))}</span>
                  <span style="color:#64748b;">${count} items (${pct}%)</span>
                </div>
                <div class="admin-breakdown-track">
                  <div class="admin-breakdown-fill" style="width:${pct}%; background:linear-gradient(90deg, #7a0b1a, #b91c1c);"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    // 3. Recent Sales
    const recBody = document.getElementById('overviewRecentSalesBody');
    if (recBody) {
      const recent = salesLedger.slice(0, 6);
      if (recent.length === 0) {
        recBody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:20px; color:#64748b;">No recent sales.</td></tr>';
      } else {
        recBody.innerHTML = recent.map(s => {
          const m = parseSaleMetrics(s);
          let stClass = 'ad-pill-amber';
          if (s.status && s.status.includes('Delivered')) stClass = 'ad-pill-green';
          else if (s.status && s.status.includes('Dispatched')) stClass = 'ad-pill-indigo';
          return `
            <tr>
              <td style="white-space:nowrap;">${esc(s.date || '-')}</td>
              <td style="max-width:170px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"><strong>${esc(s.productName || 'Item')}</strong></td>
              <td>${esc(s.customerName || 'Customer')}</td>
              <td><strong>Rs. ${m.totalRevenue.toLocaleString()}</strong></td>
              <td style="color:${m.netProfit >= 0 ? '#059669' : '#dc2626'}; font-weight:700;">Rs. ${m.netProfit.toLocaleString()}</td>
              <td><span class="ad-pill ${stClass}">${esc(s.status || 'Stitching')}</span></td>
            </tr>
          `;
        }).join('');
      }
    }

    // 4. Alerts & Actionable Notices
    const alertsWrap = document.getElementById('overviewAlertsList');
    if (alertsWrap) {
      const missingCost = products.filter(p => !p.costPrice || Number(p.costPrice) <= 0);
      const bookedItems = products.filter(p => p.stockStatus === 'booked');
      const activeSales = salesLedger.filter(s => s.status && !s.status.includes('Delivered'));

      const alerts = [];
      if (activeSales.length > 0) {
        alerts.push(`
          <div style="padding:10px 12px; border-radius:9px; background:#fffbeb; border:1px solid #fde68a; display:flex; justify-content:space-between; align-items:center; gap:10px;">
            <span style="font-size:0.8rem; color:#92400e;"><strong>${activeSales.length}</strong> sales orders still in Stitching / Dispatched (not Delivered yet).</span>
            <button type="button" class="ad-icon-btn" onclick="window.AimanStore.switchAdminTab('sales')">Update</button>
          </div>
        `);
      }
      if (missingCost.length > 0) {
        alerts.push(`
          <div style="padding:10px 12px; border-radius:9px; background:#fef2f2; border:1px solid #fecaca; display:flex; justify-content:space-between; align-items:center; gap:10px;">
            <span style="font-size:0.8rem; color:#991b1b;"><strong>${missingCost.length}</strong> catalog products have Rs. 0 making cost (set cost for exact P&amp;L).</span>
            <button type="button" class="ad-icon-btn" onclick="window.AimanStore.switchAdminTab('products'); const f=document.getElementById('prodStatusFilter'); if(f){f.value='missing-cost'; window.AimanStore.renderAdminProducts();}">View</button>
          </div>
        `);
      }
      if (bookedItems.length > 0) {
        alerts.push(`
          <div style="padding:10px 12px; border-radius:9px; background:#eef2ff; border:1px solid #c7d2fe; display:flex; justify-content:space-between; align-items:center; gap:10px;">
            <span style="font-size:0.8rem; color:#3730a3;"><strong>${bookedItems.length}</strong> item(s) currently marked Booked / In Stitching.</span>
            <button type="button" class="ad-icon-btn" onclick="window.AimanStore.switchAdminTab('products'); const f=document.getElementById('prodStatusFilter'); if(f){f.value='booked'; window.AimanStore.renderAdminProducts();}">Inspect</button>
          </div>
        `);
      }
      if (alerts.length === 0) {
        alerts.push(`<div style="padding:14px; border-radius:9px; background:#ecfdf5; border:1px solid #a7f3d0; font-size:0.82rem; color:#065f46; font-weight:600;"><i class="fas fa-circle-check"></i> Sab kuch perfect hai! Koi pending alert nahi.</div>`);
      }
      alertsWrap.innerHTML = alerts.join('');
    }
  }

  /* ==========================================================================
     5. SALES DASHBOARD, RECORDING, INLINE STATUS, EDIT & FILTERING
     ========================================================================== */
  function updateSalesDashboard() {
    const bridge = B();
    if (!bridge) return;
    const { products, salesLedger } = bridge.getState();

    updateSidebarBadges();

    const totalCatalogProducts = products.length;
    const totalCatalogCost = products.reduce((sum, p) => sum + (Number(p.costPrice) || 0), 0);
    const totalCatalogRetail = products.reduce((sum, p) => sum + (Number(p.price) || 0), 0);

    const setEl = (id, text) => { const n = document.getElementById(id); if (n) n.textContent = text; };
    setEl('statTotalCatalogProducts', `${totalCatalogProducts} Items`);
    setEl('statTotalCatalogCost', `Rs. ${totalCatalogCost.toLocaleString()}`);
    setEl('statTotalCatalogRetail', `Rs. ${totalCatalogRetail.toLocaleString()}`);

    let totalRev = 0;
    let totalCost = 0;
    let totalUnitsSold = 0;
    salesLedger.forEach(s => {
      const m = parseSaleMetrics(s);
      totalRev += m.totalRevenue;
      totalCost += m.totalCost;
      totalUnitsSold += m.qty;
    });

    const totalNetProfit = totalRev - totalCost;
    const avgProfitPerUnit = totalUnitsSold > 0 ? Math.round(totalNetProfit / totalUnitsSold) : 0;
    const profitMarginPct = totalRev > 0 ? ((totalNetProfit / totalRev) * 100).toFixed(1) : '0.0';
    const pendingCount = salesLedger.filter(s => s.status && (s.status.includes('Dispatched') || s.status.includes('Stitching'))).length;
    const deliveredCount = salesLedger.filter(s => s.status && s.status.includes('Delivered')).length;

    setEl('statTotalRevenue', `Rs. ${totalRev.toLocaleString()}`);
    setEl('statTotalCost', `Rs. ${totalCost.toLocaleString()}`);

    const profitElem = document.getElementById('statTotalProfit');
    if (profitElem) {
      profitElem.textContent = `${totalNetProfit >= 0 ? '' : '-'}Rs. ${Math.abs(totalNetProfit).toLocaleString()}`;
      profitElem.style.color = totalNetProfit >= 0 ? '#059669' : '#dc2626';
    }

    const marginBadge = document.getElementById('statProfitMarginBadge');
    if (marginBadge) {
      marginBadge.textContent = `${profitMarginPct}% margin`;
      marginBadge.style.background = totalNetProfit >= 0 ? '#dcfce7' : '#fee2e2';
      marginBadge.style.color = totalNetProfit >= 0 ? '#15803d' : '#b91c1c';
    }

    const avgProfitElem = document.getElementById('statAvgProfitPerRida');
    if (avgProfitElem) {
      avgProfitElem.textContent = `${avgProfitPerUnit >= 0 ? '' : '-'}Rs. ${Math.abs(avgProfitPerUnit).toLocaleString()}`;
      avgProfitElem.style.color = avgProfitPerUnit >= 0 ? '#b45309' : '#dc2626';
    }

    setEl('statTotalSold', `${totalUnitsSold} Pcs`);
    setEl('statTotalOrdersSubtitle', `${salesLedger.length} Orders`);
    setEl('statPendingOrders', pendingCount);
    setEl('statCompletedOrders', deliveredCount);

    // Populate Product Select WITHOUT wiping the admin's current selection!
    const prodSelect = document.getElementById('saleProductSelect');
    if (prodSelect && document.activeElement !== prodSelect) {
      const prevVal = prodSelect.value;
      prodSelect.innerHTML =
        `<option value="">-- Select Sold Rida / Item --</option>` +
        `<option value="__custom__">✨ Custom / Manual Bespoke Order</option>` +
        products.map(p => `<option value="${esc(p.id)}" data-price="${Number(p.price) || 0}" data-cost="${Number(p.costPrice) || 0}">${esc(p.title)} (Rs. ${(Number(p.price) || 0).toLocaleString()})</option>`).join('');
      if (prevVal) prodSelect.value = prevVal;
    }

    renderSalesLedgerTable();
  }

  function renderSalesLedgerTable() {
    const bridge = B();
    if (!bridge) return;
    const { salesLedger, defaultPhone } = bridge.getState();

    const search = (document.getElementById('saleSearchInput')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('saleStatusFilter')?.value || 'all';
    const timeFilter = document.getElementById('saleTimeFilter')?.value || 'all';

    const today = todayIso();
    const curMonth = today.slice(0, 7);
    const cutoff30 = new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0];

    const filtered = salesLedger.filter(s => {
      if (search) {
        const hay = `${s.id || ''} ${s.productName || ''} ${s.customerName || ''} ${s.phone || s.customerPhone || ''} ${s.paymentMethod || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      const st = (s.status || '').toLowerCase();
      if (statusFilter === 'stitching' && !st.includes('stitching')) return false;
      if (statusFilter === 'dispatched' && !st.includes('dispatched')) return false;
      if (statusFilter === 'delivered' && !st.includes('delivered')) return false;

      const d = (s.date || '').slice(0, 10);
      if (timeFilter === 'today' && d !== today) return false;
      if (timeFilter === 'month' && !d.startsWith(curMonth)) return false;
      if (timeFilter === '30d' && d < cutoff30) return false;

      return true;
    });

    const countEl = document.getElementById('salesFilteredCount');
    if (countEl) countEl.textContent = `${filtered.length} of ${salesLedger.length}`;

    const tbody = document.getElementById('salesTableBody');
    if (!tbody) return;

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:26px; color:#64748b;">Koi matching sale record nahi mila.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(s => {
      const m = parseSaleMetrics(s);
      const isProfitPos = m.netProfit >= 0;
      const curSt = s.status || 'Sold - In Stitching';
      const phone = s.phone || s.customerPhone || '';

      let stBg = '#fef2f2';
      let stColor = '#b91c1c';
      if (curSt.includes('Delivered')) {
        stBg = '#ecfdf5';
        stColor = '#047857';
      } else if (curSt.includes('Dispatched')) {
        stBg = '#eff6ff';
        stColor = '#1d4ed8';
      } else if (curSt.includes('Stitching')) {
        stBg = '#fffbeb';
        stColor = '#b45309';
      }

      const cleanWa = phone.replace(/[^0-9]/g, '');
      const waTarget = cleanWa ? (cleanWa.startsWith('0') ? '92' + cleanWa.slice(1) : cleanWa) : defaultPhone;
      const waText = encodeURIComponent(`✨ *Assalam-o-Alaikum ${s.customerName || ''}!* ✨\n\nAapke Aiman Collection order (*${s.productName || 'Bohra Libas'}*, Rs. ${m.totalRevenue.toLocaleString()}) ka status update:\n📦 *Status:* ${curSt}\n\nShukriya!`);

      return `
        <tr>
          <td style="white-space:nowrap;">
            <strong>${esc(s.date || today)}</strong>
            <br><small style="color:#94a3b8; font-size:0.7rem;">${esc(s.id || '')}</small>
          </td>
          <td><strong>${esc(s.productName || 'Bohra Rida')}</strong></td>
          <td>
            <span class="ad-pill ad-pill-indigo">${m.qty} ${m.qty === 1 ? 'pc' : 'pcs'}</span>
          </td>
          <td>${esc(s.customerName || 'Customer')}</td>
          <td>${esc(phone || '-')}</td>
          <td>
            <strong>Rs. ${m.totalRevenue.toLocaleString()}</strong>
            ${m.qty > 1 ? `<br><small style="color:#64748b;">Rs. ${m.unitPrice.toLocaleString()}/pc</small>` : ''}
          </td>
          <td>
            <span style="color:#475569; font-weight:600;">Rs. ${m.totalCost.toLocaleString()}</span>
            ${m.qty > 1 && m.unitCost > 0 ? `<br><small style="color:#94a3b8;">Rs. ${m.unitCost.toLocaleString()}/pc</small>` : ''}
          </td>
          <td>
            <span class="profit-badge ${isProfitPos ? 'profit-positive' : 'profit-negative'}">
              ${isProfitPos ? '+' : ''}Rs. ${m.netProfit.toLocaleString()}
            </span>
            <span class="profit-margin-tag">${m.margin}% margin</span>
          </td>
          <td><span style="font-size:0.78rem;">${esc(s.paymentMethod || 'COD')}</span></td>
          <td>
            <select class="admin-inline-status-select" style="background:${stBg}; color:${stColor};" onchange="window.AimanStore.inlineUpdateSaleStatus('${esc(s.id)}', this.value)">
              <option value="Sold - In Stitching" ${curSt === 'Sold - In Stitching' ? 'selected' : ''}>🟡 In Stitching</option>
              <option value="Dispatched TCS" ${curSt === 'Dispatched TCS' ? 'selected' : ''}>🚚 Dispatched TCS</option>
              <option value="Delivered & Paid" ${curSt === 'Delivered & Paid' ? 'selected' : ''}>🟢 Delivered & Paid</option>
            </select>
          </td>
          <td>
            <div class="admin-row-actions">
              <button type="button" class="ad-icon-btn edit" onclick="window.AimanStore.openEditSaleModal('${esc(s.id)}')" title="Edit Sale & Cost">
                <i class="fas fa-pen"></i> Edit
              </button>
              <a href="https://wa.me/${waTarget}?text=${waText}" target="_blank" rel="noopener noreferrer" class="ad-icon-btn wa" title="Send WhatsApp Update">
                <i class="fab fa-whatsapp"></i>
              </a>
              <button type="button" class="ad-icon-btn del" onclick="window.AimanStore.deleteSale('${esc(s.id)}')" title="Delete Sale">
                <i class="fas fa-trash"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function onSaleProductChange(prodId) {
    const bridge = B();
    if (!bridge) return;
    const customWrap = document.getElementById('saleCustomProductWrap');
    const customInput = document.getElementById('saleCustomProductInput');
    if (customWrap) {
      const isCustom = prodId === '__custom__';
      customWrap.style.display = isCustom ? 'flex' : 'none';
      if (customInput) customInput.required = isCustom;
    }

    const { products } = bridge.getState();
    const p = products.find(x => String(x.id) === String(prodId));
    if (p) {
      const amt = document.getElementById('saleAmountInput');
      const cost = document.getElementById('saleCostInput');
      if (amt) amt.value = p.price;
      if (cost) cost.value = p.costPrice || '';
    }
    calcSaleProfitPreview();
  }

  function calcSaleProfitPreview() {
    const amtInput = document.getElementById('saleAmountInput');
    const costInput = document.getElementById('saleCostInput');
    const qtyInput = document.getElementById('saleQuantityInput');
    const previewText = document.getElementById('saleProfitPreviewText');
    const profitPill = document.getElementById('saleProfitPill');
    const totalAmtHint = document.getElementById('saleTotalAmountHint');
    const totalCostHint = document.getElementById('saleTotalCostHint');

    const qty = Math.max(1, Number(qtyInput ? qtyInput.value : 1) || 1);
    const unitAmt = Number(amtInput ? amtInput.value : 0) || 0;
    const unitCost = Number(costInput ? costInput.value : 0) || 0;

    const totalRevenue = unitAmt * qty;
    const totalCost = unitCost * qty;
    const netProfit = totalRevenue - totalCost;
    const profitMargin = totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(1) : '0.0';

    if (totalAmtHint) totalAmtHint.textContent = `Total (${qty}): Rs. ${totalRevenue.toLocaleString()}`;
    if (totalCostHint) totalCostHint.textContent = `Total Cost: Rs. ${totalCost.toLocaleString()}`;
    if (!previewText) return;

    if (totalRevenue === 0 && totalCost === 0) {
      previewText.textContent = `${qty} ${qty === 1 ? 'pc' : 'pcs'}: Rs. 0 (0% margin)`;
      return;
    }

    const isPositive = netProfit >= 0;
    const profitPerUnit = Math.round(netProfit / qty);
    previewText.innerHTML = `${qty} ${qty === 1 ? 'pc' : 'pcs'}: <strong>Rs. ${totalRevenue.toLocaleString()}</strong> Sale &bull; <strong>Rs. ${totalCost.toLocaleString()}</strong> Cost &bull; <span style="color:${isPositive ? '#15803d' : '#b91c1c'}; font-weight:700;">${isPositive ? '+' : ''}Rs. ${netProfit.toLocaleString()} Profit (${profitMargin}%)</span>`;

    if (profitPill) {
      profitPill.textContent = isPositive ? `+Rs. ${profitPerUnit.toLocaleString()} / Unit` : 'Loss Warning';
      profitPill.style.background = isPositive ? '#dcfce7' : '#fee2e2';
      profitPill.style.color = isPositive ? '#15803d' : '#b91c1c';
    }
  }

  async function recordSale(e) {
    if (e) e.preventDefault();
    const bridge = B();
    if (!bridge) return;

    const btn = document.getElementById('btnSubmitSale');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving to Atlas...'; }

    try {
      const prodSelect = document.getElementById('saleProductSelect');
      const val = prodSelect ? prodSelect.value : '';
      let prodTitle = 'Bespoke Item';
      if (val === '__custom__') {
        prodTitle = (document.getElementById('saleCustomProductInput')?.value || '').trim() || 'Custom Bohra Ensemble';
      } else {
        const selectedOption = prodSelect ? prodSelect.options[prodSelect.selectedIndex] : null;
        prodTitle = selectedOption ? selectedOption.text.split(' (Rs.')[0] : 'Bohra Rida';
      }

      const dateVal = document.getElementById('saleDateInput')?.value || todayIso();
      const qty = Math.max(1, Number(document.getElementById('saleQuantityInput')?.value) || 1);
      const unitPrice = Number(document.getElementById('saleAmountInput')?.value) || 0;
      const unitCost = Number(document.getElementById('saleCostInput')?.value) || 0;
      const customer = (document.getElementById('saleCustomerInput')?.value || '').trim();
      const phone = (document.getElementById('salePhoneInput')?.value || '').trim();
      const city = (document.getElementById('saleCityInput')?.value || '').trim() || 'Karachi';
      const payment = document.getElementById('salePaymentSelect')?.value || 'Cash on Delivery (COD)';
      const status = document.getElementById('saleStatusSelect')?.value || 'Sold - In Stitching';

      const totalRevenue = unitPrice * qty;
      const totalCost = unitCost * qty;
      const netProfit = totalRevenue - totalCost;
      const profitMargin = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;

      const newSale = {
        id: 'ORD-' + Math.floor(1000 + Math.random() * 9000) + '-' + String(Date.now()).slice(-3),
        date: dateVal,
        productName: prodTitle,
        customerName: customer,
        customerCity: city,
        phone: phone,
        customerPhone: phone,
        quantity: qty,
        unitPrice,
        unitCost,
        sellingPrice: unitPrice,
        amount: totalRevenue,
        totalRevenue,
        costPrice: totalCost,
        totalCost,
        netProfit,
        profit: netProfit,
        profitMargin,
        paymentMethod: payment,
        status
      };

      const res = await apiJson('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSale)
      });

      const savedDoc = (res && res.data) ? res.data : newSale;
      const { salesLedger } = bridge.getState();
      const updated = [savedDoc, ...salesLedger];
      bridge.setSalesLedger(updated);

      const form = document.getElementById('recordSaleForm');
      if (form) form.reset();
      if (document.getElementById('saleDateInput')) document.getElementById('saleDateInput').value = todayIso();
      if (document.getElementById('saleQuantityInput')) document.getElementById('saleQuantityInput').value = 1;
      if (document.getElementById('saleCityInput')) document.getElementById('saleCityInput').value = 'Karachi';
      if (document.getElementById('saleCustomProductWrap')) document.getElementById('saleCustomProductWrap').style.display = 'none';
      calcSaleProfitPreview();
      refreshAllAdminViews();

      showToast(`Sale recorded! Profit: Rs. ${netProfit.toLocaleString()} (${profitMargin}%)`);
    } catch (err) {
      showToast('Sale save error: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = origHtml; }
    }
  }

  async function inlineUpdateSaleStatus(saleId, newStatus) {
    const bridge = B();
    if (!bridge) return;
    const { salesLedger } = bridge.getState();
    const item = salesLedger.find(s => String(s.id) === String(saleId) || String(s._id) === String(saleId));
    if (!item) return;

    const prevStatus = item.status;
    item.status = newStatus;

    try {
      await apiJson(`/api/sales/${encodeURIComponent(item.id || saleId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      bridge.setSalesLedger(salesLedger);
      refreshAllAdminViews();
      showToast(`Status updated to "${newStatus}"`);
    } catch (err) {
      item.status = prevStatus;
      renderSalesLedgerTable();
      showToast('Status update failed: ' + err.message, 'error');
    }
  }

  function findSaleByIdOrIndex(idOrIndex) {
    const bridge = B();
    if (!bridge) return null;
    const { salesLedger } = bridge.getState();
    if (typeof idOrIndex === 'number') return salesLedger[idOrIndex] || null;
    return salesLedger.find(s => String(s.id) === String(idOrIndex) || String(s._id) === String(idOrIndex)) || null;
  }

  function openEditSaleModal(idOrIndex) {
    const item = findSaleByIdOrIndex(idOrIndex);
    if (!item) return;
    const m = parseSaleMetrics(item);

    document.getElementById('esSaleId').value = item.id || item._id;
    document.getElementById('esProductName').value = item.productName || '';
    document.getElementById('esDate').value = (item.date || todayIso()).slice(0, 10);
    document.getElementById('esQty').value = m.qty;
    document.getElementById('esUnitPrice').value = m.unitPrice;
    document.getElementById('esUnitCost').value = m.unitCost;
    document.getElementById('esCustomer').value = item.customerName || '';
    document.getElementById('esPhone').value = item.phone || item.customerPhone || '';
    document.getElementById('esPayment').value = item.paymentMethod || 'Cash on Delivery (COD)';
    document.getElementById('esStatus').value = item.status || 'Sold - In Stitching';

    updateEditSalePreview();
    document.getElementById('adminEditSaleModal').style.display = 'flex';
  }

  function closeEditSaleModal() {
    const m = document.getElementById('adminEditSaleModal');
    if (m) m.style.display = 'none';
  }

  function updateEditSalePreview() {
    const qty = Math.max(1, Number(document.getElementById('esQty')?.value) || 1);
    const up = Math.max(0, Number(document.getElementById('esUnitPrice')?.value) || 0);
    const uc = Math.max(0, Number(document.getElementById('esUnitCost')?.value) || 0);
    const rev = up * qty;
    const cost = uc * qty;
    const prof = rev - cost;
    const marg = rev > 0 ? ((prof / rev) * 100).toFixed(1) : '0.0';
    const box = document.getElementById('esProfitPreview');
    if (box) {
      box.innerHTML = `Total Sale: Rs. ${rev.toLocaleString()} &bull; Total Cost: Rs. ${cost.toLocaleString()} &bull; Net Profit: <span style="color:${prof >= 0 ? '#059669' : '#dc2626'}">${prof >= 0 ? '+' : ''}Rs. ${prof.toLocaleString()} (${marg}%)</span>`;
    }
  }

  async function submitEditSaleModal(e) {
    if (e) e.preventDefault();
    const bridge = B();
    if (!bridge) return;
    const btn = document.getElementById('btnSubmitEditSale');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...'; }

    try {
      const id = document.getElementById('esSaleId').value;
      const qty = Math.max(1, Number(document.getElementById('esQty').value) || 1);
      const unitPrice = Math.max(0, Number(document.getElementById('esUnitPrice').value) || 0);
      const unitCost = Math.max(0, Number(document.getElementById('esUnitCost').value) || 0);
      const totalRevenue = unitPrice * qty;
      const totalCost = unitCost * qty;
      const netProfit = totalRevenue - totalCost;
      const profitMargin = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;

      const patch = {
        productName: document.getElementById('esProductName').value.trim(),
        date: document.getElementById('esDate').value || todayIso(),
        quantity: qty,
        unitPrice,
        sellingPrice: unitPrice,
        amount: totalRevenue,
        totalRevenue,
        unitCost,
        costPrice: totalCost,
        totalCost,
        netProfit,
        profit: netProfit,
        profitMargin,
        customerName: document.getElementById('esCustomer').value.trim(),
        phone: document.getElementById('esPhone').value.trim(),
        customerPhone: document.getElementById('esPhone').value.trim(),
        paymentMethod: document.getElementById('esPayment').value,
        status: document.getElementById('esStatus').value
      };

      const res = await apiJson(`/api/sales/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });

      const { salesLedger } = bridge.getState();
      const idx = salesLedger.findIndex(s => String(s.id) === String(id) || String(s._id) === String(id));
      if (idx >= 0) {
        salesLedger[idx] = { ...salesLedger[idx], ...(res.data || patch) };
      }
      bridge.setSalesLedger(salesLedger);
      closeEditSaleModal();
      refreshAllAdminViews();
      showToast('Sale record updated on MongoDB Atlas!');
    } catch (err) {
      showToast('Update failed: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save Changes'; }
    }
  }

  async function deleteSale(idOrIndex) {
    const bridge = B();
    if (!bridge) return;
    const item = findSaleByIdOrIndex(idOrIndex);
    if (!item) return;

    const m = parseSaleMetrics(item);
    const ok = await confirmDialog({
      title: 'Delete Sale Record',
      message: `"${item.productName}" (Rs. ${m.totalRevenue.toLocaleString()}) ko Sales Ledger aur MongoDB Atlas se hamesha ke liye delete karein?`,
      okText: 'Delete Sale'
    });
    if (!ok) return;

    const saleId = String(item.id || item._id);
    try {
      await apiJson(`/api/sales/${encodeURIComponent(saleId)}`, { method: 'DELETE' });
      const { salesLedger } = bridge.getState();
      bridge.setSalesLedger(salesLedger.filter(s => String(s.id || s._id) !== saleId));
      refreshAllAdminViews();
      showToast('Sale deleted from MongoDB Atlas.');
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  }

  async function clearSalesHistory() {
    const bridge = B();
    if (!bridge) return;
    const ok = await confirmDialog({
      title: 'Clear Entire Sales Ledger',
      message: 'Kya aap waqai poora Sales Ledger sab devices aur MongoDB Atlas se delete karna chahte hain? Yeh wapas nahi aayega.',
      okText: 'Clear All Sales',
      requireText: 'CLEAR'
    });
    if (!ok) return;

    try {
      await apiJson('/api/sales/clear-all', { method: 'DELETE' });
      bridge.setSalesLedger([]);
      refreshAllAdminViews();
      showToast('Sales ledger cleared from Atlas.');
    } catch (err) {
      showToast('Clear failed: ' + err.message, 'error');
    }
  }

  function exportSalesCSV() {
    const bridge = B();
    if (!bridge) return;
    const { salesLedger } = bridge.getState();
    if (salesLedger.length === 0) {
      showToast('Export karne ke liye koi sale record nahi hai.', 'warning');
      return;
    }
    let csv = 'Order ID,Date,Product,Quantity,Unit Price (PKR),Total Sale (PKR),Unit Cost (PKR),Total Cost (PKR),Net Profit (PKR),Margin %,Customer,Phone,Payment Method,Status\n';
    salesLedger.forEach(s => {
      const m = parseSaleMetrics(s);
      csv += `"${s.id}","${s.date}","${(s.productName || '').replace(/"/g, '""')}","${m.qty}","${m.unitPrice}","${m.totalRevenue}","${m.unitCost}","${m.totalCost}","${m.netProfit}","${m.margin}%","${(s.customerName || '').replace(/"/g, '""')}","${s.phone || s.customerPhone || ''}","${s.paymentMethod || ''}","${s.status || ''}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `aiman_sales_ledger_${todayIso()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('CSV Ledger exported!');
  }

  /* ==========================================================================
     6. PRODUCT & INVENTORY MANAGER
     ========================================================================== */
  function renderAdminProducts() {
    const bridge = B();
    if (!bridge) return;
    const { products, FALLBACK_PRODUCT_IMAGE } = bridge.getState();

    updateSidebarBadges();

    const inStock = products.filter(p => (p.stockStatus || 'in-stock') === 'in-stock').length;
    const booked = products.filter(p => p.stockStatus === 'booked').length;
    const soldOut = products.filter(p => p.stockStatus === 'sold-out').length;
    const sumEl = document.getElementById('inventoryStatusSummary');
    if (sumEl) {
      sumEl.innerHTML = `
        <span class="ad-pill ad-pill-green">🟢 ${inStock} In Stock</span>
        <span class="ad-pill ad-pill-amber">🟡 ${booked} Booked</span>
        <span class="ad-pill ad-pill-red">🔴 ${soldOut} Sold Out</span>
      `;
    }

    const q = (document.getElementById('prodSearchInput')?.value || '').trim().toLowerCase();
    const catFilter = document.getElementById('prodCategoryFilter')?.value || 'all';
    const stFilter = document.getElementById('prodStatusFilter')?.value || 'all';
    const sortBy = document.getElementById('prodSortFilter')?.value || 'default';

    let list = products.filter(p => {
      if (q) {
        const hay = `${p.id || ''} ${p.title || p.name || ''} ${p.fabric || ''} ${p.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      const curSt = p.stockStatus || 'in-stock';
      if (stFilter === 'missing-cost' && Number(p.costPrice) > 0) return false;
      else if (stFilter !== 'all' && stFilter !== 'missing-cost' && curSt !== stFilter) return false;
      return true;
    });

    if (sortBy === 'price-desc') list = [...list].sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    else if (sortBy === 'price-asc') list = [...list].sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    else if (sortBy === 'title-asc') list = [...list].sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));

    const countBadge = document.getElementById('totalProductsCount');
    if (countBadge) countBadge.textContent = `${list.length} / ${products.length}`;

    const tbody = document.getElementById('adminProductsTableBody');
    if (!tbody) return;

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:26px; color:#64748b;">Koi matching product nahi mila.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(p => {
      const title = p.title || p.name || 'Bohra Libas';
      const curStatus = p.stockStatus || 'in-stock';
      let statusBg = '#ecfdf5';
      let statusColor = '#047857';
      if (curStatus === 'booked') { statusBg = '#fffbeb'; statusColor = '#b45309'; }
      else if (curStatus === 'sold-out') { statusBg = '#fef2f2'; statusColor = '#b91c1c'; }

      const price = Number(p.price) || 0;
      const cost = Number(p.costPrice) || 0;
      const unitProfit = price - cost;
      const galCount = Array.isArray(p.gallery) ? p.gallery.filter(Boolean).length : 0;

      return `
        <tr>
          <td>
            <div style="position:relative; display:inline-block;">
              <img src="${esc(p.image || FALLBACK_PRODUCT_IMAGE)}" onerror="this.onerror=null; this.src='${FALLBACK_PRODUCT_IMAGE}';" loading="lazy" style="width:46px; height:56px; object-fit:cover; border-radius:6px; border:1px solid #e2e8f0; display:block;">
              ${galCount > 0 ? `<span style="position:absolute; bottom:-4px; right:-4px; background:#0f172a; color:#fff; font-size:0.62rem; font-weight:700; padding:1px 5px; border-radius:999px;">+${galCount}</span>` : ''}
            </div>
          </td>
          <td>
            <strong>${esc(title)}</strong>
            ${p.fabric ? `<br><small style="color:#64748b;">${esc(p.fabric)}</small>` : ''}
            <br><small style="color:#94a3b8; font-size:0.68rem;">${esc(p.id)}</small>
          </td>
          <td><span class="ad-pill ad-pill-slate">${esc(categoryLabel(p.category))}</span></td>
          <td>
            <select class="admin-inline-status-select" onchange="window.AimanStore.updateStockStatus('${esc(p.id)}', this.value)" style="background:${statusBg}; color:${statusColor};">
              <option value="in-stock" ${curStatus === 'in-stock' ? 'selected' : ''}>🟢 In Stock</option>
              <option value="booked" ${curStatus === 'booked' ? 'selected' : ''}>🟡 Booked</option>
              <option value="sold-out" ${curStatus === 'sold-out' ? 'selected' : ''}>🔴 Sold Out</option>
            </select>
          </td>
          <td>
            <strong>Rs. ${price.toLocaleString()}</strong>
            <br><small style="color:${cost > 0 ? '#475569' : '#dc2626'}; font-size:0.74rem;">Cost: ${cost > 0 ? 'Rs. ' + cost.toLocaleString() : 'Not set'}</small>
            ${cost > 0 ? `<br><small style="color:#059669; font-weight:700; font-size:0.72rem;">+Rs. ${unitProfit.toLocaleString()} profit</small>` : ''}
          </td>
          <td>
            ${p.discount > 0 ? `<span class="ad-pill ad-pill-red">-${p.discount}%</span>` : '<span style="color:#94a3b8; font-size:0.76rem;">—</span>'}
          </td>
          <td>
            <div class="admin-row-actions">
              <button type="button" class="ad-icon-btn sold" onclick="window.AimanStore.quickMarkSold('${esc(p.id)}')" title="Record Sale">
                <i class="fas fa-check"></i> Sold
              </button>
              <button type="button" class="ad-icon-btn edit" onclick="window.AimanStore.editProduct('${esc(p.id)}')" title="Edit">
                <i class="fas fa-pen"></i> Edit
              </button>
              <button type="button" class="ad-icon-btn copy" onclick="window.AimanStore.duplicateProduct('${esc(p.id)}')" title="Duplicate Product">
                <i class="fas fa-copy"></i>
              </button>
              <button type="button" class="ad-icon-btn del" onclick="window.AimanStore.deleteProduct('${esc(p.id)}')" title="Delete">
                <i class="fas fa-trash"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function updateProductFormMarginHint() {
    const price = Number(document.getElementById('prodPriceInput')?.value) || 0;
    const cost = Number(document.getElementById('prodCostInput')?.value) || 0;
    const hint = document.getElementById('prodProfitHint');
    if (!hint) return;
    if (!price) {
      hint.innerHTML = 'Enter Sale &amp; Cost Price to preview profit';
      hint.style.color = '#475569';
      hint.style.background = '#f8fafc';
      return;
    }
    const profit = price - cost;
    const pct = price > 0 ? ((profit / price) * 100).toFixed(1) : '0.0';
    hint.innerHTML = cost > 0
      ? `<span style="color:${profit >= 0 ? '#059669' : '#dc2626'}">${profit >= 0 ? '+' : ''}Rs. ${profit.toLocaleString()} net/pc (${pct}% margin)</span>`
      : `Rs. ${price.toLocaleString()} (Enter Cost Price for exact margin)`;
    hint.style.background = profit >= 0 ? '#ecfdf5' : '#fef2f2';
  }

  async function updateStockStatus(id, newStatus) {
    const bridge = B();
    if (!bridge) return;
    const { products } = bridge.getState();
    const p = products.find(x => String(x.id) === String(id));
    if (!p) return;

    const prevStatus = p.stockStatus || 'in-stock';
    p.stockStatus = newStatus;
    p.isSoldOut = newStatus === 'sold-out';
    p.isBooked = newStatus === 'booked';
    p.inStock = newStatus === 'in-stock';

    try {
      await apiJson(`/api/products/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stockStatus: newStatus,
          isSoldOut: p.isSoldOut,
          isBooked: p.isBooked,
          inStock: p.inStock
        })
      });
      bridge.setProducts(products);
      bridge.renderProducts();
      renderAdminProducts();
      updateOverviewDashboard();
      showToast(`"${p.title}" marked ${newStatus} on MongoDB Atlas!`);
    } catch (err) {
      p.stockStatus = prevStatus;
      renderAdminProducts();
      showToast('Stock status update failed: ' + err.message, 'error');
    }
  }

  async function handleProductImageUpload(e) {
    const bridge = B();
    const file = e.target.files && e.target.files[0];
    if (!file || !bridge) return;

    const nameLabel = document.getElementById('prodUploadFileName');
    const preview = document.getElementById('prodImagePreview');
    const wrap = document.getElementById('prodImagePreviewWrap');
    const input = document.getElementById('prodImageInput');
    const status = document.getElementById('prodUploadStatus');

    if (nameLabel) nameLabel.textContent = file.name;
    if (wrap) wrap.style.display = 'flex';
    if (status) status.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Optimizing photo size...';

    try {
      const { dataUrl, sizeKb } = await bridge.compressImageWithInfo(file, 850, 0.78, 125);
      const url = await bridge.uploadImageToServer(dataUrl, `prod_${Date.now()}`);
      if (preview) preview.src = url;
      if (input) input.value = url;
      if (status) status.innerHTML = `<i class="fas fa-circle-check" style="color:#0f766e;"></i> Ready (${sizeKb} KB optimized)`;
    } catch (err) {
      if (status) status.innerHTML = `<span style="color:#dc2626;">Error: ${esc(err.message)}</span>`;
      showToast('Image upload failed: ' + err.message, 'error');
    }
  }

  async function handleGalleryImageUpload(e, slotNum) {
    const bridge = B();
    const file = e.target.files && e.target.files[0];
    if (!file || !bridge) return;

    const preview = document.getElementById(`galPreview${slotNum}`);
    const wrap = document.getElementById(`galPreviewWrap${slotNum}`);
    const input = document.getElementById(`galInput${slotNum}`);

    try {
      const { dataUrl } = await bridge.compressImageWithInfo(file, 720, 0.74, 95);
      const url = await bridge.uploadImageToServer(dataUrl, `gal_${slotNum}_${Date.now()}`);
      if (preview) preview.src = url;
      if (wrap) wrap.style.display = 'block';
      if (input) input.value = url;
    } catch (err) {
      showToast('Gallery photo error: ' + err.message, 'error');
    }
  }

  function previewGallerySlot(slotNum) {
    const input = document.getElementById(`galInput${slotNum}`);
    const preview = document.getElementById(`galPreview${slotNum}`);
    const wrap = document.getElementById(`galPreviewWrap${slotNum}`);
    if (input && preview && wrap) {
      const val = input.value.trim();
      if (val) { preview.src = val; wrap.style.display = 'block'; }
      else { wrap.style.display = 'none'; }
    }
  }

  function removeGallerySlot(slotNum) {
    const input = document.getElementById(`galInput${slotNum}`);
    const preview = document.getElementById(`galPreview${slotNum}`);
    const wrap = document.getElementById(`galPreviewWrap${slotNum}`);
    const fileInput = document.getElementById(`galFileInput${slotNum}`);
    if (input) input.value = '';
    if (preview) preview.src = '';
    if (wrap) wrap.style.display = 'none';
    if (fileInput) fileInput.value = '';
  }

  async function saveProduct(e) {
    if (e) e.preventDefault();
    const bridge = B();
    if (!bridge) return;

    const btn = document.getElementById('btnSubmitProduct');
    const origBtnText = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving to Atlas...';
    }

    try {
      const editId = document.getElementById('editProductId')?.value || '';
      const title = (document.getElementById('prodTitleInput')?.value || '').trim();
      const category = document.getElementById('prodCategorySelect')?.value || 'heavy-rida';
      const stockStatus = document.getElementById('prodStockStatusSelect')?.value || 'in-stock';
      const price = Number(document.getElementById('prodPriceInput')?.value) || 0;
      const costPrice = Number(document.getElementById('prodCostInput')?.value) || 0;

      const regRaw = (document.getElementById('prodRegPriceInput')?.value || '').trim();
      const discRaw = (document.getElementById('prodDiscountInput')?.value || '').trim();
      const regularPrice = regRaw !== '' ? Math.max(0, Number(regRaw) || 0) : 0;
      let discount = 0;
      if (discRaw !== '') {
        discount = Math.max(0, Math.min(95, Number(discRaw) || 0));
      } else if (regularPrice > price && price > 0) {
        discount = Math.round(((regularPrice - price) / regularPrice) * 100);
      }

      const fabric = (document.getElementById('prodFabricInput')?.value || '').trim();
      const description = (document.getElementById('prodDescriptionInput')?.value || '').trim();
      const image = (document.getElementById('prodImageInput')?.value || '').trim();

      if (!image) {
        showToast('Baraye meharbani product image upload karein ya URL dein.', 'warning');
        return;
      }

      const gallery = [1, 2, 3].map(n => (document.getElementById(`galInput${n}`)?.value || '').trim()).filter(Boolean);

      const { products } = bridge.getState();
      const existing = editId ? products.find(x => String(x.id) === String(editId)) : null;

      const productPayload = {
        id: editId || ('prod-' + Date.now()),
        title,
        name: title,
        category,
        stockStatus,
        isSoldOut: stockStatus === 'sold-out',
        isBooked: stockStatus === 'booked',
        inStock: stockStatus === 'in-stock',
        price,
        costPrice,
        regularPrice,
        discount,
        fabric,
        description,
        image,
        gallery,
        isNew: existing ? Boolean(existing.isNew) : true,
        isSale: discount > 0,
        bestSeller: existing ? Boolean(existing.bestSeller) : false
      };

      const url = editId ? `/api/products/${encodeURIComponent(editId)}` : '/api/products';
      const method = editId ? 'PUT' : 'POST';

      const res = await apiJson(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(productPayload)
      });

      const saved = (res && res.data) ? { ...productPayload, ...res.data } : productPayload;
      if (editId) {
        const idx = products.findIndex(x => String(x.id) === String(editId));
        if (idx >= 0) products[idx] = saved;
        else products.unshift(saved);
      } else {
        products.unshift(saved);
      }

      bridge.setProducts(products);
      resetProductForm();
      bridge.renderProducts();
      refreshAllAdminViews();

      showToast(editId ? `"${title}" updated on MongoDB Atlas!` : `"${title}" added & live across all devices!`);
    } catch (err) {
      console.error('Save product error:', err);
      showToast('Product save failed: ' + err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origBtnText || '<i class="fas fa-floppy-disk"></i> Save Product to Catalog';
      }
    }
  }

  function editProduct(id) {
    const bridge = B();
    if (!bridge) return;
    const { products } = bridge.getState();
    const p = products.find(x => String(x.id) === String(id));
    if (!p) return;

    document.getElementById('editProductId').value = p.id;
    document.getElementById('prodTitleInput').value = p.title || p.name || '';
    document.getElementById('prodCategorySelect').value = p.category || 'heavy-rida';
    if (document.getElementById('prodStockStatusSelect')) {
      document.getElementById('prodStockStatusSelect').value = p.stockStatus || 'in-stock';
    }
    document.getElementById('prodPriceInput').value = p.price || '';
    if (document.getElementById('prodCostInput')) document.getElementById('prodCostInput').value = p.costPrice || '';
    document.getElementById('prodRegPriceInput').value = p.regularPrice || '';
    document.getElementById('prodDiscountInput').value = p.discount !== undefined ? p.discount : '';
    if (document.getElementById('prodFabricInput')) document.getElementById('prodFabricInput').value = p.fabric || '';
    if (document.getElementById('prodDescriptionInput')) document.getElementById('prodDescriptionInput').value = p.description || '';
    document.getElementById('prodImageInput').value = p.image || '';

    const preview = document.getElementById('prodImagePreview');
    const wrap = document.getElementById('prodImagePreviewWrap');
    if (preview && wrap && p.image) {
      preview.src = p.image;
      wrap.style.display = 'flex';
    }

    const populateGalleryFields = galArr => {
      const gal = Array.isArray(galArr) ? galArr : [];
      [1, 2, 3].forEach(slotNum => {
        const imgVal = gal[slotNum - 1] || '';
        const input = document.getElementById(`galInput${slotNum}`);
        const prev = document.getElementById(`galPreview${slotNum}`);
        const w = document.getElementById(`galPreviewWrap${slotNum}`);
        if (input) input.value = imgVal;
        if (prev && w) {
          if (imgVal) { prev.src = imgVal; w.style.display = 'block'; }
          else { w.style.display = 'none'; }
        }
      });
    };
    populateGalleryFields(p.gallery);

    if (p._lite && !p._fullLoaded && typeof fetch === 'function') {
      const editedSnapshotId = String(p.id);
      const verParam = p._v ? `?lite=1&v=${encodeURIComponent(p._v)}` : '?lite=1';
      fetch(`/api/products/${encodeURIComponent(p.id)}${verParam}`)
        .then(r => (r.ok ? r.json() : null))
        .then(json => {
          const fullProd = json && json.data ? json.data : null;
          if (!fullProd) return;
          p.gallery = Array.isArray(fullProd.gallery) ? fullProd.gallery : [];
          p.galleryImages = p.gallery;
          p._fullLoaded = true;
          const activeTitle = document.getElementById('prodTitleInput')?.value || '';
          const activeEditId = document.getElementById('editProductId')?.value || '';
          if (activeEditId === editedSnapshotId || activeTitle.startsWith(p.title || '')) {
            populateGalleryFields(p.gallery);
          }
        })
        .catch(() => {});
    }

    document.getElementById('productFormTitle').innerHTML = `<i class="fas fa-pen" style="color:#2563eb;"></i> Edit Product: ${esc(p.title)}`;
    document.getElementById('btnSubmitProduct').innerHTML = '<i class="fas fa-check"></i> Update Product';
    document.getElementById('btnResetProductForm').style.display = 'inline-flex';
    updateProductFormMarginHint();

    const box = document.getElementById('adminProductFormBox');
    if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.getElementById('prodTitleInput').focus();
  }

  function duplicateProduct(id) {
    editProduct(id);
    document.getElementById('editProductId').value = '';
    const titleEl = document.getElementById('prodTitleInput');
    if (titleEl) titleEl.value = `${titleEl.value} (Copy)`;
    document.getElementById('productFormTitle').innerHTML = `<i class="fas fa-copy" style="color:#0f766e;"></i> Duplicate Product (Save as New)`;
    document.getElementById('btnSubmitProduct').innerHTML = '<i class="fas fa-floppy-disk"></i> Save as New Product';
    showToast('Product loaded as copy — update title/photo & click Save!');
  }

  function resetProductForm() {
    document.getElementById('editProductId').value = '';
    document.getElementById('prodTitleInput').value = '';
    if (document.getElementById('prodStockStatusSelect')) document.getElementById('prodStockStatusSelect').value = 'in-stock';
    document.getElementById('prodPriceInput').value = '';
    if (document.getElementById('prodCostInput')) document.getElementById('prodCostInput').value = '';
    document.getElementById('prodRegPriceInput').value = '';
    document.getElementById('prodDiscountInput').value = '';
    if (document.getElementById('prodFabricInput')) document.getElementById('prodFabricInput').value = '';
    if (document.getElementById('prodDescriptionInput')) document.getElementById('prodDescriptionInput').value = '';
    document.getElementById('prodImageInput').value = '';
    const wrap = document.getElementById('prodImagePreviewWrap');
    if (wrap) wrap.style.display = 'none';
    const fileLabel = document.getElementById('prodUploadFileName');
    if (fileLabel) fileLabel.textContent = 'No file selected';
    const fileInput = document.getElementById('prodFileInput');
    if (fileInput) fileInput.value = '';
    [1, 2, 3].forEach(removeGallerySlot);
    document.getElementById('productFormTitle').innerHTML = '<i class="fas fa-plus" style="color:#7a0b1a;"></i> Add New Product to Website';
    document.getElementById('btnSubmitProduct').innerHTML = '<i class="fas fa-floppy-disk"></i> Save Product to Catalog';
    document.getElementById('btnResetProductForm').style.display = 'none';
    updateProductFormMarginHint();
  }

  async function deleteProduct(id) {
    const bridge = B();
    if (!bridge) return;
    const { products } = bridge.getState();
    const item = products.find(x => String(x.id) === String(id));
    if (!item) return;

    const ok = await confirmDialog({
      title: 'Delete Product',
      message: `"${item.title || item.name}" ko website catalog aur MongoDB Atlas se hamesha ke liye delete karein?`,
      okText: 'Delete Product'
    });
    if (!ok) return;

    try {
      await apiJson(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
      bridge.setProducts(products.filter(x => String(x.id) !== String(id)));
      bridge.renderProducts();
      refreshAllAdminViews();
      showToast(`"${item.title}" deleted permanently from Atlas.`);
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  }

  // Quick Mark Sold Modal (replaces 4 chained browser prompt() calls)
  function quickMarkSold(prodId) {
    const bridge = B();
    if (!bridge) return;
    const { products, FALLBACK_PRODUCT_IMAGE } = bridge.getState();
    const p = products.find(x => String(x.id) === String(prodId));
    if (!p) return;

    document.getElementById('qsProdId').value = p.id;
    document.getElementById('qsProdImg').src = p.image || FALLBACK_PRODUCT_IMAGE;
    document.getElementById('qsProdTitle').textContent = p.title || p.name;
    document.getElementById('qsProdMeta').textContent = `Catalog Price: Rs. ${(Number(p.price) || 0).toLocaleString()} | Cost: Rs. ${(Number(p.costPrice) || 0).toLocaleString()}`;
    document.getElementById('qsQty').value = 1;
    document.getElementById('qsUnitPrice').value = Number(p.price) || 0;
    document.getElementById('qsUnitCost').value = Number(p.costPrice) || 0;
    document.getElementById('qsNewStockStatus').value = 'sold-out';
    document.getElementById('qsCustomer').value = '';
    document.getElementById('qsPhone').value = '';
    document.getElementById('qsPayment').value = 'Cash on Delivery (COD)';
    document.getElementById('qsStatus').value = 'Sold - In Stitching';

    updateQuickSalePreview();
    document.getElementById('adminQuickSaleModal').style.display = 'flex';
    setTimeout(() => document.getElementById('qsCustomer')?.focus(), 80);
  }

  function closeQuickSaleModal() {
    const m = document.getElementById('adminQuickSaleModal');
    if (m) m.style.display = 'none';
  }

  function updateQuickSalePreview() {
    const qty = Math.max(1, Number(document.getElementById('qsQty')?.value) || 1);
    const up = Math.max(0, Number(document.getElementById('qsUnitPrice')?.value) || 0);
    const uc = Math.max(0, Number(document.getElementById('qsUnitCost')?.value) || 0);
    const rev = up * qty;
    const cost = uc * qty;
    const prof = rev - cost;
    const marg = rev > 0 ? ((prof / rev) * 100).toFixed(1) : '0.0';
    const el = document.getElementById('qsProfitPreview');
    if (el) {
      el.innerHTML = `Total Sale: Rs. ${rev.toLocaleString()} &bull; Cost: Rs. ${cost.toLocaleString()} &bull; Net Profit: <span style="color:${prof >= 0 ? '#059669' : '#dc2626'}">${prof >= 0 ? '+' : ''}Rs. ${prof.toLocaleString()} (${marg}%)</span>`;
    }
  }

  async function submitQuickSaleModal(e) {
    if (e) e.preventDefault();
    const bridge = B();
    if (!bridge) return;
    const btn = document.getElementById('btnSubmitQuickSale');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...'; }

    try {
      const prodId = document.getElementById('qsProdId').value;
      const { products, salesLedger } = bridge.getState();
      const p = products.find(x => String(x.id) === String(prodId));
      if (!p) throw new Error('Product not found');

      const qty = Math.max(1, Number(document.getElementById('qsQty').value) || 1);
      const unitPrice = Math.max(0, Number(document.getElementById('qsUnitPrice').value) || 0);
      const unitCost = Math.max(0, Number(document.getElementById('qsUnitCost').value) || 0);
      const newStock = document.getElementById('qsNewStockStatus').value || 'sold-out';
      const customer = document.getElementById('qsCustomer').value.trim();
      const phone = document.getElementById('qsPhone').value.trim();
      const paymentMethod = document.getElementById('qsPayment').value;
      const status = document.getElementById('qsStatus').value;

      const totalRevenue = unitPrice * qty;
      const totalCost = unitCost * qty;
      const netProfit = totalRevenue - totalCost;
      const profitMargin = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;

      const newSale = {
        id: 'ORD-' + Math.floor(1000 + Math.random() * 9000) + '-' + String(Date.now()).slice(-3),
        date: todayIso(),
        productName: p.title || p.name,
        customerName: customer,
        phone,
        customerPhone: phone,
        quantity: qty,
        unitPrice,
        unitCost,
        sellingPrice: unitPrice,
        amount: totalRevenue,
        totalRevenue,
        costPrice: totalCost,
        totalCost,
        netProfit,
        profit: netProfit,
        profitMargin,
        paymentMethod,
        status
      };

      const [saleRes] = await Promise.all([
        apiJson('/api/sales', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newSale)
        }),
        apiJson(`/api/products/${encodeURIComponent(p.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            stockStatus: newStock,
            isSoldOut: newStock === 'sold-out',
            isBooked: newStock === 'booked',
            inStock: newStock === 'in-stock'
          })
        })
      ]);

      p.stockStatus = newStock;
      p.isSoldOut = newStock === 'sold-out';
      p.isBooked = newStock === 'booked';
      p.inStock = newStock === 'in-stock';

      bridge.setSalesLedger([saleRes.data || newSale, ...salesLedger]);
      bridge.setProducts(products);
      bridge.renderProducts();
      closeQuickSaleModal();
      refreshAllAdminViews();

      showToast(`Sale logged! Profit: +Rs. ${netProfit.toLocaleString()} & product marked ${newStock}.`);
    } catch (err) {
      showToast('Quick sale error: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Record Sale'; }
    }
  }

  /* ==========================================================================
     7. EXPENSES & OPERATING P&L
     ========================================================================== */
  function renderExpensesTab() {
    const bridge = B();
    if (!bridge) return;
    const { salesLedger, expensesList } = bridge.getState();
    const list = expensesList || [];

    const totalExp = list.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const curMonth = todayIso().slice(0, 7);
    const monthExp = list.filter(e => (e.date || '').startsWith(curMonth)).reduce((s, e) => s + (Number(e.amount) || 0), 0);

    let grossProfit = 0;
    salesLedger.forEach(s => { grossProfit += parseSaleMetrics(s).netProfit; });
    const trueNet = grossProfit - totalExp;

    const el = (id, text) => { const n = document.getElementById(id); if (n) n.textContent = text; };
    el('expStatTotal', `Rs. ${totalExp.toLocaleString()}`);
    el('expStatCount', `${list.length} Entries recorded`);
    el('expStatMonth', `Rs. ${monthExp.toLocaleString()}`);
    el('expStatGrossProfit', `${grossProfit >= 0 ? '' : '-'}Rs. ${Math.abs(grossProfit).toLocaleString()}`);
    el('expStatTrueNet', `${trueNet >= 0 ? '' : '-'}Rs. ${Math.abs(trueNet).toLocaleString()}`);

    const tbody = document.getElementById('expensesTableBody');
    if (!tbody) return;
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:#64748b;">Abhi koi expense darj nahi hua. Upar se naya expense add karein.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(ex => `
      <tr>
        <td><strong>${esc(ex.date || '-')}</strong></td>
        <td><strong>${esc(ex.title || 'Expense')}</strong></td>
        <td><span class="ad-pill ad-pill-amber">${esc(ex.category || 'General')}</span></td>
        <td>${esc(ex.notes || ex.vendor || '-')}</td>
        <td style="color:#dc2626; font-weight:700;">Rs. ${(Number(ex.amount) || 0).toLocaleString()}</td>
        <td>
          <button type="button" class="ad-icon-btn del" onclick="window.AimanStore.deleteExpense('${esc(ex.id || ex._id)}')">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');
  }

  async function recordExpense(e) {
    if (e) e.preventDefault();
    const bridge = B();
    if (!bridge) return;
    const btn = document.getElementById('btnSubmitExpense');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...'; }

    try {
      const payload = {
        id: 'exp-' + Date.now(),
        title: document.getElementById('expTitleInput').value.trim(),
        category: document.getElementById('expCategorySelect').value,
        amount: Math.max(0, Number(document.getElementById('expAmountInput').value) || 0),
        date: document.getElementById('expDateInput').value || todayIso(),
        notes: document.getElementById('expNotesInput').value.trim()
      };

      const res = await apiJson('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const { expensesList } = bridge.getState();
      bridge.setExpenses([res.data || payload, ...(expensesList || [])]);
      document.getElementById('recordExpenseForm').reset();
      document.getElementById('expDateInput').value = todayIso();
      refreshAllAdminViews();
      showToast('Expense entry saved to MongoDB Atlas!');
    } catch (err) {
      showToast('Expense save failed: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-plus"></i> Save Expense Entry'; }
    }
  }

  async function deleteExpense(id) {
    const bridge = B();
    if (!bridge) return;
    const ok = await confirmDialog({
      title: 'Delete Expense Entry',
      message: 'Is expense record ko MongoDB Atlas se delete karein?',
      okText: 'Delete Expense'
    });
    if (!ok) return;

    try {
      await apiJson(`/api/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const { expensesList } = bridge.getState();
      bridge.setExpenses((expensesList || []).filter(x => String(x.id || x._id) !== String(id)));
      refreshAllAdminViews();
      showToast('Expense deleted.');
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  }

  /* ==========================================================================
     8. ORDERS, CUSTOM STITCHING & REVIEWS
     ========================================================================== */
  function renderOrdersTab() {
    const bridge = B();
    if (!bridge) return;
    const { ordersList, stitchingList, reviewsList } = bridge.getState();

    const orders = ordersList || [];
    const stitches = stitchingList || [];
    const reviews = reviewsList || [];

    const setEl = (id, t) => { const n = document.getElementById(id); if (n) n.textContent = t; };
    setEl('adminOrdersCount', orders.length);
    setEl('adminStitchingCount', stitches.length);
    setEl('adminReviewsCount', reviews.length);

    const oBody = document.getElementById('adminOrdersTableBody');
    if (oBody) {
      oBody.innerHTML = orders.length === 0
        ? '<tr><td colspan="7" style="text-align:center; padding:20px; color:#64748b;">Abhi koi online cart order nahi aya.</td></tr>'
        : orders.map(o => `
          <tr>
            <td><strong>${esc(o.orderNumber || o.id)}</strong></td>
            <td>${esc(o.customerName)}</td>
            <td>${esc(o.customerPhone)} <br><small style="color:#64748b;">${esc(o.city || '')}</small></td>
            <td>${(o.items || []).map(i => `${esc(i.productName)} (x${i.quantity || 1})`).join(', ') || '-'}</td>
            <td><strong>Rs. ${(Number(o.total) || 0).toLocaleString()}</strong></td>
            <td>
              <select class="admin-inline-status-select" onchange="window.AimanStore.updateOrderStatus('${esc(o.id)}', this.value)">
                <option value="PENDING" ${o.orderStatus === 'PENDING' ? 'selected' : ''}>🟡 Pending</option>
                <option value="CONFIRMED" ${o.orderStatus === 'CONFIRMED' ? 'selected' : ''}>🔵 Confirmed</option>
                <option value="DISPATCHED" ${o.orderStatus === 'DISPATCHED' ? 'selected' : ''}>🚚 Dispatched</option>
                <option value="DELIVERED" ${o.orderStatus === 'DELIVERED' ? 'selected' : ''}>🟢 Delivered</option>
              </select>
            </td>
            <td>
              <button type="button" class="ad-icon-btn del" onclick="window.AimanStore.deleteOrder('${esc(o.id)}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>
        `).join('');
    }

    const sBody = document.getElementById('adminStitchingTableBody');
    if (sBody) {
      sBody.innerHTML = stitches.length === 0
        ? '<tr><td colspan="6" style="text-align:center; padding:20px; color:#64748b;">No custom stitching inquiries yet.</td></tr>'
        : stitches.map(st => `
          <tr>
            <td><strong>${esc(st.customerName)}</strong></td>
            <td>${esc(st.customerPhone)}</td>
            <td>${esc(st.garmentType)} <br><small style="color:#64748b;">${esc(st.fabricOption)}</small></td>
            <td><small>L:${st.length || '-'} B:${st.bust || '-'} W:${st.waist || '-'}</small></td>
            <td>
              <select class="admin-inline-status-select" onchange="window.AimanStore.updateStitchingStatus('${esc(st.id)}', this.value)">
                <option value="PENDING_CONSULTATION" ${st.status === 'PENDING_CONSULTATION' ? 'selected' : ''}>Pending</option>
                <option value="IN_STITCHING" ${st.status === 'IN_STITCHING' ? 'selected' : ''}>In Stitching</option>
                <option value="COMPLETED" ${st.status === 'COMPLETED' ? 'selected' : ''}>Completed</option>
              </select>
            </td>
            <td>
              <button type="button" class="ad-icon-btn del" onclick="window.AimanStore.deleteStitching('${esc(st.id)}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>
        `).join('');
    }

    const rBody = document.getElementById('adminReviewsTableBody');
    if (rBody) {
      rBody.innerHTML = reviews.length === 0
        ? '<tr><td colspan="5" style="text-align:center; padding:20px; color:#64748b;">No customer reviews stored in MongoDB yet.</td></tr>'
        : reviews.map(r => `
          <tr>
            <td><strong>${esc(r.productName || r.productId || '-')}</strong></td>
            <td>${esc(r.customerName || 'Client')}</td>
            <td style="color:#f59e0b;">${'★'.repeat(Math.min(5, Number(r.rating) || 5))}</td>
            <td>${esc(r.comment || '')}</td>
            <td>
              <button type="button" class="ad-icon-btn del" onclick="window.AimanStore.deleteAdminReview('${esc(r.id)}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>
        `).join('');
    }
  }

  async function updateOrderStatus(id, status) {
    const bridge = B();
    if (!bridge) return;
    try {
      await apiJson(`/api/orders/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderStatus: status })
      });
      const { ordersList } = bridge.getState();
      const o = (ordersList || []).find(x => String(x.id) === String(id));
      if (o) o.orderStatus = status;
      showToast('Order status updated!');
    } catch (err) {
      showToast('Order update failed: ' + err.message, 'error');
    }
  }

  async function deleteOrder(id) {
    const bridge = B();
    if (!bridge) return;
    const ok = await confirmDialog({ title: 'Delete Order', message: 'Order record delete karein?', okText: 'Delete' });
    if (!ok) return;
    try {
      await apiJson(`/api/orders/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const { ordersList } = bridge.getState();
      bridge.setOrders((ordersList || []).filter(x => String(x.id) !== String(id)));
      refreshAllAdminViews();
      showToast('Order deleted.');
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  }

  async function updateStitchingStatus(id, status) {
    const bridge = B();
    if (!bridge) return;
    try {
      await apiJson(`/api/custom-stitching/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      showToast('Stitching inquiry updated!');
    } catch (err) {
      showToast('Update failed: ' + err.message, 'error');
    }
  }

  async function deleteStitching(id) {
    const bridge = B();
    if (!bridge) return;
    const ok = await confirmDialog({ title: 'Delete Inquiry', message: 'Custom stitching inquiry delete karein?', okText: 'Delete' });
    if (!ok) return;
    try {
      await apiJson(`/api/custom-stitching/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const { stitchingList } = bridge.getState();
      bridge.setStitching((stitchingList || []).filter(x => String(x.id) !== String(id)));
      refreshAllAdminViews();
      showToast('Inquiry deleted.');
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  }

  async function deleteAdminReview(id) {
    const bridge = B();
    if (!bridge) return;
    const ok = await confirmDialog({ title: 'Delete Review', message: 'Is customer review ko delete karein?', okText: 'Delete' });
    if (!ok) return;
    try {
      await apiJson(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const { reviewsList } = bridge.getState();
      bridge.setReviews((reviewsList || []).filter(x => String(x.id) !== String(id)));
      refreshAllAdminViews();
      showToast('Review deleted.');
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error');
    }
  }

  /* ==========================================================================
     9. STOREFRONT BANNERS, ANNOUNCEMENTS & CATEGORY PICTURES
     ========================================================================== */
  function renderAdminHeroSlides() {
    const bridge = B();
    const listEl = document.getElementById('adminHeroBannersList');
    if (!bridge || !listEl) return;

    const slides = bridge.getActiveBannerSlides();
    const categories = [
      { id: 'all', label: 'All Products (Full Catalog)' },
      { id: 'heavy-rida', label: '👑 Heavy Rida / Bridal' },
      { id: 'silk-rida', label: '🥻 Silk Rida' },
      { id: 'new-arrivals', label: '✨ New Arrivals' },
      { id: 'cotton-pret', label: '🌸 Cotton Pret' },
      { id: 'boski-fabric', label: '🧵 Boski Fabric' },
      { id: 'bags-batwas', label: '👜 Bags & Batwas' },
      { id: 'pouches', label: '💄 Vanity & Topi Pouches' }
    ];

    listEl.innerHTML = slides.map((s, idx) => {
      const cat = s.category || 'all';
      const desktop = s.desktopImg || s.img || '';
      const mobile = s.mobileImg || desktop;
      const title = s.title || `Slide ${idx + 1}`;
      const catOptions = categories.map(c => `<option value="${c.id}" ${c.id === cat ? 'selected' : ''}>${c.label}</option>`).join('');

      return `
        <div class="admin-slide-card" id="adminSlideCard_${idx}">
          <div class="admin-slide-card-header">
            <h4><i class="fas fa-image" style="color:#7a0b1a;"></i> Slide ${idx + 1}: <span id="adminSlideHeaderTitle_${idx}" style="font-weight:600; color:#334155;">${esc(title)}</span></h4>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${idx > 0 ? `<button type="button" class="ad-icon-btn" onclick="window.AimanStore.moveHeroSlide(${idx}, -1)" title="Move Up"><i class="fas fa-arrow-up"></i></button>` : ''}
              ${idx < slides.length - 1 ? `<button type="button" class="ad-icon-btn" onclick="window.AimanStore.moveHeroSlide(${idx}, 1)" title="Move Down"><i class="fas fa-arrow-down"></i></button>` : ''}
              ${desktop ? `<button type="button" class="ad-icon-btn" onclick="window.AimanStore.clearHeroSlideImage(${idx})" title="Clear Image"><i class="fas fa-eraser"></i> Clear</button>` : ''}
              ${slides.length > 1 ? `<button type="button" class="ad-icon-btn del" onclick="window.AimanStore.deleteHeroBanner(${idx})"><i class="fas fa-trash"></i> Delete</button>` : ''}
            </div>
          </div>

          <div style="display:flex; flex-direction:column; margin-bottom:14px;">
            <label style="font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:6px; text-transform:uppercase;">Live Banner Preview (2.4 : 1 Panoramic):</label>
            <div class="admin-slide-preview-box">
              ${desktop ? `<img id="adminSlidePreview_${idx}" src="${esc(desktop)}" alt="Slide ${idx + 1} Preview">` : `<div id="adminSlidePreview_${idx}" style="display:flex; align-items:center; justify-content:center; height:100%; min-height:140px; background:#1e1b18; color:#d4af37; font-size:0.86rem; font-weight:600;"><i class="fas fa-image" style="margin-right:8px;"></i> No banner image uploaded yet</div>`}
            </div>
          </div>

          <div style="margin-bottom:14px; padding:12px 14px; background:#f0fdfa; border:1.5px dashed #0f766e; border-radius:8px;">
            <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              <input type="file" id="slideFileInput_${idx}" accept="image/*" style="display:none;" onchange="window.AimanStore.handleSlideFileUpload(${idx}, event)">
              <button type="button" class="admin-btn" onclick="document.getElementById('slideFileInput_${idx}').click()" style="background:#0f766e; color:#fff; border:none; padding:8px 15px; border-radius:6px; font-size:0.82rem; font-weight:600; cursor:pointer;">
                <i class="fas fa-camera"></i> Upload Banner Image
              </button>
              <span id="slideFileName_${idx}" style="font-size:0.8rem; color:#334155; font-weight:500;">${desktop ? '✅ Image loaded (Upload new to replace)' : 'Select high-quality panoramic banner photo'}</span>
            </div>
          </div>

          <div class="admin-form-grid" style="gap:12px;">
            <div class="form-group" style="grid-column: span 2;">
              <label>Banner Title / Heading *</label>
              <input type="text" id="slideTitle_${idx}" value="${esc(title)}" required placeholder="e.g. Summer Collection Luxury Editorial" oninput="const h = document.getElementById('adminSlideHeaderTitle_${idx}'); if(h) h.textContent = this.value">
            </div>
            <div class="form-group">
              <label>Desktop Banner Image URL / Data</label>
              <input type="text" id="slideDesktop_${idx}" value="${esc(desktop)}" placeholder="Upload image above or paste URL" oninput="window.AimanStore.updateSlidePreview(${idx}, this.value)">
            </div>
            <div class="form-group">
              <label>Mobile Banner Image URL (Optional)</label>
              <input type="text" id="slideMobile_${idx}" value="${esc(mobile)}" placeholder="Optional mobile image URL">
            </div>
            <div class="form-group" style="grid-column: span 2;">
              <label>Click Destination Category</label>
              <select id="slideCategory_${idx}">${catOptions}</select>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function updateSlidePreview(idx, url) {
    const preview = document.getElementById(`adminSlidePreview_${idx}`);
    if (preview && url) {
      if (preview.tagName === 'IMG') preview.src = url;
      else preview.outerHTML = `<img id="adminSlidePreview_${idx}" src="${esc(url)}" alt="Slide ${idx + 1} Preview">`;
    }
  }

  function clearHeroSlideImage(idx) {
    const dInput = document.getElementById(`slideDesktop_${idx}`);
    const mInput = document.getElementById(`slideMobile_${idx}`);
    if (dInput) dInput.value = '';
    if (mInput) mInput.value = '';
    const prev = document.getElementById(`adminSlidePreview_${idx}`);
    if (prev) {
      prev.outerHTML = `<div id="adminSlidePreview_${idx}" style="display:flex; align-items:center; justify-content:center; height:100%; min-height:140px; background:#1e1b18; color:#d4af37; font-size:0.86rem; font-weight:600;"><i class="fas fa-image" style="margin-right:8px;"></i> Image cleared — click Save & Publish</div>`;
    }
  }

  function moveHeroSlide(idx, delta) {
    const bridge = B();
    if (!bridge) return;
    const slides = [...bridge.getActiveBannerSlides()];
    const target = idx + delta;
    if (target < 0 || target >= slides.length) return;
    const tmp = slides[idx];
    slides[idx] = slides[target];
    slides[target] = tmp;

    const { heroSettings } = bridge.getState();
    const nextHero = { ...(heroSettings || {}), bannerSlides: slides };
    bridge.setHeroSettings(nextHero);
    renderAdminHeroSlides();
    showToast('Slide order updated — click Save & Publish to sync live.');
  }

  async function handleSlideFileUpload(idx, e) {
    const bridge = B();
    const file = e.target.files && e.target.files[0];
    if (!file || !bridge) return;

    const nameLabel = document.getElementById(`slideFileName_${idx}`);
    if (nameLabel) nameLabel.innerHTML = '<i class="fas fa-spinner fa-spin" style="color:#0f766e;"></i> Optimizing & Saving to Atlas...';

    const dInput = document.getElementById(`slideDesktop_${idx}`);
    const mInput = document.getElementById(`slideMobile_${idx}`);

    try {
      const { dataUrl, sizeKb } = await bridge.compressImageWithInfo(file, 1280, 0.76, 220);
      const finalUrl = await bridge.uploadImageToServer(dataUrl, `slide_${idx}_${Date.now()}`);

      if (dInput) dInput.value = finalUrl;
      if (mInput) mInput.value = finalUrl;
      updateSlidePreview(idx, finalUrl);

      const slides = [...bridge.getActiveBannerSlides()];
      if (slides[idx]) {
        slides[idx].id = slides[idx].id || ('slide-' + (idx + 1));
        slides[idx].desktopImg = finalUrl;
        slides[idx].mobileImg = finalUrl;
        slides[idx].order = idx;

        const { heroSettings } = bridge.getState();
        const nextHero = { ...(heroSettings || {}), bannerSlides: slides };

        await apiJson('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'heroSettings', value: nextHero })
        });

        bridge.setHeroSettings(nextHero);
        bridge.renderHeroSlider();
        if (nameLabel) nameLabel.innerHTML = `<i class="fas fa-circle-check" style="color:#10b981;"></i> Atlas Synced (${sizeKb} KB)`;
        showToast(`Banner Slide ${idx + 1} uploaded & synced to MongoDB Atlas!`);
      }
    } catch (err) {
      if (nameLabel) nameLabel.innerHTML = `<i class="fas fa-circle-exclamation" style="color:#ef4444;"></i> Failed: ${esc(err.message)}`;
      showToast('Banner upload failed: ' + err.message, 'error');
    }
  }

  async function addNewHeroBanner() {
    const bridge = B();
    if (!bridge) return;
    const slides = [...bridge.getActiveBannerSlides()];
    slides.push({
      id: 'slide-' + Date.now(),
      title: 'New Bohra Couture Showcase',
      desktopImg: '',
      mobileImg: '',
      category: 'all',
      order: slides.length
    });

    const { heroSettings } = bridge.getState();
    const nextHero = { ...(heroSettings || {}), bannerSlides: slides };

    try {
      await apiJson('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'heroSettings', value: nextHero })
      });
      bridge.setHeroSettings(nextHero);
      renderAdminHeroSlides();
      bridge.renderHeroSlider();
      bridge.startHeroSlider();
      showToast('Naya banner slide add ho gaya!');
    } catch (err) {
      showToast('Add slide failed: ' + err.message, 'error');
    }
  }

  async function deleteHeroBanner(idx) {
    const bridge = B();
    if (!bridge) return;
    const slides = [...bridge.getActiveBannerSlides()];
    if (slides.length <= 1) {
      showToast('Kam se kam 1 banner slide website par zaroori hai.', 'warning');
      return;
    }

    const ok = await confirmDialog({
      title: 'Delete Hero Slide',
      message: `Slide ${idx + 1} ko delete karna chahte hain?`,
      okText: 'Delete Slide'
    });
    if (!ok) return;

    slides.splice(idx, 1);
    const { heroSettings } = bridge.getState();
    const nextHero = { ...(heroSettings || {}), bannerSlides: slides };

    try {
      await apiJson('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'heroSettings', value: nextHero })
      });
      bridge.setHeroSettings(nextHero);
      bridge.setSlideIndex(0);
      renderAdminHeroSlides();
      bridge.renderHeroSlider();
      bridge.startHeroSlider();
      showToast('Slide deleted & published live!');
    } catch (err) {
      showToast('Delete slide failed: ' + err.message, 'error');
    }
  }

  async function saveHeroBanners(e) {
    if (e) e.preventDefault();
    const bridge = B();
    if (!bridge) return;
    const btn = document.getElementById('btnSaveHeroBanners');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Publishing...'; }

    try {
      const currentSlides = bridge.getActiveBannerSlides();
      const newSlides = [];
      for (let i = 0; i < currentSlides.length; i++) {
        const title = (document.getElementById(`slideTitle_${i}`)?.value || '').trim() || `Slide ${i + 1}`;
        let desktopImg = (document.getElementById(`slideDesktop_${i}`)?.value || '').trim();
        let mobileImg = (document.getElementById(`slideMobile_${i}`)?.value || '').trim() || desktopImg;
        const category = document.getElementById(`slideCategory_${i}`)?.value || 'all';
        newSlides.push({
          id: currentSlides[i].id || ('slide-' + (i + 1)),
          title,
          desktopImg,
          mobileImg,
          category,
          order: i,
          updatedAt: new Date().toISOString()
        });
      }

      const { heroSettings } = bridge.getState();
      const nextHero = { ...(heroSettings || {}), bannerSlides: newSlides };

      await apiJson('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'heroSettings', value: nextHero })
      });

      bridge.setHeroSettings(nextHero);
      bridge.setSlideIndex(0);
      bridge.renderHeroSlider();
      bridge.startHeroSlider();
      renderAdminHeroSlides();
      showToast('Hero Banners published live across all devices!');
    } catch (err) {
      showToast('Hero save failed: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save &amp; Publish Hero Banners'; }
    }
  }

  async function resetHeroBannersToDefault() {
    const bridge = B();
    if (!bridge) return;
    const ok = await confirmDialog({
      title: 'Reset Hero Banners',
      message: 'Hero banners ko clean default atelier banner par reset karein?',
      okText: 'Reset Banners'
    });
    if (!ok) return;

    const { heroSettings, defaultBannerSlides } = bridge.getState();
    const nextHero = { ...(heroSettings || {}), bannerSlides: [...defaultBannerSlides] };

    try {
      await apiJson('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'heroSettings', value: nextHero })
      });
      bridge.setHeroSettings(nextHero);
      bridge.setSlideIndex(0);
      bridge.renderHeroSlider();
      bridge.startHeroSlider();
      renderAdminHeroSlides();
      showToast('Hero Banners reset to default.');
    } catch (err) {
      showToast('Reset failed: ' + err.message, 'error');
    }
  }

  async function saveAnnouncement(e) {
    if (e) e.preventDefault();
    const bridge = B();
    if (!bridge) return;
    const btn = document.getElementById('btnSaveAnnouncement');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...'; }

    try {
      const text = (document.getElementById('announcementTextInput')?.value || '').trim();
      const { heroSettings } = bridge.getState();
      const nextHero = { ...(heroSettings || {}), announcement: text };

      await apiJson('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'heroSettings', value: nextHero })
      });

      bridge.setHeroSettings(nextHero);
      bridge.applyHeroSettings();
      showToast('Top Red Announcement Bar updated live!');
    } catch (err) {
      showToast('Announcement save failed: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Update Red Marquee Bar'; }
    }
  }

  function renderAdminCategoryCards() {
    const bridge = B();
    const listEl = document.getElementById('adminCategoryCardsList');
    if (!bridge || !listEl) return;

    const { categoryCards, defaultCategoryCards } = bridge.getState();
    const cards = (categoryCards && categoryCards.length > 0) ? categoryCards : defaultCategoryCards;

    listEl.innerHTML = cards.map((c, idx) => `
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; display:flex; gap:12px; align-items:center;">
        <div id="catCardPreviewWrap_${idx}" style="width:74px; height:86px; flex-shrink:0; border-radius:8px; overflow:hidden; border:1px solid #cbd5e1; background:#1e1b18;">
          ${c.image ? `<img id="catCardPreview_${idx}" src="${esc(c.image)}" style="width:100%; height:100%; object-fit:cover;">`
            : `<div id="catCardPreview_${idx}" style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; color:#d4af37; font-size:1.5rem;">${c.name.split(' ')[0]}</div>`}
        </div>
        <div style="flex:1; min-width:0;">
          <span style="display:block; font-size:0.84rem; font-weight:700; color:#1e293b; margin-bottom:6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${esc(c.name)}
          </span>
          <div style="display:flex; gap:6px; align-items:center; margin-bottom:6px; flex-wrap:wrap;">
            <input type="file" id="catCardFileInput_${idx}" accept="image/*" style="display:none;" onchange="window.AimanStore.handleCategoryCardUpload(${idx}, event)">
            <button type="button" class="admin-btn" onclick="document.getElementById('catCardFileInput_${idx}').click()" style="background:#0f766e; color:#fff; padding:5px 10px; font-size:0.74rem; border:none; border-radius:5px; cursor:pointer; display:inline-flex; align-items:center; gap:4px;">
              <i class="fas fa-camera"></i> Upload
            </button>
            ${c.image ? `<button type="button" class="ad-icon-btn" onclick="window.AimanStore.clearCategoryCardImage(${idx})" title="Remove image"><i class="fas fa-eraser"></i></button>` : ''}
            <span id="catCardFileName_${idx}" style="font-size:0.7rem; color:#64748b; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:105px;">${c.image ? 'Photo set' : 'No file'}</span>
          </div>
          <input type="text" id="catCardImgInput_${idx}" value="${esc(c.image || '')}" placeholder="Upload photo or paste URL" style="width:100%; font-size:0.74rem; padding:5px 8px; border:1px solid #cbd5e1; border-radius:6px;" oninput="window.AimanStore.previewCategoryCard(${idx})">
        </div>
      </div>
    `).join('');
  }

  async function handleCategoryCardUpload(idx, e) {
    const bridge = B();
    const file = e.target.files && e.target.files[0];
    if (!file || !bridge) return;

    const nameLabel = document.getElementById(`catCardFileName_${idx}`);
    if (nameLabel) nameLabel.innerHTML = '<i class="fas fa-spinner fa-spin" style="color:#0f766e;"></i> Optimizing...';

    try {
      const { dataUrl, sizeKb } = await bridge.compressImageWithInfo(file, 520, 0.74, 85);
      const finalUrl = await bridge.uploadImageToServer(dataUrl, `cat_${idx}_${Date.now()}`);
      bridge.updateCategoryCardPreview(idx, finalUrl);

      const input = document.getElementById(`catCardImgInput_${idx}`);
      if (input) input.value = finalUrl;

      const { categoryCards, defaultCategoryCards } = bridge.getState();
      const cards = JSON.parse(JSON.stringify((categoryCards && categoryCards.length > 0) ? categoryCards : defaultCategoryCards));
      if (cards[idx]) {
        cards[idx].image = finalUrl;
        await apiJson('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'categoryCards', value: cards })
        });
        bridge.setCategoryCards(cards);
        bridge.renderCategoryCards();
        if (nameLabel) nameLabel.innerHTML = `<i class="fas fa-circle-check" style="color:#0f766e;"></i> Saved (${sizeKb} KB)`;
        showToast(`${cards[idx].name} picture synced to Atlas!`);
      }
    } catch (err) {
      if (nameLabel) nameLabel.textContent = 'Failed';
      showToast('Category image save failed: ' + err.message, 'error');
    }
  }

  function clearCategoryCardImage(idx) {
    const bridge = B();
    const input = document.getElementById(`catCardImgInput_${idx}`);
    if (input) input.value = '';
    if (bridge) bridge.updateCategoryCardPreview(idx, '');
  }

  function previewCategoryCard(idx) {
    const bridge = B();
    const input = document.getElementById(`catCardImgInput_${idx}`);
    if (input && bridge) bridge.updateCategoryCardPreview(idx, input.value.trim());
  }

  async function saveCategoryCards(e) {
    if (e) e.preventDefault();
    const bridge = B();
    if (!bridge) return;
    const btn = document.getElementById('btnSaveCategoryCards');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Publishing...'; }

    try {
      const { categoryCards, defaultCategoryCards } = bridge.getState();
      const currentCards = (categoryCards && categoryCards.length > 0) ? categoryCards : defaultCategoryCards;
      const updated = currentCards.map((c, idx) => {
        const val = (document.getElementById(`catCardImgInput_${idx}`)?.value || '').trim();
        return { ...c, image: val };
      });

      await apiJson('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'categoryCards', value: updated })
      });

      bridge.setCategoryCards(updated);
      bridge.renderCategoryCards();
      renderAdminCategoryCards();
      showToast('Shop By Category pictures published live!');
    } catch (err) {
      showToast('Category pictures save failed: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save &amp; Publish Category Pictures'; }
    }
  }

  async function resetCategoryCardsToDefault() {
    const bridge = B();
    if (!bridge) return;
    const ok = await confirmDialog({
      title: 'Reset Category Pictures',
      message: 'Shop By Category ki pictures ko default par reset karna chahte hain?',
      okText: 'Reset Pictures'
    });
    if (!ok) return;

    const { defaultCategoryCards } = bridge.getState();
    const clean = JSON.parse(JSON.stringify(defaultCategoryCards));
    try {
      await apiJson('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'categoryCards', value: clean })
      });
      bridge.setCategoryCards(clean);
      bridge.renderCategoryCards();
      renderAdminCategoryCards();
      showToast('Category pictures reset to default.');
    } catch (err) {
      showToast('Reset failed: ' + err.message, 'error');
    }
  }

  /* ==========================================================================
     10. ROUTE & MODAL KEYBOARD LISTENERS + PUBLIC ATTACHMENT
     ========================================================================== */
  function checkAdminRoute() {
    const path = (window.location.pathname || '').toLowerCase();
    const hash = (window.location.hash || '').toLowerCase();
    if (path === '/admin' || path === '/admin/' || hash === '#admin' || hash.startsWith('#admin-')) {
      const tabFromHash = hash.startsWith('#admin-') ? hash.replace('#admin-', '') : 'overview';
      openAdminSuite(tabFromHash);
    }
  }

  window.addEventListener('hashchange', checkAdminRoute);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const cModal = document.getElementById('adminConfirmModal');
      if (cModal && cModal.style.display === 'flex') return resolveAdminConfirm(false);
      const qModal = document.getElementById('adminQuickSaleModal');
      if (qModal && qModal.style.display === 'flex') return closeQuickSaleModal();
      const eModal = document.getElementById('adminEditSaleModal');
      if (eModal && eModal.style.display === 'flex') return closeEditSaleModal();
      const aModal = document.getElementById('adminAuthModal');
      if (aModal && aModal.style.display === 'flex') return closeAdminAuthModal();
    }
  });

  if (window.AimanStore) {
    Object.assign(window.AimanStore, {
      openAdminSuite,
      authenticateAdmin,
      submitAdminPasscode,
      closeAdminAuthModal,
      closeAdminSuite,
      lockAdminSuite,
      switchAdminTab,
      toggleAdminSidebar,
      syncCloudNow,
      resolveAdminConfirm,
      setOverviewChartMode,
      updateOverviewDashboard,
      updateSalesDashboard,
      renderSalesLedgerTable,
      onSaleProductChange,
      calcSaleProfitPreview,
      recordSale,
      inlineUpdateSaleStatus,
      openEditSaleModal,
      closeEditSaleModal,
      updateEditSalePreview,
      submitEditSaleModal,
      editSaleCost: openEditSaleModal,
      deleteSale,
      clearSalesHistory,
      exportSalesCSV,
      renderAdminProducts,
      updateProductFormMarginHint,
      updateStockStatus,
      handleProductImageUpload,
      handleGalleryImageUpload,
      previewGallerySlot,
      removeGallerySlot,
      saveProduct,
      editProduct,
      duplicateProduct,
      resetProductForm,
      deleteProduct,
      quickMarkSold,
      closeQuickSaleModal,
      updateQuickSalePreview,
      submitQuickSaleModal,
      renderExpensesTab,
      recordExpense,
      deleteExpense,
      renderOrdersTab,
      updateOrderStatus,
      deleteOrder,
      updateStitchingStatus,
      deleteStitching,
      deleteAdminReview,
      refreshAdminExtraTabs: () => {
        updateSidebarBadges();
        updateOverviewDashboard();
        renderExpensesTab();
        renderOrdersTab();
      },
      renderAdminHeroSlides,
      updateSlidePreview,
      clearHeroSlideImage,
      moveHeroSlide,
      handleSlideFileUpload,
      addNewHeroBanner,
      deleteHeroBanner,
      saveHeroBanners,
      resetHeroBannersToDefault,
      saveAnnouncement,
      renderAdminCategoryCards,
      handleCategoryCardUpload,
      clearCategoryCardImage,
      previewCategoryCard,
      saveCategoryCards,
      resetCategoryCardsToDefault
    });
  }

  checkAdminRoute();
})();
