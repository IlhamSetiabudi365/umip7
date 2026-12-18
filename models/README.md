# Models

`npm run local:setup` downloads these files here and checks their SHA-256. Git ignores them because they are large.

| File | Size | Licence | Use |
| --- | --- | --- | --- |
| `Qwen3.5-0.8B-Q4_K_M.gguf` | 533 MB | Apache-2.0 | Chooses the next action, inside the emulator |
| `ggml-base.bin` | 148 MB | MIT | Whisper Base, speech to text |
| `Qwen3.5-2B-Q4_K_M.gguf` | 1.28 GB | Apache-2.0 | Optional larger model (`npm run local:setup -- --2b`) |
