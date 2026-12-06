#!/usr/bin/env python3
"""產生第一版暫代素材（SVG）。正式素材由 ChatGPT 依 DESIGN.md 製作後直接覆蓋或改設定檔路徑。

座標系統與 DESIGN.md 一致：
- 身體模板畫布 800 x 2000，下巴接合點 (400, 520)，腳底中心 (400, 1960)
- 場景畫布 1440 x 1920
"""
import os

ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets')
INK = '#2b2622'
SKIN = '#e3b48f'
SKIN_SH = '#c99673'
SHIRT = '#7e1a1e'      # 團服主色：使用者確認以室內衣架照為準（2026-12-06）
SHIRT_SH = '#5e1215'
SW = 5                 # 線條粗細


def svg(w, h, body, comment=''):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">\n'
            f'<!-- 暫代素材 PLACEHOLDER {comment} -->\n{body}\n</svg>\n')


def write(rel, content):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(content)


# ---------- 上半身（脖子、團服、手臂） ----------
def upper(g, pose):
    sh = 150 if g == 'male' else 128          # 肩膀半寬
    hem = 112 if g == 'male' else 104         # 衣襬半寬
    arm = 34 if g == 'male' else 30
    p = []
    # 脖子：從下巴上方延伸到領口，讓真人頭部的脖子可以覆蓋接合
    p.append(f'<path d="M365 470 L435 470 L440 610 L360 610 Z" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>')
    p.append(f'<path d="M365 560 Q400 590 435 560 L438 600 Q400 620 362 600 Z" fill="{SKIN_SH}"/>')

    L, R = 400 - sh, 400 + sh
    # 手臂（先畫，在衣服下面）
    if pose == 'stand':
        p.append(f'<path d="M{L+14} 700 Q{L-30} 900 {L-20} 1120 L{L-20+2*arm} 1120 Q{L+12} 920 {L+60} 760 Z" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>')
        p.append(f'<ellipse cx="{L-20+arm}" cy="1140" rx="{arm+4}" ry="44" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>')
    else:  # wave：觀眾左側手臂舉起揮手（旅遊拍照姿勢）
        p.append(f'<path d="M{L+20} 680 Q{L-90} 620 {L-120} 380 L{L-120+2*arm} 372 Q{L-40} 580 {L+50} 640 Z" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>')
        p.append(f'<ellipse cx="{L-120+arm}" cy="345" rx="{arm+6}" ry="50" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>')
        p.append(f'<path d="M{L-150} 330 l-14 -40 M{L-128} 312 l-6 -46 M{L-104} 308 l4 -46" stroke="{INK}" stroke-width="{SW}" stroke-linecap="round"/>')
    p.append(f'<path d="M{R-14} 700 Q{R+30} 900 {R+20} 1120 L{R+20-2*arm} 1120 Q{R-12} 920 {R-60} 760 Z" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>')
    p.append(f'<ellipse cx="{R+20-arm}" cy="1140" rx="{arm+4}" ry="44" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>')

    # 團服（短袖 T-shirt）
    if pose == 'stand':
        lsleeve = f'L{L-40} 800 L{L+40} 830'
    else:
        lsleeve = f'L{L-70} 600 L{L+10} 690'
    body = (f'M360 600 Q400 640 440 600 L{R-20} 612 Q{R+20} 640 {R+40} 800 L{R-40} 830 '
            f'L{400+hem} 1110 Q400 1126 {400-hem} 1110 L{L+40} 830 ' + lsleeve.replace('L', 'L', 1) +
            f' Q{L+20} 640 {L+20} 612 Z')
    # 重新整理左袖順序，避免路徑交錯
    if pose == 'stand':
        body = (f'M360 600 Q400 640 440 600 L{R-20} 612 Q{R+20} 640 {R+40} 800 L{R-40} 830 '
                f'L{400+hem} 1110 Q400 1126 {400-hem} 1110 L{L+40} 830 L{L-40} 800 Q{L-20} 640 {L+20} 612 Z')
    else:
        body = (f'M360 600 Q400 640 440 600 L{R-20} 612 Q{R+20} 640 {R+40} 800 L{R-40} 830 '
                f'L{400+hem} 1110 Q400 1126 {400-hem} 1110 L{L+40} 830 L{L+30} 700 L{L-50} 610 L{L+10} 600 Q{L+30} 606 {L+40} 612 Z')
    p.append(f'<path d="{body}" fill="{SHIRT}" stroke="{INK}" stroke-width="{SW}" stroke-linejoin="round"/>')
    p.append(f'<path d="M{400-hem+18} 1080 Q400 1098 {400+hem-18} 1080 L{400+hem} 1110 Q400 1126 {400-hem} 1110 Z" fill="{SHIRT_SH}"/>')
    p.append(f'<path d="M360 600 Q400 640 440 600" fill="none" stroke="{SHIRT_SH}" stroke-width="12"/>')
    # 左胸白色小圖案：位置示意，正式圖案以團服照片為準（穿著者左胸＝畫面右側）
    # 左胸白色小圖案（簡化示意：保齡球＋波浪狀拖尾）。正式素材須依參考照片描繪原圖，不可使用這個示意圖形。
    p.append('<g transform="translate(472 730)" stroke="#3a1015" stroke-width="1.5">'
             '<path d="M-6 6 L-26 -4 Q-30 -10 -25 -14 Q-28 -20 -22 -23 Q-22 -29 -15 -30 Q-12 -36 -5 -35 Q0 -40 6 -37 Q11 -40 14 -35 L18 -40 Q22 -38 19 -33 L8 -4 Z" fill="#f4efe6"/>'
             '<path d="M-22 -16 Q-12 -22 -2 -20 Q6 -26 14 -28 M-20 -8 Q-10 -14 0 -12" fill="none" stroke-width="1.2"/>'
             '<circle cx="6" cy="8" r="14" fill="#f4efe6"/>'
             '<circle cx="6" cy="8" r="10.5" fill="none" stroke-width="1.2"/>'
             '<circle cx="3" cy="3" r="2.2" fill="#3a1015" stroke="none"/><circle cx="9" cy="4" r="2.2" fill="#3a1015" stroke="none"/><circle cx="6" cy="10" r="2.2" fill="#3a1015" stroke="none"/>'
             '</g>')
    return svg(800, 2000, '\n'.join(p), f'body_{g}_upper_{pose}')


