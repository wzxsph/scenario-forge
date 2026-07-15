# ScenarioForge v2.0 验证报告

> 验证日期：2026-07-15。除明确写为 fixture 或待验收的项目外，结果均来自本机实际命令。

## 1. 自动化测试与构建

```bash
npm run check
```

实际结果：

```text
node --test: 35 passed / 0 failed
build: dist created
```

覆盖范围：

- 既有编译、Schema/Map/Physics/Observability、固定时间步引擎、指标、trace 和 artifact 回归；
- 车辆水平方向、物理长宽比与 3 种画布宽度渲染契约；
- `data-supply-task/1.0` 固定跨仓字段和 URL fragment round-trip；
- 未批准路由、缺 agentRef、seed 资格 pending、隐藏 synthetic provenance 等阻断；
- 6 个 concrete scenarios 的唯一 ID、参数、验证、run 和终态；
- MetaDrive gap 不得人工 `ACCEPT`，gap acknowledgment 不产生 asset；
- 完整权威报告 fixture + 匹配 agentRef + 任务门槛全部满足 + 人工 `ACCEPT` 才产生 `SimulationScenarioAsset`；碰撞门槛失败时 `ACCEPT` 被阻断；
- MiniMax-M3 模型锁、闭集模板选择、闭集失败聚类和有界修复校验；
- 浏览器源码/构建产物不包含服务端凭据变量。

权威报告成功路径使用的是明确标记的测试 fixture，只验证状态机和契约，不是 MetaDrive 实际运行证据。

## 2. 6 个浏览器 2D 预检实例

实际执行 `runBrowserPrecheck(createDemoSupplyTask())`：

| Concrete scenario | 参数轴 | 终态 | Collision | Min TTC | Max lateral accel | Merge completion | Trace |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| `...-01` | baseline | `PRECHECK_PASSED` | 0 | 2.39s | 1.60m/s² | 76.24m | `9f93e6ff` |
| `...-02` | closure-near | `PRECHECK_PASSED` | 0 | 2.45s | 1.60m/s² | 57.71m | `b20137f9` |
| `...-03` | closure-far | `PRECHECK_PASSED` | 0 | 2.39s | 1.60m/s² | 101.32m | `74cbc37d` |
| `...-04` | cone-spacing-tight | `PRECHECK_PASSED` | 0 | 2.39s | 1.60m/s² | 76.24m | `9f93e6ff` |
| `...-05` | target-gap-near | `PRECHECK_PASSED` | 0 | 2.39s | 1.60m/s² | 76.24m | `b2b73115` |
| `...-06` | target-gap-far | `PRECHECK_PASSED` | 0 | 2.39s | 1.60m/s² | 73.25m | `82113494` |

这些状态只说明简化 2D 契约的四个断言满足。它们不是 MetaDrive 结果、不是目标 `pnc-2026.07.1` 通过结论，也不是道路安全结论。

## 3. MetaDrive runner probe

```bash
npm run runner:probe
```

实际摘要：

```json
{
  "status": "CAPABILITY_GAP",
  "reasonCode": "METADRIVE_MODULE_MISSING",
  "planned": 6,
  "executed": 0,
  "blocked": 6
}
```

这是当前环境的正确业务终态：MetaDrive 未安装，0 个权威 run 发生，6 个实例都有明确 `CAPABILITY_GAP`。UI 只能确认并回传无资产结果；不能点击“接受并发布”。

## 4. MiniMax-M3 真实专项

使用仓库外、用户已授权的服务端环境执行；命令和输出均未打印凭据：

```bash
SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env npm run test:llm
```

第一次专项在失败聚类步骤被闭集 validator 阻断：模型生成的 cluster ID 与初版格式不一致。没有降级为 Mock。S3 修复将 ID 约束改为仍然封闭的 `CLUSTER-1` / `CLUSTER_1` pattern，并强化 Prompt 后重新完整执行。

最终实际结果：

```text
liveLlmSmoke: PASS
model: MiniMax-M3
template: work_zone_lane_merge_v1
schema / map / physics / observability: passed
browserPrecheckOutcome: PASSED
evaluationClaim: NOT_PNC_PASS
closedSchemaClustering: PASS
failureClusters: 2
trace digest: 9f93e6ff
```

请求设置显式 `max_tokens`；模板映射只接受 `templateId + 4 bounded parameters`，失败聚类必须使用所有已给 failure ID 且保持确定性错误码。一次真实专项只证明服务端接口、闭集 validator 与工具调用连通，不证明视觉或生产鲁棒性。ScenarioForge 没有使用 MiniMax-M3 图像理解生成仿真真值。

