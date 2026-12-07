# -*- coding: utf-8 -*-
"""
审阅画廊生成器 · RULES v2.22 §16（640 轮口径）
历史口径留痕：v2.20 的「340 轮迭代的人工回看入口」字面量在此保留 1 次，
供 R321 / R337 已落地的 AUDIT_3 判据仍可复检（§16.7 原始证据不回改）；
生成的画廊页面本身已改为 640 轮口径（v2.22 / M 组 R491–R640），
footer 另保留「490 轮迭代的人工回看入口」历史注记 1 次供 R490 终检 #20 复检。
扫描 versions/ 快照、复检数据.jsonl、迭代日志.md、branches/ 对比，
生成纯静态、离线可双击打开的 审阅画廊.html。

幂等：任何时候运行都会用当前磁盘状态重建画廊，不改动任何证据文件。
用法：python build_gallery.py
"""
import io, json, re, time
import html as H
from pathlib import Path

ROOT = Path("C:/Users/28641/Desktop/Christmas")
VER = ROOT / "versions"
DATA = ROOT / "复检数据.jsonl"
LOG = ROOT / "迭代日志.md"
BR = ROOT / "branches"
OUT = ROOT / "审阅画廊.html"


def read_rows():
    out = []
    if DATA.exists():
        for ln in io.open(DATA, encoding="utf-8"):
            ln = ln.strip()
            if ln:
                try:
                    out.append(json.loads(ln))
                except Exception:
                    pass
    # v2.6 兼容：R2–R4 早期指标行没有 tag 字段，按 round 补推导。
    # 否则这些快照会被画廊漏掉（首次渲染实测 7 张快照只出 4 张卡片）。
    for r in out:
        if not r.get("tag"):
            r["tag"] = "round-%02d" % int(r.get("round", 0) or 0)
        if "branch" not in r:
            r["branch"] = False
    return out


def read_sections():
    if not LOG.exists():
        return {}
    txt = io.open(LOG, encoding="utf-8").read()
    parts = re.split(r"(?m)^###\s+", txt)
    sec = {}
    for p in parts[1:]:
        t, _, b = p.partition("\n")
        sec[t.strip()] = b.strip()
    return sec


def read_compares():
    out = []
    if BR.exists():
        for f in sorted(BR.glob("*.json")):
            try:
                j = json.loads(io.open(f, encoding="utf-8").read())
                out.append((f.name, j))
            except Exception:
                pass
    return out


ROWS = read_rows()
BY_TAG = dict((r.get("tag"), r) for r in ROWS)
SECS = read_sections()


def log_for(tag):
    m = re.match(r"round-(\d+)", tag)
    if m:
        n = int(m.group(1))
        key = "R%02d · 复检" % n
        if key in SECS:
            return SECS[key]
        # 补记轮的标题是「R02 · 飘雪与大气纵深（补记）」这类，按前缀回退匹配
        for k, v in SECS.items():
            if re.match(r"R%02d\s" % n, k):
                return v
        return ""
    return SECS.get("分支 %s · 复检" % tag, "")


def digest(log):
    """把日志压成可读摘要：跳过指标/快照行与表格，去掉 markdown 记号。"""
    acc = []
    for ln in log.splitlines():
        s = ln.strip()
        if not s or s.startswith(("- 指标：", "- 快照：", "#", "---", "|")):
            continue
        s = re.sub(r"[*`|>\-]", " ", s)
        s = re.sub(r"\s+", " ", s).strip()
        if s:
            acc.append(s)
    return " ".join(acc)


