"""即梦视频 → 透明宠物 APNG 管线 v4
用法: python3 process_jimeng.py <video.mp4> <输出.apng> [fade帧数]

v4 改进 (暗橄榄绿幕适配):
- 绿 mask 加亮度地板 v>0.50: 豆包把绿幕渲染成亮橄榄绿(v≥0.51), 而猪身上的菜叶/
  腿部绿调暗部更暗(v≤0.50); 只抠"亮绿"、保住"暗绿", 菜叶不再连通背景被整块抠走
  (修复走路/待机时菜叶逐帧闪烁), 腿部暗部同理保留
- 副作用(可接受): 地面阴影的暗核心(v<0.50)保留为脚下软接触阴影

v2 改进:
- 连通域抠像(scipy): 只抠与边缘连通的绿幕, 身体不受影响
- despill + 边缘半透明: 清除猪边缘绿色残留
- 步态周期对齐: 自相关检测动作周期, 循环点取整数周期(同相位), 消除混合鬼影
- 尺寸归一化: 猪高统一260px/320画布/底对齐, 多条素材显示大小一致
"""
import sys, os, glob, math, colorsys
import numpy as np
from scipy import ndimage
from PIL import Image, ImageChops

FFMPEG = os.path.expanduser("~/Library/Python/3.9/lib/python/site-packages/imageio_ffmpeg/binaries/ffmpeg-macos-x86_64-v7.1")
WORK = "/tmp/jimeng_work"
FPS = 12
CANVAS = 320
TARGET_H = 260
MIN_LOOP = 8


def extract(video):
    os.makedirs(WORK, exist_ok=True)
    for f in glob.glob(f"{WORK}/*.png"):
        os.remove(f)
    os.system(f'{FFMPEG} -y -loglevel error -i "{video}" -vf "fps={FPS},scale=512:512" {WORK}/f_%04d.png')
    files = sorted(glob.glob(f"{WORK}/f_*.png"))
    assert files, "抽帧失败"
    return files


def chroma_key(img):
    """v3: 腐蚀防连坐 + 连通域绿幕抠像 + 边界带 despill"""
    im = np.asarray(img.convert("RGB")).astype(np.float32) / 255.0
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    mx, mn = im.max(-1), im.min(-1)
    d = mx - mn
    v = mx
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0.0)
    h = np.zeros_like(mx)
    m = d > 1e-6
    gm = m & (g >= mx)
    h[gm] = (2.0 + (b[gm] - r[gm]) / d[gm]) / 6.0
    rm = m & (r >= mx) & ~gm
    h[rm] = ((g[rm] - b[rm]) / d[rm]) / 6.0
    bm = m & (b >= mx) & ~gm & ~rm
    h[bm] = (4.0 + (r[bm] - g[bm]) / d[bm]) / 6.0

    # v4: 亮度地板 0.50 —— 背景是亮橄榄绿(v≥0.51), 猪的菜叶/暗部更暗(v≤0.50);
    # 只抠亮绿, 暗绿的猪身部分不再连通背景, 菜叶/腿部暗部稳定保留
    green = (h >= 0.17) & (h <= 0.53) & (s >= 0.13) & (v > 0.50)
    labels, _ = ndimage.label(green)
    edge = set(labels[0, :]) | set(labels[-1, :]) | set(labels[:, 0]) | set(labels[:, -1])
    edge.discard(0)
    bg = np.isin(labels, list(edge)) if edge else np.zeros_like(green)

    alpha = np.where(bg, 0, 255).astype(np.uint8)

    # despill + 边缘混合色半透明
    spill = g - np.maximum(r, b)
    edgegreen = (h >= 0.20) & (h <= 0.50) & (spill > 0.015) & (~bg)
    over = np.clip((spill - 0.015) / 0.30, 0, 1)
    if edgegreen.any():
        alpha = np.where(edgegreen, (alpha * (1 - over * 0.9)).astype(np.uint8), alpha)
    g2 = np.minimum(g, np.maximum(r, b) + 0.02)

    out = np.stack([r, g2, b], -1)
    out = (np.clip(out, 0, 1) * 255).astype(np.uint8)
    rgba = np.dstack([out, alpha])
    return Image.fromarray(rgba, "RGBA")


def diff_frames(a, b):
    da = np.asarray(a.convert("RGB"), dtype=np.int16)
    db = np.asarray(b.convert("RGB"), dtype=np.int16)
    return float(np.abs(da - db).mean())


