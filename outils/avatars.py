"""Fabrique les 18 portraits 3D de Playland avec Blender (module bpy).
Usage : python avatars.py [numéros...]   ->  static/avatars/N.webp
Le site n'a pas besoin de ce fichier pour fonctionner."""
import math, os, sys, tempfile
import bpy, bmesh
import numpy as np
from mathutils import kdtree
from PIL import Image, ImageDraw

SORTIE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "static", "avatars")
TMP = tempfile.mkdtemp()
rng = np.random.default_rng(3)
sc = bpy.context.scene


def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def g(x, s): return np.exp(-(x / s) ** 2)
def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def sphere(n):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=n, radius=1)
    v = np.array([p.co[:] for p in bm.verts]); f = np.array([[q.index for q in p.verts] for p in bm.faces]); bm.free()
    return v / np.linalg.norm(v, axis=1)[:, None], f
D8, F8 = sphere(8)
D5, F5 = sphere(5)


def matiere(couleur=None, rug=.5, sss=0., coat=0., metal=0., sheen=0., image=None, attribut=False, bump=0):
    m = bpy.data.materials.new("m"); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = rug; b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat; b.inputs["Sheen Weight"].default_value = sheen
    if couleur: b.inputs["Base Color"].default_value = (*lin(couleur), 1)
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Subsurface Radius"].default_value = (.25, .09, .05)
        b.inputs["Subsurface Scale"].default_value = .25
    if attribut:
        a = n.new("ShaderNodeAttribute"); a.attribute_name = "Col"; l.new(a.outputs["Color"], b.inputs["Base Color"])
    if image:
        t = n.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(image); l.new(t.outputs["Color"], b.inputs["Base Color"])
    if bump:
        t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 60
        c = n.new("ShaderNodeBump"); c.inputs["Strength"].default_value = bump; c.inputs["Distance"].default_value = .02
        l.new(t.outputs[0], c.inputs["Height"]); l.new(c.outputs[0], b.inputs["Normal"])
    return m


def objet(v, f, mat, col=None, uv=None, parent=None):
    me = bpy.data.meshes.new("o"); me.from_pydata(v.tolist(), [], np.asarray(f).tolist()); me.shade_smooth()
    if col is not None:
        a = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.c_[col, np.ones(len(col))].astype("f4").ravel())
    if uv is not None:
        idx = np.zeros(len(me.loops), "i4"); me.loops.foreach_get("vertex_index", idx)
        me.uv_layers.new().data.foreach_set("uv", uv[idx].astype("f4").ravel())
    o = bpy.data.objects.new("o", me); o.data.materials.append(mat); sc.collection.objects.link(o)
    if parent: o.parent = parent
    return o


def boule(c, r, mat, parent, col=None):
    return objet(D5 * np.array(r) + np.array(c), F5, mat, col, parent=parent)


