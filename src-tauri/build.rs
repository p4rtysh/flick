fn main() {
    // recompila quando o ícone ou a configuração mudam (o ícone fica gravado dentro do .exe)
    println!("cargo:rerun-if-changed=icons");
    println!("cargo:rerun-if-changed=tauri.conf.json");
    tauri_build::build()
}
