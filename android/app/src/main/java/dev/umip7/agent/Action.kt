package dev.umip7.agent

import org.json.JSONObject

/**
 * The general moves the agent can make: the same moves a person makes with a thumb.
 * There is deliberately no task-specific action (no set_alarm, no send_message).
 */
sealed class Action {
    abstract val reason: String

    data class Tap(val element: Int, override val reason: String = "") : Action()
    data class LongPress(val element: Int, override val reason: String = "") : Action()
    data class Type(val element: Int, val text: String, val submit: Boolean, override val reason: String = "") : Action()
    data class Scroll(val direction: String, override val reason: String = "") : Action()
    data class Back(override val reason: String = "") : Action()
    data class Home(override val reason: String = "") : Action()
    data class OpenApp(val app: String, override val reason: String = "") : Action()
    data class Wait(override val reason: String = "") : Action()
    data class AskUser(val question: String, override val reason: String = "") : Action()
    data class Done(val summary: String, override val reason: String = "") : Action()

    val name: String
        get() = when (this) {
            is Tap -> "tap"; is LongPress -> "long_press"; is Type -> "type"; is Scroll -> "scroll"
            is Back -> "back"; is Home -> "home"; is OpenApp -> "open_app"; is Wait -> "wait"
            is AskUser -> "ask_user"; is Done -> "done"
        }

    /** Identifies a move for the loop guard: the same key twice means the same move on the same target. */
    val key: String
        get() = when (this) {
            is Tap -> "tap:$element"; is LongPress -> "long_press:$element"; is Type -> "type:$element:$text"
            is Scroll -> "scroll:$direction"; is OpenApp -> "open_app:$app"
            else -> name
        }

    /** Short description for the log, written from the action itself (not by the model). */
    fun describe(screen: Screen?): String {
        fun el(id: Int) = screen?.element(id)?.let { "\"${it.label.take(40)}\"" } ?: "element $id"
        return when (this) {
            is Tap -> "Tap ${el(element)}"
            is LongPress -> "Long-press ${el(element)}"
            is Type -> "Type \"${text.take(60)}\" into ${el(element)}" + if (submit) " and press Enter" else ""
            is Scroll -> "Scroll $direction"
            is Back -> "Press Back"
            is Home -> "Go to the home screen"
            is OpenApp -> "Open $app"
            is Wait -> "Wait for the screen"
            is AskUser -> "Ask you: $question"
            is Done -> "Finish: $summary"
        }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("action", name)
        when (val a = this@Action) {
            is Tap -> put("element", a.element)
            is LongPress -> put("element", a.element)
            is Type -> { put("element", a.element); put("text", a.text); put("submit", a.submit) }
            is Scroll -> put("direction", a.direction)
            is OpenApp -> put("app", a.app)
            is AskUser -> put("question", a.question)
            is Done -> put("summary", a.summary)
            else -> {}
        }
        if (reason.isNotEmpty()) put("reason", reason)
    }

    companion object {
        val SCROLL_DIRECTIONS = listOf("down", "up", "left", "right")

        /** Parses the model's JSON. The grammar already guarantees the shape; this also checks it against the screen. */
        fun parse(text: String, screen: Screen?, apps: Collection<String>): Action {
            val start = text.indexOf('{')
            val end = text.lastIndexOf('}')
            require(start >= 0 && end > start) { "No JSON object in model output" }
            val o = JSONObject(text.substring(start, end + 1))
            val reason = o.optString("reason", "").take(200)
            fun elementId(needEditable: Boolean = false): Int {
                val id = o.getInt("element")
                val e = screen?.element(id) ?: throw IllegalArgumentException("Element $id is not on the screen")
                require(!needEditable || e.editable) { "Element $id is not a text field" }
                return id
            }
            return when (val a = o.getString("action")) {
                "tap" -> Tap(elementId(), reason)
                "long_press" -> LongPress(elementId(), reason)
                "type" -> Type(elementId(true), o.getString("text"), o.optBoolean("submit", false), reason)
                "scroll" -> o.getString("direction").let {
                    require(it in SCROLL_DIRECTIONS) { "Bad scroll direction $it" }; Scroll(it, reason)
                }
                "back" -> Back(reason)
                "home" -> Home(reason)
                "open_app" -> o.getString("app").let {
                    require(it in apps) { "App \"$it\" is not installed" }; OpenApp(it, reason)
                }
                "wait" -> Wait(reason)
                "ask_user" -> AskUser(o.getString("question"), reason)
                "done" -> Done(o.getString("summary"), reason)
                else -> throw IllegalArgumentException("Unknown action $a")
            }
        }
    }
}
