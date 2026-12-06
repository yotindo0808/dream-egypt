// 《夢到我在埃及》素材與文案設定檔
// 換正式素材時，只要把檔案放進 assets/ 並修改這裡的路徑與定位座標，不必改程式。
// 所有座標單位都是「素材原始像素」，規格見 DESIGN.md。

export const CONFIG = {
  // ---------- 後端 ----------
  // 留空＝單機模式（不保存、不需要機票憑證）。部署 Worker 後填入網址，例如
  // 'https://dream-egypt-api.<帳號>.workers.dev'
  api: { base: 'https://dream-egypt-api.yotindo0808.workers.dev' },

  // ---------- 虛構機關／航空公司（暫代文案，可由 ChatGPT 改寫） ----------
  brand: {
    agency: { zh: '夢境入境管理處', en: 'Bureau of Dream Immigration' },
    airline: { zh: '自討苦吃航空', en: 'Self-Inflicted Airways' },
    disclaimer: '本系統為 2027 新年禮物用之虛構互動體驗，非任何政府機關或航空公司。'
  },

  flight: {
    no: 'SI 2027',
    from: { code: 'TPE', city: '台北' },
    to: { code: 'CAI', city: '開羅 CAIRO' },
    date: '2027.01.20',
    gate: 'D27',
    boarding: '想出發的時候',
    purpose: '自討苦吃',
    stay: '要看鬧鐘',
    visaValid: '2027'
  },

  // ---------- 頭部素材規格 ----------
  // 程式會把旅客照片處理成一張固定尺寸的透明頭部圖，所有身體模板都依這個基準接合。
  head: {
    canvas: { w: 800, h: 1000 },
    chin: { x: 400, y: 820 },          // 下巴最低點
    faceWidth: 340,                     // 臉部皮膚（兩頰）寬度
    oval: { cx: 400, cy: 540, rx: 250, ry: 300 }, // 手動模式裁切範圍（含頭髮）
    neckStub: 0.28,                     // 自動去背時保留下巴下方多少比例的脖子（以臉高為單位）
    sizeBoost: 1.06                     // 「頭部略為放大」的倍率：模板本身是 5 頭身，乘上後 170 公分約 4.7 頭身
  },

  // ---------- 身體模板 ----------
  // 每個模板 = 下半身圖層（褲裙、腿、鞋）+ 上半身圖層（脖子、團服、手臂），兩者同尺寸畫布、直接疊合。
  body: {
    canvas: { w: 800, h: 2000 },
    anchors: {
      chin: { x: 400, y: 520 },         // 頭部下巴對準的位置（頭部接合點）
      collarY: 600,                     // 領口高度（頸部與團服交界）
      foot: { x: 400, y: 1960 },        // 雙腳中心、鞋底的位置（腳底定位點）
      faceWidth: 216,                   // 170 公分基準人物的臉寬
      headHeight: 360,                  // 170 公分基準人物頭頂到下巴的高度
      shadowWidth: 300                  // 腳底陰影寬度
    },
    refHeightCm: 170,
    heightRange: [140, 200],
    defaultHeight: { male: 172, female: 160 },
    templates: {
      male: {
        label: '男性模板',
        upper: {
          stand: 'assets/bodies/body_male_upper_stand_v1.svg',
          wave: 'assets/bodies/body_male_upper_wave_v1.svg'
        },
        lower: {
          jeans: 'assets/bodies/body_male_lower_jeans_v1.svg',
          trousers: 'assets/bodies/body_male_lower_trousers_v1.svg',
          shorts: 'assets/bodies/body_male_lower_shorts_v1.svg',
          wide: 'assets/bodies/body_male_lower_wide_v1.svg'
        }
      },
      female: {
        label: '女性模板',
        upper: {
          stand: 'assets/bodies/body_female_upper_stand_v1.svg',
          wave: 'assets/bodies/body_female_upper_wave_v1.svg'
        },
        lower: {
          jeans: 'assets/bodies/body_female_lower_jeans_v1.svg',
          trousers: 'assets/bodies/body_female_lower_trousers_v1.svg',
          shorts: 'assets/bodies/body_female_lower_shorts_v1.svg',
          wide: 'assets/bodies/body_female_lower_wide_v1.svg',
          skirt: 'assets/bodies/body_female_lower_skirt_v1.svg'
        }
      }
    }
  },

  // ---------- 旅遊場景 ----------
  scenes: {
    giza: {
      name: { zh: '吉薩金字塔', en: 'GIZA PYRAMIDS' },
      canvas: { w: 1440, h: 1920 },
      layers: {
        background: 'assets/scenes/scene_giza_bg_v1.svg',
        foreground: 'assets/scenes/scene_giza_fg_v1.svg'   // 可為 null
      },
      // 人物站位：腳底中心落點，重新生成時會在 x 範圍內隨機
      person: {
        footY: 1782,
        footXRange: [420, 700],
        refHeightPx: 1240,          // 170 公分人物在此場景中的總高度（頭頂到鞋底）
        poses: ['stand', 'wave']
      },
      shadow: { opacity: 0.32, offsetX: 26, squash: 0.16 },
      // 頭部調色：luma 為目標亮度（0–1），tint 為 RGB 色溫倍率；grain 為整張照片的顆粒強度
      grade: { luma: 0.62, tint: [1.06, 1.0, 0.9], grain: 10 },
      caption: { line1: 'GIZA, EGYPT', line2: '2027 開局順利' }
    }
  },

  output: { type: 'image/jpeg', quality: 0.92, fileName: 'dream-egypt-giza.jpg' },

  // ---------- 系統訊息（可由 ChatGPT 改寫） ----------
  text: {
    cameraHints: [
      '請將頭部置於指定範圍內。',
      '請直視鏡頭，保持身心健康。',
      '請勿遮蔽臉部，以免影響自討苦吃資格。',
      '頭髮請一併入鏡，本處不受理半顆頭。'
    ],
    uniformChecks: [
      '正在確認團員資格……',
      '正在配發指定團服……',
      '團服穿著合規。',
      '自討苦吃資格確認完成。'
    ],
    reviewChecks: [
      '確認旅客仍然健在',
      '確認自討苦吃意願',
      '評估剩餘旅遊經費（含未實現損益）',
      '確認精神穩定狀態',
      '確認團服穿著資格'
    ],
    welcome: { zh: '歡迎來到埃及', en: 'WELCOME TO EGYPT' }
  }
};
