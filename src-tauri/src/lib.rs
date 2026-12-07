use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Candle {
    pub time: i64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub volume: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Quote {
    pub symbol: String,
    pub price: f64,
    pub change_percent: f64,
    pub previous_close: f64,
    pub currency: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NewsItem {
    pub title: String,
    pub link: String,
    pub pub_date: String,
    pub source: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SentimentData {
    pub value: i32,
    pub classification: String,
    pub timestamp: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SymbolSearchResult {
    pub symbol: String,
    pub name: String,
    pub exchange: String,
    pub quote_type: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UpdateInfo {
    pub available: bool,
    pub release_tag: String,
    pub published_at: String,
    pub download_url: String,
    pub build_id: String,
}

fn build_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {}", e))
}

#[tauri::command]
async fn fetch_yahoo_candles(
    symbol: String,
    interval: String,
    range: String,
) -> Result<Vec<Candle>, String> {
    let client = build_client()?;
    let encoded_symbol = symbol.replace('^', "%5E");
    let url = format!(
        "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval={}&range={}",
        encoded_symbol, interval, range
    );

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Network error fetching {}: {}", symbol, e))?;

    if !resp.status().is_success() {
        return Err(format!("Yahoo Finance returned HTTP {}", resp.status()));
    }

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Yahoo JSON: {}", e))?;

    let result = json
        .get("chart")
        .and_then(|c| c.get("result"))
        .and_then(|r| r.get(0))
        .ok_or_else(|| format!("No chart data found for {}", symbol))?;

    let timestamps = result
        .get("timestamp")
        .and_then(|t| t.as_array())
        .ok_or_else(|| format!("Missing timestamps for {}", symbol))?;

    let quote = result
        .get("indicators")
        .and_then(|i| i.get("quote"))
        .and_then(|q| q.get(0))
        .ok_or_else(|| format!("Missing quote indicators for {}", symbol))?;

    let opens = quote.get("open").and_then(|v| v.as_array());
    let highs = quote.get("high").and_then(|v| v.as_array());
    let lows = quote.get("low").and_then(|v| v.as_array());
    let closes = quote.get("close").and_then(|v| v.as_array());
    let volumes = quote.get("volume").and_then(|v| v.as_array());

    let (Some(opens), Some(highs), Some(lows), Some(closes)) = (opens, highs, lows, closes) else {
        return Err(format!("Incomplete OHLC arrays for {}", symbol));
    };

    let mut candles = Vec::with_capacity(timestamps.len());
    for i in 0..timestamps.len() {
        let time = timestamps[i].as_i64();
        let open = opens.get(i).and_then(|v| v.as_f64());
        let high = highs.get(i).and_then(|v| v.as_f64());
        let low = lows.get(i).and_then(|v| v.as_f64());
        let close = closes.get(i).and_then(|v| v.as_f64());
        let volume = volumes
            .and_then(|vols| vols.get(i))
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);

        if let (Some(time), Some(open), Some(high), Some(low), Some(close)) =
            (time, open, high, low, close)
        {
            candles.push(Candle {
                time,
                open,
                high,
                low,
                close,
                volume,
            });
        }
    }

    Ok(candles)
}

#[tauri::command]
async fn fetch_yahoo_quotes(symbols: Vec<String>) -> Result<Vec<Quote>, String> {
    let client = build_client()?;
    let mut set = tokio::task::JoinSet::new();

    for sym in symbols {
        let client = client.clone();
        set.spawn(async move {
            let encoded_symbol = sym.replace('^', "%5E");
            let url = format!(
                "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval=1d&range=5d",
                encoded_symbol
            );

            let Ok(resp) = client.get(&url).send().await else {
                return None;
            };
            if !resp.status().is_success() {
                return None;
            }
            let Ok(json) = resp.json::<serde_json::Value>().await else {
                return None;
            };

            let meta = json
                .get("chart")
                .and_then(|c| c.get("result"))
                .and_then(|r| r.get(0))
                .and_then(|r| r.get("meta"))?;

            let price = meta
                .get("regularMarketPrice")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let prev_close = meta
                .get("chartPreviousClose")
                .or_else(|| meta.get("previousClose"))
                .and_then(|v| v.as_f64())
                .unwrap_or(price);

            let change_percent = if prev_close > 0.0 {
                ((price - prev_close) / prev_close) * 100.0
            } else {
                0.0
            };

            let currency = meta
                .get("currency")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());

            if price > 0.0 {
                Some(Quote {
                    symbol: sym,
                    price,
                    change_percent,
                    previous_close: prev_close,
                    currency,
                })
            } else {
                None
            }
        });
    }

    let mut quotes = Vec::new();
    while let Some(res) = set.join_next().await {
        if let Ok(Some(q)) = res {
            quotes.push(q);
        }
    }

    Ok(quotes)
}

fn extract_tag(block: &str, tag: &str) -> String {
    let open = format!("<{}>", tag);
    let close = format!("</{}>", tag);
    if let Some(start) = block.find(&open) {
        let rest = &block[start + open.len()..];
        if let Some(end) = rest.find(&close) {
            let raw = rest[..end].trim();
            return raw
                .trim_start_matches("<![CDATA[")
                .trim_end_matches("]]>")
                .replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .to_string();
        }
    }
    String::new()
}

fn parse_rss_items(xml: &str, default_source: &str, limit: usize) -> Vec<NewsItem> {
    let mut items = Vec::new();
    let mut search_from = 0;

    while items.len() < limit {
        let Some(start) = xml[search_from..].find("<item>") else {
            break;
        };
        let item_start = search_from + start;
        let Some(end) = xml[item_start..].find("</item>") else {
            break;
        };
        let item_end = item_start + end + "</item>".len();
        let block = &xml[item_start..item_end];

        let title = extract_tag(block, "title");
        let link = extract_tag(block, "link");
        let pub_date = extract_tag(block, "pubDate");
        let source = {
            let s = extract_tag(block, "source");
            if s.is_empty() {
                default_source.to_string()
            } else {
                s
            }
        };

        if !title.is_empty() {
            items.push(NewsItem {
                title,
                link,
                pub_date,
                source,
            });
        }

        search_from = item_end;
    }

    items
}

#[tauri::command]
async fn fetch_market_news(query: Option<String>) -> Result<Vec<NewsItem>, String> {
    let client = build_client()?;
    let mut all_news = Vec::new();

    let symbol_query = query
        .filter(|q| !q.trim().is_empty())
        .unwrap_or_else(|| "^GSPC,BTC-USD,AAPL,NVDA,EURUSD=X".to_string());

    let yahoo_rss = format!(
        "https://feeds.finance.yahoo.com/rss/2.0/headline?s={}&region=US&lang=en-US",
        symbol_query.replace('^', "%5E")
    );

    if let Ok(resp) = client.get(&yahoo_rss).send().await {
        if resp.status().is_success() {
            if let Ok(xml) = resp.text().await {
                all_news.extend(parse_rss_items(&xml, "Yahoo Finance", 15));
            }
        }
    }

    if all_news.len() < 5 {
        if let Ok(resp) = client
            .get("https://www.coindesk.com/arc/outboundfeeds/rss/")
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(xml) = resp.text().await {
                    all_news.extend(parse_rss_items(&xml, "CoinDesk", 10));
                }
            }
        }
    }

    Ok(all_news)
}

