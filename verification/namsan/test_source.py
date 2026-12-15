import unittest
from source_guard import compare_feature, resolve, diagnose
from diagnostics import summarize
from vworld import check


class SourceTest(unittest.TestCase):
    def test_vworld_wins(self):
        self.assertEqual(resolve('극장', {'floors':4,'heightM':16}, [('',5,20,0)]), (4,16))

    def test_only_missing_attribute_falls_back(self):
        self.assertEqual(resolve('층수', {'heightM':16}, [('',5,20,0)]), (5,16))
        self.assertEqual(resolve('높이', {'floors':4}, [('',4,20,0)]), (4,20))
        self.assertEqual(resolve('충돌', {'floors':4}, [('',5,20,0)]), (4,None))

    def test_no_parcel_transfer_or_guessed_height(self):
        self.assertEqual(resolve('복수 도형', {'floors':3}, [('',5,20,0)], 2), (3,None))
        self.assertEqual(resolve('결측', {'floors':3}, [('',3,0,0)]), (3,None))

    def test_unverified_tile_does_not_count_as_a_measured_model(self):
        key = '11140000155840'
        ring = [(0,0),(1,0),(0,1),(0,0)]
        tile = dict(ring=ring, floors=3, height=10.2)
        report = diagnose(key, {key[:13]:[(ring, dict(pnu='hotel'))]},
                          {'hotel':[('', 3, 0, 0)]}, {'hotel':2}, tile, None, None, {key:3}, False)
        self.assertEqual(report['accepted']['floorSource'], 'ngii')
        self.assertEqual(report['sample'], 'tile')
        self.assertTrue(report['outline']['equal'])
        self.assertEqual(report['flags'], ['proof_missing','dedicated_mesh_unmeasured','height_missing'])

    def test_failed_rows_can_have_multiple_differences(self):
        key = '11140000044030'
        raw = dict(pnu='building', floors=2, heightM=11.566)
        shape = [(0,0),(1,0),(0,1),(0,0)]
        tile = dict(floors=3, height=11.57, ring=[(0,0),(1,0),(0,2),(0,0)])
        report = diagnose(key, {key[:13]:[(shape, raw)]}, {}, {'building':1}, tile, None, None, {}, False)
        report['failure'] = 'missing'
        summary = summarize([report])
        self.assertEqual(summary['failed'], 1)
        for flag in ('floors_mismatch','height_rounding','outline_mismatch'):
            self.assertEqual(summary['flags'][flag], 1)
        self.assertNotIn('height_mismatch', summary['flags'])

    def test_height_only_replays_raw_attributes_and_measures_roof(self):
        key = '11170000090670'
        shapes = {key[:13]:[([], dict(pnu='parcel', floors=1, heightM=11.65))]}
        sample = dict(original=['register_floors', 3.8], floors=1, facadeFloors=1,
                      quality='register_height', height=11.65, built={'top':11.65})
        expected = {key:['parcel',1,11.65]}
        self.assertEqual(check({key:sample}, shapes, expected), 1)
        for wrong in ({}, {key:['other',1,11.65]}, {key:['parcel',1,3.8]}):
            with self.assertRaises(ValueError):
                check({key:sample}, shapes, wrong)
        for bad in (dict(height=3.8), dict(facadeFloors=4), dict(built={'top':13.5}), dict(built=None)):
            with self.assertRaises(ValueError):
                check({key:{**sample, **bad}}, shapes, expected)

    def test_replay_outline(self):
        from unittest.mock import patch as mock
        import outlines, json
        from source_guard import outline
        key = '11140000000010'
        raw = [[198958.1,550191.7],[198958.1,550192.7],[198959.1,550192.7],
               [198959.1,550191.7],[198958.1,550191.7]]
        tile = raw[:2]+raw[3:]
        shapes = {key[:13]: [(raw, {})]}
        sample = {key:dict(ring=raw, tileRing=tile)}
        values = {key:[4,0,0,0,-1000,1000,-1000,1000,0]}
        with mock('outlines.Path.read_text',return_value=json.dumps(values)):
            outlines.verify(sample, shapes, {}, outline)
            with self.assertRaises(ValueError):
                outlines.verify(sample, shapes, {key:dict(ring=tile)}, outline)
            with self.assertRaises(ValueError):
                outlines.verify({key:dict(ring=tile,tileRing=tile)}, shapes, {}, outline)
        with mock('outlines.Path.read_text',return_value='{}'), self.assertRaises(ValueError):
            outlines.verify(sample, shapes, {}, outline)
        moved = list(raw)
        moved[2] = [198959.11,550192.7]
        self.assertEqual(outlines.patch(raw,moved), [0,2,1000,-1000])

    def test_structural_mismatch(self):
        photo = dict(feature='개구부',count=2)
        for mesh in (None, dict(feature='개구부',count=1), dict(feature='창문',count=2)):
            with self.assertRaises(ValueError):
                compare_feature('승차동', photo, mesh)
        with self.assertRaises(ValueError):
            compare_feature('빈 사진', dict(count=0), dict(count=0))


if __name__ == '__main__':
    unittest.main()
