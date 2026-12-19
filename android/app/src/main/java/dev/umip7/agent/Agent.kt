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

    /** The plan the user confirms: one sentence, and the installed app the task is done in (null: none fits). */
    data class Plan(val text: String, val app: String?)

    suspend fun plan(task: String): Plan = withContext(Dispatchers.Default) {
        val out = engine.generate(Prompt.PLAN_SYSTEM, Prompt.planUser(task, apps.names), Grammar.plan(apps.names), 240)
        // If the model ran out of tokens before closing the JSON, show the task itself as the plan, with no app.
        val json = runCatching { JSONObject(out.substring(out.indexOf('{'), out.lastIndexOf('}') + 1)) }.getOrNull()
        val text = json?.optString("plan")?.takeIf { it.isNotBlank() } ?: task
        val app = json?.optString("app")?.takeIf { it in apps.names }
        Plan(text, app)
    }

    suspend fun run(task: String, plan: Plan?, runLog: RunLog, ui: AgentUi): Outcome {
        val started = SystemClock.uptimeMillis()
        val history = mutableListOf<Prompt.Step>()
        service.goHome()
        service.settle()
        var screen = service.readScreen(apps)
        var invalid = 0
        var rejectedDone = 0
        var justRejected = false
        // General loop guards (they know nothing about the task):
        // - a move that left the screen unchanged, or that the user denied, is not offered again until the screen changes;
        // - done is offered only after at least one move has changed the screen;
        // - after a question the user did not answer, no more questions.
        val blocked = mutableSetOf<String>()
        var progressed = false
        var askAllowed = true
        var firstStep = 1
        // Route: the plan named the app the task is done in, so start there. A wrong pick is not fatal: the model
        // can still open another app. This is the planner's choice, not anything known about the task.
        val planApp = plan?.app
        if (planApp != null) {
            val seen = screen
            val action = Action.OpenApp(planApp)
            ui.status("Step 1: ${action.describe(seen)} (from the plan)")
            val r = service.perform(action, seen, apps)
            screen = service.readScreen(apps)
            if (r == "done" && screen.app != seen.app) progressed = true
            runLog.step(1, seen, "(from the plan)", action, null, r, "{}", 0)
            history += Prompt.Step("${action.describe(seen)} (from the plan)", r)
            log("Step 1: ${action.describe(seen)} (from the plan)  → $r")
            firstStep = 2
            // No done-check here: right after this move, small models' checks confirm that the app is open, not that
            // the task is done (benchmark round 3). The model decides "done" itself, and that still goes through the check.
        }
        for (step in firstStep..Policy.MAX_STEPS) {
            currentCoroutineContext().ensureActive()
            if (SystemClock.uptimeMillis() - started > Policy.MAX_MILLIS) return Outcome(false, "Time limit reached.", step - 1)
            ui.status("Step $step: thinking…")
            val t0 = SystemClock.uptimeMillis()
            val userPrompt = Prompt.user(task, apps.names, history, screen)
            val grammar = Grammar.step(screen, apps.names, allowDone = progressed && !justRejected,
                blocked = blocked + "open_app:${screen.appLabel}", allowAsk = askAllowed)
            val output = withContext(Dispatchers.Default) { engine.generate(Prompt.SYSTEM, userPrompt, grammar, 220) }
            justRejected = false
            val stats = engine.lastStats()
            val action = try {
                Action.parse(output, screen, apps.names)
            } catch (e: Exception) {
                runLog.step(step, screen, output, null, e.message, null, stats, SystemClock.uptimeMillis() - t0, userPrompt, grammar)
                history += Prompt.Step("Invalid answer", e.message ?: "rejected")
                log("Step $step: model answer rejected (${e.message})")
                if (++invalid >= 3) return Outcome(false, "The model gave 3 invalid answers.", step)
                continue
            }
            val seen = screen
            val description = action.describe(screen)
            log("Step $step: $description" + if (action.reason.isNotEmpty()) "  — ${action.reason}" else "")
            ui.status("Step $step: $description")

            val result: String = when (action) {
                is Action.Done -> {
                    // Small models often stop too early. Check against the screen; after 2 rejections, accept.
                    if (rejectedDone < 2 && !confirmDone(task, history, screen, runLog, step)) {
                        rejectedDone++
                        justRejected = true
                        "rejected: the current screen does not show the task is complete; keep working"
                    } else {
                        runLog.step(step, seen, output, action, null, "done", stats, SystemClock.uptimeMillis() - t0, userPrompt, grammar)
                        return Outcome(true, action.summary, step)
                    }
                }
                is Action.AskUser -> {
                    val answer = ui.ask(action.question)
                    if (answer.isNullOrEmpty()) { askAllowed = false; "the user did not answer; do not ask again" }
                    else "the user answered: $answer"
                }
                else -> {
                    val why = Policy.approvalReason(action, screen)
                    if (why != null && !ui.approve(description, why)) {
                        blocked += action.key
                        "the user denied this step; do not try it again"
                    } else {
                        val before = signature(screen)
                        val r = service.perform(action, screen, apps)
                        screen = service.readScreen(apps)
                        val unchanged = r == "done" && signature(screen) == before
                        if (!unchanged && r == "done") { progressed = true; blocked.clear() }
                        else blocked += action.key
                        if (unchanged) "done, but the screen did not change" else r
                    }
                }
            }
            if (action is Action.AskUser) screen = service.readScreen(apps)
            runLog.step(step, seen, output, action, null, result, stats, SystemClock.uptimeMillis() - t0, userPrompt, grammar)
            history += Prompt.Step(description, result)
            log("   → $result")
            // When a move brings up a different app, check whether the task is already complete.
            // Only for the app the plan chose: a check that says "yes" too easily would otherwise end runs in wrong apps.
            val intoPlanApp = planApp == null || screen.appLabel == planApp
            if (screen.app != seen.app && intoPlanApp && action !is Action.Done && confirmDone(task, history, screen, runLog, step)) {
                runLog.step(step, screen, "", null, null, "check: complete", "{}", 0)
                return Outcome(true, "The screen shows the task is complete: ${screen.appLabel} is open.", step)
            }
        }
        return Outcome(false, "Step limit reached (${Policy.MAX_STEPS}).", Policy.MAX_STEPS)
    }

    /** A separate yes/no question: does the current screen show the task is complete? */
    private suspend fun confirmDone(task: String, history: List<Prompt.Step>, screen: Screen, runLog: RunLog, step: Int): Boolean =
        withContext(Dispatchers.Default) {
            val prompt = Prompt.check(task, history, screen)
            // A yes/no answer straight away is close to a coin flip for small models, so the model writes a little
            // first: free thinking, or a short Goal/Now line pair, whichever measured best for this model.
            val out = when (ModelProfile.checkStyle(engine.modelFile.name, engine.canThink)) {
                ModelProfile.CheckStyle.THINK ->
                    engine.generate(Prompt.CHECK_SYSTEM, prompt, Grammar.THINK_YES_NO, 180, think = true)
                ModelProfile.CheckStyle.BRIEF ->
                    engine.generate(Prompt.CHECK_SYSTEM_BRIEF, prompt, Grammar.BRIEF_YES_NO, 100)
            }
            val answer = Regex("(yes|no)\\s*$").find(out.trim())?.groupValues?.get(1) ?: "no"
            runLog.check(step, prompt, out)
            log("   check: is the task complete? $answer")
            answer == "yes"
        }

    private fun signature(s: Screen) = s.app + "|" + s.elements.joinToString("|") { "${it.label}:${it.checked}:${it.selected}" }
}
