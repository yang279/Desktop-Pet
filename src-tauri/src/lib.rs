use tauri::{
    menu::{ContextMenu, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};

#[cfg(target_os = "macos")]
use tauri::ActivationPolicy;

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatMessage {
    role: String,
    content: String,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatRequest {
    base_url: String,
    api_key: String,
    model: String,
    messages: Vec<ChatMessage>,
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        let t: String = s.chars().take(max).collect();
        format!("{}…", t)
    }
}

/// 展开错误链(reqwest 顶层只有 "error sending request", 底层才是真实原因)
fn err_chain(e: &dyn std::error::Error) -> String {
    let mut s = e.to_string();
    let mut cur = e.source();
    while let Some(src) = cur {
        s.push_str(" <- ");
        s.push_str(&src.to_string());
        cur = src.source();
    }
    s
}

#[tauri::command]
async fn chat(req: ChatRequest) -> Result<String, String> {
    if req.api_key.trim().is_empty() {
        return Err("未填写 API Key".into());
    }
    let url = format!(
        "{}/chat/completions",
        req.base_url.trim_end_matches('/')
    );
    let messages: Vec<serde_json::Value> = req
        .messages
        .iter()
        .map(|m| serde_json::json!({ "role": m.role, "content": m.content }))
        .collect();
    let body = serde_json::json!({
        "model": req.model,
        "messages": messages,
        "stream": false,
    });
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .post(&url)
        .bearer_auth(req.api_key.trim())
        .json(&body)
        .send()
        .await
        .map_err(|e| {
            let chain = err_chain(&e);
            eprintln!("[chat] 请求失败: {}", chain);
            format!("请求失败: {}", truncate(&chain, 200))
        })?;
    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| e.to_string())?;
    if !status.is_success() {
        eprintln!("[chat] HTTP {}: {}", status, &text[..text.len().min(400)]);
        return Err(format!("HTTP {}: {}", status, truncate(&text, 200)));
    }
    let v: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("响应解析失败: {}", e))?;
    v["choices"][0]["message"]["content"]
        .as_str()
        .map(|s| s.to_string())
        .ok_or_else(|| "响应中没有 content".to_string())
}

#[derive(serde::Serialize)]
struct WeatherInfo {
    city: String,
    temperature: f64,
    description: String,
    windspeed: f64,
}

fn weather_desc(code: i64) -> &'static str {
    match code {
        0 => "晴 ☀️",
        1 | 2 => "多云 ⛅",
        3 => "阴 ☁️",
        45 | 48 => "雾 🌫️",
        51..=57 => "毛毛雨 🌦️",
        61..=67 => "雨 🌧️",
        71..=77 => "雪 ❄️",
        80..=82 => "阵雨 🌧️",
        85 | 86 => "阵雪 ❄️",
        95..=99 => "雷雨 ⛈️",
        _ => "未知天气",
    }
}

#[tauri::command]
async fn weather(city: Option<String>) -> Result<WeatherInfo, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .build()
        .map_err(|e| e.to_string())?;

    let (lat, lon, city_name) = if let Some(c) = city.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
        // 用户指定城市: Open-Meteo 地理编码(免 key, 支持中文)
        let geo: serde_json::Value = client
            .get("https://geocoding-api.open-meteo.com/v1/search")
            .query(&[("name", c.as_str()), ("count", "1"), ("language", "zh")])
            .send()
            .await
            .map_err(|e| format!("城市查询失败: {}", truncate(&err_chain(&e), 120)))?
            .json()
            .await
            .map_err(|e| format!("城市解析失败: {}", e))?;
        let r = geo["results"]
            .as_array()
            .and_then(|a| a.first())
            .ok_or_else(|| format!("找不到城市「{}」，试试更大范围的名字", c))?;
        (
            r["latitude"].as_f64().ok_or("城市解析失败")?,
            r["longitude"].as_f64().ok_or("城市解析失败")?,
            r["name"].as_str().unwrap_or(c.as_str()).to_string(),
        )
    } else {
        // 回退: IP 粗定位(免 key)
        let loc: serde_json::Value = client
            .get("https://ipapi.co/json/")
            .send()
            .await
            .map_err(|e| format!("定位失败: {}", truncate(&err_chain(&e), 120)))?
            .json()
            .await
            .map_err(|e| format!("定位解析失败: {}", e))?;
        (
            loc["latitude"].as_f64().ok_or("定位失败(无经纬度)")?,
            loc["longitude"].as_f64().ok_or("定位失败(无经纬度)")?,
            loc["city"].as_str().unwrap_or("未知城市").to_string(),
        )
    };

    // Open-Meteo 免 key
    let w: serde_json::Value = client
        .get("https://api.open-meteo.com/v1/forecast")
        .query(&[
            ("latitude", lat.to_string()),
            ("longitude", lon.to_string()),
            ("current_weather", "true".to_string()),
        ])
        .send()
        .await
        .map_err(|e| format!("天气请求失败: {}", truncate(&err_chain(&e), 120)))?
        .json()
        .await
        .map_err(|e| format!("天气解析失败: {}", e))?;
    let cw = &w["current_weather"];
    Ok(WeatherInfo {
        city: city_name,
        temperature: cw["temperature"].as_f64().unwrap_or(0.0),
        description: weather_desc(cw["weathercode"].as_i64().unwrap_or(-1)).to_string(),
        windspeed: cw["windspeed"].as_f64().unwrap_or(0.0),
    })
}

