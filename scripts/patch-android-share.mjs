import fs from "node:fs";
import path from "node:path";

const androidMain = path.resolve("app/src-tauri/gen/android/app/src/main");
const manifestPath = path.join(androidMain, "AndroidManifest.xml");
const valuesDir = path.join(androidMain, "res/values");
const stylesPath = path.join(valuesDir, "styles_shiftmorph.xml");
const javaPkgDir = path.join(androidMain, "java/com/shiftmorph/app");
const mainActivityPath = path.join(javaPkgDir, "MainActivity.kt");
const shareActivityPath = path.join(javaPkgDir, "ShareActivity.kt");

if (!fs.existsSync(manifestPath)) {
  console.error("AndroidManifest.xml bulunamadı:", manifestPath);
  process.exit(1);
}

// 1. Şeffaf Alt Panel (Bottom Sheet) teması
fs.mkdirSync(valuesDir, { recursive: true });
const translucentThemeXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.ShiftMorph.Translucent" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:windowIsTranslucent">true</item>
        <item name="android:windowBackground">@android:color/transparent</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:backgroundDimEnabled">true</item>
        <item name="android:backgroundDimAmount">0.55</item>
        <item name="android:windowNoTitle">true</item>
    </style>
</resources>
`;
fs.writeFileSync(stylesPath, translucentThemeXml, "utf8");
console.log("1/3 styles_shiftmorph.xml (şeffaf alt panel teması) oluşturuldu.");

// 2. AndroidManifest.xml -> Ayrı ShareActivity (uygulamayı tam ekran açmadan alt panel açar)
let xml = fs.readFileSync(manifestPath, "utf8");
if (!xml.includes(".ShareActivity")) {
  const shareActivityXml = `
        <!-- ShiftMorph: Şeffaf Android Paylaş Alt Paneli -->
        <activity
            android:name=".ShareActivity"
            android:exported="true"
            android:excludeFromRecents="true"
            android:launchMode="singleTask"
            android:theme="@style/Theme.ShiftMorph.Translucent"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode">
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
                <data android:mimeType="text/plain" />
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
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/octet-stream" />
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
        </activity>
    </application>`;

  if (!xml.includes("</application>")) {
    console.error("</application> etiketi bulunamadı.");
    process.exit(1);
  }
  xml = xml.replace("</application>", shareActivityXml);
  fs.writeFileSync(manifestPath, xml, "utf8");
  console.log("2/3 AndroidManifest.xml içine ShareActivity eklendi.");
}

// 3. MainActivity.kt + ShareActivity.kt -> Güçlü JS Köprüsü (Share + MediaStore Kaydet + SAF Yer Seç + Aç/Paylaş)
const mainActivityKt = `package com.shiftmorph.app

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

open class MainActivity : TauriActivity() {
  open val shareSheetOnly: Boolean = false

  private val pendingShares = mutableListOf<JSONObject>()
  private var webViewRef: WebView? = null

  // SAF (Yer Seç / Farklı Kaydet) için bekleyen veri
  private var pendingPickerBytes: ByteArray? = null
  private var pendingPickerName: String? = null
  private var pendingPickerMime: String? = null

  companion object {
    private const val REQ_CREATE_DOCUMENT = 9412
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    extractShareIntent(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    extractShareIntent(intent)
    notifyWebViewShare()
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webViewRef = webView
    if (shareSheetOnly) {
      webView.setBackgroundColor(Color.TRANSPARENT)
    }
    webView.addJavascriptInterface(ShiftMorphBridge(), "ShiftMorphAndroid")
    if (pendingShares.isNotEmpty()) {
      webView.postDelayed({ notifyWebViewShare() }, 400)
    }
  }

  private fun notifyWebViewShare() {
    val wv = webViewRef ?: return
    wv.post {
      wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('shiftmorph-share'));", null)
    }
  }

