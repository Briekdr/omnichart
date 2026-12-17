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
    pub sparkline: Option<Vec<f64>>,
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

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CompanyOverview {
    pub symbol: String,
    pub name: String,
    pub exchange: String,
    pub currency: String,
    pub sector: String,
    pub industry: String,
    pub logo_url: String,
    pub website: String,
    pub description: String,
    pub ceo: String,
    pub hq_location: String,
    pub price: f64,
    pub previous_close: f64,
    pub change_percent: f64,
    pub day_high: Option<f64>,
    pub day_low: Option<f64>,
    pub week52_high: Option<f64>,
    pub week52_low: Option<f64>,
    pub volume: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct EpsQuarterPoint {
    pub label: String,
    pub actual: Option<f64>,
    pub estimate: Option<f64>,
    pub difference: Option<f64>,
    pub surprise_pct: Option<f64>,
    pub next_date: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FinancialPeriodPoint {
    pub label: String,
    pub revenue: f64,
    pub earnings: Option<f64>,
    pub profit_margin: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CompanyFinancials {
    pub symbol: String,
    pub currency: String,
    pub eps_quarterly: Vec<EpsQuarterPoint>,
    pub financials_quarterly: Vec<FinancialPeriodPoint>,
    pub financials_yearly: Vec<FinancialPeriodPoint>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CountryCompanyItem {
    pub symbol: String,
    pub name: String,
    pub price: f64,
    pub change_percent: f64,
    pub market_cap: Option<f64>,
    pub currency: String,
    pub sector: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CountryDashboardData {
    pub iso_numeric: String,
    pub alpha2: String,
    pub name: String,
    pub flag_url: String,
    pub capital: String,
    pub region: String,
    pub population: u64,
    pub currency_code: String,
    pub currency_name: String,
    pub top_companies: Vec<CountryCompanyItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InstitutionalHolder {
    pub organization: String,
    pub pct_held: f64,
    pub value: Option<f64>,
    pub pct_change: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InsiderTransaction {
    pub name: String,
    pub relation: String,
    pub date: String,
    pub text: String,
    pub shares: Option<f64>,
    pub value: Option<f64>,
    pub is_buy: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CompanyInsights {
    pub symbol: String,
    pub currency: String,
    pub market_cap: Option<f64>,
    pub trailing_pe: Option<f64>,
    pub forward_pe: Option<f64>,
    pub dividend_yield: Option<f64>,
    pub target_low: Option<f64>,
    pub target_mean: Option<f64>,
    pub target_high: Option<f64>,
    pub analyst_count: Option<u32>,
    pub recommendation_key: String,
    pub strong_buy: u32,
    pub buy: u32,
    pub hold: u32,
    pub sell: u32,
    pub strong_sell: u32,
    pub institutions: Vec<InstitutionalHolder>,
    pub insiders: Vec<InsiderTransaction>,
    pub next_earnings_date: Option<String>,
    pub ex_dividend_date: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ArticleContent {
    pub url: String,
    pub domain: String,
    pub title: String,
    pub site_name: String,
    pub description: String,
    pub image_url: String,
    pub paragraphs: Vec<String>,
}

static SHARED_HTTP_CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();

fn build_client() -> Result<reqwest::Client, String> {
    if let Some(client) = SHARED_HTTP_CLIENT.get() {
        return Ok(client.clone());
    }
    let built = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
        .pool_max_idle_per_host(16)
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {}", e))?;
    let _ = SHARED_HTTP_CLIENT.set(built.clone());
    Ok(SHARED_HTTP_CLIENT.get().cloned().unwrap_or(built))
}

fn normalize_yahoo_symbol(raw: &str) -> String {
    let s = raw.trim().to_uppercase();
    if s.ends_with(".A") || s.ends_with(".B") {
        let prefix = &s[..s.len() - 2];
        let cls = &s[s.len() - 1..];
        return format!("{}-{}", prefix, cls);
    }
    s
}

#[tauri::command]
async fn fetch_yahoo_candles(
    symbol: String,
    interval: String,
    range: String,
) -> Result<Vec<Candle>, String> {
    let client = build_client()?;
    let norm = normalize_yahoo_symbol(&symbol);
    let encoded_symbol = norm.replace('^', "%5E");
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

    // Filter isolated intraday bad ticks / opening auction spikes (e.g., LSE IOB 0QXR.IL)
    if interval != "1d" && interval != "1wk" && candles.len() >= 5 {
        for i in 1..candles.len() - 1 {
            let prev_c = candles[i - 1].close;
            let next_c = candles[i + 1].close;
            if prev_c > 0.0 && next_c > 0.0 && ((prev_c - next_c).abs() / prev_c) < 0.12 {
                let anchor = (prev_c + next_c) * 0.5;
                let c = &mut candles[i];
                let bad_body = c.close > anchor * 1.35
                    || c.close < anchor * 0.65
                    || c.open > anchor * 1.35
                    || c.open < anchor * 0.65;
                if bad_body {
                    c.open = prev_c;
                    c.close = anchor;
                    c.high = prev_c.max(anchor);
                    c.low = prev_c.min(anchor);
                } else {
                    let body_top = c.open.max(c.close);
                    let body_bot = c.open.min(c.close);
                    if c.high > anchor * 1.35 {
                        c.high = body_top * 1.03;
                    }
                    if c.low < anchor * 0.65 {
                        c.low = body_bot * 0.97;
                    }
                }
            }
        }
    }

    Ok(candles)
}

fn extract_previous_close(
    result_obj: &serde_json::Value,
    meta: &serde_json::Value,
    fallback_price: f64,
) -> f64 {
    if let Some(pc) = meta.get("previousClose").and_then(|v| v.as_f64()) {
        if pc > 0.0 {
            return pc;
        }
    }
    if let Some(closes) = result_obj
        .get("indicators")
        .and_then(|i| i.get("quote"))
        .and_then(|q| q.get(0))
        .and_then(|q| q.get("close"))
        .and_then(|c| c.as_array())
    {
        let valid: Vec<f64> = closes.iter().filter_map(|v| v.as_f64()).collect();
        if valid.len() >= 2 {
            return valid[valid.len() - 2];
        }
    }
    meta.get("chartPreviousClose")
        .and_then(|v| v.as_f64())
        .unwrap_or(fallback_price)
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
                "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval=1d&range=10d",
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

            let result_obj = json
                .get("chart")
                .and_then(|c| c.get("result"))
                .and_then(|r| r.get(0))?;
            let meta = result_obj.get("meta")?;

            let price = meta
                .get("regularMarketPrice")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let prev_close = extract_previous_close(result_obj, meta, price);

            let change_percent = if prev_close > 0.0 {
                ((price - prev_close) / prev_close) * 100.0
            } else {
                0.0
            };

            let currency = meta
                .get("currency")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());

            let sparkline: Option<Vec<f64>> = result_obj
                .get("indicators")
                .and_then(|i| i.get("quote"))
                .and_then(|q| q.get(0))
                .and_then(|q| q.get("close"))
                .and_then(|c| c.as_array())
                .map(|arr| arr.iter().filter_map(|v| v.as_f64()).collect::<Vec<f64>>())
                .filter(|v| v.len() >= 2);

            if price > 0.0 {
                Some(Quote {
                    symbol: sym,
                    price,
                    change_percent,
                    previous_close: prev_close,
                    currency,
                    sparkline,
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

    let raw_query = query.map(|q| q.trim().to_string()).unwrap_or_default();
    let is_general = raw_query.is_empty();
    let upper_q = raw_query.to_uppercase();
    let is_crypto = upper_q.contains("USDT")
        || upper_q.contains("USDC")
        || upper_q.contains("BUSD")
        || upper_q.contains("-USD")
        || upper_q == "BTC"
        || upper_q == "ETH"
        || upper_q == "SOL";

    let symbol_query = if is_general {
        "^GSPC,BTC-USD,AAPL,NVDA,EURUSD=X".to_string()
    } else {
        raw_query
    };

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

    if (is_general || is_crypto) && all_news.len() < 5 {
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

    let mut download_url = String::new();
    let mut asset_updated_at = String::new();
    if let Some(assets) = json.get("assets").and_then(|v| v.as_array()) {
        for asset in assets {
            let name = asset.get("name").and_then(|v| v.as_str()).unwrap_or("");
            if name.eq_ignore_ascii_case("omnichart.exe") {
                download_url = asset
                    .get("browser_download_url")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                asset_updated_at = asset
                    .get("updated_at")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                break;
            }
        }
    }

    let remote_ts_str = if !asset_updated_at.is_empty() {
        &asset_updated_at
    } else {
        &published_at
    };
    let build_id = format!("{}:{}", release_id, remote_ts_str);
    let remote_unix = parse_iso8601_unix(remote_ts_str).unwrap_or(0);
    let local_unix: u64 = option_env!("OMNICHART_BUILD_UNIX")
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);

    // Prevent loop: if this exact asset timestamp was already installed OR is within 10m compile/upload window
    let already_installed_this_asset = current_build_id
        .as_deref()
        .map(|cur| !cur.is_empty() && cur == build_id)
        .unwrap_or(false);
    let is_newer_by_time = local_unix > 0 && remote_unix > local_unix.saturating_add(600);
    let is_new = !download_url.is_empty() && !already_installed_this_asset && is_newer_by_time;

    Ok(UpdateInfo {
        available: is_new,
        release_tag: tag,
        published_at,
        download_url,
        build_id,
    })
}

fn parse_iso8601_unix(s: &str) -> Option<u64> {
    let clean = s.trim();
    if clean.len() < 19 {
        return None;
    }
    let y: i64 = clean[0..4].parse().ok()?;
    let m: i64 = clean[5..7].parse().ok()?;
    let d: i64 = clean[8..10].parse().ok()?;
    let hh: i64 = clean[11..13].parse().ok()?;
    let mm: i64 = clean[14..16].parse().ok()?;
    let ss: i64 = clean[17..19].parse().ok()?;
    let y_adj = y - if m <= 2 { 1 } else { 0 };
    let era = if y_adj >= 0 { y_adj } else { y_adj - 399 } / 400;
    let yoe = y_adj - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    let secs = days * 86400 + hh * 3600 + mm * 60 + ss;
    u64::try_from(secs).ok()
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
        "@echo off\r\nset \"SRC={}\"\r\nset \"DST={}\"\r\nset /a tries=0\r\n:retry\r\ntimeout /t 1 /nobreak >nul\r\ncopy /y \"%SRC%\" \"%DST%\" >nul 2>&1\r\nif not errorlevel 1 goto launched\r\nset /a tries+=1\r\nif %tries% LSS 15 goto retry\r\n:launched\r\ndel \"%SRC%\" >nul 2>&1\r\nstart \"\" \"%DST%\"\r\ndel \"%~f0\"\r\n",
        new_exe.display(),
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

#[tauri::command]
async fn fetch_company_overview(symbol: String) -> Result<CompanyOverview, String> {
    let clean = normalize_yahoo_symbol(&symbol);
    let client = build_client()?;

    // Handle Binance crypto pairs directly
    if clean.ends_with("USDT") || clean.ends_with("USDC") || clean.ends_with("BUSD") {
        let url = format!(
            "https://api.binance.com/api/v3/ticker/24hr?symbol={}",
            clean
        );
        let resp = client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("Binance fout: {}", e))?;
        let json: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| format!("Binance JSON fout: {}", e))?;

        let price = json
            .get("lastPrice")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(0.0);
        let prev = json
            .get("prevClosePrice")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(price);
        let pct = json
            .get("priceChangePercent")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(0.0);
        let high = json
            .get("highPrice")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<f64>().ok());
        let low = json
            .get("lowPrice")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<f64>().ok());
        let vol = json
            .get("volume")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<f64>().ok());

        let base_coin = clean
            .trim_end_matches("USDT")
            .trim_end_matches("USDC")
            .trim_end_matches("BUSD")
            .to_lowercase();
        let logo_url = format!("https://assets.coincap.io/assets/icons/{}@2x.png", base_coin);

        return Ok(CompanyOverview {
            symbol: clean.clone(),
            name: clean,
            exchange: "Binance Spot".to_string(),
            currency: "USDT".to_string(),
            sector: "Crypto".to_string(),
            industry: "Digital Assets".to_string(),
            logo_url,
            website: String::new(),
            description: String::new(),
            ceo: String::new(),
            hq_location: String::new(),
            price,
            previous_close: prev,
            change_percent: pct,
            day_high: high,
            day_low: low,
            week52_high: None,
            week52_low: None,
            volume: vol,
        });
    }

    let encoded = clean.replace('^', "%5E");
    let chart_url = format!(
        "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval=1d&range=5d",
        encoded
    );
    let search_url = format!(
        "https://query1.finance.yahoo.com/v1/finance/search?q={}&quotesCount=1&newsCount=0",
        encoded
    );

    let auth_opt = if !clean.starts_with('^') && !clean.contains("=X") && !clean.contains("=F") {
        fetch_yahoo_cookie_and_crumb(&client).await.ok()
    } else {
        None
    };

    let (chart_res, search_res, profile_res) = tokio::join!(
        client.get(&chart_url).send(),
        client.get(&search_url).send(),
        async {
            if let Some((cookie, crumb)) = &auth_opt {
                let profile_url = format!(
                    "https://query1.finance.yahoo.com/v10/finance/quoteSummary/{}?modules=assetProfile&crumb={}",
                    encoded, crumb
                );
                Some(
                    client
                        .get(&profile_url)
                        .header(reqwest::header::COOKIE, cookie)
                        .send()
                        .await,
                )
            } else {
                None
            }
        }
    );

    let mut name = clean.clone();
    let mut exchange = String::new();
    let mut currency = "USD".to_string();
    let mut price = 0.0;
    let mut previous_close = 0.0;
    let mut day_high = None;
    let mut day_low = None;
    let mut week52_high = None;
    let mut week52_low = None;
    let mut volume = None;

    if let Ok(resp) = chart_res {
        if let Ok(json) = resp.json::<serde_json::Value>().await {
            if let Some(result_obj) = json
                .get("chart")
                .and_then(|c| c.get("result"))
                .and_then(|r| r.get(0))
            {
                if let Some(meta) = result_obj.get("meta") {
                    if let Some(n) = meta
                        .get("longName")
                        .or_else(|| meta.get("shortName"))
                        .and_then(|v| v.as_str())
                    {
                        name = n.to_string();
                    }
                    if let Some(ex) = meta
                        .get("fullExchangeName")
                        .or_else(|| meta.get("exchangeName"))
                        .and_then(|v| v.as_str())
                    {
                        exchange = ex.to_string();
                    }
                    if let Some(cur) = meta.get("currency").and_then(|v| v.as_str()) {
                        currency = cur.to_string();
                    }
                    price = meta
                        .get("regularMarketPrice")
                        .and_then(|v| v.as_f64())
                        .unwrap_or(0.0);
                    previous_close = extract_previous_close(result_obj, meta, price);
                    day_high = meta.get("regularMarketDayHigh").and_then(|v| v.as_f64());
                    day_low = meta.get("regularMarketDayLow").and_then(|v| v.as_f64());
                    week52_high = meta.get("fiftyTwoWeekHigh").and_then(|v| v.as_f64());
                    week52_low = meta.get("fiftyTwoWeekLow").and_then(|v| v.as_f64());
                    volume = meta.get("regularMarketVolume").and_then(|v| v.as_f64());
                }
            }
        }
    }

    let mut sector = String::new();
    let mut industry = String::new();
    if let Ok(resp) = search_res {
        if let Ok(json) = resp.json::<serde_json::Value>().await {
            if let Some(q) = json.get("quotes").and_then(|v| v.get(0)) {
                if let Some(s) = q
                    .get("sectorDisp")
                    .or_else(|| q.get("sector"))
                    .and_then(|v| v.as_str())
                {
                    sector = s.to_string();
                }
                if let Some(ind) = q
                    .get("industryDisp")
                    .or_else(|| q.get("industry"))
                    .and_then(|v| v.as_str())
                {
                    industry = ind.to_string();
                }
            }
        }
    }

    let change_percent = if previous_close > 0.0 {
        ((price - previous_close) / previous_close) * 100.0
    } else {
        0.0
    };

    let mut logo_url = String::new();
    let mut website = String::new();
    let mut description = String::new();
    let mut ceo = String::new();
    let mut hq_location = String::new();

    if let Some(Ok(resp)) = profile_res {
        if let Ok(json) = resp.json::<serde_json::Value>().await {
            if let Some(prof) = json.pointer("/quoteSummary/result/0/assetProfile") {
                let city = prof.get("city").and_then(|v| v.as_str()).unwrap_or("").trim();
                let country = prof.get("country").and_then(|v| v.as_str()).unwrap_or("").trim();
                if !city.is_empty() && !country.is_empty() {
                    hq_location = format!("{}, {}", city, country);
                } else if !country.is_empty() {
                    hq_location = country.to_string();
                }
                if let Some(officers) = prof.get("companyOfficers").and_then(|v| v.as_array()) {
                    let found_ceo = officers.iter().find(|o| {
                        let title = o
                            .get("title")
                            .and_then(|t| t.as_str())
                            .unwrap_or("")
                            .to_lowercase();
                        title.contains("chief executive") || title.contains("ceo")
                    });
                    if let Some(officer) = found_ceo.or_else(|| officers.first()) {
                        if let Some(cname) = officer.get("name").and_then(|n| n.as_str()) {
                            ceo = cname
                                .trim()
                                .trim_start_matches("Mr. ")
                                .trim_start_matches("Ms. ")
                                .trim_start_matches("Mrs. ")
                                .trim_start_matches("Dr. ")
                                .trim()
                                .to_string();
                        }
                    }
                }
                if let Some(w) = prof.get("website").and_then(|v| v.as_str()) {
                    let trimmed = w.trim();
                    if !trimmed.is_empty() {
                        website = trimmed.to_string();
                        let dom = trimmed
                            .trim_start_matches("https://")
                            .trim_start_matches("http://")
                            .split('/')
                            .next()
                            .unwrap_or("")
                            .trim_start_matches("www.");
                        if !dom.is_empty() {
                            logo_url = format!(
                                "https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://{}&size=128",
                                dom
                            );
                        }
                    }
                }
                if sector.is_empty() {
                    if let Some(s) = prof.get("sector").and_then(|v| v.as_str()) {
                        sector = s.to_string();
                    }
                }
                if industry.is_empty() {
                    if let Some(ind) = prof.get("industry").and_then(|v| v.as_str()) {
                        industry = ind.to_string();
                    }
                }
                if let Some(summary) = prof.get("longBusinessSummary").and_then(|v| v.as_str()) {
                    if !summary.trim().is_empty() {
                        description = summary.trim().to_string();
                    }
                }
            }
        }
    }

    if !clean.starts_with('^') && !clean.contains("=X") && !clean.contains("=F") {
        let short_brand = name
            .replace(" SA/NV", "")
            .replace(" N.V.", "")
            .replace(" B.V.", "")
            .replace(" S.A.", "")
            .replace(" SA", "")
            .replace(" NV", "")
            .replace(" Inc.", "")
            .replace(" Corp.", "")
            .replace(" Corporation", "")
            .replace(" Limited", "")
            .replace(" Ltd.", "")
            .replace(" PLC", "")
            .replace(" SE", "")
            .replace(" AG", "")
            .replace(',', "")
            .trim()
            .to_string();

        let mut enc_brand = String::new();
        for b in short_brand.bytes() {
            match b {
                b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' => enc_brand.push(b as char),
                b' ' => enc_brand.push_str("%20"),
                _ => enc_brand.push_str(&format!("%{:02X}", b)),
            }
        }

        let clearbit_url = format!(
            "https://autocomplete.clearbit.com/v1/companies/suggest?query={}",
            enc_brand
        );
        let wiki_url = format!(
            "https://en.wikipedia.org/api/rest_v1/page/summary/{}",
            enc_brand.replace("%20", "_")
        );

        let (cb_res, wiki_res) = tokio::join!(
            client.get(&clearbit_url).send(),
            client.get(&wiki_url).send()
        );

        if website.is_empty() || logo_url.is_empty() {
            if let Ok(resp) = cb_res {
                if let Ok(arr) = resp.json::<serde_json::Value>().await {
                    if let Some(first) = arr.as_array().and_then(|a| a.first()) {
                        if let Some(dom) = first.get("domain").and_then(|v| v.as_str()) {
                            if website.is_empty() {
                                website = format!("https://{}", dom);
                            }
                            if logo_url.is_empty() {
                                logo_url = format!(
                                    "https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://{}&size=128",
                                    dom
                                );
                            }
                        }
                    }
                }
            }
        }

        if description.is_empty() {
            if let Ok(resp) = wiki_res {
                if resp.status().is_success() {
                    if let Ok(json) = resp.json::<serde_json::Value>().await {
                        if let Some(ext) = json.get("extract").and_then(|v| v.as_str()) {
                            description = ext.to_string();
                        }
                    }
                }
            }
        }
    }

    Ok(CompanyOverview {
        symbol: clean,
        name,
        exchange,
        currency,
        sector,
        industry,
        logo_url,
        website,
        description,
        ceo,
        hq_location,
        price,
        previous_close,
        change_percent,
        day_high,
        day_low,
        week52_high,
        week52_low,
        volume,
    })
}

fn format_quarter_label(raw: &str) -> String {
    if let Some((q, yr)) = raw.split_once('Q') {
        let short_yr = if yr.len() >= 2 { &yr[yr.len() - 2..] } else { yr };
        return format!("Q{} FY{}", q, short_yr);
    }
    raw.to_string()
}

#[derive(Clone)]
struct CachedYahooAuth {
    cookie: String,
    crumb: String,
    fetched_at: std::time::Instant,
}

static YAHOO_AUTH_CACHE: std::sync::OnceLock<tokio::sync::RwLock<Option<CachedYahooAuth>>> =
    std::sync::OnceLock::new();

fn yahoo_auth_lock() -> &'static tokio::sync::RwLock<Option<CachedYahooAuth>> {
    YAHOO_AUTH_CACHE.get_or_init(|| tokio::sync::RwLock::new(None))
}

async fn fetch_yahoo_cookie_and_crumb(client: &reqwest::Client) -> Result<(String, String), String> {
    const AUTH_TTL_SECS: u64 = 900;
    {
        let guard = yahoo_auth_lock().read().await;
        if let Some(cached) = guard.as_ref() {
            if cached.fetched_at.elapsed().as_secs() < AUTH_TTL_SECS && !cached.crumb.is_empty() {
                return Ok((cached.cookie.clone(), cached.crumb.clone()));
            }
        }
    }

    let mut write_guard = yahoo_auth_lock().write().await;
    if let Some(cached) = write_guard.as_ref() {
        if cached.fetched_at.elapsed().as_secs() < AUTH_TTL_SECS && !cached.crumb.is_empty() {
            return Ok((cached.cookie.clone(), cached.crumb.clone()));
        }
    }

    let cookie_resp = client
        .get("https://fc.yahoo.com")
        .send()
        .await
        .map_err(|e| format!("Yahoo cookie error: {}", e))?;

    let mut cookie_parts: Vec<String> = Vec::new();
    for val in cookie_resp.headers().get_all(reqwest::header::SET_COOKIE) {
        if let Ok(s) = val.to_str() {
            if let Some(kv) = s.split(';').next() {
                cookie_parts.push(kv.trim().to_string());
            }
        }
    }
    let cookie_header = cookie_parts.join("; ");

    let crumb_resp = client
        .get("https://query1.finance.yahoo.com/v1/test/getcrumb")
        .header(reqwest::header::COOKIE, &cookie_header)
        .send()
        .await
        .map_err(|e| format!("Yahoo crumb error: {}", e))?;

    let crumb = crumb_resp
        .text()
        .await
        .map_err(|e| format!("Yahoo crumb read error: {}", e))?
        .trim()
        .to_string();

    if crumb.is_empty() || crumb.contains('<') {
        return Err("Kon geen geldige Yahoo Finance crumb ophalen".to_string());
    }

    *write_guard = Some(CachedYahooAuth {
        cookie: cookie_header.clone(),
        crumb: crumb.clone(),
        fetched_at: std::time::Instant::now(),
    });

    Ok((cookie_header, crumb))
}

#[tauri::command]
async fn fetch_company_financials(symbol: String) -> Result<CompanyFinancials, String> {
    let clean = normalize_yahoo_symbol(&symbol);
    if clean.ends_with("USDT")
        || clean.ends_with("USDC")
        || clean.ends_with("BUSD")
        || clean.contains("=X")
        || clean.contains("=F")
        || clean.starts_with('^')
    {
        return Ok(CompanyFinancials {
            symbol: clean,
            currency: "USD".to_string(),
            eps_quarterly: vec![],
            financials_quarterly: vec![],
            financials_yearly: vec![],
        });
    }

    let client = build_client()?;
    let (cookie_header, crumb) = fetch_yahoo_cookie_and_crumb(&client).await?;

    let encoded = clean.replace('^', "%5E");
    let url = format!(
        "https://query1.finance.yahoo.com/v10/finance/quoteSummary/{}?modules=earnings,calendarEvents&crumb={}",
        encoded, crumb
    );

    let resp = client
        .get(&url)
        .header(reqwest::header::COOKIE, &cookie_header)
        .send()
        .await
        .map_err(|e| format!("Yahoo quoteSummary error: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Yahoo quoteSummary HTTP {}", resp.status()));
    }

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Yahoo quoteSummary JSON error: {}", e))?;

    let result = json
        .get("quoteSummary")
        .and_then(|q| q.get("result"))
        .and_then(|r| r.get(0))
        .ok_or_else(|| "Geen financiele data beschikbaar".to_string())?;

    let earnings = result.get("earnings");
    let currency = earnings
        .and_then(|e| e.get("financialCurrency"))
        .and_then(|v| v.as_str())
        .unwrap_or("USD")
        .to_string();

    // Parse EPS quarterly points
    let mut eps_quarterly: Vec<EpsQuarterPoint> = Vec::new();
    if let Some(arr) = earnings
        .and_then(|e| e.get("earningsChart"))
        .and_then(|c| c.get("quarterly"))
        .and_then(|q| q.as_array())
    {
        for item in arr {
            let raw_q = item
                .get("fiscalQuarter")
                .or_else(|| item.get("date"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if raw_q.is_empty() {
                continue;
            }
            let actual = item
                .get("actual")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64());
            let estimate = item
                .get("estimate")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64());
            let difference = item
                .get("difference")
                .and_then(|v| v.as_str())
                .and_then(|s| s.parse::<f64>().ok())
                .or_else(|| match (actual, estimate) {
                    (Some(a), Some(e)) => Some(a - e),
                    _ => None,
                });
            let surprise_pct = item
                .get("surprisePct")
                .and_then(|v| v.as_str())
                .and_then(|s| s.parse::<f64>().ok());

            if actual.is_some() || estimate.is_some() {
                eps_quarterly.push(EpsQuarterPoint {
                    label: format_quarter_label(raw_q),
                    actual,
                    estimate,
                    difference,
                    surprise_pct,
                    next_date: None,
                });
            }
        }
    }

    // Add upcoming quarter estimate if available
    if let Some(ec) = earnings.and_then(|e| e.get("earningsChart")) {
        let next_est = ec
            .get("currentQuarterEstimate")
            .and_then(|v| v.get("raw"))
            .and_then(|v| v.as_f64());
        let next_fq = ec
            .get("currentFiscalQuarter")
            .and_then(|v| v.as_str())
            .map(format_quarter_label)
            .or_else(|| {
                let d = ec.get("currentQuarterEstimateDate").and_then(|v| v.as_str())?;
                let y = ec.get("currentQuarterEstimateYear").and_then(|v| v.as_i64())?;
                Some(format_quarter_label(&format!("{}{}", d, y)))
            });

        let next_date = result
            .get("calendarEvents")
            .and_then(|c| c.get("earnings"))
            .and_then(|e| e.get("earningsDate"))
            .and_then(|arr| arr.get(0))
            .and_then(|d| d.get("fmt"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or_else(|| {
                ec.get("earningsDate")
                    .and_then(|arr| arr.get(0))
                    .and_then(|d| d.get("fmt"))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
            });

        if let (Some(label), Some(est)) = (next_fq, next_est) {
            if !eps_quarterly.iter().any(|p| p.label == label) {
                eps_quarterly.push(EpsQuarterPoint {
                    label,
                    actual: None,
                    estimate: Some(est),
                    difference: None,
                    surprise_pct: None,
                    next_date,
                });
            }
        }
    }

    // Parse Revenue vs Earnings (Quarterly)
    let mut financials_quarterly: Vec<FinancialPeriodPoint> = Vec::new();
    if let Some(arr) = earnings
        .and_then(|e| e.get("financialsChart"))
        .and_then(|f| f.get("quarterly"))
        .and_then(|q| q.as_array())
    {
        for item in arr {
            let raw_q = item
                .get("fiscalQuarter")
                .or_else(|| item.get("date"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let revenue = item
                .get("revenue")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let earn_obj = item.get("earnings");
            let earn_raw = earn_obj.and_then(|v| v.get("raw")).and_then(|v| v.as_f64());
            let earn_fmt_is_null = earn_obj
                .and_then(|v| v.get("fmt"))
                .map(|v| v.is_null())
                .unwrap_or(true);
            let earn = match earn_raw {
                Some(v) if v == 0.0 && earn_fmt_is_null => None,
                other => other,
            };
            let profit_margin = if earn.is_none() {
                None
            } else {
                item.get("profitMargin")
                    .and_then(|v| v.get("raw"))
                    .and_then(|v| v.as_f64())
                    .map(|m| m * 100.0)
                    .or_else(|| {
                        earn.and_then(|e| {
                            if revenue > 0.0 {
                                Some((e / revenue) * 100.0)
                            } else {
                                None
                            }
                        })
                    })
            };

            if !raw_q.is_empty() && (revenue > 0.0 || earn.unwrap_or(0.0) != 0.0) {
                financials_quarterly.push(FinancialPeriodPoint {
                    label: format_quarter_label(raw_q),
                    revenue,
                    earnings: earn,
                    profit_margin,
                });
            }
        }
    }

    // Parse Revenue vs Earnings (Yearly)
    let mut financials_yearly: Vec<FinancialPeriodPoint> = Vec::new();
    if let Some(arr) = earnings
        .and_then(|e| e.get("financialsChart"))
        .and_then(|f| f.get("yearly"))
        .and_then(|q| q.as_array())
    {
        for item in arr {
            let label = item
                .get("date")
                .and_then(|v| {
                    v.as_i64()
                        .map(|n| n.to_string())
                        .or_else(|| v.as_str().map(|s| s.to_string()))
                })
                .unwrap_or_default();
            let revenue = item
                .get("revenue")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let earn_obj = item.get("earnings");
            let earn_raw = earn_obj.and_then(|v| v.get("raw")).and_then(|v| v.as_f64());
            let earn_fmt_is_null = earn_obj
                .and_then(|v| v.get("fmt"))
                .map(|v| v.is_null())
                .unwrap_or(true);
            let earn = match earn_raw {
                Some(v) if v == 0.0 && earn_fmt_is_null => None,
                other => other,
            };
            let profit_margin = if earn.is_none() {
                None
            } else {
                item.get("profitMargin")
                    .and_then(|v| v.get("raw"))
                    .and_then(|v| v.as_f64())
                    .map(|m| m * 100.0)
                    .or_else(|| {
                        earn.and_then(|e| {
                            if revenue > 0.0 {
                                Some((e / revenue) * 100.0)
                            } else {
                                None
                            }
                        })
                    })
            };

            if !label.is_empty() && (revenue > 0.0 || earn.unwrap_or(0.0) != 0.0) {
                financials_yearly.push(FinancialPeriodPoint {
                    label,
                    revenue,
                    earnings: earn,
                    profit_margin,
                });
            }
        }
    }

    Ok(CompanyFinancials {
        symbol: clean,
        currency,
        eps_quarterly,
        financials_quarterly,
        financials_yearly,
    })
}

fn iso_numeric_to_alpha2(iso: &str) -> Option<&'static str> {
    let padded = format!("{:0>3}", iso.trim());
    match padded.as_str() {
        "004" => Some("AF"), "008" => Some("AL"), "012" => Some("DZ"), "020" => Some("AD"),
        "024" => Some("AO"), "028" => Some("AG"), "032" => Some("AR"), "036" => Some("AU"),
        "040" => Some("AT"), "044" => Some("BS"), "048" => Some("BH"), "050" => Some("BD"),
        "051" => Some("AM"), "052" => Some("BB"), "056" => Some("BE"), "064" => Some("BT"),
        "068" => Some("BO"), "070" => Some("BA"), "072" => Some("BW"), "076" => Some("BR"),
        "084" => Some("BZ"), "090" => Some("SB"), "096" => Some("BN"), "100" => Some("BG"),
        "104" => Some("MM"), "108" => Some("BI"), "112" => Some("BY"), "116" => Some("KH"),
        "120" => Some("CM"), "124" => Some("CA"), "132" => Some("CV"), "140" => Some("CF"),
        "144" => Some("LK"), "148" => Some("TD"), "152" => Some("CL"), "156" => Some("CN"),
        "158" => Some("TW"), "170" => Some("CO"), "174" => Some("KM"), "178" => Some("CG"),
        "180" => Some("CD"), "188" => Some("CR"), "191" => Some("HR"), "192" => Some("CU"),
        "196" => Some("CY"), "203" => Some("CZ"), "204" => Some("BJ"), "208" => Some("DK"),
        "212" => Some("DM"), "214" => Some("DO"), "218" => Some("EC"), "222" => Some("SV"),
        "226" => Some("GQ"), "231" => Some("ET"), "232" => Some("ER"), "233" => Some("EE"),
        "242" => Some("FJ"), "246" => Some("FI"), "250" => Some("FR"), "262" => Some("DJ"),
        "266" => Some("GA"), "268" => Some("GE"), "270" => Some("GM"), "275" => Some("PS"),
        "276" => Some("DE"), "288" => Some("GH"), "300" => Some("GR"), "308" => Some("GD"),
        "320" => Some("GT"), "324" => Some("GN"), "328" => Some("GY"), "332" => Some("HT"),
        "340" => Some("HN"), "344" => Some("HK"), "348" => Some("HU"), "352" => Some("IS"),
        "356" => Some("IN"), "360" => Some("ID"), "364" => Some("IR"), "368" => Some("IQ"),
        "372" => Some("IE"), "376" => Some("IL"), "380" => Some("IT"), "384" => Some("CI"),
        "388" => Some("JM"), "392" => Some("JP"), "398" => Some("KZ"), "400" => Some("JO"),
        "404" => Some("KE"), "408" => Some("KP"), "410" => Some("KR"), "414" => Some("KW"),
        "417" => Some("KG"), "418" => Some("LA"), "422" => Some("LB"), "426" => Some("LS"),
        "428" => Some("LV"), "430" => Some("LR"), "434" => Some("LY"), "438" => Some("LI"),
        "440" => Some("LT"), "442" => Some("LU"), "450" => Some("MG"), "454" => Some("MW"),
        "458" => Some("MY"), "462" => Some("MV"), "466" => Some("ML"), "470" => Some("MT"),
        "478" => Some("MR"), "480" => Some("MU"), "484" => Some("MX"), "492" => Some("MC"),
        "496" => Some("MN"), "498" => Some("MD"), "499" => Some("ME"), "504" => Some("MA"),
        "508" => Some("MZ"), "512" => Some("OM"), "516" => Some("NA"), "524" => Some("NP"),
        "528" => Some("NL"), "554" => Some("NZ"), "558" => Some("NI"), "562" => Some("NE"),
        "566" => Some("NG"), "578" => Some("NO"), "586" => Some("PK"), "591" => Some("PA"),
        "598" => Some("PG"), "600" => Some("PY"), "604" => Some("PE"), "608" => Some("PH"),
        "616" => Some("PL"), "620" => Some("PT"), "630" => Some("PR"), "634" => Some("QA"),
        "642" => Some("RO"), "643" => Some("RU"), "646" => Some("RW"), "682" => Some("SA"),
        "686" => Some("SN"), "688" => Some("RS"), "694" => Some("SL"), "702" => Some("SG"),
        "703" => Some("SK"), "704" => Some("VN"), "705" => Some("SI"), "706" => Some("SO"),
        "710" => Some("ZA"), "716" => Some("ZW"), "724" => Some("ES"), "728" => Some("SS"),
        "729" => Some("SD"), "740" => Some("SR"), "748" => Some("SZ"), "752" => Some("SE"),
        "756" => Some("CH"), "760" => Some("SY"), "762" => Some("TJ"), "764" => Some("TH"),
        "768" => Some("TG"), "780" => Some("TT"), "784" => Some("AE"), "788" => Some("TN"),
        "792" => Some("TR"), "795" => Some("TM"), "800" => Some("UG"), "804" => Some("UA"),
        "807" => Some("MK"), "818" => Some("EG"), "826" => Some("GB"), "834" => Some("TZ"),
        "840" => Some("US"), "854" => Some("BF"), "858" => Some("UY"), "860" => Some("UZ"),
        "862" => Some("VE"), "887" => Some("YE"), "894" => Some("ZM"),
        _ => None,
    }
}

static COUNTRY_DASH_CACHE: std::sync::OnceLock<
    tokio::sync::RwLock<std::collections::HashMap<String, (std::time::Instant, CountryDashboardData)>>,
> = std::sync::OnceLock::new();

fn country_cache_lock(
) -> &'static tokio::sync::RwLock<std::collections::HashMap<String, (std::time::Instant, CountryDashboardData)>> {
    COUNTRY_DASH_CACHE.get_or_init(|| tokio::sync::RwLock::new(std::collections::HashMap::new()))
}

#[tauri::command]
async fn fetch_country_dashboard(iso_numeric: String) -> Result<CountryDashboardData, String> {
    let clean_iso = format!("{:0>3}", iso_numeric.trim());
    {
        let guard = country_cache_lock().read().await;
        if let Some((ts, cached)) = guard.get(&clean_iso) {
            if ts.elapsed().as_secs() < 600 {
                return Ok(cached.clone());
            }
        }
    }

    let client = build_client()?;

    let alpha2 = iso_numeric_to_alpha2(&clean_iso)
        .unwrap_or("")
        .to_string();

    let mut name = String::new();
    let mut flag_url = String::new();
    let mut capital = String::new();
    let mut region = String::new();
    let mut population: u64 = 0;
    let mut currency_code = String::new();
    let mut currency_name = String::new();

    if !alpha2.is_empty() {
        flag_url = format!("https://flagcdn.com/{}.svg", alpha2.to_lowercase());
    }

    let rest_url = format!(
        "https://restcountries.com/v3.1/alpha/{}?fields=name,capital,region,population,currencies",
        alpha2
    );

    let (rest_res, screener_res) = tokio::join!(
        async {
            if alpha2.is_empty() {
                return None;
            }
            client
                .get(&rest_url)
                .timeout(std::time::Duration::from_secs(5))
                .send()
                .await
                .ok()
        },
        async {
            if alpha2.is_empty() {
                return None;
            }
            let (cookie_header, crumb) = fetch_yahoo_cookie_and_crumb(&client).await.ok()?;
            let screener_url = format!(
                "https://query1.finance.yahoo.com/v1/finance/screener?crumb={}",
                crumb
            );
            let body = serde_json::json!({
                "size": 10,
                "offset": 0,
                "sortField": "intradaymarketcap",
                "sortType": "DESC",
                "quoteType": "EQUITY",
                "query": {
                    "operator": "and",
                    "operands": [
                        { "operator": "eq", "operands": ["region", alpha2.to_lowercase()] }
                    ]
                }
            });
            client
                .post(&screener_url)
                .header(reqwest::header::COOKIE, &cookie_header)
                .timeout(std::time::Duration::from_secs(5))
                .json(&body)
                .send()
                .await
                .ok()
        }
    );

    if let Some(resp) = rest_res {
        if resp.status().is_success() {
            if let Ok(json) = resp.json::<serde_json::Value>().await {
                let obj = if json.is_array() {
                    json.get(0).cloned()
                } else {
                    Some(json)
                };
                if let Some(obj) = obj {
                    if let Some(n) = obj.pointer("/name/common").and_then(|v| v.as_str()) {
                        name = n.to_string();
                    }
                    if let Some(cap) = obj
                        .get("capital")
                        .and_then(|c| c.as_array())
                        .and_then(|a| a.first())
                        .and_then(|v| v.as_str())
                    {
                        capital = cap.to_string();
                    }
                    if let Some(reg) = obj.get("region").and_then(|v| v.as_str()) {
                        region = reg.to_string();
                    }
                    if let Some(pop) = obj.get("population").and_then(|v| v.as_u64()) {
                        population = pop;
                    }
                    if let Some(curs) = obj.get("currencies").and_then(|v| v.as_object()) {
                        if let Some((code, meta)) = curs.iter().next() {
                            currency_code = code.to_string();
                            if let Some(cname) = meta.get("name").and_then(|v| v.as_str()) {
                                currency_name = cname.to_string();
                            }
                        }
                    }
                }
            }
        }
    }

    let mut top_companies: Vec<CountryCompanyItem> = Vec::new();
    if let Some(resp) = screener_res {
        if resp.status().is_success() {
            if let Ok(sjson) = resp.json::<serde_json::Value>().await {
                if let Some(quotes) = sjson
                    .pointer("/finance/result/0/quotes")
                    .and_then(|q| q.as_array())
                {
                    for q in quotes {
                        let sym = q
                            .get("symbol")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        if sym.is_empty() {
                            continue;
                        }
                        let cname = q
                            .get("longName")
                            .or_else(|| q.get("shortName"))
                            .and_then(|v| v.as_str())
                            .unwrap_or(&sym)
                            .to_string();
                        let price = q
                            .get("regularMarketPrice")
                            .and_then(|v| v.as_f64())
                            .unwrap_or(0.0);
                        let change_percent = q
                            .get("regularMarketChangePercent")
                            .and_then(|v| v.as_f64())
                            .unwrap_or(0.0);
                        let market_cap = q.get("marketCap").and_then(|v| v.as_f64());
                        let currency = q
                            .get("currency")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        if currency_code.is_empty() && !currency.is_empty() {
                            currency_code = currency.clone();
                        }
                        let sector = q
                            .get("sector")
                            .or_else(|| q.get("industry"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();

                        top_companies.push(CountryCompanyItem {
                            symbol: sym,
                            name: cname,
                            price,
                            change_percent,
                            market_cap,
                            currency,
                            sector,
                        });
                    }
                }
            }
        }
    }

    let result = CountryDashboardData {
        iso_numeric: clean_iso.clone(),
        alpha2,
        name,
        flag_url,
        capital,
        region,
        population,
        currency_code,
        currency_name,
        top_companies,
    };

    if !result.name.is_empty() {
        let mut w = country_cache_lock().write().await;
        w.insert(clean_iso, (std::time::Instant::now(), result.clone()));
    }

    Ok(result)
}

#[tauri::command]
async fn fetch_company_insights(symbol: String) -> Result<CompanyInsights, String> {
    let clean = normalize_yahoo_symbol(&symbol);
    if clean.ends_with("USDT")
        || clean.ends_with("USDC")
        || clean.ends_with("BUSD")
        || clean.contains("=X")
        || clean.contains("=F")
        || clean.starts_with('^')
    {
        return Ok(CompanyInsights {
            symbol: clean,
            currency: "USD".to_string(),
            market_cap: None,
            trailing_pe: None,
            forward_pe: None,
            dividend_yield: None,
            target_low: None,
            target_mean: None,
            target_high: None,
            analyst_count: None,
            recommendation_key: String::new(),
            strong_buy: 0,
            buy: 0,
            hold: 0,
            sell: 0,
            strong_sell: 0,
            institutions: vec![],
            insiders: vec![],
            next_earnings_date: None,
            ex_dividend_date: None,
        });
    }

    let client = build_client()?;
    let (cookie_header, crumb) = fetch_yahoo_cookie_and_crumb(&client).await?;
    let encoded = clean.replace('^', "%5E");
    let url = format!(
        "https://query1.finance.yahoo.com/v10/finance/quoteSummary/{}?modules=financialData,summaryDetail,recommendationTrend,institutionOwnership,insiderTransactions,calendarEvents&crumb={}",
        encoded, crumb
    );

    let resp = client
        .get(&url)
        .header(reqwest::header::COOKIE, &cookie_header)
        .send()
        .await
        .map_err(|e| format!("Yahoo insights error: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Yahoo insights HTTP {}", resp.status()));
    }

    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Yahoo insights JSON error: {}", e))?;

    let result = json
        .get("quoteSummary")
        .and_then(|q| q.get("result"))
        .and_then(|r| r.get(0))
        .ok_or_else(|| "Geen analyse-data beschikbaar".to_string())?;

    let fin = result.get("financialData");
    let sum = result.get("summaryDetail");

    let currency = fin
        .and_then(|f| f.get("financialCurrency"))
        .or_else(|| sum.and_then(|s| s.get("currency")))
        .and_then(|v| v.as_str())
        .unwrap_or("USD")
        .to_string();

    let raw_f64 = |obj: Option<&serde_json::Value>, key: &str| -> Option<f64> {
        obj.and_then(|o| o.get(key))
            .and_then(|v| v.get("raw"))
            .and_then(|v| v.as_f64())
    };

    let market_cap = raw_f64(sum, "marketCap");
    let trailing_pe = raw_f64(sum, "trailingPE");
    let forward_pe = raw_f64(sum, "forwardPE");
    let dividend_yield = raw_f64(sum, "dividendYield").map(|d| d * 100.0);

    let target_low = raw_f64(fin, "targetLowPrice");
    let target_mean = raw_f64(fin, "targetMeanPrice");
    let target_high = raw_f64(fin, "targetHighPrice");
    let analyst_count = fin
        .and_then(|f| f.get("numberOfAnalystOpinions"))
        .and_then(|v| v.get("raw"))
        .and_then(|v| v.as_u64())
        .map(|n| n as u32);
    let recommendation_key = fin
        .and_then(|f| f.get("recommendationKey"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let trend0 = result
        .get("recommendationTrend")
        .and_then(|r| r.get("trend"))
        .and_then(|t| t.get(0));
    let get_u32 = |key: &str| -> u32 {
        trend0
            .and_then(|t| t.get(key))
            .and_then(|v| v.as_u64())
            .unwrap_or(0) as u32
    };

    let mut institutions = Vec::new();
    if let Some(list) = result
        .get("institutionOwnership")
        .and_then(|i| i.get("ownershipList"))
        .and_then(|l| l.as_array())
    {
        for item in list.iter().take(6) {
            let org = item
                .get("organization")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if org.is_empty() {
                continue;
            }
            let pct_held = item
                .get("pctHeld")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0)
                * 100.0;
            let value = item
                .get("value")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64());
            let pct_change = item
                .get("pctChange")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64())
                .map(|v| v * 100.0);

            institutions.push(InstitutionalHolder {
                organization: org,
                pct_held,
                value,
                pct_change,
            });
        }
    }

    let mut insiders = Vec::new();
    if let Some(list) = result
        .get("insiderTransactions")
        .and_then(|i| i.get("transactions"))
        .and_then(|t| t.as_array())
    {
        for item in list.iter().take(8) {
            let name = item
                .get("filerName")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if name.is_empty() {
                continue;
            }
            let relation = item
                .get("filerRelation")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let date = item
                .get("startDate")
                .and_then(|v| v.get("fmt"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let text = item
                .get("transactionText")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let shares = item
                .get("shares")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64());
            let value = item
                .get("value")
                .and_then(|v| v.get("raw"))
                .and_then(|v| v.as_f64());
            let lower = text.to_lowercase();
            let is_buy = lower.contains("purchase") || lower.contains("buy") || lower.contains("acquisition");

            insiders.push(InsiderTransaction {
                name,
                relation,
                date,
                text,
                shares,
                value,
                is_buy,
            });
        }
    }

    let cal = result.get("calendarEvents");
    let next_earnings_date = cal
        .and_then(|c| c.get("earnings"))
        .and_then(|e| e.get("earningsDate"))
        .and_then(|arr| arr.get(0))
        .and_then(|d| d.get("fmt"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let ex_dividend_date = cal
        .and_then(|c| c.get("exDividendDate"))
        .and_then(|d| d.get("fmt"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    Ok(CompanyInsights {
        symbol: clean,
        currency,
        market_cap,
        trailing_pe,
        forward_pe,
        dividend_yield,
        target_low,
        target_mean,
        target_high,
        analyst_count,
        recommendation_key,
        strong_buy: get_u32("strongBuy"),
        buy: get_u32("buy"),
        hold: get_u32("hold"),
        sell: get_u32("sell"),
        strong_sell: get_u32("strongSell"),
        institutions,
        insiders,
        next_earnings_date,
        ex_dividend_date,
    })
}

fn decode_html_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&nbsp;", " ")
        .replace("&#8217;", "’")
        .replace("&#8216;", "‘")
        .replace("&#8220;", "“")
        .replace("&#8221;", "”")
        .replace("&#8212;", "—")
        .replace("&#8211;", "–")
}

fn strip_html_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    decode_html_entities(&out)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn remove_tag_blocks(html: &str, tag: &str) -> String {
    let open_pat = format!("<{}", tag);
    let close_pat = format!("</{}>", tag);
    let mut result = String::with_capacity(html.len());
    let lower = html.to_lowercase();
    let mut pos = 0;

    while let Some(rel_start) = lower[pos..].find(&open_pat) {
        let start = pos + rel_start;
        result.push_str(&html[pos..start]);
        if let Some(rel_end) = lower[start..].find(&close_pat) {
            pos = start + rel_end + close_pat.len();
        } else {
            pos = html.len();
            break;
        }
    }
    if pos < html.len() {
        result.push_str(&html[pos..]);
    }
    result
}

fn extract_meta_content(html: &str, attr_val: &str) -> String {
    let lower = html.to_lowercase();
    let needle1 = format!("property=\"{}\"", attr_val);
    let needle2 = format!("name=\"{}\"", attr_val);
    let idx = lower.find(&needle1).or_else(|| lower.find(&needle2));
    let Some(pos) = idx else {
        return String::new();
    };
    let tag_start = lower[..pos].rfind('<').unwrap_or(pos);
    let tag_end = lower[pos..].find('>').map(|e| pos + e).unwrap_or(html.len());
    let tag_slice = &html[tag_start..tag_end];
    let tag_lower = tag_slice.to_lowercase();
    if let Some(c_pos) = tag_lower.find("content=\"") {
        let val_start = c_pos + "content=\"".len();
        if let Some(val_end) = tag_slice[val_start..].find('"') {
            return decode_html_entities(&tag_slice[val_start..val_start + val_end]).trim().to_string();
        }
    }
    String::new()
}

#[tauri::command]
async fn fetch_article_content(url: String) -> Result<ArticleContent, String> {
    let clean_url = url.trim().to_string();
    if !(clean_url.starts_with("http://") || clean_url.starts_with("https://")) {
        return Err("Ongeldige artikel-URL".to_string());
    }

    let client = build_client()?;

    // Fast & spotless Wikipedia plain-text extraction via official MediaWiki Extracts API
    if let Some(wiki_idx) = clean_url.find("wikipedia.org/wiki/") {
        let host = clean_url
            .split("://")
            .nth(1)
            .and_then(|s| s.split('/').next())
            .unwrap_or("en.wikipedia.org")
            .to_string();
        let slug = &clean_url[wiki_idx + "wikipedia.org/wiki/".len()..];
        let slug_clean = slug.split('#').next().unwrap_or(slug).split('?').next().unwrap_or(slug);
        if !slug_clean.is_empty() {
            let api_url = format!(
                "https://{}/w/api.php?action=query&prop=extracts|pageimages&exchars=9000&explaintext=true&exsectionformat=plain&piprop=original|thumbnail&pithumbsize=900&redirects=1&titles={}&format=json",
                host, slug_clean
            );
            if let Ok(resp) = client.get(&api_url).send().await {
                if let Ok(json) = resp.json::<serde_json::Value>().await {
                    if let Some(pages) = json.pointer("/query/pages").and_then(|v| v.as_object()) {
                        if let Some((_, page)) = pages.iter().next() {
                            let title = page
                                .get("title")
                                .and_then(|v| v.as_str())
                                .unwrap_or("Wikipedia")
                                .to_string();
                            let image_url = page
                                .pointer("/thumbnail/source")
                                .or_else(|| page.pointer("/original/source"))
                                .and_then(|v| v.as_str())
                                .unwrap_or("")
                                .to_string();
                            let extract = page
                                .get("extract")
                                .and_then(|v| v.as_str())
                                .unwrap_or("");
                            let paragraphs: Vec<String> = extract
                                .split('\n')
                                .map(|s| s.trim().to_string())
                                .filter(|s| s.len() >= 30)
                                .take(24)
                                .collect();
                            if !paragraphs.is_empty() {
                                return Ok(ArticleContent {
                                    url: clean_url,
                                    domain: host.to_string(),
                                    title: format!("{} - Wikipedia", title),
                                    site_name: "Wikipedia".to_string(),
                                    description: paragraphs.first().cloned().unwrap_or_default(),
                                    image_url,
                                    paragraphs,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    let resp = client
        .get(&clean_url)
        .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
        .header("Accept-Language", "en-US,en;q=0.9,nl;q=0.8")
        .send()
        .await
        .map_err(|e| format!("Kon artikel niet laden: {}", e))?;

    let final_url = resp.url().to_string();
    let domain = final_url
        .split("://")
        .nth(1)
        .and_then(|s| s.split('/').next())
        .unwrap_or("")
        .trim_start_matches("www.")
        .to_string();

    if !resp.status().is_success() {
        return Err(format!("Website gaf HTTP {}", resp.status()));
    }

    let html = resp
        .text()
        .await
        .map_err(|e| format!("Kon pagina niet lezen: {}", e))?;

    let mut title = extract_meta_content(&html, "og:title");
    if title.is_empty() {
        title = extract_tag(&html, "title");
    }
    let site_name = extract_meta_content(&html, "og:site_name");
    let description = {
        let og = extract_meta_content(&html, "og:description");
        if og.is_empty() {
            extract_meta_content(&html, "description")
        } else {
            og
        }
    };
    let image_url = extract_meta_content(&html, "og:image");

    // Strip non-article noise before extracting paragraphs
    let mut cleaned = remove_tag_blocks(&html, "script");
    cleaned = remove_tag_blocks(&cleaned, "style");
    cleaned = remove_tag_blocks(&cleaned, "nav");
    cleaned = remove_tag_blocks(&cleaned, "header");
    cleaned = remove_tag_blocks(&cleaned, "footer");

    // Focus on <article> if present
    let lower_cleaned = cleaned.to_lowercase();
    let scope = if let Some(a_start) = lower_cleaned.find("<article") {
        if let Some(a_end) = lower_cleaned[a_start..].find("</article>") {
            &cleaned[a_start..a_start + a_end]
        } else {
            &cleaned[a_start..]
        }
    } else {
        &cleaned
    };

    let mut paragraphs: Vec<String> = Vec::new();
    let scope_lower = scope.to_lowercase();
    let mut pos = 0;
    while paragraphs.len() < 40 {
        let Some(rel_p) = scope_lower[pos..].find("<p") else {
            break;
        };
        let p_start = pos + rel_p;
        let Some(tag_close) = scope_lower[p_start..].find('>') else {
            break;
        };
        let content_start = p_start + tag_close + 1;
        let Some(rel_end) = scope_lower[content_start..].find("</p>") else {
            pos = content_start;
            continue;
        };
        let content_end = content_start + rel_end;
        let text = strip_html_tags(&scope[content_start..content_end]);
        let lower_t = text.to_lowercase();
        let is_noise = text.len() < 35
            || lower_t.contains("cookie")
            || lower_t.contains("subscribe")
            || lower_t.contains("sign in")
            || lower_t.contains("privacy policy")
            || lower_t.contains("image source:");

        if !is_noise && !paragraphs.contains(&text) {
            paragraphs.push(text);
        }
        pos = content_end + "</p>".len();
    }

    Ok(ArticleContent {
        url: final_url,
        domain,
        title,
        site_name,
        description,
        image_url,
        paragraphs,
    })
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScreenerItem {
    pub symbol: String,
    pub name: String,
    pub price: f64,
    pub change_percent: f64,
    pub volume: f64,
    pub market_cap: Option<f64>,
    pub trailing_pe: Option<f64>,
    pub dividend_yield: Option<f64>,
    pub sector: String,
    pub currency: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MarketMoversResponse {
    pub region: String,
    pub gainers: Vec<ScreenerItem>,
    pub losers: Vec<ScreenerItem>,
    pub most_active: Vec<ScreenerItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScreenerFilter {
    pub region: String,
    pub sector: String,
    pub min_market_cap: Option<f64>,
    pub max_pe: Option<f64>,
    pub min_dividend: Option<f64>,
    pub sort_by: String,
    pub sort_dir: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct HeatmapTile {
    pub symbol: String,
    pub name: String,
    pub sector: String,
    pub price: f64,
    pub change_percent: f64,
    pub market_cap: f64,
    pub currency: String,
}

fn parse_screener_quote(q: &serde_json::Value) -> Option<ScreenerItem> {
    let symbol = q.get("symbol")?.as_str()?.trim().to_string();
    if symbol.is_empty() {
        return None;
    }
    let name = q
        .get("shortName")
        .or_else(|| q.get("longName"))
        .and_then(|v| v.as_str())
        .unwrap_or(&symbol)
        .to_string();
    let price = q.get("regularMarketPrice").and_then(|v| v.as_f64()).unwrap_or(0.0);
    if price <= 0.0 {
        return None;
    }
    let change_percent = q
        .get("regularMarketChangePercent")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    let volume = q
        .get("regularMarketVolume")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    let market_cap = q.get("marketCap").and_then(|v| v.as_f64());
    let trailing_pe = q.get("trailingPE").and_then(|v| v.as_f64());
    let dividend_yield = q
        .get("trailingAnnualDividendYield")
        .and_then(|v| v.as_f64())
        .map(|v| if v < 0.35 { v * 100.0 } else { v })
        .or_else(|| {
            q.get("dividendYield")
                .and_then(|v| v.as_f64())
                .map(|v| if v < 0.35 { v * 100.0 } else { v })
        });
    let sector = q
        .get("sector")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let currency = q
        .get("currency")
        .and_then(|v| v.as_str())
        .unwrap_or("USD")
        .to_uppercase();
    Some(ScreenerItem {
        symbol,
        name,
        price,
        change_percent,
        volume,
        market_cap,
        trailing_pe,
        dividend_yield,
        sector,
        currency,
    })
}

async fn run_yahoo_screener_raw(
    client: &reqwest::Client,
    cookie: &str,
    crumb: &str,
    payload: serde_json::Value,
) -> Vec<ScreenerItem> {
    let url = format!(
        "https://query1.finance.yahoo.com/v1/finance/screener?crumb={}",
        crumb
    );
    let resp = match client
        .post(&url)
        .header(reqwest::header::COOKIE, cookie)
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .json(&payload)
        .send()
        .await
    {
        Ok(r) => r,
        Err(_) => return vec![],
    };
    let json: serde_json::Value = match resp.json().await {
        Ok(j) => j,
        Err(_) => return vec![],
    };
    json.pointer("/finance/result/0/quotes")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(parse_screener_quote).collect())
        .unwrap_or_default()
}

async fn fetch_predefined_screener(
    client: &reqwest::Client,
    cookie: &str,
    crumb: &str,
    scr_id: &str,
    count: usize,
) -> Vec<ScreenerItem> {
    let url = format!(
        "https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?formatted=false&lang=en-US&region=US&scrIds={}&count={}&crumb={}",
        scr_id, count, crumb
    );
    let resp = match client
        .get(&url)
        .header(reqwest::header::COOKIE, cookie)
        .send()
        .await
    {
        Ok(r) => r,
        Err(_) => return vec![],
    };
    let json: serde_json::Value = match resp.json().await {
        Ok(j) => j,
        Err(_) => return vec![],
    };
    json.pointer("/finance/result/0/quotes")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(parse_screener_quote).collect())
        .unwrap_or_default()
}

fn eu_region_operand() -> serde_json::Value {
    serde_json::json!({
        "operator": "OR",
        "operands": [
            { "operator": "EQ", "operands": ["region", "nl"] },
            { "operator": "EQ", "operands": ["region", "be"] },
            { "operator": "EQ", "operands": ["region", "de"] },
            { "operator": "EQ", "operands": ["region", "fr"] },
            { "operator": "EQ", "operands": ["region", "gb"] },
            { "operator": "EQ", "operands": ["region", "ch"] },
            { "operator": "EQ", "operands": ["region", "es"] },
            { "operator": "EQ", "operands": ["region", "it"] }
        ]
    })
}

#[tauri::command]
async fn fetch_market_movers(region: String) -> Result<MarketMoversResponse, String> {
    let reg = region.trim().to_uppercase();
    let client = build_client()?;

    if reg == "CRYPTO" {
        let resp = client
            .get("https://api.binance.com/api/v3/ticker/24hr")
            .send()
            .await
            .map_err(|e| format!("Binance error: {}", e))?;
        let arr: Vec<serde_json::Value> = resp
            .json()
            .await
            .map_err(|e| format!("Binance JSON error: {}", e))?;

        let mut items: Vec<ScreenerItem> = arr
            .into_iter()
            .filter_map(|v| {
                let sym = v.get("symbol")?.as_str()?.to_string();
                if !sym.ends_with("USDT")
                    || sym.ends_with("UPUSDT")
                    || sym.ends_with("DOWNUSDT")
                    || sym.ends_with("BEARUSDT")
                    || sym.ends_with("BULLUSDT")
                {
                    return None;
                }
                let price: f64 = v.get("lastPrice")?.as_str()?.parse().ok()?;
                let chg: f64 = v.get("priceChangePercent")?.as_str()?.parse().ok()?;
                let qvol: f64 = v.get("quoteVolume")?.as_str()?.parse().ok()?;
                if price <= 0.0 || qvol < 5_000_000.0 {
                    return None;
                }
                let base = sym.trim_end_matches("USDT");
                Some(ScreenerItem {
                    symbol: sym.clone(),
                    name: format!("{}/USDT", base),
                    price,
                    change_percent: chg,
                    volume: qvol,
                    market_cap: None,
                    trailing_pe: None,
                    dividend_yield: None,
                    sector: "Crypto".to_string(),
                    currency: "USD".to_string(),
                })
            })
            .collect();

        items.sort_by(|a, b| {
            b.change_percent
                .partial_cmp(&a.change_percent)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        let gainers = items.iter().take(12).cloned().collect();

        let mut losers_vec = items.clone();
        losers_vec.sort_by(|a, b| {
            a.change_percent
                .partial_cmp(&b.change_percent)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        let losers = losers_vec.into_iter().take(12).collect();

        items.sort_by(|a, b| {
            b.volume
                .partial_cmp(&a.volume)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        let most_active = items.into_iter().take(12).collect();

        return Ok(MarketMoversResponse {
            region: reg,
            gainers,
            losers,
            most_active,
        });
    }

    let (cookie, crumb) = fetch_yahoo_cookie_and_crumb(&client).await?;

    if reg == "EU" {
        let make_eu_payload = |sort_field: &str, sort_type: &str| {
            serde_json::json!({
                "size": 12,
                "offset": 0,
                "sortField": sort_field,
                "sortType": sort_type,
                "quoteType": "EQUITY",
                "query": {
                    "operator": "AND",
                    "operands": [
                        eu_region_operand(),
                        { "operator": "GT", "operands": ["intradaymarketcap", 500_000_000.0] },
                        { "operator": "GT", "operands": ["dayvolume", 50_000.0] }
                    ]
                }
            })
        };
        let (gainers, losers, most_active) = tokio::join!(
            run_yahoo_screener_raw(&client, &cookie, &crumb, make_eu_payload("percentchange", "DESC")),
            run_yahoo_screener_raw(&client, &cookie, &crumb, make_eu_payload("percentchange", "ASC")),
            run_yahoo_screener_raw(&client, &cookie, &crumb, make_eu_payload("dayvolume", "DESC"))
        );
        return Ok(MarketMoversResponse {
            region: reg,
            gainers,
            losers,
            most_active,
        });
    }

    let (gainers, losers, most_active) = tokio::join!(
        fetch_predefined_screener(&client, &cookie, &crumb, "day_gainers", 12),
        fetch_predefined_screener(&client, &cookie, &crumb, "day_losers", 12),
        fetch_predefined_screener(&client, &cookie, &crumb, "most_actives", 12)
    );

    Ok(MarketMoversResponse {
        region: "US".to_string(),
        gainers,
        losers,
        most_active,
    })
}

#[tauri::command]
async fn run_yahoo_screener(filter: ScreenerFilter) -> Result<Vec<ScreenerItem>, String> {
    let client = build_client()?;
    let (cookie, crumb) = fetch_yahoo_cookie_and_crumb(&client).await?;

    let mut operands: Vec<serde_json::Value> = vec![];
    let reg = filter.region.trim().to_uppercase();
    if reg == "US" {
        operands.push(serde_json::json!({ "operator": "EQ", "operands": ["region", "us"] }));
    } else if reg == "EU" {
        operands.push(eu_region_operand());
    }

    let sec = filter.sector.trim();
    if !sec.is_empty() && sec.to_uppercase() != "ALL" {
        operands.push(serde_json::json!({ "operator": "EQ", "operands": ["sector", sec] }));
    }

    if let Some(min_cap) = filter.min_market_cap {
        if min_cap > 0.0 {
            operands.push(serde_json::json!({
                "operator": "GT",
                "operands": ["intradaymarketcap", min_cap]
            }));
        }
    } else {
        operands.push(serde_json::json!({
            "operator": "GT",
            "operands": ["intradaymarketcap", 100_000_000.0]
        }));
    }

    if let Some(max_pe) = filter.max_pe {
        if max_pe > 0.0 {
            operands.push(serde_json::json!({
                "operator": "BTWN",
                "operands": ["peratio.lasttwelvemonths", 0.01, max_pe]
            }));
        }
    }

    if let Some(min_div) = filter.min_dividend {
        if min_div > 0.0 {
            operands.push(serde_json::json!({
                "operator": "GT",
                "operands": ["dividendyield.lasttwelvemonths", min_div]
            }));
        }
    }

    let sort_field = if filter.sort_by.trim().is_empty() {
        "intradaymarketcap".to_string()
    } else {
        filter.sort_by.trim().to_string()
    };
    let sort_type = if filter.sort_dir.eq_ignore_ascii_case("ASC") {
        "ASC"
    } else {
        "DESC"
    };

    let payload = serde_json::json!({
        "size": 40,
        "offset": 0,
        "sortField": sort_field,
        "sortType": sort_type,
        "quoteType": "EQUITY",
        "query": {
            "operator": "AND",
            "operands": operands
        }
    });

    Ok(run_yahoo_screener_raw(&client, &cookie, &crumb, payload).await)
}

#[tauri::command]
async fn fetch_sector_heatmap(region: String) -> Result<Vec<HeatmapTile>, String> {
    let reg = region.trim().to_uppercase();
    let universe: Vec<(&str, &str)> = if reg == "EU" {
        vec![
            ("ASML.AS", "Technology"),
            ("SAP.DE", "Technology"),
            ("IFX.DE", "Technology"),
            ("MC.PA", "Consumer Cyclical"),
            ("RMS.PA", "Consumer Cyclical"),
            ("RACE.MI", "Consumer Cyclical"),
            ("NOVO-B.CO", "Healthcare"),
            ("AZN.L", "Healthcare"),
            ("ROG.SW", "Healthcare"),
            ("SAN.PA", "Healthcare"),
            ("HSBA.L", "Financial Services"),
            ("BNP.PA", "Financial Services"),
            ("INGA.AS", "Financial Services"),
            ("ALV.DE", "Financial Services"),
            ("SIE.DE", "Industrials"),
            ("AIR.PA", "Industrials"),
            ("SU.PA", "Industrials"),
            ("ABI.BR", "Consumer Defensive"),
            ("OR.PA", "Consumer Defensive"),
            ("ULVR.L", "Consumer Defensive"),
            ("TTE.PA", "Energy"),
            ("SHEL.L", "Energy"),
            ("DTE.DE", "Communication Services"),
            ("VOD.L", "Communication Services"),
            ("SYENS.BR", "Basic Materials"),
            ("AI.PA", "Basic Materials"),
            ("ENEL.MI", "Utilities"),
            ("IBE.MC", "Utilities"),
        ]
    } else {
        vec![
            ("AAPL", "Technology"),
            ("MSFT", "Technology"),
            ("NVDA", "Technology"),
            ("AVGO", "Technology"),
            ("AMD", "Technology"),
            ("GOOGL", "Communication Services"),
            ("META", "Communication Services"),
            ("NFLX", "Communication Services"),
            ("AMZN", "Consumer Cyclical"),
            ("TSLA", "Consumer Cyclical"),
            ("HD", "Consumer Cyclical"),
            ("JPM", "Financial Services"),
            ("V", "Financial Services"),
            ("MA", "Financial Services"),
            ("BAC", "Financial Services"),
            ("LLY", "Healthcare"),
            ("UNH", "Healthcare"),
            ("JNJ", "Healthcare"),
            ("ABBV", "Healthcare"),
            ("WMT", "Consumer Defensive"),
            ("PG", "Consumer Defensive"),
            ("COST", "Consumer Defensive"),
            ("CAT", "Industrials"),
            ("GE", "Industrials"),
            ("RTX", "Industrials"),
            ("XOM", "Energy"),
            ("CVX", "Energy"),
            ("LIN", "Basic Materials"),
            ("FCX", "Basic Materials"),
            ("NEE", "Utilities"),
            ("PLD", "Real Estate"),
        ]
    };

    let syms_str = universe
        .iter()
        .map(|(s, _)| *s)
        .collect::<Vec<_>>()
        .join(",");
    let client = build_client()?;
    let (cookie, crumb) = fetch_yahoo_cookie_and_crumb(&client).await?;
    let url = format!(
        "https://query1.finance.yahoo.com/v7/finance/quote?symbols={}&crumb={}",
        syms_str.replace('^', "%5E"),
        crumb
    );

    let resp = client
        .get(&url)
        .header(reqwest::header::COOKIE, &cookie)
        .send()
        .await
        .map_err(|e| format!("Heatmap quote error: {}", e))?;
    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Heatmap JSON error: {}", e))?;

    let sector_lookup: std::collections::HashMap<String, String> = universe
        .into_iter()
        .map(|(s, sec)| (s.to_uppercase(), sec.to_string()))
        .collect();

    let tiles = json
        .pointer("/quoteResponse/result")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|q| {
                    let sym = q.get("symbol")?.as_str()?.to_uppercase();
                    let name = q
                        .get("shortName")
                        .or_else(|| q.get("longName"))
                        .and_then(|v| v.as_str())
                        .unwrap_or(&sym)
                        .to_string();
                    let price = q.get("regularMarketPrice")?.as_f64()?;
                    let change_percent = q
                        .get("regularMarketChangePercent")
                        .and_then(|v| v.as_f64())
                        .unwrap_or(0.0);
                    let market_cap = q
                        .get("marketCap")
                        .and_then(|v| v.as_f64())
                        .unwrap_or(1_000_000_000.0);
                    let currency = q
                        .get("currency")
                        .and_then(|v| v.as_str())
                        .unwrap_or("USD")
                        .to_uppercase();
                    let sector = sector_lookup
                        .get(&sym)
                        .cloned()
                        .unwrap_or_else(|| "Other".to_string());
                    Some(HeatmapTile {
                        symbol: sym,
                        name,
                        sector,
                        price,
                        change_percent,
                        market_cap,
                        currency,
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    Ok(tiles)
}

#[tauri::command]
async fn find_wikipedia_url(query: String) -> Result<String, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(String::new());
    }
    let client = build_client()?;
    let mut enc = String::new();
    for b in q.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' => enc.push(b as char),
            b' ' => enc.push_str("%20"),
            _ => enc.push_str(&format!("%{:02X}", b)),
        }
    }
    let url = format!(
        "https://en.wikipedia.org/w/api.php?action=opensearch&search={}&limit=1&namespace=0&format=json",
        enc
    );
    if let Ok(resp) = client
        .get(&url)
        .timeout(std::time::Duration::from_secs(4))
        .send()
        .await
    {
        if let Ok(json) = resp.json::<serde_json::Value>().await {
            if let Some(found_url) = json.pointer("/3/0").and_then(|v| v.as_str()) {
                if !found_url.is_empty() {
                    return Ok(found_url.to_string());
                }
            }
        }
    }
    Ok(format!("https://en.wikipedia.org/wiki/{}", q.replace(' ', "_")))
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CeoInfo {
    pub url: String,
    pub origin: String,
}

fn extract_origin_from_bio(extract: &str) -> String {
    let first_sentence = extract.split('.').next().unwrap_or(extract);
    let lower = first_sentence.to_lowercase();
    let nationalities = [
        ("taiwanese-american", "Taiwanees-Amerikaans"),
        ("chinese-american", "Chinees-Amerikaans"),
        ("indian-american", "Indiaas-Amerikaans"),
        ("south african-american", "Zuid-Afrikaans-Amerikaans"),
        ("canadian-american", "Canadees-Amerikaans"),
        ("british-american", "Brits-Amerikaans"),
        ("french-american", "Frans-Amerikaans"),
        ("german-american", "Duits-Amerikaans"),
        ("israeli-american", "Israëlisch-Amerikaans"),
        ("american", "Amerikaans"),
        ("belgian", "Belgisch"),
        ("dutch", "Nederlands"),
        ("french", "Frans"),
        ("german", "Duits"),
        ("british", "Brits"),
        ("english", "Brits"),
        ("scottish", "Schots"),
        ("swiss", "Zwitsers"),
        ("swedish", "Zweeds"),
        ("danish", "Deens"),
        ("norwegian", "Noors"),
        ("finnish", "Fins"),
        ("italian", "Italiaans"),
        ("spanish", "Spaans"),
        ("portuguese", "Portugees"),
        ("irish", "Iers"),
        ("austrian", "Oostenrijks"),
        ("canadian", "Canadees"),
        ("australian", "Australisch"),
        ("chinese", "Chinees"),
        ("taiwanese", "Taiwanees"),
        ("japanese", "Japans"),
        ("south korean", "Zuid-Koreaans"),
        ("korean", "Koreaans"),
        ("indian", "Indiaas"),
        ("israeli", "Israëlisch"),
        ("brazilian", "Braziliaans"),
        ("mexican", "Mexicaans"),
        ("singaporean", "Singaporees"),
        ("south african", "Zuid-Afrikaans"),
        ("polish", "Pools"),
        ("russian", "Russisch"),
    ];
    for (eng, nl) in nationalities {
        if lower.contains(eng) {
            return nl.to_string();
        }
    }
    String::new()
}

#[tauri::command]
async fn fetch_ceo_info(name: String) -> Result<CeoInfo, String> {
    let q = name.trim();
    if q.is_empty() {
        return Ok(CeoInfo {
            url: String::new(),
            origin: String::new(),
        });
    }
    let url = find_wikipedia_url(q.to_string()).await?;
    let mut origin = String::new();
    if let Some(slug) = url.rsplit('/').next() {
        if !slug.is_empty() && !slug.contains('?') {
            let client = build_client()?;
            let summary_url = format!(
                "https://en.wikipedia.org/api/rest_v1/page/summary/{}",
                slug
            );
            if let Ok(resp) = client
                .get(&summary_url)
                .timeout(std::time::Duration::from_secs(4))
                .send()
                .await
            {
                if resp.status().is_success() {
                    if let Ok(json) = resp.json::<serde_json::Value>().await {
                        if let Some(ext) = json.get("extract").and_then(|v| v.as_str()) {
                            origin = extract_origin_from_bio(ext);
                        }
                    }
                }
            }
        }
    }
    Ok(CeoInfo { url, origin })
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
            open_external_url,
            fetch_company_overview,
            fetch_company_financials,
            fetch_country_dashboard,
            fetch_company_insights,
            fetch_article_content,
            fetch_market_movers,
            run_yahoo_screener,
            fetch_sector_heatmap,
            find_wikipedia_url,
            fetch_ceo_info
        ])
        .run(tauri::generate_context!())
        .expect("error while running OmniChart");
}
