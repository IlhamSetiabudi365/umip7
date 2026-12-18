// JNI bridge between the app (LlmEngine.kt) and llama.cpp.
// One loaded model per handle. generate() formats the chat with the model's own template,
// reuses the KV cache for the prompt prefix that did not change, and samples greedily under a GBNF grammar.
#include <jni.h>
#include <android/log.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <string>
#include <vector>

#include "ggml-backend.h"
#include "llama.h"

#define TAG "umip7-llm"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, TAG, __VA_ARGS__)

namespace {

struct Engine {
    llama_model *model = nullptr;
    llama_context *ctx = nullptr;
    const llama_vocab *vocab = nullptr;
    std::vector<llama_token> cached;  // tokens currently in the KV cache
    std::atomic<bool> cancel{false};
    std::string stats = "{}";
};

using Clock = std::chrono::steady_clock;

long long ms_since(Clock::time_point t0) {
    return std::chrono::duration_cast<std::chrono::milliseconds>(Clock::now() - t0).count();
}

std::string jstr(JNIEnv *env, jstring s) {
    if (!s) return {};
    const char *c = env->GetStringUTFChars(s, nullptr);
    std::string out(c);
    env->ReleaseStringUTFChars(s, c);
    return out;
}

// Builds the prompt with the model's chat template. Falls back to ChatML if the template is not supported.
std::string format_chat(const llama_model *model, const std::string &system, const std::string &user) {
    llama_chat_message msgs[2] = {{"system", system.c_str()}, {"user", user.c_str()}};
    const char *tmpl = llama_model_chat_template(model, nullptr);
    std::vector<char> buf(2 * (system.size() + user.size()) + 1024);
    int n = llama_chat_apply_template(tmpl, msgs, 2, true, buf.data(), (int32_t) buf.size());
    if (n > (int) buf.size()) {
        buf.resize(n + 1);
        n = llama_chat_apply_template(tmpl, msgs, 2, true, buf.data(), (int32_t) buf.size());
    }
    if (n < 0) {
        LOGI("chat template not supported, using ChatML");
        return "<|im_start|>system\n" + system + "<|im_end|>\n<|im_start|>user\n" + user +
               "<|im_end|>\n<|im_start|>assistant\n";
    }
    return std::string(buf.data(), n);
}

bool tokenize(const llama_vocab *vocab, const std::string &text, std::vector<llama_token> &out) {
    int n = -llama_tokenize(vocab, text.c_str(), (int32_t) text.size(), nullptr, 0, true, true);
    if (n <= 0) return false;
    out.resize(n);
    return llama_tokenize(vocab, text.c_str(), (int32_t) text.size(), out.data(), n, true, true) >= 0;
}

// Feeds tokens[from..] at positions from.., in chunks of n_batch. Logits only for the very last token.
int process(Engine *e, llama_batch_ext *batch, const std::vector<llama_token> &tokens, size_t from) {
    const size_t n_batch = llama_n_batch(e->ctx);
    for (size_t i = from; i < tokens.size(); i += n_batch) {
        if (e->cancel) return 2;
        llama_batch_ext_clear(batch);
        const size_t end = std::min(tokens.size(), i + n_batch);
        for (size_t j = i; j < end; j++) {
            int idx = llama_batch_ext_add_token(batch, 0, tokens[j]);
            llama_pos pos = (llama_pos) j;
            llama_batch_ext_set_pos(batch, idx, &pos);
            if (j == tokens.size() - 1) llama_batch_ext_set_output_logits(batch, idx, true);
        }
        int rc = llama_process(e->ctx, LLAMA_PROCESS_TYPE_DECODE, batch);
        if (rc != 0) return rc;
    }
    return 0;
}

std::string piece(const llama_vocab *vocab, llama_token t) {
    char buf[256];
    int n = llama_token_to_piece(vocab, t, buf, sizeof(buf), 0, false);
    return n > 0 ? std::string(buf, n) : std::string();
}

}  // namespace

