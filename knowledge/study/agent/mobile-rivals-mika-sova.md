# How Mika and Sova control Android apps, and what Google Play allows

*Research note, 5 Dec 2026. Sources are blog reviews and developer posts, not audited docs. I haven't read the Mika GitHub repo directly, and the XDA thread for Sova returned 403.*

## Summary

- Both apps act through an **Accessibility service** they ship themselves. Neither needs root.
- **Mika** runs tasks on a **hidden virtual display**, so the user can keep using the phone. Launching apps on that display needs a shell-level helper, so the user pairs **wireless debugging** once.
- **Sova** is a plain Accessibility app with no ADB or Shizuku. **Google Play rejected it** for "universal automation."
- Play policy prohibits using the Accessibility API to let an app **plan and carry out actions on its own**. Only real disability tools (`isAccessibilityTool=true`) get exemptions.
- For UMIP7: plan distribution outside Play, target Android 14+, and make the visible cursor plus safety the point of difference.

## Mika

Repo: https://github.com/wangzan101/Mika (Apache-2.0). Early beta, tested mostly on Android 14.

| Area | Detail |
| --- | --- |
| Perception | Accessibility tree first, with bundled OCR for unlabeled or custom-drawn controls. An optional vision model finds buttons from screenshots. From v0.1.50 it sends only the deduplicated UI structure (text, position, resourceId) to the model. |
| Actions | Through Mika's own Accessibility service, which it enables itself after pairing. Android often blocks manual toggling for apps installed outside a store. ADB is used only for setup and the MCP bridge, not for taps. |
| Hidden screen | A separate Android virtual display, shown as a small live view in chat. Launching apps on a second display needs elevated shell permissions, so the user pairs wireless debugging once, or runs a USB `adb` start script after each reboot. Android turns wireless debugging off on Wi-Fi changes or reboot, and Mika can re-enable it. |
| Android versions | 11+ for chat, web and files. 12+ for controlling apps. 14+ recommended: on 12 and 13 the background display can steal foreground focus, while 14 gives it independent focus. |
| Models | Your own key: DeepSeek, Qwen, Kimi, OpenRouter, Anthropic, Gemini, OpenAI, xAI, Mistral, Groq, plus local Ollama and LM Studio. Any OpenAI-compatible endpoint works, and so does signing in with ChatGPT Plus. The model must support tool calling. It can use separate main, vision and light models. Calls go directly from the phone to the provider. |
| MCP | Token-protected server on 127.0.0.1:8765 via `adb forward`, USB only. Tools: `mika_run_task`, `mika_task_status`, `mika_wait_task`, `mika_answer`, `mika_cancel_task`. |
| Safety | Ask mode (default) checks before payments or when an amount is due. Messages, posts, forms, deletions and settings changes run without asking. Logins, verification codes and secure screens are handed to the user through a notification. Payments can't be approved over MCP. Autonomous mode is off by default, and sources disagree on whether it still stops before paying. Keys are encrypted in the Keystore. |
| Distribution | APK from GitHub Releases only, arm64. No Play Store or F-Droid listing mentioned. Its docs warn that automating third-party apps may break their terms of service. |
| Limitations | Secure screens (payment, password) can't be seen. Battery drain from the second display plus the model loop. Its built-in app knowledge is mostly for Chinese apps. Concurrent tasks wait on each other. No published success rate. |

## Sova

Site: https://ayconic.io/sova. Built by two brothers.

| Area | Detail |
| --- | --- |
| Perception | Accessibility node tree plus screenshots when the tree isn't enough (also saves tokens). |
| Actions | Acts as a virtual user: taps, scrolls, types, launches apps. The hard part is mapping model output to X/Y coordinates across thousands of screen resolutions. The exact APIs aren't named. |
| Screen | Not documented. It appears to use the visible screen and can be set as the default assistant (voice or text). |
| Models | Bring your own cloud key: OpenAI, Anthropic, Gemini, Grok, Qwen, DeepSeek. Ollama, LM Studio and OpenRouter are on the roadmap. Keys are stored locally. Free. |
| Distribution | **Rejected by Google Play** for using the Accessibility API for "universal automation." No policy text was quoted. Now available as an APK from its own site, the Samsung Galaxy Store and Xiaomi GetApps. |
| Safety | None documented. |
| Limitations | Speed depends on the model. Not 100% reliable. No iOS. Tested on Uber, food delivery, restaurant booking, Tinder, Telegram, X, Spotify and YouTube. |

The only visible comment on the HN thread came from a banking-security SDK developer. They called Accessibility abuse their "#1 headache" (FakeCall malware), said Android can't tell good automation from bad, and pointed out that Gemini gets system-level access third-party apps can't even request.

## Google Play and Android policy

- [Play: Use of the AccessibilityService API](https://support.google.com/googleplay/android-developer/answer/10964491?hl=en): any Accessibility use that lets an app **autonomously initiate, plan and execute actions or decisions is prohibited**. Deterministic, rule-based automation that follows a human-defined script is still allowed.
- `isAccessibilityTool=true` is only for apps whose main purpose is helping people with disabilities. One translated version of the page suggests those tools may automate in service of that purpose. Check the live English page before relying on it, and never misdeclare.
- [Android 17](https://thehackernews.com/2026/03/android-17-blocks-non-accessibility.html): in Advanced Protection Mode, apps that aren't accessibility tools are blocked from the Accessibility API.

## Implications for UMIP7

1. **Distribution:** assume we ship as a direct APK and through Galaxy Store or GetApps, as Sova does. Getting onto Play would need either a rule-based design or a genuine accessibility-first product.
2. **Platform:** Android 14+ for an independent-focus hidden display. The trade-off is that Mika's approach needs a wireless-debugging pairing step, which is heavy for consumers.
3. **The cursor:** draw an accessibility overlay cursor on the visible screen (foreground mode), or in a live view of the hidden display (background mode). That visibility is our point of difference.
4. **Carry over:** plan confirmation, the stop control, action validation and free OpenRouter routing from the desktop prototype. Neither rival leads on safety.
5. **Open questions:** can the hidden display work without wireless debugging (for example via Shizuku)? How do banking apps and `FLAG_SECURE` screens affect the core use cases?

Related: [[umip7-mobile-end-goal]]. The competitive matrix is in `knowledge/design/competitive-analysis.html`.
