#[cfg(windows)]
pub struct ResolvedLink {
    pub name: Option<String>,
    pub target: String,
    pub args: Option<String>,
}
#[cfg(not(windows))]
pub struct ResolvedLink {
    pub name: Option<String>,
    pub target: String,
    pub args: Option<String>,
}
#[cfg(windows)]
pub fn resolve(lnk: &std::path::Path) -> Option<ResolvedLink> {
    use windows::core::Interface;
    use windows::Win32::System::Com::{
        CLSCTX_INPROC_SERVER, CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile,
        STGM_READ, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};
    let inited = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
    let result = (|| {
        let link: IShellLinkW =
            unsafe { CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER) }.ok()?;
        let path_w: Vec<u16> = lnk
            .as_os_str()
            .to_string_lossy()
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let persist: IPersistFile = link.cast().ok()?;
        unsafe { persist.Load(windows::core::PCWSTR(path_w.as_ptr()), STGM_READ) }.ok()?;
        const SLGP_RAWPATH: u32 = 4;
        let mut buf = vec![0u16; 32768];
        let ok = unsafe {
            link.GetPath(&mut buf, std::ptr::null_mut(), SLGP_RAWPATH)
        };
        if ok.is_err() {
            return None;
        }
        let target = from_wide(&buf);
        if target.trim().is_empty() {
            return None;
        }
        let mut abuf = [0u16; 4096];
        let args = unsafe { link.GetArguments(&mut abuf) }
            .ok()
            .map(|_| from_wide(&abuf))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let mut nbuf = [0u16; 1024];
        let name = unsafe { link.GetDescription(&mut nbuf) }
            .ok()
            .map(|_| from_wide(&nbuf))
            .map(|n| n.trim().to_string())
            .filter(|n| !n.is_empty());
        let target = match &args {
            Some(a) if a.starts_with("shell:") && target.contains("AppsFolder") => {
                format!("shell:AppsFolder\\{}", target.trim_start_matches("shell:AppsFolder\\"))
            }
            _ => target,
        };
        Some(ResolvedLink { name, target, args })
    })();
    if inited {
        unsafe { CoUninitialize() };
    }
    result
}
#[cfg(not(windows))]
pub fn resolve(_lnk: &std::path::Path) -> Option<ResolvedLink> {
    None
}
#[cfg(windows)]
fn from_wide(buf: &[u16]) -> String {
    let len = buf.iter().position(|c| *c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..len])
}