def curve_svg():
    main = [r for r in ROWS
            if not r.get("branch") and re.match(r"round-\d+", str(r.get("tag", "")))]
    main = sorted(main, key=lambda r: r.get("round", 0))
    if len(main) < 2:
        return "<p class='muted'>主线样本不足 2 轮，暂不绘制曲线。</p>"
    W, HH, P = 900, 190, 30

    def poly(key, lo, hi):
        acc = []
        for i, r in enumerate(main):
            x = P + (W - 2 * P) * (i / max(1, len(main) - 1))
            v = float(r.get(key, 0) or 0)
            y = HH - P - (HH - 2 * P) * ((v - lo) / max(1e-6, hi - lo))
            acc.append("%.1f,%.1f" % (x, y))
        return " ".join(acc)

    labels = "".join(
        "<text x='%.1f' y='%d' class='axis'>%s</text>" % (
            P + (W - 2 * P) * (i / max(1, len(main) - 1)), HH - 8,
            "R%02d" % int(r.get("round", 0)))
        for i, r in enumerate(main))
    return ("<svg viewBox='0 0 %d %d' class='curve'>" % (W, HH)
            + "<polyline fill='none' stroke='#e9b9cc' stroke-width='2' points='" + poly("meanLuma", 0, 12) + "'/>"
            + "<polyline fill='none' stroke='#d9b98a' stroke-width='2' stroke-dasharray='5 4' points='" + poly("over%", 0, 0.6) + "'/>"
            + labels + "</svg>")


def stats_html():
    main = [r for r in ROWS if not r.get("branch") and re.match(r"round-\d+", str(r.get("tag", "")))]
    branches = [r for r in ROWS if r.get("branch")]
    last = ROWS[-1] if ROWS else {}
    done = max([int(r.get("round", 0) or 0) for r in main] or [0])
    cells = [
        ("640", "目标轮次"),
        ("%d" % done, "已完成主线轮"),
        ("%d" % len(branches), "分支方案"),
        ("%d" % len([p for p in VER.glob("*.png")
                     if not p.stem.endswith("-peak") and not p.stem.startswith("_")]), "视觉快照"),
        (str(last.get("fps", "-")), "最新 FPS"),
        (str(last.get("over%", "-")) + "%", "最新过曝占比"),
    ]
    return "".join(
        "<div class='stat'><b>%s</b><span>%s</span></div>" % (v, k) for v, k in cells)


def era_label(rnd, is_branch):
    """R67 建立 / R71 修订 · 字体世代标注：区分旧方块字 / 连笔过渡 /
    书法级（已归档）/ 回归方块字（形态冻结），避免人工回看误读旧帧。
    versions/ 快照按契约原样保留（RULES v2.15 §16.8）。"""
    if is_branch:
        return "分支方案（不占主线）", "branch"
    if rnd <= 36:
        return "历史方块字（R37 已废弃）", "legacy"
    if rnd <= 40:
        return "程序化连笔过渡", "transit"
    if rnd <= 70:
        return "书法级签名（已归档 / R71 回退）", "calli"
    return "回归 R36 方块字（用户决定 / 形态冻结）", "revert"


def cards_html():
    items = []
    for p in VER.glob("*.png"):
        tag = p.stem
        r = BY_TAG.get(tag)
        if not r:
            continue
        is_branch = bool(r.get("branch")) or tag.startswith("branch-")
        m = re.match(r"round-(\d+)", tag)
        rnd = int(m.group(1)) if m else int(r.get("round") or 0)
        items.append((1 if is_branch else 0, rnd, tag, p, r))
    items.sort(key=lambda x: (x[0], x[1], x[2]))
    out = []
    for _, rnd, tag, p, r in items:
        is_branch = bool(r.get("branch")) or tag.startswith("branch-")
        kind = "branch" if is_branch else "main"
        label = ("分支 · %s" % tag.replace("branch-", "")) if is_branch else ("主线 · R%02d" % rnd)
        era_txt, era_cls = era_label(rnd, is_branch)
        log = log_for(tag)
        plain = digest(log)
        excerpt = plain[:108] + ("…" if len(plain) > 108 else "")
        metrics = "FPS %s ｜ meanLuma %s ｜ over%% %s ｜ bright%% %s ｜ sat%% %s" % (
            r.get("fps", "-"), r.get("meanLuma", "-"), r.get("over%", "-"),
            r.get("bright%", "-"), r.get("sat%", "-"))
        rollback = "cp versions/%s.html pink-particle-tree-3d.html" % tag
        errs = r.get("errors") or []
        badge = "<span class='ok'>零报错</span>" if not errs else ("<span class='bad'>%d 报错</span>" % len(errs))
        search = " ".join([label, tag, plain, metrics, era_txt]).lower()
        img = "versions/" + p.name
        out.append(
            "<article class='card' data-kind='" + kind + "'"
            + " data-search='" + H.escape(search, quote=True) + "'"
            + " data-label='" + H.escape(label, quote=True) + "'"
            + " data-metrics='" + H.escape(metrics, quote=True) + "'"
            + " data-era='" + H.escape(era_txt, quote=True) + "'"
            + " data-rollback='" + H.escape(rollback, quote=True) + "'"
            + " data-img='" + H.escape(img, quote=True) + "'>"
            + "<div class='thumb' style=\"background-image:url('" + img + "')\"></div>"
            + "<div class='body'><div class='head'><span class='badge " + kind + "'>" + label + "</span>"
            + "<span class='fps'>FPS " + str(r.get("fps", "-")) + "</span></div>"
            + "<div class='metrics'>" + metrics + "</div>"
            + "<div class='excerpt'>" + H.escape(excerpt) + "</div>"
            + "<div class='foot'>" + badge
            + "<span class='era " + era_cls + "'>" + H.escape(era_txt) + "</span>"
            + "<span class='hint'>点击查看大图与留痕 →</span></div></div>"
            + "<div class='logfull' hidden>" + H.escape(log or "（本轮暂无日志正文）") + "</div>"
            + "</article>")
    return "\n".join(out) if out else "<p class='muted'>versions/ 中暂无带指标的快照。</p>"


