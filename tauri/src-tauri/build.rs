fn main() {
    if matches!(std::env::var("CARGO_CFG_TARGET_OS").as_deref(), Ok("macos" | "ios")) {
        println!("cargo:rerun-if-changed=../apple/SourceReader.mm");
        println!("cargo:rustc-link-lib=framework=WebKit");
        cc::Build::new()
            .cpp(true)
            .flag("-fobjc-arc")
            .file("../apple/SourceReader.mm")
            .compile("lq-source-reader");
    }
    tauri_build::build();
}
