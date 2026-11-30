"""Giữ vài animation của một .gltf (buffer base64 nhúng), bỏ dữ liệu không dùng, ghi ra .glb."""
import base64, json, struct, sys
src, dst = sys.argv[1], sys.argv[2]
keep = set(sys.argv[3].split(','))
g = json.load(open(src))
bufs = []
for b in g['buffers']:
    uri = b['uri']; assert uri.startswith('data:')
    bufs.append(base64.b64decode(uri.split(',', 1)[1]))
g['animations'] = [a for a in g.get('animations', []) if a['name'] in keep]

# --- tối ưu animation: bỏ rãnh không đổi, thưa khung hình ---
import array
NC = {'SCALAR':1,'VEC3':3,'VEC4':4}
def read(i):
    a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]
    assert a['componentType'] == 5126
    n = NC[a['type']]; off = bv.get('byteOffset',0) + a.get('byteOffset',0)
    arr = array.array('f'); arr.frombytes(bufs[bv.get('buffer',0)][off: off + a['count']*n*4])
    return [list(arr[k*n:(k+1)*n]) for k in range(a['count'])], a['type']
extra_buf = bytearray(); EB = len(bufs); bufs.append(b'')
def add(rows, typ):
    flat = array.array('f', [x for r in rows for x in r])
    while len(extra_buf) % 4: extra_buf.append(0)
    off = len(extra_buf); extra_buf.extend(flat.tobytes())
    g['bufferViews'].append({'buffer': EB, 'byteOffset': off, 'byteLength': len(flat)*4})
    acc = {'bufferView': len(g['bufferViews'])-1, 'componentType': 5126, 'count': len(rows), 'type': typ}
    if typ == 'SCALAR':
        acc['min'] = [min(r[0] for r in rows)]; acc['max'] = [max(r[0] for r in rows)]
    g['accessors'].append(acc); return len(g['accessors'])-1
STEP = int(sys.argv[4]) if len(sys.argv) > 4 else 2
for a in g['animations']:
    chans = []; samps = []
    for ch in a['channels']:
        sm = a['samplers'][ch['sampler']]
        t, _ = read(sm['input']); v, typ = read(sm['output'])
        if sm.get('interpolation','LINEAR') == 'CUBICSPLINE': chans.append(ch); continue
        const = all(max(abs(x-y) for x,y in zip(r, v[0])) < 1e-4 for r in v)
        if const:
            idx = [0]
        else:
            idx = list(range(0, len(t), STEP))
            if idx[-1] != len(t)-1: idx.append(len(t)-1)
        ni = add([t[k] for k in idx], 'SCALAR'); no = add([v[k] for k in idx], typ)
        samps.append({'input': ni, 'output': no, 'interpolation': sm.get('interpolation','LINEAR')})
        chans.append({'sampler': len(samps)-1, 'target': ch['target']})
    a['channels'] = chans; a['samplers'] = samps
bufs[EB] = bytes(extra_buf)
used = set()
def acc(i):
    if i is not None: used.add(i)
for m in g['meshes']:
    for p in m['primitives']:
        for v in p['attributes'].values(): acc(v)
        acc(p.get('indices'))
        for t in p.get('targets', []):
            for v in t.values(): acc(v)
for s in g.get('skins', []): acc(s.get('inverseBindMatrices'))
for a in g['animations']:
    for sm in a['samplers']: acc(sm['input']); acc(sm['output'])
old_acc = g['accessors']
acc_map = {o: n for n, o in enumerate(sorted(used))}
new_acc = [dict(old_acc[o]) for o in sorted(used)]
bv_used = sorted({a['bufferView'] for a in new_acc if 'bufferView' in a})
out = bytearray(); bv_map = {}; new_bv = []
for o in bv_used:
    bv = g['bufferViews'][o]
    data = bufs[bv.get('buffer', 0)][bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
    while len(out) % 4: out.append(0)
    nb = {k: v for k, v in bv.items() if k not in ('buffer', 'byteOffset')}
    nb['buffer'] = 0; nb['byteOffset'] = len(out)
    out += data; bv_map[o] = len(new_bv); new_bv.append(nb)
for a in new_acc:
    if 'bufferView' in a: a['bufferView'] = bv_map[a['bufferView']]
g['accessors'] = new_acc; g['bufferViews'] = new_bv
def rm(i): return acc_map[i]
for m in g['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: rm(v) for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = rm(p['indices'])
        if 'targets' in p: p['targets'] = [{k: rm(v) for k, v in t.items()} for t in p['targets']]
for s in g.get('skins', []):
    if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = rm(s['inverseBindMatrices'])
for a in g['animations']:
    for sm in a['samplers']: sm['input'] = rm(sm['input']); sm['output'] = rm(sm['output'])
while len(out) % 4: out.append(0)
g['buffers'] = [{'byteLength': len(out)}]
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out))
glb += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
open(dst, 'wb').write(glb)
print(dst, len(glb), 'bytes,', len(g['animations']), 'animations')
