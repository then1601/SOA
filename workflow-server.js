require("dotenv").config();

const { createWorkflowApp } = require("./workflow-app");
const app = createWorkflowApp();
const port = Number(process.env.WORKFLOW_PORT || 3004);

app.listen(port, () => {
  console.log(`Sales Workflow & Client listening on http://localhost:${port}`);
});
