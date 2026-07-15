<div align="center">
  <p><code>受治理的仿真数据供给</code></p>
  <h1>ScenarioForge</h1>
  <p><strong>把已批准的仿真需求，转化为可追溯场景、可执行证据与受治理的回传结果。</strong></p>
  <p>在每一步中，明确区分真实种子、合成变化、浏览器预检与权威运行。</p>
  <p>
    <a href="https://autoinsight-scenarioforge.pages.dev/"><strong>▶ 打开在线工作台</strong></a>
    &nbsp;·&nbsp;
    <a href="README.md">English</a>
    &nbsp;·&nbsp;
    <a href="docs/product-solution.md">产品方案</a>
    &nbsp;·&nbsp;
    <a href="docs/test-report.md">测试证据</a>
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
    <td align="center" width="25%"><strong>1 条批准路由</strong><br><sub>只处理 SIMULATION</sub></td>
    <td align="center" width="25%"><strong>6 个有界场景</strong><br><sub>单一受治理场景族</sub></td>
    <td align="center" width="25%"><strong>6 / 6 预检</strong><br><sub>确定性浏览器运行</sub></td>
    <td align="center" width="25%"><strong>0 个虚假资产</strong><br><sub>runner 缺口时 fail closed</sub></td>
  </tr>
</table>

<p align="center">
  <a href="https://autoinsight-scenarioforge.pages.dev/">
    <img src="docs/assets/scenarioforge-v2-1440x900.png" width="1440" alt="ScenarioForge v2 生产工作台 1440×900 实际截图，展示已批准任务、真实 nuScenes 种子、合成变化、六个浏览器预检和 MetaDrive 能力缺口">
  </a>
</p>
<p align="center"><sub>产品实际截图 · 1440 × 900 · 点击图片打开 Cloudflare Pages 在线体验</sub></p>

> **公开体验边界。** 线上版本是显式标注的确定性 Mock，不包含 API Key、不调用 MiniMax-M3，也绝不会把浏览器预检包装成权威 PNC 证据。

## 产品要解决的决策

仿真供给不是“生成一个场景就结束”。数据团队必须证明：哪个需求经过批准、种子来自哪里、哪些条件是合成的、实际运行了什么、评测的是哪个 agent 版本，以及由谁接受结果。ScenarioForge 把这条证据链放到界面上；在证据完备前，资产不能进入回归数据集。

<table>
  <tr>
    <th align="left">用户</th>
    <th align="left">需要回答的决策</th>
    <th align="left">产品控制</th>
  </tr>
  <tr>
    <td><strong>仿真工程师</strong></td>
    <td>这个任务能否在合格 runner 上执行？</td>
    <td>模板边界、前置门禁、6 个具体计划、runner 能力</td>
  </tr>
  <tr>
    <td><strong>PNC Owner</strong></td>
    <td>这份证据是否适用于我的精确模型版本？</td>
    <td><code>agentRef</code>、验收标准、报告 lineage、人工决策</td>
  </tr>
  <tr>
    <td><strong>数据平台负责人</strong></td>
    <td>这个结果能否发布并被复用？</td>
    <td>需求/路由门禁、来源追溯、回执、可选资产引用</td>
  </tr>
</table>

## 仿真供给主流程

