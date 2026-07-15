<div align="center">
  <h1>ScenarioForge</h1>
  <p><strong>Governed scenario production and execution orchestration for approved simulation-supply tasks</strong></p>
  <p>Real seeds and synthetic deltas stay separate. Browser 2D is a precheck. MetaDrive is the authoritative runner.</p>
  <p><strong><a href="https://autoinsight-scenarioforge.pages.dev/">Launch the live demo</a></strong> · <a href="README.zh-CN.md">中文文档</a></p>
</div>

> The public Cloudflare build is an explicitly labelled, deterministic Mock. It contains no API key, does not call MiniMax-M3, and never presents browser precheck results as authoritative PNC evidence.

## Product loop

```mermaid
flowchart LR
    A["SceneQL-approved DataSupplyTask"] --> B["Task and dependency preflight"]
    B --> C["REAL SEED + SYNTHETIC DELTA"]
    C --> D["Six concrete scenarios"]
    D --> E["Deterministic browser 2D precheck"]
    E --> F["Authoritative MetaDrive runs"]
    F --> G["Human acceptance"]
    G --> H["DataSupplyResult + SimulationScenarioAsset"]
```

The current product supports one scenario family: a right-lane closure and left merge in a temporary work zone on an urban arterial. The default demonstration binds `DEM-WZ-001@1.0`, `TASK-SF-WZ-001`, and nuScenes v1.0-mini `scene-0061`. The open-data frame is a traceable `REAL SEED`; lane closure, cone-spacing, and target-gap variations are explicitly marked `SYNTHETIC DELTA` and are not claimed to exist in the source data.

![nuScenes scene-0061 CAM_FRONT real open-data seed](src/demo/nuscenes-scene-0061-cam-front-14.jpg)

![ScenarioForge v2 workspace: real seed, synthetic delta, and MetaDrive capability gap](docs/assets/scenarioforge-v2-1440x900.png)

## Verifiable capabilities

- Accepts and validates `data-supply-task/1.0`, while processing only human-approved `SIMULATION` routes.
- Checks the demand, consumer model, real seed, LabelGuard qualification dependency, synthetic deltas, budget, and return reference.
- Expands one approved template into six bounded concrete scenarios.
- Executes a deterministic browser 2D precheck for all six instances, each with an explicit terminal state.
- Supports `scenario_only` and `agent_in_loop`; the former is disclosed only as `reference-controller execution sanity`.
- Provides a MetaDrive runner profile, an environment-probe CLI, and authoritative-report validation.
- Publishes `SimulationScenarioAsset` only after a complete MetaDrive report and a human `ACCEPT` decision.
- Returns `CAPABILITY_GAP` with no `assetRef` when MetaDrive is unavailable, rather than presenting 2D output as a PNC pass.

## Run locally

Requires Node.js 20 or newer. The browser build has no runtime dependency.

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:4173>. The default experience uses the explicitly labelled deterministic Mock and automatically runs the six browser precheck instances after startup.

Verification commands:

```bash
npm run check
npm run runner:probe
npm run preview
```

`npm run runner:probe` returning `CAPABILITY_GAP` is an auditable business terminal state, not a test failure. It means no authoritative MetaDrive run occurred on that machine.

## Cloudflare Pages deployment

The static artifact is written to `dist/` by `npm run build`. During that build, the runtime marker is changed from `node` to `static`; the browser therefore stays on the deterministic Mock path and records the authoritative runner as disconnected without making failing `/api/*` requests. `src/_headers` supplies the production security headers.

Recommended Pages settings:

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js | 20 or newer |
| Runtime secrets | None |

Do not configure `OPENAI_*`, `SCENARIOFORGE_LLM_*`, or a private environment file in the public Pages project. Remote-model and authoritative-runner adapters belong behind an authenticated server boundary; they are not part of this static showcase.

## MiniMax-M3 validation track

MiniMax-M3 is used only on the Node server to map an approved template and propose bounded parameters. Its response must be closed-set JSON. Unregistered fields, unknown templates, out-of-range values, timeouts, and request failures all fail closed. The browser never receives the key, and a remote failure is never silently relabelled as Mock success.

```bash
SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env \
SCENARIOFORGE_AI_MODE=remote \
npm run dev

SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env npm run test:llm
```

The server accepts the `OPENAI_API_KEY`, `OPENAI_BASE_URL`, and `OPENAI_MODEL` aliases, while the model allowlist is fixed to `MiniMax-M3` (case-insensitive). A live-model smoke test validates only endpoint connectivity, closed-set output, and tool-chain integration. It does not establish visual or production robustness. MiniMax-M3 never produces map, trajectory, collision, TTC, coverage, or PNC-pass facts.

## Cross-product contracts

SceneQL can pass the public demonstration task through a URL fragment or JSON file. A fragment is not sent to the static server. An enterprise deployment should replace this mechanism with a signed backend Task Reference.

| Boundary object | Fixed version | ScenarioForge responsibility |
| --- | --- | --- |
| Inbound task | `data-supply-task/1.0` | Validate task, route, dependencies, and budget |
| Provider spec | `simulation-supply-task/1.0` | Bind seed, synthetic deltas, coverage axes, and evaluation target |
| Runner report | `runner-execution-report/1.0` | Verify MetaDrive identity, `agentRef`, and six runs |
| Provider result | `simulation-supply-result/1.0` | Report planned, executed, and blocked totals plus limitations |
| Return receipt | `data-supply-result/1.0` | Return to SceneQL; publish no asset when a capability gap exists |
| Asset | `simulation-scenario-asset/1.0` | Bind seed/delta, runner, agent, run, and human decision |

## Capability boundaries

- The browser 2D engine is a product-loop prechecker, not MetaDrive, a production vehicle-dynamics model, or a safety-certification tool.
- `PRECHECK_PASSED` means that four assertions passed under the current simplified contract; it does not mean the target PNC passed.
- The in-house `ScenarioSpec DSL 1.0` does not claim compatibility with ASAM OpenSCENARIO or CARLA.
- Without an `agentRef`, the system can produce only scenario execution sanity, not an algorithm-regression claim.
- The nuScenes source data has neither the temporary-lane-control ground truth nor target-PNC logs required by this demonstration. Those conditions must be supplied through simulation instead of inferred from an image.

See the [product solution](docs/product-solution.md), [test report](docs/test-report.md), and [open-data boundary](DATA_LICENSE.md) for implementation evidence. Source code and original public documentation are licensed under the [MIT License](LICENSE).
