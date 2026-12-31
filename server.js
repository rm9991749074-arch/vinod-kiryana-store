
const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const required = [
  "DATABASE_URL",
  "JWT_SECRET",
  "ADMIN_USERNAME",
  "ADMIN_PASSWORD"
];

for (const key of required) {
  if (!process.env[key]) {
    console.error("Missing required environment variable: " + key);
    process.exit(1);
  }
}

if (process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must be at least 32 characters.");
  process.exit(1);
}

if (process.env.ADMIN_PASSWORD.length < 12) {
  console.error("ADMIN_PASSWORD must be at least 12 characters.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: false }
    : false
});

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      description VARCHAR(300) DEFAULT '',
      category VARCHAR(80) DEFAULT 'अन्य',
      price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
      unit VARCHAR(40) DEFAULT 'पीस',
      image_url TEXT DEFAULT '',
      in_stock BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS orders (
      id BIGSERIAL PRIMARY KEY,
      customer_name VARCHAR(120) NOT NULL,
      phone VARCHAR(20) NOT NULL,
      fulfillment VARCHAR(30) NOT NULL,
      address TEXT DEFAULT '',
      items JSONB NOT NULL,
      total NUMERIC(10,2) NOT NULL,
      status VARCHAR(30) DEFAULT 'नया',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(40)
    DEFAULT 'Cash on Delivery';

    ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS delivery_charge NUMERIC(10,2)
    DEFAULT 0;
  `);
}

function auth(req, res, next) {
  const token = req.cookies.admin_token;

  if (!token) {
    return res.status(401).json({
      error: "लॉगिन आवश्यक है।"
    });
  }

  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({
      error: "लॉगिन समाप्त हो गया। दोबारा लॉगिन करें।"
    });
  }
}

const clean = v => String(v ?? "").trim();

app.get("/api/health", (req, res) =>
  res.json({
    ok: true,
    store: "VINOD KIRYANA STORE"
  })
);

// PRODUCTS
app.get("/api/products", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT id,name,description,category,price,unit,image_url,in_stock FROM products ORDER BY id DESC"
    );

    res.json(rows);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: "सामान लोड नहीं हो पाया।"
    });
  }
});

// CREATE ORDER
app.post("/api/orders", async (req, res) => {
  try {
    const {
      name,
      phone,
      fulfillment,
      address,
      items
    } = req.body || {};

    const payment_method =
      req.body?.payment_method || "Cash on Delivery";

    if (
      !clean(name) ||
      clean(name).length > 120 ||
      !/^[0-9]{10}$/.test(clean(phone)) ||
      !["Home Delivery", "Store Pickup"].includes(fulfillment) ||
      !["Cash on Delivery", "Store पर Cash Payment"].includes(payment_method) ||
      !Array.isArray(items) ||
      !items.length ||
      items.length > 50
    ) {
      return res.status(400).json({
        error: "कृपया सही जानकारी और सामान भरें।"
      });
    }

    if (fulfillment === "Home Delivery" && !clean(address)) {
      return res.status(400).json({
        error: "डिलीवरी का पता जरूरी है।"
      });
    }

    const ids = items.map(x => Number(x.id));

    if (ids.some(x => !Number.isInteger(x) || x <= 0)) {
      return res.status(400).json({
        error: "सामान की जानकारी सही नहीं है।"
      });
    }

    const { rows: products } = await pool.query(
      "SELECT id,name,price FROM products WHERE id = ANY($1::int[]) AND in_stock = TRUE",
      [ids]
    );

    const byId = new Map(products.map(p => [p.id, p]));

    let subtotal = 0;
    let verified = [];

    for (const item of items) {
      const p = byId.get(Number(item.id));
      const qty = Number(item.quantity);

      if (!p || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        return res.status(400).json({
          error: "एक या अधिक सामान उपलब्ध नहीं हैं।"
        });
      }

      const line = Number(p.price) * qty;
      subtotal += line;

      verified.push({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        quantity: qty,
        line_total: line
      });
    }

    const deliveryCharge =
      fulfillment === "Home Delivery" && subtotal < 100
        ? 29
        : 0;

    const total = subtotal + deliveryCharge;

    const result = await pool.query(
      `INSERT INTO orders
      (customer_name, phone, fulfillment, address, items,
       total, payment_method, delivery_charge)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING id`,
      [
        clean(name),
        clean(phone),
        fulfillment,
        clean(address),
        JSON.stringify(verified),
        total,
        payment_method,
        deliveryCharge
      ]
    );

    res.status(201).json({
      ok: true,
      orderId: result.rows[0].id,
      subtotal,
      deliveryCharge,
      total
    });

  } catch (error) {
    console.error("Order error:", error.message);

    res.status(500).json({
      error: "ऑर्डर सेव नहीं हो पाया।"
    });
  }
});

// CUSTOMER ORDER TRACKING
app.get("/api/orders/track/:id", async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const phone = String(req.query.phone || "").trim();

    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      !/^[0-9]{10}$/.test(phone)
    ) {
      return res.status(400).json({
        error: "सही Order ID और मोबाइल नंबर डालें।"
      });
    }

    const { rows } = await pool.query(
      `SELECT id, phone, items, total, status, delivery_charge
       FROM orders
       WHERE id = $1 AND phone = $2`,
      [orderId, phone]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: "ऑर्डर नहीं मिला। Order ID और मोबाइल नंबर जाँचें।"
      });
    }

    const order = rows[0];

    const subtotal = (order.items || []).reduce(
      (sum, item) => sum + Number(item.line_total || 0),
      0
    );

    res.json({
      id: order.id,
      status: order.status,
      subtotal,
      delivery_charge: Number(order.delivery_charge || 0),
      total: Number(order.total)
    });

  } catch (error) {
    console.error("Tracking error:", error.message);

    res.status(500).json({
      error: "ऑर्डर की जानकारी नहीं मिल पाई।"
    });
  }
});

// ADMIN LOGIN
app.post("/api/admin/login", async (req, res) => {
  const username = clean(req.body?.username);
  const password = String(req.body?.password || "");

  const okUser = username === process.env.ADMIN_USERNAME;

  const okPass = okUser &&
    await bcrypt.compare(
      password,
      await bcrypt.hash(process.env.ADMIN_PASSWORD, 10)
    );

  if (!okPass) {
    return res.status(401).json({
      error: "यूज़रनेम या पासवर्ड गलत है।"
    });
  }

  const token = jwt.sign(
    { role: "admin", username },
    process.env.JWT_SECRET,
    { expiresIn: "8h" }
  );

  res.cookie("admin_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 8 * 60 * 60 * 1000
  });

  res.json({ ok: true });
});

// ADMIN LOGOUT
app.post("/api/admin/logout", (req, res) => {
  res.clearCookie("admin_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict"
  });

  res.json({ ok: true });
});

// ADMIN DETAILS
app.get("/api/admin/me", auth, (req, res) =>
  res.json({
    username: req.admin.username
  })
);

// ADD PRODUCT
app.post("/api/admin/products", auth, async (req, res) => {
  try {
    const {
      name,
      description,
      category,
      price,
      unit,
      image_url,
      in_stock
    } = req.body || {};

    const n = clean(name);
    const p = Number(price);

    if (!n || n.length > 120 || !Number.isFinite(p) || p < 0) {
      return res.status(400).json({
        error: "नाम और सही कीमत जरूरी है।"
      });
    }

    const { rows } = await pool.query(
      `INSERT INTO products
      (name,description,category,price,unit,image_url,in_stock)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        n,
        clean(description),
        clean(category) || "अन्य",
        p,
        clean(unit) || "पीस",
        clean(image_url),
        in_stock !== false
      ]
    );

    res.status(201).json(rows[0]);

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: "सामान सेव नहीं हुआ।"
    });
  }
});

