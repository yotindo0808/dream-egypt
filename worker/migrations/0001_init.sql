-- 《夢到我在埃及》主資料庫 v3 Phase 1
-- 團員
CREATE TABLE travelers (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  en_name TEXT,
  gender TEXT CHECK (gender IN ('male', 'female')),
  height_cm INTEGER CHECK (height_cm BETWEEN 120 AND 220),
  entered_at TEXT,                      -- 完成入境序章的時間；NULL 表示尚未入境
  created_at TEXT NOT NULL
);

-- 機票憑證：只存雜湊值
CREATE TABLE credentials (
  id TEXT PRIMARY KEY,
  traveler_id TEXT NOT NULL REFERENCES travelers(id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  issued_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX idx_credentials_traveler ON credentials(traveler_id);

-- 登入工作階段：只存雜湊值
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  traveler_id TEXT NOT NULL REFERENCES travelers(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL,
  device TEXT,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE INDEX idx_sessions_traveler ON sessions(traveler_id);
CREATE INDEX idx_sessions_credential ON sessions(credential_id);

-- 角色
CREATE TABLE characters (
  traveler_id TEXT PRIMARY KEY REFERENCES travelers(id) ON DELETE CASCADE,
  head_media_id TEXT,                   -- 圖片資料庫中的頭部圖；未同意保存時為 NULL
  head_adj TEXT NOT NULL DEFAULT '{}',  -- 頭部位置、大小、角度（JSON）
  outfit TEXT,                          -- 預設下半身穿搭
  share_consent INTEGER NOT NULL DEFAULT 0,
  consent_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- 夢幣帳本：餘額 = 加總
CREATE TABLE coin_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  traveler_id TEXT NOT NULL REFERENCES travelers(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_coin_traveler ON coin_ledger(traveler_id);
-- 初始夢幣每人只能有一筆：重新整理、重複掃碼、換手機都不會重複領
CREATE UNIQUE INDEX uq_coin_initial ON coin_ledger(traveler_id) WHERE reason = 'initial';

-- 活動紀錄：只由伺服器在真實操作完成時寫入
-- related 以「,id1,id2,」格式記錄涉及的其他團員，退團時一併刪除
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  traveler_id TEXT,                     -- 行為人；系統公告為 NULL
  type TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  related TEXT NOT NULL DEFAULT ',',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_events_created ON events(created_at);

-- 通知
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  traveler_id TEXT NOT NULL REFERENCES travelers(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  related TEXT NOT NULL DEFAULT ',',
  created_at TEXT NOT NULL,
  read_at TEXT
);
CREATE INDEX idx_notifications_traveler ON notifications(traveler_id, read_at);
