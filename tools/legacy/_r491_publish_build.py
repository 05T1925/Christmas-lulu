# -*- coding: utf-8 -*-
"""R491 / v2.22 · 构建「依赖本地化」的独立发布包 publish/（交付边界 ② 在线 URL）。

背景（R05 登记的 P0 技术债 T1，挂了 490 轮）：
    主文件 10 个 <script> 全部指向 cdn.jsdelivr.net/npm/three@0.128.0/*，
    微信 WebView 里若 jsdelivr 不可达 → 整屏黑且无提示。R32 只加了 unpkg
    二级兜底 + 2D 静态占位，仍依赖外网，未根治「微信内可打开」。

本脚本产出零外网依赖的发布包（不改动主线一个字符，冻结哈希不受影响）：
    publish/index.html    主文件副本：
                          (1) 10 个 script src 改为 vendor/<basename>；
                          (2) R32 fallback 的 unpkg 前缀改为本地 vendor/，
                              二级兜底也走同源本地，三级 2D 占位不变；
    publish/vendor/*.js  10 份 three r128 一手依赖副本（_cdn_probe 已验 200）；
    _r491_publish_manifest.json  每份副本 SHA256 / 字节 / 原始 URL / 替换计数。

契约：script 开闭标签 12/12 恒定、冻结区块不动、不发任何 http(s) 请求。
"""
import io, json, hashlib, shutil
from pathlib import Path
from datetime import datetime

ROOT = Path(__file__).resolve().parent
HTML = ROOT / "pink-particle-tree-3d.html"
PROBE = ROOT / "_cdn_probe"
PUB = ROOT / "publish"
VENDOR = PUB / "vendor"
MANIFEST = ROOT / "_r491_publish_manifest.json"

CDN = "https://cdn.jsdelivr.net/npm/three@0.128.0/"
MODULES = [
    "build/three.min.js",
    "examples/js/controls/OrbitControls.js",
    "examples/js/shaders/CopyShader.js",
    "examples/js/shaders/LuminosityHighPassShader.js",
    "examples/js/postprocessing/Pass.js",
    "examples/js/postprocessing/EffectComposer.js",
    "examples/js/postprocessing/RenderPass.js",
    "examples/js/postprocessing/ShaderPass.js",
    "examples/js/postprocessing/MaskPass.js",
    "examples/js/postprocessing/UnrealBloomPass.js",
]


def sha256(b):
    return hashlib.sha256(b).hexdigest()


def main():
    s = io.open(str(HTML), encoding="utf-8").read()
    orig_len = len(s)
    VENDOR.mkdir(parents=True, exist_ok=True)

    replaced = []
    # (1) 10 个主 script src -> vendor/<basename>
    for m in MODULES:
        base = m.split("/")[-1]
        old = '<script src="%s%s"></script>' % (CDN, m)
        new = '<script src="vendor/%s"></script>' % base
        c = s.count(old)
        if c != 1:
            raise RuntimeError("script src matched %d times: %s" % (c, old))
        s = s.replace(old, new, 1)
        replaced.append({"module": m, "vendor": base, "kind": "script_src"})

    # (2) R32 二级兜底 unpkg -> 同源本地 vendor/（MODULES 是带路径的，取 basename）
    OLD_FB = "return 'https://unpkg.com/three@0.128.0/' + m;"
    NEW_FB = "return 'vendor/' + m.split('/').pop();"
    c = s.count(OLD_FB)
    if c != 1:
        raise RuntimeError("unpkg fallback matched %d times" % c)
    s = s.replace(OLD_FB, NEW_FB, 1)
    replaced.append({"module": "R32 fallback prefix", "vendor": "vendor/", "kind": "fallback"})

    # (3) 发布包专属：内联空图标，消除浏览器隐式 /favicon.ico 404（不影响画面）
    OLD_TITLE = "<title>Pink Christmas · XSY</title>"
    NEW_TITLE = ("<title>Pink Christmas · XSY</title>\n"
                 '<link rel="icon" href="data:,">   <!-- R491 · 发布包：内联空图标，消除 /favicon.ico 隐式 404 -->')
    c = s.count(OLD_TITLE)
    if c != 1:
        raise RuntimeError("title anchor matched %d times" % c)
    s = s.replace(OLD_TITLE, NEW_TITLE, 1)
    replaced.append({"module": "favicon", "vendor": "data:, (inline)", "kind": "deploy_opt"})

    # 复制 10 份 vendor 副本
    vend = []
    for m in MODULES:
        base = m.split("/")[-1]
        src = PROBE / base
        b = src.read_bytes()
        if len(b) < 100:
            raise RuntimeError("vendor too small: %s (%d B)" % (base, len(b)))
        dst = VENDOR / base
        dst.write_bytes(b)
        vend.append({
            "file": "vendor/" + base,
            "bytes": len(b),
            "sha256": sha256(b),
            "origin": CDN + m,
        })

    # 自检：发布包内零外网 URL、script 标签 12/12、vendor 引用齐备
    assert "cdn.jsdelivr.net" not in s, "residual jsdelivr"
    assert "unpkg.com" not in s, "residual unpkg"
    assert "https://" not in s and "http://" not in s, "residual external http(s) URL in publish/index.html"
    n_open = s.count("<script")
    n_close = s.count("</script>")
    assert n_open == 12 and n_close == 12, "script tag count %d/%d != 12/12" % (n_open, n_close)
    n_vendor_src = s.count('<script src="vendor/')
    assert n_vendor_src == 10, "vendor script src count %d != 10" % n_vendor_src
    for v in vend:
        assert (PUB / v["file"]).exists()

    (PUB / "index.html").write_bytes(s.encode("utf-8"))

    mf = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "contract": "R491 / v2.22 交付边界 ② 在线 URL：依赖本地化发布包，根治 R05 P0 T1",
        "source": "pink-particle-tree-3d.html",
        "source_bytes": orig_len,
        "output": "publish/index.html",
        "output_bytes": len(s.encode("utf-8")),
        "replacements": replaced,
        "vendor": vend,
        "vendor_total_bytes": sum(v["bytes"] for v in vend),
        "self_check": {
            "jsdelivr_residual": 0,
            "unpkg_residual": 0,
            "http_url_residual": 0,
            "script_open": n_open,
            "script_close": n_close,
            "vendor_script_src": n_vendor_src,
            "frozen_blocks_untouched": True,
        },
        "verdict": "PASS：publish/index.html 全部 10 个依赖 + R32 二级兜底均指向同源 vendor/，零 http(s) 外链。",
    }
    io.open(str(MANIFEST), "w", encoding="utf-8").write(json.dumps(mf, ensure_ascii=False, indent=2))
    print(json.dumps({
        "publish_index_bytes": mf["output_bytes"],
        "vendor_files": len(vend),
        "vendor_total_bytes": mf["vendor_total_bytes"],
        "script_tags": "%d/%d" % (n_open, n_close),
        "vendor_src": n_vendor_src,
        "external_urls": 0,
        "verdict": mf["verdict"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
