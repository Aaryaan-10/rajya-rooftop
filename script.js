/* =====================================================
   RAJYA ROOFTOP
   PROFESSIONAL QR ORDERING SYSTEM
   FINAL SUPABASE INTEGRATION
===================================================== */


/* ================= SUPABASE CONFIG ================= */

const SUPABASE_URL = "https://oewbaotsejkduvbqgjgo.supabase.co";

const SUPABASE_KEY = "sb_publishable_FmZbkvNI5oyW0GlJtzmHTQ_WJqGqAfK";

if (!window.supabase) {
  throw new Error("Supabase library not loaded. Check the CDN script in index.html.");
}

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);


/* ================= RESTAURANT CONFIG ================= */

const RESTAURANT = {
  name: "Rajya Rooftop",
  currency: "NPR"
};


/* ================= APPLICATION STATE ================= */

let menu = [];
let cart = [];
let selectedCategory = "all";
let currentTable = null;
let orderSubmitting = false;

const params = new URLSearchParams(window.location.search);
const qrToken = params.get("token");

const menuGrid = document.getElementById("menuGrid");
const menuStatus = document.getElementById("menuStatus");
const tableNotice = document.getElementById("tableNotice");

const CART_STORAGE = "rajyaRooftopCart";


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
  return "Rs. " + Number(value).toLocaleString("en-IN");
}


function showMessage(message, type = "success") {
  let notification = document.getElementById("rajyaNotification");

  if (!notification) {
    notification = document.createElement("div");
    notification.id = "rajyaNotification";
    notification.className = "rajya-notification";
    document.body.appendChild(notification);
  }

  notification.textContent = message;
  notification.dataset.type = type;
  notification.classList.add("show");

  clearTimeout(notification.timer);

  notification.timer = setTimeout(() => {
    notification.classList.remove("show");
  }, 3000);
}


/* ================= CART STORAGE ================= */

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_STORAGE));
    cart = Array.isArray(saved) ? saved : [];
  } catch {
    cart = [];
  }

  cart = cart
    .filter(item =>
      item &&
      typeof item.id === "string" &&
      Number.isInteger(item.quantity) &&
      item.quantity > 0 &&
      item.quantity <= 20
    );
}


function saveCart() {
  localStorage.setItem(CART_STORAGE, JSON.stringify(cart));
}


function getCartTotal() {
  return cart.reduce((total, item) => {
    const food = menu.find(product => product.id === item.id);

    return total + (
      food ? Number(food.price) * item.quantity : 0
    );
  }, 0);
}


function getCartCount() {
  return cart.reduce(
    (total, item) => total + item.quantity,
    0
  );
}


/* ================= TABLE IDENTIFICATION ================= */

async function verifyTable() {
  currentTable = null;

  if (!qrToken) {
    if (tableNotice) {
      tableNotice.textContent =
        "Welcome to Rajya Rooftop! Scan your table QR code to place an order.";
    }
    return;
  }

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(qrToken)) {
    if (tableNotice) {
      tableNotice.textContent =
        "Invalid table QR code. Please scan the correct QR.";
    }
    return;
  }

  try {
    const { data, error } = await supabaseClient.rpc(
      "get_public_table",
      {
        p_qr_token: qrToken
      }
    );

    if (error) throw error;

    const table = Array.isArray(data) ? data[0] : data;

    if (!table) {
      if (tableNotice) {
        tableNotice.textContent =
          "This table QR code is invalid or inactive.";
      }
      return;
    }

    currentTable = table;

    if (tableNotice) {
      tableNotice.textContent =
        `You are ordering from ${table.table_code} (${table.section}).`;
    }

  } catch (error) {
    console.error("Table verification error:", error);

    if (tableNotice) {
      tableNotice.textContent =
        "Unable to verify your table. Please try again.";
    }
  }
}


/* ================= LOAD MENU FROM SUPABASE ================= */