def find_period(frames):
    """自相关检测动作周期(帧数), 找不到返回 None"""
    small = [f.resize((64, 64)) for f in frames]
    seq = [diff_frames(small[i], small[i + 1]) for i in range(len(small) - 1)]
    n = len(seq)
    if n < 12:
        return None
    mean = sum(seq) / n
    var = sum((x - mean) ** 2 for x in seq) / n
    if var < 1e-6:
        return None
    best_l, best_c = None, -2.0
    for lag in range(6, n // 2):
        c = sum((seq[i] - mean) * (seq[i + lag] - mean) for i in range(n - lag)) / (var * (n - lag) + 1e-9)
        if c > best_c:
            best_c, best_l = c, lag
    return best_l if best_c > 0.25 else None


def find_best_loop(frames, period):
    """循环点: 优先整数周期(同相位), 否则全局最小差"""
    n = len(frames)
    small = [f.resize((64, 64)) for f in frames]
    best, best_d = (0, n - 1), float("inf")
    for i in range(n):
        if period:
            cands = [i + period * k for k in range(1, 7) if i + period * k < n]
        else:
            cands = range(i + MIN_LOOP, n)
        for j in cands:
            d = diff_frames(small[i], small[j])
            if d < best_d:
                best_d, best = d, (i, j)
    return best, best_d


def smoothstep(t):
    return t * t * (3 - 2 * t)


def cross_fade(loop, fade_n):
    fade_n = min(fade_n, len(loop) // 3)
    if fade_n < 2:
        return loop
    head = loop[0].convert("RGBA")
    out = loop[:-fade_n]
    for k in range(fade_n):
        w = smoothstep((k + 1) / fade_n)
        out.append(Image.blend(loop[-fade_n + k].convert("RGBA"), head, w))
    return out


def remove_artifacts(frames):
    """删除远离猪主体的小前景块(水印/噪点); 紧邻主体的小块(蹄子碎片)保留"""
    out = []
    for f in frames:
        a = np.asarray(f).copy()
        fg = a[..., 3] > 30
        labels, n = ndimage.label(fg)
        if n > 1:
            sizes = ndimage.sum(fg, labels, range(1, n + 1))
            main = int(np.argmax(sizes)) + 1
            near = ndimage.binary_dilation(labels == main, iterations=8)
            for cid in range(1, n + 1):
                if cid == main:
                    continue
                m = labels == cid
                if sizes[cid - 1] < sizes[main - 1] * 0.03 and not (near & m).any():
                    a[..., 3][m] = 0
        out.append(Image.fromarray(a))
    return out


def normalize(frames):
    """统一大小: bbox 裁剪 → 等比缩放到猪高 260 → 320 画布底对齐(保持纵横比)"""
    union = Image.new("L", frames[0].size, 0)
    for f in frames:
        union = ImageChops.lighter(union, f.split()[3])
    bbox = union.getbbox()
    assert bbox, "抠像后无内容"
    l, t, r, b = bbox
    bw, bh = r - l, b - t
    scale = min(TARGET_H / bh, (CANVAS - 12) / bw)  # 高≤260 且 宽≤308, 不贴边
    out = []
    for f in frames:
        crop = f.crop((l, t, r, b))
        nw, nh = max(1, round(bw * scale)), TARGET_H
        fr = crop.resize((nw, nh), Image.LANCZOS)
        c = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
        c.paste(fr, ((CANVAS - nw) // 2, CANVAS - nh), fr)
        out.append(c)
    return out


def make_apng(video, out_path, fade_n=3, seg=None):
    files = extract(video)
    if seg is not None:
        s, e = seg
        files = [f for i, f in enumerate(files) if s <= i / FPS < e]
        print(f"分段 {s}~{e}s: 取 {len(files)} 帧")
    assert files, "该时间段无帧"
    print(f"抽取 {len(files)} 帧 @ {FPS}fps")
    frames = [chroma_key(Image.open(f)) for f in files]
    frames = remove_artifacts(frames)

    period = find_period(frames)
    print(f"检测动作周期: {period} 帧" if period else "未检测到明显周期")

    (start, end), d = find_best_loop(frames, period)
    tag = f"(={(end - start) // period}个周期)" if period and (end - start) % period == 0 else ""
    print(f"循环点: 帧{start}↔帧{end} 差{d:.1f} 保留{end - start + 1}帧 {tag}")

    loop = frames[start:end + 1]
    if d > 6:
        print(f"差异 {d:.1f} > 6, 末尾 {fade_n} 帧缓动淡合")
        loop = cross_fade(loop, fade_n)

    loop = normalize(loop)
    dur = int(1000 / FPS)
    loop[0].save(out_path, save_all=True, append_images=loop[1:], duration=dur, loop=0, disposal=2, optimize=True)
    print(f"✓ {out_path} ({len(loop)} 帧, {os.path.getsize(out_path) // 1024}KB)")


if __name__ == "__main__":
    # 用法:
    #   单动画:  python3 process_jimeng.py <video> <输出.apng> [fade帧数]
    #   多分段:  python3 process_jimeng.py <video> <输出前缀> 动作名=起秒-止秒 ... [fade帧数]
    #            例: python3 process_jimeng.py v.mp4 out/pig_ walk_left=0-4 walk_right=5-10 3
    video = sys.argv[1]
    segs = []
    fade = 3
    prefix = ""
    for arg in sys.argv[2:]:
        if "=" in arg:
            name, rng = arg.split("=", 1)
            s, e = rng.split("-")
            segs.append((name, float(s), float(e)))
        elif arg.isdigit():
            fade = int(arg)
        elif not prefix:
            prefix = arg
    if segs:
        assert prefix, "多分段模式需要输出前缀参数"
        for name, s, e in segs:
            make_apng(video, f"{prefix}{name}.apng", fade, seg=(s, e))
    else:
        out = sys.argv[2] if len(sys.argv) > 2 else "/tmp/pet_anim.apng"
        make_apng(video, out, fade)