#[tauri::command]
async fn fetch_fear_greed() -> Result<SentimentData, String> {
    let client = build_client()?;
    let resp = client
        .get("https://api.alternative.me/fng/?limit=1")
        .send()
        .await
        .map_err(|e| format!("Failed to fetch Fear & Greed: {}", e))?;

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Fear & Greed JSON: {}", e))?;

    let entry = json
        .get("data")
        .and_then(|d| d.get(0))
        .ok_or_else(|| "Missing Fear & Greed data".to_string())?;

    let value = entry
        .get("value")
        .and_then(|v| v.as_str())
        .and_then(|s| s.parse::<i32>().ok())
        .unwrap_or(50);

    let classification = entry
        .get("value_classification")
        .and_then(|v| v.as_str())
        .unwrap_or("Neutral")
        .to_string();

    let timestamp = entry
        .get("timestamp")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    Ok(SentimentData {
        value,
        classification,
        timestamp,
    })
}

#[tauri::command]
async fn search_symbols(query: String) -> Result<Vec<SymbolSearchResult>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(Vec::new());
    }

    let client = build_client()?;
    let mut encoded = String::new();
    for b in q.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                encoded.push(b as char);
            }
            b' ' => encoded.push_str("%20"),
            _ => encoded.push_str(&format!("%{:02X}", b)),
        }
    }

    let url = format!(
        "https://query1.finance.yahoo.com/v1/finance/search?q={}&quotesCount=10&newsCount=0",
        encoded
    );

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Zoekfout: {}", e))?;

    if !resp.status().is_success() {
        return Ok(Vec::new());
    }

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("JSON fout bij zoeken: {}", e))?;

    let mut out = Vec::new();
    if let Some(quotes) = json.get("quotes").and_then(|v| v.as_array()) {
        for item in quotes {
            let symbol = item
                .get("symbol")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if symbol.is_empty() {
                continue;
            }
            let name = item
                .get("shortname")
                .or_else(|| item.get("longname"))
                .and_then(|v| v.as_str())
                .unwrap_or(&symbol)
                .to_string();
            let exchange = item
                .get("exchDisp")
                .or_else(|| item.get("exchange"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let quote_type = item
                .get("quoteType")
                .and_then(|v| v.as_str())
                .unwrap_or("EQUITY")
                .to_string();

            out.push(SymbolSearchResult {
                symbol,
                name,
                exchange,
                quote_type,
            });
        }
    }

    Ok(out)
}

#[tauri::command]
async fn fetch_symbol_sectors(
    symbols: Vec<String>,
) -> Result<std::collections::HashMap<String, String>, String> {
    let client = build_client()?;
    let mut map = std::collections::HashMap::new();

    for sym in symbols {
        let upper = sym.trim().to_uppercase();
        if upper.ends_with("USDT") || upper.ends_with("USDC") || upper.ends_with("BUSD") || upper.contains("-USD") {
            map.insert(upper, "Crypto".to_string());
            continue;
        }
        if upper.ends_with("=X") {
            map.insert(upper, "Forex".to_string());
            continue;
        }
        if upper.ends_with("=F") {
            map.insert(upper, "Commodities".to_string());
            continue;
        }

        let url = format!(
            "https://query1.finance.yahoo.com/v1/finance/search?q={}&quotesCount=1&newsCount=0",
            upper.replace('^', "%5E")
        );

        let sector = match client.get(&url).send().await {
            Ok(resp) if resp.status().is_success() => {
                match resp.json::<serde_json::Value>().await {
                    Ok(json) => {
                        let q = json.get("quotes").and_then(|v| v.get(0));
                        let qtype = q.and_then(|x| x.get("quoteType")).and_then(|v| v.as_str()).unwrap_or("");
                        let sec = q
                            .and_then(|x| x.get("sectorDisp").or_else(|| x.get("sector")))
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        if !sec.is_empty() {
                            sec.to_string()
                        } else if qtype == "ETF" || qtype == "INDEX" || qtype == "MUTUALFUND" {
                            "ETF & Index".to_string()
                        } else {
                            "Overig".to_string()
                        }
                    }
                    Err(_) => "Overig".to_string(),
                }
            }
            _ => "Overig".to_string(),
        };

        map.insert(upper, sector);
    }

    Ok(map)
}

#[tauri::command]
async fn check_for_update(
    channel: String,
    current_build_id: Option<String>,
) -> Result<UpdateInfo, String> {
    let clean_channel = if channel == "main" { "main" } else { "beta" };
    let tag = format!("{}-latest", clean_channel);
    let url = format!(
        "https://api.github.com/repos/Briekdr/omnichart/releases/tags/{}",
        tag
    );

    let client = build_client()?;
    let resp = client
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Update check netwerkfout: {}", e))?;

    if !resp.status().is_success() {
        return Ok(UpdateInfo {
            available: false,
            release_tag: tag,
            published_at: String::new(),
            download_url: String::new(),
            build_id: String::new(),
        });
    }

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Update JSON fout: {}", e))?;

    let published_at = json
        .get("published_at")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let release_id = json
        .get("id")
        .and_then(|v| v.as_u64())
        .map(|n| n.to_string())
        .unwrap_or_default();

    let build_id = format!("{}:{}", release_id, published_at);

    let mut download_url = String::new();
    if let Some(assets) = json.get("assets").and_then(|v| v.as_array()) {
        for asset in assets {
            let name = asset.get("name").and_then(|v| v.as_str()).unwrap_or("");
            if name.eq_ignore_ascii_case("omnichart.exe") {
                download_url = asset
                    .get("browser_download_url")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                break;
            }
        }
    }

    let local_sha = option_env!("OMNICHART_BUILD_SHA").unwrap_or("");
    let is_new = !download_url.is_empty()
        && match current_build_id {
            Some(ref cur) if !cur.is_empty() => cur != &build_id,
            _ => !local_sha.is_empty(), // only auto-prompt if we know or have stored build_id
        };

    Ok(UpdateInfo {
        available: is_new,
        release_tag: tag,
        published_at,
        download_url,
        build_id,
    })
}

#[tauri::command]
async fn download_and_install_update(
    app: tauri::AppHandle,
    download_url: String,
) -> Result<(), String> {
    if download_url.trim().is_empty() {
        return Err("Geen download URL beschikbaar".to_string());
    }

    let client = reqwest::Client::builder()
        .user_agent("OmniChart-Updater/1.0")
        .timeout(std::time::Duration::from_secs(180))
        .build()
        .map_err(|e| format!("HTTP client fout: {}", e))?;

    let resp = client
        .get(&download_url)
        .send()
        .await
        .map_err(|e| format!("Download mislukt: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Download HTTP fout: {}", resp.status()));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Kon update niet lezen: {}", e))?;

    if bytes.len() < 1_000_000 {
        return Err("Gedownload bestand is ongeldig (te klein)".to_string());
    }

    let current_exe = std::env::current_exe()
        .map_err(|e| format!("Kon huidige exe-pad niet bepalen: {}", e))?;
    let temp_dir = std::env::temp_dir();
    let new_exe = temp_dir.join("omnichart_update.exe");
    let bat_path = temp_dir.join("omnichart_apply_update.bat");

    std::fs::write(&new_exe, &bytes)
        .map_err(|e| format!("Kon update niet wegschrijven: {}", e))?;

    let script = format!(
        "@echo off\r\ntimeout /t 2 /nobreak >nul\r\nmove /y \"{}\" \"{}\"\r\nstart \"\" \"{}\"\r\ndel \"%~f0\"\r\n",
        new_exe.display(),
        current_exe.display(),
        current_exe.display()
    );

    std::fs::write(&bat_path, script)
        .map_err(|e| format!("Kon update-script niet maken: {}", e))?;

    std::process::Command::new("cmd")
        .args(["/C", "start", "/min", "", &bat_path.to_string_lossy()])
        .spawn()
        .map_err(|e| format!("Kon updater niet starten: {}", e))?;

    app.exit(0);
    Ok(())
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("Alleen http/https links toegestaan".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| format!("Kon link niet openen: {}", e))?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            fetch_yahoo_candles,
            fetch_yahoo_quotes,
            fetch_market_news,
            fetch_fear_greed,
            search_symbols,
            fetch_symbol_sectors,
            check_for_update,
            download_and_install_update,
            open_external_url
        ])
        .run(tauri::generate_context!())
        .expect("error while running OmniChart");
}
