"""Explain each audit without turning partial source agreement into a pass."""
from collections import Counter


def compare_values(raw, accepted, sample, model, polygon_equal, has_proof):
    flags = []
    if not has_proof:
        flags.append('proof_missing')
    if not model:
        flags.append('mesh_unmeasured')
    if not raw:
        flags.append('vworld_missing')
    for field in ('floors', 'height'):
        expected = accepted[field]
        if expected is None:
            flags.append(field + '_missing')
        elif sample.get(field) != expected:
            if field == 'height' and round(expected, 2) == sample.get(field):
                flags.append('height_rounding')
            else:
                flags.append(field + '_mismatch')
    if model and accepted['height'] is not None and model.get('top') != accepted['height']:
        flags.append('mesh_top_mismatch')
    if polygon_equal is False:
        flags.append('outline_mismatch')
    return flags


def describe(key, raw, source_ring, register, accepted, tile, model, proof, outline):
    sample = model or tile
    game = {k: sample[k] for k in ('name','tile','floors','height','top','facade','mesh') if k in sample}
    if not model:
        game.update({k:tile[k] for k in ('quality','facadeFloors','use') if k in tile})
    ring = sample.get('ring', [])
    equal = None
    if ring and source_ring:
        try:
            equal = outline(ring) == outline(source_ring)
        except ValueError:
            equal = False
    return dict(id=key, vworld={k:raw[k] for k in ('pnu','name','block','use','floors','heightM') if k in raw},
                register=[dict(block=b, floors=f, height=h, area=a) for b,f,h,a in register],
                accepted=accepted, game=game, sample='mesh' if model else 'tile',
                outline=dict(sourceVertices=max(0,len(source_ring)-1), gameVertices=max(0,len(ring)-1), equal=equal),
                flags=compare_values(raw, accepted, sample, model, equal, bool(proof)))


def summarize(rows):
    counts = Counter(flag for row in rows for flag in row['flags'])
    return dict(total=len(rows), failed=sum('failure' in row for row in rows), flags=dict(sorted(counts.items())))
