use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::sync::{atomic::{AtomicBool, Ordering}, Arc, Mutex};
use std::{fs, path::PathBuf, time::{Duration, SystemTime, UNIX_EPOCH}};
use tauri::{image::Image, AppHandle, Emitter, State};
use tauri_plugin_clipboard_manager::ClipboardExt;

const MAX_ITEMS: usize = 2000;
const MAX_LEN: usize = 100_000;
const MAX_IMAGE_PIXELS: usize = 8000 * 8000;
const THUMB: u32 = 240;

fn text_kind() -> String { "text".into() }
fn one() -> u32 { 1 }

#[derive(Serialize, Deserialize, Clone)]
pub struct Clip {
    id: u64,
    #[serde(default = "text_kind")] kind: String, // "text" | "image"
    text: String,
    #[serde(default)] hash: u64,                  // image identity
    #[serde(default)] w: u32,
    #[serde(default)] h: u32,
    #[serde(default)] bytes: u64,
    #[serde(default = "one")] count: u32,         // times copied
    pinned: bool,
    ts: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(default)]
pub struct Settings { days: u32, skip_secrets: bool, images: bool, paused: bool, ignore_apps: Vec<String> } // days: 0 = keep forever
impl Default for Settings {
    fn default() -> Self {
        let apps = ["1Password", "Bitwarden", "KeePassXC", "Keychain Access", "Passwords"];
        Settings { days: 0, skip_secrets: true, images: true, paused: false, ignore_apps: apps.map(String::from).to_vec() }
    }
}

pub struct Clips { items: Mutex<Vec<Clip>>, settings: Mutex<Settings>, paused: AtomicBool, path: PathBuf, dir: PathBuf }
pub type Shared<'a> = State<'a, Arc<Clips>>;

fn now_ms() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }
fn hash_bytes(b: &[u8]) -> u64 { let mut h = DefaultHasher::new(); b.hash(&mut h); h.finish() }

