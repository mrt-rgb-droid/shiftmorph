import fs from "node:fs";
import path from "node:path";

const androidMain = path.resolve("app/src-tauri/gen/android/app/src/main");
const manifestPath = path.join(androidMain, "AndroidManifest.xml");
const mainActivityPath = path.join(
  androidMain,
  "java/com/shiftmorph/app/MainActivity.kt"
);

// 1. AndroidManifest.xml -> Paylaş (SEND & SEND_MULTIPLE) Intent Filtreleri
if (!fs.existsSync(manifestPath)) {
  console.error("AndroidManifest.xml bulunamadı:", manifestPath);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, "utf8");
if (!xml.includes("android.intent.action.SEND")) {
  const shareFilters = `
            <!-- ShiftMorph: Android Paylaş (Tekli & Çoklu Dosya) -->
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/pdf" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/csv" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/json" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND_MULTIPLE" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/pdf" />
            </intent-filter>
        </activity>`;

  if (!xml.includes("</activity>")) {
    console.error("</activity> etiketi bulunamadı.");
    process.exit(1);
  }
  xml = xml.replace("</activity>", shareFilters);
  fs.writeFileSync(manifestPath, xml, "utf8");
  console.log("1/2 AndroidManifest.xml Paylaş filtreleri eklendi.");
}

// 2. MainActivity.kt -> Güvenli ContentResolver Share -> WebView Köprüsü
const kotlinBridge = `package com.shiftmorph.app

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : TauriActivity() {
  private var pendingShareJson: String? = null
  private var webViewRef: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    extractShareIntent(intent)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webViewRef = webView
    webView.postDelayed({ deliverPendingShare() }, 700)
    webView.postDelayed({ deliverPendingShare() }, 1800)
  }

  @Suppress("DEPRECATION")
  private fun extractShareIntent(intent: Intent?) {
    if (intent == null) return
    val uris = mutableListOf<Uri>()

    when (intent.action) {
      Intent.ACTION_SEND -> {
        val uri = if (Build.VERSION.SDK_INT >= 33) {
          intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
          intent.getParcelableExtra(Intent.EXTRA_STREAM)
        }
        if (uri != null) uris.add(uri)
      }
      Intent.ACTION_SEND_MULTIPLE -> {
        val list = if (Build.VERSION.SDK_INT >= 33) {
          intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
          intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
        }
        if (list != null) uris.addAll(list)
      }
      else -> return
    }

    if (uris.isEmpty()) return

    val maxBytes = 25 * 1024 * 1024 // 25 MB güvenlik sınırı
    val arr = JSONArray()

    for (uri in uris.take(12)) {
      try {
        val mime = contentResolver.getType(uri) ?: "application/octet-stream"
        val name = queryFileName(uri) ?: "shared_file"
        val bytes = contentResolver.openInputStream(uri)?.use { stream ->
          val data = stream.readBytes()
          if (data.size <= maxBytes) data else null
        } ?: continue

        val obj = JSONObject()
        obj.put("name", name)
        obj.put("mime", mime)
        obj.put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP))
        arr.put(obj)
      } catch (_: Exception) {
        // Okunamayan dosya atlanır, uygulama çökmez
      }
    }

    if (arr.length() > 0) {
      pendingShareJson = arr.toString()
    }
  }

  private fun queryFileName(uri: Uri): String? {
    contentResolver.query(uri, null, null, null, null)?.use { cursor ->
      val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
      if (idx >= 0 && cursor.moveToFirst()) {
        return cursor.getString(idx)
      }
    }
    return uri.lastPathSegment
  }

  private fun deliverPendingShare() {
    val json = pendingShareJson ?: return
    val wv = webViewRef ?: return
    val js = "window.__SHIFTMORPH_PENDING_SHARE__ = $json; window.dispatchEvent(new CustomEvent('shiftmorph-share'));"
    wv.post {
      wv.evaluateJavascript(js, null)
    }
  }
}
`;

if (!fs.existsSync(mainActivityPath)) {
  console.error("MainActivity.kt bulunamadı:", mainActivityPath);
  process.exit(1);
}

fs.writeFileSync(mainActivityPath, kotlinBridge, "utf8");
console.log("2/2 MainActivity.kt Android Paylaş -> WebView köprüsü başarıyla eklendi!");