<div align="center">
  <h1>ScenarioForge</h1>
  <p><strong>已批准仿真供给任务的场景生产与执行编排</strong></p>
  <p>真实种子与合成变化分层；2D 只做预检；MetaDrive 才是权威执行器。</p>
  <p><strong><a href="https://autoinsight-scenarioforge.pages.dev/">打开在线体验</a></strong> · <a href="README.md">English</a></p>
</div>

> Cloudflare 公开版本是显式标注的确定性 Mock，不包含 API Key、不调用 MiniMax-M3，也不会把浏览器预检结果包装成权威 PNC 证据。

## 产品闭环

```mermaid
flowchart LR
    A["SceneQL 批准 DataSupplyTask"] --> B["任务 / 依赖预检"]
    B --> C["REAL SEED + SYNTHETIC DELTA"]
    C --> D["6 个 concrete scenarios"]
    D --> E["Browser 2D deterministic precheck"]
    E --> F["MetaDrive authoritative runs"]
    F --> G["人工接受"]
    G --> H["DataSupplyResult + SimulationScenarioAsset"]
```

当前唯一场景族是城市主干道临时施工控制区的右侧车道封闭与向左合流。默认演示任务绑定 `DEM-WZ-001@1.0`、`TASK-SF-WZ-001` 与 nuScenes v1.0-mini `scene-0061`。开放数据帧只作为可追溯 `REAL SEED`；车道封闭、锥桶间距和目标间隙变化均明确标记为 `SYNTHETIC DELTA`，不声称它们存在于源数据中。

![nuScenes scene-0061 CAM_FRONT 真实开放数据种子](src/demo/nuscenes-scene-0061-cam-front-14.jpg)

![ScenarioForge v2 主画布：真实种子、合成变化与 MetaDrive 能力缺口](docs/assets/scenarioforge-v2-1440x900.png)

## 当前可验证能力

- 接收并校验 `data-supply-task/1.0`；只处理人工已批准的 `SIMULATION` 路由；
- 校验 Demand、消费模型、真实种子、LabelGuard 资格依赖、合成变化、预算与回传地址；
- 将批准模板展开为 6 个有界 concrete scenarios；
- 对 6 个实例执行确定性浏览器 2D 预检，并为每个实例产生明确终态；
- 支持 `scenario_only` 与 `agent_in_loop`；前者只称为 `reference-controller execution sanity`；
- 提供 MetaDrive runner profile、环境探测 CLI 与权威报告校验；
- 仅当 MetaDrive 报告完整且人工 `ACCEPT` 时发布 `SimulationScenarioAsset`；
- 当前环境未安装 MetaDrive 时返回 `CAPABILITY_GAP`，回执没有 `assetRef`，不会把 2D 结果冒充 PNC 通过。

## 本地运行

要求 Node.js 20 或更高版本，无浏览器运行依赖。

```bash
npm install
npm run dev
```

打开 <http://127.0.0.1:4173>。默认体验使用显式标记的确定性 Mock；启动后会自动运行 6 个浏览器预检实例。

验证命令：

```bash
npm run check
npm run runner:probe
npm run preview
```

`npm run runner:probe` 的 `CAPABILITY_GAP` 是可审计业务终态，不等于测试失败；它表示本机没有发生 MetaDrive 权威运行。

## Cloudflare Pages 部署

`npm run build` 将静态产物写入 `dist/`。构建时会把运行时标记从 `node` 改为 `static`，因此浏览器会固定使用确定性 Mock，并将权威 runner 记录为未连接，不会产生失败的 `/api/*` 请求。`src/_headers` 提供线上安全响应头。

建议的 Pages 配置：

| 配置项 | 值 |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js | 20 或更高 |
| Runtime secrets | 无 |

公开 Pages 项目不得配置 `OPENAI_*`、`SCENARIOFORGE_LLM_*` 或私有环境文件。远端模型和权威 runner adapter 应位于经过认证的服务端边界后，不属于这个静态展示版本。

## MiniMax-M3 专项

MiniMax-M3 只在 Node 服务端执行批准模板映射和有界参数提议。响应必须是闭集 JSON，未注册字段、未知模板、越界参数、超时或请求失败都会阻断；浏览器不接收密钥，也不会在远端失败时静默降级成 Mock。

```bash
SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env \
SCENARIOFORGE_AI_MODE=remote \
npm run dev

SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env npm run test:llm
```

服务端兼容 `OPENAI_API_KEY`、`OPENAI_BASE_URL`、`OPENAI_MODEL`，但模型闭集固定为 `MiniMax-M3`（大小写不敏感）。一次真实模型 smoke 只验证接口、闭集与工具链连通，不证明视觉或生产鲁棒性。MiniMax-M3 不产生地图、轨迹、碰撞、TTC、覆盖或 PNC 通过事实。

## 跨产品契约

SceneQL 可通过 URL fragment 或 JSON 文件传递公开演示任务；fragment 不会被发送给静态服务器。企业部署应改为后端签名 Task Reference。

| 边界对象 | 固定版本 | ScenarioForge 责任 |
| --- | --- | --- |
| 入口 | `data-supply-task/1.0` | 任务、路由、依赖和预算预检 |
| Provider spec | `simulation-supply-task/1.0` | 种子、合成变化、覆盖轴、评测目标 |
| Runner report | `runner-execution-report/1.0` | 验证 MetaDrive 身份、`agentRef` 与 6 个 run |
| Provider result | `simulation-supply-result/1.0` | 计划/执行/阻断统计与限制 |
| 回执 | `data-supply-result/1.0` | 回传 SceneQL；缺口时不发布资产 |
| 资产 | `simulation-scenario-asset/1.0` | 绑定 seed/delta、runner、agent、run 与人工决策 |

## 能力边界

- 浏览器 2D 引擎是产品闭环预检器，不是 MetaDrive、真实车辆动力学模型或安全认证工具；
- `PRECHECK_PASSED` 只说明当前简化契约下四个断言满足，不代表目标 PNC 通过；
- 当前自有 `ScenarioSpec DSL 1.0` 不声明 ASAM OpenSCENARIO 或 CARLA 兼容；
- 无 `agentRef` 时只能产出 scenario execution sanity，不能声称算法回归通过；
- nuScenes 源数据没有本演示所需的临时车道封闭真值和目标 PNC 日志，因此相关条件必须由仿真供给而不是从图像臆测。

详细产品方案见 [docs/product-solution.md](docs/product-solution.md)，实际验证记录见 [docs/test-report.md](docs/test-report.md)，开放数据边界见 [DATA_LICENSE.md](DATA_LICENSE.md)。源码与原创文档采用 [MIT License](LICENSE)。
