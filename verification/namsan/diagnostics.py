"""Explain each audit without turning partial source agreement into a pass."""
from collections import Counter


def compare_values(raw, accepted, sample, model, polygon_equal, has_proof):
    flags = []
    if not has_proof:
        flags.append('proof_missing')
    if not model:
        flags.append('dedicated_mesh_unmeasured')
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
        if tile.get('built'):
            game['heightProbe'] = tile['built']
            game['original'] = tile['original']
    if tile.get('wallEdges'):
        game['standardWallEdges'] = tile['wallEdges']
    ring = sample.get('ring', [])
    equal = None
    if ring and source_ring:
        try:
            equal = outline(ring) == outline(source_ring)
        except ValueError:
            equal = False
    flags = compare_values(raw, accepted, sample, model, equal, bool(proof))
    if not raw.get('heightM') and raw.get('floors') and len(register) == 1:
        _, floors, height, _ = register[0]
        if height and floors and floors != raw['floors']:
            flags.append('register_floor_conflict')
    return dict(id=key, vworld={k:raw[k] for k in ('pnu','name','block','use','floors','heightM') if k in raw},
                register=[dict(block=b, floors=f, height=h, area=a) for b,f,h,a in register],
                accepted=accepted, game=game, sample='mesh' if model else 'height' if tile.get('built') else 'tile',
                outline=dict(sourceVertices=max(0,len(source_ring)-1), gameVertices=max(0,len(ring)-1), equal=equal),
                flags=flags)


def summarize(rows):
    counts = Counter(flag for row in rows for flag in row['flags'])
    return dict(total=len(rows), failed=sum('failure' in row for row in rows), flags=dict(sorted(counts.items())))
