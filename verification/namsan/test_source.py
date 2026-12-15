import unittest
from source_guard import compare_feature, resolve, diagnose
from diagnostics import summarize


class SourceTest(unittest.TestCase):
    def test_vworld_wins(self):
        self.assertEqual(resolve('극장', {'floors':4,'heightM':16}, [('',5,20,0)]), (4,16))

    def test_only_missing_attribute_falls_back(self):
        self.assertEqual(resolve('층수', {'heightM':16}, [('',5,20,0)]), (5,16))
        self.assertEqual(resolve('높이', {'floors':4}, [('',5,20,0)]), (4,20))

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
        self.assertEqual(report['flags'], ['proof_missing','mesh_unmeasured','height_missing'])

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

    def test_structural_mismatch(self):
        photo = dict(feature='개구부',count=2)
        for mesh in (None, dict(feature='개구부',count=1), dict(feature='창문',count=2)):
            with self.assertRaises(ValueError):
                compare_feature('승차동', photo, mesh)
        with self.assertRaises(ValueError):
            compare_feature('빈 사진', dict(count=0), dict(count=0))


if __name__ == '__main__':
    unittest.main()