def tubes(lignes, rayons, mat, parent):
    cu = bpy.data.curves.new("c", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 1; cu.bevel_resolution = 4; cu.use_fill_caps = True
    for pts, r in zip(lignes, rayons):
        s = cu.splines.new("POLY"); s.points.add(len(pts) - 1)
        r = np.broadcast_to(r, len(pts))
        for p, q, k in zip(s.points, pts, r): p.co = (*q, 1); p.radius = float(k)
        s.use_smooth = True
    o = bpy.data.objects.new("c", cu); cu.materials.append(mat); sc.collection.objects.link(o); o.parent = parent
    return o


def anneau(c, R, r, mat, parent, axe="y", ecrase=1.):
    t = np.linspace(0, 2 * math.pi, 49)
    a, b = np.cos(t) * R, np.sin(t) * R * ecrase
    p = {"y": np.c_[a, 0 * t, b], "x": np.c_[0 * t, a, b], "z": np.c_[a, b, 0 * t]}[axe] + np.array(c)
    return tubes([p], [r], mat, parent)


# ---------- tissus ----------
def tissu(nom, c):
    im = Image.new("RGB", (1024, 512), c[0]); d = ImageDraw.Draw(im); T = 64
    for i in range(-1, 17):
        for j in range(-1, 9):
            x, y = i * T, j * T; X, Y = x + T / 2, y + T / 2
            if nom == "toghu":
                if (i + j) % 2: d.polygon([(X, y + 6), (x + T - 6, Y), (X, y + T - 6), (x + 6, Y)], outline=c[1], width=7); d.ellipse([X - 8, Y - 8, X + 8, Y + 8], fill=c[2])
                else: d.line([(x + 10, y + 10), (x + T - 10, y + T - 10)], fill=c[2], width=6); d.line([(x + T - 10, y + 10), (x + 10, y + T - 10)], fill=c[1], width=6)
            elif nom == "wax":
                X += (j % 2) * T / 2
                for r, k in ((30, 1), (21, 0), (15, 2), (6, 0)): d.ellipse([X - r, Y - r, X + r, Y + r], fill=c[k])
            elif nom == "rayures": d.rectangle([x, y, x + T / 2, y + T], fill=c[1])
            elif nom == "zigzag": d.line([(x, y + 48), (X, y + 12), (x + T, y + 48)], fill=c[1 + j % 2], width=13, joint="curve")
    p = f"{TMP}/{nom}{abs(hash(tuple(c)))}.png"; im.save(p); return p


# ---------- visage ----------
def visage(k):
    x, y, z = D8.T
    mach, nez, levre, joue = k.get("machoire", .3), k.get("nez", 1), k.get("levres", 1), k.get("joues", 1)
    bas = np.clip(-z, 0, 1)
    px = .80 * x * (1 - mach * bas ** 1.6); pz = 1.08 * z; py = .93 * y
    av = lisse(.15, .55, -y)
    ax = np.abs(px); o = np.zeros(len(x))
    o += .045 * g(pz - .27, .10) * np.exp(-(px / .5) ** 4)
    o -= .125 * np.exp(-((ax - .30) / .17) ** 2 - ((pz - .06) / .13) ** 2)
    o += .10 * g(px, .075) * lisse(-.3, -.1, pz) * (1 - lisse(.05, .3, pz))
    o += .19 * nez * np.exp(-(px / .10) ** 2 - ((pz + .19) / .085) ** 2)
    o += .095 * nez * np.exp(-((ax - .115) / .06) ** 2 - ((pz + .215) / .06) ** 2)
    o -= .06 * np.exp(-((ax - .06) / .03) ** 2 - ((pz + .275) / .025) ** 2)
    o += .065 * joue * np.exp(-((ax - .40) / .19) ** 2 - ((pz + .20) / .17) ** 2)
    o += .06 * np.exp(-(px / .2) ** 2 - ((pz + .88) / .13) ** 2)
    o += .05 * np.exp(-(px / .32) ** 2 - ((pz + .52) / .17) ** 2)
    # bouche
    L = .25; u = np.clip(ax / L, 0, 1.2); zm = -.535 + .10 * u ** 2; fin = np.clip(1 - u ** 2, 0, 1) ** .5
    ouvert = k.get("rire", 0) * .055 * fin
    hs, hi = .062 * levre * fin, .075 * levre * fin
    zs, zi = zm + ouvert * .7, zm - ouvert * 1.3
    dans = (pz < zs) & (pz > zi) & (u < 1) & (y < 0)
    sup = np.exp(-((pz - zs - hs * .5) / (hs * .55 + .012)) ** 2) * fin * (~dans)
    inf = np.exp(-((pz - zi + hi * .5) / (hi * .55 + .012)) ** 2) * fin * (~dans)
    o += .05 * levre * sup + .06 * levre * inf
    o -= .045 * np.exp(-((pz - zm) / .012) ** 2) * (u < 1.02) if not k.get("rire") else .035 * dans
    o -= .025 * np.exp(-((ax - L - .02) / .03) ** 2 - ((pz - zm - .01) / .035) ** 2)
    v = np.c_[px, py - o * av, pz]
    peau, rouge = lin(k["peau"]), lin(k["levre"])
    m = (np.clip(np.where(pz > zm, lisse(hs + .012, hs - .004, pz - zs), lisse(hi + .014, hi - .004, zi - pz)), 0, 1) * (u < 1) * av * lisse(0, .12, fin))[:, None]
    col = peau * (1 - m) + rouge * m
    b = (.22 * np.exp(-((ax - .42) / .16) ** 2 - ((pz + .2) / .14) ** 2) * av)[:, None]
    col = col * (1 - b) + (peau * .6 + lin("#c2452f") * .4) * b
    if k.get("rire"): col[dans] = lin("#f7f2ea")
    return v, col


def coque(tete, masque, ep, bosse=0, grain=.09, relief=None):
    """Couche posée sur le crâne : cheveux, barbe, foulard."""
    e = ep * masque
    if bosse:
        pts = D5[rng.permutation(len(D5))]
        n = int(9 / grain ** 2 / 1.0); q = rng.normal(size=(n, 3)); q /= np.linalg.norm(q, axis=1)[:, None]
        t = kdtree.KDTree(n)
        for i, p in enumerate(q): t.insert(p, i)
        t.balance()
        dist = np.array([t.find(p)[2] for p in D8])
        e = e + bosse * np.sqrt(np.clip(1 - (dist / grain) ** 2, 0, 1)) * lisse(0, .5, masque)
    if relief is not None: e = e + relief * masque
    v = tete + D8 * (e - .035 * (1 - lisse(0, .25, masque)))[:, None]
    garde = masque > .001
    f = F8[garde[F8].any(1)]
    ids = np.unique(f); r = np.zeros(len(D8), int); r[ids] = np.arange(len(ids))
    return v[ids], r[f], ids


def ligne(front=.60, cote=.12, nuque=-.5, doux=.10):
    y, z = D8[:, 1], D8[:, 2]
    h = np.interp(y, [-1, -.72, -.45, 0, .3, 1], [front, front - .02, front - .22, cote, -.2, nuque])
    return lisse(0, doux, z - h)


def tresses(tete, k, mat, P, n=95, r=.042, long=1.9, front=.6):
    ls, rs = [], []
    m = ligne(front, .15, -.35, .02); cand = np.where(m > .5)[0]; choix = []
    for i in rng.permutation(cand):
        if all(np.sum((D8[i] - D8[j]) ** 2) > .022 for j in choix): choix.append(i)
        if len(choix) >= n: break
    for i in choix:
        d = D8[i]; az = math.atan2(d[0], -d[1]); az = az if abs(az) > .03 else .03 * np.sign(rng.normal())
        el = math.asin(np.clip(d[2], -1, 1)); s = np.sign(az); but = s * max(abs(az), 1.28 + .25 * rng.random())
        pts = []
        for t in np.linspace(0, 1, 9):
            e2, a2 = el * (1 - t), az + (but - az) * lisse(0, .8, t)
            q = np.array([math.sin(a2) * math.cos(e2) * .80, -math.cos(a2) * math.cos(e2) * .93, math.sin(e2) * 1.08])
            pts.append(q * (1.05 + .10 * math.sin(math.pi * min(t, .5)) + .03 * rng.random()))
        q = pts[-1].copy(); L = long * (.85 + .25 * rng.random())
        for t in np.linspace(0, 1, 14)[1:]:
            pts.append(q + np.array([s * .10 * math.sin(t * 2.2) + .02 * math.sin(9 * t + i), .05 * t, -L * t]))
        p = np.array(pts); f = np.linspace(0, len(p) - 1, 90); p = np.c_[[np.interp(f, range(len(p)), p[:, a]) for a in range(3)]].T
        ls.append(p); rs.append(r * (1 + .22 * np.abs(np.sin(np.arange(90) * .85))) * np.interp(f, [0, len(pts) - 3, len(pts)], [1, 1, .5]))
    tubes(ls, rs, mat, P)
    bouts = [l[-6] for l in ls if l[-6][1] < .1]
    if k.get("perles"):
        o = matiere("#e9b44c", .25, metal=1)
        for b in bouts[::2]: boule(b, (.055, .055, .05), o, P)


# ---------- personnage ----------
def personnage(k):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.images):
        for b in list(coll):
            if not b.use_fake_user: coll.remove(b)
    P = bpy.data.objects.new("tete", None); sc.collection.objects.link(P)
    tete, col = visage(k)
    peau = matiere(None, .42, sss=.18, attribut=True, bump=.06); unie = matiere(k["peau"], .45, sss=.18)
    objet(tete, F8, peau, col, parent=P)
    avant = np.where(D8[:, 1] < -.15)[0]; kd = kdtree.KDTree(len(avant))
    for i, a in enumerate(avant): kd.insert((tete[a, 0], tete[a, 2], 0), i)
    kd.balance()
    surf = lambda X, Z: tete[avant[kd.find((X, Z, 0))[1]], 1]
    noir = matiere("#120c0a", .5); or_ = matiere("#e9b44c", .22, metal=1)
    poil = matiere(k.get("cheveux", "#17100d"), .72)
    femme = k.get("femme")
    # yeux
    for s in (-1, 1):
        R = .152; cx, cz = s * .30, .06; cy = surf(cx, cz) + R * .62; c = np.array([cx, cy, cz])
        reg = np.array([-s * .05, -1, -.02]); reg /= np.linalg.norm(reg); a = np.arccos(np.clip(D8 @ reg, -1, 1))
        co = np.tile(lin("#f8f4ee"), (len(D8), 1)); co[a < .60] = lin("#1a0d07"); iris = a < .55
        co[iris] = lin(k.get("iris", "#4a2512")) * (.65 + 1.1 * lisse(.2, .55, a[iris]))[:, None]; co[a < .27] = lin("#050303")
        objet(D8 * R + c, F8, matiere(None, .08, coat=1, attribut=True), co, parent=P)
        boule(c + np.array([-.055, -R * .95, .06]), (.021, .012, .021), brille, P)
        # paupières
        x, y, z = D8.T; haut = z - (.44 - .30 * (x * s - .1) ** 2 if femme else .38 - .22 * x ** 2); bas = -z - (.60 - .15 * x ** 2)
        for t in (haut, bas):
            f = F8[(t > 0)[F8].all(1)]; objet(D8 * R * 1.10 + c, f, unie, parent=P)
        t = np.linspace(-1.05, 1.05, 30); zz = (.44 - .30 * (np.sin(t) * s * .9 - .1) ** 2) if femme else (.38 - .22 * np.sin(t) ** 2 * .8)
        arc = np.c_[np.sin(t) * np.sqrt(1 - zz ** 2), -np.cos(t) * np.sqrt(1 - zz ** 2), zz] * R * 1.12 + c
        tubes([arc], [(.015 if femme else .008) * np.ones(30)], noir, P)
        if femme:
            for e in (.55, .75, .95):
                q = arc[np.argmin(abs(t * s - e))]; tubes([np.array([q, q + [s * .035, -.03, .02], q + [s * .06, -.035, .055]])], [np.array([.010, .007, .002])], noir, P)
        # sourcils
        t = np.linspace(0, 1, 16); X = s * (.15 + .33 * t); Z = .275 + k.get("sourcil", .055) * np.sin(t * 2.3) + .01
        Y = np.array([surf(a, b) for a, b in zip(X, Z)]) - .004
        e = (.022 if femme else .034) * np.sin(np.clip(.25 + t * .95, 0, 1.2) / 1.2 * math.pi) ** .6 + .004
        tubes([np.c_[X, Y, Z], np.c_[X, Y, Z + .016]], [e, e * .7], poil, P)
        # oreilles
        if not k.get("voile"):
            boule((s * .79, .06, -.02), (.07, .13, .19), unie, P); anneau((s * .845, .05, .0), .115, .032, unie, P, "x", 1.45)
            if k.get("boucles") == "anneau": anneau((s * .87, .02, -.36), .15, .02, or_, P, "y")
            if k.get("boucles") == "perle": boule((s * .87, .0, -.23), (.05,) * 3, or_, P)
    # coiffures
    c = k["coiffe"]
    def pose(m, ep, mat, **a):
        v, f, ids = coque(tete, m, ep, **a); return objet(v, f, mat, uv=np.c_[np.arctan2(D8[ids, 0], -D8[ids, 1]) / math.pi, D8[ids, 2] * .8], parent=P)
    if c == "court": pose(ligne(.60, .16, -.45), .05, poil, bosse=.022, grain=.045)
    elif c == "degrade": pose(ligne(.60, .16, -.45), .018, poil, bosse=.006, grain=.03); pose(ligne(.62, .55, .35, .12), .20, poil, bosse=.05, grain=.075)
    elif c in ("haut", "afro"):
        pose(ligne(.60, .16, -.45), .02, poil, bosse=.006, grain=.03); vol = k.get("vol", .5)
        d, r, q = (np.sign(D8) * np.abs(D8) ** .55, (.74, .70, .50), (0, .06, .98)) if c == "haut" else (D8, (.92 + .45 * vol, .95 + .15 * vol, .75 + .5 * vol), (0, .24, .50))
        bos = coque(np.zeros_like(D8), np.ones(len(D8)), 0, bosse=.07, grain=.085)
        objet(bos[0] + d * np.array(r) + np.array(q), bos[1], poil, parent=P)
    elif c in ("chignon", "couettes"):
        pose(ligne(.60, .14, -.5), .045, poil, relief=.012 * np.abs(np.sin(np.arctan2(D8[:, 0], D8[:, 2] + .2) * 16)))
        for q, r in ([((0, .22, 1.38), .47)] if c == "chignon" else [((-.72, .25, .98), .42), ((.72, .25, .98), .42)]):
            pts = D8 * r; bos = coque(np.zeros_like(D8), np.ones(len(D8)), r, bosse=.07, grain=.15); objet(bos[0] + np.array(q), bos[1], poil, parent=P)
            a = np.array(q) * .80; anneau((a[0], a[1], a[2] + .02), .2, .05, matiere(k.get("ruban", "#e9b44c"), .5), P, "z")
    elif c == "plaquees":
        ang = np.arctan2(D8[:, 0], D8[:, 2] + .15); pose(ligne(.60, .18, -.5), .02, poil, relief=.075 * np.abs(np.cos(ang * 8)) ** .7 * (1 + .18 * np.sin(D8[:, 1] * 55)))
        if femme or k.get("queues"):
            ls = []
            for X in np.linspace(-.62, .62, 13): ls.append(np.array([[X, .60, -.15], [X * 1.25, .62, -.6], [X * 1.5, .45, -1.1], [X * 1.55, .35, -1.9]]))
            f = np.linspace(0, 3, 70); ls = [np.c_[[np.interp(f, range(4), l[:, a]) for a in range(3)]].T for l in ls]
            tubes(ls, [.055 * (1 + .25 * np.abs(np.sin(np.arange(70) * .9)))] * len(ls), poil, P)
    elif c in ("tresses", "locks"):
        pose(ligne(.60, .15, -.45), .03, poil)
        tresses(tete, k, poil, P, *((95, .042, 1.9) if c == "tresses" else (60, .062, k.get("long", .75))))
    elif c == "noeuds":
        pose(ligne(.60, .16, -.45), .03, poil, bosse=.008, grain=.03)
        for el, n, d in ((1.5, 1, 0), (.98, 6, .5), (.45, 7, .0)):
            for i in range(n):
                a = (i + d) / n * 2 * math.pi
                if el < .6 and math.cos(a) > .45: continue
                q = np.array([math.sin(a) * math.cos(el) * .82, -math.cos(a) * math.cos(el) * .95, math.sin(el) * 1.1]); w = q / np.linalg.norm(q)
                t = np.linspace(0, 6 * math.pi, 70); h = t / t[-1]; e1 = np.cross(w, [.3, .5, .81]); e1 /= np.linalg.norm(e1); e2 = np.cross(w, e1)
                rr = .125 * (1 - .75 * h); tubes([q + np.outer(h * .24, w) + np.outer(np.cos(t) * rr, e1) + np.outer(np.sin(t) * rr, e2)], [.055], poil, P)
    elif c == "carre":
        a = np.arctan2(D8[:, 0], -D8[:, 1]); pose(ligne(.60, -.02, -.6, .16), .16, poil, relief=.016 * np.abs(np.sin(a * 26)))
        ls = []
        for a in np.linspace(1.12, 2 * math.pi - 1.12, 70):
            t = np.linspace(0, 1, 30); R = .90 + .24 * lisse(0, .35, t) - .06 * t
            ls.append(np.c_[np.sin(a) * R * .86, -np.cos(a) * R * .93, .42 - 1.28 * t])
        tubes(ls, [.075 * np.interp(np.linspace(0, 1, 30), [0, .9, 1], [1, 1, .6])] * 70, poil, P)
    elif c == "foulard":
        tis = matiere(image=tissu(*k["motif"]), rug=.75, sheen=.3); a = np.arctan2(D8[:, 0], D8[:, 2])
        pose(ligne(.50, .20, -.35, .06), .13, tis, relief=.045 * np.sin(D8[:, 2] * 15 + D8[:, 0] * 5))
        for i, (q, r) in enumerate([((0, -.45, 1.25), (.22, .2, .2)), ((-.34, -.30, 1.42), (.36, .15, .24)), ((.34, -.30, 1.42), (.36, .15, .24)), ((0, -.05, 1.35), (.5, .45, .35))]):
            w = D8 * np.array(r) * (1 + .09 * np.sin(D8[:, 0] * 9 + D8[:, 2] * 7))[:, None]
            objet(w + np.array(q), F8, tis, uv=np.c_[D8[:, 0] * .3, D8[:, 2] * .3], parent=P)
    elif c == "bonnet":
        pose(ligne(.60, .16, -.45), .02, poil, bosse=.006, grain=.03); t = np.linspace(0, 2 * math.pi, 97); vs, uv = [], []
        prof = [(.50, .90), (.52, .93), (.75, .92), (1.0, .88), (1.17, .82), (1.24, .70), (1.27, .4), (1.28, .01)]
        for h, r in prof: vs.append(np.c_[np.sin(t) * r * .94, -np.cos(t) * r * 1.05 + .05, h + .10 * -np.cos(t) * -1 * .6 + 0 * t]); uv.append(np.c_[t / math.pi * .75, 0 * t + h * .75])
        n = 97; f = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(len(prof) - 1) for j in range(n - 1)]
        o = objet(np.vstack(vs), f, matiere(image=tissu(*k["motif"]), rug=.8, sheen=.2), uv=np.vstack(uv), parent=P)
    elif c == "voile":
        tis = matiere(k["voile"], .7, sheen=.3); x, y, z = D8.T
        ov = np.sqrt((tete[:, 0] / .62) ** 2 + ((tete[:, 2] + .12) / .80) ** 2); m = np.where(y < 0, lisse(1, 1.12, ov), 1)
        pose(m, .12, tis, relief=.018 * np.sin(z * 14 + np.abs(x) * 9))
        t = np.linspace(0, 2 * math.pi, 121); vs = []
        for h, rx, ry, dy in ((-.62, .80, .80, .08), (-.85, .78, .84, .02), (-1.05, .92, .92, -.02), (-1.3, 1.22, 1.0, -.02), (-1.6, 1.5, 1.02, 0), (-2.1, 1.62, 1.05, 0), (-2.8, 1.65, 1.1, 0)):
            pl = 1 + .035 * np.sin(t * 7 + h * 5) + .02 * np.sin(t * 13 - h * 9); vs.append(np.c_[np.sin(t) * rx * pl, -np.cos(t) * ry * pl + dy, h + .12 * np.cos(t + h * 2)])
        n = 121; f = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(6) for j in range(n - 1)]
        o = objet(np.vstack(vs), f, tis); o.modifiers.new("s", "SUBSURF").render_levels = 2
    # barbe
    if k.get("barbe"):
        x, y, z = tete.T; ax = np.abs(x); bord = np.interp(ax, [0, .22, .34, .5, .66, .8], [-.70, -.66, -.42, -.36, -.12, .22])
        m = lisse(0, .10, bord - z) * lisse(.35, .1, D8[:, 1]) * (z > -1.2)
        mo = np.exp(-((z + .375 - .02 * np.cos(ax * 8) + .5 * np.clip(ax - .2, 0, 1)) / .045) ** 4) * lisse(.36, .28, ax) * (y < 0)
        m = np.maximum(m, mo * .9) if k["barbe"] != "bouc" else np.maximum(lisse(0, .07, -.70 - z) * lisse(.34, .22, ax) * (y < 0), mo * .9)
        ep = {"courte": .035, "longue": .17, "bouc": .07}[k["barbe"]]
        pose(m, ep * (1 + .6 * lisse(-.6, -1.0, z) if k["barbe"] == "longue" else 1), poil, bosse=.02, grain=.045)
    # lunettes
    if k.get("lunettes"):
        mo = matiere(k["lunettes"], .25, coat=.6) if k["lunettes"] != "or" else or_; Y = surf(0, .02) - .10; carre = k.get("carrees")
        for s in (-1, 1):
            t = np.linspace(0, 2 * math.pi, 49); e = .55 if carre else 1
            p = np.c_[s * .305 + .225 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** e, Y + .05 * np.cos(t) * s + .02, .05 + .20 * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** e]
            tubes([p, np.array([[s * .53, Y + .05, .10], [s * .80, -.35, .10], [s * .86, .1, .08]])], [.024 if carre else .017, .018], mo, P)
        tubes([np.array([[-.09, Y, .09], [0, Y - .02, .115], [.09, Y, .09]])], [.018], mo, P)
    # cou, buste, vêtement
    t = np.linspace(0, 2 * math.pi, 97); n = 97
    def tour(anx, mat, uvk=.75):
        vs = np.vstack([np.c_[np.sin(t) * rx, -np.cos(t) * ry + dy, h + pente * np.cos(t)] for h, rx, ry, dy, pente in anx])
        uv = np.vstack([np.c_[t / math.pi * uvk, 0 * t + h * uvk * .9 - (rx * .5)] for h, rx, ry, dy, pente in anx])
        f = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(len(anx) - 1) for j in range(n - 1)]
        o = objet(vs, f, mat, uv=uv); md = o.modifiers.new("s", "SUBSURF"); md.levels = md.render_levels = 2; return o
    ca = 1 if femme else 1.12
    tour([(-.45, .40 * ca, .42, .12, 0), (-.8, .37 * ca, .38, .12, 0), (-1.1, .39 * ca, .38, .10, 0), (-1.3, .56 * ca, .46, .08, -.05), (-1.5, .95 * ca, .58, .06, -.05), (-2., 1.3, .6, .05, 0)], unie)
    if c != "voile":
        hab = k["habit"]; tis = matiere(image=tissu(*hab[1]), rug=.75, sheen=.3) if isinstance(hab[1], tuple) else matiere(hab[1], .75, sheen=.3, bump=.15)
        w = 1.0 if not femme else .92; ouv = {"col": -.10, "rond": -.13, "large": -.25, "capuche": -.12, "costume": -.12}[hab[0]]
        cr = .50 if hab[0] != "large" else .72
        tour([(-1.22, cr * ca, .50, .08, ouv), (-1.25, (cr + .04) * ca, .54, .08, ouv), (-1.38, .84 * w * ca, .62, .06, ouv * .8), (-1.55, 1.2 * w * ca, .70, .05, ouv * .5), (-1.85, 1.42 * w * ca, .78, .04, 0), (-2.4, 1.42 * w * ca, .82, .04, 0), (-3, 1.38 * w * ca, .82, .04, 0)], tis)
        bord = matiere(hab[2], .55, sheen=.2) if len(hab) > 2 else tis
        def col_(R, Ry, h, r, m=bord): tubes([np.c_[np.sin(t) * R * ca, -np.cos(t) * Ry + .08, h + ouv * np.cos(t)]], [r], m, None)
        if hab[0] in ("rond", "large"): col_(cr + .01, .52, -1.21, .045)
        if hab[0] == "col": col_(.47, .48, -1.14, .075); col_(.47, .49, -1.22, .07); tubes([np.array([[0, -.42, -1.30], [0, -.66, -1.52], [0, -.78, -1.95], [0, -.80, -2.4]])], [.055], bord, None)
        if hab[0] == "capuche":
            col_(.60, .56, -1.12, .15, tis); col_(.70, .64, -1.22, .13, tis)
            for s in (-1, 1): tubes([np.array([[s * .2, -.64, -1.36], [s * .23, -.80, -1.6], [s * .21, -.84, -2.05]])], [.03], bord, None)
        if hab[0] == "costume":
            tubes([np.array([[s * .42, -.30, -1.10], [s * .30, -.62, -1.40], [s * .06, -.84, -2.1]]) for s in (-1, 1)], [.13, .13], tis, None)
            ch = matiere("#f4f1ea", .6); tubes([np.array([[s * .33, -.32, -1.10], [s * .06, -.56, -1.36]]) for s in (-1, 1)], [.085, .085], ch, None)
            tubes([np.array([[0, -.56, -1.36], [0, -.72, -1.6], [0, -.82, -2.3]])], [np.array([.085, .07, .12])], bord, None)
        if k.get("collier"):
            for j, cc in enumerate(k["collier"]):
                mm = matiere(cc, .35, coat=.4)
                for a in np.linspace(-1.5, 1.5, 23): boule((math.sin(a) * (.52 + .09 * j), -math.cos(a) * (.56 + .07 * j) + .02, -1.24 - .13 * j - .16 * math.cos(a)), (.05,) * 3, mm, None)
    P.rotation_euler = [math.radians(a) for a in k.get("pose", (0, 0, 0))]


