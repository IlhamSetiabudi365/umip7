package dev.umip7.agent

/**
 * Per-model settings: how a model answers best, never anything about a task.
 * Chosen by measuring each model on check cases built from tasks that are NOT in the benchmark or the
 * hidden set (see knowledge/study/agent/model-benchmark.md). A model not listed here gets the defaults.
 */
object ModelProfile {
    enum class CheckStyle {
        /** Reason freely in the model's think block first, then yes/no. Only for models with a thinking mode. */
        THINK,
        /** "Goal: ... / Now: ... / Answer: yes|no": a short, fixed shape, fast on any model. */
        BRIEF,
    }

    fun checkStyle(modelFile: String, canThink: Boolean): CheckStyle =
        if (canThink && modelFile.startsWith("MiniCPM", ignoreCase = true)) CheckStyle.THINK else CheckStyle.BRIEF
}
