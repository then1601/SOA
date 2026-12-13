const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test-key";

const { createApp } = require("../app");
const { createProductsApp } = require("../products-app");
const { createOrdersApp } = require("../orders-app");
const { createReportsApp } = require("../reports-app");
const { createWorkflowApp } = require("../workflow-app");
const { createProductsClient } = require("../products-client");
const { createOrdersClient } = require("../orders-client");

const validToken = "e2e-workflow-token";
let servers = [];
let workflowUrl;

const authClient = {
  auth: {
    async signInWithPassword({ email, password }) {
      if (email === "student@example.com" && password === "secret123") {
        return {
          data: { session: { access_token: validToken, token_type: "bearer", expires_in: 3600 } },
          error: null
        };
      }
      return { data: { session: null }, error: { status: 400 } };
    },
    async getUser(accessToken) {
      if (accessToken !== validToken) {
        return { data: { user: null }, error: { status: 401 } };
      }
      return { data: { user: { id: "user-e2e", email: "student@example.com" } }, error: null };
    }
  }
};

function createMemoryProductsStore() {
  let nextId = 1;
  const rows = [];
  return () => ({
    async list() { return rows.map((r) => ({ ...r })); },
    async findById(id) { const f = rows.find((r) => r.id === id); return f ? { ...f } : null; },
    async create(p) {
      const ts = new Date().toISOString();
      const row = { id: nextId++, ...p, created_at: ts, updated_at: ts };
      rows.push(row);
      return { ...row };
    },
    async update(id, p) {
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, p, { updated_at: new Date(Date.now() + 1).toISOString() });
      return { ...row };
    },
    async delete(id) {
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return false;
      rows.splice(idx, 1);
      return true;
    }
  });
}

function createMemoryOrdersStore() {
  let nextOrderId = 1;
  let nextItemId = 1;
  const orders = [];
  const items = [];
  return () => ({
    async listOrders() { return orders.map((o) => ({ ...o })); },
    async findOrderById(id) { const f = orders.find((o) => o.id === id); return f ? { ...f } : null; },
    async createOrder(o) {
      const ts = new Date().toISOString();
      const row = { id: nextOrderId++, ...o, created_at: ts, updated_at: ts };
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
      return true;
    },
    async listOrderItems(orderId) {
      return (orderId === undefined ? items : items.filter((i) => i.order_id === orderId)).map((i) => ({ ...i }));
    },
    async findOrderItemById(id) { const f = items.find((i) => i.id === id); return f ? { ...f } : null; },
    async createOrderItems(list) { return list.map((i) => { const r = { id: nextItemId++, ...i }; items.push(r); return { ...r }; }); },
    async createOrderItem(i) { const r = { id: nextItemId++, ...i }; items.push(r); return { ...r }; },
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
  });
}

function createMemoryReportsStore() {
  let nextOrderReportId = 1;
  let nextProductReportId = 1;
  const orderReports = [];
  const productReports = [];
  return () => ({
    async listOrderReports(orderId) {
      return (orderId === undefined ? orderReports : orderReports.filter((r) => r.order_id === orderId)).map((r) => ({ ...r }));
    },
    async findOrderReportById(id) { const f = orderReports.find((r) => r.id === id); return f ? { ...f } : null; },
    async createOrderReport(r) { const row = { id: nextOrderReportId++, ...r }; orderReports.push(row); return { ...row }; },
    async deleteOrderReport(id) {
      const idx = orderReports.findIndex((r) => r.id === id);
      if (idx === -1) return false;
      orderReports.splice(idx, 1);
      return true;
    },
    async listProductReports(filters = {}) {
      return productReports.filter((r) => {
        if (filters.product_id !== undefined && r.product_id !== filters.product_id) return false;
        if (filters.order_report_id !== undefined && r.order_report_id !== filters.order_report_id) return false;
        return true;
      }).map((r) => ({ ...r }));
    },
    async findProductReportById(id) { const f = productReports.find((r) => r.id === id); return f ? { ...f } : null; },
    async createProductReport(r) { const row = { id: nextProductReportId++, ...r }; productReports.push(row); return { ...row }; },
    async deleteProductReport(id) {
      const idx = productReports.findIndex((r) => r.id === id);
      if (idx === -1) return false;
      productReports.splice(idx, 1);
      return true;
    }
  });
}

async function listen(app) {
  const srv = app.listen(0);
  await new Promise((resolve) => srv.once("listening", resolve));
  servers.push(srv);
  return `http://127.0.0.1:${srv.address().port}`;
}

