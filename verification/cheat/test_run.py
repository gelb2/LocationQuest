"""치트 검증판이 일부 성공이나 화면 바꿔치기를 통과로 세지 않는지 확인한다."""
import tempfile
import unittest
from pathlib import Path
from verification.cheat.run import BROWSERS, CASES, digest, evaluate, run_on_server, write


class Gate(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)
        self.seoul = self.out / 'seoul'
        self.seoul.mkdir()
        image = self.seoul / 'x.jpg'
        image.write_bytes(b'sample')
        self.tile = dict(key='x', buildings=3, facade=3, plan={'carriageway': 1}, surfaces=1, drawn={'wall': 1},
                         losses=0, failures=[], sha256=digest(image))
        self.rows = {}
        self.status = {}
        for engine in BROWSERS:
            rows = self.rows[engine] = []
            for name in CASES:
                file = self.out / (engine + '-' + name + '-shot.jpg')
                file.write_bytes(b'sample')
                rows.append(dict(id=name, status='passed', errors=[], evidence=[1],
                                 captures=[dict(file=file.name, sha256=digest(file))]))
            self.status[engine] = dict(status='passed', count=len(CASES))
        self.status['seoul'] = dict(status='passed', count=1)

    def accepted(self, code=0):
        write(self.out / 'game.json', self.status)
        for engine, rows in self.rows.items():
            write(self.out / (engine + '.json'), {'engine': engine, 'results': rows})
        write(self.seoul / 'stream.json', {'results': [self.tile], 'expected': 1, 'errors': []})
        return all(v['status'] == 'passed' for v in evaluate(self.out, code, ['x']).values())

    def test_clean(self):
        self.assertTrue(self.accepted())

    def test_return_code(self):
        for code in (1, 75, None):
            self.assertFalse(self.accepted(code))

    def test_missing(self):
        self.rows['chrome'].pop()
        self.assertFalse(self.accepted())

    def test_duplicated(self):
        self.rows['webkit'][0] = self.rows['webkit'][1]
        self.assertFalse(self.accepted())

    def test_after_exception(self):
        self.status['seoul']['status'] = 'running'
        self.assertFalse(self.accepted())

    def test_hidden_error(self):
        self.rows['chrome'][1]['errors'].append('WebGL')
        self.assertFalse(self.accepted())

    def test_changed_photo(self):
        (self.out / 'webkit-lab-shot.jpg').write_bytes(b'other')
        self.assertFalse(self.accepted())

    def test_tile_photo(self):
        (self.seoul / 'x.jpg').unlink()
        self.assertFalse(self.accepted())

    def test_missing_road(self):
        self.tile['plan']['carriageway'] = 0
        self.assertFalse(self.accepted())

    def test_missing_walls(self):
        self.tile['drawn']['wall'] = 0
        self.assertFalse(self.accepted())

    def test_url(self):
        with self.assertRaises(ValueError):
            run_on_server('https://example.org', self.out)
