require("dotenv").config();

const { createOrdersApp } = require("./orders-app");
const app = createOrdersApp();
const port = Number(process.env.ORDERS_PORT || 3002);

app.listen(port, () => {
  console.log(`Order API listening on http://localhost:${port}`);
});
