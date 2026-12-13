const express = require("express");
const swaggerUi = require("swagger-ui-express");
const createAuthMiddleware = require("./auth-middleware");
const supabase = require("./supabase");
const { createOrdersStore } = require("./orders-store");
const { createProductsClient } = require("./products-client");
const { createOrdersController } = require("./orders-controller");
const { ordersSpec } = require("./swagger");

function createOrdersApp(
  authClient = supabase,
  store = createOrdersStore,
  productsClient = createProductsClient()
) {
  const app = express();
  const authenticateToken = createAuthMiddleware(authClient);
  const orders = createOrdersController(store, productsClient);

  app.use(express.json());
  app.get("/api-docs/openapi.json", (req, res) => res.json(ordersSpec));
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(ordersSpec));

  app.use("/orders", authenticateToken);
  app.get("/orders", orders.listOrders);
  app.post("/orders", orders.createOrder);
  app.get("/orders/:id", orders.getOrder);
  app.put("/orders/:id", orders.updateOrder);
  app.delete("/orders/:id", orders.deleteOrder);

  app.use("/order_items", authenticateToken);
  app.get("/order_items", orders.listOrderItems);
  app.post("/order_items", orders.createOrderItem);
  app.get("/order_items/:id", orders.getOrderItem);
  app.put("/order_items/:id", orders.updateOrderItem);
  app.delete("/order_items/:id", orders.deleteOrderItem);

  app.use((error, req, res, next) => {
    console.error(error);
    if (error.status === 400) {
      return res.status(400).json({ error: "Invalid JSON request body" });
    }
    if (error.status === 401) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
    if (error.status === 502) {
      return res.status(502).json({ error: "Product service unavailable" });
    }
    return res.status(500).json({ error: "Order service unavailable" });
  });

  return app;
}

module.exports = { createOrdersApp };
