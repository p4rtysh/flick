use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};
use tauri_plugin_autostart::MacosLauncher;

mod mail;
mod media;

/// Traz a janela principal de volta (da bandeja ou minimizada).
fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Arquivo com as conexões (contas Google, Notion). Fica fora da memória da janela,
/// que muda entre o modo de desenvolvimento e o app instalado.
fn vault_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("conexoes.json"))
}

#[tauri::command]
fn vault_read(app: AppHandle) -> Result<Option<String>, String> {
    let p = vault_path(&app)?;
    if !p.exists() { return Ok(None) }
    std::fs::read_to_string(p).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
fn vault_write(app: AppHandle, data: String) -> Result<(), String> {
    let p = vault_path(&app)?;
    let tmp = p.with_extension("tmp");
    std::fs::write(&tmp, data).map_err(|e| e.to_string())?;
    std::fs::rename(tmp, p).map_err(|e| e.to_string())
}

/// "Atualizar Flick" na bandeja: mostra a janela e pede para a tela procurar a versão nova
/// (a atualização em si vem pronta do GitHub, pelo plugin updater).
fn ask_update(app: &AppHandle) {
    show_main(app);
    let _ = app.emit("flick://check-update", ());
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // abrir o app de novo só mostra a janela que já existe
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .invoke_handler(tauri::generate_handler![
            mail::gmail_save_password,
            mail::gmail_delete_password,
            mail::gmail_fetch,
            media::media_now,
            media::media_control,
            vault_read,
            vault_write
        ])
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Abrir Flick", true, None::<&str>)?;
            let update = MenuItem::with_id(app, "update", "Atualizar Flick", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &update, &quit])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Flick")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main(app),
                    "update" => ask_update(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;

            // quando o Windows abre o app sozinho, ele começa escondido na bandeja
            if std::env::args().any(|a| a == "--minimized") {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            Ok(())
        })
        // o X fecha para a bandeja (o app continua avisando); sair pelo menu da bandeja
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Flick");
}
