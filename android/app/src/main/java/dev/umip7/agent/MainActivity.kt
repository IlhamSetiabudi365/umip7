package dev.umip7.agent

import android.app.Activity
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.provider.Settings
import android.text.method.ScrollingMovementMethod
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

/** Keeps the model, the current run and the log alive while the activity is in the background. */
object Controller {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    var engine: LlmEngine? = null
    var job: Job? = null
    var lastRun: RunLog? = null
    /** The confirmed plan and the task text it was made for. */
    var plan: Agent.Plan? = null
    var planTask: String? = null
    val lines = mutableListOf<String>()
    var listener: (() -> Unit)? = null

    fun log(line: String) {
        lines += line
        if (lines.size > 300) lines.removeAt(0)
        listener?.invoke()
    }

    fun stop() {
        engine?.cancel()
        job?.cancel()
    }
}

class MainActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var models: Spinner
    private lateinit var task: EditText
    private lateinit var planView: TextView
    private lateinit var planButton: Button
    private lateinit var runButton: Button
    private lateinit var ratingRow: LinearLayout
    private lateinit var logView: TextView

    private val modelDir get() = File(filesDir, "models")
    private var pendingModel: String? = null
    private val debuggable get() = applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0

    /** Debug builds only: adb can pre-fill the task box and pre-select a model file. Nothing runs without the user. */
    private fun applyDebugExtras(intent: Intent?) {
        if (!debuggable || intent == null) return
        intent.getStringExtra("task")?.let { task.setText(it) }
        intent.getStringExtra("model")?.let { pendingModel = it }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (16 * resources.displayMetrics.density).toInt()
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        fun button(label: String, onClick: () -> Unit) = Button(this).apply { text = label; setOnClickListener { onClick() } }

        root.addView(TextView(this).apply { text = "UMIP7 — offline phone agent"; textSize = 20f })
        status = TextView(this).also { root.addView(it) }
        root.addView(button("Accessibility settings") { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) })
        val modelRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        models = Spinner(this)
        modelRow.addView(models, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        modelRow.addView(button("Load model") { loadModel() })
        root.addView(modelRow)
        task = EditText(this).apply { hint = "What should the agent do?"; minLines = 2 }
        root.addView(task)
        planButton = button("Plan") { makePlan() }
        root.addView(planButton)
        planView = TextView(this).apply { textSize = 15f }
        root.addView(planView)
        runButton = button("Confirm and run") { runTask() }.apply { visibility = View.GONE }
        root.addView(runButton)
        root.addView(button("Stop") { Controller.stop() })
        ratingRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; visibility = View.GONE }
        ratingRow.addView(TextView(this).apply { text = "Did it really work?  " })
        ratingRow.addView(button("Yes") { rate(true) })
        ratingRow.addView(button("No") { rate(false) })
        root.addView(ratingRow)
        logView = TextView(this).apply { textSize = 12f; movementMethod = ScrollingMovementMethod() }
        root.addView(ScrollView(this).apply { addView(logView) }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)

        applyDebugExtras(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        applyDebugExtras(intent)
    }

    override fun onResume() {
        super.onResume()
        Controller.listener = { runOnUiThread { refresh() } }
        val files = modelDir.listFiles { f -> f.name.endsWith(".gguf") }?.map { it.name }?.sorted().orEmpty()
        models.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, files)
        val current = Controller.engine?.modelFile?.name
        val wanted = pendingModel ?: current
        if (wanted != null) models.setSelection(files.indexOf(wanted).coerceAtLeast(0))
        pendingModel = null
        refresh()
    }

    override fun onPause() { Controller.listener = null; super.onPause() }

    private fun refresh() {
        val service = if (AgentService.instance != null) "on" else "OFF — turn on UMIP7 agent in Accessibility settings"
        val model = Controller.engine?.modelFile?.name ?: if (models.count == 0) "no model file in ${modelDir.path}" else "not loaded"
        status.text = "Accessibility: $service\nModel: $model"
        logView.text = Controller.lines.joinToString("\n")
    }

    private fun loadModel() {
        val name = models.selectedItem as? String ?: return Controller.log("No model file. Push one with scripts/android/push-model.sh.")
        if (Controller.job?.isActive == true) return
        Controller.job = Controller.scope.launch {
            Controller.log("Loading $name…")
            try {
                val engine = withContext(Dispatchers.Default) {
                    Controller.engine?.close(); Controller.engine = null
                    LlmEngine.load(applicationInfo.nativeLibraryDir, File(modelDir, name))
                }
                Controller.engine = engine
                Controller.log("Model ready: $name")
            } catch (e: Exception) { Controller.log("Error: ${e.message}") }
            refresh()
        }
    }

    private fun makePlan() {
        val engine = Controller.engine ?: return Controller.log("Load a model first.")
        val text = task.text.toString().trim().ifEmpty { return }
        if (Controller.job?.isActive == true) return
        runButton.visibility = View.GONE; ratingRow.visibility = View.GONE
        Controller.job = Controller.scope.launch {
            planView.text = "Planning…"
            try {
                val service = AgentService.instance ?: throw IllegalStateException("Turn on the accessibility service first.")
                val plan = Agent(engine, service, Apps(this@MainActivity), Controller::log).plan(text)
                Controller.plan = plan; Controller.planTask = text
                planView.text = "Plan: ${plan.text}\nApp: ${plan.app ?: "none (start from the home screen)"}"
                runButton.visibility = View.VISIBLE
            } catch (e: CancellationException) { planView.text = "Stopped." }
            catch (e: Exception) { planView.text = "Error: ${e.message}" }
        }
    }

    private fun runTask() {
        val engine = Controller.engine ?: return
        val service = AgentService.instance ?: return Controller.log("Turn on the accessibility service first.")
        val text = task.text.toString().trim()
        runButton.visibility = View.GONE
        Controller.lines.clear()
        Controller.job = Controller.scope.launch {
            val runLog = RunLog(File(filesDir, "runs"), text, engine.modelFile.name)
            val plan = Controller.plan.takeIf { Controller.planTask == text }
            plan?.let { runLog.plan(it.text, it.app) }
            Controller.lastRun = runLog
            service.onStop = { Controller.stop() }
            service.showOverlay()
            Controller.log("Task: $text")
            try {
                val outcome = Agent(engine, service, Apps(this@MainActivity), Controller::log).run(text, plan, runLog, service)
                runLog.end(if (outcome.finished) "done" else "stopped", outcome.summary)
                Controller.log((if (outcome.finished) "Finished: " else "Not finished: ") + outcome.summary + " (${outcome.steps} steps)")
                service.status(outcome.summary)
            } catch (e: CancellationException) {
                runLog.end("cancelled", "Stopped by the user.")
                Controller.log("Stopped.")
            } catch (e: Exception) {
                runLog.end("error", e.message ?: "error")
                Controller.log("Error: ${e.message}")
            } finally {
                service.hideOverlay()
                ratingRow.visibility = View.VISIBLE
                startActivity(Intent(this@MainActivity, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
            }
        }
    }

    private fun rate(worked: Boolean) {
        Controller.lastRun?.rating(worked)
        ratingRow.visibility = View.GONE
        Controller.log("Saved your rating: ${if (worked) "worked" else "did not work"}.")
    }
}
