package dev.umip7.agent

/**
 * Builds a GBNF grammar for one step, from the current screen and the installed apps.
 * It only limits the *shape* of the answer (valid JSON, element ids that exist, apps that are installed).
 * It never looks at the task, so it cannot steer the model towards any particular task.
 */
object Grammar {
    const val MAX_TEXT = 120

    fun step(screen: Screen, apps: Collection<String>, allowDone: Boolean = true, excluded: Set<Int> = emptySet()): String {
        val ids = screen.elements.filter { it.actionable && it.id !in excluded }.map { it.id }
        val fields = screen.elements.filter { it.editable && it.enabled }.map { it.id }
        val moves = buildList {
            if (ids.isNotEmpty()) { add("tap"); add("longpress") }
            if (fields.isNotEmpty()) add("type")
            addAll(listOf("scroll", "back", "home"))
            if (apps.isNotEmpty()) add("open")
            addAll(listOf("wait", "ask")); if (allowDone) add("done")
        }
        return buildString {
            appendLine("root ::= \"{\" ws move ws \"}\"")
            appendLine("move ::= ${moves.joinToString(" | ")}")
            if (ids.isNotEmpty()) {
                appendLine("tap ::= ${key("action")} \"\\\"tap\\\",\" ws ${key("element")} element")
                appendLine("longpress ::= ${key("action")} \"\\\"long_press\\\",\" ws ${key("element")} element")
                appendLine("element ::= ${ids.joinToString(" | ") { "\"$it\"" }}")
            }
            if (fields.isNotEmpty()) {
                appendLine("type ::= ${key("action")} \"\\\"type\\\",\" ws ${key("element")} field \",\" ws ${key("text")} text \",\" ws ${key("submit")} (\"true\" | \"false\")")
                appendLine("field ::= ${fields.joinToString(" | ") { "\"$it\"" }}")
            }
            appendLine("scroll ::= ${key("action")} \"\\\"scroll\\\",\" ws ${key("direction")} (${Action.SCROLL_DIRECTIONS.joinToString(" | ") { quoted(it) }})")
            appendLine("back ::= ${key("action")} \"\\\"back\\\"\"")
            appendLine("home ::= ${key("action")} \"\\\"home\\\"\"")
            if (apps.isNotEmpty()) {
                appendLine("open ::= ${key("action")} \"\\\"open_app\\\",\" ws ${key("app")} app")
                appendLine("app ::= ${apps.joinToString(" | ") { quoted(it) }}")
            }
            appendLine("wait ::= ${key("action")} \"\\\"wait\\\"\"")
            appendLine("ask ::= ${key("action")} \"\\\"ask_user\\\",\" ws ${key("question")} text")
            appendLine("done ::= ${key("action")} \"\\\"done\\\",\" ws ${key("summary")} text")
            appendLine("text ::= \"\\\"\" char{1,$MAX_TEXT} \"\\\"\"")
            appendLine(CHAR)
            appendLine("ws ::= \" \"?")
        }
    }

    /** Grammar for the yes/no check that runs when the model says the task is done. */
    const val YES_NO = "root ::= \"yes\" | \"no\""

    /** Grammar for the one-sentence plan shown to the user before anything runs. */
    fun plan(): String = buildString {
        appendLine("root ::= \"{\" ws \"\\\"plan\\\":\" ws plan ws \"}\"")
        appendLine("plan ::= \"\\\"\" char{1,200} \"\\\"\"")
        appendLine(CHAR)
        appendLine("ws ::= \" \"?")
    }

    private const val CHAR = "char ::= [^\"\\\\\\x00-\\x1f] | \"\\\\\" [\"\\\\/nt]"

    private fun key(name: String) = "\"\\\"$name\\\":\" ws"

    /** A GBNF string literal that matches the JSON string "value". */
    fun quoted(value: String): String {
        val json = buildString {
            for (c in value) when (c) {
                '"' -> append("\\\""); '\\' -> append("\\\\")
                '\n' -> append("\\n"); '\t' -> append("\\t")
                else -> if (c.code >= 0x20) append(c)
            }
        }
        val gbnf = ("\"" + json + "\"").replace("\\", "\\\\").replace("\"", "\\\"")
        return "\"$gbnf\""
    }
}
