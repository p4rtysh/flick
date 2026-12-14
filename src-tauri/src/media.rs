//! Música tocando agora (Spotify) pelo controle de mídia do Windows (o mesmo das teclas de mídia).
//! Não precisa de conta de desenvolvedor, chave nem Premium: o Windows já sabe o que o Spotify toca.

use serde::Serialize;

#[derive(Serialize, Clone, Default)]
pub struct NowPlaying {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playing: bool,
    /// capa em data URL (png/jpeg em base64), quando o Spotify fornece. Vem vazia quando o app
    /// já tem a capa desta música (`known` = `key`): mandar a imagem a cada 2 s gastava processador à toa.
    pub cover: Option<String>,
    /// identifica a música (título|artista|álbum), para o app saber se a capa mudou
    pub key: String,
    pub app: String,
}

#[tauri::command]
pub async fn media_now(known: Option<String>) -> Result<Option<NowPlaying>, String> {
    tauri::async_runtime::spawn_blocking(move || imp::now(known.as_deref())).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn media_control(action: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || imp::control(&action)).await.map_err(|e| e.to_string())?
}

#[cfg(windows)]
mod imp {
    use super::NowPlaying;
    use base64::Engine;
    use std::sync::Mutex;
    use windows::core::Interface;
    use windows::Foundation::IAsyncOperation;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Storage::Streams::{DataReader, IInputStream};

    /// capa da última música (só busca de novo quando a música muda)
    static COVER: Mutex<Option<(String, Option<String>)>> = Mutex::new(None);

    fn err(e: windows::core::Error) -> String { e.message().to_string() }

    /// Prefere a sessão do Spotify; se não houver, nada (não mostra vídeo do navegador etc.).
    fn spotify() -> Result<Option<Session>, String> {
        let mgr = Manager::RequestAsync().map_err(err)?.get().map_err(err)?;
        let list = mgr.GetSessions().map_err(err)?;
        for i in 0..list.Size().map_err(err)? {
            let s = list.GetAt(i).map_err(err)?;
            let id = s.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default();
            if id.to_lowercase().contains("spotify") { return Ok(Some(s)); }
        }
        Ok(None)
    }

    fn cover(s: &Session, key: &str) -> Option<String> {
        if let Ok(cache) = COVER.lock() {
            if let Some((k, c)) = cache.as_ref() { if k == key { return c.clone(); } }
        }
        let read = || -> windows::core::Result<Option<String>> {
            let props = s.TryGetMediaPropertiesAsync()?.get()?;
            let thumb = match props.Thumbnail() { Ok(t) => t, Err(_) => return Ok(None) };
            let stream = thumb.OpenReadAsync()?.get()?;
            let size = stream.Size()? as u32;
            if size == 0 || size > 4_000_000 { return Ok(None); }
            let mime = stream.ContentType().map(|h| h.to_string()).unwrap_or_else(|_| "image/jpeg".into());
            let input: IInputStream = stream.cast()?;
            let reader = DataReader::CreateDataReader(&input)?;
            let op: IAsyncOperation<u32> = reader.LoadAsync(size)?.cast()?;
            op.get()?;
            let mut buf = vec![0u8; size as usize];
            reader.ReadBytes(&mut buf)?;
            let mime = if mime.is_empty() { "image/jpeg".to_string() } else { mime };
            Ok(Some(format!("data:{};base64,{}", mime, base64::engine::general_purpose::STANDARD.encode(&buf))))
        };
        let c = read().ok().flatten();
        if let Ok(mut cache) = COVER.lock() { *cache = Some((key.to_string(), c.clone())); }
        c
    }

    pub fn now(known: Option<&str>) -> Result<Option<NowPlaying>, String> {
        let Some(s) = spotify()? else { return Ok(None) };
        let props = s.TryGetMediaPropertiesAsync().map_err(err)?.get().map_err(err)?;
        let title = props.Title().map(|h| h.to_string()).unwrap_or_default();
        if title.is_empty() { return Ok(None); }
        let artist = props.Artist().map(|h| h.to_string()).unwrap_or_default();
        let album = props.AlbumTitle().map(|h| h.to_string()).unwrap_or_default();
        let playing = s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()).map(|st| st == Status::Playing).unwrap_or(false);
        let key = format!("{title}|{artist}|{album}");
        let cover = if known == Some(key.as_str()) { None } else { cover(&s, &key) };
        Ok(Some(NowPlaying { cover, key, title, artist, album, playing, app: "Spotify".into() }))
    }

    pub fn control(action: &str) -> Result<(), String> {
        let Some(s) = spotify()? else { return Err("O Spotify não está aberto no PC.".into()) };
        let op = match action {
            "next" => s.TrySkipNextAsync(),
            "prev" => s.TrySkipPreviousAsync(),
            _ => s.TryTogglePlayPauseAsync(),
        }.map_err(err)?;
        op.get().map_err(err)?;
        Ok(())
    }
}

#[cfg(not(windows))]
mod imp {
    use super::NowPlaying;
    pub fn now(_known: Option<&str>) -> Result<Option<NowPlaying>, String> { Ok(None) }
    pub fn control(_action: &str) -> Result<(), String> { Err("Só funciona no Windows.".into()) }
}
