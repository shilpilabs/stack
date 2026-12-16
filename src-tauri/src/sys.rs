//! Processes tool: your running processes and quitting them, via the macOS `ps` and `kill` tools.
use serde::Serialize;
use std::process::Command;

#[derive(Serialize, Debug, PartialEq)]
pub struct Proc { pid: u32, cpu: f32, mem: u64, name: String }

fn out(cmd: &str, args: &[&str]) -> Result<String, String> {
    let o = Command::new(cmd).args(args).output().map_err(|e| format!("{cmd}: {e}"))?;
    Ok(String::from_utf8_lossy(&o.stdout).into_owned())
}

/// `ps -o pid=,pcpu=,rss=,comm=` lines → processes. `comm` is a path and may contain spaces.
fn parse_ps(text: &str) -> Vec<Proc> {
    text.lines().filter_map(|l| {
        let mut it = l.split_whitespace();
        let (pid, cpu, rss) = (it.next()?.parse().ok()?, it.next()?.parse().ok()?, it.next()?.parse::<u64>().ok()?);
        let path = it.collect::<Vec<_>>().join(" ");
        Some(Proc { pid, cpu, mem: rss * 1024, name: path.rsplit('/').next().unwrap_or(&path).to_string() })
    }).collect()
}

/// Only your own processes: the system ones belong to root and can't be quit anyway.
#[tauri::command(async)]
pub fn procs() -> Result<Vec<Proc>, String> {
    let me = out("id", &["-un"])?;
    Ok(parse_ps(&out("ps", &["-U", me.trim(), "-o", "pid=,pcpu=,rss=,comm="])?))
}

#[tauri::command(async)]
pub fn proc_kill(pid: u32, force: bool) -> Result<(), String> {
    if pid <= 1 || pid == std::process::id() { return Err("Stack can't quit itself or system processes.".into()); }
    let o = Command::new("kill").args([if force { "-KILL" } else { "-TERM" }, &pid.to_string()]).output().map_err(|e| e.to_string())?;
    if o.status.success() { Ok(()) } else { Err(String::from_utf8_lossy(&o.stderr).trim().to_string()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn parses_ps_with_spaces_in_path() {
        let p = parse_ps("  412  3.5  20480 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome\n  9 0.0 8 /usr/sbin/cfprefsd\nbad line\n");
        assert_eq!(p, vec![
            Proc { pid: 412, cpu: 3.5, mem: 20480 * 1024, name: "Google Chrome".into() },
            Proc { pid: 9, cpu: 0.0, mem: 8 * 1024, name: "cfprefsd".into() },
        ]);
    }
}
