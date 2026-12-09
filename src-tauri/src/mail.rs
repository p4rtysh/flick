//! Gmail por IMAP com "senha de app". A senha fica no Gerenciador de Credenciais do Windows
//! (nunca em arquivo comum). O app só LÊ: usa BODY.PEEK, que não marca os e-mails como lidos.
use mail_parser::MessageParser;
use serde::Serialize;

const SERVICE: &str = "flick-gmail";
const MAX_BYTES: u32 = 2_000_000;

#[derive(Serialize)]
pub struct Mail {
    uid: u32,
    message_id: String,
    from: String,
    from_name: String,
    subject: String,
    body: String,
    date_ms: i64,
}

#[derive(Serialize)]
pub struct FetchResult {
    uid_validity: u32,
    last_uid: u32,
    mails: Vec<Mail>,
}

fn entry(email: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, email).map_err(|e| e.to_string())
}

fn password(email: &str) -> Result<String, String> {
    entry(email)?
        .get_password()
        .map_err(|_| "senha de app não encontrada, cadastre a conta de novo".to_string())
}

type Session = imap::Session<native_tls::TlsStream<std::net::TcpStream>>;

fn login(email: &str, pass: &str) -> Result<Session, String> {
    let tls = native_tls::TlsConnector::builder().build().map_err(|e| e.to_string())?;
    let client = imap::connect(("imap.gmail.com", 993), "imap.gmail.com", &tls)
        .map_err(|e| format!("sem conexão com o Gmail: {e}"))?;
    client.login(email, pass).map_err(|(e, _)| {
        let m = e.to_string();
        if m.contains("AUTHENTICATIONFAILED") || m.contains("Invalid credentials") {
            "e-mail ou senha de app incorretos".to_string()
        } else {
            format!("não foi possível entrar: {m}")
        }
    })
}

fn parse(uid: u32, raw: &[u8]) -> Option<Mail> {
    let msg = MessageParser::default().parse(raw)?;
    let (from_name, from) = msg
        .from()
        .and_then(|a| a.first())
        .map(|a| {
            (
                a.name().unwrap_or_default().to_string(),
                a.address().unwrap_or_default().to_lowercase(),
            )
        })
        .unwrap_or_default();
    let body = msg
        .body_text(0)
        .map(|b| b.to_string())
        .or_else(|| msg.body_html(0).map(|h| h.to_string()))
        .unwrap_or_default();
    Some(Mail {
        uid,
        message_id: msg.message_id().map(|m| format!("<{m}>")).unwrap_or_else(|| format!("uid:{uid}")),
        from,
        from_name,
        subject: msg.subject().unwrap_or_default().to_string(),
        body: body.chars().take(8000).collect(),
        date_ms: msg.date().map(|d| d.to_timestamp() * 1000).unwrap_or(0),
    })
}

/// Guarda a senha de app no cofre do sistema e testa o login.
#[tauri::command]
pub async fn gmail_save_password(email: String, password: String) -> Result<(), String> {
    let pass: String = password.chars().filter(|c| !c.is_whitespace()).collect();
    let (e, p) = (email.clone(), pass.clone());
    tauri::async_runtime::spawn_blocking(move || {
        let mut s = login(&e, &p)?;
        let _ = s.logout();
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| e.to_string())??;
    entry(&email)?.set_password(&pass).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn gmail_delete_password(email: String) -> Result<(), String> {
    match entry(&email)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// Busca e-mails novos da caixa de entrada (UID > min_uid), sem promoções/social.
#[tauri::command]
pub async fn gmail_fetch(email: String, min_uid: u32, uid_validity: u32, days: u32) -> Result<FetchResult, String> {
    let pass = password(&email)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut s = login(&email, &pass)?;
        let mbox = s.select("INBOX").map_err(|e| e.to_string())?;
        let validity = mbox.uid_validity.unwrap_or(0);
        // se a caixa foi "reiniciada" pelo Gmail, os UIDs antigos não valem mais
        let from = if validity == uid_validity { min_uid + 1 } else { 1 };
        let query = format!(
            "UID {from}:* X-GM-RAW \"newer_than:{days}d -category:promotions -category:social\""
        );
        let mut uids: Vec<u32> = s
            .uid_search(&query)
            .map_err(|e| e.to_string())?
            .into_iter()
            .filter(|u| *u >= from)
            .collect();
        uids.sort_unstable();
        if uids.len() > 150 {
            uids = uids.split_off(uids.len() - 150);
        }
        let mut last = if validity == uid_validity { min_uid } else { 0 };
        let mut mails = Vec::new();
        if !uids.is_empty() {
            let set = uids.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
            let sizes = s.uid_fetch(&set, "(UID RFC822.SIZE)").map_err(|e| e.to_string())?;
            // e-mails gigantes (anexos) só têm o cabeçalho lido
            let mut small = Vec::new();
            let mut big = Vec::new();
            for f in sizes.iter() {
                if let Some(u) = f.uid {
                    if f.size.unwrap_or(0) <= MAX_BYTES { small.push(u) } else { big.push(u) }
                }
            }
            for (set, spec) in [(small, "(UID BODY.PEEK[])"), (big, "(UID BODY.PEEK[HEADER])")] {
                if set.is_empty() {
                    continue;
                }
                let list = set.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
                for f in s.uid_fetch(&list, spec).map_err(|e| e.to_string())?.iter() {
                    let Some(uid) = f.uid else { continue };
                    last = last.max(uid);
                    if let Some(raw) = f.body().or_else(|| f.header()) {
                        if let Some(m) = parse(uid, raw) {
                            mails.push(m);
                        }
                    }
                }
            }
        }
        let _ = s.logout();
        Ok(FetchResult { uid_validity: validity, last_uid: last, mails })
    })
    .await
    .map_err(|e| e.to_string())?
}
