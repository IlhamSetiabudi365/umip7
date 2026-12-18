---
name: model-usage
description: Which Claude model (Haiku, Sonnet, Opus) to use for each kind of UMIP7 work, so the project stays within the Pro plan with no extra usage. Use before starting a step of work, before spawning a subagent, when planning a session, or when the user asks which model to use or worries about limits or tokens.
---

# Model usage guide (UMIP7)

The user is on the **Claude Pro plan**, and **extra usage is off and stays off**. Pick the lightest model that can do the job well. Opus uses limits fastest, Haiku slowest.

## Which model for which work

| Model | Use for | UMIP7 examples |
|---|---|---|
| **Haiku** (lightest) | Mechanical steps with a clear recipe and an easy pass/fail check | Running Gradle builds and `adb install`, starting the emulator, pushing model files, downloading and checking files (SHA-256), running the benchmark script, collecting results into tables, small text or doc fixes, reading logs for one known error |
| **Sonnet** (middle) | Normal coding and writing | App screens, overlay, settings, unit tests, the benchmark runner, scripts, design docs and READMEs, ordinary bug fixes |
| **Opus** (strongest) | Hard design and hard debugging | Agent loop and grammar design, the llama.cpp JNI bridge, NDK/CMake/Gradle native build errors, AccessibilityService bugs, analysing benchmark failures and deciding what to change, architecture decisions |

**When unsure:** start one level lower. Move up after **two failed attempts** at the same problem. A weak model going in circles costs more than one strong attempt.

**Never use Haiku for:** native build errors (NDK, CMake, JNI), agent-logic design, or safety rules (approvals, untrusted screen text).

## Rules

1. **Before each step, name the model it needs.** If the session runs a heavier model than the step needs, say so in one line, for example: "This step is mechanical: switch to Haiku in the model picker." The user switches models. Never change it yourself unless asked.
2. **Hand mechanical pieces to a Haiku subagent** (Agent tool, `model: "haiku"`), but only when the user has agreed to subagents for this kind of work. Give it a complete brief with exact commands and the pass/fail check. Check its result before reporting success.
3. **One roadmap step per session:** design doc → toolchain → app skeleton → model runtime → benchmark → improvements. Don't run one huge session.
4. **Check limits** with `mcp__ccd_session_mgmt__get_usage` before a big step. If the 5-hour window is above about 80%, finish the current piece, commit it, and tell the user what's left and when the window resets.
5. **Never suggest turning on extra usage** or buying credits. The user has declined it.
6. **Save tokens:**
   - Read only the parts of files you need.
   - Don't paste large logs. Use `tail` or `grep` for the error.
   - Don't re-read files you just wrote.
   - Run long builds and benchmarks in the background.

## What is free

The on-device edge model (Qwen3.5-0.8B, LFM2.5-1.2B, MiniCPM5-1B) runs on the phone or emulator. Its runs, including all benchmark runs, cost **no Claude usage**. Only the time Claude spends writing, running and reading counts.
