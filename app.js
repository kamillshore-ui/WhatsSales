const STORAGE_KEY = "whatsSalesData";

const state = loadState();

const elements = {
  customerCount: document.querySelector("#customerCount"),
  orderCount: document.querySelector("#orderCount"),
  debtCount: document.querySelector("#debtCount"),
  customerList: document.querySelector("#customerList"),
  orderList: document.querySelector("#orderList"),
  customerSearch: document.querySelector("#customerSearch"),
  customerDialog: document.querySelector("#customerDialog"),
  orderDialog: document.querySelector("#orderDialog"),
  customerForm: document.querySelector("#customerForm"),
  orderForm: document.querySelector("#orderForm"),
  orderCustomer: document.querySelector("#orderCustomer")
};

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { customers: [], orders: [] };
  } catch {
    return { customers: [], orders: [] };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  render();
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}

function normalizedPhone(phone) {
  return phone.replace(/[^\d+]/g, "").replace("+", "").replace(/^00/, "");
}

function formatNumber(value) {
  return new Intl.NumberFormat("ar-IQ").format(Number(value) || 0);
}

function render() {
  const query = elements.customerSearch.value.trim().toLowerCase();
  const customers = state.customers.filter(customer =>
    customer.name.toLowerCase().includes(query) ||
    customer.phone.toLowerCase().includes(query)
  );

  elements.customerCount.textContent = state.customers.length;
  elements.orderCount.textContent = state.orders.length;
  elements.debtCount.textContent = formatNumber(
    state.orders.filter(order => order.status !== "مكتمل").reduce((sum, order) => sum + Number(order.amount), 0)
  );

  elements.customerList.innerHTML = customers.length ? customers.map(customer => `
    <article class="card">
      <div class="card-header">
        <strong>${escapeHtml(customer.name)}</strong>
        <span class="badge">${escapeHtml(customer.phone)}</span>
      </div>
      ${customer.notes ? `<p>${escapeHtml(customer.notes)}</p>` : ""}
      <div class="card-actions">
        <button class="whatsapp" data-whatsapp="${escapeHtml(customer.phone)}">واتساب</button>
        <button class="secondary" data-delete-customer="${customer.id}">حذف</button>
      </div>
    </article>
  `).join("") : '<div class="empty">لا يوجد عملاء بعد</div>';

  elements.orderList.innerHTML = state.orders.length ? state.orders.map(order => {
    const customer = state.customers.find(item => item.id === order.customerId);
    return `
      <article class="card">
        <div class="card-header">
          <strong>${escapeHtml(order.details)}</strong>
          <span class="badge">${escapeHtml(order.status)}</span>
        </div>
        <p>${customer ? escapeHtml(customer.name) : "عميل محذوف"} — ${formatNumber(order.amount)} د.ع</p>
        <div class="card-actions">
          ${customer ? `<button class="whatsapp" data-whatsapp="${escapeHtml(customer.phone)}">واتساب</button>` : ""}
          <button class="secondary" data-delete-order="${order.id}">حذف</button>
        </div>
      </article>
    `;
  }).join("") : '<div class="empty">لا توجد طلبات بعد</div>';

  elements.orderCustomer.innerHTML = state.customers.length
    ? state.customers.map(customer => `<option value="${customer.id}">${escapeHtml(customer.name)}</option>`).join("")
    : '<option value="">أضف عميلاً أولاً</option>';
}

function openDialog(dialog) {
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

document.querySelector("#addCustomerButton").addEventListener("click", () => openDialog(elements.customerDialog));
document.querySelector("#addOrderButton").addEventListener("click", () => {
  if (!state.customers.length) {
    openDialog(elements.customerDialog);
    return;
  }
  openDialog(elements.orderDialog);
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => document.querySelector(`#${button.dataset.close}`).close());
});

elements.customerSearch.addEventListener("input", render);

elements.customerForm.addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(elements.customerForm);
  state.customers.push({
    id: crypto.randomUUID(),
    name: data.get("name").trim(),
    phone: data.get("phone").trim(),
    notes: data.get("notes").trim()
  });
  elements.customerForm.reset();
  elements.customerDialog.close();
  saveState();
});

elements.orderForm.addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(elements.orderForm);
  state.orders.unshift({
    id: crypto.randomUUID(),
    customerId: data.get("customerId"),
    details: data.get("details").trim(),
    amount: Number(data.get("amount")),
    status: data.get("status")
  });
  elements.orderForm.reset();
  elements.orderDialog.close();
  saveState();
});

document.addEventListener("click", event => {
  const whatsappButton = event.target.closest("[data-whatsapp]");
  if (whatsappButton) {
    const phone = normalizedPhone(whatsappButton.dataset.whatsapp);
    window.open(`https://wa.me/${phone}`, "_blank", "noopener,noreferrer");
  }

  const deleteCustomer = event.target.closest("[data-delete-customer]");
  if (deleteCustomer && confirm("حذف هذا العميل؟")) {
    state.customers = state.customers.filter(customer => customer.id !== deleteCustomer.dataset.deleteCustomer);
    state.orders = state.orders.filter(order => order.customerId !== deleteCustomer.dataset.deleteCustomer);
    saveState();
  }

  const deleteOrder = event.target.closest("[data-delete-order]");
  if (deleteOrder && confirm("حذف هذا الطلب؟")) {
    state.orders = state.orders.filter(order => order.id !== deleteOrder.dataset.deleteOrder);
    saveState();
  }
});

window.addEventListener("online", () => {
  document.querySelector("#connectionStatus").textContent = "متصل";
});
window.addEventListener("offline", () => {
  document.querySelector("#connectionStatus").textContent = "متصل بلا إنترنت";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}

render();
