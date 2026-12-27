"""치트 검증판이 일부 성공이나 화면 바꿔치기를 통과로 세지 않는지 확인한다."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from verification.cheat.route_memory import memory_section
from verification.cheat.run import (ALL_CASES, arsenal_items, BROWSERS, CASES, EFFECTS, FIRST, HELD, HOME_SHOTS, LAP_STEPS, PARK, ROOT,
                                    ROUTES, SHOTS, digest, evaluate, local_event_book, report, run_on_server, write)


def lap(name):
    route, order = ROUTES[name]
    following, next_order = ROUTES['loop' if route == 'long' else 'loop-long']
    duration = dict(zip(HELD, [90, 84, 120]))  # 한 틱은 0.05초다.
    clear = len(order) * 10

    def point(clock, frame, x):
        return dict(clock=clock, tick=round(clock*20) + 2, frame=frame, frames=frame-1,
                    driven=700+x, x=x, z=0, stops=next_order[1:])

    evidence = []
    for i, step in enumerate(LAP_STEPS):
        path = [] if i == 0 else list(order)
        if i >= 2:
            path.append(FIRST)
        stops = []
        for j, key in enumerate(path):
            core = key in HELD
            tier = 'CORE' if core else 'TRANSIT' if key == PARK else 'PASS_THROUGH'
            tick = 92 if j == 0 else (j + 1) * 200 + 2
            x = 0 if key == FIRST else j * 50
            stop = dict(id=key, held=core, tier=tier, tick=tick, at=(tick - 2) / 20, x=x, z=0)
            if core:
                stop['hold'] = [[k, (k - 2) / 20, x, 0, 0] for k in range(tick - duration[key], tick + 1)]
            stops.append(stop)
        events = [] if not i else [dict(name='reboot', count=1, at=clear + 1), dict(name='loop', count=1, at=clear + 1.5)]
        if i >= 2:
            events.extend([dict(name='euljiro-ready', at=clear + 8), dict(name='route-selected', token=2, at=clear + 10.1),
                           dict(name='route-printed', token=2, at=clear + 10.5)])
        clock = (.05, clear + 2, clear + 12, clear + 72)[i]
        actual = dict(plan=(route, None, following, following)[i],
                      stops=(list(order), [FIRST], next_order[1:], next_order[1:])[i],
                      round=('', '1회차 클리어', '2회차 진행 중', '2회차 진행 중')[i], destination='을지로3가',
                      count=int(i > 0), loops=int(i > 0), visits={k: path.count(k) for k in path},
                      scans=list(order) if i else [], chapters=list(range(1, (2, 9, 12, 12)[i])),
                      trail=dict(fault=None, frames=i * 20, stops=stops, events=events),
                      frame=i*20+1, clock=clock, tick=int(clock*20) + 2, driven=(0, 350, 705, 1060)[i],
                      x=(0, 350, 5, 360)[i], z=0,
                      early=False, lost=False, errors=[])
        actual['trail']['launch'] = dict(warm=1, tick=2, clock=0, x=0, z=0, origin=dict(id=FIRST, at=[-10, 20]),
                                         target=[0, 0], grid=[10, -20], maxFwd=8.4, plan=route, stops=order[1:])
        if i >= 2:
            actual['trail']['departure'] = point(clear+10.5, 40, 0)
        if i == 3:
            actual['trail'].update(at300=point(clear+55.5, 48, 300), at350=point(clear+65.5, 55, 350))
            actual.update(frames=60, afterCapture=point(clear+66.5, 58, 351))
        evidence.append(dict(step=step, actual=actual))
    return dict(conditions=dict(route=route, seed=2, rate=32), evidence=evidence)


class Gate(unittest.TestCase):
    def test_event_book_only_fills_a_missing_fixture(self):
        local_event_book(self.out)
        path = self.out / 'public/seoul-events/map.json'
        self.assertEqual(json.loads(path.read_text()), dict(events=[], places=[]))
        path.write_text('{"events":[{"id":"today"}],"places":[]}')
        local_event_book(self.out)
        self.assertEqual(json.loads(path.read_text())['events'], [dict(id='today')])

    def test_recorded_peak_and_interrupted_route_in_final_report(self):
        write(self.out / 'chrome.json', dict(results=[dict(id='loop', title='짧은 길', status='running',
              conditions={}, captures=[], errors=[], evidence=[], memoryFile='../other.ndjson')]))
        (self.out / 'chrome-loop-memory.ndjson').write_text(
            json.dumps(dict(ms=900, pids=[dict(role='gpu', footprintBytes=3 * 2**30)])))
        checks = {key: dict(status='failed') for key in ('chrome', 'webkit', 'home-chrome', 'home-webkit',
                                                        'frames-current', 'frames-baseline', 'seoul')}
        report(self.out, dict(passed=False, revision='test', audible=True, checks=checks))
        text = (self.out / 'index.html').read_text()
        self.assertIn('중단 · 미통과', text)
        self.assertIn('0.9초에 최대 3,072MiB', text)
        self.assertNotIn('other.ndjson', text)

    def test_road_observation_is_independent_of_memory_and_checks_tile_names(self):
        path = self.out / 'chrome-loop-long-memory.ndjson'
        def point(at, ahead):
            road = dict(clock=at, since=1010, here=dict(id='-8_2'), ahead=dict(id=ahead, ready=False),
                        tiles=['-16_8', '-8_2'], kept=['-16_8'])
            return json.dumps(dict(ms=at*1000, game=dict(road=road), pids=None)) + '\n'
        path.write_text(point(1030, '-8_3') + point(1150, '-8_3') + point(1270, '<script>'))
        txt = memory_section(path)
        self.assertIn('측정하지 못했습니다', txt)
        self.assertIn('1010.0초부터 1150.0초', txt)
        self.assertIn('조각 -8_3', txt)
        self.assertIn('2칸 중 1칸', txt)
        self.assertNotIn('1030.0초', txt)
        self.assertNotIn('<script>', txt)

    def test_last_surface_counts_include_unobserved_frames_without_gpu_samples(self):
        path = self.out / 'chrome-loop-middle-memory.ndjson'

        def row(ms, checked):
            under = dict(checked=checked, missing=2, unknown=3,
                         longest=dict(id='-12_-1', metres=99450, ms=17, frames=2))
            near = dict(checked=0, missing=0, unknown=checked+3)
            return json.dumps(dict(ms=ms, game=dict(surface=dict(under=under, near=near)), pids=None)) + '\n'

        path.write_text(row(100, 10) + row(8000, 2000))
        note = memory_section(path)
        self.assertIn('전차 아래 · 측정 2,000장 중 표시 지연 2장 · 미측정 3장', note)
        self.assertIn('99,450m 지점부터 조각 -12_-1에서 2장 (17ms)', note)
        self.assertIn('시야 안 320m · 미측정 2,003장', note)
        self.assertNotIn('표시 지연 0장', note)
        self.assertIn('측정하지 못했습니다', note)
        path.write_text(row(100, 10).replace('-12_-1', '<script>'))
        self.assertNotIn('<script>', memory_section(path))
        path.write_text(row(100, 1))
        self.assertNotIn('전차 아래', memory_section(path))

    def test_route_memory_preserves_gaps_and_last_known_game_time(self):
        path = self.out / 'chrome-loop-memory.ndjson'
        self.assertIn('측정하지 못했습니다', memory_section(path))
        sample = dict(ms=0, pids=[dict(role='gpu', footprintBytes=2**20)])
        peak = dict(ms=4000, game=dict(ms=1000, driven=12345),
                    pids=[dict(role='gpu', footprintBytes=7 * 2**30), dict(role='gpu', footprintBytes=2**30),
                          dict(role='web', footprintBytes=12 * 2**30)])
        data = [sample, peak, dict(ms=8000, pids=None), dict(sample, ms=12000), dict(sample, ms=24000)]
        path.write_text(''.join(json.dumps(row) + '\n' for row in data) + '{"ms":')
        graph = memory_section(path)
        self.assertIn('4.0초에 최대 7,168MiB', graph)
        self.assertIn('1.0초에 주행 거리 12.35km', graph)
        self.assertIn('표본 4/6개', graph)
        self.assertIn('웹 페이지 프로세스의 물리 메모리 · 4.0초에 최대 12,288MiB', graph)
        self.assertEqual(graph.count('<circle'), 4)
        self.assertEqual(graph.count('<rect'), 1)
        self.assertEqual(graph.count('stroke-width="2"'), 1)

    def test_page_and_gpu_memory_have_the_same_scale_and_separate_processes(self):
        path = self.out / 'webkit-loop-long-memory.ndjson'
        def row(ms, pid, mib):
            return json.dumps(dict(ms=ms, pids=[
                dict(role='web', pid=pid, footprintBytes=mib * 2**20), dict(role='web', pid=10, footprintBytes=12),
                dict(role='gpu', pid=9, footprintBytes=3 * 2**30),
                dict(role='browser', pid=2, footprintBytes=20 * 2**30)])) + '\n'
        path.write_text(row(1000, 3, 5000) + row(5000, 3, 16000) + row(9000, 4, 3072))
        graph = memory_section(path)
        self.assertIn('5.0초에 최대 16,000MiB', graph)
        self.assertIn('1.0초에 최대 3,072MiB', graph)
        self.assertIn('프로세스 3', graph)
        self.assertIn('프로세스 4', graph)
        self.assertEqual(graph.count('stroke-width="2"'), 3)
        self.assertNotIn('20,480MiB', graph)
        self.assertIn('cy="98.9"', graph)
        self.assertIn('y="95.9"', graph)

    def test_display_page_memory_even_without_gpu_and_do_not_display_untrusted_identifiers(self):
        path = self.out / 'webkit-loop-memory.ndjson'
        path.write_text(json.dumps(dict(ms=2500, pids=[dict(role='web', pid='<img>', footprintBytes=512 * 2**20)])))
        graph = memory_section(path)
        self.assertNotIn('<img>', graph)
        self.assertIn('웹 페이지 프로세스의 물리 메모리 · 2.5초에 최대 512MiB', graph)
        self.assertIn('GPU 프로세스의 메모리를 측정하지 못했습니다', graph)
        self.assertNotIn('최대 0MiB', graph)

    def test_route_memory_does_not_follow_links_or_take_rss_for_footprint(self):
        path = self.out / 'webkit-loop-memory.ndjson'
        path.write_text(json.dumps(dict(ms=0, pids=[dict(role='gpu', rssKiB=6e6, footprintBytes='<img>')])))
        self.assertNotIn('<svg', memory_section(path))
        other = self.out / 'chrome-loop-memory.ndjson'
        other.symlink_to(path)
        path.write_text(json.dumps(dict(ms=0, pids=[dict(role='gpu', footprintBytes=2**20)])))
        self.assertNotIn('<svg', memory_section(other))

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)
        self.seoul = self.out / 'seoul'
        self.seoul.mkdir()
        image = self.seoul / 'x.jpg'
        image.write_bytes(b'sample')
        self.tile = dict(key='x', buildings=3, facade=3, kept=0, uncovered=0, plan={'carriageway': 1, 'pavement': 3}, surfaces=1, drawn={'wall': 1},
                         roads=2, motorLines=0, walkLines=1,
                         losses=0, failures=[], sha256=digest(image),
                         aim=dict(frameKey='x', distance=0, center='청파동', dongs=['청파동', '중림동']))
        self.rows = {}
        self.status = {}
        home = self.out / 'home'
        home.mkdir()
        self.all_routes = False
        for engine in BROWSERS:
            captures = []
            for label in HOME_SHOTS:
                image = home / f'{engine}-{label}.jpg'
                image.write_bytes((engine + label).encode())
                captures.append(dict(file=image.name, sha256=digest(image)))
            ready = [dict(error=False, inert=0, canvas=1, rest=False, poster='hidden', work=['tiles', 'models', 'effects'],
                          loaded=[[50, 50], [32, 32], [EFFECTS, EFFECTS]],
                          previews=[.75, 1.5, 2.5],
                          marks={'서울 진입 준비 완료': 3, '서울 비행 화면 제출': 2.75, '작전 화면 첫 그림': 1,
                                 '서울 비행 첫 장면': 4, '첫 화면 준비 완료': 5}) for _ in range(2)]
            ready[1].update(rest=True, poster='visible', sameCanvas=True)
            ready[1]['marks']['첫 화면 메뉴'] = 12
            write(home / (engine + '-home.json'), dict(
                engine=engine, chromeMuted=True, passed=True, faults=False, errors=[], ready=ready, after=[], afterTiming=[],
                loader=dict(ms=72, full=True, choicesHidden=True, pointer=[dict(covered=True)] * 2),
                operation=dict(reused=True, painted=1), backAt=11, captures=captures))
            self.status['home-' + engine] = dict(status='passed', count=len(HOME_SHOTS))
            self.rows[engine] = [self.make_row(engine, name) for name in CASES]
            self.status[engine] = dict(status='passed', count=len(CASES))
        self.status['seoul'] = dict(status='passed', count=1)
        wanted, unbuilt = arsenal_items()
        self.arsenal = {engine: dict(complete=True, outside=[], rows=[
            dict(id=name, verdict='미구현' if name in unbuilt else '통과', steps={} if name in unbuilt else {'fire': True}, errors=[],
                 frame=dict(frames=9), calls=dict(most=9)) for name in wanted]) for engine in BROWSERS}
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
        if name in ('gwangju', 'argos'):
            row['evidence'] = [dict(step='전투 효과음 출력', actual=dict(state='running', seconds=2, rate=48000,
                                                               samples=50, nonSilent=48, peak=.4, rms=.07))]
        if name == 'journal-touch':
            row['evidence'] = [
                dict(step=label + '-live', actual=dict(width=w, height=h, phone=True, clipped=False,
                                                       ink=[], text='뉴스', radio={'chars': 2}, log={'chars': 4}))
                for label, w, h in [('portrait', 360, 780), ('landscape', 844, 390)]]
            row['evidence'].extend(dict(step=label, actual=dict(width=60, height=44, overlap=[]))
                                   for label in ('portrait', 'landscape'))
        if name == 'rails':
            row['evidence'] = [dict(step=step, actual=actual) for step, actual in (
                ('고가역 밑으로 지나가기', dict(metres=39, under=20, high=.4, pushed=0)),
                ('고가 선로 위로 달리기', dict(metres=16, low=7)), ('무전의 시작음과 끝음', dict(open=1, close=1)))]
        if name == 'return':
            gone = dict(battle=False, address=False, clock=9, queue=0)
            row['evidence'] = [dict(step=step, actual=actual) for step, actual in (
                ('첫 투입', dict(clock=9, shots=4)), ('전투에서 나옴', gone), ('뒤로 가기', dict(gone)),
                ('다시 투입', dict(same=True, clock=18, shots=9, lift=0, errors=[])),
                ('다시 투입한 전투의 효과음', dict(nonSilent=9, peak=.2)))]
        if name == 'deploy':
            row['evidence'] = [dict(step='탐색이 열림', actual=dict(touch=True, shaders=[])),
                               dict(step='탐색에서 투입', actual=dict(reloaded=False, curtains=[], shaders=[], clock=1.2))]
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
            write(self.out / (engine + '.json'), {'engine': engine, 'chromeMuted': True, 'results': rows})
        write(self.seoul / 'stream.json', {'chromeMuted': True, 'results': [self.tile], 'expected': 1, 'errors': []})
        for engine, found in self.arsenal.items():
            folder = self.out / 'arsenal' / engine
            folder.mkdir(parents=True, exist_ok=True)
            write(folder / 'result.json', found)
        checks = evaluate(self.out, code, ['x'], match, all_routes=self.all_routes)
        return all(v['status'] == 'passed' for v in checks.values())

    def test_clean(self):
        self.assertTrue(self.accepted())

    def test_phone_needs_live_and_reopened_views_in_both_orientations(self):
        row = next(r for r in self.rows['webkit'] if r['id'] == 'journal-touch')
        self.assertEqual([s['label'] for s in row['captures']],
                         ['portrait-live', 'landscape-live', 'portrait', 'landscape'])
        self.assertTrue(self.accepted())
        for key in ('evidence', 'captures'):
            for i in range(4):
                removed = row[key].pop(i)
                self.assertFalse(self.accepted())
                row[key].insert(i, removed)
        row['evidence'][0]['actual']['clipped'] = True
        self.assertFalse(self.accepted())
        row['evidence'][0]['actual']['clipped'] = False
        row['evidence'][-1]['actual']['overlap'] = ['battle-log']
        self.assertFalse(self.accepted())

    def test_chrome_sound_evidence(self):
        self.assertTrue(self.accepted())
        paths = {'chrome': self.out / 'chrome.json', 'home-chrome': self.out / 'home/chrome-home.json',
                 'seoul': self.seoul / 'stream.json'}
        for key, path in paths.items():
            data = json.loads(path.read_text())
            del data['chromeMuted']
            write(path, data)
            self.assertEqual(evaluate(self.out, 0, ['x'], 0)[key]['status'], 'failed')
            data['chromeMuted'] = False
            write(path, data)
            self.assertEqual(evaluate(self.out, 0, ['x'], 0)[key]['status'], 'failed')
        actual = evaluate(self.out, 0, ['x'], 0, audible=True)
        self.assertTrue(all(result['status'] == 'passed' for result in actual.values()))

    def test_home_needs_its_own_readiness_and_pictures(self):
        path = self.out / 'home/chrome-home.json'
        for fail in ('late', 'opened', 'rebuilt', 'tiles', 'models', 'effects', 'shot', 'missing', 'duplicate', 'stale', 'early',
                     'absent-map', 'empty-map', 'wrong-name', 'old-menu', 'new-canvas', 'no-poster', 'not-resting'):
            raw = path.read_text()
            data = json.loads(raw)
            if fail == 'late':
                data['afterTiming'].append({'path': 'operation.js', 'at': 6})
            if fail == 'opened':
                data['loader']['pointer'][0]['covered'] = False
            if fail == 'rebuilt':
                data['ready'][1]['marks']['서울 비행 첫 장면'] = 4.5
            if fail == 'old-menu':
                data['ready'][1]['marks']['첫 화면 메뉴'] = 10
            if fail == 'new-canvas':
                data['ready'][1]['sameCanvas'] = False
            if fail == 'no-poster':
                data['ready'][1]['poster'] = 'hidden'
            if fail == 'not-resting':
                data['ready'][1]['rest'] = False
            if fail == 'missing':
                del data['ready'][1]['previews']
            if fail == 'duplicate':
                data['ready'][0]['previews'][1] = data['ready'][0]['previews'][0]
            if fail == 'stale':
                data['ready'][1]['previews'][0] = .5
            if fail == 'early':
                data['ready'][1]['marks']['서울 비행 화면 제출'] = 12
            if fail in ('tiles', 'models', 'effects'):
                first = data['ready'][0]
                first['loaded'][first['work'].index(fail)][0] -= 1
            if fail == 'absent-map':
                data['ready'][1]['loaded'].pop(0)
            if fail == 'empty-map':
                data['ready'][1]['loaded'][0] = [0, 0]
            if fail == 'wrong-name':
                data['ready'][1]['work'][0] = 'models'
            if fail == 'shot':
                data['captures'].pop()
            write(path, data)
            self.assertFalse(self.accepted(), fail)
            path.write_text(raw)
        (self.out / 'home/webkit-메뉴.jpg').write_bytes(b'changed')
        self.assertFalse(self.accepted())

    def test_silent_battle_fails(self):
        signal = self.rows['chrome'][CASES.index('argos')]['evidence'][0]['actual']
        signal.update(peak=0, rms=0, nonSilent=0)
        self.assertFalse(self.accepted())

    def test_all_courses_match_visits(self):
        plans = json.loads((ROOT / 'src/shared/argos-course/defaults.json').read_text())['plans']
        self.assertEqual(plans, dict(ROUTES.values()))

    def test_long_route_matches_game(self):
        order = json.loads((ROOT / 'game-map/src/battle/argos-long.json').read_text())
        self.assertEqual(ROUTES['loop-long'][1], order)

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
            write(self.out / 'plan.json', dict(allRoutes=enabled, allSeoul=False, audible=enabled, cases=ALL_CASES if enabled else CASES))
            run_on_server('http://127.0.0.1:4321', self.out)
            self.assertEqual(invoke.call_count, 5)
            for call in invoke.call_args_list:
                self.assertEqual(call.args[0].count('--audible'), int(enabled), call.args[0])
            for engine, call in zip(BROWSERS, invoke.call_args_list[2:4]):
                self.assertIn('verification/check-home-ready.mjs', call.args[0])
                self.assertIn(engine, call.args[0])
            for engine, call in zip(BROWSERS, invoke.call_args_list):
                self.assertIn(engine, call.args[0])
                self.assertEqual('--all-routes' in call.args[0], enabled)
                self.assertEqual('--audible' in call.args[0], enabled)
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
            ('클리어 당시 재기동 누락', lambda s: s[1]['trail']['events'].clear()),
            ('재주행 후 복귀 스캔 누락', lambda s: s[3]['trail']['stops'].pop()),
            ('이동 거리 미달', lambda s: s[3].update(x=s[2]['x']+299)),
            ('프레임 정지', lambda s: s[3].update(frame=s[2]['frame'])),
            ('주행 중간 오류', lambda s: s[2]['trail'].update(fault={'reason': 'exception'})),
        ):
            with self.subTest(name=name):
                row.update(lap(row['id']))
                change([item['actual'] for item in row['evidence']])
                self.assertFalse(self.accepted())

    def test_lap_requires_continuous_stops(self):
        from verification.cheat.run import lap_evidence
        for key in ROUTES:
            lap_evidence(dict(id=key, **lap(key)))
        for name, change in (
            ('정차 증거 누락', lambda p: p[0].pop('hold')),
            ('첫 정차 부족', lambda p: p[0]['hold'].pop(0)),
            ('홍대 정차 부족', lambda p: p[1]['hold'].pop(0)),
            ('신림동 정차 부족', lambda p: p[3]['hold'].pop(0)),
            ('복귀 정차 부족', lambda p: p[4]['hold'].pop(0)),
            ('정차 중 틱 누락', lambda p: p[0]['hold'].pop(12)),
            ('정차 중 시각 건너뜀', lambda p: p[0]['hold'][12].__setitem__(1, .62)),
            ('정차 중 순간 이동 뒤 복귀', lambda p: p[0]['hold'][12].__setitem__(2, 1)),
            ('정차 중 속도 초과', lambda p: p[0]['hold'][12].__setitem__(4, .35)),
            ('시간을 채우기 전 스캔', lambda p: p[3].update(at=p[3]['at'] - .01)),
            ('스캔 위치 불일치', lambda p: p[4].update(x=10)),
            ('시간을 채운 틱 이후에도 스캔 지연', lambda p: p[3]['hold'].insert(0, [681, 33.95, 150, 0, 0])),
            ('복귀 때 출발지 정차 재사용', lambda p: p[4].update(hold=p[0]['hold'])),
        ):
            with self.subTest(name=name):
                row = dict(id='loop', **lap('loop'))
                samples = [item['actual'] for item in row['evidence']]
                stops = samples[2]['trail']['stops']
                change(stops)
                samples[1]['trail']['stops'] = stops[:-1]
                samples[3]['trail']['stops'] = stops[:]
                with self.assertRaises((ValueError, KeyError)):
                    lap_evidence(row)

    def test_lap_event_clocks(self):
        from verification.cheat.run import lap_evidence
        for name, index, at in (('신림동 스캔 전 재기동', 0, 39), ('재기동 전 회차 확정', 1, 40.5),
                                ('을지로 정차 완료 전 길 선택', 3, 49), ('길 선택 전 출력 완료', 4, 50)):
            with self.subTest(name=name):
                row = dict(id='loop', **lap('loop'))
                for step in row['evidence'][1:]:
                    events = step['actual']['trail']['events']
                    if index < len(events):
                        events[index]['at'] = at
                with self.assertRaises(ValueError):
                    lap_evidence(row)

    def test_lap_real_drive(self):
        from verification.cheat.run import lap_evidence
        for name, change in (
            ('출발 위치 불일치', lambda s: s[0].update(x=1000, z=-1000)),
            ('지정 출발점과 다름', lambda s: s[0]['trail']['launch']['origin'].update(at=[-100, 20])),
            ('첫 주행 틱 누락', lambda s: s[0]['trail']['launch'].update(tick=3)),
            ('한 틱에 350m 도약', lambda s: s[3].update(tick=s[2]['tick']+1, clock=s[2]['clock']+.05, driven=705.01)),
            ('실제 주행 거리 부족', lambda s: s[3]['trail']['at300'].update(driven=710)),
            ('최고 속도보다 빠른 이동', lambda s: s[3]['trail']['at300'].update(clock=s[2]['clock']+10)),
            ('300m 기록 누락', lambda s: s[3]['trail'].pop('at300')),
            ('350m 미달', lambda s: s[3]['trail']['at350'].update(x=349)),
            ('2회차 경유지 일괄 누락', lambda s: s[3].update(stops=['sillim_dong'])),
            ('2회차 도중 경유지 건너뜀', lambda s: s[3]['trail']['at300']['stops'].pop(0)),
            ('촬영 후 완전 정지', lambda s: s[3].update(**s[3]['afterCapture'])),
            ('촬영 후 위치 정지', lambda s: s[3].update(x=s[3]['afterCapture']['x'])),
            ('촬영 후 화면 정지', lambda s: s[3].update(frame=s[3]['afterCapture']['frame'])),
        ):
            with self.subTest(name=name):
                row = dict(id='loop', **lap('loop'))
                change([item['actual'] for item in row['evidence']])
                with self.assertRaises((ValueError, KeyError)):
                    lap_evidence(row)

    def test_lap_capture_at_350(self):
        from verification.cheat.run import lap_evidence
        for name in ROUTES:
            with self.subTest(route=name):
                row = dict(id=name, **lap(name))
                moved = row['evidence'][-1]['actual']
                moved['afterCapture'] = dict(moved['trail']['at350'])
                lap_evidence(row)
                moved.update(**moved['afterCapture'])
                moved['trail']['frames'] = moved['frames']
                with self.assertRaises(ValueError):
                    lap_evidence(row)

    def test_arsenal_reads_the_games_own_lists(self):
        wanted, unbuilt = arsenal_items()
        self.assertEqual(len(wanted), len(set(wanted)))
        self.assertTrue({'main', 'pod', 'cruiseSalvo', 'rodsFromGod', 'heaviest'} <= set(wanted))
        self.assertNotIn('rodsFromGod', unbuilt)
        self.assertNotIn('cruiseSalvo', unbuilt)

    def test_arsenal_rejects_partial_or_false_passes(self):
        def first(found):
            return found['rows'][0]
        for spoil in (lambda f: f['rows'].pop(), lambda f: f['rows'].append(first(f)),
                      lambda f: first(f).update(steps={'fire': True, 'hit': False}), lambda f: first(f).update(steps={}), lambda f: first(f).update(steps={'fire': True, 'sound': None}),
                      lambda f: first(f).update(verdict='미검사'), lambda f: first(f).update(verdict='미구현'),
                      lambda f: first(f).update(errors=['WebGL']), lambda f: first(f).update(frame=dict(frames=0)),
                      lambda f: f.update(problem='제한 시간 초과'), lambda f: f.update(stopped='멈춤'), lambda f: f.update(outside=['404'])):
            kept = json.dumps(self.arsenal)
            spoil(self.arsenal['webkit'])
            self.assertFalse(self.accepted())
            self.arsenal = json.loads(kept)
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

    def test_no_surface_still_needs_road_lines(self):
        self.tile.update(surfaces=0, motorLines=1)
        self.tile['plan']['carriageway'] = 0
        self.assertFalse(self.accepted())
        self.tile.update(motorLines=0)
        self.assertTrue(self.accepted())
        self.tile['plan']['pavement'] = 0
        self.assertFalse(self.accepted())
        self.tile['plan']['carriageway'] = 1
        self.assertFalse(self.accepted())

    def test_missing_road_line_counts(self):
        self.tile.pop('motorLines')
        self.assertFalse(self.accepted())

    def test_missing_walls(self):
        self.tile['drawn']['wall'] = 0
        self.assertFalse(self.accepted())

    def test_partial_wall(self):
        self.tile.update(uncovered=1, kept=1, facade=2)
        self.assertFalse(self.accepted())

    def test_missing_camera_or_different_direction_rejects_tile(self):
        for aim in [None, dict(self.tile['aim'], frameKey='wrong'), dict(self.tile['aim'], distance=3)]:
            self.tile['aim'] = aim
            self.assertFalse(self.accepted())

    def test_field_scenes_need_every_step_and_a_battle_that_stays_closed(self):
        self.assertTrue(self.accepted())
        for name, step, change in (
                ('rails', '고가역 밑으로 지나가기', dict(high=8)), ('rails', '고가 선로 위로 달리기', dict(low=0)),
                ('rails', '무전의 시작음과 끝음', dict(close=0)),
                ('return', '뒤로 가기', dict(battle=True)), ('return', '뒤로 가기', dict(clock=12)),
                ('return', '다시 투입', dict(shots=4)), ('return', '전투에서 나옴', dict(queue=2)),
                ('deploy', '탐색이 열림', dict(touch=False)), ('deploy', '탐색에서 투입', dict(reloaded=True)),
                ('deploy', '탐색에서 투입', dict(curtains=['전투 준비'])), ('deploy', '탐색에서 투입', dict(shaders=['Shader Error']))):
            row = next(r for r in self.rows['webkit'] if r['id'] == name)
            item = next(e for e in row['evidence'] if e['step'] == step)
            kept = item['actual']
            item['actual'] = {**kept, **change}
            self.assertFalse(self.accepted(), step)
            item['actual'] = kept
            row['evidence'].remove(item)
            self.assertFalse(self.accepted(), step)
            row['evidence'].append(item)
        self.assertTrue(self.accepted())

    def test_caption_uses_center_and_neighbor_names_without_rewriting_screenshots(self):
        from verification.cheat.tile_report import seoul_gallery
        self.tile['aim']['dongs'].append('<bad>')
        text = seoul_gallery([self.tile])
        self.assertIn('중심 청파동', text)
        self.assertIn('중림동', text)
        self.assertNotIn('<bad>', text)
        self.assertIn('멈춘 시점의 주행 안내', text)
        self.assertIn('href="seoul/x.jpg"', text)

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