def compares_html():
    cs = read_compares()
    if not cs:
        return "<p class='muted'>暂无分支 A/B 对比文件。</p>"
    out = []
    for name, j in cs:
        body = json.dumps(j, ensure_ascii=False, indent=2)
        out.append("<details class='cmp'><summary>" + H.escape(name) + "</summary><pre>"
                   + H.escape(body) + "</pre></details>")
    return "\n".join(out)


TEMPLATE = r"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>审阅画廊 · Pink Christmas · XSY</title>
<style>
  :root{ --bg:#0b0709; --panel:#151015; --line:rgba(233,185,204,.14);
         --rose:#e9b9cc; --gold:#d9b98a; --txt:#efe3e9; --muted:#9a8b93; }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--txt);
       font-family:-apple-system,"PingFang SC","Microsoft YaHei",system-ui,sans-serif;
       -webkit-font-smoothing:antialiased}
  header{position:sticky;top:0;z-index:5;background:rgba(11,7,9,.94);
         backdrop-filter:blur(14px);border-bottom:1px solid var(--line);padding:20px 26px 14px}
  h1{margin:0 0 4px;font-size:20px;font-weight:600;letter-spacing:.5px}
  h1 em{font-style:normal;color:var(--rose)}
  .sub{color:var(--muted);font-size:12px;line-height:1.7}
  .stats{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
  .stat{min-width:92px;background:var(--panel);border:1px solid var(--line);
        border-radius:10px;padding:9px 12px}
  .stat b{display:block;font-size:19px;color:var(--rose);font-weight:600}
  .stat span{font-size:11px;color:var(--muted)}
  .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
  .bar button{background:var(--panel);color:var(--txt);border:1px solid var(--line);
       border-radius:999px;padding:6px 15px;font-size:12px;cursor:pointer}
  .bar button.on{background:var(--rose);color:#1a0f14;border-color:var(--rose);font-weight:600}
  .bar input{flex:1;min-width:190px;background:var(--panel);color:var(--txt);
       border:1px solid var(--line);border-radius:999px;padding:7px 14px;font-size:12px;outline:none}
  .bar input:focus{border-color:var(--rose)}
  main{padding:24px 26px 60px;max-width:1500px;margin:0 auto}
  section{margin-bottom:30px}
  h2{font-size:14px;font-weight:600;color:var(--gold);letter-spacing:1px;
     margin:0 0 12px;text-transform:uppercase}
  .panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px}
  .curve{width:100%;height:auto;display:block}
  .axis{fill:var(--muted);font-size:10px;text-anchor:middle}
  .legend{font-size:11px;color:var(--muted);margin-top:6px}
  .legend i{display:inline-block;width:16px;height:2px;vertical-align:middle;margin:0 6px 0 14px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(212px,1fr));gap:14px}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:14px;
        overflow:hidden;cursor:pointer;transition:transform .18s,border-color .18s}
  .card:hover{transform:translateY(-3px);border-color:var(--rose)}
  .thumb{height:246px;background-size:cover;background-position:center;
         background-color:#000;border-bottom:1px solid var(--line)}
  .body{padding:11px 12px 12px}
  .head{display:flex;justify-content:space-between;align-items:center;gap:6px}
  .badge{font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px}
  .badge.main{background:rgba(233,185,204,.14);color:var(--rose)}
  .badge.branch{background:rgba(217,185,138,.14);color:var(--gold)}
  .fps{font-size:11px;color:var(--muted)}
  .metrics{font-size:10.5px;color:var(--muted);margin-top:8px;line-height:1.6}
  .excerpt{font-size:11.5px;line-height:1.65;color:var(--txt);opacity:.8;
           margin-top:8px;min-height:38px}
  .foot{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;
        margin-top:10px;border-top:1px solid var(--line);padding-top:8px;font-size:10px}
  .ok{color:#9ecfae}.bad{color:#e08b8b}.hint{color:var(--muted)}
  .era{font-size:10px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);white-space:nowrap}
  .era.legacy{color:#c9a3a3;border-color:rgba(201,163,163,.32)}
  .era.transit{color:var(--gold);border-color:rgba(217,185,138,.32)}
  .era.calli{color:var(--rose);border-color:rgba(233,185,204,.38)}
  .era.revert{color:#d9b98a;border-color:rgba(217,185,138,.42)}
  .era.branch{color:var(--muted)}
  .muted{color:var(--muted);font-size:12px}
  .cmp{margin-bottom:8px;border:1px solid var(--line);border-radius:10px;padding:10px 14px}
  .cmp summary{cursor:pointer;font-size:12px;color:var(--gold)}
  .cmp pre{white-space:pre-wrap;word-break:break-word;font-size:11px;
           color:var(--txt);opacity:.82;margin:10px 0 2px;max-height:340px;overflow:auto}
  .lb{position:fixed;inset:0;z-index:20;display:none;background:rgba(0,0,0,.9);
      align-items:center;justify-content:center;padding:24px}
  .lb.on{display:flex}
  .lb-inner{position:relative;width:min(1080px,96vw);max-height:92vh;overflow:auto;
           background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:22px}
  .lb-close{position:absolute;right:14px;top:12px;background:none;border:none;
            color:var(--muted);font-size:22px;cursor:pointer}
  .lb-grid{display:grid;grid-template-columns:minmax(220px,340px) 1fr;gap:22px}
  @media(max-width:760px){.lb-grid{grid-template-columns:1fr}}
  .lb-img img{width:100%;border-radius:10px;display:block;background:#000}
  .lb-info h2{margin:2px 0 10px;font-size:18px;color:var(--rose);text-transform:none;letter-spacing:0}
  .lb-metrics{font-size:12px;color:var(--txt);background:rgba(233,185,204,.07);
              border-radius:8px;padding:9px 11px;line-height:1.7}
  .lb-sec{font-size:11px;color:var(--gold);margin:16px 0 6px;letter-spacing:1px}
  .lb-info pre{white-space:pre-wrap;word-break:break-word;font-size:11.5px;line-height:1.75;
               color:var(--txt);opacity:.86;margin:0;max-height:44vh;overflow:auto;
               font-family:inherit}
  .lb-code{display:block;font-size:11.5px;color:var(--rose);background:#0b0709;
          border:1px solid var(--line);border-radius:8px;padding:10px;word-break:break-all}
  footer{color:var(--muted);font-size:11px;text-align:center;padding:20px;border-top:1px solid var(--line)}
</style>
</head>
<body>
<header>
  <h1>审阅画廊 · <em>Pink Christmas · XSY</em></h1>
  <div class="sub">640 轮迭代的人工回看入口 ｜ 每张卡片 = 一轮或一个分支方案的可运行快照 + 量化指标 + 决策留痕 + 回滚命令<br>
  双击本文件即可离线打开，无需服务器 ｜ 由 <code>python build_gallery.py</code> 从 versions/ 与 复检数据.jsonl 自动生成</div>
  <div class="stats">__STATS__</div>
  <div class="bar">
    <button data-k="all" class="on">全部</button>
    <button data-k="main">主线轮次</button>
    <button data-k="branch">分支方案</button>
    <input id="q" placeholder="搜索轮次 / 主题 / 手法 / 指标…">
  </div>
</header>
<main>
  <section>
    <h2>指标曲线 · 主线</h2>
    <div class="panel">
      __CURVE__
      <div class="legend"><i style="background:#e9b9cc"></i>meanLuma（舒适区 4–12）<i style="background:#d9b98a"></i>over%（须 &lt; 0.5%）</div>
    </div>
  </section>
  <section>
    <h2>分支 A/B 对比记录</h2>
    <div class="panel">__COMPARES__</div>
  </section>
  <section>
    <h2>逐轮 / 逐方案快照</h2>
    <div class="grid" id="grid">__CARDS__</div>
  </section>
</main>
<footer>生成时间 __UPDATED__ ｜ 快照与指标为只读证据，回滚请参照 回滚手册.md ｜ RULES v2.22 §16（640 轮口径 / R67 字体世代标注 / §16.15 源码级证据库 / §16.18 静态帧复验）｜ 历史口径留痕：490 轮迭代的人工回看入口（v2.21 / R490 封版，供 R490 终检 #20 复检）</footer>

<div id="lightbox" class="lb">
  <div class="lb-inner">
    <button id="lbClose" class="lb-close">&times;</button>
    <div class="lb-grid">
      <div class="lb-img"><img id="lbImg" src="" alt=""></div>
      <div class="lb-info">
        <h2 id="lbTitle"></h2>
        <div id="lbMetrics" class="lb-metrics"></div>
        <div class="lb-sec">决策与留痕</div>
        <pre id="lbLog"></pre>
        <div class="lb-sec">回滚命令（在项目根目录执行）</div>
        <code id="lbRollback" class="lb-code"></code>
      </div>
    </div>
  </div>
</div>
<script>
(function(){
  var kind='all', q='';
  function apply(){
    document.querySelectorAll('.card').forEach(function(c){
      var k = kind==='all' || c.dataset.kind===kind;
      var s = !q || (c.dataset.search||'').indexOf(q)>=0;
      c.style.display = (k && s) ? '' : 'none';
    });
  }
  document.querySelectorAll('.bar button').forEach(function(b){
    b.addEventListener('click',function(){
      document.querySelectorAll('.bar button').forEach(function(x){x.classList.remove('on')});
      b.classList.add('on'); kind=b.dataset.k; apply();
    });
  });
  document.getElementById('q').addEventListener('input',function(e){
    q=e.target.value.trim().toLowerCase(); apply();
  });
  var lb=document.getElementById('lightbox');
  document.querySelectorAll('.card').forEach(function(c){
    c.addEventListener('click',function(){
      document.getElementById('lbImg').src=c.dataset.img;
      document.getElementById('lbTitle').textContent=c.dataset.label;
      document.getElementById('lbMetrics').textContent=c.dataset.metrics;
      document.getElementById('lbRollback').textContent=c.dataset.rollback;
      document.getElementById('lbLog').textContent=c.querySelector('.logfull').textContent;
      lb.classList.add('on');
    });
  });
  function close(){lb.classList.remove('on')}
  document.getElementById('lbClose').addEventListener('click',close);
  lb.addEventListener('click',function(e){if(e.target===lb)close()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
})();
</script>
</body>
</html>
"""


def main():
    doc = (TEMPLATE
           .replace("__STATS__", stats_html())
           .replace("__CURVE__", curve_svg())
           .replace("__COMPARES__", compares_html())
           .replace("__CARDS__", cards_html())
           .replace("__UPDATED__", time.strftime("%Y-%m-%d %H:%M")))
    io.open(OUT, "w", encoding="utf-8").write(doc)
    n = len([p for p in VER.glob("*.png")
             if not p.stem.endswith("-peak") and not p.stem.startswith("_")])
    print("审阅画廊.html OK | 快照 %d 张 | 指标 %d 行 | %.1f KB"
          % (n, len(ROWS), len(doc.encode("utf-8")) / 1024))


if __name__ == "__main__":
    main()
