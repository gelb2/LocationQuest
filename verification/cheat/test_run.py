"""치트 검증판이 일부 성공이나 화면 바꿔치기를 통과로 세지 않는지 확인한다."""
import json
import tempfile
import unittest
from pathlib import Path
from verification.cheat.run import BROWSERS, CASES, ROOT, SHOTS, digest, evaluate, run_on_server, write


class Gate(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)
        self.seoul = self.out / 'seoul'
        self.seoul.mkdir()
        image = self.seoul / 'x.jpg'
        image.write_bytes(b'sample')
        self.tile = dict(key='x', buildings=3, facade=3, kept=0, uncovered=0, plan={'carriageway': 1}, surfaces=1, drawn={'wall': 1},
                         losses=0, failures=[], sha256=digest(image))
        self.rows = {}
        self.status = {}
        for engine in BROWSERS:
            rows = self.rows[engine] = []
            for name in CASES:
                captures = []
                for label in SHOTS[name]:
                    file = self.out / f'{engine}-{name}-{label}.jpg'
                    file.write_bytes(b'sample')
                    captures.append(dict(label=label, file=file.name, sha256=digest(file)))
                rows.append(dict(id=name, status='passed', errors=[], evidence=[1], captures=captures))
            self.status[engine] = dict(status='passed', count=len(CASES))
        self.status['seoul'] = dict(status='passed', count=1)
        base = json.loads((ROOT / 'verification/map-frames-baseline.json').read_text())
        for mode in ('current', 'baseline'):
            write(self.out / f'frames-{mode}.json', dict(machine=base['machine'], compared=True, passed=True,
                  busyNotes=[], failures=[], matchSize=mode == 'baseline', measured={e: base[e] for e in BROWSERS},
                  samples={e: [base[e]] for e in BROWSERS}))

    def accepted(self, code=0, match=0):
        write(self.out / 'game.json', self.status)
        for engine, rows in self.rows.items():
            write(self.out / (engine + '.json'), {'engine': engine, 'results': rows})
        write(self.seoul / 'stream.json', {'results': [self.tile], 'expected': 1, 'errors': []})
        return all(v['status'] == 'passed' for v in evaluate(self.out, code, ['x'], match).values())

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
        (self.out / 'webkit-lab-units.jpg').write_bytes(b'other')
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

    def test_partial_wall(self):
        self.tile.update(uncovered=1, kept=1, facade=2)
        self.assertFalse(self.accepted())

    def test_missing_scene(self):
        self.rows['chrome'][2]['captures'].pop()
        self.assertFalse(self.accepted())

    def test_missing_frame_run(self):
        (self.out / 'frames-current.json').unlink()
        self.assertFalse(self.accepted())

    def test_window_size(self):
        f = self.out / 'frames-baseline.json'
        data = json.loads(f.read_text())
        data['samples']['webkit'][0]['above']['size'] = '1×1'
        write(f, data)
        self.assertFalse(self.accepted())

    def test_slow_and_cancelled(self):
        for match in (None, 75, 1):
            self.assertFalse(self.accepted(match=match))

    def test_url(self):
        with self.assertRaises(ValueError):
            run_on_server('https://example.org', self.out)
