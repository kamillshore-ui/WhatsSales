const STORAGE_KEY = "talabak-orders-v2";

const defaultState = {
  orders: [],
  customers: [],
  settings: { storeName: "طلبك", facebookUrl: "", currency: "د.ع" }
};

let state = loadState();
let activeFilter = "all";

const $ = selector => document.querySelector(selector);

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? {
      orders: Array.isArray(saved.orders) ? saved.orders : [],
      customers: Array.isArray(saved.customers) ? saved.customers : [],
      settings: { ...defaultState.settings, ...(saved.settings || {}) }
    } : structuredClone(defaultState);
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  render();
}

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(value) {
  const node = document.createElement("div");
  node.textContent = value == null ? "" : String(value);
  return node.innerHTML;
}

function normalizePhone(phone) {
  const digits = String(phone).replace(/[^\d+]/g, "");
  return digits.replace("+", "").replace(/^00/, "");
}

function money(amount) {
  const currency = state.settings.currency || "د.ع";
  const number = new Intl.NumberFormat("ar-IQ", { maximumFractionDigits: 0 }).format(Number(amount) || 0);
  return `${number} ${currency}`;
}

function statusClass(status) {
  return `status-${String(status).replaceAll(" ", "-")}`;
}

function todayText() {
  return new Intl.DateTimeFormat("ar-IQ", { weekday: "long", day: "numeric", month: "short" }).format(new Date());
}

function openDialog(dialog) {
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function closeDialog(dialog) {
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}

function showView(viewName) {
  document.querySelectorAll(".view").forEach(view => view.classList.remove("active"));
  $(`#${viewName}View`).classList.add("active");
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.view === viewName));
  closeDrawer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openDrawer() {
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  $("#drawerBackdrop").classList.add("open");
}

function closeDrawer() {
  $("#drawer").classList.remove("open");
  $("#drawer").setAttribute("aria-hidden", "true");
  $("#drawerBackdrop").classList.remove("open");
}

function upsertCustomer(name, phone, notes = "") {
  const cleanPhone = String(phone).trim();
  let customer = state.customers.find(item => item.phone === cleanPhone);
  if (!customer) {
    customer = { id: uid(), name: String(name).trim(), phone: cleanPhone, notes: String(notes).trim() };
    state.customers.push(customer);
  } else {
    customer.name = String(name).trim();
  }
  return customer;
}

function renderOrders(container, orders, emptyText = "لا توجد طلبات") {
  if (!orders.length) {
    container.innerHTML = `<div class="empty">${escapeHtml(emptyText)}</div>`;
    return;
  }

  container.innerHTML = orders.map(order => `
    <article class="order-card">
      <div class="card-top">
        <div>
          <div class="order-name">${escapeHtml(order.customerName)}</div>
          <div class="order-ref">طلب #${escapeHtml(order.number)}${order.reference ? ` · ${escapeHtml(order.reference)}` : ""}</div>
        </div>
        <span class="status-badge ${statusClass(order.status)}">${escapeHtml(order.status)}</span>
      </div>
      ${order.details ? `<p class="order-details">${escapeHtml(order.details)}</p>` : ""}
      <div class="order-meta">
        <span class="order-amount">${money(order.amount)}</span>
        <span class="priority">${order.priority === "عاجل" ? "⚠ عاجل" : order.priority === "مهم" ? "● مهم" : "عادي"}${order.dueDate ? ` · ${escapeHtml(order.dueDate)}` : ""}</span>
      </div>
      <div class="card-actions">
        <button class="whatsapp" data-whatsapp="${escapeHtml(order.customerPhone)}" data-order="${escapeHtml(order.details)}">واتساب</button>
        <button class="facebook" data-facebook>فيسبوك</button>
        <button class="edit" data-edit-order="${order.id}">تعديل</button>
        <button class="delete" data-delete-order="${order.id}">حذف</button>
      </div>
    </article>
  `).join("");
}

