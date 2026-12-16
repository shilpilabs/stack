#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod clips;
mod images;
mod sys;
mod tools;
use std::{collections::HashMap, path::PathBuf, sync::{atomic::{AtomicBool, AtomicU64, Ordering}, Arc, Mutex}, time::{SystemTime, UNIX_EPOCH}};
use tauri::{image::Image, menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem}, tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent}, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const DEFAULT_HOTKEY: &str = "ctrl+shift+space";

fn now_ms() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }

fn show(app: &tauri::AppHandle) {
    let Some(w) = app.get_webview_window("main") else { return };
    let _ = w.unminimize(); let _ = w.center(); let _ = w.show(); let _ = w.set_focus();
    let _ = app.emit("shown", ());
}
fn toggle(app: &tauri::AppHandle) {
    let Some(w) = app.get_webview_window("main") else { return };
    if w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false) { let _ = w.hide(); } else { show(app); }
}

/// The registered global shortcut ("" if none: the OS refused it). Persisted in `hotkey.txt`.
struct Hotkey { current: Mutex<String>, file: PathBuf }

/// Registers `new`, then releases the old one, so a refused shortcut leaves the old one working.
#[tauri::command]
fn set_hotkey(app: tauri::AppHandle, st: tauri::State<Hotkey>, shortcut: String) -> Result<String, String> {
    let old = st.current.lock().unwrap().clone();
    if shortcut == old { return Ok(shortcut) }
    app.global_shortcut().register(shortcut.as_str()).map_err(|e| format!("That shortcut isn't available ({e})."))?;
    if !old.is_empty() { let _ = app.global_shortcut().unregister(old.as_str()); }
    *st.current.lock().unwrap() = shortcut.clone();
    let _ = std::fs::write(&st.file, &shortcut);
    let _ = app.emit("hotkey", &shortcut);
    Ok(shortcut)
}
#[tauri::command]
fn hotkey(st: tauri::State<Hotkey>) -> String { st.current.lock().unwrap().clone() }

/// Set when focus loss hides the window, so a click on the tray icon that caused it doesn't immediately reopen it.
struct LastBlur(AtomicU64);

/// Whether the launcher hides itself when it loses focus. The UI turns this off while a native file dialog is open.
struct AutoHide(AtomicBool);
#[tauri::command]
fn set_autohide(state: tauri::State<AutoHide>, on: bool) { state.0.store(on, Ordering::Relaxed); }

#[tauri::command]
fn set_dock(app: tauri::AppHandle, on: bool) {
    let _ = app.set_activation_policy(if on { tauri::ActivationPolicy::Regular } else { tauri::ActivationPolicy::Accessory });
}

#[tauri::command]
fn hide_window(app: tauri::AppHandle) { if let Some(w) = app.get_webview_window("main") { let _ = w.hide(); } }

/// One entry point for every file tool. `opts` carries the tool's form values; `output` is a file path (a folder for split / image convert).
#[tauri::command(async)]
fn run(tool: String, files: Vec<String>, opts: HashMap<String, String>, output: String) -> Result<String, String> {
    let f = files.first().map(String::as_str).unwrap_or("");
    let o = |k: &str| opts.get(k).map(String::as_str).unwrap_or("");
    let num = |k: &str, d: u32| o(k).trim().parse::<u32>().unwrap_or(d);
    match tool.as_str() {
        "unlock" => tools::unlock(f, o("password"), &output).map(|_| "Password removed.".into()),
        "protect" => tools::protect(f, o("password"), &output).map(|_| "Password added.".into()),
        "merge" => tools::merge(&files, &output).map(|_| format!("Merged {} files.", files.len())),
        "split" => tools::split(f, o("pages"), &output).map(|n| format!("Created {n} files.")),
        "extract" => tools::extract(f, o("pages"), &output).map(|_| "Pages extracted.".into()),
        "delete" => tools::delete(f, o("pages"), &output).map(|_| "Pages deleted.".into()),
        "rotate" => tools::rotate(f, num("angle", 90) as i64, o("pages"), &output).map(|_| "Rotated.".into()),
        "compress" => tools::compress(f, &output).map(|(a, b)| format!("{} KB → {} KB", a / 1024, b / 1024)),
        "pdftext" => tools::pdf_text(f, &output).map(|n| format!("Text from {n} pages saved.")),
        "imgconvert" => images::convert(&files, o("format"), num("max", 0), num("quality", 85) as u8, &output).map(|n| format!("Converted {n} images.")),
        "img2pdf" => images::to_pdf(&files, &output).map(|_| format!("PDF with {} pages saved.", files.len())),
        _ => Err("Unknown tool".into()),
    }
}

