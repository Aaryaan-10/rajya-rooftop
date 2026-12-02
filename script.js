/* =====================================================
   RAJYA ROOFTOP: QR ORDERING SYSTEM
   Menu, cart and table-based ordering via Supabase
===================================================== */

"use strict";

/* ================= CONFIG ================= */

const CONFIG = Object.freeze({
  supabaseUrl: "https://oewbaotsejkduvbqgjgo.supabase.co",
  // Publishable key: safe in the browser ONLY if Row Level Security
  // is enabled on every table and the RPC functions validate their input.
  supabaseKey: "sb_publishable_FmZbkvNI5oyW0GlJtzmHTQ_WJqGqAfK",
  restaurantName: "Rajya Rooftop",
  currencyLabel: "Rs.",
  maxQuantity: 20,
  cartStorageKey: "rajyaRooftopCart",
  notificationMs: 3000,
  phonePattern: /^\+?[0-9\s-]{7,20}$/,
  uuidPattern: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  placeholderImage:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      "<svg xmlns='http://www.w3.org/2000/svg' width='600' height='400'>" +
      "<rect width='100%' height='100%' fill='#151515'/>" +
      "<text x='50%' y='50%' fill='#D6AD60' font-family='Georgia' font-size='28' " +
      "text-anchor='middle' dominant-baseline='middle'>Rajya Rooftop</text></svg>"
    )
});


/* ================= STATE ================= */

const state = {
  menu: [],
  cart: [],
  selectedCategory: "all",
  currentTable: null,
  orderSubmitting: false,
  cartOpen: false,
  checkoutDraft: { name: "", phone: "", notes: "" }
};

const qrToken = new URLSearchParams(window.location.search).get("token");

const els = {
  menuGrid: document.getElementById("menuGrid"),
  menuStatus: document.getElementById("menuStatus"),
  tableNotice: document.getElementById("tableNotice"),
  filterButtons: document.querySelectorAll(".filter-btn")
};


/* ================= SUPABASE CLIENT ================= */

const supabaseClient = window.supabase
  ? window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey)
  : null;


