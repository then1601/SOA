const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test-key";

const { createProductsApp } = require("../products-app");
const { createOrdersApp } = require("../orders-app");
const { createProductsClient } = require("../products-client");

const token = "order-test-token";
let validToken = true;
let productsServer;
let productsBaseUrl;
let ordersServer;
let ordersBaseUrl;

const authClient = {
  auth: {
    async getUser(accessToken) {
      if (!validToken || accessToken !== token) {
        return { data: { user: null }, error: { status: 401 } };
      }
      return { data: { user: { id: "user-123", email: "student@example.com" } }, error: null };
    }
  }
};

function createMemoryProductsStore() {
  let nextId = 1;
  const rows = [];
  return (accessToken) => {
    assert.equal(accessToken, token);
    return {
      async list() {
        return rows.map((row) => ({ ...row }));
      },
      async findById(id) {
        const found = rows.find((row) => row.id === id);
        return found ? { ...found } : null;
      },
      async create(product) {
        const timestamp = new Date().toISOString();
        const row = { id: nextId++, ...product, created_at: timestamp, updated_at: timestamp };
        rows.push(row);
        return { ...row };
      },
      async update(id, product) {
        const row = rows.find((item) => item.id === id);
        if (!row) return null;
        Object.assign(row, product, { updated_at: new Date(Date.now() + 1).toISOString() });
        return { ...row };
      },
      async delete(id) {
        const index = rows.findIndex((row) => row.id === id);
        if (index === -1) return false;
        rows.splice(index, 1);
        return true;
      }
    };
  };
}

function createMemoryOrdersStore() {
  let nextOrderId = 1;
  let nextItemId = 1;
  const orders = [];
  const items = [];

  return (accessToken) => {
    assert.equal(accessToken, token);
    return {
      async listOrders() {
        return orders.map((o) => ({ ...o }));
      },
      async findOrderById(id) {
        const found = orders.find((o) => o.id === id);
        return found ? { ...found } : null;
      },
      async createOrder(order) {
        const timestamp = new Date().toISOString();
        const row = { id: nextOrderId++, ...order, created_at: timestamp, updated_at: timestamp };
        orders.push(row);
        return { ...row };
      },
      async updateOrder(id, fields) {
        const row = orders.find((o) => o.id === id);
        if (!row) return null;
        Object.assign(row, fields, { updated_at: new Date(Date.now() + 1).toISOString() });
        return { ...row };
      },
      async deleteOrder(id) {
        const index = orders.findIndex((o) => o.id === id);
        if (index === -1) return false;
        orders.splice(index, 1);
        for (let i = items.length - 1; i >= 0; i--) {
          if (items[i].order_id === id) items.splice(i, 1);
        }
        return true;
      },
      async listOrderItems(orderId) {
        const filtered = orderId === undefined
          ? items
          : items.filter((item) => item.order_id === orderId);
        return filtered.map((item) => ({ ...item }));
      },
      async findOrderItemById(id) {
        const found = items.find((item) => item.id === id);
        return found ? { ...found } : null;
      },
      async createOrderItems(newItems) {
        return newItems.map((item) => {
          const row = { id: nextItemId++, ...item };
          items.push(row);
          return { ...row };
        });
      },
      async createOrderItem(item) {
        const row = { id: nextItemId++, ...item };
        items.push(row);
        return { ...row };
      },
      async updateOrderItem(id, fields) {
        const row = items.find((item) => item.id === id);
        if (!row) return null;
        Object.assign(row, fields);
        return { ...row };
      },
      async deleteOrderItem(id) {
        const index = items.findIndex((item) => item.id === id);
        if (index === -1) return false;
        items.splice(index, 1);
        return true;
      }
    };
  };
}

