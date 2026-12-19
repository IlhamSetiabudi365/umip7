package dev.umip7.agent

import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * One JSONL file per run in the app's private storage: every step's screen, model output, move and result.
 * This is the training data for fine-tuning our own model later. It never leaves the phone unless exported by hand.
 */
class RunLog(dir: File, task: String, model: String) {
    val file: File = File(dir, "run-" + SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date()) + ".jsonl")

    init {
        dir.mkdirs()
        write(JSONObject().put("type", "start").put("task", task).put("model", model).put("time", System.currentTimeMillis()))
    }

    fun step(
        n: Int, screen: Screen, output: String, action: Action?, error: String?, result: String?, stats: String, ms: Long,
        prompt: String? = null, grammar: String? = null,
    ) {
        write(JSONObject().apply {
            // The exact model input, so a step can be replayed off the phone and used as training data.
            prompt?.let { put("prompt", it) }
            grammar?.let { put("grammar", it) }
            put("type", "step"); put("step", n); put("app", screen.app)
            put("screen", Prompt.screenText(screen)); put("output", output)
            action?.let { put("action", it.toJson()) }
            error?.let { put("error", it) }
            result?.let { put("result", it) }
            put("stats", runCatching { JSONObject(stats) }.getOrDefault(JSONObject())); put("ms", ms)
        })
    }

    fun plan(text: String, app: String?) =
        write(JSONObject().put("type", "plan").put("plan", text).put("app", app ?: Grammar.NO_APP))

    /** The yes/no "is the task complete?" check and its answer. */
    fun check(n: Int, prompt: String, answer: String) =
        write(JSONObject().put("type", "check").put("step", n).put("prompt", prompt).put("answer", answer))

    fun end(outcome: String, summary: String) =
        write(JSONObject().put("type", "end").put("outcome", outcome).put("summary", summary).put("time", System.currentTimeMillis()))

    /** The user's own verdict after the run: did it really work? */
    fun rating(worked: Boolean) = write(JSONObject().put("type", "rating").put("worked", worked))

    @Synchronized private fun write(o: JSONObject) = file.appendText(o.toString() + "\n")
}
