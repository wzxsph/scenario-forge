<div align="center">
  <h1>ScenarioForge</h1>
  <p><strong>从测试意图到可执行场景的受约束编译与仿真工作台</strong></p>
  <p>AI 编译意图，验证器与仿真器产生事实。</p>
</div>

![ScenarioForge 1440×900 工作台](docs/assets/scenarioforge-workspace-1440x900.png)

## 产品闭环

```mermaid
flowchart LR
    A["自然语言测试意图"] --> B["受约束 ScenarioSpec"]
    B --> C["Schema / Map / Physics 预检"]
    C --> D["浏览器确定性 2D 仿真"]
    D --> E["Collision / TTC / Comfort / Coverage"]
    E --> F["可追溯 Scenario Artifact"]
```

ScenarioForge v1.0 只支持一个场景族：城市主干道施工区右侧车道收窄，自车在封闭点前并入左侧车道。范围刻意收窄，以证明整个结果链真实运行，而不是用生成文案模拟产品能力。

## 核心特点

- **受约束编译：**模型只能选择批准模板并填写有界参数，不能生成自由执行代码；
- **四道确定性门禁：**Schema、地图、简化物理和指标可观测性全部通过后才能运行；
- **真实浏览器执行：**固定时间步运动学引擎支持开始、暂停、继续和重置；
- **事实可追溯：**碰撞、最小 TTC、横向加速度、并线完成和覆盖均由引擎计算；
- **可复现交付：**导出的 JSON 绑定 compiler、validator、engine、seed、metrics 和 trace digest；
- **密钥不进浏览器：**默认 Mock 无需密钥，可选远程模型只由 Node 服务端调用。

## 本地运行

要求 Node.js 20 或更高版本，无第三方运行依赖。

```bash
npm install
npm run dev
```

打开 <http://127.0.0.1:4173>。

验证和构建：

```bash
npm test
npm run build
npm run preview
```

## AI 模式

默认模式是显式标记的确定性 Mock：

```bash
SCENARIOFORGE_AI_MODE=mock npm run dev
```

可选的 OpenAI-compatible chat-completions 接口只在服务端启用。私有环境文件不得放进仓库：

```bash
SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env \
SCENARIOFORGE_AI_MODE=remote \
npm run dev
```

服务端只接受模型返回的 `templateId + bounded parameters`，之后仍会由本地编译器和验证器重建场景。远程失败会返回明确错误，不会静默伪装成 Mock 成功。

真实模型专项可重复执行：

```bash
SCENARIOFORGE_ENV_FILE=/absolute/path/to/private/.env npm run test:llm
```

专项兼容服务端 `OPENAI_API_KEY / OPENAI_BASE_URL / OPENAI_MODEL`，输出只包含模型名、场景 ID、门禁状态、运行结果和 trace digest。

## 项目结构

```text
src/                  Web 应用与确定性领域内核
server/               可选远程意图编译适配器
scripts/              零依赖开发服务器与构建脚本
tests/                编译、预检、仿真和 artifact 测试
docs/product-solution.md
docs/test-report.md
```

## 能力边界

浏览器 2D 引擎是产品闭环验证器，不是 CARLA、车辆动力学模型或安全认证工具。当前 DSL 是项目自有的 `ScenarioSpec DSL 1.0`，不宣称通过 ASAM OpenSCENARIO 兼容性验证。产品不会把生成视觉、Mock 输出或简化仿真结果包装成真实道路结论。

完整产品设计见 [公开产品方案](docs/product-solution.md)，实际验证记录见 [测试报告](docs/test-report.md)。源码与原创文档采用 [MIT License](LICENSE)。
