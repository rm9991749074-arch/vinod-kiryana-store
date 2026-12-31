
const $ = (selector) => document.querySelector(selector);

let products = [];
let cart = [];
let searchText = "";
let selectedCategory = "सभी";

const STORE_WHATSAPP = "919034866104";

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function money(value) {
  return "₹" + Number(value || 0).toFixed(2);
}

function getTotal() {
  return cart.reduce(
    (sum, item) => sum + Number(item.price) * item.quantity,
    0
  );
}

function getDeliveryCharge() {
  const fulfillment = $("#fulfillment")?.value || "Home Delivery";

  if (fulfillment !== "Home Delivery") return 0;

  return getTotal() < 100 ? 29 : 0;
}

function getGrandTotal() {
  return getTotal() + getDeliveryCharge();
}

async function loadProducts() {
  try {
    $("#products").innerHTML = "सामान लोड हो रहा है...";

    const response = await fetch("/api/products");

    if (!response.ok) throw new Error("Products लोड नहीं हुए");

    products = await response.json();
    renderStore();

  } catch (error) {
    $("#products").innerHTML = `
      <p>सामान लोड नहीं हो पाया।</p>
      <button onclick="loadProducts()">दोबारा कोशिश करें</button>
    `;
  }
}

function renderStore() {
  const main = $("main");

  const categories = [
    "सभी",
    ...new Set(products.map(p => p.category || "अन्य"))
  ];

  if (!categories.includes(selectedCategory)) {
    selectedCategory = "सभी";
  }

  const filtered = products.filter(p => {
    const matchesSearch =
      (p.name + " " + (p.description || ""))
        .toLowerCase()
        .includes(searchText.toLowerCase());

    const matchesCategory =
      selectedCategory === "सभी" ||
      (p.category || "अन्य") === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const totalItems = cart.reduce(
    (sum, item) => sum + item.quantity, 0
  );

  main.innerHTML = `
    <section class="store-tools">
      <h2>🛒 हमारे प्रोडक्ट</h2>

      <input
        id="searchBox"
        type="search"
        placeholder="🔍 सामान खोजें..."
        value="${safe(searchText)}"
      >

      <select id="categoryBox">
        ${categories.map(category => `
          <option value="${safe(category)}"
            ${category === selectedCategory ? "selected" : ""}>
            ${safe(category)}
          </option>
        `).join("")}
      </select>
    </section>

    <div class="category-chips" id="categoryChips">
      ${categories.map(category => `
        <button
          type="button"
          class="category-chip ${category === selectedCategory ? "active" : ""}"
          data-category="${safe(category)}">
          ${safe(category)}
        </button>
      `).join("")}
    </div>

    <section id="products">
      ${filtered.length ? filtered.map(p => `
        <article class="product">
          ${p.image_url ? `
            <img
              src="${safe(p.image_url)}"
              alt="${safe(p.name)}"
              onerror="this.style.display='none'"
            >
          ` : ""}

          <h3>${safe(p.name)}</h3>
          <p>${safe(p.description || "")}</p>
          <p>${safe(p.category || "अन्य")}</p>

          <p class="price">
            ${money(p.price)} / ${safe(p.unit || "पीस")}
          </p>

          ${p.in_stock ? `
            <button data-add="${p.id}">ADD +</button>
          ` : `<p>अभी उपलब्ध नहीं है</p>`}
        </article>
      `).join("") : "<p>कोई सामान नहीं मिला।</p>"}
    </section>

    <section class="cart-section" id="cartSection">
      <h2>🛒 आपका कार्ट</h2>
      ${renderCart()}
    </section>

    <section class="checkout-section">
      <h2>ऑर्डर की जानकारी</h2>

      <form id="checkoutForm">
        <label>आपका नाम</label>
        <input name="name" required maxlength="120"
          placeholder="अपना नाम लिखें">

        <label>मोबाइल नंबर</label>
        <input name="phone" type="tel" required
          pattern="[0-9]{10}" maxlength="10"
          placeholder="10 अंकों का मोबाइल नंबर">

        <label>ऑर्डर कैसे चाहिए?</label>
        <select name="fulfillment" id="fulfillment" required>
          <option value="Home Delivery">Home Delivery</option>
          <option value="Store Pickup">Store Pickup</option>
        </select>

        <div id="addressBox">
          <label>पूरा पता</label>
          <textarea name="address" id="customerAddress"
            placeholder="मकान नंबर, गली, कॉलोनी आदि"></textarea>
        </div>

        <label>Payment का तरीका चुनें</label>
        <select name="payment_method" required>
          <option value="Cash on Delivery">Cash on Delivery</option>
          <option value="Store पर Cash Payment">Store पर Cash Payment</option>
        </select>

        <div id="checkoutTotals">
          <p>सामान की कीमत: ${money(getTotal())}</p>
          <p>डिलीवरी चार्ज: ${money(getDeliveryCharge())}</p>
          <h3>कुल राशि: ${money(getGrandTotal())}</h3>
        </div>

        <button type="submit" id="orderButton">
          ऑर्डर करें
        </button>

        <p id="orderMessage"></p>
      </form>
    </section>

    <div class="sticky-cart" id="stickyCart">
      <div>
        <strong>🛒 ${totalItems} सामान</strong>
        <span>${money(getGrandTotal())}</span>
      </div>
      <button type="button" id="stickyCartButton">
        कार्ट देखें
      </button>
    </div>
  `;

  attachEvents();
}

function renderCart() {
  if (!cart.length) {
    return `
      <p>आपका कार्ट खाली है। पहले सामान जोड़ें।</p>
      <div id="cartTotals">
        <p>सामान की कीमत: ₹0.00</p>
        <p>डिलीवरी चार्ज: ₹0.00</p>
        <h3>कुल राशि: ₹0.00</h3>
      </div>
    `;
  }

  return `
    ${cart.map(item => `
      <div class="cart-item">
        <strong>${safe(item.name)}</strong>
        <p>${money(item.price)} × ${item.quantity}</p>
        <button data-minus="${item.id}">−</button>
        <strong>${item.quantity}</strong>
        <button data-plus="${item.id}">+</button>
        <button data-remove="${item.id}">हटाएँ</button>
        <p>कुल: ${money(item.price * item.quantity)}</p>
      </div>
    `).join("")}

    <div id="cartTotals">
      <p>सामान की कीमत: ${money(getTotal())}</p>
      <p>डिलीवरी चार्ज: ${money(getDeliveryCharge())}</p>
      <h3>कुल राशि: ${money(getGrandTotal())}</h3>
    </div>
  `;
}

function updateDeliverySummary() {
  const totals = $("#cartTotals");

  if (totals) {
    totals.innerHTML = `
      <p>सामान की कीमत: ${money(getTotal())}</p>
      <p>डिलीवरी चार्ज: ${money(getDeliveryCharge())}</p>
      <h3>कुल राशि: ${money(getGrandTotal())}</h3>
    `;
  }

  const checkoutTotals = $("#checkoutTotals");

  if (checkoutTotals) {
    checkoutTotals.innerHTML = `
      <p>सामान की कीमत: ${money(getTotal())}</p>
      <p>डिलीवरी चार्ज: ${money(getDeliveryCharge())}</p>
      <h3>कुल राशि: ${money(getGrandTotal())}</h3>
    `;
  }

  const stickyTotal = document.querySelector("#stickyCart span");

  if (stickyTotal) {
    stickyTotal.textContent = money(getGrandTotal());
  }
}

function attachEvents() {
  $("#searchBox").addEventListener("input", event => {
    searchText = event.target.value;
    const position = event.target.selectionStart;

    renderStore();

    $("#searchBox").focus();
    $("#searchBox").setSelectionRange(position, position);
  });

  $("#categoryBox").addEventListener("change", event => {
    selectedCategory = event.target.value;
    renderStore();
  });

  $("#categoryChips").addEventListener("click", event => {
    const button = event.target.closest("[data-category]");
    if (!button) return;

    selectedCategory = button.dataset.category;
    renderStore();
  });

  $("#products").addEventListener("click", event => {
    const button = event.target.closest("[data-add]");
    if (!button) return;

    const id = Number(button.dataset.add);
    const product = products.find(p => Number(p.id) === id);

    if (!product || !product.in_stock) return;

    const existing = cart.find(item => Number(item.id) === id);

    if (existing) {
      if (existing.quantity >= 99) {
        alert("एक सामान की अधिकतम मात्रा 99 है।");
        return;
      }
      existing.quantity++;
    } else {
      cart.push({
        id: product.id,
        name: product.name,
        price: Number(product.price),
        quantity: 1
      });
    }

    renderStore();
  });

  $("#cartSection").addEventListener("click", event => {
    const plus = event.target.closest("[data-plus]");
    const minus = event.target.closest("[data-minus]");
    const remove = event.target.closest("[data-remove]");

    if (plus) {
      const item = cart.find(
        x => Number(x.id) === Number(plus.dataset.plus)
      );
      if (item && item.quantity < 99) item.quantity++;
    }

    if (minus) {
      const item = cart.find(
        x => Number(x.id) === Number(minus.dataset.minus)
      );

      if (item) {
        item.quantity--;
        if (item.quantity <= 0) {
          cart = cart.filter(x => Number(x.id) !== Number(item.id));
        }
      }
    }

    if (remove) {
      cart = cart.filter(
        x => Number(x.id) !== Number(remove.dataset.remove)
      );
    }

    renderStore();
  });

  $("#stickyCartButton").addEventListener("click", () => {
    $("#cartSection").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });

  $("#fulfillment").addEventListener("change", () => {
    updateAddressVisibility();
    updateDeliverySummary();
  });

  $("#checkoutForm").addEventListener("submit", submitOrder);

  updateAddressVisibility();
  updateDeliverySummary();
}

function updateAddressVisibility() {
  const delivery = $("#fulfillment").value === "Home Delivery";

  $("#addressBox").style.display = delivery ? "block" : "none";
  $("#customerAddress").required = delivery;
}

async function submitOrder(event) {
  event.preventDefault();

  if (!cart.length) {
    alert("पहले कार्ट में सामान डालें।");
    return;
  }

  const form = event.target;
  const button = $("#orderButton");
  const message = $("#orderMessage");

  const name = form.elements.name.value.trim();
  const phone = form.elements.phone.value.trim();
  const fulfillment = form.elements.fulfillment.value;
  const address = form.elements.address.value.trim();
  const payment_method = form.elements.payment_method.value;

  if (!/^[0-9]{10}$/.test(phone)) {
    message.textContent = "सही 10 अंकों का मोबाइल नंबर लिखें।";
    return;
  }

  if (fulfillment === "Home Delivery" && !address) {
    message.textContent = "कृपया डिलीवरी का पता लिखें।";
    return;
  }

  const orderItems = cart.map(item => ({
    id: item.id,
    quantity: item.quantity
  }));

  button.disabled = true;
  button.textContent = "ऑर्डर सेव हो रहा है...";
  message.textContent = "";

  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        phone,
        fulfillment,
        address,
        items: orderItems,
        payment_method
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "ऑर्डर सेव नहीं हुआ।");
    }

    const orderMessage = [
      "नमस्ते VINOD KIRYANA STORE!",
      `मेरा ऑर्डर नंबर: ${result.orderId}`,
      `नाम: ${name}`,
      `मोबाइल: ${phone}`,
      `ऑर्डर: ${fulfillment}`,
      `Payment: ${payment_method}`,
      fulfillment === "Home Delivery" ? `पता: ${address}` : "",
      "सामान:",
      ...cart.map(item =>
        `${item.name} × ${item.quantity} = ${money(item.price * item.quantity)}`
      ),
      `सामान की कीमत: ${money(result.subtotal)}`,
      `डिलीवरी चार्ज: ${money(result.deliveryCharge)}`,
      `कुल राशि: ${money(result.total)}`
    ].filter(Boolean).join("\n");

    cart = [];
    renderStore();

    $("#orderMessage").innerHTML = `
      <strong>ऑर्डर सफलतापूर्वक सेव हो गया!</strong>
      <p>ऑर्डर नंबर: ${safe(result.orderId)}</p>
      <p>सामान की कीमत: ${money(result.subtotal)}</p>
      <p>डिलीवरी चार्ज: ${money(result.deliveryCharge)}</p>
      <p>कुल राशि: ${money(result.total)}</p>
      <p>Payment: ${safe(payment_method)}</p>
      <a
        href="https://wa.me/${STORE_WHATSAPP}?text=${encodeURIComponent(orderMessage)}"
        target="_blank"
        rel="noopener noreferrer">
        WhatsApp पर ऑर्डर भेजें
      </a>
    `;

  } catch (error) {
    message.textContent = error.message;
    button.disabled = false;
    button.textContent = "दोबारा ऑर्डर करें";
  }
}

loadProducts();
