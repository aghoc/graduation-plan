#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;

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

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_export_file])
        .run(tauri::generate_context!())
        .expect("error while running graduation planner");
}
