import { readFile } from "node:fs/promises";
import {
  createDemoSupplyTask,
  validateDataSupplyTask,
} from "../src/domain/supply.js";
import { inspectAuthoritativeRunner } from "../server/metadrive-adapter.mjs";

const taskFlag = process.argv.indexOf("--task");
let task = createDemoSupplyTask();
if (taskFlag >= 0) {
  const filePath = process.argv[taskFlag + 1];
  if (!filePath) throw new Error("--task requires a JSON file path.");
  task = JSON.parse(await readFile(filePath, "utf8"));
}

const validation = validateDataSupplyTask(task);
if (!validation.valid) {
  console.log(JSON.stringify({ status: "TASK_BLOCKED", validation }, null, 2));
  process.exitCode = 2;
} else {
  const report = await inspectAuthoritativeRunner(task);
  console.log(JSON.stringify(report, null, 2));
}
