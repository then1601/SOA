const express = require("express");
const swaggerUi = require("swagger-ui-express");
const createAuthMiddleware = require("./auth-middleware");
const supabase = require("./supabase");
const { createReportsStore } = require("./reports-store");
const { createProductsClient } = require("./products-client");
const { createOrdersClient } = require("./orders-client");
const { createReportsController } = require("./reports-controller");
const { reportsSpec } = require("./swagger");

function createReportsApp(
  authClient = supabase,
  store = createReportsStore,
  productsClient = createProductsClient(),
  ordersClient = createOrdersClient()
) {
  const app = express();
  const authenticateToken = createAuthMiddleware(authClient);
  const reports = createReportsController(store, productsClient, ordersClient);

  app.use(express.json());
  app.get("/api-docs/openapi.json", (req, res) => res.json(reportsSpec));
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(reportsSpec));

  app.use("/reports", authenticateToken);
  app.get("/reports/products", reports.listProductReports);
  app.get("/reports/products/:id", reports.getProductReport);
  app.post("/reports/products", reports.createProductReport);
  app.delete("/reports/products/:id", reports.deleteProductReport);

  app.get("/reports/orders", reports.listOrderReports);
  app.get("/reports/orders/:id", reports.getOrderReport);
  app.post("/reports/orders", reports.createOrderReport);
  app.delete("/reports/orders/:id", reports.deleteOrderReport);

  app.use((error, req, res, next) => {
    console.error(error);
    if (error.status === 400) {
      return res.status(400).json({ error: "Invalid JSON request body" });
    }
    if (error.status === 401) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
    if (error.status === 502) {
      return res.status(502).json({ error: error.message || "Upstream service unavailable" });
    }
    return res.status(500).json({ error: "Reporting service unavailable" });
  });

  return app;
}

module.exports = { createReportsApp };