extern "C" {

JNIEXPORT void JNICALL
Java_dev_umip7_agent_LlmEngine_nativeInit(JNIEnv *env, jclass, jstring nativeLibDir) {
    std::string dir = jstr(env, nativeLibDir);
    ggml_backend_load_all_from_path(dir.c_str());  // picks the best CPU backend for this device
    llama_backend_init();
    LOGI("backends loaded from %s", dir.c_str());
}

JNIEXPORT jlong JNICALL
Java_dev_umip7_agent_LlmEngine_nativeLoad(JNIEnv *env, jclass, jstring path, jint nCtx, jint nThreads) {
    auto *e = new Engine();
    llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    e->model = llama_model_load_from_file(jstr(env, path).c_str(), mp);
    if (!e->model) { LOGE("model load failed"); delete e; return 0; }
    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = nCtx;
    cp.n_batch = 512;
    cp.n_ubatch = 512;
    cp.n_threads = nThreads;
    cp.n_threads_batch = nThreads;
    e->ctx = llama_init_from_model(e->model, cp);
    if (!e->ctx) { LOGE("context init failed"); llama_model_free(e->model); delete e; return 0; }
    e->vocab = llama_model_get_vocab(e->model);
    llama_set_abort_callback(e->ctx, [](void *data) { return static_cast<Engine *>(data)->cancel.load(); }, e);
    LOGI("model loaded, n_ctx=%d threads=%d", nCtx, nThreads);
    return reinterpret_cast<jlong>(e);
}

// Returns the generated text, or a string starting with "\u0001ERROR:" on failure.
JNIEXPORT jstring JNICALL
Java_dev_umip7_agent_LlmEngine_nativeGenerate(JNIEnv *env, jclass, jlong handle, jstring jsystem,
                                              jstring juser, jstring jgrammar, jint maxTokens) {
    auto *e = reinterpret_cast<Engine *>(handle);
    auto fail = [&](const std::string &msg) { return env->NewStringUTF(("\001ERROR:" + msg).c_str()); };
    if (!e) return fail("model not loaded");
    e->cancel = false;
    const auto t0 = Clock::now();

    std::vector<llama_token> tokens;
    if (!tokenize(e->vocab, format_chat(e->model, jstr(env, jsystem), jstr(env, juser)), tokens))
        return fail("tokenize failed");
    if ((int) tokens.size() + maxTokens > (int) llama_n_ctx(e->ctx))
        return fail("prompt too long: " + std::to_string(tokens.size()) + " tokens");

    // Keep the cached prefix that is identical, drop the rest. Some model types (recurrent/hybrid)
    // cannot drop part of a sequence; then the whole cache is cleared.
    size_t keep = 0;
    while (keep < e->cached.size() && keep < tokens.size() && e->cached[keep] == tokens[keep]) keep++;
    if (keep == tokens.size()) keep--;  // the last prompt token must be processed again to get logits
    llama_memory_t mem = llama_get_memory(e->ctx);
    if (!llama_memory_seq_rm(mem, 0, (llama_pos) keep, -1)) {
        llama_memory_clear(mem, true);
        keep = 0;
    }
    e->cached.assign(tokens.begin(), tokens.begin() + keep);

    llama_batch_ext *batch = llama_batch_ext_init(e->ctx);
    int rc = process(e, batch, tokens, keep);
    if (rc != 0) {
        llama_batch_ext_free(batch);
        llama_memory_clear(mem, true);
        e->cached.clear();
        return fail(e->cancel ? "cancelled" : "decode failed (" + std::to_string(rc) + ")");
    }
    e->cached = tokens;
    const long long prefill_ms = ms_since(t0);

    std::string grammar = jstr(env, jgrammar);
    llama_sampler *smpl = llama_sampler_chain_init(llama_sampler_chain_default_params());
    if (!grammar.empty()) {
        llama_sampler *g = llama_sampler_init_grammar(e->vocab, grammar.c_str(), "root");
        if (!g) { llama_sampler_free(smpl); llama_batch_ext_free(batch); return fail("invalid grammar"); }
        llama_sampler_chain_add(smpl, g);
    }
    llama_sampler_chain_add(smpl, llama_sampler_init_greedy());

    std::string out;
    int generated = 0;
    const auto t1 = Clock::now();
    while (generated < maxTokens && !e->cancel) {
        llama_token t = llama_sampler_sample(smpl, e->ctx, -1);
        if (llama_vocab_is_eog(e->vocab, t)) break;
        out += piece(e->vocab, t);
        generated++;
        llama_batch_ext_clear(batch);
        int idx = llama_batch_ext_add_token(batch, 0, t);
        llama_pos pos = (llama_pos) e->cached.size();
        llama_batch_ext_set_pos(batch, idx, &pos);
        llama_batch_ext_set_output_logits(batch, idx, true);
        if (llama_process(e->ctx, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) break;
        e->cached.push_back(t);
    }
    llama_sampler_free(smpl);
    llama_batch_ext_free(batch);
    if (e->cancel) return fail("cancelled");

    e->stats = "{\"prompt_tokens\":" + std::to_string(tokens.size()) + ",\"reused_tokens\":" +
               std::to_string(keep) + ",\"generated_tokens\":" + std::to_string(generated) +
               ",\"prefill_ms\":" + std::to_string(prefill_ms) + ",\"generate_ms\":" +
               std::to_string(ms_since(t1)) + "}";
    LOGI("%s", e->stats.c_str());
    return env->NewStringUTF(out.c_str());
}

JNIEXPORT jstring JNICALL
Java_dev_umip7_agent_LlmEngine_nativeLastStats(JNIEnv *env, jclass, jlong handle) {
    auto *e = reinterpret_cast<Engine *>(handle);
    return env->NewStringUTF(e ? e->stats.c_str() : "{}");
}

JNIEXPORT void JNICALL
Java_dev_umip7_agent_LlmEngine_nativeCancel(JNIEnv *, jclass, jlong handle) {
    auto *e = reinterpret_cast<Engine *>(handle);
    if (e) e->cancel = true;
}

JNIEXPORT void JNICALL
Java_dev_umip7_agent_LlmEngine_nativeFree(JNIEnv *, jclass, jlong handle) {
    auto *e = reinterpret_cast<Engine *>(handle);
    if (!e) return;
    if (e->ctx) llama_free(e->ctx);
    if (e->model) llama_model_free(e->model);
    delete e;
}

}  // extern "C"