before(async () => {
  const authUrl = await listen(createApp(authClient));
  const productsUrl = await listen(createProductsApp(authClient, createMemoryProductsStore()));
  const ordersUrl = await listen(createOrdersApp(authClient, createMemoryOrdersStore(), createProductsClient(productsUrl)));
  const reportsUrl = await listen(createReportsApp(
    authClient,
    createMemoryReportsStore(),
    createProductsClient(productsUrl),
    createOrdersClient(ordersUrl)
  ));
  workflowUrl = await listen(createWorkflowApp({ authUrl, productsUrl, ordersUrl, reportsUrl }));
});

after(async () => {
  for (const srv of servers.reverse()) {
    await new Promise((resolve, reject) => srv.close((err) => err ? reject(err) : resolve()));
  }
});

test("Lab 6 full sales workflow: login -> browse -> checkout -> complete -> report -> statistics", async () => {
  // 1. Login via Auth service proxy
  const loginRes = await fetch(`${workflowUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "student@example.com", password: "secret123" })
  });
  assert.equal(loginRes.status, 200);
  const { token } = await loginRes.json();
  assert.equal(token, validToken);

  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };

  // 2. Seed products via Product service proxy
  const laptop = await (await fetch(`${workflowUrl}/api/products/products`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "Laptop", price: 1000, quantity: 5 })
  })).json();

  const mouse = await (await fetch(`${workflowUrl}/api/products/products`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "Mouse", price: 40, quantity: 10 })
  })).json();

  // 3. Execute end-to-end checkout workflow
  const checkoutRes = await fetch(`${workflowUrl}/workflow/checkout`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      customer_name: "Nguyen Van A",
      customer_email: "a@example.com",
      unit_costs: { [laptop.id]: 750, [mouse.id]: 20 },
      items: [
        { product_id: laptop.id, quantity: 2 },
        { product_id: mouse.id, quantity: 3 }
      ]
    })
  });
  assert.equal(checkoutRes.status, 201);
  const checkout = await checkoutRes.json();

  assert.equal(checkout.order.status, "completed");
  assert.equal(checkout.order.total_amount, 2120); // 2*1000 + 3*40
  assert.equal(checkout.order.items.length, 2);
  assert.equal(checkout.order_report.total_revenue, 2120);
  assert.equal(checkout.order_report.total_cost, 1560); // 2*750 + 3*20
  assert.equal(checkout.order_report.total_profit, 560);
  assert.equal(checkout.product_reports.length, 2);
  assert.ok(checkout.steps.length >= 6);

  // 4. Reject checkout exceeding remaining stock (only 3 laptops left)
  const overStockRes = await fetch(`${workflowUrl}/workflow/checkout`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      customer_name: "Late Buyer",
      customer_email: "late@example.com",
      items: [{ product_id: laptop.id, quantity: 4 }]
    })
  });
  assert.equal(overStockRes.status, 409);

  // 5. Verify dashboard & reporting statistics
  const dashRes = await fetch(`${workflowUrl}/workflow/dashboard`, {
    headers: { authorization: `Bearer ${token}` }
  });
  assert.equal(dashRes.status, 200);
  const dashboard = await dashRes.json();
  assert.equal(dashboard.summary.total_orders, 1);
  assert.equal(dashboard.summary.completed_orders, 1);
  assert.equal(dashboard.summary.total_revenue, 2120);
  assert.equal(dashboard.summary.total_cost, 1560);
  assert.equal(dashboard.summary.total_profit, 560);
  assert.equal(dashboard.summary.total_units_sold, 5);
  assert.equal(dashboard.summary.total_stock, 10); // 3 laptops + 7 mice

  // 6. Verify individual report detail endpoints
  const orderReportDetail = await (await fetch(
    `${workflowUrl}/api/reports/reports/orders/${checkout.order_report.id}`,
    { headers: { authorization: `Bearer ${token}` } }
  )).json();
  assert.equal(orderReportDetail.product_reports.length, 2);
});

test("workflow server serves interactive web client UI and Swagger UI", async () => {
  const uiRes = await fetch(`${workflowUrl}/`);
  assert.equal(uiRes.status, 200);
  assert.match(await uiRes.text(), /SOA Sales System/);

  const docsRes = await fetch(`${workflowUrl}/api-docs/`);
  assert.equal(docsRes.status, 200);
  assert.match(await docsRes.text(), /Swagger UI/);
});