before(async () => {
  productsServer = createProductsApp(authClient, createMemoryProductsStore()).listen(0);
  await new Promise((resolve) => productsServer.once("listening", resolve));
  productsBaseUrl = `http://127.0.0.1:${productsServer.address().port}`;

  const productsClient = createProductsClient(productsBaseUrl);
  ordersServer = createOrdersApp(authClient, createMemoryOrdersStore(), productsClient).listen(0);
  await new Promise((resolve) => ordersServer.once("listening", resolve));
  ordersBaseUrl = `http://127.0.0.1:${ordersServer.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    ordersServer.close((error) => error ? reject(error) : resolve());
  });
  await new Promise((resolve, reject) => {
    productsServer.close((error) => error ? reject(error) : resolve());
  });
});

function requestOrders(path, options = {}) {
  return fetch(`${ordersBaseUrl}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
}

function requestProducts(path, options = {}) {
  return fetch(`${productsBaseUrl}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
}

test("order and order_item routes require a valid bearer token", async () => {
  assert.equal((await fetch(`${ordersBaseUrl}/orders`)).status, 401);
  assert.equal((await fetch(`${ordersBaseUrl}/order_items`)).status, 401);

  validToken = false;
  assert.equal((await requestOrders("/orders")).status, 401);
  assert.equal((await requestOrders("/order_items")).status, 401);
  validToken = true;
});

test("orders API checks product stock, creates, reads, updates status, and deletes orders", async () => {
  const createProductRes = await requestProducts("/products", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Mechanical Keyboard",
      description: "RGB",
      price: 50.5,
      quantity: 10
    })
  });
  assert.equal(createProductRes.status, 201);
  const product = await createProductRes.json();

  // Insufficient stock should be rejected with 409
  const overOrderRes = await requestOrders("/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      customer_name: "Nguyen Van A",
      customer_email: "a@example.com",
      items: [{ product_id: product.id, quantity: 11 }]
    })
  });
  assert.equal(overOrderRes.status, 409);

  // Unknown product should be rejected with 404
  const missingProductRes = await requestOrders("/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      customer_name: "Nguyen Van A",
      customer_email: "a@example.com",
      items: [{ product_id: 9999, quantity: 1 }]
    })
  });
  assert.equal(missingProductRes.status, 404);

  // Valid order creation deducts stock and calculates totals
  const createdRes = await requestOrders("/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      customer_name: "Nguyen Van A",
      customer_email: "a@example.com",
      items: [{ product_id: product.id, quantity: 3 }]
    })
  });
  assert.equal(createdRes.status, 201);
  const order = await createdRes.json();
  assert.equal(order.customer_name, "Nguyen Van A");
  assert.equal(order.customer_email, "a@example.com");
  assert.equal(order.status, "pending");
  assert.equal(order.total_amount, 151.5);
  assert.equal(order.items.length, 1);
  assert.equal(order.items[0].product_name, "Mechanical Keyboard");
  assert.equal(order.items[0].unit_price, 50.5);
  assert.equal(order.items[0].total_price, 151.5);

  // Product stock should now be 7
  const updatedProduct = await (await requestProducts(`/products/${product.id}`)).json();
  assert.equal(updatedProduct.quantity, 7);

  // List & Get order
  const listRes = await requestOrders("/orders");
  assert.equal(listRes.status, 200);
  const list = await listRes.json();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, order.id);

  const getRes = await requestOrders(`/orders/${order.id}`);
  assert.equal(getRes.status, 200);
  const details = await getRes.json();
  assert.equal(details.items.length, 1);

  // Update order status
  const updateRes = await requestOrders(`/orders/${order.id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "completed" })
  });
  assert.equal(updateRes.status, 200);
  const updatedOrder = await updateRes.json();
  assert.equal(updatedOrder.status, "completed");

  // Delete order
  const deleteRes = await requestOrders(`/orders/${order.id}`, { method: "DELETE" });
  assert.equal(deleteRes.status, 204);
  assert.equal((await requestOrders(`/orders/${order.id}`)).status, 404);
});

