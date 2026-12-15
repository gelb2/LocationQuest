import unittest
from source_guard import compare_feature, resolve


class SourceTest(unittest.TestCase):
    def test_vworld_wins(self):
        self.assertEqual(resolve('극장', {'floors':4,'heightM':16}, [('',5,20,0)]), (4,16))

    def test_only_missing_attribute_falls_back(self):
        self.assertEqual(resolve('층수', {'heightM':16}, [('',5,20,0)]), (5,16))
        self.assertEqual(resolve('높이', {'floors':4}, [('',5,20,0)]), (4,20))

    def test_no_parcel_transfer_or_guessed_height(self):
        self.assertEqual(resolve('복수 도형', {'floors':3}, [('',5,20,0)], 2), (3,None))
        self.assertEqual(resolve('결측', {'floors':3}, [('',3,0,0)]), (3,None))

    def test_structural_mismatch(self):
        photo = dict(feature='개구부',count=2)
        for mesh in (None, dict(feature='개구부',count=1), dict(feature='창문',count=2)):
            with self.assertRaises(ValueError):
                compare_feature('승차동', photo, mesh)
        with self.assertRaises(ValueError):
            compare_feature('빈 사진', dict(count=0), dict(count=0))


if __name__ == '__main__':
    unittest.main()
