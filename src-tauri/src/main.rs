#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::process::Command;

const ALLOWED_UPDATE_URL_PREFIX: &str = "https://github.com/aghoc/graduation-plan/";

#[tauri::command]
fn save_export_file(
    default_name: String,
    filter_name: String,
    extensions: Vec<String>,
    contents: Vec<u8>,
) -> Result<Option<String>, String> {
    let ext_refs: Vec<&str> = extensions.iter().map(String::as_str).collect();
    let mut dialog = rfd::FileDialog::new().set_file_name(&default_name);
    if !ext_refs.is_empty() {
        dialog = dialog.add_filter(&filter_name, &ext_refs);
    }
    let Some(path) = dialog.save_file() else {
        return Ok(None);
    };
    fs::write(&path, contents).map_err(|err| format!("파일 저장 실패: {err}"))?;
    Ok(Some(path.display().to_string()))
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    if !url.starts_with(ALLOWED_UPDATE_URL_PREFIX)
        || url.chars().any(|ch| ch.is_whitespace() || ch.is_control() || matches!(ch, '"' | '\'' | '<' | '>'))
    {
        return Err("허용되지 않은 외부 주소예요.".into());
    }

    #[cfg(target_os = "macos")]
    let spawn_result = Command::new("open").arg(&url).spawn();

    #[cfg(target_os = "windows")]
    let spawn_result = Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", &url])
        .spawn();

    #[cfg(all(unix, not(target_os = "macos")))]
    let spawn_result = Command::new("xdg-open").arg(&url).spawn();

    spawn_result
        .map(|_| ())
        .map_err(|err| format!("브라우저 열기 실패: {err}"))
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_export_file, open_external_url])
        .run(tauri::generate_context!())
        .expect("error while running graduation planner");
}
