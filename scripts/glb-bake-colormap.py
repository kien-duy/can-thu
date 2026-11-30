"""
Đổi một model Kenney tô bằng ảnh bảng màu (colormap.png, các bộ Food Kit, Survival Kit, Mini Shop) thành model tô bằng
màu phẳng: lấy màu ảnh ở giữa mỗi tam giác, gom tam giác cùng màu thành một primitive, mỗi màu một vật liệu tên `c_rrggbb`
(màu sRGB, để kit.tsx tô lại theo tên như các model Nature Kit). Bỏ toạ độ ảnh, tangent và ảnh: file nhỏ hơn, không phải
tải thêm colormap.png, vẽ gộp bằng InstancedMesh như model khác.

    python3 scripts/glb-bake-colormap.py vào.glb ra.glb colormap.png [số màu tối đa, mặc định 8] [độ gần để gộp, mặc định 48]

Bảng màu Kenney có sẵn vài sắc sáng tối của cùng một màu (bóng vẽ sẵn): màu cách nhau dưới "độ gần" (khoảng cách RGB
0..255) thì gộp làm một, vì cảnh tự đổ bóng bằng đèn; ít màu thì ít lệnh vẽ.

Cần Pillow (PIL). Giữ nguyên cây node (vị trí, xoay, co của từng node).
"""
import array, json, struct, sys
from PIL import Image

src, dst, cmap = sys.argv[1], sys.argv[2], sys.argv[3]
MAX_COLOURS = int(sys.argv[4]) if len(sys.argv) > 4 else 8
NEAR = float(sys.argv[5]) if len(sys.argv) > 5 else 48

b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
g = json.loads(b[20:20 + jl])
binl = struct.unpack('<I', b[20 + jl:24 + jl])[0]
blob = b[28 + jl:28 + jl + binl]
img = Image.open(cmap).convert('RGB')
W, H = img.size
px = img.load()

NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
FMT = {5126: ('f', 4), 5125: ('I', 4), 5123: ('H', 2), 5121: ('B', 1)}


def read(i):
    a = g['accessors'][i]
    bv = g['bufferViews'][a['bufferView']]
    code, size = FMT[a['componentType']]
    n = NC[a['type']]
    stride = bv.get('byteStride') or size * n
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    out = []
    for k in range(a['count']):
        arr = array.array(code)
        arr.frombytes(blob[off + k * stride: off + k * stride + size * n])
        out.append(list(arr))
    return out


def srgb_to_linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


# ---- màu từng tam giác
prims = []  # (mesh index, primitive, [(colour, tri verts [(pos, normal)])])
for mi, mesh in enumerate(g['meshes']):
    for p in mesh['primitives']:
        at = p['attributes']
        pos = read(at['POSITION'])
        nor = read(at['NORMAL']) if 'NORMAL' in at else None
        uv = read(at['TEXCOORD_0'])
        idx = [r[0] for r in read(p['indices'])] if 'indices' in p else list(range(len(pos)))
        tris = []
        for t in range(0, len(idx) - 2, 3):
            ids = idx[t:t + 3]
            u = sum(uv[i][0] for i in ids) / 3 % 1
            v = sum(uv[i][1] for i in ids) / 3 % 1
            c = px[min(W - 1, int(u * W)), min(H - 1, int(v * H))]
            tris.append((c, [(pos[i], nor[i] if nor else None) for i in ids]))
        prims.append((mi, p, tris))

# ---- gộp màu gần nhau: tối đa MAX_COLOURS màu cho cả model (màu nhiều tam giác nhất giữ nguyên)
count = {}
for _, _, tris in prims:
    for c, _ in tris:
        count[c] = count.get(c, 0) + 1
keep = []
for c, _ in sorted(count.items(), key=lambda kv: -kv[1]):
    if len(keep) < MAX_COLOURS and all(sum((a - b) ** 2 for a, b in zip(c, k)) > NEAR ** 2 for k in keep):
        keep.append(c)
near = {c: min(keep, key=lambda k: sum((a - b) ** 2 for a, b in zip(c, k))) for c in count}

# ---- ghi lại
out = bytearray()
views, accs, materials, mat_of = [], [], [], {}


def add(data, typ, count, target, mn=None, mx=None):
    while len(out) % 4:
        out.append(0)
    views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data), 'target': target})
    out.extend(data)
    a = {'bufferView': len(views) - 1, 'componentType': 5126, 'count': count, 'type': typ}
    if mn is not None:
        a['min'], a['max'] = mn, mx
    accs.append(a)
    return len(accs) - 1


def material(c):
    if c not in mat_of:
        mat_of[c] = len(materials)
        materials.append({'name': 'c_%02x%02x%02x' % c, 'pbrMetallicRoughness': {'baseColorFactor': [srgb_to_linear(x) for x in c] + [1], 'metallicFactor': 0, 'roughnessFactor': 1}})
    return mat_of[c]


new_meshes = [{'name': m.get('name', ''), 'primitives': []} for m in g['meshes']]
for mi, _, tris in prims:
    groups = {}
    for c, verts in tris:
        groups.setdefault(near[c], []).append(verts)
    for c, ts in sorted(groups.items()):
        pos = array.array('f')
        nor = array.array('f')
        for verts in ts:
            if any(n is None for _, n in verts):
                a, bb, cc = (v[0] for v in verts)
                e1 = [bb[i] - a[i] for i in range(3)]
                e2 = [cc[i] - a[i] for i in range(3)]
                n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
                ln = sum(x * x for x in n) ** 0.5 or 1
                verts = [(v[0], [x / ln for x in n]) for v in verts]
            for pp, nn in verts:
                pos.extend(pp)
                nor.extend(nn)
        cnt = len(pos) // 3
        xs = [pos[i::3] for i in range(3)]
        pa = add(pos.tobytes(), 'VEC3', cnt, 34962, [min(x) for x in xs], [max(x) for x in xs])
        na = add(nor.tobytes(), 'VEC3', cnt, 34962)
        new_meshes[mi]['primitives'].append({'attributes': {'POSITION': pa, 'NORMAL': na}, 'material': material(c)})

g['meshes'] = new_meshes
g['materials'] = materials
g['accessors'] = accs
g['bufferViews'] = views
for k in ('images', 'textures', 'samplers'):
    g.pop(k, None)
while len(out) % 4:
    out.append(0)
g['buffers'] = [{'byteLength': len(out)}]
g['asset'] = {'version': '2.0', 'generator': 'can-thu glb-bake-colormap'}
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4:
    js += b' '
data = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
open(dst, 'wb').write(data)
print(dst.split('/')[-1], len(data), 'bytes,', [m['name'] for m in materials])
