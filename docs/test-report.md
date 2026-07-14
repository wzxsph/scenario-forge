# ScenarioForge 验证报告

> 验证日期：2026-07-15。命令结果均来自实际执行。

## 验证范围

- Mock 意图编译与闭集参数；
- Schema、地图、物理、可观测性门禁；
- 固定时间步浏览器仿真内核；
- 碰撞、TTC、横向加速度、并线和覆盖指标；
- artifact 稳定性；
- 服务端真实 LLM 专项；
- HTTP 与静态构建边界。

## 自动化命令

```bash
npm test
npm run build
```

实际结果：

```text
node --test: 21 passed / 0 failed
build: dist created
```

默认场景确定性结果：

| 指标 | 结果 | 门槛 | 判定 |
| --- | ---: | ---: | --- |
| Collision | 0 | ≤ 0 | PASS |
| Minimum TTC | 2.39 s | ≥ 1.5 s | PASS |
| Max lateral acceleration | 1.60 m/s² | ≤ 3.0 m/s² | PASS |
| Merge completion | 76.24 m | ≤ 82.0 m | PASS |
| Decision coverage | 4 / 4 | 4 / 4 | PASS |

固定 `0.05s` 时间步共执行 280 steps；相同 scenario、seed 和 engine version 两次运行均得到 trace digest `9f93e6ff`。

## 真实 LLM 专项

使用仓库外已授权的服务端环境执行：

```bash
SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env npm run test:llm
```

实际结果：

```text
liveLlmSmoke: PASS
model: Minimax-M3
template: work_zone_lane_merge_v1
schema / map / physics / observability: passed
simulation outcome: PASSED
trace digest: 9f93e6ff
```

模型只选择模板和有界参数；四道预检、仿真与指标由本地确定性工具执行。专项失败时命令非零退出，不使用 Mock 降级。

## HTTP 冒烟

- `GET /`：200，返回工作台；
- `GET /api/status`：200，默认标记 `mock`；
- `POST /api/compile`：200，返回 7 步工具计划和结构化场景；
- 非法/不支持意图：422，不生成场景；
- 构建产物只复制 `src/`，不包含服务端凭据读取代码。

## PC 浏览器验收

已在真实浏览器中完成固定 PC 视口验收：

- `1440×900`：无水平溢出，可见文本最小字号 `12px`；
- `1920×1080`：无水平溢出，可见文本最小字号 `12px`；
- 开始、暂停、继续与重置控件可用；暂停后时钟稳定在 `1.70s`，继续后运行到 `14.00s`；
- 完成态为 `PASSED`，界面显示 0 次碰撞、2.39s 最小 TTC、1.60m/s² 最大横向加速度、76.24m 完成并线与 4 / 4 判定覆盖；
- 通过后 artifact 导出控件启用，trace digest 为 `9f93e6ff`；
- 实际完成态截图见 [`docs/assets/scenarioforge-workspace-1440x900.png`](assets/scenarioforge-workspace-1440x900.png)。

## 已知限制

- 当前只支持施工区双车道并线场景族；
- 2D 引擎为简化运动学，不代表真实道路安全；
- 当前 ScenarioSpec DSL 不声明 OpenSCENARIO 标准兼容；
- 远程模型为可选专项，默认发布验收使用确定性 Mock。
