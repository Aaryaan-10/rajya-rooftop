
/* =====================================================
   RAJYA ROOFTOP
   CUSTOMER MENU & ORDERING SYSTEM
===================================================== */

/* ================= CONFIGURATION ================= */

const RESTAURANT = {
  name: "Rajya Rooftop",
  phone: "9779703739039",
  currency: "NPR"
};

/* ================= SAMPLE MENU ================= */

const menu = [
  {
    id: 1,
    name: "Veg Mo:Mo",
    category: "momo",
    price: 120,
    description: "Fresh steamed vegetable dumplings.",
    image: "https://images.unsplash.com/photo-1563245372-f21724e3856d?w=700"
  },
  {
    id: 2,
    name: "Chicken Mo:Mo",
    category: "momo",
    price: 160,
    description: "Delicious chicken dumplings.",
    image: "https://images.unsplash.com/photo-1625220194771-7ebdea0b70b9?w=700"
  },
  {
    id: 3,
    name: "Veg Chowmein",
    category: "noodles",
    price: 130,
    description: "Stir-fried noodles with vegetables.",
    image: "https://images.unsplash.com/photo-1585032226651-759b368d7246?w=700"
  },
  {
    id: 4,
    name: "Chicken Chowmein",
    category: "noodles",
    price: 180,
    description: "Chicken noodles with special seasoning.",
    image: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=700"
  },
  {
    id: 5,
    name: "French Fries",
    category: "snacks",
    price: 150,
    description: "Crispy golden potato fries.",
    image: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=700"
  },
  {
    id: 6,
    name: "Chicken Chilli",
    category: "snacks",
    price: 280,
    description: "Spicy chicken tossed with vegetables.",
    image: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=700"
  },
  {
    id: 7,
    name: "Veg Fried Rice",
    category: "rice",
    price: 160,
    description: "Freshly prepared vegetable fried rice.",
    image: "https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=700"
  },
  {
    id: 8,
    name: "Chicken Fried Rice",
    category: "rice",
    price: 220,
    description: "Fried rice with delicious chicken.",
    image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=700"
  },
  {
    id: 9,
    name: "Fresh Lemonade",
    category: "drinks",
    price: 100,
    description: "Refreshing fresh lemon drink.",
    image: "https://images.unsplash.com/photo-1513558161293-cdaf765edfd4?w=700"
  },
  {
    id: 10,
    name: "Cold Coffee",
    category: "drinks",
    price: 150,
    description: "Chilled creamy coffee.",
    image: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=700"
  },
  {
    id: 11,
    name: "Sweet Lassi",
    category: "drinks",
    price: 120,
    description: "Traditional refreshing yogurt drink.",
    image: "https://images.unsplash.com/photo-1553909489-cd47e0ef937f?w=700"
  }
];

/* ================= TABLE IDENTIFICATION ================= */

// Example:
// /?table=OUT-01
// /?table=IN-01

const params = new URLSearchParams(window.location.search);

const tableNumber = params.get("table");

const tableNotice = document.getElementById("tableNotice");

if (tableNotice) {
  if (tableNumber) {
    tableNotice.textContent =
      `Welcome! You are ordering from Table ${tableNumber}.`;
  } else {
    tableNotice.textContent =
      "Welcome to Rajya Rooftop! Browse our delicious menu.";
  }
}

/* ================= CART STORAGE ================= */

let cart = [];

try {
  cart = JSON.parse(localStorage.getItem("rajyaCart")) || [];
  if (!Array.isArray(cart)) cart = [];
} catch {
  cart = [];
}

function saveCart() {
  localStorage.setItem("rajyaCart", JSON.stringify(cart));
}

/* ================= MENU DISPLAY ================= */

const menuGrid = document.getElementById("menuGrid");