impl Clips {
    pub fn load(path: PathBuf) -> Self {
        let dir = path.with_file_name("images");
        let _ = fs::create_dir_all(&dir);
        let items: Vec<Clip> = fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        let settings: Settings = fs::read(path.with_file_name("settings.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        let paused = settings.paused;
        // Image files are kept after delete/clear so Undo works; sweep orphans at startup.
        if let Ok(rd) = fs::read_dir(&dir) {
            for e in rd.flatten() {
                let stem = e.file_name().to_string_lossy().trim_end_matches(".png").trim_end_matches("_t").to_string();
                if !items.iter().any(|c| c.kind == "image" && c.id.to_string() == stem) { let _ = fs::remove_file(e.path()); }
            }
        }
        Clips { items: Mutex::new(items), settings: Mutex::new(settings), paused: AtomicBool::new(paused), path, dir }
    }
    fn write_settings(&self) {
        if let Ok(b) = serde_json::to_vec(&*self.settings.lock().unwrap()) { let _ = fs::write(self.path.with_file_name("settings.json"), b); }
    }
    fn save(&self, items: &[Clip]) {
        if let Ok(b) = serde_json::to_vec(items) { let _ = fs::write(&self.path, b); }
    }
    /// Drop unpinned items older than the retention window.
    fn purge(&self, v: &mut Vec<Clip>) {
        let days = self.settings.lock().unwrap().days as u64;
        if days > 0 { let cutoff = now_ms().saturating_sub(days * 86_400_000); v.retain(|c| c.pinned || c.ts >= cutoff); }
    }
    fn trim(&self, v: &mut Vec<Clip>) {
        self.purge(v);
        while v.len() > MAX_ITEMS {
            match v.iter().rposition(|c| !c.pinned) { Some(i) => { v.remove(i); } None => break }
        }
    }
    /// Move an existing duplicate to the top (bumping its count) or insert `fresh`.
    fn upsert(&self, is_dup: impl Fn(&Clip) -> bool, fresh: impl FnOnce() -> Option<Clip>) {
        let mut v = self.items.lock().unwrap();
        if let Some(i) = v.iter().position(|c| is_dup(c)) {
            let mut c = v.remove(i); c.count += 1; c.ts = now_ms(); v.insert(0, c);
        } else if let Some(c) = fresh() { v.insert(0, c); } else { return }
        self.trim(&mut v);
        self.save(&v);
    }
    fn add_text(&self, text: String) {
        let same = text.clone();
        self.upsert(move |c| c.kind == "text" && c.text == same,
            || Some(Clip { id: now_ms(), kind: "text".into(), text, hash: 0, w: 0, h: 0, bytes: 0, count: 1, pinned: false, ts: now_ms() }));
    }
    fn add_image(&self, rgba: &[u8], w: u32, h: u32, hash: u64) {
        self.upsert(|c| c.kind == "image" && c.hash == hash, || {
            let id = now_ms();
            let img = image::RgbaImage::from_raw(w, h, rgba.to_vec())?;
            let full = self.dir.join(format!("{id}.png"));
            img.save_with_format(&full, image::ImageFormat::Png).ok()?;
            let tw = w.min(THUMB); let th = ((h as f32) * (tw as f32 / w as f32)).max(1.0) as u32;
            image::imageops::thumbnail(&img, tw, th).save_with_format(self.dir.join(format!("{id}_t.png")), image::ImageFormat::Png).ok()?;
            let bytes = fs::metadata(&full).map(|m| m.len()).unwrap_or(0);
            Some(Clip { id, kind: "image".into(), text: String::new(), hash, w, h, bytes, count: 1, pinned: false, ts: id })
        });
    }
}

/// Heuristic, not a guarantee: passwords/tokens are single "words" mixing character classes, or carry well-known prefixes.
pub fn looks_secret(t: &str) -> bool {
    let t = t.trim();
    if t.contains("PRIVATE KEY-----") { return true }
    if t.chars().any(char::is_whitespace) || t.contains("://") || t.len() > 512 { return false }
    if ["sk-", "ghp_", "gho_", "github_pat_", "xox", "AKIA", "AIza"].iter().any(|p| t.starts_with(p)) && t.len() >= 20 { return true }
    if t.starts_with("eyJ") && t.matches('.').count() == 2 { return true }
    let classes = [t.chars().any(|c| c.is_ascii_lowercase()), t.chars().any(|c| c.is_ascii_uppercase()),
                   t.chars().any(|c| c.is_ascii_digit()), t.chars().any(|c| c.is_ascii_punctuation())];
    let n = classes.iter().filter(|x| **x).count();
    (8..=128).contains(&t.len()) && (n == 4 || (n == 3 && t.len() >= 12)) && !t.contains('/') && !t.contains('.')
}

/// True when the copy came from an ignored app (bundle id or name) or is flagged concealed, which password managers do.
/// One osascript call per new clip; if it fails nothing is blocked (shortcut: macOS only).
fn blocked(ignore: &[String]) -> bool {
    let js = "ObjC.import('AppKit');var p=$.NSPasteboard.generalPasteboard,a=$.NSWorkspace.sharedWorkspace.frontmostApplication;(ObjC.unwrap(a.bundleIdentifier)||'')+'|'+(ObjC.unwrap(a.localizedName)||'')+'|'+ObjC.deepUnwrap(p.types).includes('org.nspasteboard.ConcealedType')";
    let Ok(o) = std::process::Command::new("osascript").args(["-l", "JavaScript", "-e", js]).output() else { return false };
    let out = String::from_utf8_lossy(&o.stdout).trim().to_lowercase();
    let mut p = out.split('|');
    let (bundle, name) = (p.next().unwrap_or(""), p.next().unwrap_or(""));
    out.ends_with("|true") || ignore.iter().any(|a| { let a = a.trim().to_lowercase(); !a.is_empty() && (a == bundle || a == name) })
}

/// Background watcher: polls the system clipboard (no change events exist cross-platform).
pub fn watch(app: AppHandle, st: Arc<Clips>) {
    std::thread::spawn(move || {
        let (mut last_text, mut last_hash, mut tick) = (app.clipboard().read_text().unwrap_or_default(), 0u64, 0u32);
        loop {
            std::thread::sleep(Duration::from_millis(250));
            tick = tick.wrapping_add(1);
            let (paused, cfg) = (st.paused.load(Ordering::Relaxed), st.settings.lock().unwrap().clone());
            let mut changed = false;
            let text = app.clipboard().read_text();
            let text_ok = text.is_ok();
            let mut new_text = false;
            if let Ok(t) = text {
                if t != last_text {
                    last_text = t.clone(); last_hash = 0; new_text = true;
                    if !paused && !t.trim().is_empty() && t.len() <= MAX_LEN && !(cfg.skip_secrets && looks_secret(&t)) && !blocked(&cfg.ignore_apps) { st.add_text(t); changed = true; }
                }
            }
            // Reading an image copies the whole bitmap, so check at half rate and only when no text just arrived.
            if cfg.images && !new_text && tick % 2 == 0 {
                if let Ok(img) = app.clipboard().read_image() {
                    let hash = hash_bytes(img.rgba());
                    if hash != last_hash {
                        last_hash = hash;
                        if !text_ok { last_text.clear(); }
                        let (w, h) = (img.width(), img.height());
                        if !paused && (w as usize) * (h as usize) <= MAX_IMAGE_PIXELS && !blocked(&cfg.ignore_apps) { st.add_image(img.rgba(), w, h, hash); changed = true; }
                    }
                }
            }
            if changed { let _ = app.emit("clips", ()); }
        }
    });
}

#[tauri::command] pub fn clips_get(st: Shared) -> Vec<Clip> {
    let mut v = st.items.lock().unwrap();
    st.purge(&mut v);
    v.clone()
}
#[tauri::command] pub fn clip_settings_get(st: Shared) -> Settings { st.settings.lock().unwrap().clone() }
#[tauri::command] pub fn clip_settings_set(st: Shared, days: u32, skip_secrets: bool, images: bool, ignore_apps: Vec<String>) {
    { let mut s = st.settings.lock().unwrap(); s.days = days; s.skip_secrets = skip_secrets; s.images = images; s.ignore_apps = ignore_apps; }
    st.write_settings();
}
#[tauri::command] pub fn clip_pin(st: Shared, id: u64) {
    let mut v = st.items.lock().unwrap();
    if let Some(c) = v.iter_mut().find(|c| c.id == id) { c.pinned = !c.pinned; }
    st.save(&v);
}
#[tauri::command] pub fn clip_delete(st: Shared, id: u64) {
    let mut v = st.items.lock().unwrap();
    v.retain(|c| c.id != id);
    st.save(&v);
}
/// Undo for Clear: puts back items that are no longer present.
#[tauri::command] pub fn clip_restore(st: Shared, items: Vec<Clip>) {
    let mut v = st.items.lock().unwrap();
    for c in items { if !v.iter().any(|x| x.id == c.id) { v.push(c); } }
    v.sort_by(|a, b| b.ts.cmp(&a.ts));
    st.save(&v);
}
/// Clears everything except pinned items.
#[tauri::command] pub fn clip_clear(st: Shared) {
    let mut v = st.items.lock().unwrap();
    v.retain(|c| c.pinned);
    st.save(&v);
}
#[tauri::command] pub fn clip_pause(st: Shared, app: AppHandle, paused: bool) {
    if let Some(t) = tauri::Manager::try_state::<crate::TrayChecks>(&app) { let _ = t.pause.set_checked(paused); }
    st.paused.store(paused, Ordering::Relaxed);
    st.settings.lock().unwrap().paused = paused;
    st.write_settings();
}
#[tauri::command] pub fn clip_paused(st: Shared) -> bool { st.paused.load(Ordering::Relaxed) }