// UPDATE PRODUCT
app.put("/api/admin/products/:id", auth, async (req, res) => {
  try {
    const {
      name,
      description,
      category,
      price,
      unit,
      image_url,
      in_stock
    } = req.body || {};

    const n = clean(name);
    const p = Number(price);

    if (!n || !Number.isFinite(p) || p < 0) {
      return res.status(400).json({
        error: "नाम और सही कीमत जरूरी है।"
      });
    }

    const { rows } = await pool.query(
      `UPDATE products
      SET name=$1,description=$2,category=$3,price=$4,
      unit=$5,image_url=$6,in_stock=$7
      WHERE id=$8 RETURNING *`,
      [
        n,
        clean(description),
        clean(category) || "अन्य",
        p,
        clean(unit) || "पीस",
        clean(image_url),
        in_stock !== false,
        Number(req.params.id)
      ]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: "सामान नहीं मिला।"
      });
    }

    res.json(rows[0]);

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: "सामान अपडेट नहीं हुआ।"
    });
  }
});

// DELETE PRODUCT
app.delete("/api/admin/products/:id", auth, async (req, res) => {
  try {
    await pool.query(
      "DELETE FROM products WHERE id=$1",
      [Number(req.params.id)]
    );

    res.json({ ok: true });

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: "सामान हटाया नहीं जा सका।"
    });
  }
});

// ADMIN ORDERS
app.get("/api/admin/orders", auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM orders ORDER BY created_at DESC LIMIT 200"
    );

    res.json(rows);

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: "ऑर्डर लोड नहीं हुए।"
    });
  }
});

// UPDATE ORDER STATUS
app.patch("/api/admin/orders/:id", auth, async (req, res) => {
  const status = clean(req.body?.status);

  if (!["नया", "पुष्टि", "तैयार", "डिलीवर", "रद्द"].includes(status)) {
    return res.status(400).json({
      error: "गलत स्टेटस।"
    });
  }

  try {
    const { rows } = await pool.query(
      "UPDATE orders SET status=$1 WHERE id=$2 RETURNING *",
      [status, Number(req.params.id)]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: "ऑर्डर नहीं मिला।"
      });
    }

    res.json(rows[0]);

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: "ऑर्डर अपडेट नहीं हुआ।"
    });
  }
});

// ADMIN PAGE
app.get("/admin", (req, res) =>
  res.sendFile(path.join(__dirname, "public", "admin.html"))
);

// START SERVER
initDb()
  .then(() => app.listen(PORT, () =>
    console.log(`VINOD KIRYANA STORE running on ${PORT}`)
  ))
  .catch(err => {
    console.error("Database initialization failed:", err.message);
    process.exit(1);
  });
