<div align="center">
  <p><code>GOVERNED SIMULATION SUPPLY</code></p>
  <h1>ScenarioForge</h1>
  <p><strong>Turn an approved simulation demand into traceable scenarios, executable evidence, and a governed return receipt.</strong></p>
  <p>Keep the real seed, synthetic change, browser precheck, and authoritative run visibly separate—at every step.</p>
  <p>
    <a href="https://autoinsight-scenarioforge.pages.dev/"><strong>▶ OPEN THE LIVE WORKBENCH</strong></a>
    &nbsp;·&nbsp;
    <a href="README.zh-CN.md">中文文档</a>
    &nbsp;·&nbsp;
    <a href="docs/product-solution.md">Product brief</a>
    &nbsp;·&nbsp;
    <a href="docs/test-report.md">Test evidence</a>
  </p>
  <p>
    <kbd>REAL SEED</kbd>
    &nbsp;＋&nbsp;
    <kbd>SYNTHETIC DELTA</kbd>
    &nbsp;→&nbsp;
    <kbd>2D PRECHECK</kbd>
    &nbsp;→&nbsp;
    <kbd>AUTHORITATIVE RUN</kbd>
  </p>
</div>

<table>
  <tr>
    <td align="center" width="25%"><strong>1 approved route</strong><br><sub>SIMULATION only</sub></td>
    <td align="center" width="25%"><strong>6 bounded scenarios</strong><br><sub>one governed family</sub></td>
    <td align="center" width="25%"><strong>6 / 6 prechecks</strong><br><sub>deterministic browser runs</sub></td>
    <td align="center" width="25%"><strong>0 false assets</strong><br><sub>fail closed on runner gaps</sub></td>
  </tr>
</table>

<p align="center">
  <a href="https://autoinsight-scenarioforge.pages.dev/">
    <img src="docs/assets/scenarioforge-v2-1440x900.png" width="1440" alt="ScenarioForge v2 production workbench at 1440 by 900 showing the approved task, real nuScenes seed, synthetic deltas, six browser prechecks, and the MetaDrive capability gap">
  </a>
</p>
<p align="center"><sub>Actual product capture · 1440 × 900 · click the image to open the live Cloudflare Pages demo</sub></p>

> **Public-demo boundary.** The hosted build is an explicitly labelled deterministic Mock. It contains no API key, does not call MiniMax-M3, and never presents a browser precheck as authoritative PNC evidence.

## The product decision

Simulation supply is not “generate a scene and call it done.” A data team must prove which demand was approved, where a seed came from, what was synthesized, what actually ran, which agent version was evaluated, and who accepted the result. ScenarioForge makes that chain inspectable before an asset can enter a regression set.

<table>
  <tr>
    <th align="left">For</th>
    <th align="left">Decision supported</th>
    <th align="left">Product control</th>
  </tr>
  <tr>
    <td><strong>Simulation engineer</strong></td>
    <td>Is this job executable on the qualified runner?</td>
    <td>Template bounds, preflight, six concrete plans, runner capability</td>
  </tr>
  <tr>
    <td><strong>PNC owner</strong></td>
    <td>Does this evidence apply to my exact model version?</td>
    <td><code>agentRef</code>, acceptance criteria, report lineage, human decision</td>
  </tr>
  <tr>
    <td><strong>Data platform owner</strong></td>
    <td>May this result be published and reused?</td>
    <td>Demand/route gate, provenance, receipt, optional asset reference</td>
  </tr>
</table>

## Simulation supply line

