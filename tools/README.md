# Tools

`npm run local:setup` fills this folder. Git ignores its content.

| Folder | Content |
| --- | --- |
| `downloads/` | Original archives |
| `llama-emulator/` | llama.cpp (MIT) for Linux x86_64, packed with the Linux libraries it needs to run inside the Android emulator |
| `whisper/` | whisper.cpp (MIT) for Windows |

llama.cpp also offers an Android arm64 build. It starts in the x86_64 emulator, but was far too slow there. A real arm64 phone should use that build instead (not tested yet).
