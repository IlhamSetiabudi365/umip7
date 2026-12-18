package dev.umip7.agent

import android.os.SystemClock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * The agent loop: observe -> ask the model for one move -> check it -> approval if risky -> act -> repeat.
 * Nothing here knows about any particular task or app.
 */
class Agent(
    private val engine: LlmEngine,
    private val service: AgentService,
    private val apps: Apps,
    private val log: (String) -> Unit,
) {
    data class Outcome(val finished: Boolean, val summary: String, val steps: Int)

    /** One-sentence plan for the user to confirm before anything runs. */
    suspend fun plan(task: String): String = withContext(Dispatchers.Default) {
        val out = engine.generate(Prompt.PLAN_SYSTEM, "Task: $task", Grammar.plan(), 160)
        JSONObject(out.substring(out.indexOf('{'), out.lastIndexOf('}') + 1)).getString("plan")
    }

    suspend fun run(task: String, runLog: RunLog, ui: AgentUi): Outcome {
        val started = SystemClock.uptimeMillis()
        val history = mutableListOf<Prompt.Step>()
        service.goHome()
        service.settle()
        var screen = service.readScreen(apps)
        var invalid = 0
        for (step in 1..Policy.MAX_STEPS) {
            currentCoroutineContext().ensureActive()
            if (SystemClock.uptimeMillis() - started > Policy.MAX_MILLIS) return Outcome(false, "Time limit reached.", step - 1)
            ui.status("Step $step: thinking…")
            val t0 = SystemClock.uptimeMillis()
            val output = withContext(Dispatchers.Default) {
                engine.generate(Prompt.SYSTEM, Prompt.user(task, apps.names, history, screen), Grammar.step(screen, apps.names), 220)
            }
            val stats = engine.lastStats()
            val action = try {
                Action.parse(output, screen, apps.names)
            } catch (e: Exception) {
                runLog.step(step, screen, output, null, e.message, null, stats, SystemClock.uptimeMillis() - t0)
                history += Prompt.Step("Invalid answer", e.message ?: "rejected")
                log("Step $step: model answer rejected (${e.message})")
                if (++invalid >= 3) return Outcome(false, "The model gave 3 invalid answers.", step)
                continue
            }
            val description = action.describe(screen)
            log("Step $step: $description" + if (action.reason.isNotEmpty()) "  — ${action.reason}" else "")
            ui.status("Step $step: $description")

            val result: String = when (action) {
                is Action.Done -> {
                    runLog.step(step, screen, output, action, null, "done", stats, SystemClock.uptimeMillis() - t0)
                    return Outcome(true, action.summary, step)
                }
                is Action.AskUser -> {
                    val answer = ui.ask(action.question)
                    if (answer.isNullOrEmpty()) "the user did not answer" else "the user answered: $answer"
                }
                else -> {
                    val why = Policy.approvalReason(action, screen)
                    if (why != null && !ui.approve(description, why)) {
                        "the user denied this step; do not try it again"
                    } else {
                        val before = signature(screen)
                        val r = service.perform(action, screen, apps)
                        screen = service.readScreen(apps)
                        if (r == "done" && signature(screen) == before) "done, but the screen did not change" else r
                    }
                }
            }
            if (action is Action.AskUser) screen = service.readScreen(apps)
            runLog.step(step, screen, output, action, null, result, stats, SystemClock.uptimeMillis() - t0)
            history += Prompt.Step(description, result)
            log("   → $result")
        }
        return Outcome(false, "Step limit reached (${Policy.MAX_STEPS}).", Policy.MAX_STEPS)
    }

    private fun signature(s: Screen) = s.app + "|" + s.elements.joinToString("|") { "${it.label}:${it.checked}:${it.selected}" }
}
