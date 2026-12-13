const { spawn } = require("node:child_process");

const services = [
  { name: "auth", script: "server.js" },
  { name: "products", script: "products-server.js" },
  { name: "orders", script: "orders-server.js" },
  { name: "reports", script: "reports-server.js" },
  { name: "workflow", script: "workflow-server.js" }
];

const children = services.map(({ name, script }) => {
  const child = spawn(process.execPath, [script], {
    stdio: ["ignore", "pipe", "pipe"]
  });

  child.stdout.on("data", (chunk) => {
    process.stdout.write(`[${name}] ${chunk}`);
  });
  child.stderr.on("data", (chunk) => {
    process.stderr.write(`[${name}] ${chunk}`);
  });
  child.on("exit", (code) => {
    console.log(`[${name}] exited with code ${code}`);
  });

  return child;
});

function shutdown() {
  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
