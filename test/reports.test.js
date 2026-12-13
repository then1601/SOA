const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test-key";

const { createProductsApp } = require("../products-app");
const { createOrdersApp } = require("../orders-app");
const { createReportsApp } = require("../reports-app");
const { createProductsClient } = require("../products-client");
const { createOrdersClient } = require("../orders-client");

const token = "report-test-token";
let validToken = true;
let productsServer;
let productsBaseUrl;
let ordersServer;
let ordersBaseUrl;
let reportsServer;
let reportsBaseUrl;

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
      async list() { return rows.map((r) => ({ ...r })); },
      async findById(id) { const f = rows.find((r) => r.id === id); return f ? { ...f } : null; },
      async create(product) {
        const ts = new Date().toISOString();
        const row = { id: nextId++, ...product, created_at: ts, updated_at: ts };
        rows.push(row);
        return { ...row };
      },
      async update(id, product) {
        const row = rows.find((r) => r.id === id);
        if (!row) return null;
        Object.assign(row, product, { updated_at: new Date(Date.now() + 1).toISOString() });
        return { ...row };
      },
      async delete(id) {
        const idx = rows.findIndex((r) => r.id === id);
        if (idx === -1) return false;
        rows.splice(idx, 1);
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
      async listOrders() { return orders.map((o) => ({ ...o })); },
      async findOrderById(id) { const f = orders.find((o) => o.id === id); return f ? { ...f } : null; },
      async createOrder(order) {
        const ts = new Date().toISOString();
        const row = { id: nextOrderId++, ...order, created_at: ts, updated_at: ts };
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
        const idx = orders.findIndex((o) => o.id === id);
        if (idx === -1) return false;
        orders.splice(idx, 1);
        for (let i = items.length - 1; i >= 0; i--) {
          if (items[i].order_id === id) items.splice(i, 1);
        }
        return true;
      },
      async listOrderItems(orderId) {
        const filtered = orderId === undefined ? items : items.filter((i) => i.order_id === orderId);
        return filtered.map((i) => ({ ...i }));
      },
      async findOrderItemById(id) { const f = items.find((i) => i.id === id); return f ? { ...f } : null; },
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
        const row = items.find((i) => i.id === id);
        if (!row) return null;
        Object.assign(row, fields);
        return { ...row };
      },
      async deleteOrderItem(id) {
        const idx = items.findIndex((i) => i.id === id);
        if (idx === -1) return false;
        items.splice(idx, 1);
        return true;
      }
    };
  };
}

