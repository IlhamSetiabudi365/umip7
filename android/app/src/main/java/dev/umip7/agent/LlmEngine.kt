package dev.umip7.agent

import java.io.File

/** The on-device model, run by llama.cpp through JNI. One model loaded at a time. */
class LlmEngine private constructor(private var handle: Long, val modelFile: File) {

    class Failure(message: String) : Exception(message)

    /** Blocking: call from a background thread. Returns the model's text, constrained by [grammar]. */
    fun generate(system: String, user: String, grammar: String, maxTokens: Int): String {
        check(handle != 0L) { "Model is closed" }
        val out = nativeGenerate(handle, system, user, grammar, maxTokens)
        if (out.startsWith("\u0001ERROR:")) throw Failure(out.removePrefix("\u0001ERROR:"))
        return out
    }

    /** Token counts and timings of the last generate() call, as JSON. */
    fun lastStats(): String = if (handle != 0L) nativeLastStats(handle) else "{}"

    fun cancel() { if (handle != 0L) nativeCancel(handle) }

    fun close() { if (handle != 0L) nativeFree(handle); handle = 0L }

    companion object {
        init { System.loadLibrary("umip7_llm") }
        private var initialised = false

        @Synchronized
        fun load(nativeLibDir: String, model: File, contextTokens: Int = 4096): LlmEngine {
            if (!initialised) { nativeInit(nativeLibDir); initialised = true }
            val threads = Runtime.getRuntime().availableProcessors().coerceIn(1, 4)
            val h = nativeLoad(model.absolutePath, contextTokens, threads)
            if (h == 0L) throw Failure("Could not load ${model.name}. It may be too big for this phone's memory, or not a GGUF model.")
            return LlmEngine(h, model)
        }

        @JvmStatic private external fun nativeInit(nativeLibDir: String)
        @JvmStatic private external fun nativeLoad(path: String, nCtx: Int, nThreads: Int): Long
        @JvmStatic private external fun nativeGenerate(h: Long, system: String, user: String, grammar: String, maxTokens: Int): String
        @JvmStatic private external fun nativeLastStats(h: Long): String
        @JvmStatic private external fun nativeCancel(h: Long)
        @JvmStatic private external fun nativeFree(h: Long)
    }
}