## 5. HTTP 与静态边界

在 `127.0.0.1:4193` 实际验证：

- `GET /api/status`：200，默认 `mock`；
- `POST /api/compile`：200，返回 10 步供给计划和结构化场景；
- `POST /api/assist`：200，Mock 模式按确定性错误码输出 2 个失败簇；
- `GET /api/runner/status`：200，返回 6/6 `CAPABILITY_GAP`；
- `GET /demo/nuscenes-scene-0061-cam-front-14.jpg`：200，`image/jpeg`；
- 非法意图和闭集错误：422，不生成场景或远端结论；
- CSP 只允许同源脚本、请求和图片；构建只复制 `src/`，不含服务端环境文件。

## 6. 开放数据证据

- UI 使用真实 nuScenes v1.0-mini `scene-0061` CAM_FRONT 帧；
- sample token：`2afb9d32310e4546a71cbe432911eca2`；
- 文件 SHA-256：`df99d43197ac44ec0b538e9d3ef3e35377156be7f5990ad2a518d920de5d99ef`；
- 数据来源、许可与代码 MIT 边界记录在 `DATA_LICENSE.md`；
- lane closure、cone taper、merge gap 始终显示为 `SYNTHETIC DELTA`。

## 7. PC 浏览器验收状态

根任务已在应用内浏览器完成真实 PC 验收：**PASS（权威 runner 仍为明确能力缺口）**。

- `1440×900`：document `scrollWidth=1440`，无水平溢出；真实 seed 图片加载完成，尺寸 `1280×720`；
- `1920×1080`：document `scrollWidth=1920`，无水平溢出；
- Task 摘要、场景属性与事件正文的 computed style 为 13px；状态、ID、单位与 provenance 元数据保留 12px；
- 6 个 concrete scenarios 全部显示 `PRECHECK_PASSED`，同时逐项显示 `MetaDrive · CAPABILITY_GAP`；
- 单例 2D 实际运行至 14.00s：collision 0、min TTC 2.39s、max lateral acceleration 1.60m/s²、merge completed 76.24m、4/4 assertions、trace `9f93e6ff`；
- 画布中的 EGO/LEAD 车身保持水平方向长边，自动化渲染测试同时验证 2.47:1 物理长宽比；
- 回执页在确认缺口前显示 `Asset NOT PUBLISHED`；人工确认后返回 `CAPABILITY_GAP`、0 MetaDrive runs、`ACKNOWLEDGE_CAPABILITY_GAP`，仍无 asset；
- 新 v2 主画布截图已写入 `docs/assets/scenarioforge-v2-1440x900.png`，旧 v1.0 截图继续保留为归档。

字号基线为：页面 14px、正文/表单/按钮/属性 13px、元数据与 Canvas 辅助标注 12px。

## 8. Cloudflare Pages 线上验收

生产体验地址：<https://autoinsight-scenarioforge.pages.dev/>

实际发布命令：

```bash
npm run check
npx wrangler pages deploy dist --project-name=autoinsight-scenarioforge --branch=main
```

实际结果：

- Cloudflare 上传 14 个静态文件并发布生产别名；
- SceneQL 正式站传入的 `TASK-SF-WZ-001` 被正确解析；其 LabelGuard 依赖仍为 `PENDING` 时，界面按契约显示 `SEED_QUALIFICATION_PENDING`，没有绕过门禁；
- 静态 runtime 固定为 `Deterministic Mock`，MetaDrive 显示 `CAPABILITY GAP`，没有把浏览器 2D 预检包装成权威 PNC 结论；
- nuScenes 真实 seed 图片加载完成，浏览器报告 `1280×720`、`complete=true`；
- 1440×900 与 1920×1080 均无横向溢出；交互控件最小计算字号为 13px；
- 线上 Canvas 为横向道路视图，EGO 与 LEAD 的长边方向正确。

## 9. 已知限制

- 当前没有实际 MetaDrive work-zone run，不能声称权威仿真闭环已通过；
- MetaDrive 可导入也不自动代表 adapter 已验证；地图语义和指标桥未验证仍返回 gap；
- 浏览器 2D 是简化运动学预检；
- 当前只有一个施工控制区场景族和 6 个边界实例；
- nuScenes 源数据没有目标 PNC 日志，agent-in-loop 证据必须由未来权威 runner 产生；
- 可发布 asset manifestHash 使用 `sha256:<64 hex>`；它保证内容寻址一致性，但不是发布者签名，企业版仍应增加后端签名与权限审计。