function render() {
  const completed = state.orders.filter(order => order.status === "مكتمل");
  const pending = state.orders.filter(order => order.status !== "مكتمل" && order.status !== "ملغي");
  const total = state.orders.filter(order => order.status !== "ملغي").reduce((sum, order) => sum + Number(order.amount), 0);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthly = state.orders
    .filter(order => order.status === "مكتمل" && String(order.createdAt).startsWith(currentMonth))
    .reduce((sum, order) => sum + Number(order.amount), 0);

  $("#completedCount").textContent = completed.length;
  $("#pendingCount").textContent = pending.length;
  $("#totalSales").textContent = money(total);
  $("#monthlySales").textContent = money(monthly);
  $("#orderCount").textContent = state.orders.length;
  $("#customerCount").textContent = state.customers.length;

  const recent = [...state.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  renderOrders($("#recentOrders"), recent, "أضف أول طلب للبدء");

  const query = $("#orderSearch").value.trim().toLowerCase();
  let filtered = state.orders.filter(order => {
    if (activeFilter !== "all" && order.status !== activeFilter) return false;
    if (!query) return true;
    const haystack = `${order.number} ${order.customerName} ${order.customerPhone} ${order.details}`.toLowerCase();
    return haystack.includes(query);
  });
  filtered = [...filtered].sort((a, b) => {
    const priorityRank = { عاجل: 0, مهم: 1, عادي: 2 };
    return (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2) ||
      b.createdAt.localeCompare(a.createdAt);
  });
  renderOrders($("#ordersList"), filtered, "لا توجد طلبات مطابقة");

  const customerQuery = $("#customerSearch").value.trim().toLowerCase();
  const customers = state.customers.filter(customer =>
    `${customer.name} ${customer.phone}`.toLowerCase().includes(customerQuery)
  );
  $("#customersList").innerHTML = customers.length ? customers.map(customer => `
    <article class="customer-card">
      <div class="avatar">${escapeHtml(customer.name.trim().charAt(0) || "ع")}</div>
      <div>
        <strong>${escapeHtml(customer.name)}</strong>
        <small>${escapeHtml(customer.phone)}</small>
      </div>
      <div class="customer-actions">
        <button class="whatsapp" data-whatsapp="${escapeHtml(customer.phone)}" aria-label="واتساب">◉</button>
        <button class="facebook" data-facebook aria-label="فيسبوك">f</button>
      </div>
    </article>
  `).join("") : '<div class="empty">لا يوجد عملاء بعد</div>';

  $("#storeName").value = state.settings.storeName || "";
  $("#facebookUrl").value = state.settings.facebookUrl || "";
  $("#currencyName").value = state.settings.currency || "د.ع";
  document.title = `${state.settings.storeName || "طلبك"} - إدارة الطلبات`;
}

function openOrderDialog(order = null) {
  const form = $("#orderForm");
  form.reset();
  $("#orderDialogTitle").textContent = order ? "تعديل الطلب" : "طلب جديد";
  if (order) {
    for (const field of ["id", "customerName", "customerPhone", "details", "amount", "status", "priority", "dueDate", "reference"]) {
      if (form.elements[field]) form.elements[field].value = order[field] ?? "";
    }
  } else {
    form.elements.status.value = "جديد";
    form.elements.priority.value = "عادي";
  }
  openDialog($("#orderDialog"));
}

function openCustomerDialog(customer = null) {
  const form = $("#customerForm");
  form.reset();
  if (customer) {
    form.elements.id.value = customer.id;
    form.elements.name.value = customer.name;
    form.elements.phone.value = customer.phone;
    form.elements.notes.value = customer.notes || "";
  }
  openDialog($("#customerDialog"));
}

$("#menuButton").addEventListener("click", openDrawer);
$("#closeDrawer").addEventListener("click", closeDrawer);
$("#drawerBackdrop").addEventListener("click", closeDrawer);

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => showView(button.dataset.view));
});
document.querySelectorAll("[data-view-link]").forEach(button => {
  button.addEventListener("click", () => showView(button.dataset.viewLink));
});

$("#searchToggle").addEventListener("click", () => {
  showView("orders");
  $("#orderSearch").focus();
});

