# ScenarioForge 公开产品方案

## 1. 产品定位

ScenarioForge 不是自然语言生成场景的通用 Agent，而是数据供给链中的仿真路线执行器。上游 SceneQL 先完成需求甄别并批准 `SIMULATION` 路由；ScenarioForge 再把真实场景种子、显式合成变化、覆盖预算和目标算法版本编排成可执行、可审计的仿真资产。

首期只处理“临时施工控制区车道封闭与向左合流”一个场景族。

## 2. 为什么这个环节需要产品化

数据部门面对的不是“写一条 Prompt”，而是如何在有限算力下，把被批准的需求稳定转成可交付证据：

1. 路采数据可能提供施工上下文，却没有目标 PNC 版本的闭环响应；
2. 稀有、危险或反事实条件不适合依赖新路采；
3. 同一需求需要被拆成有界参数轴，而不是交给大模型自由组合；
4. 2D 快速检查、权威仿真、人工接受和资产发布必须有不同证据等级；
5. 旧种子、模型版本、runner 环境和运行结果必须可追溯。

因此产品价值是缩短“已批准需求 → 首个可接受仿真资产”的时间，并减少无效运行和证据口径混乱。

## 3. 用户与责任

| 角色 | 核心工作 | 产品提供 |
| --- | --- | --- |
| 场景工程师 | 将批准需求映射为模板与参数空间 | Seed/Delta 边界、6 实例计划、预检证据 |
| 仿真测试工程师 | 管理 runner 能力和运行 | MetaDrive profile、明确缺口、run lineage |
| PNC 算法负责人 | 确认 agent 版本与验收门槛 | agentRef 强绑定、结构化指标、人工接受 |
| 数据产品经理 | 协调供给路线与回执 | Demand/Task/Result 全链路、状态和限制 |

## 4. 业务主流程

```text
DataSupplyTask
  → Task preflight
  → REAL SEED + SYNTHETIC DELTA
  → ParameterSpace / 6 ConcreteScenarioSpec
  → Browser 2D precheck
  → MetaDrive authoritative execution
  → Human decision
  → DataSupplyResult
  → SimulationScenarioAsset（仅 ACCEPT）
```

状态语义严格分层：

- `PRECHECK_PASSED`：简化 2D 契约的断言满足；
- `CAPABILITY_GAP`：权威 runner 未运行，不能发布资产；
- `ACCEPTED`：MetaDrive 报告完整且人工接受；
- `REWORK / REJECTED`：权威证据存在但未被接受。

人工接受也不能越过任务门槛：系统会用 `DataSupplyTask.acceptanceCriteria` 重新计算 `collision_count` 与 `merge_completion_rate`；任一条件不满足时 `ACCEPT` 被阻断，只能返工或拒绝。

## 5. 真实种子与合成变化

默认演示使用 nuScenes v1.0-mini `scene-0061` 的真实 CAM_FRONT 帧与 sample token 作为 `REAL SEED`。它提供可追溯道路施工上下文，但不提供以下事实：

- 临时车道封闭的可行驶区域真值；
- 本项目构造的锥桶渐变几何；
- 指定 `pnc-2026.07.1` 的 planning/control 日志；
- 该 PNC 在场景中的碰撞、TTC 或合流完成率。

因此车道封闭、锥桶渐变和间隙变化全部标记为 `SYNTHETIC DELTA`。资产 manifest 保留 `neverConflated: true`，防止把真实数据身份和仿真派生结果混为一谈。

## 6. 评测目标

产品支持两种模式：

| 模式 | 必填 | 允许结论 |
| --- | --- | --- |
| `scenario_only` | 无 agentRef | `reference-controller execution sanity` |
| `agent_in_loop` | agentRef | 在 MetaDrive 权威运行且人工接受后，可形成指定版本的回归证据 |

无 agentRef 时，即使 2D 四个断言全部满足，也不能显示或导出“PNC PASSED”。

## 7. AI、工具与人工边界

```text
MiniMax-M3：需求到批准模板映射、有界参数提议、受限修复建议、失败簇摘要
确定性工具：Task/Schema/Map/Physics 门禁、参数展开、碰撞、TTC、轨迹、hash、状态机
MetaDrive：权威场景执行与目标 agent 评测
人工：路由批准、验收门槛批准、权威结果接受、资产发布责任
```

MiniMax-M3 服务端响应采用闭集 JSON：只允许 `templateId` 与四个有界参数。设置显式 token 上限；未知字段、缺失条件、越界值、超时和 HTTP 错误都阻断，不静默降级。大模型不能生成指标、覆盖数量、runner 状态、PASS/FAIL 或资产发布决策。

当前 ScenarioForge 不调用 MiniMax-M3 视觉能力判断仿真真值。真实图片只作为种子证据；一次视觉 smoke 也不能证明跨 ODD 的鲁棒性。

## 8. Runner 能力治理

MetaDrive 是当前唯一声明的权威 runner；产品不声明 CARLA 或 OpenSCENARIO 兼容。runner report 必须包含：

- 固定 runner profile 与版本；
- 6 个 concreteScenarioId 的一一对应；
- `agent_in_loop` 时与任务完全一致的 agentRef；
- 每个 run 的终态、runId 与 trace digest；
- planned/executed/blocked 汇总和限制。

仅安装 Python 包并不等于适配器可用。地图编译、对象语义和指标桥未验证时仍返回 `CAPABILITY_GAP`。

## 9. 核心契约

入口 `data-supply-task/1.0` 包含 Demand、RouteDecision、Consumer、AtomicPredicates、SeedRefs、AcceptanceCriteria、Budget、ReturnRef 与 `simulation-supply-task/1.0` providerSpec。

回执 `data-supply-result/1.0` 包含统一状态、assetRef、evidenceSummary、qualityResult、limitations、humanDecision 与 `simulation-supply-result/1.0` providerResult。

幂等键由 `taskId + demandRef + routeDecisionId` 生成；同一批准路由重复提交不应产生不可关联的新任务。

## 10. 指标

### 北极星指标

已批准仿真任务到首个被人工接受的 `SimulationScenarioAsset` 的中位时间。

### 质量与效率指标

- Task 首次预检通过率与阻断原因分布；
- 2D 预检拦截的无效 MetaDrive 运行比例；
- planned / executed / blocked 比例；
- 相同 spec、runner、agent 和 seed 的可复现率；
- 资产被 PNC 回归复用的次数；
- 每个 accepted asset 的算力消耗和人工工时；
- `CAPABILITY_GAP` 到 adapter 补齐的周期。

## 11. 风险与取舍

- 当前环境未完成 MetaDrive work-zone adapter，不能宣称真实 runner 闭环已通过；
- 浏览器 2D 是简化运动学，只适合快速预检和产品交互验证；
- nuScenes 种子与合成地图之间仍需要坐标和语义重建策略；
- 6 个边界实例证明流程，不代表量产覆盖充分；
- agent-in-loop 的商业价值必须由真实 PNC 团队的复用和缺陷发现率验证；
- runner、seed、agent 和门槛的版本升级需要资产失效与重验策略。
