-- 策劃人辨識用的備註名稱（只有管理頁看得到）。
-- display_name 改為旅客在入境申報表自己填的暱稱，報到前為空字串。
ALTER TABLE travelers ADD COLUMN label TEXT;
UPDATE travelers SET label = display_name WHERE label IS NULL;
UPDATE travelers SET display_name = '' WHERE entered_at IS NULL;
