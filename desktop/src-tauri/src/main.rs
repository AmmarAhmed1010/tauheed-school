#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    webview::NewWindowResponse,
    Manager, WebviewWindowBuilder,
};

const SCHOOL_URL: &str = "https://tauheed-school.vercel.app";

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let home = MenuItem::with_id(app, "home", "School home", true, Some("Ctrl+Home"))?;
            let reload = MenuItem::with_id(
                app,
                "reload",
                "Reload / retry connection",
                true,
                Some("Ctrl+R"),
            )?;
            let print = MenuItem::with_id(app, "print", "Print...", true, Some("Ctrl+P"))?;
            let separator = PredefinedMenuItem::separator(app)?;
            let quit = PredefinedMenuItem::quit(app, Some("Exit"))?;
            let school = Submenu::with_items(
                app,
                "School",
                true,
                &[&home, &reload, &print, &separator, &quit],
            )?;
            app.set_menu(Menu::with_items(app, &[&school])?)?;

            let config = &app.config().app.windows[0];
            WebviewWindowBuilder::from_config(app, config)?
                // Keep website authentication and cookies on their original HTTPS origin.
                // The hosted website receives no Tauri/native command permissions.
                .on_navigation(|url| {
                    url.scheme() == "https"
                        && url.host_str() == Some("tauheed-school.vercel.app")
                        && url.port_or_known_default() == Some(443)
                })
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .build()?;
            Ok(())
        })
        .on_menu_event(|app, event| {
            let Some(window) = app.get_webview_window("main") else {
                return;
            };
            let result = match event.id().as_ref() {
                "home" => window.navigate(SCHOOL_URL.parse().expect("valid school URL")),
                // Navigate again rather than reloading a WebView network-error page.
                "reload" => match window.url() {
                    Ok(url)
                        if url.scheme() == "https"
                            && url.host_str() == Some("tauheed-school.vercel.app") =>
                    {
                        window.reload()
                    }
                    _ => window.navigate(SCHOOL_URL.parse().expect("valid school URL")),
                },
                "print" => window.eval("window.print()"),
                _ => return,
            };
            if let Err(error) = result {
                eprintln!("Desktop menu action failed: {error}");
            }
        })
        .run(tauri::generate_context!())
        .expect("could not run Tauheed School desktop");
}