$("#fab").addEventListener("click", () => {
  const activeView = document.querySelector(".view.active");
  if (activeView.id === "customersView") openCustomerDialog();
  else openOrderDialog();
});

$("#filterButton").addEventListener("click", () => {
  $("#filterRow").scrollIntoView({ behavior: "smooth", block: "nearest" });
});

document.querySelectorAll(".filter-chip").forEach(button => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter-chip").forEach(chip => chip.classList.toggle("active", chip === button));
    render();
  });
});

$("#orderSearch").addEventListener("input", render);
$("#customerSearch").addEventListener("input", render);

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => closeDialog($(`#${button.dataset.close}`)));
});

$("#orderForm").addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const id = data.get("id");
  const customerName = data.get("customerName").trim();
  const customerPhone = data.get("customerPhone").trim();
  upsertCustomer(customerName, customerPhone);

  if (id) {
    const order = state.orders.find(item => item.id === id);
    if (order) Object.assign(order, {
      customerName,
      customerPhone,
      details: data.get("details").trim(),
      amount: Number(data.get("amount")),
      status: data.get("status"),
      priority: data.get("priority"),
      dueDate: data.get("dueDate"),
      reference: data.get("reference").trim()
    });
  } else {
    const number = String(state.orders.length + 1).padStart(4, "0");
    state.orders.unshift({
      id: uid(),
      number,
      customerName,
      customerPhone,
      details: data.get("details").trim(),
      amount: Number(data.get("amount")),
      status: data.get("status"),
      priority: data.get("priority"),
      dueDate: data.get("dueDate"),
      reference: data.get("reference").trim(),
      createdAt: new Date().toISOString()
    });
  }
  closeDialog($("#orderDialog"));
  saveState();
});

$("#customerForm").addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const id = data.get("id");
  if (id) {
    const customer = state.customers.find(item => item.id === id);
    if (customer) {
      customer.name = data.get("name").trim();
      customer.phone = data.get("phone").trim();
      customer.notes = data.get("notes").trim();
    }
  } else {
    upsertCustomer(data.get("name"), data.get("phone"), data.get("notes"));
  }
  closeDialog($("#customerDialog"));
  saveState();
});

document.addEventListener("click", event => {
  const whatsapp = event.target.closest("[data-whatsapp]");
  if (whatsapp) {
    const phone = normalizePhone(whatsapp.dataset.whatsapp);
    const message = whatsapp.dataset.order ? `مرحباً، بخصوص طلبك: ${whatsapp.dataset.order}` : "مرحباً";
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }

  const facebook = event.target.closest("[data-facebook]");
  if (facebook) {
    const url = state.settings.facebookUrl?.trim();
    if (url) window.open(url, "_blank", "noopener,noreferrer");
    else {
      showView("settings");
      setTimeout(() => $("#facebookUrl").focus(), 180);
    }
  }

  const editOrder = event.target.closest("[data-edit-order]");
  if (editOrder) {
    const order = state.orders.find(item => item.id === editOrder.dataset.editOrder);
    if (order) openOrderDialog(order);
  }

  const deleteOrder = event.target.closest("[data-delete-order]");
  if (deleteOrder && confirm("هل تريد حذف هذا الطلب؟")) {
    state.orders = state.orders.filter(item => item.id !== deleteOrder.dataset.deleteOrder);
    saveState();
  }
});

$("#saveSettings").addEventListener("click", () => {
  state.settings.storeName = $("#storeName").value.trim() || "طلبك";
  state.settings.facebookUrl = $("#facebookUrl").value.trim();
  state.settings.currency = $("#currencyName").value;
  saveState();
  alert("تم حفظ الإعدادات");
});

$("#resetData").addEventListener("click", () => {
  if (confirm("سيتم حذف جميع الطلبات والعملاء نهائياً. هل أنت متأكد؟")) {
    state = structuredClone(defaultState);
    saveState();
  }
});

$("#todayLabel").textContent = todayText();
$("#storeName").value = state.settings.storeName || "";
$("#facebookUrl").value = state.settings.facebookUrl || "";
$("#currencyName").value = state.settings.currency || "د.ع";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

render();