#[tauri::command]
fn qr(text: String) -> Result<String, String> {
    let code = qrcode::QrCode::new(text.as_bytes()).map_err(|_| "Text is too long for a QR code.".to_string())?;
    Ok(code.render::<qrcode::render::svg::Color>().min_dimensions(240, 240).build())
}

/// Tiny JSON file store for user lists (snippets, quicklinks): one file per key in the app data folder.
fn kv_path(app: &tauri::AppHandle, key: &str) -> Result<PathBuf, String> {
    if key.is_empty() || key.len() > 40 || !key.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_') {
        return Err("Bad key".into());
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("data");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{key}.json")))
}
#[tauri::command]
fn kv_get(app: tauri::AppHandle, key: String) -> Result<String, String> {
    Ok(std::fs::read_to_string(kv_path(&app, &key)?).unwrap_or_default())
}
#[tauri::command]
fn kv_set(app: tauri::AppHandle, key: String, value: String) -> Result<(), String> {
    std::fs::write(kv_path(&app, &key)?, value).map_err(|e| e.to_string())
}

/// Opens a quicklink: web/mail links, or an existing file/folder/app. Other URL schemes are refused.
#[tauri::command]
fn open_target(app: tauri::AppHandle, target: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let t = target.trim();
    let lower = t.to_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") || lower.starts_with("mailto:") {
        return app.opener().open_url(t, None::<&str>).map_err(|e| e.to_string());
    }
    if t.contains("://") { return Err("Only http(s), mailto and local paths can be opened.".into()) }
    let path = match t.strip_prefix("~/") {
        Some(rest) => app.path().home_dir().map_err(|e| e.to_string())?.join(rest),
        None => PathBuf::from(t),
    };
    if !path.exists() { return Err(format!("Not found: {}", path.display())) }
    app.opener().open_path(path.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_text(path: String, text: String) -> Result<(), String> { std::fs::write(path, text).map_err(|e| e.to_string()) }

#[tauri::command]
fn autostart_get(app: tauri::AppHandle) -> bool {
    use tauri_plugin_autostart::ManagerExt;
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn autostart_set(app: tauri::AppHandle, on: bool) -> Result<(), String> {
    use tauri_plugin_autostart::ManagerExt;
    let a = app.autolaunch();
    (if on { a.enable() } else { a.disable() }).map_err(|e| e.to_string())?;
    if let Some(t) = app.try_state::<TrayChecks>() { let _ = t.login.set_checked(on); }
    Ok(())
}

/// Tray check items, kept so the Settings screen can update them too.
pub struct TrayChecks { pub pause: CheckMenuItem<tauri::Wry>, pub login: CheckMenuItem<tauri::Wry> }

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(|app, _, ev| {
            if ev.state() == ShortcutState::Pressed { toggle(app); }
        }).build())
        .on_window_event(|w, e| {
            // Closing hides the window so clipboard history keeps recording; quit with ⌘Q.
            match e {
                tauri::WindowEvent::CloseRequested { api, .. } => { api.prevent_close(); let _ = w.hide(); }
                tauri::WindowEvent::Focused(false) if w.state::<AutoHide>().0.load(Ordering::Relaxed) => { w.state::<LastBlur>().0.store(now_ms(), Ordering::Relaxed); let _ = w.hide(); }
                _ => {}
            }
        })
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let st = Arc::new(clips::Clips::load(dir.join("clips.json")));
            app.manage(st.clone());
            app.manage(AutoHide(AtomicBool::new(true)));
            clips::watch(app.handle().clone(), st);
            app.manage(LastBlur(AtomicU64::new(0)));
            if std::env::args().any(|a| a == "--hidden") { // started at login: stay in the tray until the hotkey
                if let Some(w) = app.get_webview_window("main") { let _ = w.hide(); }
            }

            let file = dir.join("hotkey.txt");
            let wanted = std::fs::read_to_string(&file).unwrap_or_else(|_| DEFAULT_HOTKEY.into());
            let ok = app.global_shortcut().register(wanted.trim()).is_ok();
            app.manage(Hotkey { current: Mutex::new(if ok { wanted.trim().into() } else { String::new() }), file });

            let item = |id: &str, label: &str| MenuItem::with_id(app, id, label, true, None::<&str>);
            let open = item("open", "Open Stack")?;
            let (clip, emoji, snippets) = (item("clip", "Clipboard History")?, item("emoji", "Emoji Picker")?, item("snippets", "Snippets")?);
            let paused = clips::clip_paused(app.state());
            let pause = CheckMenuItem::with_id(app, "pause", "Pause Clipboard Recording", true, paused, None::<&str>)?;
            let login = CheckMenuItem::with_id(app, "login", "Launch at Login", true, autostart_get(app.handle().clone()), None::<&str>)?;
            let settings = MenuItem::with_id(app, "settings", "Settings…", true, Some("CmdOrCtrl+,"))?;
            let quit = MenuItem::with_id(app, "quit", "Quit Stack", true, Some("CmdOrCtrl+Q"))?;
            let sep = || PredefinedMenuItem::separator(app);
            let menu = Menu::with_items(app, &[&open, &sep()?, &clip, &emoji, &snippets, &sep()?, &pause, &login, &sep()?, &settings, &quit])?;
            app.manage(TrayChecks { pause, login });
            TrayIconBuilder::with_id("main")
                .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?) // macOS tints it for light/dark menu bars
                .tooltip("Stack")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, ev| match ev.id().as_ref() {
                    "open" => show(app),
                    "settings" => { show(app); let _ = app.emit("goto", "settings"); }
                    id @ ("clip" | "emoji" | "snippets") => { show(app); let _ = app.emit("goto", id); }
                    "pause" => {
                        let on = app.state::<TrayChecks>().pause.is_checked().unwrap_or(false);
                        clips::clip_pause(app.state(), app.clone(), on);
                    }
                    "login" => {
                        let on = app.state::<TrayChecks>().login.is_checked().unwrap_or(false);
                        if autostart_set(app.clone(), on).is_err() { let _ = app.state::<TrayChecks>().login.set_checked(!on); }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, ev| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                        let app = tray.app_handle();
                        if now_ms().saturating_sub(app.state::<LastBlur>().0.load(Ordering::Relaxed)) > 300 { toggle(app); }
                    }
                })
                .build(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            run, qr, write_text, kv_get, kv_set, open_target, clips::clips_get, clips::clip_pin, clips::clip_delete, clips::clip_clear, clips::clip_restore,
            clips::clip_pause, clips::clip_settings_get, clips::clip_settings_set, hotkey, set_hotkey, hide_window, set_autohide, set_dock, autostart_get, autostart_set, clips::clip_image, clips::clip_copy, clips::clip_paused, clips::copy, clips::paste, sys::procs, sys::proc_kill
        ])
        .build(tauri::generate_context!())
        .expect("error while building app")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event { toggle(_app); } // Dock click brings the window back
        });
}