<table>
  <tr>
    <td align="center" width="30%">
      <sub>01 · INTAKE</sub><br>
      <strong>Approved task</strong><br>
      <code>data-supply-task/1.0</code><br>
      <sub>Human-approved SIMULATION route</sub>
    </td>
    <td align="center" width="5%">➜</td>
    <td align="center" width="30%">
      <sub>02 · PREFLIGHT</sub><br>
      <strong>Qualify dependencies</strong><br>
      Seed · label · model · budget<br>
      <sub>Any unresolved gate blocks execution</sub>
    </td>
    <td align="center" width="5%">➜</td>
    <td align="center" width="30%">
      <sub>03 · PLAN</sub><br>
      <strong>Expand six scenarios</strong><br>
      Approved template + bounded axes<br>
      <sub>Unique IDs and explicit provenance</sub>
    </td>
  </tr>
  <tr>
    <td></td><td></td><td></td><td></td><td align="center">▼</td>
  </tr>
  <tr>
    <td align="center">
      <sub>06 · RETURN</sub><br>
      <strong>Issue governed receipt</strong><br>
      Result + limitations + optional asset<br>
      <sub>No authoritative run, no assetRef</sub>
    </td>
    <td align="center">◀</td>
    <td align="center">
      <sub>05 · DECIDE</sub><br>
      <strong>Human acceptance gate</strong><br>
      ACCEPT or acknowledge the gap<br>
      <sub>Decision is bound to the exact report</sub>
    </td>
    <td align="center">◀</td>
    <td align="center">
      <sub>04 · EXECUTE</sub><br>
      <strong>Precheck, then runner</strong><br>
      Browser 2D → MetaDrive<br>
      <sub>Capability and execution states stay distinct</sub>
    </td>
  </tr>
</table>

The implemented family is a **right-lane closure with a left merge in a temporary work zone on an urban arterial**. The demonstration binds `DEM-WZ-001@1.0`, `TASK-SF-WZ-001`, and nuScenes v1.0-mini `scene-0061`.

## Evidence ladder

<div align="center">
  <p><strong>PROVENANCE IS ADDITIVE; CLAIMS ARE NOT INTERCHANGEABLE</strong></p>
</div>

<table>
  <tr>
    <td align="center" width="22%"><kbd>01</kbd><br><strong>REAL SEED</strong><br><sub>Observed source context</sub></td>
    <td align="center" width="4%">＋</td>
    <td align="center" width="22%"><kbd>02</kbd><br><strong>SYNTHETIC DELTA</strong><br><sub>Declared scenario change</sub></td>
    <td align="center" width="4%">➜</td>
    <td align="center" width="22%"><kbd>03</kbd><br><strong>2D PRECHECK</strong><br><sub>Cheap deterministic filter</sub></td>
    <td align="center" width="4%">➜</td>
    <td align="center" width="22%"><kbd>04</kbd><br><strong>AUTHORITATIVE RUN</strong><br><sub>Qualified runner + exact agent</sub></td>
  </tr>
</table>

<table>
  <tr>
    <th>Layer</th>
    <th>What ScenarioForge records</th>
    <th>What it may support</th>
    <th>What it must not claim</th>
  </tr>
  <tr>
    <td><strong>REAL SEED</strong></td>
    <td>nuScenes source, scene/sample identity, file digest and licence</td>
    <td>Traceable visual context</td>
    <td>That a lane closure or target-PNC event existed in the source</td>
  </tr>
  <tr>
    <td><strong>SYNTHETIC DELTA</strong></td>
    <td>Lane closure, cone spacing, target gap and bounded parameter source</td>
    <td>A reproducible scenario specification</td>
    <td>Ground truth observed by the collection vehicle</td>
  </tr>
  <tr>
    <td><strong>2D PRECHECK</strong></td>
    <td>Collision, TTC, lateral acceleration, merge completion and trace digest</td>
    <td>Whether the simplified contract is worth sending to a runner</td>
    <td>MetaDrive success, safety certification or a PNC pass</td>
  </tr>
  <tr>
    <td><strong>AUTHORITATIVE RUN</strong></td>
    <td>MetaDrive/adapter/map versions, <code>agentRef</code>, six run IDs, metrics and traces</td>
    <td>Human review against the approved acceptance criteria</td>
    <td>Any result when the adapter, report or agent binding is incomplete</td>
  </tr>
