# C0 部署後端到 Cloudflare（免費方案）

> 交辦對象：使用者 MSI 電腦上的 Codex
> 交辦人：Claude　審查人：使用者
> 前提：使用者已建立 Cloudflare 免費帳號，**沒有登記任何付款方式**。

## 目標

把 `worker/` 部署成 Cloudflare Worker，建立兩個專用的 D1 資料庫，設定管理金鑰，最後回報 Worker 網址。

## 安全規則（一定要遵守）

1. 只能建立、修改這次新建的資源：Worker `dream-egypt-api`、D1 `dream-egypt-db`、D1 `dream-egypt-media-1`。帳號裡其他 Worker、資料庫、儲存空間一律不碰。
2. 不建立 R2、不開任何付費功能、不登記付款方式。如果任何步驟要求付款或升級方案，**立刻停下來回報**。
3. `ADMIN_KEY` 只用 `wrangler secret put` 設定。不可寫進 `wrangler.toml`、不可 commit、不可貼進回報內容。
4. 不 push 到 GitHub（`wrangler.toml` 的資料庫 ID 改動由 Claude 另外處理）。

## 步驟

在 repo 根目錄執行：

```bash
cd worker
npm install
npx wrangler login            # 會開瀏覽器，請使用者按「Allow」
npx wrangler whoami           # 確認登入的是使用者的帳號
```

建立資料庫（亞太區）：

```bash
npx wrangler d1 create dream-egypt-db --location apac
npx wrangler d1 create dream-egypt-media-1 --location apac
```

把兩個指令輸出的 `database_id` 分別填進 `worker/wrangler.toml` 對應的 `database_id`（取代 `00000000-…-0001` 與 `…-0002`）。

建立資料表、設定管理金鑰、部署：

```bash
npm run migrate:remote
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
#   ↑ 產生一組管理金鑰。請使用者存進自己的密碼管理工具（例如手機的密碼 App）
npx wrangler secret put ADMIN_KEY   # 貼上剛剛那組金鑰
npm run deploy
```

部署成功會顯示網址，格式是 `https://dream-egypt-api.<子網域>.workers.dev`。

## 驗收

```bash
curl https://dream-egypt-api.<子網域>.workers.dev/api/health
#   應該回 {"ok":true}
```

## 回報內容

1. Worker 網址（不含管理金鑰）
2. 兩個 `database_id`
3. `npx wrangler d1 list` 的輸出（確認只多了這兩個資料庫）
4. 過程中是否出現任何付款、升級提示
