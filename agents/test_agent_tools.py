"""Standard-library regression checks. All mutations are isolated in temp dirs."""
from pathlib import Path
import subprocess
import sys
import tempfile
import tomllib
import unittest

from sync_agents import ROLES, adapter_drift, expected_adapter
from validate_agents import latest_proposal, local_link_errors, next_proposal_path, proposal_version, sha256_file, source_readiness


class ProposalVersionTests(unittest.TestCase):
    def test_recognizes_only_flat_deliverable_names(self):
        self.assertEqual(proposal_version("I-FADs_Proposal_v1_2.docx"), (1, 2))
        for name in ("~$FADs_Proposal_v3.docx", "~$I-FADs_Proposal_v3.docx", "source-v3.docx", "I-FADs_Proposal_v3.pdf", "I-FADs_Proposal_v3.docx.bak"):
            self.assertIsNone(proposal_version(name))

    def test_numeric_sort_and_next_major(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            for version in ("1", "1_1", "1_2", "9", "10", "10_2"):
                (directory / f"I-FADs_Proposal_v{version}.docx").write_bytes(b"fixture")
            (directory / "~$FADs_Proposal_v99.docx").write_bytes(b"lock")
            self.assertEqual(latest_proposal(directory).name, "I-FADs_Proposal_v10_2.docx")
            self.assertEqual(next_proposal_path(directory).name, "I-FADs_Proposal_v11.docx")
            self.assertFalse(next_proposal_path(directory).exists())

    def test_empty_directory_next_version_one(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertIsNone(latest_proposal(Path(tmp)))
            self.assertEqual(next_proposal_path(Path(tmp)).name, "I-FADs_Proposal_v1.docx")


class ReadinessTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.source = Path(self.temp.name) / "I-FADs_Proposal_v3.docx"
        self.source.write_bytes(b"saved fixture")
        self.digest = sha256_file(self.source)

    def test_confirmed_unchanged_source_ready(self):
        self.assertEqual(source_readiness(self.source, self.digest, saved_source_confirmed=True), [])

    def test_confirmation_required_even_without_lock(self):
        self.assertTrue(source_readiness(self.source, self.digest, saved_source_confirmed=False))

    def test_changed_source_blocks(self):
        self.source.write_bytes(b"user edited later")
        self.assertTrue(any("stale_source" in x for x in source_readiness(self.source, self.digest, saved_source_confirmed=True)))

    def test_both_word_lock_patterns_block_without_deleting(self):
        for name in ("~$FADs_Proposal_v3.docx", "~$I-FADs_Proposal_v3.docx"):
            with self.subTest(name=name):
                lock = self.source.parent / name
                lock.write_bytes(b"fixture lock")
                self.assertTrue(any("Word lock" in x for x in source_readiness(self.source, self.digest, saved_source_confirmed=True)))
                self.assertTrue(lock.exists())
                lock.unlink()

    def test_missing_source_and_invalid_baseline_block(self):
        self.assertTrue(source_readiness(self.source, "not a hash", saved_source_confirmed=True))
        self.source.unlink()
        self.assertTrue(source_readiness(self.source, self.digest, saved_source_confirmed=True))


class AdapterTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "agents").mkdir()
        (self.root / ".codex/agents").mkdir(parents=True)
        for role in ROLES:
            (self.root / "agents" / f"{role}.md").write_text('# Role\nภาษาไทย "quoted" \\ paths\n', encoding="utf-8")
            (self.root / ".codex/agents" / f"{role}.toml").write_text(expected_adapter(self.root, role), encoding="utf-8")

    def test_toml_preserves_role_text_and_inherits_settings(self):
        data = tomllib.loads(expected_adapter(self.root, "coordinator"))
        self.assertEqual(set(data), {"name", "description", "developer_instructions"})
        self.assertIn('ภาษาไทย "quoted" \\ paths', data["developer_instructions"])
        self.assertEqual(adapter_drift(self.root), [])

    def test_source_and_adapter_drift_detected(self):
        role = self.root / "agents/proposal_writer.md"
        role.write_text(role.read_text() + "Changed\n")
        errors = adapter_drift(self.root)
        self.assertEqual(len(errors), 1)
        self.assertIn("proposal_writer", errors[0])

    def test_check_command_reports_drift_without_rewriting(self):
        target = self.root / ".codex/agents/code_reviewer.toml"
        target.write_text('name = "tampered"\n')
        before = {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}
        result = subprocess.run([sys.executable, "-B", str(Path(__file__).with_name("sync_agents.py")), "--root", str(self.root), "--check"], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("code_reviewer", result.stdout)
        self.assertEqual(before, {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()})

    def test_missing_role_does_not_partially_generate(self):
        (self.root / "agents/coordinator.md").unlink()
        target = self.root / ".codex/agents/proposal_writer.toml"
        target.write_text("original config\n")
        result = subprocess.run([sys.executable, "-B", str(Path(__file__).with_name("sync_agents.py")), "--root", str(self.root)], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(target.read_text(), "original config\n")


class LinkTests(unittest.TestCase):
    def test_relative_links_spaces_remote_and_broken(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "Thai name.md").write_text("fixture")
            doc = root / "README.md"
            doc.write_text('[exists](<Thai name.md>)\n[web](https://example.com)\n[anchor](#heading)\n[bad](missing.md)\n[absolute](/tmp/file.md)\n```\n[sample](placeholder.md)\n```\n')
            errors = local_link_errors(doc)
            self.assertEqual(len(errors), 2)
            self.assertTrue(any("Broken" in e for e in errors))
            self.assertTrue(any("Non-portable" in e for e in errors))


if __name__ == "__main__":
    unittest.main()