# ---------- 下半身（褲裙、腿、鞋） ----------
def shoe(x, color='#f2efe8'):
    return (f'<path d="M{x-46} 1912 L{x+40} 1912 Q{x+70} 1930 {x+64} 1960 L{x-50} 1960 Q{x-56} 1930 {x-46} 1912 Z" '
            f'fill="{color}" stroke="{INK}" stroke-width="{SW}"/>')


def lower(g, kind):
    hip = 118 if g == 'male' else 124
    lx, rx = 400 - 62, 400 + 62               # 雙腳中心
    p = []
    def legs(top):
        return (f'<path d="M{lx-34} {top} L{lx-30} 1916 L{lx+30} 1916 L{lx+34} {top} Z" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>'
                f'<path d="M{rx-34} {top} L{rx-30} 1916 L{rx+30} 1916 L{rx+34} {top} Z" fill="{SKIN}" stroke="{INK}" stroke-width="{SW}"/>')
    if kind in ('jeans', 'trousers'):
        c = '#3d5b86' if kind == 'jeans' else '#b9a27a'
        p.append(f'<path d="M{400-hip} 1060 L{400+hip} 1060 L{rx+48} 1916 L{rx-40} 1916 L400 1210 L{lx+40} 1916 L{lx-48} 1916 Z" fill="{c}" stroke="{INK}" stroke-width="{SW}" stroke-linejoin="round"/>')
        if kind == 'jeans':
            p.append(f'<path d="M{lx-6} 1250 L{lx-10} 1900 M{rx+6} 1250 L{rx+10} 1900" stroke="#c7a25a" stroke-width="3" stroke-dasharray="10 8"/>')
        p.append(shoe(lx) + shoe(rx))
    elif kind == 'shorts':
        p.append(legs(1300))
        p.append(f'<path d="M{400-hip} 1060 L{400+hip} 1060 L{rx+56} 1420 L{rx-46} 1430 L400 1230 L{lx+46} 1430 L{lx-56} 1420 Z" fill="#c9b48a" stroke="{INK}" stroke-width="{SW}" stroke-linejoin="round"/>')
        p.append(shoe(lx, '#ffffff') + shoe(rx, '#ffffff'))
    elif kind == 'wide':
        p.append(f'<path d="M{400-hip} 1060 L{400+hip} 1060 L{rx+86} 1916 L{rx-56} 1916 L400 1230 L{lx+56} 1916 L{lx-86} 1916 Z" fill="#2c2c2c" stroke="{INK}" stroke-width="{SW}" stroke-linejoin="round"/>')
        p.append(shoe(lx, '#8a6a4a') + shoe(rx, '#8a6a4a'))
    elif kind == 'skirt':
        p.append(legs(1300))
        p.append(f'<path d="M{400-hip+6} 1060 L{400+hip-6} 1060 L{400+hip+70} 1580 Q400 1610 {400-hip-70} 1580 Z" fill="#5b6b3c" stroke="{INK}" stroke-width="{SW}" stroke-linejoin="round"/>')
        p.append(shoe(lx, '#e8dcc4') + shoe(rx, '#e8dcc4'))
    return svg(800, 2000, '\n'.join(p), f'body_{g}_lower_{kind}')