<table>
  <tr>
    <td align="center" width="30%">
      <sub>01 · INTAKE</sub><br>
      <strong>接收批准任务</strong><br>
      <code>data-supply-task/1.0</code><br>
      <sub>人工批准的 SIMULATION 路由</sub>
    </td>
    <td align="center" width="5%">➜</td>
    <td align="center" width="30%">
      <sub>02 · PREFLIGHT</sub><br>
      <strong>校验依赖资格</strong><br>
      Seed · Label · Model · Budget<br>
      <sub>任一门禁未解决即阻断执行</sub>
    </td>
    <td align="center" width="5%">➜</td>
    <td align="center" width="30%">
      <sub>03 · PLAN</sub><br>
      <strong>展开 6 个场景</strong><br>
      批准模板 + 有界参数轴<br>
      <sub>唯一 ID 与明确 provenance</sub>
    </td>
  </tr>
  <tr>
    <td></td><td></td><td></td><td></td><td align="center">▼</td>
  </tr>
  <tr>
    <td align="center">
      <sub>06 · RETURN</sub><br>
      <strong>生成受治理回执</strong><br>
      Result + 局限 + 可选 Asset<br>
      <sub>没有权威运行，就没有 assetRef</sub>
    </td>
    <td align="center">◀</td>
    <td align="center">
      <sub>05 · DECIDE</sub><br>
      <strong>人工接受门禁</strong><br>
      ACCEPT 或确认能力缺口<br>
      <sub>决策绑定精确运行报告</sub>
    </td>
    <td align="center">◀</td>
    <td align="center">
      <sub>04 · EXECUTE</sub><br>
      <strong>先预检，再上 runner</strong><br>
      Browser 2D → MetaDrive<br>
      <sub>能力态与执行态始终分离</sub>
    </td>
  </tr>
</table>

当前实现的场景族是：**城市主干道临时施工控制区中的右侧车道封闭与向左合流**。演示任务绑定 `DEM-WZ-001@1.0`、`TASK-SF-WZ-001` 与 nuScenes v1.0-mini `scene-0061`。

## 证据分级

<div align="center">
  <p><strong>来源信息可以逐层累积，但不同层级的结论不能互相替代</strong></p>
</div>

<table>
  <tr>
    <td align="center" width="22%"><kbd>01</kbd><br><strong>REAL SEED</strong><br><sub>真实来源上下文</sub></td>
    <td align="center" width="4%">＋</td>
    <td align="center" width="22%"><kbd>02</kbd><br><strong>SYNTHETIC DELTA</strong><br><sub>显式声明的场景变化</sub></td>
    <td align="center" width="4%">➜</td>
    <td align="center" width="22%"><kbd>03</kbd><br><strong>2D PRECHECK</strong><br><sub>低成本确定性筛查</sub></td>
    <td align="center" width="4%">➜</td>
    <td align="center" width="22%"><kbd>04</kbd><br><strong>AUTHORITATIVE RUN</strong><br><sub>合格 runner + 精确 agent</sub></td>
  </tr>
</table>

<table>
  <tr>
    <th>证据层</th>
    <th>ScenarioForge 记录什么</th>
    <th>可以支撑什么</th>
    <th>绝不能声称什么</th>
  </tr>
  <tr>
    <td><strong>REAL SEED</strong></td>
    <td>nuScenes 来源、scene/sample 身份、文件摘要与许可</td>
    <td>可追溯的视觉上下文</td>
    <td>源数据真实存在车道封闭或目标 PNC 事件</td>
  </tr>
  <tr>
    <td><strong>SYNTHETIC DELTA</strong></td>
    <td>车道封闭、锥桶间距、目标间隙与有界参数来源</td>
    <td>可复现的场景规格</td>
    <td>采集车辆实际观察到的 Ground Truth</td>
  </tr>
  <tr>
    <td><strong>2D PRECHECK</strong></td>
    <td>碰撞、TTC、横向加速度、合流完成位置与 trace digest</td>
    <td>该简化契约是否值得送入 runner</td>
    <td>MetaDrive 成功、安全认证或 PNC 通过</td>
  </tr>
  <tr>
    <td><strong>AUTHORITATIVE RUN</strong></td>
    <td>MetaDrive/adapter/map 版本、<code>agentRef</code>、6 个 run ID、指标与轨迹</td>
    <td>人工依据批准的验收标准进行复核</td>
    <td>adapter、报告或 agent 绑定不完整时的任何结果</td>
  </tr>
</table>

### 真实开放数据种子