/// PNG as a data URL; `thumb` selects the small list version.
#[tauri::command] pub fn clip_image(st: Shared, id: u64, thumb: bool) -> Result<String, String> {
    use base64::Engine;
    let name = if thumb { format!("{id}_t.png") } else { format!("{id}.png") };
    let b = fs::read(st.dir.join(name)).map_err(|e| e.to_string())?;
    Ok(format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(b)))
}

/// Put a history item back on the system clipboard (text or image).
#[tauri::command] pub fn clip_copy(app: AppHandle, st: Shared, id: u64) -> Result<(), String> {
    let c = st.items.lock().unwrap().iter().find(|c| c.id == id).cloned().ok_or("Item no longer exists")?;
    if c.kind == "image" {
        let img = image::open(st.dir.join(format!("{id}.png"))).map_err(|e| e.to_string())?.to_rgba8();
        let (w, h) = img.dimensions();
        app.clipboard().write_image(&Image::new_owned(img.into_raw(), w, h)).map_err(|e| e.to_string())
    } else {
        app.clipboard().write_text(c.text).map_err(|e| e.to_string())
    }
}
#[tauri::command] pub fn copy(app: AppHandle, text: String) -> Result<(), String> {
    app.clipboard().write_text(text).map_err(|e| e.to_string())
}
#[tauri::command] pub fn paste(app: AppHandle) -> String { app.clipboard().read_text().unwrap_or_default() }

#[cfg(test)]
mod tests {
    use super::looks_secret as s;
    #[test]
    fn secrets() {
        assert!(s("Tr0ub4dor&3x") && s("ghp_abcdefghijklmnopqrstuvwxyz0123456789") && s("-----BEGIN RSA PRIVATE KEY-----\nabc"));
        assert!(s("eyJhbGciOi.eyJzdWIiOi.sig"));
        for ok in ["hello world", "https://example.com/a?b=1", "/usr/local/bin/tool", "meeting", "Meeting2026", "user@example.com", "SELECT * FROM t"] { assert!(!s(ok), "{ok}"); }
    }
}
