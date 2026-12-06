# 後端（Cloudflare Worker＋D1）

《夢到我在埃及》v3 的伺服器端：機票憑證登入、角色保存、夢幣帳本、團員名冊、退團刪除。
使用 Cloudflare 免費方案，不用 R2，不需要付款方式。頭像存在獨立的 D1 圖片資料庫。

## 本機開發

```bash
cd worker
npm install
echo 'ADMIN_KEY="local-admin-key-for-tests-only"' > .dev.vars   # 只在本機用，已排除在 git 之外
npm run migrate:local
npm run dev          # http://localhost:8787
npm test             # 另開一個終端機執行，34 項
```

前端要接本機後端時，把 `js/config.js` 的 `api.base` 暫時改成 `http://localhost:8787`，
並在 8123 埠開網站（`python3 -m http.server 8123`）。

## API 一覽

| 方法 | 路徑 | 權限 | 用途 |
|---|---|---|---|
| POST | `/api/login` | 機票憑證 | 用憑證換登入 token |
| POST | `/api/logout` | 登入 | 登出這支手機 |
| GET | `/api/me` | 登入 | 自己的資料、角色、夢幣、未讀通知 |
| POST | `/api/intro/complete` | 登入 | 完成入境：保存角色，初始夢幣只發一次 |
| PUT | `/api/character` | 登入 | 修改角色；撤回同意時立即刪除頭像 |
| PUT | `/api/character/head` | 登入且已同意 | 上傳裁好的頭像（WebP／PNG，最大 600 KB） |
| GET | `/api/heads/:id` | 登入 | 讀取頭像（本人，或已同意分享的團員） |
| GET | `/api/roster` | 登入 | 團員名冊；未同意分享者只顯示名稱與入境狀態 |
| GET | `/api/events` | 登入 | 活動紀錄 |
| POST | `/api/notifications/read` | 登入 | 通知全部標為已讀 |
| POST | `/api/leave` | 登入 | 退團：輸入自己的名稱確認後，刪除所有資料 |
| GET／POST | `/api/admin/travelers` | 管理金鑰 | 名單／新增團員並核發憑證 |
| POST | `/api/admin/travelers/:id/reissue` | 管理金鑰 | 停用舊憑證、登出所有裝置、核發新憑證 |
| POST | `/api/admin/travelers/:id/revoke` | 管理金鑰 | 停用憑證並登出所有裝置 |
| DELETE | `/api/admin/travelers/:id` | 管理金鑰 | 代替團員退團 |

## 安全設計

- 機票憑證 26 字元（約 127 位元），資料庫只存 SHA-256 雜湊值；原文只在核發當下顯示一次。
- QR Code 網址把憑證放在 `#k=` 後面，這一段不會送到任何伺服器，網頁讀取後立刻從網址列移除。
- 登入 token 同樣只存雜湊值；停用或重發憑證時，相關裝置立即登出。
- 原始自拍不上傳；只有勾選同意後才保存裁好的頭像。
- 新增資料表時，記得在 `src/index.js` 的 `deleteTraveler()` 加上對應刪除。

## 部署

見 `codex/tasks/C0-deploy-backend.md`。
