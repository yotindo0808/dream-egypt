"""產生新人物系統的暫代分件（AVATAR_SPEC.md 第四、六節），只用來開發與測試程式。

正式分件由 ChatGPT 依規格繪製後，以相同檔名放進 assets/avatar/web/ 即可替換。
執行：python3 tools/make_avatar_placeholders.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

W, H, CX = 800, 2000, 400
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'avatar' / 'web'
RED, RED_D = (126, 26, 30, 255), (94, 18, 21, 255)
# 灰階膚色：中間調 #808080，輪廓深灰
SKIN, SKIN_D, LINE = (128, 128, 128, 255), (100, 100, 100, 255), (60, 60, 60, 255)

BODIES = {
    #          肩    胸    腰    臀  大腿 小腿
    'f-std': (280, 240, 205, 272, 102, 68),
    'm-std': (316, 262, 232, 256, 108, 74),
}


def canvas():
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def save(img, name):
    img.save(OUT / name, optimize=True)


def leg_poly(w, foot_x, side, top=1160, bottom=1960, ext=0):
    sh, ch, wa, hp, th, ca = w
    return [(CX + side * (hp / 2 + ext), top), (foot_x + side * (th + ext), 1300),
            (foot_x + side * (ca + ext), 1700), (foot_x + side * (34 + ext), 1880),
            (foot_x + side * (36 + ext), bottom), (foot_x - side * (24 + ext), bottom),
            (foot_x - side * (22 + ext), 1880), (foot_x - side * (ca - 20 + ext), 1700),
            (CX + side * 4, 1270)]


def make_body(code, w):
    sh, ch, wa, hp, th, ca = w
    # 脖子
    img, d = canvas()
    d.rounded_rectangle([CX - 40, 470, CX + 40, 612], 18, fill=SKIN, outline=LINE, width=3)
    d.rectangle([CX - 40, 580, CX + 40, 612], fill=SKIN_D)
    save(img, f'av_neck_{code}_v1.png')
    # 團服軀幹（素面，不畫 Logo）
    img, d = canvas()
    body = [(CX - sh / 2, 622), (CX - ch / 2 - 6, 760), (CX - wa / 2 - 14, 960), (CX - hp / 2 - 10, 1100),
            (CX + hp / 2 + 10, 1100), (CX + wa / 2 + 14, 960), (CX + ch / 2 + 6, 760), (CX + sh / 2, 622)]
    d.polygon(body, fill=RED, outline=RED_D)
    d.line(body + [body[0]], fill=RED_D, width=4)
    d.ellipse([CX - 52, 572, CX + 52, 640], fill=RED_D)       # 羅紋領口
    d.ellipse([CX - 42, 578, CX + 42, 626], fill=(0, 0, 0, 0))
    d.line([(CX - hp / 2 - 6, 1094), (CX + hp / 2 + 6, 1094)], fill=RED_D, width=6)
    save(img, f'av_torso_{code}_tee_v1.png')
    # 雙腿（灰階）
    img, d = canvas()
    for fx, s in ((360, -1), (440, 1)):
        d.polygon(leg_poly(w, fx, s, top=1040), fill=SKIN, outline=LINE)
    d.polygon([(CX - hp / 2, 1040), (CX + hp / 2, 1040), (CX + 4, 1270), (CX - 4, 1270)], fill=SKIN)
    save(img, f'av_legs_{code}_stand_v1.png')
    # 手臂與袖子：stand、wave
    for pose in ('stand', 'wave'):
        arms, da = canvas()
        slv, ds = canvas()
        for side in (-1, 1):
            sx = CX + side * sh / 2
            raised = pose == 'wave' and side == -1          # 畫面左手（穿著者右手）舉起
            if raised:
                elbow, hand = (sx - 70, 560), (sx - 40, 380)
            else:
                elbow, hand = (sx + side * 18, 960), (sx + side * 8, 1250)
            da.line([(sx, 650), elbow, hand], fill=SKIN, width=58, joint='curve')
            da.ellipse([hand[0] - 34, hand[1] - 40, hand[0] + 34, hand[1] + 40], fill=SKIN, outline=LINE, width=3)
            # 袖子：肩膀到上臂中段
            mid = ((sx + elbow[0]) / 2, (650 + elbow[1]) / 2)
            ds.line([(sx - side * 14, 640), mid], fill=RED, width=86)
            ds.ellipse([mid[0] - 43, mid[1] - 20, mid[0] + 43, mid[1] + 20], fill=RED_D)
        save(arms, f'av_arms_{code}_{pose}_v1.png')
        save(slv, f'av_sleeves_{code}_{pose}_v1.png')
    # 下身
    bottoms = {
        'jeans': ((52, 74, 110, 255), 1900, 6),
        'chinos': ((176, 150, 104, 255), 1900, 8),
        'shorts': ((70, 78, 70, 255), 1480, 14),
    }
    for name, (col, hem, ext) in bottoms.items():
        img, d = canvas()
        for fx, s in ((360, -1), (440, 1)):
            poly = leg_poly(w, fx, s, top=1000, bottom=1960, ext=ext)
            d.polygon(poly, fill=col)
        d.polygon([(CX - hp / 2 - ext, 1000), (CX + hp / 2 + ext, 1000), (CX + 6, 1280), (CX - 6, 1280)], fill=col)
        d.rectangle([0, hem, W, H], fill=(0, 0, 0, 0))
        save(img, f'av_bottom_{code}_{name}_v1.png')
    img, d = canvas()
    d.polygon([(CX - hp / 2 - 8, 1000), (CX + hp / 2 + 8, 1000), (CX + 170, 1600), (CX - 170, 1600)],
              fill=(40, 52, 82, 255), outline=(25, 32, 52, 255))
    save(img, f'av_bottom_{code}_skirt_v1.png')


def make_shared():
    # 鞋（所有體型共用）
    for name, col in (('sneakers', (236, 236, 230, 255)), ('sandals', (120, 80, 50, 255))):
        img, d = canvas()
        for fx in (360, 440):
            d.rounded_rectangle([fx - 34, 1890, fx + 40, 1962], 20, fill=col, outline=LINE, width=3)
        save(img, f'av_shoes_all_{name}_v1.png')
    # Logo 暫代：只在正式 Logo 不存在時才產生（12/18 起已有正式 Logo）
    if (OUT / 'av_logo_bittermelon_v1.png').exists():
        return
    img = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([176, 60, 336, 452], fill=(250, 248, 240, 255))
    for y in range(110, 420, 46):
        d.ellipse([214, y, 238, y + 22], fill=(0, 0, 0, 0))
        d.ellipse([274, y + 20, 298, y + 42], fill=(0, 0, 0, 0))
    d.polygon([(256, 60), (230, 20), (290, 30)], fill=(250, 248, 240, 255))
    img.save(OUT / 'av_logo_bittermelon_v1.png', optimize=True)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for code, w in BODIES.items():
        make_body(code, w)
    make_shared()
    print('已輸出到', OUT)
