package dev.umip7.agent

/** One numbered thing on the screen that the model can refer to. Plain data, so it can be unit-tested. */
data class Element(
    val id: Int,
    val label: String,
    val type: String,
    val clickable: Boolean = false,
    val longClickable: Boolean = false,
    val editable: Boolean = false,
    val scrollable: Boolean = false,
    val checked: Boolean? = null,
    val selected: Boolean = false,
    val focused: Boolean = false,
    val enabled: Boolean = true,
    val centerX: Int = 0,
    val centerY: Int = 0,
) {
    val actionable get() = enabled && (clickable || longClickable || editable || checked != null)
}

/** What the agent sees in one step. */
data class Screen(
    val app: String,
    val appLabel: String,
    val width: Int,
    val height: Int,
    val elements: List<Element>,
) {
    fun element(id: Int) = elements.firstOrNull { it.id == id }
}
