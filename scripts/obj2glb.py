"""Đổi một .obj (+ .mtl cùng tên) sang .glb: mỗi vật liệu một primitive, màu lấy từ Kd. Không cần thư viện ngoài."""
import json, struct, sys, os, array
src, dst = sys.argv[1], sys.argv[2]
base = os.path.dirname(src)
mats = {}; cur = None
mtl = os.path.splitext(src)[0] + '.mtl'
if os.path.exists(mtl):
    for line in open(mtl):
        p = line.split()
        if not p: continue
        if p[0] == 'newmtl': cur = ' '.join(p[1:]); mats[cur] = [0.8, 0.8, 0.8]
        elif p[0] == 'Kd' and cur: mats[cur] = [float(x) for x in p[1:4]]
V, N = [], []; groups = {}; m = 'default'
for line in open(src):
    p = line.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vn': N.append([float(x) for x in p[1:4]])
    elif p[0] == 'usemtl': m = ' '.join(p[1:])
    elif p[0] == 'f':
        idx = [tuple(int(t) if t else 0 for t in (c.split('/') + ['', ''])[:3]) for c in p[1:]]
        for k in range(1, len(idx) - 1): groups.setdefault(m, []).append((idx[0], idx[k], idx[k + 1]))
bin_ = bytearray(); views = []; accs = []; prims = []; materials = []
def add(data, typ, target=None, mn=None, mx=None, ctype=5126, count=None):
    while len(bin_) % 4: bin_.append(0)
    off = len(bin_); bin_.extend(data)
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
    if target: v['target'] = target
    views.append(v)
    a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': count, 'type': typ}
    if mn is not None: a['min'], a['max'] = mn, mx
    accs.append(a); return len(accs) - 1
for name, tris in groups.items():
    pos = array.array('f'); nor = array.array('f')
    for tri in tris:
        a, b, c = (V[t[0] - 1] for t in tri)
        if all(t[2] for t in tri): ns = [N[t[2] - 1] for t in tri]
        else:
            u = [b[i] - a[i] for i in range(3)]; w = [c[i] - a[i] for i in range(3)]
            n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]]; l = sum(x*x for x in n) ** 0.5 or 1
            ns = [[x / l for x in n]] * 3
        for vtx, n in zip((a, b, c), ns): pos.extend(vtx); nor.extend(n)
    cnt = len(pos) // 3
    xs = [pos[i::3] for i in range(3)]
    pa = add(pos.tobytes(), 'VEC3', 34962, [min(x) for x in xs], [max(x) for x in xs], count=cnt)
    na = add(nor.tobytes(), 'VEC3', 34962, count=cnt)
    materials.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': mats.get(name, [0.8, 0.8, 0.8]) + [1], 'metallicFactor': 0, 'roughnessFactor': 0.9}})
    prims.append({'attributes': {'POSITION': pa, 'NORMAL': na}, 'material': len(materials) - 1})
name = os.path.splitext(os.path.basename(src))[0]
g = {'asset': {'version': '2.0', 'generator': 'can-thu obj2glb'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': name, 'mesh': 0}],
     'meshes': [{'name': name, 'primitives': prims}], 'materials': materials, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
while len(bin_) % 4: bin_.append(0)
g['buffers'][0]['byteLength'] = len(bin_)
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
out = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bin_)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)
open(dst, 'wb').write(out); print(os.path.basename(dst), len(out), 'bytes,', len(prims), 'parts', [m['name'] for m in materials])