test("order_items API supports full CRUD and keeps order total_amount synchronized", async () => {
  const product = await (await requestProducts("/products", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Mouse", price: 25, quantity: 8 })
  })).json();

  const order = await (await requestOrders("/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      customer_name: "Tran Thi B",
      customer_email: "b@example.com"
    })
  })).json();
  assert.equal(order.total_amount, 0);

  // Create order item
  const createItemRes = await requestOrders("/order_items", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      order_id: order.id,
      product_id: product.id,
      quantity: 2
    })
  });
  assert.equal(createItemRes.status, 201);
  const item = await createItemRes.json();
  assert.equal(item.product_name, "Mouse");
  assert.equal(item.unit_price, 25);
  assert.equal(item.total_price, 50);

  let orderAfter = await (await requestOrders(`/orders/${order.id}`)).json();
  assert.equal(orderAfter.total_amount, 50);

  // List & Get order item
  const allItems = await (await requestOrders(`/order_items?order_id=${order.id}`)).json();
  assert.equal(allItems.length, 1);

  const itemDetail = await (await requestOrders(`/order_items/${item.id}`)).json();
  assert.equal(itemDetail.id, item.id);

  // Update order item quantity (2 -> 5, delta +3, stock 6 -> 3)
  const updateItemRes = await requestOrders(`/order_items/${item.id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ quantity: 5 })
  });
  assert.equal(updateItemRes.status, 200);
  const updatedItem = await updateItemRes.json();
  assert.equal(updatedItem.quantity, 5);
  assert.equal(updatedItem.total_price, 125);

  orderAfter = await (await requestOrders(`/orders/${order.id}`)).json();
  assert.equal(orderAfter.total_amount, 125);

  const productAfter = await (await requestProducts(`/products/${product.id}`)).json();
  assert.equal(productAfter.quantity, 3);

  // Exceeding remaining stock fails with 409
  const exceedRes = await requestOrders(`/order_items/${item.id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ quantity: 10 })
  });
  assert.equal(exceedRes.status, 409);

  // Delete order item recalculates total_amount back to 0
  const deleteItemRes = await requestOrders(`/order_items/${item.id}`, { method: "DELETE" });
  assert.equal(deleteItemRes.status, 204);
  assert.equal((await requestOrders(`/order_items/${item.id}`)).status, 404);

  orderAfter = await (await requestOrders(`/orders/${order.id}`)).json();
  assert.equal(orderAfter.total_amount, 0);
});

test("order routes reject invalid input and unknown ids", async () => {
  const badOrder = await requestOrders("/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ customer_name: "", customer_email: "not-an-email" })
  });
  assert.equal(badOrder.status, 400);

  const badStatus = await requestOrders("/orders/1", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "shipped" })
  });
  assert.equal(badStatus.status, 400);

  assert.equal((await requestOrders("/orders/0")).status, 400);
  assert.equal((await requestOrders("/orders/9999")).status, 404);
  assert.equal((await requestOrders("/order_items/0")).status, 400);
  assert.equal((await requestOrders("/order_items/9999")).status, 404);
  assert.equal((await requestOrders("/order_items?order_id=abc")).status, 400);
});

test("order service documents CRUD endpoints and JWT authorization", async () => {
  const docs = await fetch(`${ordersBaseUrl}/api-docs/`);
  assert.equal(docs.status, 200);
  assert.match(await docs.text(), /Swagger UI/);

  const specResponse = await fetch(`${ordersBaseUrl}/api-docs/openapi.json`);
  assert.equal(specResponse.status, 200);
  const spec = await specResponse.json();
  assert.deepEqual(spec.security, [{ bearerAuth: [] }]);
  assert.ok(spec.paths["/orders"].get);
  assert.ok(spec.paths["/orders"].post);
  assert.ok(spec.paths["/orders/{id}"].put);
  assert.ok(spec.paths["/orders/{id}"].delete);
  assert.ok(spec.paths["/order_items"].get);
  assert.ok(spec.paths["/order_items"].post);
  assert.ok(spec.paths["/order_items/{id}"].put);
  assert.ok(spec.paths["/order_items/{id}"].delete);
});
