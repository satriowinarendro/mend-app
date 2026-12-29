package dev.mend.reminders

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.CharBuffer
import java.nio.charset.CodingErrorAction
import java.nio.charset.StandardCharsets
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val MAX_BYTES = 4 * 1024 * 1024
private class DocumentContract : AppContextActivityResultContract<Boolean, Uri?> {
  override fun createIntent(context: Context, input: Boolean): Intent {
    val intent = Intent(if (input) Intent.ACTION_CREATE_DOCUMENT else Intent.ACTION_OPEN_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType("application/json")
      .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
    if (input) intent.putExtra(Intent.EXTRA_TITLE, "mend-backup.json")
    return intent
  }
  override fun parseResult(input: Boolean, resultCode: Int, intent: Intent?): Uri? =
    if (resultCode == Activity.RESULT_OK && intent?.data?.scheme == "content") intent.data else null
}
private object DocumentHandles {
  private val handles = mutableMapOf<String, Pair<Uri, Boolean>>()
  @Synchronized fun add(uri: Uri, create: Boolean): String {
    // A new picker invalidates abandoned handles, including those from a previous UI session.
    handles.clear()
    val id = UUID.randomUUID().toString()
    handles[id] = Pair(uri, create)
    return id
  }
  @Synchronized fun take(id: String, create: Boolean): Uri {
    val pair = handles.remove(id) ?: throw IllegalStateException("File unavailable")
    if (pair.second != create) throw IllegalStateException("File unavailable")
    return pair.first
  }
  @Synchronized fun release(id: String) { handles.remove(id) }
}

class MendStorageModule : Module() {
  private lateinit var picker: AppContextActivityResultLauncher<Boolean, Uri?>
  private fun context(): Context = appContext.reactContext?.applicationContext
    ?: throw IllegalStateException("Storage unavailable")
  override fun definition() = ModuleDefinition {
    Name("MendStorage")
    RegisterActivityContracts {
      picker = registerForActivityResult(DocumentContract())
    }
    AsyncFunction("pick") Coroutine { create: Boolean ->
      val uri = picker.launch(create)
      if (uri == null) null else DocumentHandles.add(uri, create)
    }
    AsyncFunction("read") Coroutine { handle: String ->
      val resolver = context().contentResolver
      val uri = DocumentHandles.take(handle, false)
      withContext(Dispatchers.IO) {
        try {
          val output = ByteArrayOutputStream()
          val input = resolver.openInputStream(uri) ?: throw IllegalStateException("File unavailable")
          input.use {
            val buffer = ByteArray(8192)
            while (true) {
              val count = it.read(buffer)
              if (count == -1) break
              if (count == 0) continue
              if (output.size() + count > MAX_BYTES) throw IllegalStateException("File unavailable")
              output.write(buffer, 0, count)
            }
          }
          StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
            .decode(ByteBuffer.wrap(output.toByteArray())).toString()
        } catch (e: Exception) { throw IllegalStateException("File unavailable") }
      }
    }
    AsyncFunction("write") Coroutine { handle: String, value: String ->
      val resolver = context().contentResolver
      val uri = DocumentHandles.take(handle, true)
      withContext(Dispatchers.IO) {
        try {
          if (value.length > MAX_BYTES) throw IllegalStateException("File unavailable")
          val encoded = StandardCharsets.UTF_8.newEncoder().onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT).encode(CharBuffer.wrap(value))
          if (encoded.remaining() > MAX_BYTES) throw IllegalStateException("File unavailable")
          val bytes = ByteArray(encoded.remaining()); encoded.get(bytes)
          val output = resolver.openOutputStream(uri, "wt") ?: throw IllegalStateException("File unavailable")
          output.use { it.write(bytes); it.flush() }
        } catch (e: Exception) { throw IllegalStateException("File unavailable") }
      }
    }
    Function("release") { handle: String -> DocumentHandles.release(handle) }
    AsyncFunction("storageRecords") {
      val prefs = context().getSharedPreferences("SecureStore", Context.MODE_PRIVATE)
      fun has(key: String) = prefs.contains("key_v1-$key") || prefs.contains(key)
      listOf(has("foundation.database.state"), has("foundation.database.key"),
        has("mend.database.key.a"), has("mend.database.key.b"))
    }
    AsyncFunction("readMarker") {
      synchronized(ReminderDelivery.LOCK) { StorageMarker(context()).read() }
    }
    AsyncFunction("writeMarker") { value: String ->
      synchronized(ReminderDelivery.LOCK) { StorageMarker(context()).write(value) }
    }
    AsyncFunction("clearMarker") {
      synchronized(ReminderDelivery.LOCK) { StorageMarker(context()).clear() }
    }
    AsyncFunction("resetDelivery") {
      synchronized(ReminderDelivery.LOCK) { ReminderDelivery.resetForLifecycle(context()) }
    }
    AsyncFunction("hasAppLockMarker") {
      synchronized(ReminderDelivery.LOCK) { AppLockMarker(context()).required() }
    }
    AsyncFunction("setAppLockMarker") {
      synchronized(ReminderDelivery.LOCK) { AppLockMarker(context()).set() }
    }
    AsyncFunction("clearAppLockMarker") {
      synchronized(ReminderDelivery.LOCK) { AppLockMarker(context()).clear() }
    }
  }
}