/* ================= UTILITIES ================= */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function formatPrice(value) {
  const amount = Number(value);
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${CONFIG.currencyLabel} ${safe.toLocaleString("en-IN")}`;
}

function setText(element, text) {
  if (element) element.textContent = text;
}

function findFood(id) {
  return state.menu.find(item => item.id === id);
}

function showMessage(message, type = "success") {
  let notification = document.getElementById("rajyaNotification");

  if (!notification) {
    notification = document.createElement("div");
    notification.id = "rajyaNotification";
    notification.className = "rajya-notification";
    notification.setAttribute("role", "status");
    notification.setAttribute("aria-live", "polite");
    document.body.appendChild(notification);
  }

  notification.textContent = message;
  notification.dataset.type = type;
  notification.classList.add("show");

  clearTimeout(notification.hideTimer);
  notification.hideTimer = setTimeout(() => {
    notification.classList.remove("show");
  }, CONFIG.notificationMs);
}


/* ================= CART STORAGE ================= */

function isValidCartItem(item) {
  return (
    item &&
    typeof item.id === "string" &&
    Number.isInteger(item.quantity) &&
    item.quantity > 0 &&
    item.quantity <= CONFIG.maxQuantity
  );
}

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG.cartStorageKey));
    state.cart = Array.isArray(saved) ? saved.filter(isValidCartItem) : [];
  } catch {
    state.cart = [];
  }
}

function saveCart() {
  try {
    localStorage.setItem(CONFIG.cartStorageKey, JSON.stringify(state.cart));
  } catch {
    // Storage can be blocked (private mode, full quota). The cart still
    // works for this visit, it just will not survive a page refresh.
  }
}

function getCartTotal() {
  return state.cart.reduce((total, item) => {
    const food = findFood(item.id);
    return total + (food ? food.price * item.quantity : 0);
  }, 0);
}

function getCartCount() {
  return state.cart.reduce((total, item) => total + item.quantity, 0);
}


/* ================= TABLE VERIFICATION ================= */

async function verifyTable() {
  state.currentTable = null;

  if (!qrToken) {
    setText(
      els.tableNotice,
      `Welcome to ${CONFIG.restaurantName}! Scan your table QR code to place an order.`
    );
    return;
  }

  if (!CONFIG.uuidPattern.test(qrToken)) {
    setText(els.tableNotice, "Invalid table QR code. Please scan the QR code on your table.");
    return;
  }

  if (!supabaseClient) {
    setText(els.tableNotice, "Unable to verify your table right now.");
    return;
  }

  try {
    const { data, error } = await supabaseClient.rpc("get_public_table", {
      p_qr_token: qrToken
    });

    if (error) throw error;

    const table = Array.isArray(data) ? data[0] : data;

    if (!table) {
      setText(els.tableNotice, "This table QR code is invalid or inactive.");
      return;
    }

    state.currentTable = table;
    setText(els.tableNotice, `You are ordering from ${table.table_code} (${table.section}).`);
  } catch (error) {
    console.error("Table verification error:", error);
    setText(els.tableNotice, "Unable to verify your table. Please refresh and try again.");
  }
}


/* ================= MENU LOADING ================= */

function normalizeCategory(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function mapMenuItem(row) {
  const categoryName = row.menu_categories?.name || "Other";

  return {
    id: row.id,
    name: row.name,
    description: row.description || "",
    price: Number(row.price) || 0,
    image: row.image_url || "",
    categoryName,
    category: normalizeCategory(categoryName)
  };
}

async function loadMenu() {
  setText(els.menuStatus, "Loading our menu...");

  if (!supabaseClient) {
    setText(els.menuStatus, "Unable to load the menu. Please check your connection and refresh.");
    return;
  }

  try {
    const { data, error } = await supabaseClient
      .from("menu_items")
      .select(`
        id,
        name,
        description,
        price,
        image_url,
        category_id,
        menu_categories ( name )
      `)
      .eq("available", true)
      .order("display_order", { ascending: true });

    if (error) throw error;

    state.menu = (data || []).map(mapMenuItem);

    // Drop cart items that are no longer on the menu
    state.cart = state.cart.filter(item => findFood(item.id));
    saveCart();

    setText(els.menuStatus, state.menu.length ? "" : "No menu items are available right now.");

    displayMenu();
    renderCart();
  } catch (error) {
    console.error("Menu loading error:", error);
    setText(els.menuStatus, "Unable to load the menu. Please try again later.");
  }
}


/* ================= MENU DISPLAY ================= */

function menuCardTemplate(item) {
  return `
    <article class="menu-card">

      <div class="menu-card-image">
        <img
          src="${escapeHTML(item.image || CONFIG.placeholderImage)}"
          alt="${escapeHTML(item.name)}"
          width="600"
          height="400"
          loading="lazy"
        >
      </div>

      <div class="menu-card-content">

        <h3>${escapeHTML(item.name)}</h3>

        <p>${escapeHTML(item.description)}</p>

        <div class="menu-card-bottom">

          <span class="menu-price">${formatPrice(item.price)}</span>

          <button
            type="button"
            class="add-cart-btn"
            data-action="add"
            data-id="${escapeHTML(item.id)}"
            aria-label="Add ${escapeHTML(item.name)} to cart"
          >
            + Add
          </button>

        </div>

      </div>

    </article>
  `;
}

function displayMenu() {
  if (!els.menuGrid) return;

  const items = state.selectedCategory === "all"
    ? state.menu
    : state.menu.filter(item => item.category === state.selectedCategory);

  els.menuGrid.innerHTML = items.length
    ? items.map(menuCardTemplate).join("")
    : "<p>No food items found in this category.</p>";
}


/* ================= CATEGORY FILTERS ================= */

els.filterButtons.forEach(button => {
  button.addEventListener("click", () => {
    els.filterButtons.forEach(btn => {
      btn.classList.remove("active");
      btn.setAttribute("aria-pressed", "false");
    });

    button.classList.add("active");
    button.setAttribute("aria-pressed", "true");

    state.selectedCategory = button.dataset.category || "all";
    displayMenu();
  });
});


/* ================= CART ACTIONS ================= */

function addToCart(id) {
  const food = findFood(id);
  if (!food) return;

  const existing = state.cart.find(item => item.id === id);

  if (existing) {
    if (existing.quantity >= CONFIG.maxQuantity) {
      showMessage(`Maximum quantity is ${CONFIG.maxQuantity} per item.`, "error");
      return;
    }
    existing.quantity += 1;
  } else {
    state.cart.push({ id: food.id, quantity: 1 });
  }

  saveCart();
  renderCart();
  showMessage(`${food.name} added to your cart.`);
}

function changeQuantity(id, amount) {
  const item = state.cart.find(entry => entry.id === id);
  if (!item || !Number.isInteger(amount)) return;

  const nextQuantity = item.quantity + amount;

  if (nextQuantity > CONFIG.maxQuantity) {
    showMessage(`Maximum quantity is ${CONFIG.maxQuantity} per item.`, "error");
    return;
  }

  if (nextQuantity <= 0) {
    state.cart = state.cart.filter(entry => entry.id !== id);
  } else {
    item.quantity = nextQuantity;
  }

  saveCart();
  renderCart();
}

function removeFromCart(id) {
  state.cart = state.cart.filter(item => item.id !== id);
  saveCart();
  renderCart();
  showMessage("Item removed from cart.");
}

function toggleCart(forceOpen) {
  state.cartOpen = typeof forceOpen === "boolean" ? forceOpen : !state.cartOpen;

  const panel = document.getElementById("cartPanel");
  const toggle = document.getElementById("cartToggle");

  if (panel) panel.classList.toggle("open", state.cartOpen);
  if (toggle) toggle.setAttribute("aria-expanded", String(state.cartOpen));
}


/* ================= CART INTERFACE ================= */

const cartContainer = document.createElement("div");
cartContainer.id = "rajyaCart";
document.body.appendChild(cartContainer);

function cartItemTemplate(item) {
  const food = findFood(item.id);
  if (!food) return "";

  const name = escapeHTML(food.name);
  const id = escapeHTML(item.id);

  return `
    <div class="cart-item">

      <div>
        <strong>${name}</strong>
        <p>${formatPrice(food.price)} each</p>
      </div>

      <div class="quantity-control">
        <button type="button" data-action="quantity" data-id="${id}" data-amount="-1"
                aria-label="Decrease quantity of ${name}">−</button>
        <span aria-live="polite">${item.quantity}</span>
        <button type="button" data-action="quantity" data-id="${id}" data-amount="1"
                aria-label="Increase quantity of ${name}">+</button>
      </div>

      <button type="button" class="remove-item" data-action="remove" data-id="${id}"
              aria-label="Remove ${name} from cart">
        Remove
      </button>

    </div>
  `;
}

function checkoutFormTemplate() {
  const { name, phone, notes } = state.checkoutDraft;

  return `
    <form id="checkoutForm" novalidate>

      <input type="text" id="customerName" name="name" placeholder="Your name"
             maxlength="100" autocomplete="name" required
             value="${escapeHTML(name)}">

      <input type="tel" id="customerPhone" name="phone" placeholder="Phone number"
             maxlength="20" autocomplete="tel" inputmode="tel" required
             value="${escapeHTML(phone)}">

      <textarea id="specialInstructions" name="notes"
                placeholder="Special instructions (optional)"
                maxlength="500">${escapeHTML(notes)}</textarea>

      <button type="submit" class="checkout-button" id="placeOrderButton">
        Place Order
      </button>

    </form>
  `;
}

function renderCart() {
  const total = getCartTotal();

  cartContainer.innerHTML = `
    <div class="rajya-cart-button" id="cartToggle" role="button" tabindex="0"
         aria-label="Open shopping cart" aria-controls="cartPanel"
         aria-expanded="${state.cartOpen}">
      <span aria-hidden="true">🛒</span>
      <span>Cart (${getCartCount()})</span>
      <strong>${formatPrice(total)}</strong>
    </div>

    <div class="rajya-cart-panel${state.cartOpen ? " open" : ""}" id="cartPanel"
         role="region" aria-label="Your order">

      <div class="cart-header">
        <h2>Your Order</h2>
        <button type="button" data-action="close" aria-label="Close cart">✕</button>
      </div>

      <div class="cart-items">
        ${state.cart.length
          ? state.cart.map(cartItemTemplate).join("")
          : "<p class='empty-cart'>Your cart is empty.</p>"}
      </div>

      <div class="cart-footer">
        <h3>Total: ${formatPrice(total)}</h3>
        ${state.cart.length ? checkoutFormTemplate() : ""}
      </div>

    </div>
  `;
}


/* ================= EVENT DELEGATION ================= */

if (els.menuGrid) {
  els.menuGrid.addEventListener("click", event => {
    const button = event.target.closest('[data-action="add"]');
    if (button) addToCart(button.dataset.id);
  });

  // Replace any menu image that fails to load (no inline handlers needed)
  els.menuGrid.addEventListener("error", event => {
    const image = event.target;
    if (image.tagName === "IMG" && image.src !== CONFIG.placeholderImage) {
      image.src = CONFIG.placeholderImage;
    }
  }, true);
}

cartContainer.addEventListener("click", event => {
  const actionButton = event.target.closest("[data-action]");

  if (actionButton) {
    const { action, id, amount } = actionButton.dataset;

    if (action === "quantity") changeQuantity(id, Number(amount));
    if (action === "remove") removeFromCart(id);
    if (action === "close") toggleCart(false);
    return;
  }

  if (event.target.closest("#cartToggle")) toggleCart();
});

cartContainer.addEventListener("keydown", event => {
  if (event.target.id === "cartToggle" && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    toggleCart();
  }
});

// Keep what the customer has typed, so adding or removing items never erases it
cartContainer.addEventListener("input", event => {
  const field = event.target;
  if (field.closest("#checkoutForm") && field.name in state.checkoutDraft) {
    state.checkoutDraft[field.name] = field.value;
  }
});

cartContainer.addEventListener("submit", event => {
  if (event.target.id === "checkoutForm") checkout(event);
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && state.cartOpen) toggleCart(false);
});


/* ================= CHECKOUT ================= */

function setSubmitButton(isSubmitting) {
  const button = document.getElementById("placeOrderButton");
  if (!button) return;

  button.disabled = isSubmitting;
  button.textContent = isSubmitting ? "Submitting Order..." : "Place Order";
}

function getOrderErrorMessage(error) {
  // P0001 is a deliberate message raised inside the database function
  // (for example "item unavailable"), so it is safe to show to the customer.
  if (error?.code === "P0001" && error.message) return error.message;
  return "Unable to place your order. Please try again.";
}

async function checkout(event) {
  event.preventDefault();

  if (state.orderSubmitting) return;

  if (!supabaseClient || !state.currentTable || !qrToken) {
    showMessage("Please scan the QR code on your table to place an order.", "error");
    return;
  }

  if (!state.cart.length) {
    showMessage("Your cart is empty.", "error");
    return;
  }

  const customerName = state.checkoutDraft.name.trim();
  const customerPhone = state.checkoutDraft.phone.trim();
  const specialInstructions = state.checkoutDraft.notes.trim();

  if (!customerName) {
    showMessage("Please enter your name.", "error");
    return;
  }

  if (!CONFIG.phonePattern.test(customerPhone)) {
    showMessage("Please enter a valid phone number.", "error");
    return;
  }

  if (!state.cart.every(isValidCartItem)) {
    showMessage("Please check your item quantities.", "error");
    return;
  }

  state.orderSubmitting = true;
  setSubmitButton(true);

  try {
    const { data, error } = await supabaseClient.rpc("place_public_order", {
      p_qr_token: qrToken,
      p_items: state.cart.map(item => ({
        menu_item_id: item.id,
        quantity: item.quantity
      })),
      p_customer_name: customerName,
      p_customer_phone: customerPhone,
      p_special_instructions: specialInstructions || null
    });

    if (error) throw error;
    if (!data || !data.success) throw new Error("Order could not be confirmed.");

    state.cart = [];
    state.checkoutDraft = { name: "", phone: "", notes: "" };
    saveCart();
    renderCart();

    showOrderConfirmation(data);
  } catch (error) {
    console.error("Order submission failed:", error);
    showMessage(getOrderErrorMessage(error), "error");
    setSubmitButton(false);
  } finally {
    state.orderSubmitting = false;
  }
}


/* ================= ORDER CONFIRMATION ================= */

function showOrderConfirmation(order) {
  const confirmation = document.createElement("div");
  confirmation.className = "rajya-order-confirmation";
  confirmation.setAttribute("role", "dialog");
  confirmation.setAttribute("aria-modal", "true");
  confirmation.setAttribute("aria-labelledby", "confirmationTitle");

  confirmation.innerHTML = `
    <div class="confirmation-content">

      <div class="confirmation-icon" aria-hidden="true">✓</div>

      <h2 id="confirmationTitle">Order Received!</h2>

      <p>Your order has been successfully submitted.</p>

      <div class="confirmation-details">
        <p>Order Number: <strong>#${escapeHTML(order.order_number)}</strong></p>
        <p>Table: <strong>${escapeHTML(order.table_code)}</strong></p>
        <p>Total: <strong>${formatPrice(order.total)}</strong></p>
      </div>

      <p class="confirmation-note">Your order has been sent to the restaurant.</p>

      <button type="button" id="closeConfirmation">Continue Browsing</button>

    </div>
  `;

  document.body.appendChild(confirmation);

  const closeButton = confirmation.querySelector("#closeConfirmation");

  function closeConfirmation() {
    confirmation.remove();
    document.removeEventListener("keydown", onKeydown);
    toggleCart(false);
  }

  function onKeydown(event) {
    if (event.key === "Escape") closeConfirmation();
  }

  closeButton.addEventListener("click", closeConfirmation);
  document.addEventListener("keydown", onKeydown);
  closeButton.focus();
}


/* ================= INITIALIZATION ================= */

async function init() {
  loadCart();
  renderCart();

  await verifyTable();
  await loadMenu();
}

init();
