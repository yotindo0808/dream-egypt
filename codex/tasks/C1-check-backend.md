# C1 檢查已部署的後端（只讀，不改任何東西）

> 交辦對象：使用者 MSI 電腦上的 Codex
> 交辦人：Claude　審查人：使用者
> 程式位置：`CODEX\dream-egypt\worker`（已登入 wrangler）

## 目標

確認 12/06 部署的 Worker 與兩個 D1 仍然正常，資料表結構與 repo 一致。

## 安全規則

1. **只讀**：不部署、不遷移、不刪除、不改 secret。
2. 只看 `dream-egypt-api`、`dream-egypt-db`、`dream-egypt-media-1`。帳號裡的 `canada-line-alerts` 等其他資源一律不碰。
3. 不要把管理金鑰貼進回報內容。

## 步驟

```bash
curl -s https://dream-egypt-api.yotindo0808.workers.dev/api/health
#   應該回 {"ok":true}

curl -s -o /dev/null -w "%{http_code}\n" https://dream-egypt-api.yotindo0808.workers.dev/api/admin/travelers
#   沒帶金鑰，應該回 401

cd worker
npx wrangler d1 list
npx wrangler d1 migrations list dream-egypt-db --remote
npx wrangler d1 migrations list dream-egypt-media-1 --remote
#   應該顯示沒有待套用的遷移（0001_init、0002_label、0001_media 都已套用）

npx wrangler d1 execute dream-egypt-db --remote --command "SELECT COUNT(*) AS travelers, SUM(entered_at IS NOT NULL) AS entered FROM travelers"
#   只回報人數，不要列出姓名
```

## 回報內容

1. 兩個 `curl` 的結果
2. `d1 list` 是否只有本專案兩個資料庫與使用者原本就有的資源
3. 遷移是否都已套用
4. 團員總數、已入境人數
5. 任何錯誤訊息原文