function createMemoryReportsStore() {
  let nextOrderReportId = 1;
  let nextProductReportId = 1;
  const orderReports = [];
  const productReports = [];

  return (accessToken) => {
    assert.equal(accessToken, token);
    return {
      async listOrderReports(orderId) {
        const filtered = orderId === undefined
          ? orderReports
          : orderReports.filter((r) => r.order_id === orderId);
        return filtered.map((r) => ({ ...r }));
      },
      async findOrderReportById(id) {
        const found = orderReports.find((r) => r.id === id);
        return found ? { ...found } : null;
      },
      async createOrderReport(report) {
        const row = { id: nextOrderReportId++, ...report };
        orderReports.push(row);
        return { ...row };
      },
      async deleteOrderReport(id) {
        const idx = orderReports.findIndex((r) => r.id === id);
        if (idx === -1) return false;
        orderReports.splice(idx, 1);
        for (let i = productReports.length - 1; i >= 0; i--) {
          if (productReports[i].order_report_id === id) productReports.splice(i, 1);
        }
        return true;
      },
      async listProductReports(filters = {}) {
        return productReports
          .filter((r) => {
            if (filters.product_id !== undefined && r.product_id !== filters.product_id) return false;
            if (filters.order_report_id !== undefined && r.order_report_id !== filters.order_report_id) return false;
            return true;
          })
          .map((r) => ({ ...r }));
      },
      async findProductReportById(id) {
        const found = productReports.find((r) => r.id === id);
        return found ? { ...found } : null;
      },
      async createProductReport(report) {
        const row = { id: nextProductReportId++, ...report };
        productReports.push(row);
        return { ...row };
      },
      async deleteProductReport(id) {
        const idx = productReports.findIndex((r) => r.id === id);
        if (idx === -1) return false;
        productReports.splice(idx, 1);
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

  const ordersClient = createOrdersClient(ordersBaseUrl);
  reportsServer = createReportsApp(
    authClient,
    createMemoryReportsStore(),
    productsClient,
    ordersClient
  ).listen(0);
  await new Promise((resolve) => reportsServer.once("listening", resolve));
  reportsBaseUrl = `http://127.0.0.1:${reportsServer.address().port}`;
});

after(async () => {
  for (const srv of [reportsServer, ordersServer, productsServer]) {
    await new Promise((resolve, reject) => {
      srv.close((error) => error ? reject(error) : resolve());
    });
  }
});

function authFetch(baseUrl, path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
}

test("report routes require a valid bearer token", async () => {
  assert.equal((await fetch(`${reportsBaseUrl}/reports/orders`)).status, 401);
  assert.equal((await fetch(`${reportsBaseUrl}/reports/products`)).status, 401);

  validToken = false;
  assert.equal((await authFetch(reportsBaseUrl, "/reports/orders")).status, 401);
  assert.equal((await authFetch(reportsBaseUrl, "/reports/products")).status, 401);
  validToken = true;
});

test("reporting API aggregates order and product metrics across services", async () => {
  // 1. Seed products in Product service
  const keyboard = await (await authFetch(productsBaseUrl, "/products", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Keyboard", price: 100, quantity: 20 })
  })).json();

  const mouse = await (await authFetch(productsBaseUrl, "/products", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Mouse", price: 50, quantity: 10 })
  })).json();

  // 2. Create two orders in Order service (one completed, one cancelled)
  const order1 = await (await authFetch(ordersBaseUrl, "/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      customer_name: "Nguyen Van A",
      customer_email: "a@example.com",
      status: "completed",
      items: [
        { product_id: keyboard.id, quantity: 2 }, // 200
        { product_id: mouse.id, quantity: 3 }     // 150
      ]
    })
  })).json();
  assert.equal(order1.total_amount, 350);

  await authFetch(ordersBaseUrl, "/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      customer_name: "Cancelled Buyer",
      customer_email: "c@example.com",
      status: "cancelled",
      items: [{ product_id: keyboard.id, quantity: 5 }]
    })
  });

  // 3. Create order report using unit_costs
  const orderReportRes = await authFetch(reportsBaseUrl, "/reports/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      order_id: order1.id,
      unit_costs: { [keyboard.id]: 60, [mouse.id]: 30 }
    })
  });
  assert.equal(orderReportRes.status, 201);
  const orderReport = await orderReportRes.json();
  assert.equal(orderReport.order_id, order1.id);
  assert.equal(orderReport.total_revenue, 350);
  assert.equal(orderReport.total_cost, 210); // 2*60 + 3*30
  assert.equal(orderReport.total_profit, 140);

  // 4. Create product report linked to orderReport
  const linkedProductReportRes = await authFetch(reportsBaseUrl, "/reports/products", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      product_id: keyboard.id,
      order_report_id: orderReport.id,
      unit_cost: 60
    })
  });
  assert.equal(linkedProductReportRes.status, 201);
  const linkedProductReport = await linkedProductReportRes.json();
  assert.equal(linkedProductReport.order_report_id, orderReport.id);
  assert.equal(linkedProductReport.product_id, keyboard.id);
  assert.equal(linkedProductReport.total_sold, 2);
  assert.equal(linkedProductReport.revenue, 200);
  assert.equal(linkedProductReport.cost, 120);
  assert.equal(linkedProductReport.profit, 80);
  assert.equal(linkedProductReport.product_name, "Keyboard");
  assert.equal(linkedProductReport.stock_quantity, 13); // 20 - 2 - 5

  // 5. Create standalone product report (excludes cancelled orders!)
  const overallProductReportRes = await authFetch(reportsBaseUrl, "/reports/products", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      product_id: keyboard.id,
      cost_ratio: 0.7
    })
  });
  assert.equal(overallProductReportRes.status, 201);
  const overallProductReport = await overallProductReportRes.json();
  assert.equal(overallProductReport.order_report_id, null);
  assert.equal(overallProductReport.total_sold, 2); // cancelled order's 5 excluded
  assert.equal(overallProductReport.revenue, 200);
  assert.equal(overallProductReport.cost, 140);
  assert.equal(overallProductReport.profit, 60);

  // 6. List and Get order report (includes linked product_reports)
  const orderReportsList = await (await authFetch(reportsBaseUrl, "/reports/orders")).json();
  assert.equal(orderReportsList.length, 1);

  const orderReportDetail = await (await authFetch(reportsBaseUrl, `/reports/orders/${orderReport.id}`)).json();
  assert.equal(orderReportDetail.product_reports.length, 1);
  assert.equal(orderReportDetail.product_reports[0].id, linkedProductReport.id);

  // 7. List and Get product reports
  const productReportsList = await (await authFetch(reportsBaseUrl, `/reports/products?product_id=${keyboard.id}`)).json();
  assert.equal(productReportsList.length, 2);

  const productReportDetail = await (await authFetch(reportsBaseUrl, `/reports/products/${overallProductReport.id}`)).json();
  assert.equal(productReportDetail.id, overallProductReport.id);

  // 8. Delete product report & order report
  assert.equal((await authFetch(reportsBaseUrl, `/reports/products/${overallProductReport.id}`, { method: "DELETE" })).status, 204);
  assert.equal((await authFetch(reportsBaseUrl, `/reports/products/${overallProductReport.id}`)).status, 404);

  assert.equal((await authFetch(reportsBaseUrl, `/reports/orders/${orderReport.id}`, { method: "DELETE" })).status, 204);
  assert.equal((await authFetch(reportsBaseUrl, `/reports/orders/${orderReport.id}`)).status, 404);
});

