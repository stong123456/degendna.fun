# DegenDNA

[正式版 v2.3.1](https://github.com/stong123456/degendna.fun/tree/v2.3.1) · [版本记录](CHANGELOG.md) · [TapeGit 源码](https://tapegit.com/repo.html?r=4.2.101) · [v2.4.0 交易习惯练习规划（未上线）](docs/product-lines/v2.4.0.md)

DegenDNA 面向成年交易者和 Web3 创作者，提供交易风格小游戏、18 套原创自查和 7 个日常复盘工具。无需登录，自查在浏览器内完成，不提供诊断或投资建议。

[打开网站](https://degendna.fun/) · [交易心理](https://degendna.fun/?page=trading) · [隐私与备份](https://degendna.fun/?page=privacy) · [安全支持](https://degendna.fun/?page=safety)

## 从哪里开始

| 想做什么 | 入口 | 你会得到什么 |
| --- | --- | --- |
| 轻松玩一轮 | [Play](https://degendna.fun/?page=play) | 8 个想象情境，一张可预览、下载的娱乐风格卡 |
| 看看最近的状态 | [Mental Lab](https://degendna.fun/?page=library) | 18 套成人原创自查，共 353 道观察题。按主题筛选、分组作答，报告可展开核对每道题的回答 |
| 给自己一点缓冲 | [Reset](https://degendna.fun/?page=reset) | 下单前暂停、亏损复盘、睡前收尾等 7 个工具，以及最近 7 天的使用回顾 |

比如，看到别人晒收益就想临时改计划，可以从 [FOMO 与比较压力](https://degendna.fun/?page=trading) 开始，再用[下单前暂停卡](https://degendna.fun/?page=reset&tool=pause)写下原计划和现在的想法。两步可以单独使用，自查答案不会自动填入工具。

### 怎样看一份自查报告

1. 按题目指定的时间回想。遇到相关情境、但这件事一次没发生，选“从不”。没遇到该情境或不愿回答时可跳过。跳过和留空都不计入频率。
2. 先看报告开头的具体回答和建议。影响日常生活或需要单独关注的情况会优先提示。点开题组可以核对原题、频率与建议。图里的数字代表题数，困扰与支持分开看。
3. 每组至少有 3 个有效回答、且覆盖该组 75% 的题目才作概括。可以返回补答，也可以保留空白。报告默认不保存，主动保存后可在同一浏览器回看。

题目和解读仍在试行。独立专业审阅、认知访谈和信效度研究尚未完成。详见[方法说明](https://degendna.fun/?page=method)和[研究计划](docs/product-lines/ROADMAP.md)。

## 数据留在哪里

- **本机记录**。草稿、报告、心情和 Reset 记录都需主动保存。浏览器内的记录未加密，清除网站数据或更换设备可能导致丢失。可导出加密备份，恢复会在确认后整体替换这四类数据。
- **可选账号**。邮箱链接用于登录和管理个人资料。登录不会同步或恢复自查记录，注销也不会清除本机记录。
- **小镜 AI**。[小镜](https://degendna.fun/xiaojing/)仅在你点击读取后展示最近的自查报告。读取本身不会发送给模型。主动提交的对话会按所选模型配置处理，详见[接入说明](apps/xiaojing-ai/docs/INTEGRATION.md)。
- **公开内容**。Play 卡片、钱包报告和排行榜 不使用心理自查结果。公开版本只包含程序、题库、说明与工具。

## 本地开发

建议使用 Node.js 22.12+ 和 npm。主服务启动时会加载 `ethers`，本地体验三个核心入口无需配置账号、钱包或模型密钥。

```sh
git clone https://github.com/stong123456/degendna.fun.git
cd degendna.fun
npm ci
npm run dev
```

打开 [本地首页](http://127.0.0.1:8787/) 或 [健康检查](http://127.0.0.1:8787/api/health)。服务读取进程环境变量。需要本地配置时，参考 [.env.example](.env.example)，使用 `node --env-file=.env server.mjs` 启动，勿提交密钥。

| 修改范围 | 源码与验证 |
| --- | --- |
| 主站、题库、报告和工具 | [public/mental-lab/src](public/mental-lab/src) 使用原生 ES 模块。修改首页、图标或公开核心后运行 `npm run build:release`，一并提交更新的网页清单 |
| 小镜 AI | [apps/xiaojing-ai](apps/xiaojing-ai) 是 React 源码。先运行 `npm ci --prefix apps/xiaojing-ai`，再运行 `npm run build:xiaojing`，提交 `public/xiaojing/` 产物 |
| 服务端 | [server.mjs](server.mjs) 负责路由及历史钱包 API。[账号](account-api.mjs)、[模型代理](xiaojing-api.mjs)、[静态文件](static-files.mjs)和[独立网关](deweb-gateway.mjs)分别维护 |
| 提交前 | `npm run check` 运行 Node 测试和产品检查。界面改动还需按[验收流程](docs/product-lines/AUDIT.md)检查三种主题、桌面和手机 |

## 网页版本与 DeWEB 快照

[版本页](https://degendna.fun/?page=version)可以逐个核对[当前网页文件](https://degendna.fun/release/manifest.json)，另列 X Layer 上的[固定发布记录](public/release/published-deweb.json)。两种构建有独立的版本标识。文件一致性无法证明题库有效，也无法保证网关实时可用。

- **正式站**使用 [Fly.io 配置](fly.toml)和 [Dockerfile](Dockerfile)。发布前核对清单、环境配置及回滚目标，发布后复查 `/api/health` 和实际文件。
- **DeWEB** 使用 `npm run build:deweb` 在 `dist/deweb/` 生成静态包。构建不会发送交易。名称未激活或核验失败时，独立网关返回 503。可查看[网关状态](https://degendna-fun-web.fly.dev/.tape/status)和[发布记录与维护方法](docs/accelerator/README.md)。

## 维护资料

[产品约定](docs/product-lines/PRODUCT.md) · [交易专题原题](docs/product-lines/QUESTION_BANK.md) · [解读审阅](docs/product-lines/RESULT-AUDIT.md) · [历史部署](docs/product-lines/DEPLOYMENT.md) · [钱包 API](docs/wallet-services.md)
