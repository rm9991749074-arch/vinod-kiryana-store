const $ = (selector) => document.querySelector(selector);

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "कुछ गलत हो गया।");
  }

  return data;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function message(id, text) {
  $(id).textContent = text;
}

function showLogin() {
  $("#login").hidden = false;
  $("#dashboard").hidden = true;
}

function showDashboard() {
  $("#login").hidden = true;
  $("#dashboard").hidden = false;
}

// LOGIN
$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const form = event.currentTarget;

  const username = form.elements.username.value.trim();
  const password = form.elements.password.value;

  message("#loginMsg", "लॉगिन हो रहा है...");

  try {
    await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ username, password })
    });

    form.reset();
    message("#loginMsg", "");

    showDashboard();
    await loadProducts();

  } catch (error) {
    message("#loginMsg", error.message);
  }
});

// LOGOUT
$("#logout").addEventListener("click", async () => {
  try {
    await api("/api/admin/logout", {
      method: "POST",
      body: JSON.stringify({})
    });
  } catch (error) {
    console.error(error);
  }

  showLogin();
});

// CHECK LOGIN
async function checkLogin() {
  try {
    await api("/api/admin/me");

    showDashboard();
    await loadProducts();

  } catch (error) {
    showLogin();
  }
}

// TABS
document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", async () => {

    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.remove("active");
    });

    button.classList.add("active");

    const tab = button.dataset.tab;

    $("#productsTab").hidden = tab !== "products";
    $("#ordersTab").hidden = tab !== "orders";

    if (tab === "products") {
      await loadProducts();
    }

    if (tab === "orders") {
      await loadOrders();
    }
  });
});

// LOAD PRODUCTS
async function loadProducts() {
  try {
    const products = await api("/api/products");

    window.adminProducts = products;

    $("#productList").innerHTML = products.map(p => `
      <div class="order-card">

        <h3>${esc(p.name)}</h3>

        <p>कीमत: ₹${esc(p.price)} / ${esc(p.unit)}</p>

        <p>Category: ${esc(p.category)}</p>

        <p>स्टॉक: ${p.in_stock ? "उपलब्ध" : "खत्म"}</p>

        <button type="button"
          onclick="editProduct(${Number(p.id)})">
          Edit
        </button>

        <button type="button"
          class="secondary"
          onclick="deleteProduct(${Number(p.id)})">
          Delete
        </button>

      </div>
    `).join("");

  } catch (error) {
    $("#productList").textContent = error.message;
  }
}

// RESET PRODUCT FORM
function resetProductForm() {
  const form = $("#productForm");

  // Native reset method को सीधे चलाएँ
  HTMLFormElement.prototype.reset.call(form);

  form.elements.id.value = "";
  form.elements.in_stock.checked = true;

  message("#productMsg", "");
}

$("#reset").addEventListener("click", resetProductForm);

// SAVE PRODUCT
$("#productForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const form = event.currentTarget;
  const id = form.elements.id.value;

  const product = {
    name: form.elements.name.value.trim(),
    price: Number(form.elements.price.value),
    category: form.elements.category.value.trim(),
    unit: form.elements.unit.value.trim(),
    description: form.elements.description.value.trim(),
    image_url: form.elements.image_url.value.trim(),
    in_stock: form.elements.in_stock.checked
  };

  message("#productMsg", "सामान सेव हो रहा है...");

  try {
    await api(
      id
        ? `/api/admin/products/${id}`
        : "/api/admin/products",
      {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(product)
      }
    );

    resetProductForm();

    message("#productMsg", "सामान सफलतापूर्वक सेव हो गया।");

    await loadProducts();

  } catch (error) {
    message("#productMsg", error.message);
  }
});

// EDIT PRODUCT
window.editProduct = function(id) {

  const product = (window.adminProducts || []).find(
    p => Number(p.id) === Number(id)
  );

  if (!product) return;

  const form = $("#productForm");

  form.elements.id.value = product.id;
  form.elements.name.value = product.name || "";
  form.elements.price.value = product.price || "";
  form.elements.category.value = product.category || "";
  form.elements.unit.value = product.unit || "";
  form.elements.description.value = product.description || "";
  form.elements.image_url.value = product.image_url || "";
  form.elements.in_stock.checked = Boolean(product.in_stock);

  message("#productMsg", "बदलाव करके Save Product दबाएँ।");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
};

// DELETE PRODUCT
window.deleteProduct = async function(id) {

  if (!confirm("क्या आप यह सामान हटाना चाहते हैं?")) {
    return;
  }

  try {
    await api(`/api/admin/products/${id}`, {
      method: "DELETE"
    });

    await loadProducts();

  } catch (error) {
    alert(error.message);
  }
};

// LOAD ORDERS
async function loadOrders() {

  $("#ordersList").textContent = "ऑर्डर लोड हो रहे हैं...";

  try {
    const orders = await api("/api/admin/orders");

    if (!orders.length) {
      $("#ordersList").textContent = "अभी कोई ऑर्डर नहीं है।";
      return;
    }

    $("#ordersList").innerHTML = orders.map(o => `

      <div class="order-card">

        <h3>Order #${esc(o.id)}</h3>

        <p>नाम: ${esc(o.customer_name)}</p>

        <p>मोबाइल: ${esc(o.phone)}</p>

        <p>ऑर्डर: ${esc(o.fulfillment)}</p>

        <p>कुल कीमत: ₹${esc(o.total)}</p>

        <p>
          Payment:
          ${esc(o.payment_method || "Cash on Delivery")}
        </p>

        <p>
          पता:
          ${esc(o.address || "पता उपलब्ध नहीं है")}
        </p>

        <p>
          सामान:
          ${(o.items || []).map(item =>
            esc(item.name) + " × " + esc(item.quantity)
          ).join(", ")}
        </p>

        <label>
          ऑर्डर स्टेटस:

          <select onchange="updateOrderStatus(${Number(o.id)}, this.value)">

            ${["नया", "पुष्टि", "तैयार", "डिलीवर", "रद्द"].map(status => `
              <option
                value="${status}"
                ${o.status === status ? "selected" : ""}
              >
                ${status}
              </option>
            `).join("")}

          </select>

        </label>

      </div>

    `).join("");

  } catch (error) {
    $("#ordersList").textContent = error.message;
  }
}

// UPDATE ORDER STATUS
window.updateOrderStatus = async function(id, status) {

  try {
    await api(`/api/admin/orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    });

    alert("ऑर्डर स्टेटस अपडेट हो गया।");

  } catch (error) {
    alert(error.message);
    await loadOrders();
  }
};

// START ADMIN PANEL
checkLogin();
