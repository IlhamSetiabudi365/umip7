package dev.umip7.agent

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Color
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume

/**
 * The agent's eyes and hands. Reads the screen as a numbered element list and performs general moves.
 * Also shows the overlay: status, an always-visible Stop button, approval and question prompts, and the pointer.
 */
class AgentService : AccessibilityService(), AgentUi {

    companion object {
        @Volatile var instance: AgentService? = null
            private set
    }

    @Volatile private var lastEventAt = 0L
    private var nodes: Map<Int, AccessibilityNodeInfo> = emptyMap()
    private lateinit var wm: WindowManager
    private var panel: LinearLayout? = null
    private var panelParams: WindowManager.LayoutParams? = null
    private var pointer: View? = null
    private var pointerParams: WindowManager.LayoutParams? = null
    private lateinit var statusView: TextView
    private lateinit var promptRow: LinearLayout
    private lateinit var answerBox: EditText

    override fun onServiceConnected() {
        instance = this
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) { lastEventAt = SystemClock.uptimeMillis() }
    override fun onInterrupt() {}

    override fun onDestroy() {
        hideOverlay()
        if (instance === this) instance = null
        super.onDestroy()
    }

    // ---------------------------------------------------------------- eyes

    /** Reads the active app's window into a numbered list. Our own app is never the screen being read. */
    fun readScreen(apps: Apps): Screen {
        // rootInActiveWindow can be null for a moment after a switch; fall back to the app windows on screen.
        val root = rootInActiveWindow?.takeIf { it.packageName?.toString() != packageName }
            ?: windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }
                .sortedByDescending { it.isActive }
                .firstNotNullOfOrNull { w -> w.root?.takeIf { it.packageName?.toString() != packageName } }
        val pkg = root?.packageName?.toString() ?: "unknown"
        val metrics = resources.displayMetrics
        val elements = mutableListOf<Element>()
        val map = mutableMapOf<Int, AccessibilityNodeInfo>()
        if (root != null && pkg != packageName) collect(root, false, elements, map)
        nodes = map
        return Screen(pkg, apps.labelOf(pkg), metrics.widthPixels, metrics.heightPixels, elements)
    }

    private fun collect(n: AccessibilityNodeInfo, insideActionable: Boolean, out: MutableList<Element>, map: MutableMap<Int, AccessibilityNodeInfo>) {
        if (!n.isVisibleToUser || out.size >= Prompt.MAX_ELEMENTS) return
        val bounds = Rect().also { n.getBoundsInScreen(it) }
        if (bounds.width() <= 0 || bounds.height() <= 0) return
        val own = ownLabel(n)
        val actionable = n.isClickable || n.isLongClickable || n.isEditable || n.isCheckable
        val add = actionable || n.isScrollable || (own.isNotEmpty() && !insideActionable)
        if (add) {
            val label = when {
                own.isNotEmpty() -> own
                actionable -> childText(n, StringBuilder()).toString().trim()
                else -> ""
            }
            val id = out.size + 1
            out += Element(
                id = id, label = label.take(120), type = n.className?.toString()?.substringAfterLast('.') ?: "View",
                clickable = n.isClickable, longClickable = n.isLongClickable, editable = n.isEditable,
                scrollable = n.isScrollable, checked = checkedState(n),
                selected = n.isSelected, focused = n.isFocused, enabled = n.isEnabled,
                centerX = bounds.centerX(), centerY = bounds.centerY(),
            )
            map[id] = n
        }
        for (i in 0 until n.childCount) n.getChild(i)?.let { collect(it, insideActionable || actionable, out, map) }
    }

    private fun checkedState(n: AccessibilityNodeInfo): Boolean? {
        if (!n.isCheckable) return null
        return if (Build.VERSION.SDK_INT >= 36) n.checked == AccessibilityNodeInfo.CHECKED_STATE_TRUE
        else @Suppress("DEPRECATION") n.isChecked
    }

    private fun ownLabel(n: AccessibilityNodeInfo): String {
        val text = n.text?.toString()?.trim().orEmpty()
        val desc = n.contentDescription?.toString()?.trim().orEmpty()
        val hint = if (n.isEditable) n.hintText?.toString()?.trim().orEmpty() else ""
        return listOf(text, desc, hint).filter { it.isNotEmpty() }.distinct().joinToString(" | ")
    }

    private fun childText(n: AccessibilityNodeInfo, sb: StringBuilder): StringBuilder {
        for (i in 0 until n.childCount) {
            if (sb.length > 100) break
            val c = n.getChild(i) ?: continue
            val t = ownLabel(c)
            if (t.isNotEmpty()) sb.append(t).append(' ')
            childText(c, sb)
        }
        return sb
    }

    // ---------------------------------------------------------------- hands

    /** Performs one move. Returns a short result for the history, e.g. "done" or why it failed. */
    suspend fun perform(action: Action, screen: Screen, apps: Apps): String {
        fun node(id: Int) = nodes[id]?.also { it.refresh() }
        val result = when (action) {
            is Action.Tap -> {
                val e = screen.element(action.element) ?: return "element not found"
                showPointer(e.centerX, e.centerY)
                val n = node(e.id)
                if (n != null && n.isClickable && n.performAction(AccessibilityNodeInfo.ACTION_CLICK)) "done"
                else if (gesture(e.centerX, e.centerY, e.centerX, e.centerY, 60)) "done" else "tap failed"
            }
            is Action.LongPress -> {
                val e = screen.element(action.element) ?: return "element not found"
                showPointer(e.centerX, e.centerY)
                val n = node(e.id)
                if (n != null && n.isLongClickable && n.performAction(AccessibilityNodeInfo.ACTION_LONG_CLICK)) "done"
                else if (gesture(e.centerX, e.centerY, e.centerX, e.centerY, 900)) "done" else "long press failed"
            }
            is Action.Type -> {
                val e = screen.element(action.element) ?: return "element not found"
                showPointer(e.centerX, e.centerY)
                val n = node(e.id) ?: return "text field is gone"
                n.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
                val args = Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, action.text)
                }
                if (!n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) "could not type into this field"
                else if (action.submit && !n.performAction(AccessibilityAction.ACTION_IME_ENTER.id)) "typed, but Enter failed"
                else "done"
            }
            is Action.Scroll -> {
                val w = screen.width; val h = screen.height
                val ok = when (action.direction) {
                    "down" -> gesture(w / 2, h * 7 / 10, w / 2, h * 3 / 10, 400)
                    "up" -> gesture(w / 2, h * 3 / 10, w / 2, h * 7 / 10, 400)
                    "right" -> gesture(w * 8 / 10, h / 2, w * 2 / 10, h / 2, 400)
                    else -> gesture(w * 2 / 10, h / 2, w * 8 / 10, h / 2, 400)
                }
                if (ok) "done" else "scroll failed"
            }
            is Action.Back -> if (performGlobalAction(GLOBAL_ACTION_BACK)) "done" else "failed"
            is Action.Home -> if (performGlobalAction(GLOBAL_ACTION_HOME)) "done" else "failed"
            is Action.OpenApp -> if (apps.launch(action.app)) "done" else "could not open ${action.app}"
            is Action.Wait -> { delay(1500); "done" }
            is Action.AskUser, is Action.Done -> "done"
        }
        settle()
        return result
    }

    fun goHome() = performGlobalAction(GLOBAL_ACTION_HOME)

    /** Waits until the screen stops changing (no accessibility events for a short while), at most 3 s. */
    suspend fun settle() {
        delay(300)
        val until = SystemClock.uptimeMillis() + 3000
        while (SystemClock.uptimeMillis() < until && SystemClock.uptimeMillis() - lastEventAt < 500) delay(100)
    }

    private suspend fun gesture(x1: Int, y1: Int, x2: Int, y2: Int, ms: Long): Boolean {
        setPanelTouchable(false)  // so our own overlay never catches the agent's touch
        try {
            val path = Path().apply { moveTo(x1.toFloat(), y1.toFloat()); lineTo(x2.toFloat(), y2.toFloat()) }
            val g = GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, ms)).build()
            return withContext(Dispatchers.Main) {
                suspendCancellableCoroutine { cont ->
                    val ok = dispatchGesture(g, object : GestureResultCallback() {
                        override fun onCompleted(d: GestureDescription?) { if (cont.isActive) cont.resume(true) }
                        override fun onCancelled(d: GestureDescription?) { if (cont.isActive) cont.resume(false) }
                    }, null)
                    if (!ok && cont.isActive) cont.resume(false)
                }
            }
        } finally { setPanelTouchable(true) }
    }

    // ---------------------------------------------------------------- overlay (AgentUi)

    var onStop: (() -> Unit)? = null

    override suspend fun showOverlay() = withContext(Dispatchers.Main) {
        if (panel != null) return@withContext
        val dp = resources.displayMetrics.density
        fun px(v: Int) = (v * dp).toInt()
        val p = LinearLayout(this@AgentService).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(px(10), px(6), px(10), px(6))
            background = GradientDrawable().apply { setColor(Color.argb(230, 20, 20, 28)); cornerRadius = px(12).toFloat() }
        }
        val top = LinearLayout(this@AgentService).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        statusView = TextView(this@AgentService).apply { setTextColor(Color.WHITE); textSize = 13f; maxLines = 3 }
        top.addView(statusView, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        top.addView(Button(this@AgentService).apply {
            text = "STOP"; setTextColor(Color.WHITE); setBackgroundColor(Color.rgb(200, 30, 30))
            setOnClickListener { onStop?.invoke() }
        })
        p.addView(top)
        promptRow = LinearLayout(this@AgentService).apply { orientation = LinearLayout.HORIZONTAL; visibility = View.GONE }
        answerBox = EditText(this@AgentService).apply {
            setTextColor(Color.WHITE); setHintTextColor(Color.LTGRAY); inputType = InputType.TYPE_CLASS_TEXT; visibility = View.GONE
        }
        p.addView(answerBox)
        p.addView(promptRow)
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT,
        ).apply { gravity = Gravity.BOTTOM; y = px(56) }
        wm.addView(p, lp)
        panel = p; panelParams = lp

        val dot = View(this@AgentService).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL; setColor(Color.argb(160, 255, 64, 129)); setStroke(px(2), Color.WHITE)
            }
            visibility = View.GONE
        }
        val dlp = WindowManager.LayoutParams(
            px(28), px(28), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT,
        ).apply { gravity = Gravity.TOP or Gravity.START }
        wm.addView(dot, dlp)
        pointer = dot; pointerParams = dlp
    }

    override fun hideOverlay() {
        panel?.let { runCatching { wm.removeViewImmediate(it) } }
        pointer?.let { runCatching { wm.removeViewImmediate(it) } }
        panel = null; pointer = null
    }

    override suspend fun status(text: String) = withContext(Dispatchers.Main) { if (panel != null) statusView.text = text }

    private suspend fun showPointer(x: Int, y: Int) = withContext(Dispatchers.Main) {
        val v = pointer ?: return@withContext
        val lp = pointerParams ?: return@withContext
        lp.x = x - lp.width / 2; lp.y = y - lp.height / 2
        v.visibility = View.VISIBLE
        wm.updateViewLayout(v, lp)
    }

    private fun setPanelTouchable(touchable: Boolean) {
        val p = panel ?: return
        val lp = panelParams ?: return
        p.post {
            lp.flags = if (touchable) lp.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv()
            else lp.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
            runCatching { wm.updateViewLayout(p, lp) }
        }
    }

    override suspend fun approve(description: String, reason: String): Boolean {
        val answer = CompletableDeferred<Boolean>()
        withContext(Dispatchers.Main) {
            statusView.text = "Allow this step? $description ($reason)"
            promptRow.removeAllViews()
            promptRow.addView(Button(this@AgentService).apply { text = "Allow"; setOnClickListener { answer.complete(true) } })
            promptRow.addView(Button(this@AgentService).apply { text = "Deny"; setOnClickListener { answer.complete(false) } })
            promptRow.visibility = View.VISIBLE
        }
        try { return answer.await() } finally { withContext(Dispatchers.Main) { promptRow.visibility = View.GONE } }
    }

    override suspend fun ask(question: String): String? {
        val answer = CompletableDeferred<String?>()
        withContext(Dispatchers.Main) {
            statusView.text = "Question: $question"
            answerBox.setText(""); answerBox.hint = "Your answer"; answerBox.visibility = View.VISIBLE
            promptRow.removeAllViews()
            promptRow.addView(Button(this@AgentService).apply {
                text = "Send"; setOnClickListener { answer.complete(answerBox.text.toString().trim()) }
            })
            promptRow.addView(Button(this@AgentService).apply { text = "Skip"; setOnClickListener { answer.complete(null) } })
            promptRow.visibility = View.VISIBLE
            setPanelFocusable(true)
        }
        try { return answer.await() } finally {
            withContext(Dispatchers.Main) {
                answerBox.visibility = View.GONE; promptRow.visibility = View.GONE; setPanelFocusable(false)
            }
        }
    }

    private fun setPanelFocusable(focusable: Boolean) {
        val p = panel ?: return
        val lp = panelParams ?: return
        lp.flags = if (focusable) lp.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv()
        else lp.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
        runCatching { wm.updateViewLayout(p, lp) }
    }
}

/** What the agent loop needs from the overlay. */
interface AgentUi {
    suspend fun showOverlay()
    fun hideOverlay()
    suspend fun status(text: String)
    suspend fun approve(description: String, reason: String): Boolean
    suspend fun ask(question: String): String?
}