async function loadMenu() {
  if (menuStatus) {
    menuStatus.textContent = "Loading our menu...";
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
        menu_categories (
          name
        )
      `)
      .eq("available", true)
      .order("display_order", { ascending: true });

    if (error) throw error;

    menu = (data || []).map(item => {
      const categoryName =
        item.menu_categories?.name || "Other";

      return {
        id: item.id,
        name: item.name,
        description: item.description || "",
        price: Number(item.price),
        image: item.image_url || "",
        categoryName,
        category: categoryName
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
      };
    });

    cart = cart.filter(cartItem =>
      menu.some(food => food.id === cartItem.id)
    );

    saveCart();

    if (menuStatus) {
      menuStatus.textContent = menu.length
        ? ""
        : "No menu items available right now.";
    }

    displayMenu();
    renderCart();

  } catch (error) {
    console.error("Menu loading error:", error);

    if (menuStatus) {
      menuStatus.textContent =
        "Unable to load the menu. Please try again later.";
    }
  }
}


/* ================= DISPLAY MENU ================= */

function displayMenu() {
  if (!menuGrid) return;

  const filteredMenu = selectedCategory === "all"
    ? menu
    : menu.filter(item =>
        item.category === selectedCategory
      );

  if (!filteredMenu.length) {
    menuGrid.innerHTML =
      "<p>No food items found in this category.</p>";
    return;
  }

  menuGrid.innerHTML = filteredMenu.map(item => `
    <article class="menu-card">

      <div class="menu-card-image">
        <img
          src="${escapeHTML(item.image || "https://placehold.co/600x400/151515/D6AD60?text=Rajya+Rooftop")}"
          alt="${escapeHTML(item.name)}"
          loading="lazy"
          onerror="this.onerror=null;this.src='https://placehold.co/600x400/151515/D6AD60?text=Rajya+Rooftop'"
        >
      </div>

      <div class="menu-card-content">

        <h3>${escapeHTML(item.name)}</h3>

        <p>${escapeHTML(item.description)}</p>

        <div class="menu-card-bottom">

          <span class="menu-price">
            ${formatPrice(item.price)}
          </span>

          <button
            type="button"
            class="add-cart-btn"
            data-action="add"
            data-id="${escapeHTML(item.id)}"
          >
            + Add
          </button>

        </div>

      </div>

    </article>
  `).join("");
}


/* ================= CATEGORY FILTERS ================= */

document.querySelectorAll(".filter-btn").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn")
      .forEach(btn => btn.classList.remove("active"));

    button.classList.add("active");

    selectedCategory = button.dataset.category || "all";

    displayMenu();
  });
});


/* ================= ADD TO CART ================= */

function addToCart(id) {
  const food = menu.find(item => item.id === id);

  if (!food) return;

  const existing = cart.find(item => item.id === id);

  if (existing) {
    if (existing.quantity >= 20) {
      showMessage("Maximum quantity is 20 per item.", "error");
      return;
    }

    existing.quantity++;
  } else {
    cart.push({
      id: food.id,
      quantity: 1
    });
  }

  saveCart();
  renderCart();

  showMessage(food.name + " added to your cart.");
}


/* ================= QUANTITY CONTROL ================= */

function changeQuantity(id, amount) {
  const item = cart.find(food => food.id === id);

  if (!item) return;

  const nextQuantity = item.quantity + amount;

  if (nextQuantity > 20) {
    showMessage("Maximum quantity is 20 per item.", "error");
    return;
  }

  item.quantity = nextQuantity;

  if (item.quantity <= 0) {
    cart = cart.filter(food => food.id !== id);
  }

  saveCart();
  renderCart();
}


/* ================= REMOVE ITEM ================= */

function removeFromCart(id) {
  cart = cart.filter(item => item.id !== id);

  saveCart();
  renderCart();

  showMessage("Item removed from cart.");
}


/* ================= CART INTERFACE ================= */

const cartContainer = document.createElement("div");

cartContainer.id = "rajyaCart";

document.body.appendChild(cartContainer);


function renderCart() {
  const totalItems = getCartCount();
  const total = getCartTotal();

  cartContainer.innerHTML = `
    <div
      class="rajya-cart-button"
      id="cartToggle"
      role="button"
      tabindex="0"
      aria-label="Open shopping cart"
    >
      <span>🛒</span>
      <span>Cart (${totalItems})</span>
      <strong>${formatPrice(total)}</strong>
    </div>

    <div class="rajya-cart-panel" id="cartPanel">

      <div class="cart-header">
        <h2>Your Order</h2>
        <button type="button" data-action="close">✕</button>
      </div>

      <div class="cart-items">
        ${
          cart.length === 0
            ? "<p class='empty-cart'>Your cart is empty.</p>"
            : cart.map(item => {
                const food = menu.find(
                  product => product.id === item.id
                );

                if (!food) return "";

                return `
                  <div class="cart-item">

                    <div>
                      <strong>${escapeHTML(food.name)}</strong>
                      <p>${formatPrice(food.price)} each</p>
                    </div>

                    <div class="quantity-control">

                      <button
                        type="button"
                        data-action="quantity"
                        data-id="${escapeHTML(item.id)}"
                        data-amount="-1"
                      >−</button>

                      <span>${item.quantity}</span>

                      <button
                        type="button"
                        data-action="quantity"
                        data-id="${escapeHTML(item.id)}"
                        data-amount="1"
                      >+</button>

                    </div>

                    <button
                      type="button"
                      class="remove-item"
                      data-action="remove"
                      data-id="${escapeHTML(item.id)}"
                    >
                      Remove
                    </button>

                  </div>
                `;
              }).join("")
        }
      </div>

      <div class="cart-footer">

        <h3>Total: ${formatPrice(total)}</h3>

        ${
          cart.length
            ? `
              <form id="checkoutForm">

                <input
                  type="text"
                  id="customerName"
                  placeholder="Your name"
                  maxlength="100"
                  required
                >

                <input
                  type="tel"
                  id="customerPhone"
                  placeholder="Phone number"
                  maxlength="20"
                  required
                >

                <textarea
                  id="specialInstructions"
                  placeholder="Special instructions (optional)"
                  maxlength="500"
                ></textarea>

                <button
                  type="submit"
                  class="checkout-button"
                  id="placeOrderButton"
                >
                  Place Order
                </button>

              </form>
            `
            : ""
        }

      </div>

    </div>
  `;
}


/* ================= MENU ADD BUTTON EVENT ================= */

// FIX: Menu buttons are inside menuGrid, not cartContainer.

if (menuGrid) {
  menuGrid.addEventListener("click", event => {
    const button = event.target.closest('[data-action="add"]');

    if (!button || !menuGrid.contains(button)) return;

    addToCart(button.dataset.id);
  });
}


/* ================= CART EVENTS ================= */

cartContainer.addEventListener("click", event => {
  const actionButton = event.target.closest("[data-action]");

  if (actionButton && cartContainer.contains(actionButton)) {
    const action = actionButton.dataset.action;
    const id = actionButton.dataset.id;

    if (action === "quantity") {
      changeQuantity(id, Number(actionButton.dataset.amount));
    }

    if (action === "remove") {
      removeFromCart(id);
    }

    if (action === "close") {
      toggleCart(false);
    }

    return;
  }

  if (event.target.closest("#cartToggle")) {
    toggleCart();
  }
});


cartContainer.addEventListener("keydown", event => {
  if (
    event.target.id === "cartToggle" &&
    (event.key === "Enter" || event.key === " ")
  ) {
    event.preventDefault();
    toggleCart();
  }
});


function toggleCart(forceOpen) {
  const panel = document.getElementById("cartPanel");

  if (!panel) return;

  if (typeof forceOpen === "boolean") {
    panel.classList.toggle("open", forceOpen);
  } else {
    panel.classList.toggle("open");
  }
}


/* ================= CHECKOUT ================= */

async function checkout(event) {
  event.preventDefault();

  if (orderSubmitting) return;

  if (!currentTable || !qrToken) {
    showMessage(
      "Please scan a valid restaurant table QR code.",
      "error"
    );
    return;
  }

  if (!cart.length) {
    showMessage("Your cart is empty.", "error");
    return;
  }

  const customerName =
    document.getElementById("customerName").value.trim();

  const customerPhone =
    document.getElementById("customerPhone").value.trim();

  const specialInstructions =
    document.getElementById("specialInstructions").value.trim();

  if (!customerName || !customerPhone) {
    showMessage(
      "Please enter your name and phone number.",
      "error"
    );
    return;
  }

  if (cart.some(item =>
    !Number.isInteger(item.quantity) ||
    item.quantity < 1 ||
    item.quantity > 20
  )) {
    showMessage("Please check your item quantities.", "error");
    return;
  }

  const button = document.getElementById("placeOrderButton");

  orderSubmitting = true;

  if (button) {
    button.disabled = true;
    button.textContent = "Submitting Order...";
  }

  const orderItems = cart.map(item => ({
    menu_item_id: item.id,
    quantity: item.quantity
  }));

  try {
    const { data, error } = await supabaseClient.rpc(
      "place_public_order",
      {
        p_qr_token: qrToken,
        p_items: orderItems,
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_special_instructions: specialInstructions || null
      }
    );

    if (error) throw error;

    if (!data || !data.success) {
      throw new Error("Order could not be confirmed.");
    }

    cart = [];

    saveCart();
    renderCart();

    showOrderConfirmation(data);

  } catch (error) {
    console.error("Order submission failed:", error);

    showMessage(
      error.message || "Unable to place order. Please try again.",
      "error"
    );

    const currentButton =
      document.getElementById("placeOrderButton");

    if (currentButton) {
      currentButton.disabled = false;
      currentButton.textContent = "Place Order";
    }

  } finally {
    orderSubmitting = false;
  }
}


/* ================= CHECKOUT FORM EVENT ================= */

cartContainer.addEventListener("submit", event => {
  if (event.target.id === "checkoutForm") {
    checkout(event);
  }
});


/* ================= ORDER CONFIRMATION ================= */

function showOrderConfirmation(order) {
  const confirmation = document.createElement("div");

  confirmation.className = "rajya-order-confirmation";

  confirmation.innerHTML = `
    <div class="confirmation-content">

      <div class="confirmation-icon">✓</div>

      <h2>Order Received!</h2>

      <p>Your order has been successfully submitted.</p>

      <div class="confirmation-details">

        <p>
          Order Number:
          <strong>#${escapeHTML(order.order_number)}</strong>
        </p>

        <p>
          Table:
          <strong>${escapeHTML(order.table_code)}</strong>
        </p>

        <p>
          Total:
          <strong>${formatPrice(order.total)}</strong>
        </p>

      </div>

      <p class="confirmation-note">
        Your order has been sent to the restaurant.
      </p>

      <button type="button" id="closeConfirmation">
        Continue Browsing
      </button>

    </div>
  `;

  document.body.appendChild(confirmation);

  confirmation.querySelector("#closeConfirmation")
    .addEventListener("click", () => {
      confirmation.remove();
      toggleCart(false);
    });
}


/* ================= INITIALIZATION ================= */

async function initializeRajya() {
  loadCart();

  renderCart();

  await verifyTable();

  await loadMenu();

  console.log(
    `${RESTAURANT.name} QR Ordering System initialized.`
  );
}


initializeRajya();
