# 旧版钱包服务

“链上照妖镜”是 DegenDNA 早期的公开钱包娱乐报告。主站入口已经改为 Play、Mental Lab 和 Reset。旧界面资源保留在 [Git 历史](https://github.com/stong123456/degendna.fun/tree/ea8e683/public)，服务端仍提供以下独立接口，不接收自查记录。

| 接口 | 用途 |
| --- | --- |
| `GET /api/analyze?address=0x…` | 根据公开链上样本生成行为报告 |
| `GET /api/compare?addressA=0x…&addressB=0x…` | 比较两个 EVM 地址 |
| `GET /api/x-profile?username=…` | 查询公开名称和头像，未配置 X API 时使用回退信息 |
| `GET /api/leaderboard`、`POST /api/leaderboard` | 读取或提交公开榜单 |

Ethereum、Base、Arbitrum、Optimism 和 Polygon 使用 Blockscout v2。BNB Chain 默认通过公开 RPC 读取余额及 nonce，可选 `BSCSCAN_API_KEY` 或 `ETHERSCAN_API_KEY` 扩展交易历史。X 用户查询可配置 `X_BEARER_TOKEN`。

钱包报告 `20261225-wallet-v160` 使用原生币、普通交易与 ERC-20 样本。代币转账数按返回的 ERC-20 样本统计，不能当作完整历史。评分口径已更新，旧版本的分数不宜直接横向比较。

## 可选持久化

榜单默认写入临时文件，重新部署可能丢失。持久化使用 [leaderboard.sql](../supabase/leaderboard.sql) 和 `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`SUPABASE_LEADERBOARD_TABLE`。这些配置与邮箱账号的 `SUPABASE_AUTH_*` 分开，管理密钥仅用于服务端。
