"""Deftar pitch deck builder (native PowerPoint, 16:9).

Techniques, all native so they stay sharp at any resolution and editable in PowerPoint:
  * Morph transitions (objects matched by "!!name") with timed auto-advance for zoom steps
  * Opposing gear rotation across slides (outer ring and inner hub turn opposite ways) + continuous spin
  * Off-screen staging, directional choreography and foreground parallax (Dafti cut-out PNG)
  * Zoom hub: shadowed thumbnail cards that jump into each section and return to the hub
  * Vector cut-out typography: a full-slide panel with real glyph outlines punched through (Merge Shapes > Subtract)
  * Gradient masks and vignettes (multi-stop alpha gradients), dark-mode type with sampled accents
  * Continuous circular motion path (With Previous, Auto Reverse, repeat until end of slide)
  * Push and Checkerboard transitions, staged entrance animations
  * deck_business.py: Morph progress tracker on every slide, an "Edit Points" blob (same node count on every
    slide) that Morph reshapes and finally turns into a shield, click-driven progressive disclosure that dims
    earlier points, and stacked easing (fade + overshooting motion path + grow, decelerated)
Run:  python docs/pitch/build_deck.py   ->  docs/pitch/Deftar-pitch.pptx
"""
import io, math, os
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
from PIL import Image
import qrcode
from pptx import Presentation
from pptx.util import Emu
from pptx.oxml import parse_xml
from pptx.opc.constants import RELATIONSHIP_TYPE as RT

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
IMG = os.path.join(ROOT, "public", "img")
SHOTS = os.path.join(HERE, "shots")
OUT = os.path.join(HERE, "Deftar-pitch.pptx")
FONTS = r"C:\Windows\Fonts"

# ---------------------------------------------------------------- tokens (sampled from the app and the hanout photo)
BG, BG2, INK, MUTED, DIM = "070820", "0D0F35", "F4F2FF", "B9BBE6", "7F82B8"
MAJ, MAJ2, MINT, SAFFRON, STAMP, LANTERN = "5B4BFF", "8A7BFF", "5CF0C8", "FFB020", "FF5A4E", "FFC870"
HEAD, BODY, SERIF = "Segoe UI Semibold", "Segoe UI", "Georgia"

W, H = 12192000, 6858000
IN = 914400
def E(x): return int(round(x * IN))
SW, SH = 13.333, 7.5

NS = ('xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"')
def esc(t): return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")

# ---------------------------------------------------------------- assets (prepared once, high quality)
ASSET_DIR = os.path.join(HERE, "build-assets"); os.makedirs(ASSET_DIR, exist_ok=True)
def asset(name, src, max_w=None, fmt="PNG", quality=93):
    out = os.path.join(ASSET_DIR, name)
    if not os.path.exists(out):
        im = Image.open(src)
        if max_w and im.width > max_w: im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
        if fmt == "JPEG": im.convert("RGB").save(out, "JPEG", quality=quality, optimize=True, progressive=True)
        else: im.save(out, "PNG", optimize=True)
    return out
def size_of(path): return Image.open(path).size

HERO = asset("hero.jpg", os.path.join(IMG, "hf", "hero-hanout-night.png"), fmt="JPEG", quality=94)
DAFTI = asset("dafti.png", os.path.join(IMG, "hf", "dafti.png"))
CONSOLE = asset("console.jpg", os.path.join(IMG, "hf", "console-bg.png"), fmt="JPEG", quality=94)
S = {k: asset(f"{k}.png", os.path.join(SHOTS, f"{k}.png")) for k in
     ["shop-today", "shop-karne", "shop-items", "shop-growth", "shop-transactions", "shop-add-credit", "customer-home", "statement"]}

# ---------------------------------------------------------------- glyph outlines -> DrawingML paths (vector cut-out type)
class PathPen(BasePen):
    def __init__(self, gs): super().__init__(gs); self.cmds = []
    def _moveTo(self, p): self.cmds.append(("M", [p]))
    def _lineTo(self, p): self.cmds.append(("L", [p]))
    def _curveToOne(self, a, b, c): self.cmds.append(("C", [a, b, c]))
    def _qCurveToOne(self, a, b): self.cmds.append(("Q", [a, b]))
    def _closePath(self): self.cmds.append(("Z", []))
    _endPath = _closePath

def text_outline(text, font_file, cap_h_in, x_in, baseline_in, tracking=0.0):
    """Glyph outlines of `text` as path commands in slide inches (y down), plus the advance width."""
    f = TTFont(os.path.join(FONTS, font_file)); gs = f.getGlyphSet(); cmap = f.getBestCmap()
    upm = f["head"].unitsPerEm; cap = getattr(f["OS/2"], "sCapHeight", 0) or upm * 0.7
    k = cap_h_in / cap
    cmds, pen_x = [], 0.0
    for ch in text:
        g = cmap.get(ord(ch))
        if g is None: pen_x += upm * 0.3; continue
        pen = PathPen(gs); gs[g].draw(pen)
        for op, pts in pen.cmds:
            cmds.append((op, [(x_in + (pen_x + px) * k, baseline_in - py * k) for px, py in pts]))
        pen_x += gs[g].width + tracking * upm
    return cmds, pen_x * k

def path_xml(cmds, ox, oy, w_in, h_in):
    """DrawingML <a:path> from commands in slide inches, relative to a shape at (ox, oy)."""
    def pt(p): return f'<a:pt x="{E(p[0] - ox)}" y="{E(p[1] - oy)}"/>'
    body = []
    for op, pts in cmds:
        if op == "M": body.append(f"<a:moveTo>{pt(pts[0])}</a:moveTo>")
        elif op == "L": body.append(f"<a:lnTo>{pt(pts[0])}</a:lnTo>")
        elif op == "Q": body.append(f"<a:quadBezTo>{pt(pts[0])}{pt(pts[1])}</a:quadBezTo>")
        elif op == "C": body.append(f"<a:cubicBezTo>{pt(pts[0])}{pt(pts[1])}{pt(pts[2])}</a:cubicBezTo>")
        else: body.append("<a:close/>")
    return f'<a:path w="{E(w_in)}" h="{E(h_in)}">{"".join(body)}</a:path>'

def rect_cmds(x, y, w, h):  # clockwise in y-down: opposite winding to the glyphs, so they cut through
    return [("M", [(x, y)]), ("L", [(x + w, y)]), ("L", [(x + w, y + h)]), ("L", [(x, y + h)]), ("Z", [])]