#[tauri::command]
fn show_pet_menu(app: tauri::AppHandle, window: tauri::Window) -> Result<(), String> {
    let menu = app.state::<Menu<tauri::Wry>>();
    menu.popup(window).map_err(|e| e.to_string())
}

#[tauri::command]
async fn open_settings(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    tauri::WebviewWindowBuilder::new(
        &app,
        "settings",
        tauri::WebviewUrl::App("settings.html".into()),
    )
    .title("桌面宠物 · 设置")
    .inner_size(420.0, 580.0)
    .resizable(true)
    .build()
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![chat, open_settings, show_pet_menu, weather])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(ActivationPolicy::Accessory);

            // 默认放主屏右下角（可见区域内）
            if let Some(monitor) = app.primary_monitor().ok().flatten() {
                if let Some(win) = app.get_webview_window("main") {
                    let scale = monitor.scale_factor();
                    let wa = monitor.work_area();
                    let w = (240.0 * scale) as i32;
                    let h = (340.0 * scale) as i32;
                    let x = (wa.position.x + wa.size.width as i32 - w).max(wa.position.x);
                    let y = (wa.position.y + wa.size.height as i32 - h).max(wa.position.y);
                    let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
                }
            }

            // ---- 托盘菜单（精简） ----
            let t_chat = MenuItem::with_id(app, "chat", "💬 聊天", true, None::<&str>)?;
            let t_settings = MenuItem::with_id(app, "settings", "⚙️ 设置", true, None::<&str>)?;
            let t_weather = MenuItem::with_id(app, "weather", "🌤️ 查天气", true, None::<&str>)?;
            let t_toggle = MenuItem::with_id(app, "toggle", "显示 / 隐藏宠物", true, None::<&str>)?;
            let t_quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;

            let tray_menu = Menu::with_items(
                app,
                &[
                    &t_chat,
                    &t_settings,
                    &t_weather,
                    &PredefinedMenuItem::separator(app)?,
                    &t_toggle,
                    &t_quit,
                ],
            )?;

            // ---- 宠物右键菜单 ----
            let c_food_apple = MenuItem::with_id(app, "feed:apple", "🍎 苹果 (+15饱 +2❤)", true, None::<&str>)?;
            let c_food_carrot = MenuItem::with_id(app, "feed:carrot", "🥕 胡萝卜 (+10饱 +2❤)", true, None::<&str>)?;
            let c_food_cake = MenuItem::with_id(app, "feed:cake", "🍰 蛋糕 (+20饱 +5❤)", true, None::<&str>)?;
            let c_food_meat = MenuItem::with_id(app, "feed:meat", "🍖 肉 (+30饱 +3❤)", true, None::<&str>)?;
            let c_chat = MenuItem::with_id(app, "chat", "💬 聊天", true, None::<&str>)?;
            let c_weather = MenuItem::with_id(app, "weather", "🌤️ 查天气", true, None::<&str>)?;
            let c_todo_add = MenuItem::with_id(app, "todo-add", "📝 添加待办", true, None::<&str>)?;
            let c_todo_list = MenuItem::with_id(app, "todo-list", "📋 待办清单", true, None::<&str>)?;
            let c_quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;

            let context_menu = Menu::with_items(
                app,
                &[
                    &c_food_apple,
                    &c_food_carrot,
                    &c_food_cake,
                    &c_food_meat,
                    &PredefinedMenuItem::separator(app)?,
                    &c_chat,
                    &c_weather,
                    &c_todo_add,
                    &c_todo_list,
                    &PredefinedMenuItem::separator(app)?,
                    &c_quit,
                ],
            )?;

            app.manage(context_menu);

            // 全局菜单事件（托盘 + 右键 popup 共用，只注册这一处避免重复触发）
            app.on_menu_event(|app, event| {
                let id = event.id().as_ref().to_string();
                let _ = app.emit("menu", id);
            });

            let _tray = TrayIconBuilder::with_id("main-tray")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        let _ = app.emit("menu", "toggle".to_string());
                    }
                })
                .icon(tauri::image::Image::from_bytes(include_bytes!(
                    "../icons/tray.png"
                ))?)
                .build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