<table>
  <tr>
    <td width="64%">
      <img src="src/demo/nuscenes-scene-0061-cam-front-14.jpg" width="820" alt="ScenarioForge 使用的真实 nuScenes v1.0-mini scene-0061 CAM_FRONT 可追溯种子帧">
    </td>
    <td width="36%" valign="top">
      <p><strong>nuScenes v1.0-mini · scene-0061</strong></p>
      <p><code>CAM_FRONT</code> 第 14 帧<br><code>1280 × 720</code></p>
      <p><strong>Sample token</strong><br><code>2afb9d32310e4546a71cbe432911eca2</code></p>
      <p><strong>完整性</strong><br>SHA-256 记录于 <a href="DATA_LICENSE.md">DATA_LICENSE.md</a>。</p>
      <p><strong>边界</strong><br>图片只是种子，不是临时车道控制 Ground Truth，也不是目标 PNC 证据。</p>
    </td>
  </tr>
</table>

## 当前真实状态

<table>
  <tr>
    <th align="left">阶段</th>
    <th align="center">实际结果</th>
    <th align="left">正确解释</th>
  </tr>
  <tr>
    <td>浏览器 2D 预检</td>
    <td align="center"><strong>6 / 6 <code>PRECHECK_PASSED</code></strong></td>
    <td>每个有界实例均通过 4 个简化断言。</td>
  </tr>
  <tr>
    <td>MetaDrive 权威运行</td>
    <td align="center"><strong>0 / 6 · <code>CAPABILITY_GAP</code></strong></td>
    <td>已验收环境没有 MetaDrive，因此没有发生权威运行。</td>
  </tr>
  <tr>
    <td>发布场景资产</td>
    <td align="center"><strong>0 · NOT PUBLISHED</strong></td>
    <td>产品 fail closed，返回包含局限的回执，但不生成 <code>assetRef</code>。</td>
  </tr>
</table>

这是有意设计的产品行为，而不是美化后的降级结果。完整权威报告 fixture 只测试状态机，并明确排除在真实运行证据之外。

## AI、工具与人工权责

<table>
  <tr>
    <th align="left">角色</th>
    <th align="left">允许承担的职责</th>
    <th align="left">硬边界</th>
  </tr>
  <tr>
    <td><strong>MiniMax-M3</strong></td>
    <td>把已批准需求映射到已注册模板、提议有界参数、聚类确定性失败码、草拟复现步骤</td>
    <td>不能生成地图、轨迹、碰撞、TTC、覆盖、runner 状态、PASS/FAIL 或发布事实</td>
  </tr>
  <tr>
    <td><strong>确定性工具</strong></td>
    <td>Schema/地图/物理检查、固定步长 2D 预检、报告校验、指标重算、能力探测</td>
    <td>Browser 2D 始终只是预检，不能冒充 MetaDrive</td>
  </tr>
  <tr>
    <td><strong>人工 Owner</strong></td>
    <td>批准上游路由、维护验收标准、接受完整权威报告、确认能力缺口</td>
    <td><code>agentRef</code>、标准、lineage 或 runner 资格不匹配时不能接受</td>
  </tr>
</table>

公开站点永远不调用模型。可选的服务端 MiniMax-M3 专项只接受闭集 JSON；未知字段、越界值、超时或请求失败都会阻断。ScenarioForge **不使用视觉大模型输出生成仿真真值**。

## 建议体验路径