function displayMenu(category = "all") {

  if (!menuGrid) return;

  const filteredMenu = category === "all"
    ? menu
    : menu.filter(item => item.category === category);

  menuGrid.innerHTML = filteredMenu.map(item => `
    <article class="menu-card">

      <div class="menu-card-image">
        <img
          src="${item.image}"
          alt="${item.name}"
          loading="lazy"
          onerror="this.src='https://placehold.co/600x400/151515/D6AD60?text=Rajya+Rooftop'"
        >
      </div>

      <div class="menu-card-content">

        <h3>${item.name}</h3>

        <p>${item.description}</p>

        <div class="menu-card-bottom">

          <span class="menu-price">
            Rs. ${item.price}
          </span>

          <button
            class="add-cart-btn"
            onclick="addToCart(${item.id})"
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

    displayMenu(button.dataset.category);

  });

});

/* ================= ADD TO CART ================= */

function addToCart(id) {

  const item = menu.find(food => food.id === id);

  if (!item) return;

  const existing = cart.find(food => food.id === id);

  if (existing) {
    existing.quantity++;
  } else {
    cart.push({
      id: item.id,
      name: item.name,
      price: item.price,
      quantity: 1
    });
  }

  saveCart();
  renderCart();

  showMessage(`${item.name} added to cart`);

}

/* ================= CHANGE QUANTITY ================= */

function changeQuantity(id, amount) {

  const item = cart.find(food => food.id === id);

  if (!item) return;

  item.quantity += amount;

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

}

/* ================= CART TOTAL ================= */

function getCartTotal() {

  return cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

}

/* ================= CART INTERFACE ================= */

// The cart is created dynamically.

const cartContainer = document.createElement("div");

cartContainer.id = "rajyaCart";

document.body.appendChild(cartContainer);

function renderCart() {

  const totalItems = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const total = getCartTotal();

  cartContainer.innerHTML = `

    <div class="rajya-cart-button" onclick="toggleCart()">

      <span>🛒</span>

      <span>Cart (${totalItems})</span>

      <strong>Rs. ${total}</strong>

    </div>

    <div class="rajya-cart-panel" id="cartPanel">

      <div class="cart-header">

        <h2>Your Order</h2>

        <button onclick="toggleCart()">✕</button>

      </div>

      <div class="cart-items">

        ${
          cart.length === 0
            ? "<p class='empty-cart'>Your cart is empty.</p>"
            : cart.map(item => `

              <div class="cart-item">

                <div>
                  <strong>${item.name}</strong>
                  <p>Rs. ${item.price} each</p>
                </div>

                <div class="quantity-control">

                  <button onclick="changeQuantity(${item.id},-1)">−</button>

                  <span>${item.quantity}</span>

                  <button onclick="changeQuantity(${item.id},1)">+</button>

                </div>

                <button
                  class="remove-item"
                  onclick="removeFromCart(${item.id})"
                >
                  Remove
                </button>

              </div>

            `).join("")
        }

      </div>

      <div class="cart-footer">

        <h3>Total: Rs. ${total}</h3>

        <button
          class="checkout-button"
          onclick="checkout()"
          ${cart.length === 0 ? "disabled" : ""}
        >
          Order on WhatsApp
        </button>

      </div>

    </div>

  `;

}

/* ================= CART TOGGLE ================= */

function toggleCart() {

  const panel = document.getElementById("cartPanel");

  if (panel) {
    panel.classList.toggle("open");
  }

}

/* ================= MESSAGE ================= */

function showMessage(message) {

  const notification = document.createElement("div");

  notification.className = "rajya-notification";

  notification.textContent = message;

  document.body.appendChild(notification);

  setTimeout(() => {
    notification.remove();
  }, 2500);

}

/* ================= CHECKOUT ================= */

function checkout() {

  if (cart.length === 0) {
    showMessage("Your cart is empty.");
    return;
  }

  let message = `Hello ${RESTAURANT.name}!\n\n`;

  message += `NEW ORDER\n`;
  message += `Table: ${tableNumber || "Not specified"}\n\n`;

  cart.forEach(item => {

    message += `${item.name}\n`;
    message += `Quantity: ${item.quantity}\n`;
    message += `Subtotal: Rs. ${item.price * item.quantity}\n\n`;

  });

  message += `TOTAL: Rs. ${getCartTotal()}\n\n`;

  message += "Please confirm my order.";

  const whatsappURL =
    `https://wa.me/${RESTAURANT.phone}?text=${encodeURIComponent(message)}`;

  window.open(whatsappURL, "_blank", "noopener,noreferrer");

}

/* ================= INITIALIZE ================= */

displayMenu();

renderCart();

console.log("Rajya Rooftop customer menu initialized.");
