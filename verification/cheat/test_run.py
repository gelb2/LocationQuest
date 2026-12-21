"""치트 검증판이 일부 성공이나 화면 바꿔치기를 통과로 세지 않는지 확인한다."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from verification.cheat.run import (ALL_CASES, BROWSERS, CASES, FIRST, LAP_STEPS, PARK, ROOT,
                                    ROUTES, SHOTS, digest, evaluate, run_on_server, write)


def lap(name):
    route, order = ROUTES[name]
    following, next_order = ROUTES['loop' if route == 'long' else 'loop-long']
    evidence = []
    for i, step in enumerate(LAP_STEPS):
        path = [] if i == 0 else list(order)
        if i >= 2:
            path.append(FIRST)
        stops = []
        for j, key in enumerate(path):
            core = key in ROUTES['loop'][1]
            tier = 'CORE' if core else 'TRANSIT' if key == PARK else 'PASS_THROUGH'
            stops.append(dict(id=key, held=core, tier=tier, at=j+2, x=j*50, z=0))
        events = [] if not i else [dict(name='reboot', count=1), dict(name='loop', count=1)]
        if i >= 2:
            events.extend([dict(name='euljiro-ready'), dict(name='route-selected', token=2),
                           dict(name='route-printed', token=2)])
        actual = dict(plan=(route, None, following, following)[i],
                      stops=(list(order), [FIRST], next_order[1:], next_order[1:])[i],
                      round=('', '1회차 클리어', '2회차 진행 중', '2회차 진행 중')[i], destination='을지로3가',
                      count=int(i > 0), loops=int(i > 0), visits={k: path.count(k) for k in path},
                      scans=list(order) if i else [], chapters=list(range(1, (2, 9, 12, 12)[i])),
                      trail=dict(fault=None, frames=i * 20, stops=stops, events=events),
                      frame=i*20+1, clock=i*20+1, driven=i*350, x=i*350, z=0, early=False, lost=False, errors=[])
        evidence.append(dict(step=step, actual=actual))
    return dict(conditions=dict(route=route, seed=2, rate=32), evidence=evidence)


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
        self.all_routes = False
        for engine in BROWSERS:
            self.rows[engine] = [self.make_row(engine, name) for name in CASES]
            self.status[engine] = dict(status='passed', count=len(CASES))
        self.status['seoul'] = dict(status='passed', count=1)
        base = json.loads((ROOT / 'verification/map-frames-baseline.json').read_text())
        for mode in ('current', 'baseline'):
            write(self.out / f'frames-{mode}.json', dict(machine=base['machine'], compared=True, passed=True,
                  busyNotes=[], failures=[], matchSize=mode == 'baseline', measured={e: base[e] for e in BROWSERS},
                  samples={e: [base[e]] for e in BROWSERS}))

    def make_row(self, engine, name):
        captures = []
        for label in SHOTS[name]:
            file = self.out / f'{engine}-{name}-{label}.jpg'
            file.write_bytes(b'sample')
            captures.append(dict(label=label, file=file.name, sha256=digest(file)))
        row = dict(id=name, status='passed', errors=[], evidence=[1], captures=captures)
        if name in ROUTES:
            row.update(lap(name))
        return row

    def enable_routes(self):
        self.all_routes = True
        for engine in BROWSERS:
            self.rows[engine][-1:-1] = [self.make_row(engine, name) for name in ('loop-middle', 'loop-long')]
            self.status[engine]['count'] = len(ALL_CASES)

    def accepted(self, code=0, match=0):
        write(self.out / 'game.json', self.status)
        for engine, rows in self.rows.items():
            write(self.out / (engine + '.json'), {'engine': engine, 'results': rows})
        write(self.seoul / 'stream.json', {'results': [self.tile], 'expected': 1, 'errors': []})
        checks = evaluate(self.out, code, ['x'], match, all_routes=self.all_routes)
        return all(v['status'] == 'passed' for v in checks.values())

    def test_clean(self):
        self.assertTrue(self.accepted())

    def test_all_routes(self):
        self.enable_routes()
        self.assertTrue(self.accepted())
        self.rows['webkit'].pop(ALL_CASES.index('loop-long'))
        self.status['webkit']['count'] -= 1
        self.assertFalse(self.accepted())

    @patch('verification.cheat.run.invoke', return_value=1)
    def test_engine_options(self, invoke):
        for enabled in (False, True):
            invoke.reset_mock()
            write(self.out / 'plan.json', dict(allRoutes=enabled, allSeoul=False, cases=ALL_CASES if enabled else CASES))
            run_on_server('http://127.0.0.1:4321', self.out)
            self.assertEqual(invoke.call_count, 3)
            for engine, call in zip(BROWSERS, invoke.call_args_list):
                self.assertIn(engine, call.args[0])
                self.assertEqual('--all-routes' in call.args[0], enabled)
                if enabled:
                    self.assertGreater(call.kwargs['timeout'], 55 * 60)
            self.assertNotIn('--all-routes', invoke.call_args_list[-1].args[0])

    def test_wrong_route(self):
        self.enable_routes()
        self.rows['chrome'][ALL_CASES.index('loop-middle')].update(lap('loop'))
        self.assertFalse(self.accepted())

    def test_invalid_lap(self):
        self.enable_routes()
        row = self.rows['webkit'][ALL_CASES.index('loop-long')]
        for name, change in (
            ('스캔 누락', lambda s: s[1]['scans'].pop()),
            ('경유지 누락', lambda s: s[1]['trail']['stops'].pop(4)),
            ('필수 정차 누락', lambda s: s[1]['trail']['stops'][0].update(held=False)),
            ('경유지 정차', lambda s: s[1]['trail']['stops'][1].update(held=True)),
            ('엔딩 누락', lambda s: s[1]['chapters'].pop()),
            ('2회차 기록 누락', lambda s: s[2]['chapters'].pop()),
            ('을지로 방문 누락', lambda s: s[2]['visits'].update({FIRST: 1})),
            ('복귀 직후 경로 인쇄 누락', lambda s: s[2]['trail']['events'].pop()),
            ('경로 인쇄 번호 오류', lambda s: s[2]['trail']['events'][-1].update(token=1)),
            ('이동 거리 미달', lambda s: s[3].update(x=s[2]['x']+299)),
            ('프레임 정지', lambda s: s[3].update(frame=s[2]['frame'])),
            ('주행 중간 오류', lambda s: s[2]['trail'].update(fault={'reason': 'exception'})),
        ):
            with self.subTest(name=name):
                row.update(lap(row['id']))
                change([item['actual'] for item in row['evidence']])
                self.assertFalse(self.accepted())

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
