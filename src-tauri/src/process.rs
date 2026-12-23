// Launching the command-line tools this app leans on (curl, PowerShell)
// without a visible side effect on Windows: there, a GUI app that starts a
// console program gets a black console window popping up for as long as it
// runs, unless the process is created with CREATE_NO_WINDOW.

use std::process::Command;

/// `Command::new`, minus the console window on Windows. Use this for any
/// console tool that can run there; not needed for GUI programs (`explorer`)
/// or for tools only ever run on macOS/Linux.
pub(crate) fn quiet_command(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut command = Command::new(program);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

/// Escapes text for use inside a single-quoted PowerShell string.
#[cfg(target_os = "windows")]
pub(crate) fn ps_quote(s: &str) -> String {
    s.replace('\'', "''")
}

/// Runs a PowerShell script and returns its trimmed output. Output is forced
/// to UTF-8: PowerShell otherwise writes in the PC's legacy code page, which
/// would garble any chosen path containing accented or non-Latin characters.
#[cfg(target_os = "windows")]
pub(crate) fn run_powershell(script: &str) -> Result<String, String> {
    let script = format!("[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false; {script}");
    let output = quiet_command("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}
