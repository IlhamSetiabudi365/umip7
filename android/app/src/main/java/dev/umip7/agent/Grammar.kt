package dev.umip7.agent

/**
 * Builds a GBNF grammar for one step, from the current screen and the installed apps.
 * It only limits the *shape* of the answer (valid JSON, element ids that exist, apps that are installed).
 * It never looks at the task, so it cannot steer the model towards any particular task.
 */
object Grammar {
    const val MAX_TEXT = 120

    /**
     * `blocked`: keys of moves (see [Action.key]) that would only repeat something that changed nothing or was denied.
     * `allowDone` / `allowAsk`: switched off by the loop's general guards (see Agent).
     */
    fun step(
        screen: Screen, apps: Collection<String>, allowDone: Boolean = true, blocked: Set<String> = emptySet(),
        allowAsk: Boolean = true,
    ): String {
        val actionable = screen.elements.filter { it.actionable }.map { it.id }
        val taps = actionable.filter { "tap:$it" !in blocked }
        val presses = actionable.filter { "long_press:$it" !in blocked }
        val fields = screen.elements.filter { it.editable && it.enabled }.map { it.id }
        val scrolls = Action.SCROLL_DIRECTIONS.filter { "scroll:$it" !in blocked }
        val openable = apps.filter { "open_app:$it" !in blocked }
        val moves = buildList {
            if (taps.isNotEmpty()) add("tap")
            if (presses.isNotEmpty()) add("longpress")
            if (fields.isNotEmpty()) add("type")
            if (scrolls.isNotEmpty()) add("scroll")
            if ("back" !in blocked) add("back")
            if ("home" !in blocked) add("home")
            if (openable.isNotEmpty()) add("open")
            if ("wait" !in blocked) add("wait")
            if (allowAsk) add("ask")
            if (allowDone) add("done")
        }.ifEmpty { listOf("done") }  // nothing left to try: the only honest answer is to stop
        return buildString {
            appendLine("root ::= \"{\" ws move ws \"}\"")
            appendLine("move ::= ${moves.joinToString(" | ")}")
            if (taps.isNotEmpty()) {
                appendLine("tap ::= ${key("action")} \"\\\"tap\\\",\" ws ${key("element")} (${taps.joinToString(" | ") { "\"$it\"" }})")
            }
            if (presses.isNotEmpty()) {
                appendLine("longpress ::= ${key("action")} \"\\\"long_press\\\",\" ws ${key("element")} (${presses.joinToString(" | ") { "\"$it\"" }})")
            }
            if (fields.isNotEmpty()) {
                appendLine("type ::= ${key("action")} \"\\\"type\\\",\" ws ${key("element")} field \",\" ws ${key("text")} text \",\" ws ${key("submit")} (\"true\" | \"false\")")
                appendLine("field ::= ${fields.joinToString(" | ") { "\"$it\"" }}")
            }
            if (scrolls.isNotEmpty()) {
                appendLine("scroll ::= ${key("action")} \"\\\"scroll\\\",\" ws ${key("direction")} (${scrolls.joinToString(" | ") { quoted(it) }})")
            }
            appendLine("back ::= ${key("action")} \"\\\"back\\\"\"")
            appendLine("home ::= ${key("action")} \"\\\"home\\\"\"")
            if (openable.isNotEmpty()) {
                appendLine("open ::= ${key("action")} \"\\\"open_app\\\",\" ws ${key("app")} app")
                appendLine("app ::= ${openable.joinToString(" | ") { quoted(it) }}")
            }
            appendLine("wait ::= ${key("action")} \"\\\"wait\\\"\"")
            appendLine("ask ::= ${key("action")} \"\\\"ask_user\\\",\" ws ${key("question")} sentence")
            appendLine("done ::= ${key("action")} \"\\\"done\\\",\" ws ${key("summary")} sentence")
            appendLine("text ::= \"\\\"\" char{1,$MAX_TEXT} \"\\\"\"")
            appendLine(SENTENCE)
            appendLine(CHAR)
            appendLine("ws ::= \" \"?")
        }
    }

    /** Grammar for the yes/no check that runs when the model says the task is done. */
    const val YES_NO = "root ::= \"yes\" | \"no\""

    /** The check as two short lines, then the answer. */
    const val BRIEF_YES_NO = "root ::= \"Goal: \" w \"\\nNow: \" w \"\\nAnswer: \" (\"yes\" | \"no\")\n" +
        "w ::= [A-Za-z0-9] [^\\n]{0,80}"

    /** The same yes/no check for a thinking model: free reasoning (no tags inside), then the answer. */
    const val THINK_YES_NO = "root ::= [^<]+ \"</think>\" [ \\n]* (\"yes\" | \"no\")"

    /** Grammar for the one-sentence plan shown to the user before anything runs. */
    fun plan(apps: Collection<String>): String = buildString {
        appendLine("root ::= \"{\" ws \"\\\"plan\\\":\" ws sentence \",\" ws \"\\\"app\\\":\" ws app ws \"}\"")
        appendLine("app ::= " + (apps + NO_APP).joinToString(" | ") { quoted(it) })
        appendLine(SENTENCE)
        appendLine("ws ::= \" \"?")
    }

    /** The plan's answer when no installed app fits the task. */
    const val NO_APP = "none"

    /**
     * Questions and summaries are plain words: each word starts with a letter or digit and words are separated by
     * single spaces. Small models can fall into loops of punctuation; this shape rules those out.
     */
    private const val SENTENCE = "sentence ::= \"\\\"\" word (\" \" word){0,24} \"\\\"\"\n" +
        "word ::= [A-Za-z0-9] [A-Za-z0-9.,:;?!@+'/()%-]{0,23}"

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