def studio():
    global brille
    brille = matiere("#ffffff", .3); b = brille.node_tree.nodes["Principled BSDF"]
    b.inputs["Emission Color"].default_value = (1, 1, 1, 1); b.inputs["Emission Strength"].default_value = 1.6


def lumieres(fond):
    cam = bpy.data.cameras.new("c"); cam.lens = 112; o = bpy.data.objects.new("c", cam); sc.collection.objects.link(o)
    o.location = (0, -11.2, -.05); o.rotation_euler = (math.radians(90.2), 0, 0); sc.camera = o
    for loc, e, t, c in (((-4, -5, 4.5), 620, 3, (1, .93, .84)), ((5, -4, 1), 190, 4, (.80, .88, 1)), ((3.5, 4, 3.5), 900, 2, tuple(.4 + .6 * lin(fond))), ((-4, 3.5, 2), 500, 2, (1, .85, .7))):
        l = bpy.data.lights.new("l", "AREA"); l.energy, l.size, l.color = e, t, c
        q = bpy.data.objects.new("l", l); sc.collection.objects.link(q); q.location = loc
        q.rotation_euler = (-__import__("mathutils").Vector(loc)).to_track_quat("-Z", "Y").to_euler()


T, W, Z = "toghu", "wax", "zigzag"
AV = [
 dict(peau="#6b3f26", levre="#7a3a30", coiffe="degrade", rire=1, habit=("capuche", "#0f8a5f", "#f4f1ea"), fond="#ffc93c", pose=(0, 4, -8)),
 dict(femme=1, peau="#8a5434", levre="#b3273a", coiffe="foulard", motif=(W, ("#d8262f", "#ffc93c", "#143a7a")), rire=1, boucles="anneau", habit=("large", (W, ("#d8262f", "#ffc93c", "#143a7a")), "#ffc93c"), fond="#1f9e8f", pose=(0, -4, 8), machoire=.36),
 dict(peau="#4a2a1a", levre="#5f2f28", coiffe="bonnet", motif=(T, ("#16110f", "#f08a24", "#f4efe4")), barbe="courte", habit=("col", (T, ("#16110f", "#f08a24", "#f4efe4")), "#f08a24"), fond="#d9502e", pose=(0, 0, -6), machoire=.24),
 dict(femme=1, peau="#5c3421", levre="#8f2f3c", coiffe="tresses", perles=1, rire=1, boucles="perle", habit=("rond", "#f2b632", "#d9502e"), fond="#6a4bc4", pose=(0, 5, -9), machoire=.36),
 dict(peau="#96603c", levre="#9a5444", coiffe="locks", barbe="bouc", rire=1, habit=("rond", "#f4f1ea", "#143a7a"), fond="#2f7fd6", pose=(0, -4, 9)),
 dict(femme=1, peau="#7b4a2d", levre="#a53a3f", coiffe="afro", vol=.62, rire=1, boucles="anneau", habit=("large", (Z, ("#0e6f5c", "#ffc93c", "#f4f1ea")), "#ffc93c"), fond="#f28a3c", pose=(0, 4, 8), machoire=.38),
 dict(peau="#553120", levre="#6a352c", coiffe="court", cheveux="#d8d4ce", barbe="longue", lunettes="or", habit=("col", (T, ("#2a1450", "#ffc93c", "#f4efe4")), "#ffc93c"), fond="#3f8f5a", pose=(0, 0, 6), machoire=.22, nez=1.1),
 dict(femme=1, peau="#a56c45", levre="#b5493f", coiffe="chignon", ruban="#d8262f", lunettes="#1b1b22", carrees=1, rire=1, boucles="perle", habit=("costume", "#1f6f78", "#f2b632"), fond="#f2a0a8", pose=(0, -4, -8), machoire=.36),
 dict(peau="#3d2216", levre="#54291f", coiffe="haut", rire=1, habit=("rond", "#0f8a5f", "#ffc93c"), fond="#e8413c", pose=(0, 4, 8)),
 dict(femme=1, peau="#8f5a3a", levre="#a8433f", coiffe="voile", voile="#2b6cb0", habit=None, fond="#ffd27a", pose=(0, 3, -6), machoire=.36),
 dict(peau="#7a482c", levre="#85443a", coiffe="aucune", barbe="longue", habit=("costume", "#20283c", "#d8262f"), rire=1, fond="#58b6c9", pose=(0, 0, -8), machoire=.2),
 dict(femme=1, peau="#4b2b1c", levre="#7d2a35", coiffe="noeuds", rire=1, boucles="anneau", collier=["#ffc93c", "#d8262f"], habit=("rond", "#f4f1ea", "#d8262f"), fond="#19a37a", pose=(0, -5, 7), machoire=.38),
 dict(peau="#6a3d26", levre="#7a4034", coiffe="plaquees", queues=1, barbe="courte", habit=("capuche", "#23232b", "#ffc93c"), fond="#b58cf0", pose=(0, 4, -9)),
 dict(femme=1, peau="#6f4127", levre="#a32638", coiffe="carre", rire=1, boucles="perle", habit=("costume", "#c2263a", "#f4f1ea"), fond="#ffb84d", pose=(0, -4, 8), machoire=.36),
 dict(peau="#885233", levre="#8f4a3d", coiffe="afro", vol=.38, lunettes="#7a3b12", rire=1, habit=("col", (W, ("#143a7a", "#f4f1ea", "#f28a3c")), "#f4f1ea"), fond="#8ccf5a", pose=(0, 4, -8), machoire=.32),
 dict(femme=1, peau="#5a3322", levre="#7c3034", coiffe="foulard", motif=(T, ("#3b1d6e", "#ffc93c", "#f2f0ff")), boucles="perle", lunettes="or", cheveux="#8d8782", collier=["#ffc93c"], habit=("rond", (T, ("#3b1d6e", "#ffc93c", "#f2f0ff")), "#ffc93c"), fond="#ef6f8f", pose=(0, 0, -5), machoire=.28, joues=1.3),
 dict(femme=1, peau="#7f4c2f", levre="#a04842", coiffe="couettes", ruban="#ff5d8f", rire=1, habit=("rond", (Z, ("#ff8fb1", "#f4f1ea", "#ffc93c")), "#f4f1ea"), fond="#57c2e8", pose=(0, 5, 7), machoire=.26, joues=1.35, nez=.85),
 dict(peau="#4f2e1e", levre="#643228", coiffe="locks", long=1.7, cheveux="#2a160d", barbe="longue", habit=("col", (Z, ("#7a1f1f", "#ffc93c", "#0f8a5f")), "#ffc93c"), fond="#f5d34f", pose=(0, -4, 8), machoire=.24),
]

