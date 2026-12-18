"""把繪圖 AI 交來的完整身體打樣整理成程式可用的版本（不修改原圖）。

1. 主體內部 alpha ≥ 240 的像素改為完全不透明（生成圖常見 alpha 253，會微微透出背景）。
2. 刪除離主體 8 px 以外的低透明度雜點。
3. 依「領口中心」與「腳底線」兩個定位點等比縮放，放到規格畫布（不拉伸）。

用法：python3 tools/prep_p0_body.py 原圖 輸出 --collar X Y --foot-y Y [--canvas 800x2000] [--target-collar 400,600] [--target-foot 1960]
"""
import argparse
import numpy as np
from PIL import Image, ImageFilter

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--collar', nargs=2, type=float, required=True, help='原圖領口中心 x y')
ap.add_argument('--foot-y', type=float, required=True, help='原圖腳底 y（站姿）或參考線')
ap.add_argument('--canvas', default='800x2000')
ap.add_argument('--target-collar', default='400,600')
ap.add_argument('--target-foot', type=float, default=1960)
o = ap.parse_args()

im = Image.open(o.src).convert('RGBA')
a = np.array(im)
al = a[..., 3]
core = Image.fromarray(((al > 128) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(17))
near = np.array(core) > 0
removed = int(((al > 0) & ~near).sum())
al[~near] = 0
al[al >= 240] = 255
a[..., 3] = al
im = Image.fromarray(a)

cw, ch = map(int, o.canvas.split('x'))
tx, ty = map(float, o.target_collar.split(','))
k = (o.target_foot - ty) / (o.foot_y - o.collar[1])
im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
out = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
ox, oy = round(tx - o.collar[0] * k), round(ty - o.collar[1] * k)
out.paste(im, (ox, oy), im)
out.save(o.dst, optimize=True)
print(f'縮放 {k:.4f}，位移 ({ox}, {oy})，刪除雜點 {removed} px')
