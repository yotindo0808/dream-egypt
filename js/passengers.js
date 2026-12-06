// 旅客名單：QR Code 網址只帶識別碼（例如 index.html?t=K7Q2），不放真實全名。
// 名單只需要「報到頁顯示的稱呼」；英文姓名、身體模板、身高都由朋友在 STEP 03 自己填。
// 注意：網站公開部署後，這個檔案任何人都讀得到。建議只寫暱稱，不寫全名。
// 下列皆為暫代資料，正式名單由使用者提供後再替換。

export const PASSENGERS = {
  K7Q2: '旅客甲',
  M3X8: '旅客乙',
  R9D4: '旅客丙'
};

export const GUEST_NAME = '神秘旅客';

// 從網址取識別碼：支援 ?t=K7Q2 與 #K7Q2 兩種寫法
export function findPassenger(loc = window.location) {
  const q = new URLSearchParams(loc.search).get('t');
  const h = loc.hash.replace('#', '');
  const code = (q || h || '').toUpperCase();
  const known = Object.prototype.hasOwnProperty.call(PASSENGERS, code);
  return { code: known ? code : '', name: known ? PASSENGERS[code] : GUEST_NAME, seat: seatFor(known ? code : '') };
}

// 座位號由識別碼推算，不必另外設定
export function seatFor(code) {
  if (!code) return '00X';
  let n = 0;
  for (const c of code) n = (n * 31 + c.charCodeAt(0)) % 997;
  return `${10 + (n % 30)}${'ABCDEF'[n % 6]}`;
}
