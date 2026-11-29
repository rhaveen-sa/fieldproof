# Partner proof run

Run at 2026-11-29T09:13:02+00:00 on commit `b7fdcfa` (Darwin arm64).
Command: `uv run python scripts/partner_proof.py`. Raw data: [evals/partner_proof.json](../evals/partner_proof.json).

| Partner | What runs | Mode | Latency | Evidence |
| :--- | :--- | :--- | ---: | :--- |
| Distil Labs | Fine-tuned Qwen3.5 SLM served offline by llama-server | **live** | 1563.0 ms | engine=distil_slm model=fieldproof-qwen3.5-0.8b-iter2-q6_k hazards=['METER_CABINET_REPLACEMENT'] missing=['house_connection_box', 'roof_overview'] |
| Google DeepMind Gemini | 4-stage reconciliation on real Reonic visit 1 | **partial** | 109747.4 ms | model=gemini-4-neon stage_fallbacks=1 pipeline=gemini_live readiness=9% filled=6/64 conflicts=0 photos_analyzed=3 claims=15 |
| Tavily | Live German rule citation lookup (VDE-AR-N 4100) | **fallback** | 0.0 ms | 1 citations; first: VDE-AR-N 4100 Technical Connection Rules (Low Voltage) (https://www.vde.com/de/fnn/arbeitsgebiete/tar/tar-niederspannung-vde-ar-n-4100) |
| Gradium TTS | Spoken next-step prompt | **live** | 2451.9 ms | provider=gradium-tts mime=audio/wav audio_bytes=337965 |
| Gradium STT | Voice note transcription (TTS audio round trip) | **live** | 5591.3 ms | mode=gradium_live text='The meter cabinet has old screw fuses.' |
| ClickHouse | Eval Lab summary from embedded chdb | **live** | 51.7 ms | engine=chdb (embedded ClickHouse) model_rows=11 keys=['by_model', 'engine', 'recent_runs', 'total_override_diffs'] |
| Offline CLIP vision | Pixel-level photo slot tagging | **live** | 0.0 ms | vision_backend=clip |

## Aikido security scan

Aikido runs from its dashboard on the GitHub repo. See [docs/AIKIDO_SCAN.md](AIKIDO_SCAN.md) for the result screenshot.
## Honest notes on this run

- **Gradium:** Text-to-speech and speech-to-text are both live. The STT check feeds Gradium TTS audio back into Gradium STT and gets the exact sentence back.
- **Distil Labs:** The fine-tuned Qwen3.5-0.8B (Q6_K) runs offline on `llama-server` in about 1.5 s and flags the Diazed meter cabinet hazard.
- **Gemini:** All 4 stages call Gemini live. On venue Wi-Fi, stage 3/4 sometimes drops the connection, and the code then falls back to the deterministic checklist for that stage. A full real-visit run takes 80 to 120 s, so the demo pre-warms visits before the pitch (see `docs/DEMO_RUNBOOK.md`).
- **Tavily:** The integration code is in `backend/app/services/tavily_rules.py`. This run used the curated offline citations because `TAVILY_API_KEY` was empty. Add the key to `.env` and rerun to record a live result.
- **ClickHouse:** This uses embedded ClickHouse (`chdb`). ClickHouse Cloud is optional and not configured.
- **Aikido:** The dashboard scan must be run by the repo owner. See [AIKIDO_SCAN.md](AIKIDO_SCAN.md).
