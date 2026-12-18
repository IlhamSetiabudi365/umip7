package dev.umip7.agent

import android.content.Context
import android.content.Intent

/** The launcher apps installed on this phone, read at runtime. There is no built-in app list. */
class Apps(private val context: Context) {
    /** App name shown to the model -> package name. */
    val byName: Map<String, String> = load()
    val names: List<String> get() = byName.keys.toList()

    private fun load(): Map<String, String> {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val result = linkedMapOf<String, String>()
        pm.queryIntentActivities(intent, 0)
            .map { it.loadLabel(pm).toString().trim() to it.activityInfo.packageName }
            .filter { (name, pkg) -> name.isNotEmpty() && pkg != context.packageName }
            .sortedBy { it.first.lowercase() }
            .forEach { (name, pkg) ->
                // Two apps with the same name: keep both, told apart by their package.
                val key = if (result.containsKey(name)) "$name ($pkg)" else name
                result[key] = pkg
            }
        return result
    }

    fun launch(name: String): Boolean {
        val pkg = byName[name] ?: return false
        val intent = context.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
        context.startActivity(intent)
        return true
    }

    fun labelOf(pkg: String): String =
        byName.entries.firstOrNull { it.value == pkg }?.key ?: if (pkg.contains("launcher")) "Home screen" else pkg
}