1. 打开[在线工作台](https://autoinsight-scenarioforge.pages.dev/)，检查已批准的入口任务和依赖。
2. 查看 nuScenes `REAL SEED`，再对比被独立声明的 `SYNTHETIC DELTA` 参数。
3. 查看 6 个 concrete scenarios 及其确定性浏览器预检 trace。
4. 进入 runner 阶段：已验收的公开环境会为 6 个实例全部返回 MetaDrive `CAPABILITY_GAP`。
5. 人工确认能力缺口并检查 `DataSupplyResult`：0 次权威执行、0 个发布资产。

## 跨产品契约

| 边界对象 | 固定版本 | ScenarioForge 责任 |
| --- | --- | --- |
| 入口任务 | `data-supply-task/1.0` | 校验任务、路由、依赖与预算 |
| Provider spec | `simulation-supply-task/1.0` | 绑定种子、合成变化、覆盖轴与评测目标 |
| Runner report | `runner-execution-report/1.0` | 验证 MetaDrive 身份、`agentRef` 与全部 6 个 run |
| Provider result | `simulation-supply-result/1.0` | 汇报计划/执行/阻断数量与限制 |
| 回传回执 | `data-supply-result/1.0` | 回传 SceneQL；能力缺口存在时不发布资产 |
| 资产 | `simulation-scenario-asset/1.0` | 绑定 seed/delta、runner、agent、run 与人工决策 |

SceneQL 可通过 URL fragment 或 JSON 文件传入公开演示任务。Fragment 不会被发送至静态服务器；企业部署应替换为经认证、带签名的 Task Reference。

## 运行与验证

<details open>
<summary><strong>本地确定性展示</strong></summary>

要求 Node.js 20 或更高版本；浏览器构建没有运行时依赖。

```bash
npm install
npm run dev
```

打开 <http://127.0.0.1:4173>。默认体验显式标记为 `Deterministic Mock`，并会自动执行全部 6 个浏览器预检。

```bash
npm run check
npm run runner:probe
npm run preview
```

当前测试套件为 **36 passed / 0 failed**，并成功生成 `dist/`。`npm run runner:probe` 返回 `CAPABILITY_GAP` 是可审计业务终态：表示本机没有发生 MetaDrive 权威运行。

</details>

<details>
<summary><strong>可选 MiniMax-M3 服务端专项</strong></summary>

```bash
SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env \
SCENARIOFORGE_AI_MODE=remote \
npm run dev

SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env npm run test:llm
```

服务端兼容 `OPENAI_API_KEY`、`OPENAI_BASE_URL`、`OPENAI_MODEL`，但模型闭集固定为 `MiniMax-M3`（大小写不敏感）。真实 smoke 只验证接口连通、闭集输出与工具链集成，不证明视觉或生产鲁棒性；密钥永远不会进入浏览器构建。

</details>

<details>
<summary><strong>Cloudflare Pages</strong></summary>

`npm run build` 将静态产物写入 `dist/`，并将 runtime 标记为 `static`。线上浏览器固定走确定性路径，将权威 runner 记录为未连接，也不会发起失败的 `/api/*` 请求。`src/_headers` 提供生产安全响应头。

| 配置项 | 值 |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js | 20 或更高 |
| Runtime secrets | 无 |

公开 Pages 项目不得配置 `OPENAI_*`、`SCENARIOFORGE_LLM_*` 或私有环境文件。远端模型与权威 runner adapter 必须位于经过认证的服务端边界后。

</details>

## 能力边界

- 浏览器 2D 引擎是产品闭环预检器，不是 MetaDrive、生产级车辆动力学模型或安全认证工具；
- `PRECHECK_PASSED` 只表示简化契约下 4 个断言通过，不代表目标 PNC 通过；
- 自有 `ScenarioSpec DSL 1.0` 不声明兼容 ASAM OpenSCENARIO 或 CARLA；
- 缺少 `agentRef` 时，ScenarioForge 只能产生 `reference-controller execution sanity`，不能声称算法回归通过；
- nuScenes 种子既没有临时车道控制 Ground Truth，也没有目标 PNC 日志；这些条件必须由仿真提供，而不是从图片中推断。

---

<div align="center">
  <p><strong>复核需求，保留来源，只发布真正获得的证据。</strong></p>
  <p>
    <a href="https://autoinsight-scenarioforge.pages.dev/">在线体验</a>
    · <a href="docs/product-solution.md">产品方案</a>
    · <a href="docs/test-report.md">验证报告</a>
    · <a href="DATA_LICENSE.md">开放数据说明</a>
  </p>
  <p><sub>源码与原创公开文档采用 <a href="LICENSE">MIT License</a>。</sub></p>
</div>
