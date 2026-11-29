"""Aikido finding: a client visit_id must never turn into a file path."""

from backend.app.services import gradium_voice


def test_visit_id_cannot_escape_transcript_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(gradium_voice, "TRANSCRIPT_DIR", tmp_path / "transcripts")
    monkeypatch.setattr(gradium_voice, "REPO_ROOT", tmp_path)
    saved = gradium_voice.save_transcript({"visit_id": "../../etc/evil", "text": "hi"})
    assert saved is not None
    written = list((tmp_path / "transcripts").glob("*.json"))
    assert len(written) == 1
    assert ".." not in written[0].name
    assert not (tmp_path.parent / "etc").exists()
