"""產生人物分件的定位樣板圖（AVATAR_SPEC.md 第四節）。

樣板只給繪圖者對位用，不是正式素材，程式也不會載入。
執行：python3 tools/make_avatar_guides.py
輸出：assets/avatar/guides/guide_stand_{身體代號}.png（800 × 2000，半透明線條）
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H, CX = 800, 2000, 400
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'avatar' / 'guides'

# AVATAR_SPEC.md 3-2：各體型的參考全寬（像素）
WIDTHS = {
    #          肩    胸    腰    臀  大腿單邊 小腿單邊
    'f-slim':  (260, 220, 180, 250, 92, 62),
    'f-std':   (280, 240, 205, 272, 102, 68),
    'f-broad': (320, 290, 270, 320, 124, 80),
    'm-slim':  (290, 240, 210, 236, 96, 66),
    'm-std':   (316, 262, 232, 256, 108, 74),
    'm-broad': (360, 310, 300, 310, 128, 86),
}

LINES = [  # (y, 名稱, 顏色)
    (160, '頭頂參考 y160', (120, 120, 120)),
    (520, '下巴接合點 y520', (220, 0, 0)),
    (600, '領口 y600', (0, 120, 220)),
    (620, '肩線 y620', (0, 120, 220)),
    (1000, '下身起點 y1000', (0, 150, 80)),
    (1100, '上衣下襬 y1100', (0, 120, 220)),
    (1120, '身高分段線 y1120', (220, 0, 160)),
    (1270, '胯下 y1270', (120, 120, 120)),
    (1580, '膝蓋 y1580', (120, 120, 120)),
    (1880, '腳踝 y1880', (120, 120, 120)),
    (1960, '腳底 y1960', (220, 0, 0)),
]


def font(size):
    for f in ('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
              '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
              '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
              'C:/Windows/Fonts/msjh.ttc'):
        if Path(f).exists():
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def silhouette(d, w):
    sh, ch, wa, hp, th, ca = w
    gray = (90, 90, 90, 70)
    # 軀幹：肩 → 胸 → 腰 → 臀
    torso = [(CX - sh / 2, 620), (CX - ch / 2, 740), (CX - wa / 2, 960), (CX - hp / 2, 1160),
             (CX + hp / 2, 1160), (CX + wa / 2, 960), (CX + ch / 2, 740), (CX + sh / 2, 620)]
    d.polygon(torso, fill=gray)
    # 雙腿：大腿 → 小腿 → 腳踝 → 腳底中心 360／440
    for foot_x, side in ((360, -1), (440, 1)):
        outer_top = CX + side * hp / 2
        leg = [(outer_top, 1160), (foot_x + side * th, 1300), (foot_x + side * ca, 1700),
               (foot_x + side * 34, 1880), (foot_x + side * 40, 1960),
               (foot_x - side * 26, 1960), (foot_x - side * 22, 1880), (foot_x - side * (ca - 20), 1700),
               (CX + side * 6, 1270)]
        d.polygon(leg, fill=gray)
    # 臀部到胯下
    d.polygon([(CX - hp / 2, 1160), (CX + hp / 2, 1160), (CX + 6, 1270), (CX - 6, 1270)], fill=gray)
    # 脖子
    d.rectangle([CX - 40, 470, CX + 40, 600], fill=gray)


def make(code):
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    silhouette(d, WIDTHS[code])
    f, fs = font(22), font(30)
    # 禁畫區：下巴以上（頭像範圍）、苦瓜 Logo
    d.rectangle([0, 0, W - 1, 519], fill=(255, 0, 0, 28))
    d.text((20, 40), '禁畫區：下巴以上不可畫任何身體內容', font=fs, fill=(200, 0, 0, 255))
    d.rectangle([290, 160, 510, 520], outline=(200, 0, 0, 200), width=3)
    d.text((300, 480), '臉部範圍（手不可進入）', font=f, fill=(200, 0, 0, 255))
    d.rectangle([420, 690, 512, 780], fill=(255, 200, 0, 90), outline=(200, 140, 0, 255), width=2)
    d.text((520, 720), 'Logo 中心 (466,735)', font=f, fill=(160, 100, 0, 255))
    d.text((520, 748), '配件禁畫、軀幹畫素面', font=f, fill=(160, 100, 0, 255))
    for y, name, c in LINES:
        d.line([(0, y), (W, y)], fill=c + (200,), width=2)
        d.text((8, y - 28), name, font=f, fill=c + (255,))
    d.line([(CX, 0), (CX, H)], fill=(0, 0, 0, 120), width=1)
    for x, y in ((400, 520), (360, 1960), (440, 1960)):
        d.ellipse([x - 9, y - 9, x + 9, y + 9], outline=(220, 0, 0, 255), width=3)
    d.text((8, H - 30), f'guide_stand_{code}｜800×2000｜AVATAR_SPEC.md 第四節', font=f, fill=(60, 60, 60, 255))
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / f'guide_stand_{code}.png', optimize=True)


if __name__ == '__main__':
    for code in WIDTHS:
        make(code)
    print('已輸出', len(WIDTHS), '張到', OUT)