test("report routes reject invalid input and unknown ids", async () => {
  const badOrderReport = await authFetch(reportsBaseUrl, "/reports/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ order_id: 0, cost_ratio: 2 })
  });
  assert.equal(badOrderReport.status, 400);

  const missingOrder = await authFetch(reportsBaseUrl, "/reports/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ order_id: 9999 })
  });
  assert.equal(missingOrder.status, 404);

  const missingProduct = await authFetch(reportsBaseUrl, "/reports/products", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ product_id: 9999 })
  });
  assert.equal(missingProduct.status, 404);

  assert.equal((await authFetch(reportsBaseUrl, "/reports/orders/0")).status, 400);
  assert.equal((await authFetch(reportsBaseUrl, "/reports/orders/9999")).status, 404);
  assert.equal((await authFetch(reportsBaseUrl, "/reports/products/0")).status, 400);
  assert.equal((await authFetch(reportsBaseUrl, "/reports/products/9999")).status, 404);
});

test("reporting service documents endpoints and JWT authorization", async () => {
  const docs = await fetch(`${reportsBaseUrl}/api-docs/`);
  assert.equal(docs.status, 200);
  assert.match(await docs.text(), /Swagger UI/);

  const specResponse = await fetch(`${reportsBaseUrl}/api-docs/openapi.json`);
  assert.equal(specResponse.status, 200);
  const spec = await specResponse.json();
  assert.deepEqual(spec.security, [{ bearerAuth: [] }]);
  assert.ok(spec.paths["/reports/products"].get);
  assert.ok(spec.paths["/reports/products"].post);
  assert.ok(spec.paths["/reports/products/{id}"].get);
  assert.ok(spec.paths["/reports/products/{id}"].delete);
  assert.ok(spec.paths["/reports/orders"].get);
  assert.ok(spec.paths["/reports/orders"].post);
  assert.ok(spec.paths["/reports/orders/{id}"].get);
  assert.ok(spec.paths["/reports/orders/{id}"].delete);
});
