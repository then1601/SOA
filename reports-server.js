require("dotenv").config();

const { createReportsApp } = require("./reports-app");
const app = createReportsApp();
const port = Number(process.env.REPORTS_PORT || 3003);

app.listen(port, () => {
  console.log(`Reporting API listening on http://localhost:${port}`);
});
