package dev.umip7.agent

/** Safety rules. General: about the kind of move, never about a task. */
object Policy {
    const val MAX_STEPS = 15
    const val MAX_MILLIS = 10 * 60 * 1000L

    // Touching something with one of these words needs the user's approval first.
    private val SENSITIVE = Regex(
        "\\b(send|sent|call|dial|pay|payment|buy|purchase|order|checkout|check out|subscribe|delete|remove|erase|" +
            "reset|uninstall|post|publish|share|transfer|confirm|accept|allow|grant|sign in|log in|login|sign out|" +
            "log out|factory|format)\\b",
        RegexOption.IGNORE_CASE,
    )

    fun isSensitiveLabel(label: String) = SENSITIVE.containsMatchIn(label)

    /** Why this move needs approval, or null if it doesn't. */
    fun approvalReason(action: Action, screen: Screen): String? {
        val label = when (action) {
            is Action.Tap -> screen.element(action.element)?.label
            is Action.LongPress -> screen.element(action.element)?.label
            is Action.Type -> if (action.submit) screen.element(action.element)?.label ?: "" else null
            else -> null
        } ?: return null
        return when {
            isSensitiveLabel(label) -> "it touches \"${label.take(40)}\""
            action is Action.Type && isSensitiveLabel(action.text) -> "the text looks like it sends or confirms something"
            else -> null
        }
    }
}