# ---------- 吉薩金字塔場景 ----------
def scene_bg():
    W, H = 1440, 1920
    p = [
        '<defs>'
        '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb2d6"/><stop offset="0.7" stop-color="#cfe3ea"/><stop offset="1" stop-color="#f3e3c3"/></linearGradient>'
        '<linearGradient id="sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2c48f"/><stop offset="1" stop-color="#c9a066"/></linearGradient>'
        '</defs>',
        f'<rect width="{W}" height="1120" fill="url(#sky)"/>',
        '<circle cx="1180" cy="250" r="90" fill="#fff6d8" opacity="0.9"/>',
        # 遠方金字塔
        '<path d="M60 1110 L300 840 L540 1110 Z" fill="#d6b27a"/><path d="M300 840 L540 1110 L380 1110 Z" fill="#b88f58"/>',
        # 主金字塔（右側）
        '<path d="M520 1120 L1000 470 L1480 1120 Z" fill="#dcb67c"/><path d="M1000 470 L1480 1120 L1150 1120 Z" fill="#b5884f"/>',
        # 中金字塔（左後）
        '<path d="M180 1120 L560 640 L940 1120 Z" fill="#e0bd85"/><path d="M560 640 L940 1120 L680 1120 Z" fill="#bd9159"/>',
        # 石塊紋理
        *[f'<path d="M{1000-(y-470)*0.738:.0f} {y} L{1000+(y-470)*0.738:.0f} {y}" stroke="#a37a45" stroke-width="2" opacity="0.35"/>' for y in range(520, 1120, 46)],
        f'<rect y="1100" width="{W}" height="{H-1100}" fill="url(#sand)"/>',
        '<path d="M0 1180 Q360 1140 720 1190 T1440 1170 L1440 1240 L0 1240 Z" fill="#d9b67d" opacity="0.6"/>',
        '<path d="M0 1420 Q420 1360 820 1430 T1440 1400" fill="none" stroke="#b98d55" stroke-width="4" opacity="0.4"/>',
        '<path d="M0 1600 Q500 1540 900 1610 T1440 1580" fill="none" stroke="#b98d55" stroke-width="4" opacity="0.35"/>',
        '<text x="720" y="1880" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#7a5a30" opacity="0.5">PLACEHOLDER 暫代場景 scene_giza_bg</text>',
    ]
    return svg(W, H, '\n'.join(p), 'scene_giza_bg')


def scene_fg():
    W = 1440
    p = [
        # 前景沙丘：邊緣落在腳底定位線附近，讓鞋底「陷」進沙裡，避免人物漂浮
        '<path d="M0 1822 Q240 1782 520 1806 Q720 1826 940 1808 Q1200 1784 1440 1816 L1440 1920 L0 1920 Z" fill="#cfa86e"/>',
        '<path d="M0 1822 Q240 1782 520 1806 Q720 1826 940 1808 Q1200 1784 1440 1816" fill="none" stroke="#e7cc98" stroke-width="6"/>',
        '<ellipse cx="160" cy="1840" rx="70" ry="22" fill="#a98352"/><ellipse cx="1300" cy="1860" rx="50" ry="16" fill="#a98352"/>',
    ]
    return svg(W, 1920, '\n'.join(p), 'scene_giza_fg')


if __name__ == '__main__':
    for g in ('male', 'female'):
        for pose in ('stand', 'wave'):
            write(f'bodies/body_{g}_upper_{pose}_v1.svg', upper(g, pose))
        for k in ('jeans', 'trousers', 'shorts', 'wide', 'skirt'):
            write(f'bodies/body_{g}_lower_{k}_v1.svg', lower(g, k))
    write('scenes/scene_giza_bg_v1.svg', scene_bg())
    write('scenes/scene_giza_fg_v1.svg', scene_fg())
    print('ok')
