// 圖片輸出：高解析度 JPEG（或 PNG），回傳 Blob 與預覽網址。
// iPhone 用 <img> 顯示 blob 網址，使用者可以長按「加入照片」；支援 Web Share 的手機另提供分享按鈕。
export function exportImage(canvas, { type = 'image/jpeg', quality = 0.92 } = {}) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) return reject(new Error('瀏覽器無法輸出圖片'));
      resolve({ blob, url: URL.createObjectURL(blob) });
    }, type, quality);
  });
}
