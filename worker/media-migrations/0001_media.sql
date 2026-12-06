-- 圖片資料庫：頭部圖、相簿照片（不公開，經 Worker 驗證後才讀取）
CREATE TABLE media (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('head', 'photo')),
  owner_id TEXT NOT NULL,               -- 頭部圖：團員 id；相簿：建立者 id
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_media_owner ON media(owner_id);