  @Suppress("DEPRECATION")
  private fun extractShareIntent(intent: Intent?) {
    if (intent == null) return
    val action = intent.action ?: return
    if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return

    val uris = linkedSetOf<Uri>()

    if (action == Intent.ACTION_SEND) {
      val uri = if (Build.VERSION.SDK_INT >= 33) {
        intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
      } else {
        intent.getParcelableExtra(Intent.EXTRA_STREAM)
      }
      if (uri != null) uris.add(uri)
    } else if (action == Intent.ACTION_SEND_MULTIPLE) {
      val list = if (Build.VERSION.SDK_INT >= 33) {
        intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
      } else {
        intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
      }
      if (list != null) uris.addAll(list)
    }

    // WhatsApp / Galeri / Dosyalar bazen URI'yi clipData ile gönderir
    val clip = intent.clipData
    if (clip != null) {
      for (i in 0 until clip.itemCount) {
        val u = clip.getItemAt(i)?.uri
        if (u != null) uris.add(u)
      }
    }

    if (uris.isEmpty()) return

    val sharedDir = File(cacheDir, "shiftmorph_shared")
    sharedDir.mkdirs()

    val maxBytes = 64 * 1024 * 1024 // 64 MB güvenlik sınırı
    synchronized(pendingShares) {
      for (uri in uris.take(15)) {
        try {
          val mime = contentResolver.getType(uri) ?: "application/octet-stream"
          val rawName = queryFileName(uri) ?: "shared_file"
          val safeName = rawName.replace(Regex("[^a-zA-Z0-9._\\-ğüşöçıİĞÜŞÖÇ ]"), "_")
          val outFile = File(sharedDir, "\${System.currentTimeMillis()}_\$safeName")

          val copied = contentResolver.openInputStream(uri)?.use { input ->
            val data = input.readBytes()
            if (data.size <= maxBytes) {
              outFile.writeBytes(data)
              true
            } else {
              false
            }
          } ?: false

          if (copied) {
            val obj = JSONObject()
            obj.put("name", rawName)
            obj.put("mime", mime)
            obj.put("path", outFile.absolutePath)
            pendingShares.add(obj)
          }
        } catch (_: Exception) {
          // Okunamayan URI atlanır
        }
      }
    }
  }

  private fun queryFileName(uri: Uri): String? {
    try {
      contentResolver.query(uri, null, null, null, null)?.use { cursor ->
        val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        if (idx >= 0 && cursor.moveToFirst()) {
          val n = cursor.getString(idx)
          if (!n.isNullOrBlank()) return n
        }
      }
    } catch (_: Exception) {}
    return uri.lastPathSegment?.substringAfterLast('/')
  }