</table>

### The real open-data seed

<table>
  <tr>
    <td width="64%">
      <img src="src/demo/nuscenes-scene-0061-cam-front-14.jpg" width="820" alt="Real nuScenes v1.0-mini scene-0061 CAM_FRONT frame used as the traceable ScenarioForge seed">
    </td>
    <td width="36%" valign="top">
      <p><strong>nuScenes v1.0-mini · scene-0061</strong></p>
      <p><code>CAM_FRONT</code> frame 14<br><code>1280 × 720</code></p>
      <p><strong>Sample token</strong><br><code>2afb9d32310e4546a71cbe432911eca2</code></p>
      <p><strong>Integrity</strong><br>SHA-256 is recorded in <a href="DATA_LICENSE.md">DATA_LICENSE.md</a>.</p>
      <p><strong>Boundary</strong><br>The image is a seed—not temporary-lane-control ground truth and not target-PNC evidence.</p>
    </td>
  </tr>
</table>

## Honest current state

<table>
  <tr>
    <th align="left">Stage</th>
    <th align="center">Actual result</th>
    <th align="left">Interpretation</th>
  </tr>
  <tr>
    <td>Browser 2D precheck</td>
    <td align="center"><strong>6 / 6 <code>PRECHECK_PASSED</code></strong></td>
    <td>Four simplified assertions passed for each bounded instance.</td>
  </tr>
  <tr>
    <td>Authoritative MetaDrive run</td>
    <td align="center"><strong>0 / 6 · <code>CAPABILITY_GAP</code></strong></td>
    <td>MetaDrive is unavailable in the verified environment; no authoritative run occurred.</td>
  </tr>
  <tr>
    <td>Published scenario asset</td>
    <td align="center"><strong>0 · NOT PUBLISHED</strong></td>
    <td>The product fails closed and returns a limitation-bearing receipt without <code>assetRef</code>.</td>
  </tr>
</table>

This is intentional product behaviour—not a cosmetic fallback. A complete authoritative report fixture tests the state machine, but is explicitly excluded from real-run evidence.

## AI, tools, and human authority

<table>
  <tr>
    <th align="left">Actor</th>
    <th align="left">Allowed responsibility</th>
    <th align="left">Hard boundary</th>
  </tr>
  <tr>
    <td><strong>MiniMax-M3</strong></td>
    <td>Map an approved demand to a registered template, propose bounded parameters, cluster deterministic failure codes, draft reproduction steps</td>
    <td>Cannot create map, trajectory, collision, TTC, coverage, runner-state, PASS/FAIL, or publication facts</td>
  </tr>
  <tr>
    <td><strong>Deterministic tools</strong></td>
    <td>Schema, map and physics checks; fixed-step 2D precheck; report validation; metric recomputation; capability probe</td>
    <td>Browser 2D remains a precheck and cannot impersonate MetaDrive</td>
  </tr>
  <tr>
    <td><strong>Human owner</strong></td>
    <td>Approve the upstream route, own acceptance criteria, accept a complete authoritative report, acknowledge gaps</td>
    <td>Cannot accept when <code>agentRef</code>, criteria, lineage, or runner qualification does not match</td>
  </tr>
</table>

The public site never calls the model. The optional server-side MiniMax-M3 track accepts closed-set JSON only and fails closed on unknown fields, out-of-range values, timeouts, or request failures. ScenarioForge does **not** use visual-language output to create simulation truth.

## Try the guided path

