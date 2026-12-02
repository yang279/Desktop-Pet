"""即梦视频 → 透明宠物 APNG 管线
用法: python3 process_jimeng.py <video.mp4> [输出.apng]

步骤: 抽帧 → HSV绿幕抠像+despill → 最佳循环点 → 缩放 → APNG
"""
import sys, os, glob, math, colorsys
from PIL import Image

FFMPEG = os.path.expanduser("~/Library/Python/3.9/lib/python/site-packages/imageio_ffmpeg/binaries/ffmpeg-macos-x86_64-v7.1")
WORK = "/tmp/jimeng_work"
OUT_SIZE = 320          # 输出边长
FPS = 12                # 抽帧率
GREEN_HUE = (0.22, 0.48)  # 色相范围 (归一化, 绿色约 0.22-0.48)
GREEN_SAT_MIN = 0.25     # 饱和度下限
MIN_LOOP = 8             # 循环至少保留帧数


def extract(video):
    os.makedirs(WORK, exist_ok=True)
    for f in glob.glob(f"{WORK}/*.png"):
        os.remove(f)
    os.system(f'{FFMPEG} -y -loglevel error -i "{video}" -vf "fps={FPS}" {WORK}/f_%04d.png')
    files = sorted(glob.glob(f"{WORK}/f_*.png"))
    assert files, "抽帧失败"
    return files


def is_green(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    return GREEN_HUE[0] <= h <= GREEN_HUE[1] and s >= GREEN_SAT_MIN and v > 0.15


def chroma_key(img):
    """绿幕抠像 + despill + 软边缘"""
    img = img.convert("RGBA")
    w, h = img.size
    px = img.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if is_green(r, g, b):
                px[x, y] = (r, g, b, 0)
            else:
                # despill: 绿通道不超过 R/B 的最大值+容差
                m = max(r, b)
                if g > m + 12:
                    px[x, y] = (r, m + 12, b, a)
    return img


def diff_frames(a, b):
    da, db = a.convert("RGB").getdata(), b.convert("RGB").getdata()
    total = sum(abs(p[0]-q[0]) + abs(p[1]-q[1]) + abs(p[2]-q[2]) for p, q in zip(da, db))
    return total / len(da)


def find_best_loop(frames):
    """找差异最小的循环切点: 返回 (start, end) 用 frames[start..end] 循环"""
    n = len(frames)
    small = [f.resize((64, 64)) for f in frames]
    best, best_d = (0, n - 1), float("inf")
    for i in range(n):
        for j in range(i + MIN_LOOP, n):
            d = diff_frames(small[i], small[j])
            if d < best_d:
                best_d, best = d, (i, j)
    return best, best_d


def make_apng(video, out_path):
    files = extract(video)
    print(f"抽取 {len(files)} 帧 @ {FPS}fps")
    frames = [chroma_key(Image.open(f)) for f in files]

    (start, end), d = find_best_loop(frames)
    print(f"最佳循环点: 帧{start}↔帧{end} (差{d:.1f}, 保留 {end-start+1} 帧)")

    loop = frames[start:end + 1]
    if d > 8:  # 仍有差异, 做末尾淡出过渡
        print("仍有差异, 末尾向首帧淡合")
        blend = []
        for k, fr in enumerate(loop[-3:]):
            a = k + 1
            blended = Image.blend(fr.convert("RGBA"), loop[0].convert("RGBA"), a / 4)
            blend.append(blended)
        loop = loop[:-3] + blend

    loop = [f.resize((OUT_SIZE, OUT_SIZE), Image.LANCZOS) for f in loop]

    # 裁到内容 bbox
    alpha = loop[0].split()[3]
    bbox = alpha.getbbox()
    if bbox:
        m = 8
        l, t, r, b = bbox
        l, t = max(0, l - m), max(0, t - m)
        r, b = min(OUT_SIZE, r + m), min(OUT_SIZE, b + m)
        side = max(r - l, b - t)
        canvas_frames = []
        for fr in loop:
            c = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            c.paste(fr.crop((l, t, r, b)), ((side - (r - l)) // 2, (side - (b - t)) // 2))
            canvas_frames.append(c)
        loop = canvas_frames

    dur = int(1000 / FPS)
    loop[0].save(out_path, save_all=True, append_images=loop[1:], duration=dur, loop=0, disposal=2, optimize=True)
    size_kb = os.path.getsize(out_path) // 1024
    print(f"✓ {out_path} ({len(loop)} 帧, {size_kb}KB)")


if __name__ == "__main__":
    video = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else "/tmp/pet_anim.apng"
    make_apng(video, out)
