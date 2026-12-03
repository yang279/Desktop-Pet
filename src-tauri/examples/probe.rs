// 诊断探针: 与 app 内 chat 完全相同的请求路径, 打印完整错误链
// 用法: DASH_KEY=xxx DASH_URL=https://... DASH_MODEL=... cargo run --example probe
use std::time::Duration;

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

fn main() {
    let mode = std::env::var("PROBE").unwrap_or_default();
    if mode == "weather" {
        // 测天气链路三个域名(与 app weather command 相同路径)
        tauri::async_runtime::block_on(async {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(12))
                .build()
                .unwrap();
            let urls = [
                ("IP定位 ipapi.co", "https://ipapi.co/json/"),
                ("城市编码 geocoding", "https://geocoding-api.open-meteo.com/v1/search?name=%E6%9D%AD%E5%B7%9E&count=1&language=zh"),
                ("天气 api.open-meteo", "https://api.open-meteo.com/v1/forecast?latitude=30.27&longitude=120.15&current_weather=true"),
            ];
            for (name, url) in urls {
                match client.get(url).send().await {
                    Ok(r) => {
                        let s = r.status();
                        let t = r.text().await.unwrap_or_default();
                        println!("[{}] HTTP {} | 前120字: {}", name, s, &t.chars().take(120).collect::<String>());
                    }
                    Err(e) => println!("[{}] 失败 | {}", name, err_chain(&e)),
                }
            }
        });
        return;
    }
    let key = std::env::var("DASH_KEY").unwrap_or_default();
    let url = std::env::var("DASH_URL")
        .unwrap_or_else(|_| "https://st8tp3ajl0df3n8b8l8qu.apigateway-cn-beijing.volceapi.com/v1/chat/completions".into());
    let model = std::env::var("DASH_MODEL").unwrap_or_else(|_| "deepseek-v4-flash".into());
    if key.is_empty() {
        println!("DASH_KEY 未设置");
        return;
    }
    tauri::async_runtime::block_on(async move {
        let client = match reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                println!("[client 构建失败] {}", err_chain(&e));
                return;
            }
        };
        let body = serde_json::json!({
            "model": model,
            "messages": [{"role":"user","content":"hi"}],
            "stream": false,
        });
        println!("POST {} (model={})", url, model);
        for i in 1..=3 {
            match client.post(&url).bearer_auth(&key).json(&body).send().await {
                Ok(resp) => {
                    let status = resp.status();
                    let text = resp.text().await.unwrap_or_default();
                    println!("第{i}次: HTTP {} | body前200字: {}", status, &text.chars().take(200).collect::<String>());
                }
                Err(e) => {
                    println!("第{i}次: 发送失败 | {}", err_chain(&e));
                }
            }
        }
    });
}
