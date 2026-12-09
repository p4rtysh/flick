//! Conexões personalizadas: scripts da própria pessoa que viram prazos no Flick.
//!
//! Cada conexão é uma pasta em `Documentos/Flick/conectores/<id>/` com um `conector.json`
//! (nome, comando, de quanto em quanto tempo). O Flick roda o comando dentro da pasta e lê o
//! resultado (JSON) que o script escreve na saída. Regras de segurança:
//! - só roda comandos de conexões que estão nessa pasta (nada vem da internet nem da tela);
//! - a tela só pede para rodar pelo id; a aprovação (com o comando à vista) é feita pela pessoa;
//! - o comando roda sem janela de console e com tempo máximo.

use serde::Serialize;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

const MAX_OUT: usize = 4 * 1024 * 1024;

fn root(app: &AppHandle) -> Result<PathBuf, String> {
    let docs = app.path().document_dir().map_err(|e| e.to_string())?;
    let dir = docs.join("Flick").join("conectores");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// id = nome da pasta: letras minúsculas, números e hífen (vira a "origem" dos prazos).
fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

#[derive(Serialize)]
pub struct Found {
    id: String,
    /// conteúdo do conector.json (a tela valida e mostra; a aprovação vale para este texto)
    manifest: String,
}

#[derive(Serialize)]
pub struct RunOut {
    code: Option<i32>,
    stdout: String,
    stderr: String,
    timed_out: bool,
    ms: u64,
}

#[tauri::command]
pub fn connectors_dir(app: AppHandle) -> Result<String, String> {
    Ok(root(&app)?.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn connectors_list(app: AppHandle) -> Result<Vec<Found>, String> {
    let mut out = vec![];
    for e in std::fs::read_dir(root(&app)?).map_err(|e| e.to_string())?.flatten() {
        let id = e.file_name().to_string_lossy().into_owned();
        if !e.path().is_dir() || !valid_id(&id) { continue }
        if let Ok(manifest) = std::fs::read_to_string(e.path().join("conector.json")) {
            out.push(Found { id, manifest });
        }
    }
    out.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(out)
}

#[tauri::command]
pub fn connectors_open_folder(app: AppHandle, id: Option<String>) -> Result<(), String> {
    let mut p = root(&app)?;
    if let Some(id) = id { if valid_id(&id) && p.join(&id).is_dir() { p = p.join(id) } }
    #[cfg(windows)]
    { Command::new("explorer").arg(&p).spawn().map_err(|e| e.to_string())?; }
    #[cfg(target_os = "linux")]
    { Command::new("xdg-open").arg(&p).spawn().map_err(|e| e.to_string())?; }
    #[cfg(target_os = "macos")]
    { Command::new("open").arg(&p).spawn().map_err(|e| e.to_string())?; }
    Ok(())
}

/// Programa relativo à pasta da conexão (ex.: ".venv/Scripts/python.exe") vira caminho completo;
/// um nome solto (ex.: "python") é procurado no PATH, como no terminal.
fn program(dir: &Path, p: &str) -> PathBuf {
    if p.contains('/') || p.contains('\\') {
        let pb = PathBuf::from(p);
        if pb.is_absolute() { pb } else { dir.join(pb) }
    } else {
        PathBuf::from(p)
    }
}

fn read_capped(mut r: impl Read + Send + 'static) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut buf = Vec::new();
        let mut chunk = [0u8; 8192];
        while let Ok(n) = r.read(&mut chunk) {
            if n == 0 { break }
            if buf.len() < MAX_OUT { buf.extend_from_slice(&chunk[..n.min(MAX_OUT - buf.len())]) }
        }
        String::from_utf8_lossy(&buf).into_owned()
    })
}

#[tauri::command]
pub async fn connector_run(app: AppHandle, id: String, manual: Option<bool>) -> Result<RunOut, String> {
    let motivo = if manual.unwrap_or(false) { "manual" } else { "automatico" };
    if !valid_id(&id) { return Err("conexão inválida".into()) }
    let dir = root(&app)?.join(&id);
    let text = std::fs::read_to_string(dir.join("conector.json")).map_err(|_| "não achei o conector.json dessa conexão".to_string())?;
    let m: serde_json::Value = serde_json::from_str(&text).map_err(|e| format!("conector.json inválido: {e}"))?;
    let cmd: Vec<String> = m.get("comando").and_then(|c| c.as_array())
        .map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect())
        .unwrap_or_default();
    if cmd.is_empty() { return Err("o conector.json não tem \"comando\"".into()) }
    let max_min = m.get("tempoMaxMin").and_then(|v| v.as_u64()).unwrap_or(10).clamp(1, 30);

    tauri::async_runtime::spawn_blocking(move || {
        let mut c = Command::new(program(&dir, &cmd[0]));
        c.args(&cmd[1..]).current_dir(&dir)
            .stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped())
            .env("PYTHONIOENCODING", "utf-8").env("PYTHONUTF8", "1").env("FLICK", "1").env("FLICK_MOTIVO", motivo);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: sem janela preta
        }
        let start = Instant::now();
        let mut child = c.spawn().map_err(|e| format!("não consegui rodar \"{}\": {e}", cmd[0]))?;
        let out = read_capped(child.stdout.take().unwrap());
        let err = read_capped(child.stderr.take().unwrap());
        let limit = Duration::from_secs(max_min * 60);
        let mut timed_out = false;
        let status = loop {
            match child.try_wait() {
                Ok(Some(s)) => break Some(s),
                Ok(None) if start.elapsed() > limit => { let _ = child.kill(); let _ = child.wait(); timed_out = true; break None }
                Ok(None) => std::thread::sleep(Duration::from_millis(200)),
                Err(e) => return Err(e.to_string()),
            }
        };
        Ok(RunOut {
            code: status.and_then(|s| s.code()),
            stdout: out.join().unwrap_or_default(),
            stderr: err.join().unwrap_or_default(),
            timed_out,
            ms: start.elapsed().as_millis() as u64,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}
