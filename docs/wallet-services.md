# 旧版钱包服务

“链上照妖镜”是 DegenDNA 早期的公开钱包娱乐报告。主站入口已经改为 Play、Mental Lab 和 Reset。旧界面资源保留在 [Git 历史](https://github.com/stong123456/degendna.fun/tree/ea8e683/public)，服务端仍提供以下独立接口，不接收自查记录。

| 接口 | 用途 |
| --- | --- |
| `GET /api/analyze?address=0x…` | 根据公开链上样本生成行为报告 |
| `GET /api/compare?addressA=0x…&addressB=0x…` | 比较两个 EVM 地址 |
| `GET /api/x-profile?username=…` | 查询公开名称和头像，未配置 X API 时使用回退信息 |
| `GET /api/leaderboard`、`POST /api/leaderboard` | 读取或提交公开榜单 |
| `POST /api/nft/claim` | 可选 Sepolia 纪念 NFT 领取，默认关闭 |

Ethereum、Base、Arbitrum、Optimism 和 Polygon 使用 Blockscout v2。BNB Chain 默认通过公开 RPC 读取余额及 nonce，可选 `BSCSCAN_API_KEY` 或 `ETHERSCAN_API_KEY` 扩展交易历史。X 用户查询可配置 `X_BEARER_TOKEN`。

## 可选持久化

榜单默认写入临时文件，重新部署可能丢失。持久化使用 [leaderboard.sql](../supabase/leaderboard.sql) 和 `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`SUPABASE_LEADERBOARD_TABLE`。这些配置与邮箱账号的 `SUPABASE_AUTH_*` 分开，管理密钥仅用于服务端。

## Sepolia 测试网

[合约源码](../contracts/)和[历史设计](sepolia-medical-record-nft.md)记录了领取上限和稀有度。原 README 记录的 Sepolia 合约地址为 `0xC1170814C0e8826B947F263eFFCaD2668fAF969e`，启用前须重新核对网络、部署地址、铸造角色和费用。服务端使用 [七套图像模板](../public/nft-templates/)生成纪念图。

本地编译使用 `npm run compile:contracts`。部署脚本会发送链上交易，日常开发无需执行。领取依赖 [nft_claims.sql](../supabase/nft_claims.sql)、测试网 RPC、合约和服务端铸造钱包。保持 `NFT_CLAIM_ENABLED=false`，直至上线配置经审核并明确授权。
