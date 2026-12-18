package com.openmomo.app

import android.util.Base64
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.WaveReader
import com.k2fsa.sherpa.onnx.getOfflineTtsConfig
import java.io.File

/**
 * OpenmomoVoice — Sherpa-ONNX native voice plugin (spec §6.3).
 *
 * Runs fully on-device; no audio or text ever leaves the phone (spec §6.4).
 * Models are installed under filesDir/models/<packId>/ by the Settings voice
 * manager; this plugin exposes the JS interface `OpenmomoVoice` consumed by
 * src/core/mobile/adapters.ts.
 */
@CapacitorPlugin(name = "OpenmomoVoice")
class OpenmomoVoicePlugin : Plugin() {

    private var tts: OfflineTts? = null
    private var ttsPack: String = ""

    private fun modelsDir(): File = File(context.filesDir, "models")

    @PluginMethod
    fun synthesize(call: PluginCall) {
        val text = call.getString("text") ?: ""
        val packId = call.getString("packId") ?: "default"
        if (text.isEmpty()) {
            call.reject("text is required")
            return
        }
        try {
            val engine = ttsFor(packId) ?: run {
                call.reject("engine_missing: voice pack '$packId' is not installed")
                return
            }
            val gen = engine.generate(text)
            val samples = gen.samples
            val sampleRate = gen.sampleRate
            val wav = floatToWav(samples, sampleRate)
            val ret = JSObject()
            ret.put("wavBase64", Base64.encodeToString(wav, Base64.NO_WRAP))
            ret.put("sampleRate", sampleRate)
            call.resolve(ret)
        } catch (err: Exception) {
            call.reject("TTS failed: ${err.message}", "engine_error", err)
        }
    }

    @PluginMethod
    fun transcribe(call: PluginCall) {
        val audioBase64 = call.getString("audioBase64") ?: ""
        val packId = call.getString("packId") ?: "default"
        if (audioBase64.isEmpty()) {
            call.reject("audioBase64 is required")
            return
        }
        try {
            val packDir = File(modelsDir(), packId)
            val sttDir = File(packDir, "stt")
            if (!sttDir.isDirectory) {
                call.reject("engine_missing: STT pack '$packId' is not installed")
                return
            }
            val tmp = File.createTempFile("openmomo-stt", ".wav", context.cacheDir)
            tmp.writeBytes(Base64.decode(audioBase64, Base64.DEFAULT))
            val samples = WaveReader.readWaveFromFile(tmp.absolutePath)
            tmp.delete()
            // Offline whisper-style recognition via the vendored sherpa API.
            val modelConfig = com.k2fsa.sherpa.onnx.OfflineModelConfig(
                whisper = com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig(
                    encoder = File(sttDir, "encoder.onnx").absolutePath,
                    decoder = File(sttDir, "decoder.onnx").absolutePath,
                ),
                tokens = File(sttDir, "tokens.txt").absolutePath,
                numThreads = 2,
            )
            val recognizer = com.k2fsa.sherpa.onnx.OfflineRecognizer(
                assetManager = null,
                config = com.k2fsa.sherpa.onnx.OfflineRecognizerConfig(
                    featConfig = com.k2fsa.sherpa.onnx.FeatureConfig(
                        sampleRate = 16000,
                        featureDim = 80,
                    ),
                    modelConfig = modelConfig,
                ),
            )
            val stream = recognizer.createStream()
            stream.acceptWaveform(samples.samples, samples.sampleRate)
            recognizer.decode(stream)
            val result = recognizer.getResult(stream)
            stream.release()
            recognizer.release()
            val ret = JSObject()
            ret.put("text", result.text)
            call.resolve(ret)
        } catch (err: Exception) {
            call.reject("STT failed: ${err.message}", "engine_error", err)
        }
    }

    @PluginMethod
    fun listPacks(call: PluginCall) {
        val arr = JSArray()
        val root = modelsDir()
        val ids = root.list() ?: emptyArray()
        for (id in ids) {
            val packDir = File(root, id)
            val obj = JSObject()
            obj.put("id", id)
            obj.put("kind", if (File(packDir, "stt").isDirectory) "stt" else "tts")
            obj.put("installed", packDir.isDirectory)
            arr.put(obj)
        }
        val ret = JSObject()
        ret.put("packs", arr)
        call.resolve(ret)
    }

    private fun ttsFor(packId: String): OfflineTts? {
        if (tts != null && ttsPack == packId) return tts
        val packDir = File(modelsDir(), packId)
        if (!packDir.isDirectory) return null
        val modelFile = packDir.listFiles()?.firstOrNull { it.name.endsWith(".onnx") } ?: return null
        val config = getOfflineTtsConfig(
            modelDir = packDir.absolutePath,
            modelName = modelFile.name,
            lexicon = if (File(packDir, "lexicon.txt").isFile) File(packDir, "lexicon.txt").absolutePath else "",
            numThreads = 2,
        )
        tts = OfflineTts(assetManager = null, config = config)
        ttsPack = packId
        return tts
    }

    /** 16-bit PCM WAV encoder (matches core/voice/manager.ts WAV helpers). */
    private fun floatToWav(samples: FloatArray, sampleRate: Int): ByteArray {
        val n = samples.size
        val buf = ByteArray(44 + n * 2)
        fun putStr(off: Int, s: String) = s.forEachIndexed { i, c -> buf[off + i] = c.code.toByte() }
        fun putInt(off: Int, v: Int) {
            buf[off] = (v and 0xff).toByte(); buf[off + 1] = (v shr 8 and 0xff).toByte()
            buf[off + 2] = (v shr 16 and 0xff).toByte(); buf[off + 3] = (v shr 24 and 0xff).toByte()
        }
        fun putShort(off: Int, v: Int) {
            buf[off] = (v and 0xff).toByte(); buf[off + 1] = (v shr 8 and 0xff).toByte()
        }
        putStr(0, "RIFF"); putInt(4, 36 + n * 2); putStr(8, "WAVE")
        putStr(12, "fmt "); putInt(16, 16); putShort(20, 1); putShort(22, 1)
        putInt(24, sampleRate); putInt(28, sampleRate * 2); putShort(32, 2); putShort(34, 16)
        putStr(36, "data"); putInt(40, n * 2)
        for (i in 0 until n) {
            val v = (samples[i].coerceIn(-1f, 1f) * 32767f).toInt()
            putShort(44 + i * 2, v)
        }
        return buf
    }
}
