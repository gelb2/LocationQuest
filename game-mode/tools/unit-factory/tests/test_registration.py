"""가상 작업 폴더와 가상 기종으로 등록 전후의 파일만 검사한다."""
import importlib.util
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import threading
import types
import unittest
from unittest import mock


TOOLS = Path(__file__).resolve().parents[1]


def load(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Registration(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.root = root
        here = root / 'repo/game-mode/tools/unit-factory'
        here.mkdir(parents=True)
        for name in ('common.py', 'run.py'):
            shutil.copyfile(TOOLS / name, here / name)
        (here / 'units.json').write_text('{"units":[]}')
        with mock.patch.dict(os.environ, LQ_UNIT_CACHE=str(root / 'cache')):
            self.common = load(here / 'common.py')
        modules = {name: types.ModuleType(name) for name in ('find', 'measure', 'paint', 'pick', 'report', 'traits')}
        with mock.patch.dict(sys.modules, common=self.common, **modules):
            self.run = load(here / 'run.py')
        self.unit = {'kind': 'fixture', 'id': 'sample'}
        self.home = self.common.folder(self.unit)
        self.spec = self.run.SPECS / 'sample.json'
        self.source = self.run.SOURCES / 'sample.json'
        self.ledger = self.home / 'ledger.json'
        self.run.say = lambda *args: None
        self.run.find.slug = self.common.slug
        self.run.report.run = mock.Mock(return_value='report.jpg')
        self.run.CODE = {step: [] for step in self.run.STEPS}
        self.run.DO.update({step: lambda *_: '생략' for step in self.run.STEPS[:-2]})
        self.run.DO['찾기'] = self.prepare
        self.run.DO['검사'] = self.check
        self.wrong = []
        self.air = False
        self.checks = 0
        self.before = {self.spec: b'{"id":"sample", "version":1}\n', self.source: b'{"original": true}\n'}
        for path, content in self.before.items():
            path.parent.mkdir(parents=True)
            path.write_bytes(content)

    def prepare(self, unit, *_):
        for name, data in {
            '1-find': dict(photos=[], sizes={}, article='sample', revision=2, wikidata='none'),
            '3-measure': {'why': 'fixture'},
            '5-fit': {'views': []},
            '6-spec': {'id': unit['id'], 'version': 2},
        }.items():
            self.common.write(self.common.folder(unit) / (name + '.json'), data)
        return '준비'

    def check(self, unit, options, ledger):
        self.checks += 1
        self.common.write(self.common.folder(unit) / '7-check.json', {'air': self.air})
        ledger['result'] = dict(overlap=1, whole=1, photos=0, gaps={}, wrong=self.wrong)
        return '검사'

    def execute(self, **options):
        return self.run.one(self.unit, options)

    def unchanged(self):
        for path in (self.spec, self.source):
            self.assertEqual(path.read_bytes() if path.exists() else None, self.before.get(path))
            self.assertEqual(list(path.parent.iterdir()), [path] if path in self.before else [])
        self.assertTrue(all(p.name == 'photos' or p.suffix == '.json' for p in self.home.iterdir()))

    def test_fresh_failure_preserves_original_pair_and_photo(self):
        photo = self.home / 'photos/sample.txt'
        photo.parent.mkdir()
        photo.write_text('original')
        self.run.DO['찾기'] = mock.Mock(side_effect=RuntimeError('찾기 실패'))
        self.assertFalse(self.execute(wipe=True, fresh=True))
        self.assertEqual(photo.read_text(), 'original')
        self.unchanged()

    def test_rejection_cannot_be_reused_as_success(self):
        self.wrong = ['기준 미달']
        for air in (False, True):
            with self.subTest(air=air):
                self.air = air
                self.assertFalse(self.execute(wipe=True, fresh=True))
                self.unchanged()
                steps = self.common.read(self.ledger)['steps']
                self.assertFalse(steps['검사']['ok'])
                self.assertFalse(steps.get('등록', {}).get('ok'))
                self.assertFalse(self.execute())
                self.unchanged()

    def test_failed_check_without_fresh_cannot_overwrite_inputs(self):
        self.wrong = ['기준 미달']
        self.assertFalse(self.execute())
        self.unchanged()

    def test_report_failure_preserves_both_files(self):
        self.run.report.run.side_effect = RuntimeError('보고서 실패')
        self.assertFalse(self.execute())
        self.unchanged()

    def test_report_interruption_preserves_both_files(self):
        self.run.report.run.side_effect = KeyboardInterrupt()
        with self.assertRaises(KeyboardInterrupt):
            self.execute()
        self.unchanged()

    def interrupt_replace(self, target, *, after=False, error=OSError):
        original = os.replace
        blocked = False

        def replace(src, dst, *args, **kwargs):
            nonlocal blocked
            if not blocked and Path(dst) == target and (
                target != self.ledger or json.loads(Path(src).read_text())['steps'].get('등록', {}).get('ok')
            ):
                blocked = True
                if after:
                    original(src, dst, *args, **kwargs)
                raise error('교체 중단')
            return original(src, dst, *args, **kwargs)

        with mock.patch.object(os, 'replace', replace):
            if error is KeyboardInterrupt:
                with self.assertRaises(KeyboardInterrupt):
                    self.execute()
            else:
                self.assertFalse(self.execute())
        self.assertTrue(blocked)
        self.unchanged()

    def test_second_replace_failure_rolls_back_first(self):
        self.interrupt_replace(self.source)

    def test_interrupt_after_second_replace_restores_old_bytes(self):
        self.interrupt_replace(self.source, after=True, error=KeyboardInterrupt)

    def test_last_ledger_failure_restores_pair(self):
        self.interrupt_replace(self.ledger)

    def test_first_registration_leaves_no_partial_pair(self):
        for path in self.before:
            path.unlink()
        self.before.clear()
        self.interrupt_replace(self.source)

    def test_success_preserves_provenance_and_skips_unchanged_steps(self):
        self.assertTrue(self.execute(wipe=True, fresh=True))
        self.assertEqual(self.common.read(self.spec), {'id': 'sample', 'version': 2})
        source = self.common.read(self.source)
        self.assertEqual(source['revision'], 2)
        self.assertTrue(source['original'])
        self.assertEqual(source['check']['wrong'], [])
        self.assertTrue(self.common.read(self.ledger)['steps']['등록']['ok'])
        self.assertTrue(self.execute())
        self.assertEqual(self.checks, 1)
        self.run.report.run.assert_called_once()
        self.before = {p: p.read_bytes() for p in self.before}
        self.unchanged()

    def test_changed_candidate_cannot_use_cached_validation(self):
        self.assertTrue(self.execute())
        self.before = {p: p.read_bytes() for p in self.before}
        self.common.write(self.home / '6-spec.json', {'id': 'sample', 'version': 3})
        self.wrong = ['바뀐 입력']
        self.assertFalse(self.execute(**{'from': '등록'}))
        self.assertEqual(self.checks, 2)
        self.unchanged()

    def test_cancel_between_replacements_restores_originals(self):
        stopped = threading.Event()
        original = os.replace

        def cancel(src, dst, *args, **kwargs):
            result = original(src, dst, *args, **kwargs)
            if Path(dst) == self.spec:
                stopped.set()
            return result

        with mock.patch.object(os, 'replace', cancel):
            self.assertFalse(self.execute(cancelled=stopped))
        self.assertTrue(stopped.is_set())
        self.unchanged()

    def test_single_write_failure_also_cleans_temporary_file(self):
        with mock.patch.object(os, 'replace', side_effect=OSError('교체 실패')):
            with self.assertRaises(OSError):
                self.common.write(self.spec, {'version': 3})
        self.unchanged()

    def test_missing_verdict_or_malformed_result_is_not_a_pass(self):
        for wrong in (None, '', False):
            with self.subTest(wrong=wrong):
                self.wrong = wrong
                self.assertFalse(self.execute(wipe=True))
                self.unchanged()

    def test_changed_during_report_cannot_be_registered(self):
        def change(*args):
            self.common.write(self.home / '6-spec.json', {'id': 'sample', 'version': 3})
            return 'report.jpg'

        self.run.report.run.side_effect = change
        self.assertFalse(self.execute())
        self.unchanged()

    def new(self):
        args = ['run.py', 'run', '--new', 'Sample', '--country', 'ZZ', '--kind', 'fixture']
        with mock.patch.object(sys, 'argv', args):
            return self.run.main()

    def test_new_is_visible_only_after_files_are_complete(self):
        catalog = self.run.HERE / 'units.json'
        before = catalog.read_bytes()
        spec, source = (root / 'zz-sample.json' for root in (self.run.SPECS, self.run.SOURCES))

        def report(*args):
            self.assertEqual(catalog.read_bytes(), before)
            self.assertFalse(spec.exists() or source.exists())
            return 'report.jpg'

        original = os.replace
        seen = []

        def observe(src, dst, *args, **kwargs):
            if Path(dst) == catalog:
                ledger = self.common.CACHE / 'units/zz-sample/ledger.json'
                seen.append((spec.exists(), source.exists(), self.common.read(ledger)['steps'].get('등록', {}).get('ok')))
            return original(src, dst, *args, **kwargs)

        self.run.report.run.side_effect = report
        with mock.patch.object(os, 'replace', observe):
            self.assertEqual(self.new(), 0)
        self.assertEqual(seen, [(True, True, True)])
        self.assertEqual(self.common.read(catalog)['units'][0]['id'], 'zz-sample')
        self.assertEqual(self.common.read(spec)['id'], 'zz-sample')
        self.assertEqual(self.common.read(source)['unit'], 'zz-sample')
        self.assertFalse(list(self.root.rglob('.unit-*')))

    def test_rejected_new_keeps_catalog_unchanged(self):
        catalog = self.run.HERE / 'units.json'
        before = catalog.read_bytes()
        self.wrong = ['검사 미달']
        self.assertEqual(self.new(), 1)
        self.assertEqual(catalog.read_bytes(), before)
        self.unchanged()

    def test_duplicate_new_does_not_overwrite_existing_files(self):
        catalog = self.run.HERE / 'units.json'
        self.run.BOOK['units'].append({'id': 'zz-sample'})
        self.common.write(catalog, self.run.BOOK)
        before = catalog.read_bytes()
        self.assertEqual(self.new(), 2)
        self.assertEqual(catalog.read_bytes(), before)
        self.assertEqual(self.checks, 0)
        self.unchanged()

    def test_interrupted_catalog_replacement_restores_every_file(self):
        catalog = self.run.HERE / 'units.json'
        before = catalog.read_bytes()
        original = os.replace
        changed = False

        def cancel(src, dst, *args, **kwargs):
            nonlocal changed
            result = original(src, dst, *args, **kwargs)
            if Path(dst) == catalog and not changed:
                changed = True
                raise KeyboardInterrupt()
            return result

        with mock.patch.object(os, 'replace', cancel), self.assertRaises(KeyboardInterrupt):
            self.new()
        self.assertTrue(changed)
        self.assertEqual(catalog.read_bytes(), before)
        self.assertFalse(list(self.root.rglob('.unit-*')))
        self.unchanged()

    def test_concurrent_new_entries_keep_each_other(self):
        units = [dict(self.unit, id=name) for name in ('a', 'b')]
        barrier = threading.Barrier(2)

        def report(*args):
            barrier.wait(timeout=3)
            return 'report.jpg'

        self.run.report.run.side_effect = report
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(list(pool.map(lambda unit: self.run.one(unit, {'new': True}), units)), [True, True])
        catalog = self.common.read(self.run.HERE / 'units.json')
        self.assertCountEqual(catalog['units'], units)
        self.assertFalse(list(self.root.rglob('.unit-*')))


if __name__ == '__main__':
    unittest.main()
