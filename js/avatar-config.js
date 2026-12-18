// 新人物系統（混合式）的素材設定。規格見 AVATAR_SPEC.md。
// 正式分件交件後，只要把檔案放進 assets/avatar/web/、在這裡登記款式，不必改程式。

export const AVATAR = {
  dir: 'assets/avatar/web/',
  canvas: { w: 800, h: 2000 },
  anchors: {
    centerX: 400,
    chinY: 520,          // 真人頭像的下巴對準 (400, 520)
    splitY: 1120,        // 身高分段線
    footY: 1960,         // 腳底線
    headHeight: 360,     // 170 公分基準人物頭頂到下巴
    faceWidth: 216       // 170 公分基準人物的臉寬
  },
  height: { ref: 170, min: 140, max: 200, upperShare: 0.3 },   // 長度變化：上段 30%、下段 70%

  // 體型：logo 為 Logo 中心與寬度（交件後由 Claude 量測更新）
  bodies: {
    'f-std': { label: '女・標準', gender: 'female', logo: { x: 466, y: 735, w: 56 } },
    'm-std': { label: '男・標準', gender: 'male', logo: { x: 470, y: 735, w: 60 } },
    // ChatGPT 第一批打樣（12/18）：完整身體，已校正到 800 × 2000（領口 (400, 600)、腳底 y 1960）。只供測試頁比較畫風
    'f-p0': { label: '女・打樣 P0（測試）', gender: 'female', dev: true,
      template: 'assets/avatar/p0/av_pose_f-std_stand-jeans_p0-v1_fit.png', logo: { x: 487, y: 762, w: 72 } }
    // 'f-slim'、'f-broad'、'm-slim'、'm-broad'：P0 通過後再加入
  },
  poses: { stand: '站立', wave: '揮手' },
  bottoms: { jeans: '牛仔褲', chinos: '卡其褲', shorts: '短褲', skirt: '及膝裙' },
  shoes: { sneakers: '球鞋', sandals: '涼鞋' },
  logo: 'av_logo_bittermelon_v1.png',

  // 舊資料的 outfit 對應到新款式（AVATAR_SPEC 9-1）
  legacyOutfit: { jeans: 'jeans', trousers: 'chinos', shorts: 'shorts', wide: 'chinos', skirt: 'skirt' },

  defaults: { body: 'f-std', heightCm: 165, bottom: 'jeans', shoes: 'sneakers', pose: 'stand', skin: { mode: 'auto', rgb: null }, acc: {} }
};
