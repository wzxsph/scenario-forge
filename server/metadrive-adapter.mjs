import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  createConcreteScenarioPlan,
  createMetaDriveCapabilityGap,
} from "../src/domain/supply.js";

const execFileAsync = promisify(execFile);

export async function probeMetaDrive(options = {}) {
  const python = options.python ?? process.env.SCENARIOFORGE_PYTHON ?? "python3";
  try {
    const { stdout } = await execFileAsync(
      python,
      ["-c", "import importlib.metadata as m; import metadrive; print(m.version('metadrive'))"],
      { timeout: options.timeoutMs ?? 5000, windowsHide: true },
    );
    return {
      available: true,
      python,
      version: stdout.trim() || "unknown",
      code: "METADRIVE_MODULE_AVAILABLE",
      message: "MetaDrive module is importable.",
    };
  } catch (error) {
    return {
      available: false,
      python,
      version: null,
      code: error.code === "ENOENT" ? "PYTHON_EXECUTABLE_MISSING" : "METADRIVE_MODULE_MISSING",
      message: "MetaDrive is not importable in the configured Python environment.",
    };
  }
}

export async function inspectAuthoritativeRunner(task, options = {}) {
  const plan = createConcreteScenarioPlan(task);
  const probe = await probeMetaDrive(options);
  if (!probe.available) return createMetaDriveCapabilityGap(plan, probe);

  // Importability is not execution evidence. The work-zone map compiler and its
  // metric bridge must be validated before this adapter may emit COMPLETED.
  return createMetaDriveCapabilityGap(plan, {
    version: probe.version,
    code: "METADRIVE_WORKZONE_ADAPTER_NOT_VALIDATED",
    message: "MetaDrive is installed, but the work-zone map/metric adapter has not completed validation.",
  });
}