if __name__ == "__main__":
    os.makedirs(SORTIE, exist_ok=True)
    r = sc.render; r.engine = "CYCLES"; sc.cycles.samples = int(os.environ.get("ECH", 48)); sc.cycles.use_denoising = True
    r.resolution_x = r.resolution_y = int(os.environ.get("TAILLE", 384)); r.film_transparent = True; r.resolution_percentage = 100
    r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"; sc.view_settings.view_transform = "Standard"
    if not sc.world: sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True; bg = sc.world.node_tree.nodes.get("Background")
    if bg: bg.inputs[0].default_value, bg.inputs[1].default_value = (.75, .82, 1, 1), .35
    for i in [int(a) for a in sys.argv[1:]] or range(len(AV)):
        rng = np.random.default_rng(i + 3); k = AV[i]
        studio(); brille.use_fake_user = True
        personnage(k); lumieres(k["fond"])
        r.filepath = f"{TMP}/a.png"; bpy.ops.render.render(write_still=True)
        p = Image.open(r.filepath).convert("RGBA"); n = p.width
        yy, xx = np.mgrid[0:n, 0:n] / n; h = np.exp(-(((xx - .5) / .45) ** 2 + ((yy - .42) / .45) ** 2))[..., None]
        c0 = np.array([int(k["fond"][j:j + 2], 16) for j in (1, 3, 5)]); f = c0 * (.80 + .20 * h) + 40 * h
        im = Image.fromarray(np.clip(f, 0, 255).astype("u1")).convert("RGBA"); im.alpha_composite(p)
        im.convert("RGB").resize((256, 256), Image.LANCZOS).save(f"{SORTIE}/{i}.webp", quality=86, method=6); print("avatar", i, flush=True)