# ---------------------------------------------------------------- slide builder
class Slide:
    def __init__(self, deck, slide):
        self.deck, self.s, self.next_id, self.effects, self.bld, self.groups = deck, slide, 2, [], [], [[]]
        self.tree = slide.shapes._spTree
        self.transition_xml = None
    def _id(self):
        i = self.next_id; self.next_id += 1; return i
    def add(self, xml):
        self.tree.append(parse_xml(xml)); return self

    # fills and effects
    @staticmethod
    def solid(c, alpha=100): return f'<a:solidFill><a:srgbClr val="{c}">{"" if alpha >= 100 else f"<a:alpha val=\"{int(alpha * 1000)}\"/>"}</a:srgbClr></a:solidFill>'
    @staticmethod
    def grad(stops, ang=0, radial=False):
        gs = "".join(f'<a:gs pos="{int(p * 1000)}"><a:srgbClr val="{c}"><a:alpha val="{int(a * 1000)}"/></a:srgbClr></a:gs>' for p, c, a in stops)
        shade = '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>' if radial else f'<a:lin ang="{int(ang * 60000)}" scaled="0"/>'
        return f'<a:gradFill rotWithShape="1"><a:gsLst>{gs}</a:gsLst>{shade}</a:gradFill>'
    @staticmethod
    def shadow(dist_px=7, ang=60, blur_pt=26, alpha=55, color="000000"):
        return (f'<a:effectLst><a:outerShdw blurRad="{int(blur_pt * 12700)}" dist="{int(dist_px * 9525)}" dir="{int(ang * 60000)}" algn="tl" rotWithShape="0">'
                f'<a:srgbClr val="{color}"><a:alpha val="{alpha * 1000}"/></a:srgbClr></a:outerShdw></a:effectLst>')
    @staticmethod
    def xfrm(x, y, w, h, rot=0):
        r = f' rot="{int((rot % 360) * 60000)}"' if rot else ""
        return f'<a:xfrm{r}><a:off x="{E(x)}" y="{E(y)}"/><a:ext cx="{E(w)}" cy="{E(h)}"/></a:xfrm>'
    def _link(self, target):
        if target is None: return ""
        target = getattr(target, "s", target)
        rid = self.s.part.relate_to(target.part, RT.SLIDE)
        return f'<a:hlinkClick r:id="{rid}" action="ppaction://hlinksldjump"/>'

    def shape(self, name, x, y, w, h, fill, geom="rect", adj=None, rot=0, line=None, effects="", link=None, descr=""):
        i = self._id()
        av = "".join(f'<a:gd name="{k}" fmla="val {v}"/>' for k, v in (adj or {}).items())
        ln = f'<a:ln w="{int(line[1] * 12700)}">{self.solid(line[0], line[2] if len(line) > 2 else 100)}</a:ln>' if line else "<a:ln><a:noFill/></a:ln>"
        self.add(f'<p:sp {NS}><p:nvSpPr><p:cNvPr id="{i}" name="{esc(name)}" descr="{esc(descr)}">{self._link(link)}</p:cNvPr><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'
                 f'<p:spPr>{self.xfrm(x, y, w, h, rot)}<a:prstGeom prst="{geom}"><a:avLst>{av}</a:avLst></a:prstGeom>{fill}{ln}{effects}</p:spPr>'
                 f'<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>')
        return i

    def custom(self, name, x, y, w, h, path, fill, effects="", descr=""):
        i = self._id()
        self.add(f'<p:sp {NS}><p:nvSpPr><p:cNvPr id="{i}" name="{esc(name)}" descr="{esc(descr)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'
                 f'<p:spPr>{self.xfrm(x, y, w, h)}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/>'
                 f'<a:pathLst>{path}</a:pathLst></a:custGeom>{fill}<a:ln><a:noFill/></a:ln>{effects}</p:spPr>'
                 f'<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>')
        return i

    def text(self, name, x, y, w, h, paras, anchor="t", link=None, autofit=False):
        """paras: list of dicts {runs:[(text, opts)], align, space_after, line} ; opts: size, color, font, bold, italic, spc, lang"""
        i = self._id(); ps = []
        for p in paras:
            runs = []
            for t, o in p["runs"]:
                lang = o.get("lang", "en-US")
                font = o.get("font", BODY)
                runs.append(f'<a:r><a:rPr lang="{lang}" sz="{int(o.get("size", 16) * 100)}" b="{1 if o.get("bold") else 0}" i="{1 if o.get("italic") else 0}" '
                            f'spc="{int(o.get("spc", 0))}" dirty="0">{self.solid(o.get("color", INK), o.get("alpha", 100))}'
                            f'<a:latin typeface="{font}"/><a:cs typeface="{o.get("cs", "Segoe UI")}"/></a:rPr><a:t>{esc(t)}</a:t></a:r>')
            rtl = ' rtl="1"' if p.get("rtl") else ""
            ps.append(f'<a:p><a:pPr algn="{p.get("align", "l")}"{rtl}><a:lnSpc><a:spcPct val="{int(p.get("line", 100) * 1000)}"/></a:lnSpc>'
                      f'<a:spcAft><a:spcPts val="{int(p.get("space_after", 0) * 100)}"/></a:spcAft></a:pPr>{"".join(runs)}</a:p>')
        fit = "<a:normAutofit/>" if autofit else ""
        self.add(f'<p:sp {NS}><p:nvSpPr><p:cNvPr id="{i}" name="{esc(name)}">{self._link(link)}</p:cNvPr><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>'
                 f'<p:spPr>{self.xfrm(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>'
                 f'<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="{anchor}">{fit or "<a:noAutofit/>"}</a:bodyPr><a:lstStyle/>{"".join(ps)}</p:txBody></p:sp>')
        return i

    def picture(self, name, path, x, y, w, h, focus=(0.5, 0.5), geom="rect", radius=0, effects="", alpha=100, rot=0, link=None, descr=""):
        """Picture cropped to fill the box (like Crop > Fill), keeping `focus` (0..1) in view."""
        _, rid = self.s.part.get_or_add_image_part(path)
        iw, ih = size_of(path)
        box, img = w / h, iw / ih
        l = t = r = b = 0
        if img > box:   # too wide: crop sides
            keep = box / img; left = min(max(focus[0] - keep / 2, 0), 1 - keep); l, r = left, 1 - keep - left
        else:           # too tall: crop top/bottom
            keep = img / box; top = min(max(focus[1] - keep / 2, 0), 1 - keep); t, b = top, 1 - keep - top
        src = f'<a:srcRect l="{int(l * 100000)}" t="{int(t * 100000)}" r="{int(r * 100000)}" b="{int(b * 100000)}"/>'
        amt = f'<a:alphaModFix amt="{alpha * 1000}"/>' if alpha < 100 else ""
        av = f'<a:gd name="adj" fmla="val {radius}"/>' if geom == "roundRect" else ""
        i = self._id()
        self.add(f'<p:pic {NS}><p:nvPicPr><p:cNvPr id="{i}" name="{esc(name)}" descr="{esc(descr or name)}">{self._link(link)}</p:cNvPr><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>'
                 f'<p:blipFill><a:blip r:embed="{rid}">{amt}</a:blip>{src}<a:stretch><a:fillRect/></a:stretch></p:blipFill>'
                 f'<p:spPr>{self.xfrm(x, y, w, h, rot)}<a:prstGeom prst="{geom}"><a:avLst>{av}</a:avLst></a:prstGeom>{effects}</p:spPr></p:pic>')
        return i

    # ------------------------------------------------ motifs
    def background(self, color=BG):
        return self.shape("bg", 0, 0, SW, SH, self.solid(color))

    def gears(self, cx, cy, size, rot_outer, rot_inner, prefix="!!gear", tone=MAJ, spin=False):
        """Interlocking gear pair: outer ring + counter-rotating inner hub, and a small satellite gear."""
        o = self.shape(f"{prefix}-outer", cx - size / 2, cy - size / 2, size, size, self.solid(tone, 22), geom="gear9", adj={"adj1": 9000, "adj2": 5000}, rot=rot_outer, line=(MAJ2, 1.2, 55))
        hub = size * 0.46
        n = self.shape(f"{prefix}-inner", cx - hub / 2, cy - hub / 2, hub, hub, self.solid(MINT, 16), geom="donut", adj={"adj": 18000}, rot=rot_inner, line=(MINT, 1.2, 70))
        sat = size * 0.42
        sx, sy = cx + size * 0.55, cy + size * 0.42
        m = self.shape(f"{prefix}-sat", sx - sat / 2, sy - sat / 2, sat, sat, self.solid(SAFFRON, 22), geom="gear6", adj={"adj1": 12000, "adj2": 6000}, rot=-rot_outer * 1.6, line=(SAFFRON, 1.0, 70))
        if spin:
            self.spin(o, -360, 26000); self.spin(n, 360, 13000); self.spin(m, 360, 16000)
        return o, n, m

    def kicker(self, x, y, text, color=MINT, name="kicker"):
        return self.text(name, x, y, 7, 0.32, [{"runs": [(text.upper(), {"size": 11.5, "color": color, "font": HEAD, "spc": 300})]}])

    def title(self, x, y, w, h, text, size=40, name="title", color=INK):
        return self.text(name, x, y, w, h, [{"runs": [(text, {"size": size, "color": color, "font": HEAD, "spc": -60})], "line": 92}])

    def body(self, x, y, w, h, lines, size=16, name="body", color=MUTED, gap=10):
        return self.text(name, x, y, w, h, [{"runs": [(l, {"size": size, "color": color})], "space_after": gap, "line": 112} for l in lines])

    def chip(self, name, x, y, w, label, fill=BG2, color=INK, link=None, icon=None):
        self.shape(name + "-bg", x, y, w, 0.46, self.solid(fill, 92), geom="roundRect", adj={"adj": 50000}, line=(MAJ2, 0.75, 45), link=link)
        return self.text(name, x + 0.22, y + 0.11, w - 0.3, 0.3, [{"runs": [((icon + "  " if icon else "") + label, {"size": 12.5, "color": color, "font": HEAD})]}], link=link)

    def footer(self, n, total):
        self.text("footer", 0.62, 7.0, 6, 0.25, [{"runs": [("deftar", {"size": 11, "color": DIM, "font": SERIF, "italic": True}), ("   ·   HPS ImpactPay Africa Hackathon 2026", {"size": 9.5, "color": DIM})]}])
        self.text("page", 11.9, 7.0, 0.8, 0.25, [{"runs": [(f"{n:02d} / {total:02d}", {"size": 9.5, "color": DIM, "font": HEAD})], "align": "r"}])

    # ------------------------------------------------ animation
    def fade_in(self, spid, delay=0, dur=600, text=True):
        self._fx(("fade", spid, delay, dur)); self.bld.append(spid) if text else None
    def spin(self, spid, deg, dur):
        self._fx(("spin", spid, deg, dur))
    def orbit(self, spid, rx=0.010, ry=0.018, dur=5200):
        self._fx(("orbit", spid, rx, ry, dur))
    def rise(self, spid, delay=0, dur=900, dy=0.05):
        """Stacked easing: fade + overshooting motion path (back-out curve) + grow from 90 %, all decelerated."""
        self._fx(("rise", spid, delay, dur, dy))
    def dim(self, spid, delay=0, to=0.32):
        """Progressive disclosure: an earlier point drops to `to` opacity when the next one arrives."""
        self._fx(("dim", spid, delay, to))
    def click(self):
        """Everything added after this waits for the next click (one click group)."""
        self.groups.append([])
    def _fx(self, e):
        if not hasattr(self, "groups"): self.groups = [[]]
        self.groups[-1].append(e); self.effects.append(e)
    def transition(self, kind="morph", dur=1600, auto_ms=None):
        adv = f' advTm="{auto_ms}"' if auto_ms is not None else ""
        if kind == "morph":
            self.transition_xml = (f'<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">'
                                   f'<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">'
                                   f'<p:transition {NS} xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" spd="slow" p14:dur="{dur}"{adv}><p159:morph option="byObject"/></p:transition></mc:Choice>'
                                   f'<mc:Fallback><p:transition {NS} spd="slow"{adv}><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>')
        else:
            inner = {"push": '<p:push dir="l"/>', "checker": '<p:checker dir="horz"/>', "fade": "<p:fade/>"}[kind]
            self.transition_xml = (f'<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">'
                                   f'<mc:Choice xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" Requires="p14">'
                                   f'<p:transition {NS} spd="slow" p14:dur="{dur}"{adv}>{inner}</p:transition></mc:Choice>'
                                   f'<mc:Fallback><p:transition {NS} spd="slow"{adv}>{inner}</p:transition></mc:Fallback></mc:AlternateContent>')

    def finish(self):
        sld = self.s._element
        clr = sld.find("{http://schemas.openxmlformats.org/presentationml/2006/main}clrMapOvr")
        anchor = clr
        if self.transition_xml:
            node = parse_xml(self.transition_xml); anchor.addnext(node); anchor = node
        if self.effects:
            node = parse_xml(self._timing()); anchor.addnext(node)

    def _timing(self):
        n = [2]
        def nid(): n[0] += 1; return n[0]
        groups_xml = []
        for gi, group in enumerate(self.groups):
            if not group: continue
            outer, inner = nid(), nid()
            parts = []
            for ei, e in enumerate(group):
                node = "clickEffect" if gi > 0 and ei == 0 else "withEffect"
                parts.append(self._effect_xml(e, nid, node))
            start = '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' if gi == 0 else '<p:cond delay="indefinite"/>'
            groups_xml.append(f'<p:par><p:cTn id="{outer}" fill="hold"><p:stCondLst>{start}</p:stCondLst><p:childTnLst>'
                              f'<p:par><p:cTn id="{inner}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>{"".join(parts)}</p:childTnLst></p:cTn></p:par>'
                              f'</p:childTnLst></p:cTn></p:par>')
        bld = "".join(f'<p:bldP spid="{s}" grpId="0" animBg="1"/>' for s in dict.fromkeys(self.bld))
        return (f'<p:timing {NS}><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
                f'<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
                f'{"".join(groups_xml)}</p:childTnLst></p:cTn>'
                f'<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
                f'<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
                f'</p:childTnLst></p:cTn></p:par></p:tnLst>{"<p:bldLst>" + bld + "</p:bldLst>" if bld else ""}</p:timing>')

    def _effect_xml(self, e, nid, node):
        tgt = lambda spid: f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
        if e[0] == "rise":
            _, spid, delay, dur, dy = e; a, b, c, d, f_ = nid(), nid(), nid(), nid(), nid()
            path = f"M 0 {dy:.4f} C 0 {-dy * 0.22:.4f} 0 {-dy * 0.08:.4f} 0 0 E"
            return (f'<p:par><p:cTn id="{a}" presetID="0" presetClass="entr" presetSubtype="0" fill="hold" nodeType="{node}"><p:stCondLst><p:cond delay="{delay}"/></p:stCondLst><p:childTnLst>'
                    f'<p:set><p:cBhvr><p:cTn id="{b}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>{tgt(spid)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>'
                    f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{c}" dur="{int(dur * 0.6)}"/>{tgt(spid)}</p:cBhvr></p:animEffect>'
                    f'<p:animMotion origin="layout" path="{path}" pathEditMode="relative" rAng="0"><p:cBhvr><p:cTn id="{d}" dur="{dur}" decel="70000" fill="hold"/>{tgt(spid)}<p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr><p:rCtr x="0" y="0"/></p:animMotion>'
                    f'<p:animScale><p:cBhvr><p:cTn id="{f_}" dur="{int(dur * 0.8)}" decel="100000" fill="hold"/>{tgt(spid)}</p:cBhvr><p:from x="90000" y="90000"/><p:to x="100000" y="100000"/></p:animScale>'
                    f'</p:childTnLst></p:cTn></p:par>')
        if e[0] == "dim":
            _, spid, delay, to = e; a, b = nid(), nid()
            return (f'<p:par><p:cTn id="{a}" presetID="9" presetClass="emph" presetSubtype="0" fill="hold" nodeType="{node}"><p:stCondLst><p:cond delay="{delay}"/></p:stCondLst><p:childTnLst>'
                    f'<p:set><p:cBhvr><p:cTn id="{b}" dur="indefinite"/>{tgt(spid)}<p:attrNameLst><p:attrName>style.opacity</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="{to}"/></p:to></p:set>'
                    f'</p:childTnLst></p:cTn></p:par>')
        parts = []
        for e in [e]:
            if e[0] == "fade":
                _, spid, delay, dur = e; a, b, c = nid(), nid(), nid()
                grp = ' grpId="0"' if spid in self.bld else ""
                parts.append(f'<p:par><p:cTn id="{a}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold"{grp} nodeType="{node}"><p:stCondLst><p:cond delay="{delay}"/></p:stCondLst><p:childTnLst>'
                             f'<p:set><p:cBhvr><p:cTn id="{b}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>'
                             f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{c}" dur="{dur}"/><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par>')
            elif e[0] == "spin":
                _, spid, deg, dur = e; a, b = nid(), nid()
                parts.append(f'<p:par><p:cTn id="{a}" presetID="8" presetClass="emph" presetSubtype="0" repeatCount="indefinite" fill="hold" nodeType="{node}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
                             f'<p:animRot by="{int(deg * 60000)}"><p:cBhvr><p:cTn id="{b}" dur="{dur}" fill="hold"/><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl><p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot></p:childTnLst></p:cTn></p:par>')
            elif e[0] == "orbit":
                _, spid, rx, ry, dur = e; a, b = nid(), nid()
                k = 0.5523
                # a full circle starting and ending at the shape's own position (centre is ry above it)
                pts = [(0, 0), (rx, -ry), (0, -2 * ry), (-rx, -ry), (0, 0)]
                segs = [
                    (k * rx, 0, rx, -ry + k * ry, rx, -ry),
                    (rx, -ry - k * ry, k * rx, -2 * ry, 0, -2 * ry),
                    (-k * rx, -2 * ry, -rx, -ry - k * ry, -rx, -ry),
                    (-rx, -ry + k * ry, -k * rx, 0, 0, 0),
                ]
                path = "M 0 0 " + " ".join("C {:.5f} {:.5f} {:.5f} {:.5f} {:.5f} {:.5f}".format(*s) for s in segs) + " E"
                parts.append(f'<p:par><p:cTn id="{a}" presetID="0" presetClass="path" presetSubtype="0" repeatCount="indefinite" accel="20000" decel="20000" autoRev="1" fill="hold" nodeType="{node}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
                             f'<p:animMotion origin="layout" path="{path}" pathEditMode="relative" rAng="0" ptsTypes="AAAAA"><p:cBhvr><p:cTn id="{b}" dur="{dur}" fill="hold"/><p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl><p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr><p:rCtr x="0" y="0"/></p:animMotion></p:childTnLst></p:cTn></p:par>')
        return "".join(parts)


# ---------------------------------------------------------------- deck
prs = Presentation()
prs.slide_width, prs.slide_height = Emu(W), Emu(H)
blank = prs.slide_layouts[6]

PLAN = ["title", "problem", "market", "solution",
        "hub0", "z-karne", "karne",
        "hub1", "z-pay", "pay",
        "hub2", "z-trust", "trust",
        "hub3", "z-grow", "grow",
        "hub4", "demo", "compete", "model", "plan", "stack", "rules", "impact", "team", "close"]
raw = {k: prs.slides.add_slide(blank) for k in PLAN}
SL = {k: Slide(prs, raw[k]) for k in PLAN}
TOTAL = len(PLAN)
def num(k): return PLAN.index(k) + 1

SECTIONS = [  # key, label, number, card image, focus, section slide
    ("karne", "The karné", "01", S["shop-karne"], (0.5, 0.45)),
    ("pay", "Charge & pay", "02", S["shop-add-credit"], (0.5, 0.5)),
    ("trust", "Trust", "03", CONSOLE, (0.5, 0.5)),
    ("grow", "Grow", "04", S["shop-growth"], (0.5, 0.4)),
]

# cut-out wordmark "deftar" (Georgia Bold Italic), shared by the title and closing slides
def cutout_panel(sl, text, font, cap, x, baseline, name="!!cutout", alpha=93, tracking=0.0):
    glyphs, adv = text_outline(text, font, cap, x, baseline, tracking)
    path = path_xml(rect_cmds(0, 0, SW, SH) + glyphs, 0, 0, SW, SH)
    sl.custom(name, 0, 0, SW, SH, path, Slide.solid(BG, alpha), descr=f"Dark panel with the word '{text}' cut out, showing the photo through the letters")
    return adv

# ================================================================= 1. Title
s = SL["title"]
s.background()
s.picture("!!hero", HERO, 0, 0, SW, SH, descr="A Moroccan hanout at night: the paper karné next to a phone showing a QR code")
adv = cutout_panel(s, "deftar", "georgiaz.ttf", 2.35, 0.55, 4.05, alpha=90)
s.shape("!!vignette", 0, 0, SW, SH, Slide.grad([(0, BG, 0), (55, BG, 0), (100, BG, 85)], radial=True))
s.shape("!!glow", 0, 4.4, SW, 3.1, Slide.grad([(0, BG, 0), (100, BG, 92)], ang=90))
s.text("arabic", 0.62, 4.42, 4, 0.6, [{"runs": [("دفتر", {"size": 30, "color": LANTERN, "font": "Segoe UI", "lang": "ar-MA", "cs": "Segoe UI"})]}])
s.text("tagline", 0.62, 5.15, 8.2, 0.6, [{"runs": [("The hanout notebook, ", {"size": 24, "color": INK, "font": HEAD}), ("signed by both sides.", {"size": 24, "color": MINT, "font": HEAD})]}])
s.text("byline", 0.62, 5.85, 9, 0.4, [{"runs": [("HPS ImpactPay Africa Hackathon 2026   ·   Team Four   ·   Al Akhawayn University", {"size": 12.5, "color": MUTED})]}])
s.gears(12.35, 0.55, 3.2, 0, 0)
s.picture("!!dafti", DAFTI, 14.2, 3.3, 2.6, 2.6, descr="Dafti, the Deftar notebook mascot")  # staged off-screen right
s.transition("fade", 1200)
s.s.notes_slide.notes_text_frame.text = ("Salam. In every Moroccan neighbourhood there is a hanout, and behind its counter, a paper notebook: the karné. "
    "Deftar keeps that habit and makes it trustworthy: every line of credit is signed by both the shop and the customer.")

# ================================================================= 2. Problem (Morph: photo shrinks into a card, gears turn, Dafti glides in)
s = SL["problem"]
s.background()
s.picture("!!hero", HERO, 7.35, 0.85, 5.35, 5.8, focus=(0.53, 0.62), geom="roundRect", radius=5000, effects=Slide.shadow(9, 60, 30, 60))
s.shape("!!glow", 7.35, 4.2, 5.35, 2.45, Slide.grad([(0, BG, 0), (100, BG, 88)], ang=90), geom="roundRect", adj={"adj": 8000})
s.text("card-caption", 7.75, 5.75, 4.6, 0.7, [{"runs": [("Today: a pen, a notebook, and trust.", {"size": 14, "color": INK, "font": HEAD})]}])
s.gears(-0.75, 7.65, 2.6, 270, 45)
s.picture("!!dafti", DAFTI, 6.05, 4.95, 1.85, 1.85, descr="Dafti, the Deftar notebook mascot")
s.kicker(0.62, 0.95, "The problem")
s.title(0.62, 1.32, 6.4, 1.6, "Every hanout runs on a paper notebook")
rows = [("01", "Pages get lost, torn or smudged, and the debt goes with them."),
        ("02", "Disputes have no proof: \u201cI never took that.\u201d"),
        ("03", "A family that always pays has no record a bank can see.")]
for k, (n_, t) in enumerate(rows):
    y = 3.25 + k * 1.02
    c = s.shape(f"row{k}-dot", 0.62, y, 0.62, 0.62, Slide.solid(MAJ, 28), geom="ellipse", line=(MAJ2, 1, 70))
    a = s.text(f"row{k}-n", 0.62, y + 0.17, 0.62, 0.3, [{"runs": [(n_, {"size": 12, "color": INK, "font": HEAD})], "align": "ctr"}])
    b = s.text(f"row{k}", 1.45, y + 0.04, 4.45, 0.62, [{"runs": [(t, {"size": 16, "color": MUTED})], "line": 110}])
    for sp in (c, a, b): s.fade_in(sp, 500 + k * 240, 500)
s.footer(num("problem"), TOTAL)
s.picture("!!phone", S["customer-home"], 9.0, 8.2, 2.7, 5.84, focus=(0.5, 0), geom="roundRect", radius=9000)  # staged below
s.transition("morph", 1800)
s.s.notes_slide.notes_text_frame.text = ("The karné works because people trust each other. But paper fails: pages get lost, there is no proof when someone disagrees, "
    "and a family that has paid on time for years has no record anywhere.")

# ================================================================= 3. Solution (photo exits left, phone glides up from below, parallax layers)
s = SL["solution"]
s.background()
s.shape("halo", 7.3, 0.2, 6.6, 7.0, Slide.grad([(0, MAJ, 38), (60, MAJ, 6), (100, BG, 0)], radial=True))
s.picture("!!hero", HERO, -6.4, 0.85, 5.35, 5.8, focus=(0.53, 0.62), geom="roundRect", radius=5000)  # exits left
s.picture("today-card", S["shop-today"], 6.55, 1.05, 5.1, 3.19, geom="roundRect", radius=4000, effects=Slide.shadow(7, 60, 28, 60), alpha=88)
s.picture("!!phone", S["customer-home"], 9.55, 1.55, 2.62, 5.67, focus=(0.5, 0), geom="roundRect", radius=11000, effects=Slide.shadow(9, 60, 34, 70))
s.gears(12.6, 0.2, 2.2, 180, 90)
s.picture("!!dafti", DAFTI, -3.0, 4.8, 2.0, 2.0)  # exits left
s.kicker(0.62, 0.95, "The solution")
s.title(0.62, 1.32, 6.0, 1.6, "Deftar turns the karné into a signed, shared ledger", size=34)
steps = [("1", "The shop adds what was taken", "Only items it published, at their real price."),
         ("2", "The customer signs on their phone", "PIN or fingerprint. Nothing counts before that."),
         ("3", "The line is sealed", "Both sides see the same balance, live.")]
for k, (n_, h_, t) in enumerate(steps):
    y = 3.45 + k * 1.08
    c = s.shape(f"step{k}-dot", 0.62, y, 0.5, 0.5, Slide.solid(MINT if k == 2 else MAJ, 85), geom="ellipse")
    a = s.text(f"step{k}-n", 0.62, y + 0.12, 0.5, 0.3, [{"runs": [(n_, {"size": 13, "color": BG if k == 2 else INK, "font": HEAD})], "align": "ctr"}])
    b = s.text(f"step{k}", 1.35, y - 0.04, 4.9, 0.9, [{"runs": [(h_, {"size": 17, "color": INK, "font": HEAD})], "space_after": 2}, {"runs": [(t, {"size": 13.5, "color": MUTED})]}])
    for sp in (c, a, b): s.fade_in(sp, 400 + k * 260, 500)
s.footer(num("solution"), TOTAL)
s.transition("morph", 1700)
s.s.notes_slide.notes_text_frame.text = ("Deftar keeps the karné, but each line needs two signatures: the shop adds what was taken, the customer approves it on their own phone. "
    "Then both see exactly the same balance, in real time.")

# ================================================================= 4. Zoom hub (+ return copies), zoom slides, section slides
CARD_W, CARD_H, CARD_Y = 2.78, 1.74, 3.55
def card_x(k): return 0.62 + k * (CARD_W + 0.33)

def hub(key, visited):
    s = SL[key]
    s.background()
    s.shape("halo", -2, 3.5, 9, 6, Slide.grad([(0, MAJ, 30), (100, BG, 0)], radial=True))
    s.kicker(0.62, 0.95, "What Deftar does" if not visited else f"Overview  ·  {len(visited)} of 4 seen")
    s.title(0.62, 1.32, 9, 1.0, "Four parts, one notebook", size=40)
    s.text("hub-hint", 0.62, 2.35, 9, 0.4, [{"runs": [("Click a card to zoom in. Each part returns here.", {"size": 14, "color": MUTED})]}])
    for k, (sk, label, nn, img, focus) in enumerate(SECTIONS):
        x = card_x(k); target = SL[f"z-{sk}"]
        s.picture(f"!!zoom-{sk}", img, x, CARD_Y, CARD_W, CARD_H, focus=focus, geom="roundRect", radius=7000,
                  effects=Slide.shadow(7, 60, 22, 60), link=target, descr=f"{label}: zoom into this part")
        s.text(f"card-n-{sk}", x, CARD_Y + CARD_H + 0.22, 0.6, 0.3, [{"runs": [(nn, {"size": 12, "color": MINT, "font": HEAD, "spc": 200})]}], link=target)
        s.text(f"card-l-{sk}", x + 0.5, CARD_Y + CARD_H + 0.17, CARD_W - 0.5, 0.4, [{"runs": [(label, {"size": 18, "color": INK, "font": HEAD})]}], link=target)
        if sk in visited:
            s.shape(f"seen-{sk}", x + CARD_W - 0.5, CARD_Y + 0.14, 0.36, 0.36, Slide.solid(MINT), geom="ellipse", effects=Slide.shadow(3, 60, 8, 50))
            s.text(f"seen-t-{sk}", x + CARD_W - 0.5, CARD_Y + 0.19, 0.36, 0.3, [{"runs": [("\u2713", {"size": 13, "color": BG, "font": HEAD})], "align": "ctr"}])
    s.gears(12.75, 0.35, 2.3, 90 * (len(visited) + 1), -45 * (len(visited) + 1))
    s.footer(num(key), TOTAL)
    s.transition("morph", 1300)

def zoom(sk):
    """The card grows to fill the slide (Morph), then the section follows by itself (auto-advance after 0 s)."""
    s = SL[f"z-{sk}"]; _, label, nn, img, focus = next(x for x in SECTIONS if x[0] == sk)
    s.background()
    s.picture(f"!!zoom-{sk}", img, 0, 0, SW, SH, focus=focus, descr=label)
    s.transition("morph", 1100, auto_ms=0)

def section_frame(sk, back_to):
    s = SL[sk]; _, label, nn, img, focus = next(x for x in SECTIONS if x[0] == sk)
    s.background()
    s.picture(f"!!zoom-{sk}", img, 0, 0, SW, SH, focus=focus, descr=label)
    s.shape("mask", 0, 0, SW, SH, Slide.grad([(0, BG, 97), (48, BG, 90), (75, BG, 55), (100, BG, 25)], ang=0))
    s.shape("mask-b", 0, 4.6, SW, 2.9, Slide.grad([(0, BG, 0), (100, BG, 85)], ang=90))
    s.kicker(0.62, 0.95, f"{nn}  ·  {label}")
    s.chip("back", 10.95, 6.82, 1.75, "Overview", link=SL[back_to], icon="\u21a9")
    s.text("page", 0.62, 7.0, 3, 0.25, [{"runs": [(f"{num(sk):02d} / {TOTAL:02d}", {"size": 9.5, "color": DIM, "font": HEAD})]}])
    s.transition("morph", 900)
    return s

hub("hub0", [])
hub("hub1", ["karne"]); hub("hub2", ["karne", "pay"]); hub("hub3", ["karne", "pay", "trust"]); hub("hub4", ["karne", "pay", "trust", "grow"])
for sk, _, _, _, _ in SECTIONS: zoom(sk)
SL["hub0"].s.notes_slide.notes_text_frame.text = "Deftar has four parts. Let me zoom into each one; we come back to this overview after each."

# ---- 01 the karné
s = section_frame("karne", "hub1")
s.title(0.62, 1.32, 6.2, 1.6, "Nothing counts until the customer signs")
pts = [("Published items only", "The shop charges from its own catalogue. Prices can't be typed by hand: the server checks every line."),
       ("Signed on the customer's phone", "A PIN or a fingerprint. A refused line never reaches the balance."),
       ("Sealed for good", "Signed lines join a SHA-256 audit chain: any later edit is detected.")]
for k, (h_, t) in enumerate(pts):
    y = 3.05 + k * 1.15
    d = s.shape(f"k-dot{k}", 0.62, y + 0.06, 0.16, 0.16, Slide.solid(MINT), geom="ellipse")
    b = s.text(f"k{k}", 1.0, y - 0.05, 5.6, 1.05, [{"runs": [(h_, {"size": 17, "color": INK, "font": HEAD})], "space_after": 3}, {"runs": [(t, {"size": 13.5, "color": MUTED})], "line": 110}])
    s.fade_in(d, 300 + k * 220, 400, text=False); s.fade_in(b, 300 + k * 220, 500)
s.s.notes_slide.notes_text_frame.text = ("The heart of Deftar: a line only counts once the customer approves it. The shop can only charge items it published, at their real price, "
    "and the server enforces that. Signed lines are chained with SHA-256, so nobody can quietly change history.")

# ---- 02 charge & pay
s = section_frame("pay", "hub2")
s.title(0.62, 1.32, 5.6, 1.6, "Pay from anywhere, see every item")
pts = [("QR, tap or wallet", "At the counter or from home, with any Moroccan bank card or the Deftar wallet."),
       ("Requests by SMS and email", "The shop sends a payment request; the customer pays in two taps."),
       ("Itemised statement", "Every item with its quantity and price, then the total, ready as a PDF.")]
for k, (h_, t) in enumerate(pts):
    y = 3.05 + k * 1.15
    d = s.shape(f"p-dot{k}", 0.62, y + 0.06, 0.16, 0.16, Slide.solid(SAFFRON), geom="ellipse")
    b = s.text(f"p{k}", 1.0, y - 0.05, 5.2, 1.05, [{"runs": [(h_, {"size": 17, "color": INK, "font": HEAD})], "space_after": 3}, {"runs": [(t, {"size": 13.5, "color": MUTED})], "line": 110}])
    s.fade_in(d, 300 + k * 220, 400, text=False); s.fade_in(b, 300 + k * 220, 500)
ph = s.picture("pay-phone", S["customer-home"], 7.15, 1.0, 2.55, 5.52, focus=(0.5, 0), geom="roundRect", radius=11000, effects=Slide.shadow(9, 60, 34, 70))
st = s.picture("pay-statement", S["statement"], 9.95, 1.3, 2.95, 4.55, focus=(0.5, 0.0), geom="roundRect", radius=4000, effects=Slide.shadow(7, 60, 26, 60))
s.fade_in(ph, 500, 700, text=False); s.fade_in(st, 800, 700, text=False)
s.s.notes_slide.notes_text_frame.text = "Customers pay by QR, tap or wallet, even from home after an SMS request. The monthly statement lists each item and its price, then the total."

# ---- 03 trust (gears spin continuously: the "machine" behind the notebook)
s = section_frame("trust", "hub3")
s.title(0.62, 1.32, 7.2, 1.0, "Built like a payment system", size=38)
tiles = [("Passkeys", "One fingerprint per account, even on a shared phone."),
         ("Server-side rules", "Only published items, at their price, within the limit."),
         ("Tamper-evident", "SHA-256 audit chain over every signed line."),
         ("Locked-down web", "Strict content policy, HSTS, no framing, codes never shown."),
         ("Encrypted backups", "Daily, AES-256, copied off the server."),
         ("Hardened server", "Keys only, intrusion bans, automatic security updates.")]
for k, (h_, t) in enumerate(tiles):
    cx, cy = 0.62 + (k % 3) * 2.62, 2.75 + (k // 3) * 1.95
    bg_ = s.shape(f"t-bg{k}", cx, cy, 2.42, 1.72, Slide.solid(BG2, 88), geom="roundRect", adj={"adj": 9000}, line=(MAJ2, 0.75, 40), effects=Slide.shadow(5, 60, 16, 45))
    tt = s.text(f"t{k}", cx + 0.22, cy + 0.2, 2.0, 1.4, [{"runs": [(h_, {"size": 15, "color": MINT if k % 2 == 0 else LANTERN, "font": HEAD})], "space_after": 4}, {"runs": [(t, {"size": 12, "color": MUTED})], "line": 108}])
    s.fade_in(bg_, 250 + k * 150, 450, text=False); s.fade_in(tt, 250 + k * 150, 450)
s.gears(11.0, 3.3, 3.4, 0, 0, prefix="trust-gear", spin=True)
s.s.notes_slide.notes_text_frame.text = ("Money needs trust, so Deftar is built like a payment system: passkeys per account, rules enforced on the server, a tamper-evident ledger, "
    "a locked-down website, encrypted off-site backups and a hardened server.")

# ---- 04 grow
s = section_frame("grow", "hub4")
s.title(0.62, 1.32, 6.0, 1.6, "A karné becomes a credit history")
pts = [("The Deftar Score", "Every signed and repaid line raises it. It belongs to the shop and its customers."),
       ("Stock financing", "A good score unlocks credit paid straight to the supplier."),
       ("Know who to remind", "Overdue tabs, near-limit customers and the week's flow at a glance.")]
for k, (h_, t) in enumerate(pts):
    y = 3.05 + k * 1.15
    d = s.shape(f"g-dot{k}", 0.62, y + 0.06, 0.16, 0.16, Slide.solid(MAJ2), geom="ellipse")
    b = s.text(f"g{k}", 1.0, y - 0.05, 5.4, 1.05, [{"runs": [(h_, {"size": 17, "color": INK, "font": HEAD})], "space_after": 3}, {"runs": [(t, {"size": 13.5, "color": MUTED})], "line": 110}])
    s.fade_in(d, 300 + k * 220, 400, text=False); s.fade_in(b, 300 + k * 220, 500)
s.s.notes_slide.notes_text_frame.text = "Paper hides good payers. Deftar turns signed, repaid lines into a score, and a good score unlocks stock financing paid directly to the supplier."
SL["hub4"].s.notes_slide.notes_text_frame.text = "That's the whole loop: record, pay, trust, grow. Now let's see it live."

# ================================================================= Demo (Push from the right)
s = SL["demo"]
s.background()
s.shape("halo", 6.6, -1.5, 8, 8, Slide.grad([(0, MINT, 22), (100, BG, 0)], radial=True))
s.kicker(0.62, 0.95, "Live, right now")
s.title(0.62, 1.32, 6.4, 1.0, "Try it on your phone", size=40)
url = "https://deftar-aui.duckdns.org"
q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0); q.add_data(url); q.make()
mtx = q.get_matrix(); nm = len(mtx)
QS, QX, QY = 3.0, 8.9, 1.45
cell = QS / nm
cmds = []
for r_, row in enumerate(mtx):   # one rectangle per horizontal run of dark modules: a vector QR code
    c_ = 0
    while c_ < nm:
        if row[c_]:
            st_ = c_
            while c_ < nm and row[c_]: c_ += 1
            cmds += rect_cmds(QX + st_ * cell, QY + r_ * cell, (c_ - st_) * cell, cell)
        else: c_ += 1
s.shape("qr-card", QX - 0.32, QY - 0.32, QS + 0.64, QS + 0.64, Slide.solid("FFFFFF"), geom="roundRect", adj={"adj": 7000}, effects=Slide.shadow(8, 60, 30, 60))
s.custom("qr", QX, QY, QS, QS, path_xml(cmds, QX, QY, QS, QS), Slide.solid(BG), descr=f"QR code to {url}")
s.text("qr-url", QX - 0.32, QY + QS + 0.5, QS + 0.64, 0.4, [{"runs": [("deftar-aui.duckdns.org", {"size": 15, "color": INK, "font": HEAD})], "align": "ctr"}])
steps = [("Scan and install", "It installs like an app (no store needed). Arabic, French, English."),
         ("Open a shop", "In Growth, tap Fill with demo data: a month of real-looking activity."),
         ("Sign as a customer", "On a second phone, approve a line with a PIN or a fingerprint.")]
for k, (h_, t) in enumerate(steps):
    y = 2.55 + k * 1.08
    c = s.shape(f"d-dot{k}", 0.62, y, 0.5, 0.5, Slide.solid(MAJ, 85), geom="ellipse")
    a = s.text(f"d-n{k}", 0.62, y + 0.12, 0.5, 0.3, [{"runs": [(str(k + 1), {"size": 13, "color": INK, "font": HEAD})], "align": "ctr"}])
    b = s.text(f"d{k}", 1.35, y - 0.04, 6.0, 0.9, [{"runs": [(h_, {"size": 17, "color": INK, "font": HEAD})], "space_after": 2}, {"runs": [(t, {"size": 13.5, "color": MUTED})]}])
    for sp in (c, a, b): s.fade_in(sp, 300 + k * 220, 450)
stats = [("8", "neighbours"), ("16", "items on the shelf"), ("30", "days of history")]
for k, (v, l) in enumerate(stats):
    x = 0.62 + k * 2.25
    a = s.text(f"stat{k}", x, 5.85, 2.1, 0.7, [{"runs": [(v, {"size": 36, "color": MINT if k == 0 else LANTERN if k == 1 else INK, "font": HEAD})]}])
    b = s.text(f"stat-l{k}", x, 6.5, 2.1, 0.3, [{"runs": [(l, {"size": 11.5, "color": MUTED})]}])
    s.fade_in(a, 1100 + k * 160, 500); s.fade_in(b, 1100 + k * 160, 500)
s.footer(num("demo"), TOTAL)
s.transition("push", 1100)
s.s.notes_slide.notes_text_frame.text = "Scan this: Deftar is live. One tap fills a demo shop with a month of activity, and you can sign a line as a customer on your own phone."

# ================================================================= Stack (Checkerboard)
s = SL["stack"]
s.background()
s.kicker(0.62, 0.95, "How it's built")
s.title(0.62, 1.32, 9, 1.0, "Simple parts, carefully joined", size=40)
boxes = [(0.62, "Phones", "Installable web app for shops and customers. Works offline, Arabic / French / English.", MAJ),
         (4.82, "Deftar server", "Next.js. Every rule checked on the server: limits, signatures, published items.", MINT),
         (9.02, "Ledger", "SQLite with a SHA-256 audit chain. Encrypted daily backups, copied off-site.", LANTERN)]
for k, (x, h_, t, col) in enumerate(boxes):
    b0 = s.shape(f"box{k}", x, 2.55, 3.7, 1.85, Slide.solid(BG2, 92), geom="roundRect", adj={"adj": 8000}, line=(col, 1.2, 70), effects=Slide.shadow(6, 60, 20, 50))
    t0 = s.text(f"box-t{k}", x + 0.3, 2.82, 3.15, 1.8, [{"runs": [(h_, {"size": 19, "color": col, "font": HEAD})], "space_after": 6}, {"runs": [(t, {"size": 13, "color": MUTED})], "line": 110}])
    s.fade_in(b0, 200 + k * 250, 450, text=False); s.fade_in(t0, 200 + k * 250, 450)
    if k < 2:
        ar = s.shape(f"arrow{k}", x + 3.78, 3.3, 0.34, 0.34, Slide.solid(DIM), geom="rightArrow")
        s.fade_in(ar, 330 + k * 250, 400, text=False)
lows = [("SMS", "Sent from an Android phone gateway, codes never shown on screen."),
        ("Email", "Gmail SMTP, pooled and retried, receipts and security alerts."),
        ("Hosting", "Azure VM, HTTPS, deployed from GitHub with health checks and rollback.")]
for k, (h_, t) in enumerate(lows):
    x = 0.62 + k * 4.2
    t0 = s.text(f"low{k}", x, 4.85, 3.9, 1.2, [{"runs": [(h_, {"size": 15, "color": INK, "font": HEAD})], "space_after": 3}, {"runs": [(t, {"size": 12.5, "color": MUTED})], "line": 110}])
    s.fade_in(t0, 900 + k * 180, 450)
s.footer(num("stack"), TOTAL)
s.transition("checker", 1200)
s.s.notes_slide.notes_text_frame.text = "Under the hood: an installable web app, a Next.js server where every rule is enforced, and a SQLite ledger with a SHA-256 audit chain, backed up off-site every day."

# ================================================================= Close (cut-out sentence, gears spin, Dafti floats on a circular path)
s = SL["close"]
s.background()
s.picture("!!hero", HERO, 0, 0, SW, SH, focus=(0.5, 0.5))
cutout_panel(s, "signed.", "georgiaz.ttf", 2.0, 0.55, 3.35, alpha=91)
s.shape("!!vignette", 0, 0, SW, SH, Slide.grad([(0, BG, 0), (55, BG, 0), (100, BG, 85)], radial=True))
s.shape("!!glow", 0, 4.0, SW, 3.5, Slide.grad([(0, BG, 0), (100, BG, 94)], ang=90))
a = s.text("close-line", 0.62, 4.05, 8.5, 1.3, [{"runs": [("Every line of credit, ", {"size": 26, "color": INK, "font": HEAD}), ("by both sides.", {"size": 26, "color": MINT, "font": HEAD})], "space_after": 6},
                                              {"runs": [("Deftar keeps the karné neighbours trust, and gives it proof, payments and a future.", {"size": 15, "color": MUTED})], "line": 110}])
s.fade_in(a, 400, 700)
b = s.text("close-url", 0.62, 6.15, 8, 0.4, [{"runs": [("deftar-aui.duckdns.org", {"size": 15, "color": LANTERN, "font": HEAD}), ("     ·     Team Four  ·  Al Akhawayn University", {"size": 12.5, "color": MUTED})]}])
s.fade_in(b, 700, 600)
s.gears(12.35, 0.55, 3.2, 360, 360, prefix="close-gear", spin=True)
d = s.picture("!!dafti", DAFTI, 10.25, 4.2, 2.45, 2.45, descr="Dafti, the Deftar notebook mascot, waving")
s.orbit(d)
s.transition("morph", 1600)
s.s.notes_slide.notes_text_frame.text = "Deftar: the karné neighbours already trust, now with proof, payments and a future. Thank you. Shukran."

exec(open(os.path.join(HERE, "deck_business.py"), encoding="utf-8").read())

for k in PLAN: SL[k].finish()
prs.core_properties.title = "Deftar pitch"
prs.core_properties.author = "Team Four"
prs.save(OUT)
print("saved", OUT, f"{os.path.getsize(OUT) / 1e6:.1f} MB", TOTAL, "slides")