1. Open the [live workbench](https://autoinsight-scenarioforge.pages.dev/) and review the approved inbound task and dependencies.
2. Inspect the nuScenes `REAL SEED`, then compare it with the separately declared `SYNTHETIC DELTA` parameters.
3. Review the six concrete scenarios and their deterministic browser-precheck traces.
4. Continue to the runner stage: the verified public environment reports MetaDrive `CAPABILITY_GAP` for all six.
5. Acknowledge the gap and inspect the returned `DataSupplyResult`: zero authoritative executions and no published asset.

## Contract surface

| Boundary object | Fixed version | ScenarioForge responsibility |
| --- | --- | --- |
| Inbound task | `data-supply-task/1.0` | Validate task, route, dependencies, and budget |
| Provider spec | `simulation-supply-task/1.0` | Bind seed, synthetic deltas, coverage axes, and evaluation target |
| Runner report | `runner-execution-report/1.0` | Verify MetaDrive identity, `agentRef`, and all six runs |
| Provider result | `simulation-supply-result/1.0` | Report planned, executed, and blocked totals plus limitations |
| Return receipt | `data-supply-result/1.0` | Return to SceneQL; publish no asset while a capability gap exists |
| Asset | `simulation-scenario-asset/1.0` | Bind seed/delta, runner, agent, run, and human decision |

SceneQL can pass the public demonstration task through a URL fragment or JSON file. The fragment is not sent to the static server. An enterprise deployment should replace it with an authenticated, signed Task Reference.

## Run and verify

<details open>
<summary><strong>Local deterministic showcase</strong></summary>

Requires Node.js 20 or newer. The browser build has no runtime dependency.

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:4173>. The default experience is explicitly labelled `Deterministic Mock` and automatically runs all six browser prechecks.

```bash
npm run check
npm run runner:probe
npm run preview
```

The current suite reports **36 passed / 0 failed** and creates `dist/`. `npm run runner:probe` returning `CAPABILITY_GAP` is an auditable business terminal state: it means no authoritative MetaDrive run occurred on that machine.

</details>

<details>
<summary><strong>Optional MiniMax-M3 server track</strong></summary>

```bash
SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env \
SCENARIOFORGE_AI_MODE=remote \
npm run dev

SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env npm run test:llm
```

The server accepts the `OPENAI_API_KEY`, `OPENAI_BASE_URL`, and `OPENAI_MODEL` aliases, while the allowlist is fixed to `MiniMax-M3` (case-insensitive). A live smoke test verifies endpoint connectivity, closed-set output, and tool-chain integration only; it does not establish visual or production robustness. The key never enters the browser bundle.

</details>

<details>
<summary><strong>Cloudflare Pages</strong></summary>

`npm run build` writes the static artifact to `dist/` and marks the runtime as `static`. The hosted browser remains on the deterministic path, records the authoritative runner as disconnected, and makes no failing `/api/*` request. `src/_headers` supplies production security headers.

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js | 20 or newer |
| Runtime secrets | None |

Do not configure `OPENAI_*`, `SCENARIOFORGE_LLM_*`, or private environment files in the public Pages project. Remote-model and authoritative-runner adapters belong behind an authenticated server boundary.

</details>

## Capability boundaries

- The browser 2D engine is a product-loop prechecker—not MetaDrive, a production vehicle-dynamics model, or a safety-certification tool.
- `PRECHECK_PASSED` means four assertions passed under the simplified contract; it does not mean the target PNC passed.
- The in-house `ScenarioSpec DSL 1.0` does not claim compatibility with ASAM OpenSCENARIO or CARLA.
- Without an `agentRef`, ScenarioForge can produce only `reference-controller execution sanity`, not an algorithm-regression claim.
- The nuScenes seed has neither temporary-lane-control ground truth nor target-PNC logs. Those conditions must be supplied through simulation, not inferred from the image.

---

<div align="center">
  <p><strong>Inspect the demand. Preserve provenance. Publish only earned evidence.</strong></p>
  <p>
    <a href="https://autoinsight-scenarioforge.pages.dev/">Live demo</a>
    · <a href="docs/product-solution.md">Product solution</a>
    · <a href="docs/test-report.md">Verification report</a>
    · <a href="DATA_LICENSE.md">Open-data notice</a>
  </p>
  <p><sub>Source code and original public documentation are licensed under the <a href="LICENSE">MIT License</a>.</sub></p>
</div>
