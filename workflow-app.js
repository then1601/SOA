const path = require("node:path");
const express = require("express");
const swaggerUi = require("swagger-ui-express");
const { workflowSpec } = require("./swagger");

function normalizeBaseUrl(url) {
  return url.replace(/\/+$/, "");
}

function getBearerToken(req) {
  const authorization = req.get("authorization");
  const match = authorization && authorization.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
}

async function callJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (cause) {
    const error = new Error(`Upstream service unavailable: ${url}`);
    error.status = 502;
    error.cause = cause;
    throw error;
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  return { status: response.status, ok: response.ok, data };
}

function createWorkflowApp(config = {}) {
  const authUrl = normalizeBaseUrl(config.authUrl || process.env.AUTH_SERVICE_URL || "http://localhost:3000");
  const productsUrl = normalizeBaseUrl(config.productsUrl || process.env.PRODUCTS_SERVICE_URL || "http://localhost:3001");
  const ordersUrl = normalizeBaseUrl(config.ordersUrl || process.env.ORDERS_SERVICE_URL || "http://localhost:3002");
  const reportsUrl = normalizeBaseUrl(config.reportsUrl || process.env.REPORTS_SERVICE_URL || "http://localhost:3003");

  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, "public")));

  app.get("/api-docs/openapi.json", (req, res) => res.json(workflowSpec));
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(workflowSpec));

  // Proxy helper so the browser UI talks to all 4 SOA services without CORS issues
  function proxyTo(targetBaseUrl, stripPrefix) {
    return async (req, res, next) => {
      const targetPath = req.originalUrl.slice(stripPrefix.length) || "/";
      const headers = {};
      if (req.get("authorization")) {
        headers.authorization = req.get("authorization");
      }
      const hasBody = !["GET", "HEAD", "DELETE"].includes(req.method) && req.body !== undefined;
      if (hasBody) {
        headers["content-type"] = "application/json";
      }

      try {
        const result = await callJson(`${targetBaseUrl}${targetPath}`, {
          method: req.method,
          headers,
          body: hasBody ? JSON.stringify(req.body) : undefined
        });
        if (result.status === 204) {
          return res.status(204).end();
        }
        return res.status(result.status).json(result.data);
      } catch (error) {
        return next(error);
      }
    };
  }

  app.use("/api/auth", proxyTo(authUrl, "/api/auth"));
  app.use("/api/products", proxyTo(productsUrl, "/api/products"));
  app.use("/api/orders", proxyTo(ordersUrl, "/api/orders"));
  app.use("/api/reports", proxyTo(reportsUrl, "/api/reports"));

  // Orchestrated end-to-end purchase workflow (Lab 6)
  app.post("/workflow/checkout", async (req, res, next) => {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: "Missing bearer token" });
    }

    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }

    const { customer_name, customer_email, items, status = "completed", cost_ratio, unit_costs } = body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "items must be a non-empty array of { product_id, quantity }" });
    }

    const authHeaders = {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    };
    const steps = [];

    try {
      // Step 1: Verify products & stock via Product service
      const productsById = new Map();
      const requestedByProduct = new Map();
      for (const item of items) {
        if (!Number.isInteger(item?.product_id) || item.product_id < 1 ||
            !Number.isInteger(item?.quantity) || item.quantity < 1) {
          return res.status(400).json({ error: "Each item must have positive integer product_id and quantity" });
        }
        requestedByProduct.set(
          item.product_id,
          (requestedByProduct.get(item.product_id) || 0) + item.quantity
        );
      }

      for (const [productId, totalQty] of requestedByProduct.entries()) {
        const prodRes = await callJson(`${productsUrl}/products/${productId}`, {
          headers: { authorization: `Bearer ${token}` }
        });
        steps.push({ step: "GET /products/:id", service: "products", target: `/products/${productId}`, status: prodRes.status });
        if (!prodRes.ok) {
          return res.status(prodRes.status).json(prodRes.data);
        }
        if (prodRes.data.quantity < totalQty) {
          return res.status(409).json({
            error: `Insufficient stock for product ${prodRes.data.name} (id=${productId}): available ${prodRes.data.quantity}, requested ${totalQty}`
          });
        }
        productsById.set(productId, prodRes.data);
      }

      // Step 2a: Create order via Order service
      const createOrderRes = await callJson(`${ordersUrl}/orders`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ customer_name, customer_email })
      });
      steps.push({ step: "POST /orders", service: "orders", target: "/orders", status: createOrderRes.status });
      if (!createOrderRes.ok) {
        return res.status(createOrderRes.status).json(createOrderRes.data);
      }
      const order = createOrderRes.data;

      // Step 2b: Add order_items via Order service (automatically deducts stock via PUT /products/:id)
      const createdItems = [];
      for (const item of items) {
        const itemRes = await callJson(`${ordersUrl}/order_items`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            order_id: order.id,
            product_id: item.product_id,
            quantity: item.quantity
          })
        });
        steps.push({
          step: "POST /order_items (+ PUT /products/:id)",
          service: "orders",
          target: "/order_items",
          status: itemRes.status
        });
        if (!itemRes.ok) {
          return res.status(itemRes.status).json(itemRes.data);
        }
        createdItems.push(itemRes.data);
      }

      // Step 3: Complete payment & shipping -> update order status
      const updateOrderRes = await callJson(`${ordersUrl}/orders/${order.id}`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ status })
      });
      steps.push({
        step: "PUT /orders/:id",
        service: "orders",
        target: `/orders/${order.id}`,
        status: updateOrderRes.status
      });
      if (!updateOrderRes.ok) {
        return res.status(updateOrderRes.status).json(updateOrderRes.data);
      }
      const completedOrder = updateOrderRes.data;

      // Step 4a: Create order report via Reporting service
      const orderReportPayload = { order_id: order.id };
      if (cost_ratio !== undefined) orderReportPayload.cost_ratio = cost_ratio;
      if (unit_costs !== undefined) orderReportPayload.unit_costs = unit_costs;

      const orderReportRes = await callJson(`${reportsUrl}/reports/orders`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(orderReportPayload)
      });
      steps.push({
        step: "POST /reports/orders",
        service: "reports",
        target: "/reports/orders",
        status: orderReportRes.status
      });
      if (!orderReportRes.ok) {
        return res.status(orderReportRes.status).json(orderReportRes.data);
      }
      const orderReport = orderReportRes.data;

      // Step 4b: Create product reports for each unique product in the order
      const productReports = [];
      for (const productId of requestedByProduct.keys()) {
        const prodReportPayload = {
          product_id: productId,
          order_report_id: orderReport.id
        };
        if (cost_ratio !== undefined) prodReportPayload.cost_ratio = cost_ratio;
        if (unit_costs && unit_costs[String(productId)] !== undefined) {
          prodReportPayload.unit_cost = unit_costs[String(productId)];
        }

        const prodReportRes = await callJson(`${reportsUrl}/reports/products`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify(prodReportPayload)
        });
        steps.push({
          step: "POST /reports/products",
          service: "reports",
          target: "/reports/products",
          status: prodReportRes.status
        });
        if (!prodReportRes.ok) {
          return res.status(prodReportRes.status).json(prodReportRes.data);
        }
        productReports.push(prodReportRes.data);
      }

      return res.status(201).json({
        order: { ...completedOrder, items: createdItems },
        order_report: orderReport,
        product_reports: productReports,
        steps
      });
    } catch (error) {
      return next(error);
    }
  });

  // Aggregated sales statistics endpoint
  app.get("/workflow/dashboard", async (req, res, next) => {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: "Missing bearer token" });
    }

    const headers = { authorization: `Bearer ${token}` };
    try {
      const [productsRes, ordersRes, orderReportsRes, productReportsRes] = await Promise.all([
        callJson(`${productsUrl}/products`, { headers }),
        callJson(`${ordersUrl}/orders`, { headers }),
        callJson(`${reportsUrl}/reports/orders`, { headers }),
        callJson(`${reportsUrl}/reports/products`, { headers })
      ]);

      for (const result of [productsRes, ordersRes, orderReportsRes, productReportsRes]) {
        if (!result.ok) {
          return res.status(result.status).json(result.data);
        }
      }

      const products = productsRes.data;
      const orders = ordersRes.data;
      const orderReports = orderReportsRes.data;
      const productReports = productReportsRes.data;

      const summary = {
        total_products: products.length,
        total_stock: products.reduce((sum, p) => sum + Number(p.quantity || 0), 0),
        total_orders: orders.length,
        completed_orders: orders.filter((o) => o.status === "completed").length,
        total_revenue: Math.round(orderReports.reduce((sum, r) => sum + Number(r.total_revenue || 0), 0) * 100) / 100,
        total_cost: Math.round(orderReports.reduce((sum, r) => sum + Number(r.total_cost || 0), 0) * 100) / 100,
        total_profit: Math.round(orderReports.reduce((sum, r) => sum + Number(r.total_profit || 0), 0) * 100) / 100,
        total_units_sold: productReports.reduce((sum, r) => sum + Number(r.total_sold || 0), 0)
      };

      return res.json({
        summary,
        products,
        orders,
        order_reports: orderReports,
        product_reports: productReports
      });
    } catch (error) {
      return next(error);
    }
  });

  app.use((error, req, res, next) => {
    console.error(error);
    if (error.status === 400) {
      return res.status(400).json({ error: "Invalid JSON request body" });
    }
    if (error.status === 502) {
      return res.status(502).json({ error: error.message || "Upstream SOA service unavailable" });
    }
    return res.status(500).json({ error: "Workflow gateway unavailable" });
  });

  return app;
}

module.exports = { createWorkflowApp };