  @Deprecated("Deprecated in Java")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode == REQ_CREATE_DOCUMENT) {
      val bytes = pendingPickerBytes
      val name = pendingPickerName ?: "dosya"
      val mime = pendingPickerMime ?: "application/octet-stream"
      pendingPickerBytes = null
      pendingPickerName = null
      pendingPickerMime = null

      val resObj = JSONObject()
      if (resultCode == Activity.RESULT_OK && data?.data != null && bytes != null) {
        val uri = data.data!!
        try {
          contentResolver.openOutputStream(uri)?.use { out ->
            out.write(bytes)
            out.flush()
          }
          resObj.put("ok", true)
          resObj.put("uri", uri.toString())
          resObj.put("mime", mime)
          resObj.put("displayPath", queryFileName(uri) ?: name)
        } catch (e: Exception) {
          resObj.put("ok", false)
          resObj.put("error", e.message ?: "Kaydedilemedi")
        }
      } else {
        resObj.put("ok", false)
        resObj.put("cancelled", true)
      }

      val jsPayload = JSONObject.quote(resObj.toString())
      webViewRef?.post {
        webViewRef?.evaluateJavascript(
          "window.dispatchEvent(new CustomEvent('shiftmorph-save-result', { detail: JSON.parse(\$jsPayload) }));",
          null
        )
      }
    }
  }

  inner class ShiftMorphBridge {
    @JavascriptInterface
    fun isShareMode(): Boolean = shareSheetOnly

    @JavascriptInterface
    fun finishShare() {
      runOnUiThread { finish() }
    }

    @JavascriptInterface
    fun consumePendingShares(): String {
      synchronized(pendingShares) {
        val arr = JSONArray()
        for (item in pendingShares) {
          arr.put(item)
        }
        pendingShares.clear()
        return arr.toString()
      }
    }

    @JavascriptInterface
    fun saveToDownloads(fileName: String, mimeType: String, base64Data: String): String {
      val res = JSONObject()
      try {
        val bytes = Base64.decode(base64Data, Base64.DEFAULT)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, fileName)
            put(MediaStore.Downloads.MIME_TYPE, mimeType)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/ShiftMorph")
            put(MediaStore.Downloads.IS_PENDING, 1)
          }
          val resolver = contentResolver
          val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw Exception("MediaStore kaydı oluşturulamadı")

          resolver.openOutputStream(uri)?.use { out ->
            out.write(bytes)
            out.flush()
          } ?: throw Exception("Çıktı akışı açılamadı")

          values.clear()
          values.put(MediaStore.Downloads.IS_PENDING, 0)
          resolver.update(uri, values, null, null)

          val savedName = queryFileName(uri) ?: fileName
          res.put("ok", true)
          res.put("uri", uri.toString())
          res.put("mime", mimeType)
          res.put("displayPath", "Download/ShiftMorph/\$savedName")
        } else {
          @Suppress("DEPRECATION")
          val dir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            "ShiftMorph"
          )
          dir.mkdirs()
          val outFile = File(dir, fileName)
          FileOutputStream(outFile).use { it.write(bytes) }
          res.put("ok", true)
          res.put("uri", Uri.fromFile(outFile).toString())
          res.put("mime", mimeType)
          res.put("displayPath", "Download/ShiftMorph/\${outFile.name}")
        }
      } catch (e: Exception) {
        res.put("ok", false)
        res.put("error", e.message ?: "Kaydetme hatası")
      }
      return res.toString()
    }

    @JavascriptInterface
    fun saveWithPicker(fileName: String, mimeType: String, base64Data: String) {
      try {
        pendingPickerBytes = Base64.decode(base64Data, Base64.DEFAULT)
        pendingPickerName = fileName
        pendingPickerMime = mimeType
        runOnUiThread {
          val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = mimeType
            putExtra(Intent.EXTRA_TITLE, fileName)
          }
          @Suppress("DEPRECATION")
          startActivityForResult(intent, REQ_CREATE_DOCUMENT)
        }
      } catch (_: Exception) {}
    }

    @JavascriptInterface
    fun openUri(uriString: String, mimeType: String): Boolean {
      return try {
        val uri = Uri.parse(uriString)
        val intent = Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(uri, mimeType)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(Intent.createChooser(intent, "Dosyayı Aç"))
        true
      } catch (_: Exception) {
        false
      }
    }

    @JavascriptInterface
    fun shareUri(uriString: String, mimeType: String): Boolean {
      return try {
        val uri = Uri.parse(uriString)
        val intent = Intent(Intent.ACTION_SEND).apply {
          type = mimeType
          putExtra(Intent.EXTRA_STREAM, uri)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivity(Intent.createChooser(intent, "Paylaş"))
        true
      } catch (_: Exception) {
        false
      }
    }
  }
}
`;

const shareActivityKt = `package com.shiftmorph.app

class ShareActivity : MainActivity() {
  override val shareSheetOnly: Boolean = true
}
`;

if (!fs.existsSync(mainActivityPath)) {
  console.error("MainActivity.kt bulunamadı:", mainActivityPath);
  process.exit(1);
}

fs.writeFileSync(mainActivityPath, mainActivityKt, "utf8");
fs.writeFileSync(shareActivityPath, shareActivityKt, "utf8");
console.log("3/3 MainActivity.kt ve ShareActivity.kt başarıyla yazıldı!");
