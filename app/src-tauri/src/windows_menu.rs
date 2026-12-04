use winreg::HKCU;

const MENU_KEY: &str = r"Software\Classes\*\shell\ShiftMorph";

/// Yönetici (UAC) izni gerektirmeden HKCU üzerinden Windows sağ tık menüsünü günceller.
/// `shift_only = true` ise `Extended` anahtarı eklenir ve sadece Shift + Sağ Tık ile görünür.
pub fn sync_context_menu(enabled: bool, shift_only: bool) -> Result<String, String> {
    if !enabled {
        let _ = HKCU.delete_subkey_all(MENU_KEY);
        return Ok("Windows sağ tık menüsü kaldırıldı.".into());
    }

    let exe_path = std::env::current_exe()
        .map_err(|e| format!("Uygulama yolu bulunamadı: {e}"))?;
    let exe_str = exe_path.to_string_lossy();

    let (key, _) = HKCU
        .create_subkey(MENU_KEY)
        .map_err(|e| format!("Kayıt defteri yazılamadı: {e}"))?;

    key.set_value("", &"ShiftMorph ile Dönüştür")
        .map_err(|e| format!("Menü adı yazılamadı: {e}"))?;
    key.set_value("Icon", &format!("\"{exe_str}\",0"))
        .map_err(|e| format!("Menü ikonu yazılamadı: {e}"))?;

    if shift_only {
        key.set_value("Extended", &"")
            .map_err(|e| format!("Extended anahtarı ayarlanamadı: {e}"))?;
    } else {
        let _ = key.delete_value("Extended");
    }

    let (cmd_key, _) = key
        .create_subkey("command")
        .map_err(|e| format!("Komut anahtarı oluşturulamadı: {e}"))?;
    cmd_key
        .set_value("", &format!("\"{exe_str}\" \"%1\""))
        .map_err(|e| format!("Komut yolu yazılamadı: {e}"))?;

    if shift_only {
        Ok("Sadece Shift + Sağ Tık menüsü aktif edildi (UAC gerekmedi).".into())
    } else {
        Ok("Normal Sağ Tık menüsü aktif edildi (UAC gerekmedi).".into())
    }
}