'use strict';
/* ============================================================
   TRADEMASTER PRO — core.js
   Global namespace, i18n (EN/AR + RTL), persistence, UI primitives
   ============================================================ */
const TM = window.TM = { version: '1.0.0' };

/* ---------------- event bus ---------------- */
TM.bus = (() => {
  const map = {};
  return {
    on(e, f) { (map[e] || (map[e] = [])).push(f); },
    off(e, f) { const a = map[e]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } },
    emit(e, ...a) { const arr = (map[e] || []).slice(); for (const f of arr) { try { f(...a); } catch (err) { console.error('[bus:' + e + ']', err); } } }
  };
})();

/* ---------------- persistence ---------------- */
TM.store = {
  get(k, d) { try { const v = localStorage.getItem('tmpro.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('tmpro.' + k, JSON.stringify(v)); } catch (e) { /* quota */ } },
  del(k) { try { localStorage.removeItem('tmpro.' + k); } catch (e) {} },
  clearAll() { try { const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('tmpro.')) ks.push(k); } ks.forEach(k => localStorage.removeItem(k)); } catch (e) {} }
};
TM.uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
TM.clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
TM.debounce = (fn, ms) => { let h = null; const f = (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; f.now = (...a) => { clearTimeout(h); fn(...a); }; return f; };

/* ---------------- DOM helpers ---------------- */
TM.$ = (s, r) => (r || document).querySelector(s);
TM.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
TM.el = (tag, attrs, ...children) => {
  const n = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k === 'value') n.value = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else n.setAttribute(k, v);
  }
  for (const c of children.flat(9)) {
    if (c == null || c === false) continue;
    n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return n;
};
TM.html2el = (h) => { const d = TM.el('div'); d.innerHTML = h; return d.firstElementChild; };

/* ---------------- i18n ---------------- */
const I18N = {
  en: {
    indicators: 'Indicators', alerts: 'Alerts', layout: 'Layout', save: 'Save', smc: 'SMC',
    ai_analyst: 'AI Analyst', watchlist: 'Watchlist', details: 'Details', signals: 'Signals', news: 'News',
    tab_script: 'TradeScript', tab_tester: 'Strategy Tester', tab_ai: 'AI Analyst', tab_portfolio: 'Portfolio', tab_console: 'Console',
    ct_candles: 'Candlestick', ct_hollow: 'Hollow candles', ct_bars: 'OHLC Bars', ct_line: 'Line', ct_area: 'Area',
    ct_baseline: 'Baseline', ct_heikin: 'Heikin Ashi', ct_renko: 'Renko', ct_kagi: 'Kagi', ct_pnf: 'Point & Figure',
    tl_cursor: 'Cursor', tl_crosshair: 'Crosshair', tl_trend: 'Trend line', tl_hline: 'Horizontal line', tl_vline: 'Vertical line',
    tl_ray: 'Ray', tl_fib: 'Fib retracement', tl_fibext: 'Fib extension', tl_rect: 'Rectangle', tl_circle: 'Circle / ellipse',
    tl_channel: 'Parallel channel', tl_pitchfork: 'Pitchfork', tl_text: 'Text', tl_brush: 'Brush (freehand)',
    tl_measure: 'Measure price & date', tl_long: 'Long position', tl_short: 'Short position',
    tl_lock: 'Lock all drawings', tl_delete: 'Delete selected', tl_clear: 'Remove all drawings',
    sig_strong_buy: 'STRONG BUY', sig_buy: 'BUY', sig_neutral: 'NEUTRAL', sig_sell: 'SELL', sig_strong_sell: 'STRONG SELL',
    entry: 'Entry', stop_loss: 'Stop loss', take_profit: 'Take profit', risk_reward: 'R/R', strength: 'Strength',
    confirmed: 'Confirmed', provisional: 'Provisional', invalidation: 'Invalidation', factors: 'Confluence factors', no_signals: 'No signals yet for this instrument. Signals are computed on closed candles with multi-factor confluence scoring.',
    instrument: 'Instrument', exchange: 'Exchange', asset_class: 'Asset class', quote_currency: 'Quote currency',
    tick_size: 'Tick size', precision: 'Precision', session: 'Session', data_source: 'Data source',
    bid: 'Bid', ask: 'Ask', day_high: '24h high', day_low: '24h low', volume_lbl: 'Volume', last_price: 'Last price',
    alert_new: 'Create alert', alert_type: 'Alert type', price_above: 'Price crosses above', price_below: 'Price crosses below',
    pct_change: 'Price % change', rsi_above: 'RSI above', rsi_below: 'RSI below', macd_cross: 'MACD cross',
    volume_above: 'Volume above average ×', sr_touch: 'Support/Resistance touch', script_alert: 'Script alertcondition',
    install_app: 'Install app', install_ios: 'On iPhone: open the site in Safari, tap Share, then "Add to Home Screen".', install_other: 'In the browser menu choose "Install app" or "Add to Home screen".', install_done: 'The app is already installed', test_notif: 'Test notification', notif_test_body: 'Notifications are working', notif_failed: 'This browser could not show the notification', demo_tag: 'DEMO data',
    ch_push: 'Server push', push_title: 'Phone notifications (even when the app is closed)', push_url: 'Push server URL', push_key: 'Password (PUSH_KEY)', push_hint: 'The server checks your alerts every minute. Works for Binance and Yahoo symbols — stocks, indices, commodities and FX (price, % change, RSI, MACD, volume, S/R and signals).', push_enable: 'Enable', push_disable: 'Disable', push_on: 'Push is enabled on this device', push_off: 'Server push is not enabled', push_sent: 'Sent — wait for the notification', push_failed: 'Could not sync with the server', push_need_cfg: 'Enable server push first from the menu (⋯)', push_unsupported: 'Will not run on the server (unsupported type or symbol)', alert_bg: 'Check alerts in the background while the app is hidden (uses some battery/data)', alert_bg_on: 'Background checking on', alert_bg_off: 'Background checking off — alerts pause while the app is hidden',
    signal_alert: 'New BUY/SELL signal', cooldown: 'Cooldown (min)', channels: 'Channels', ch_app: 'In-app',
    ch_browser: 'Browser', ch_email: 'Email', ch_telegram: 'Telegram', note: 'Note', no_alerts: 'No alerts yet. Create your first alert from the toolbar.',
    alert_created: 'Alert created', alert_fired: 'Alert triggered', alert_deleted: 'Alert deleted', threshold: 'Level',
    run_backtest: 'Run backtest', initial_capital: 'Initial capital', commission: 'Commission %', slippage: 'Slippage %',
    sizing: 'Position sizing', fixed_qty: 'Fixed quantity', pct_equity: '% of equity', leverage: 'Leverage',
    strategy_sel: 'Strategy', sl_mult: 'Stop (× ATR)', tp_rr: 'Take profit (R)', trailing: 'Trailing stop',
    net_profit: 'Net profit', total_trades: 'Total trades', win_rate: 'Win rate', profit_factor: 'Profit factor',
    max_dd: 'Max drawdown', avg_win: 'Avg win', avg_loss: 'Avg loss', expectancy: 'Expectancy', gross_profit: 'Gross profit', gross_loss: 'Gross loss',
    equity_curve: 'Equity curve', monthly: 'Monthly returns', trades_tbl: 'Trade list', export_csv: 'Export CSV',
    no_results: 'Run a backtest to see results here.', open_pos: 'Open', qty: 'Qty', side: 'Side', long: 'Long', short: 'Short',
    exit_price: 'Exit price', entry_price: 'Entry price', pnl: 'P&L', add_trade: 'Add trade', realized_pnl: 'Realized P&L',
    no_trades: 'No trades logged yet. Add manual trades to track your portfolio.',
    new_script: 'New', save_script: 'Save', compile_run: 'Compile & Run', backtest_btn: 'Backtest', templates: 'Templates',
    versions: 'Versions', delete_script: 'Delete', compile_ok: 'Compiled successfully', compile_err: 'Compile errors',
    script_header_note: 'TradeScript — a sandboxed columnar series language. No eval, no host access.',
    search_ph: 'Search symbol…', add: 'Add', cancel: 'Cancel', delete: 'Delete', close: 'Close', save2: 'Save', clear: 'Clear',
    confirm_clear_drawings: 'Remove ALL drawings for this symbol/timeframe?', confirm_delete: 'Delete this item?',
    reset_ws: 'Reset workspace', clear_data: 'Clear all local data', about: 'About TRADEMASTER PRO',
    loading_data: 'Loading market data…', provider_unreachable: 'Provider unreachable — showing SIMULATED demo data',
    demo_data_note: 'Demo data (simulated)', live_data_note: 'Live · Binance', live_yh_note: 'Live · Yahoo Finance', live_ecb_note: 'Live · ECB (FX daily fix)', delayed_note: 'Delayed (polling)',
    disclaimer: 'Live: crypto via Binance · FX daily via ECB · stocks/indices/commodities via Yahoo Finance (direct where allowed, or the optional local relay). Simulated data only as an offline fallback. Nothing here is financial advice.',
    relay_item: 'Data relay', relay_url: 'Relay URL', relay_ph: 'http://127.0.0.1:8787',
    relay_hint: 'Optional. Run the bundled relay.mjs (Node 18+) on your machine, then enter its URL here — Yahoo Finance has no CORS header, so a browser can only read it through this tiny local proxy. FX daily data works without it (ECB). Leave empty for crypto + ECB only.',
    relay_test: 'Test', relay_ok: 'Relay works — real Yahoo data', relay_bad: 'Relay unreachable or returned bad data', relay_empty: 'Enter the relay URL first', relay_saved: 'Relay saved — reloading live panels…',
    relay_none: 'No relay', relay_on: 'Yahoo relay OK', relay_fail: 'Yahoo relay failed', relay_check: 'Yahoo relay…',
    relay_missing_title: 'Yahoo relay not set', relay_missing_msg: 'Watchlist stocks/indices/commodities show DEMO data without the Yahoo relay. Set it from the profile menu → Data relay to make them live.',
    alert_bad_param: 'Enter a valid positive number for the alert parameter', alert_condition: 'Script condition', alert_script_note: 'The alert re-runs the saved script on fresh data — no open chart needed.', alert_script_none: 'Run a script containing alertcondition() on the active chart first.',
    notifications: 'Notifications', no_notifications: 'No notifications', mark_read: 'Mark all read',
    run_analysis: 'Run analysis', ai_disclaimer: 'Rule-based engine output — deterministic interpretation of the loaded series. Not a generative AI model and not financial advice.',
    trend: 'Trend', structure: 'Market structure', key_levels: 'Key levels', indicators_lbl: 'Indicators',
    patterns: 'Patterns', scenarios: 'Scenarios', mtf: 'Multi-timeframe', no_data: 'No data loaded yet.',
    indicators_title: 'Indicators & studies', search_ind: 'Search indicators…', inputs: 'Inputs', style: 'Style',
    smc_title: 'Smart Money Concepts', smc_bos: 'BOS / CHoCH structure', smc_ob: 'Order blocks', smc_fvg: 'Fair value gaps',
    smc_sweep: 'Liquidity sweeps', smc_eqh: 'Equal highs / lows', smc_pd: 'Premium / discount zones', smc_sr: 'Support & resistance',
    smc_zigzag: 'Structure zigzag', smc_supply: 'Supply & demand zones',
    vol_profile: 'Volume Profile', show_volume: 'Volume', symbol_search: 'Symbol search', all_markets: 'All markets',
    m_forex: 'Forex', m_crypto: 'Crypto', m_stocks: 'Stocks', m_indices: 'Indices', m_commodities: 'Commodities', m_futures: 'Futures',
    layout_1: 'Single chart', layout_2h: 'Two columns', layout_2v: 'Two rows', layout_3: 'One + two', layout_4: 'Four grids',
    sync_ch: 'Synchronized crosshair', ws_saved: 'Workspace saved', ws_reset: 'Workspace reset to defaults',
    data_cleared: 'Local data cleared — reloading', theme_dark: 'Dark', theme_light: 'Light',
    copy_report: 'Copy report', analyst_report: 'Market analysis report', base_case: 'Base', bull_case: 'Bullish', bear_case: 'Bearish',
    trigger: 'Trigger', targets: 'Targets', risk_lbl: 'Risk', timeframe: 'Timeframe', chart_type: 'Chart type',
    code_sug: 'Strategy code suggestion', load_editor: 'Load in TradeScript editor',
    notif_browser_on: 'Browser notifications enabled', notif_browser_denied: 'Browser notifications blocked',
    symbol: 'Symbol',
    price: 'Price', change: 'Change', high: 'High', low: 'Low', open: 'Open', close: 'Close', vol: 'Volume',
    draw_locked: 'Drawings locked', drawing_deleted: 'Drawing deleted', drawings_cleared: 'All drawings removed',
    select_sym_hint: 'Type a ticker or name, then press Enter', recent: 'Recent', no_sym: 'No matching symbols',
    session_closed: 'Session info from symbol database', script_saved: 'Script saved', script_deleted: 'Script deleted',
    strategy_added: 'Strategy added to tester', no_script_sel: 'No script selected', ver_restored: 'Version restored',
    alert_on: 'Alerts active', off: 'Off', on: 'On', no_scripts: 'No scripts saved yet', untitled: 'Untitled script',
    gross_pnl: 'Portfolio P&L', buy: 'Buy', sell: 'Sell', confirm_clear_data: 'Clear ALL local data (watchlists, scripts, drawings, alerts)?',
    st_bars: 'bars', script_console: 'Script console', run_err: 'Script runtime error', added_ind: 'Indicator added',
    tf_unsupported: 'Not supported by provider', left_toolbar: 'Drawing tools', welcome_note: 'Tip: press Ctrl+K to search symbols',
    sound_on: 'Alert sounds on', sound_off: 'Alert sounds muted', snap_saved: 'Chart snapshot saved',
    share_url: 'Copy share link', url_copied: 'Share link copied to clipboard',
    backup_export: 'Export backup (JSON)', backup_import: 'Import backup (JSON)', backup_done: 'Backup exported',
    backup_badfile: 'Invalid backup file — missing TRADEMASTER PRO signature', backup_confirm: 'Restore backup and REPLACE all current local data ({n} items)?',
    pos_title: 'Position size calculator', pos_capital: 'Account capital', pos_risk: 'Risk per trade %', pos_entry: 'Entry price',
    pos_stop: 'Stop-loss price', pos_qty: 'Position size (units)', pos_notional: 'Position value', pos_riskamt: 'Risk amount',
    pos_dist: 'Stop distance', pos_lev: 'Required leverage', pos_dir: 'Direction', pos_atr_btn: 'Fill stop at 1.5 × ATR(14)',
    patterns_title: 'Candlestick patterns', show_layer: 'Show pattern markers', pat_engulf: 'Engulfing (bull / bear)',
    pat_pin: 'Pin bar (hammer / shooting star)', pat_doji: 'Doji', pat_star: 'Morning / evening star', pat_inside: 'Inside bar',
    pat_note: 'Markers are computed on closed candles only (non-repainting).',
    pp_classic: 'Classic', pp_fib: 'Fibonacci', pp_cam: 'Camarilla',
    ind_group_trend: 'Trend', ind_group_momentum: 'Momentum', ind_group_volatility: 'Volatility', ind_group_volume: 'Volume',
    orders_title: 'Pending orders', order_add: 'New limit order', order_side: 'Side', buy_limit: 'Buy limit', sell_limit: 'Sell limit',
    order_price: 'Trigger price', order_qty: 'Quantity', order_dist: 'Distance', order_created: 'Limit order placed', order_filled: 'Limit order filled',
    order_none: 'No pending orders. Place a limit order and it fills automatically when price crosses it.',
    orders_hint: 'A buy limit fills when price falls to the trigger; a sell limit fills when price rises to it.',
    sessions_title: 'Trading sessions', sess_asia: 'Asia 00:00–08:00 UTC', sess_london: 'London 08:00–16:00 UTC', sess_ny: 'New York 13:00–21:00 UTC',
    sess_note: 'Session shading appears on intraday timeframes (below 1D) only.',
    sl_price: 'Stop-loss (optional)', tp_price: 'Take-profit (optional)', atr_sl_tp: 'Prefill SL/TP (1.5× / 3× ATR)',
    close_pos: 'Close at market', pos_closed: 'Position closed', sl_hit: 'Stop-loss hit', tp_hit: 'Take-profit hit',
    report_btn: 'Performance report', report_title: 'Portfolio performance report', report_generated: 'Generated', report_note: 'Generated locally in your browser — nothing is uploaded.',
    profit_factor: 'Profit factor', expectancy: 'Expectancy / trade', avg_win: 'Avg win', avg_loss: 'Avg loss', max_win: 'Best trade', max_loss: 'Worst trade',
    trades_total: 'Total trades', status: 'Status', popup_blocked: 'Popup blocked — allow popups to open the report.',
    ok: 'OK',
    paper_title: 'Paper trading session', paper_hint: 'Practice with a virtual balance — manual closes, SL/TP and filled limit orders update it live.',
    paper_balance_now: 'Balance', paper_equity: 'Equity', paper_sess_pnl: 'Session P&L', paper_return: 'Return',
    paper_closed_trades: 'Closed / wins', paper_history: 'Session history', paper_start: 'Start session', paper_end: 'End session',
    paper_confirm: 'End the paper session and archive its summary?', paper_started: 'Paper session started', paper_ended: 'Paper session ended', paper_archived: 'The session summary was archived to the session history (last 10 kept).',
  },
  ar: {
    indicators: 'المؤشرات', alerts: 'التنبيهات', layout: 'التخطيط', save: 'حفظ', smc: 'السيولة النقدية الذكية',
    ai_analyst: 'المحلل الذكي', watchlist: 'قائمة المتابعة', details: 'التفاصيل', signals: 'الإشارات', news: 'الأخبار',
    tab_script: 'محرر TradeScript', tab_tester: 'اختبار الاستراتيجية', tab_ai: 'المحلل الذكي', tab_portfolio: 'المحفظة', tab_console: 'السجل',
    ct_candles: 'شموع يابانية', ct_hollow: 'شموع مجوفة', ct_bars: 'أعمدة OHLC', ct_line: 'خط', ct_area: 'منطقة',
    ct_baseline: 'خط الأساس', ct_heikin: 'هايكين آشي', ct_renko: 'رينكو', ct_kagi: 'كاغي', ct_pnf: 'النقاط والأرقام',
    tl_cursor: 'المؤشر', tl_crosshair: 'التقاطع', tl_trend: 'خط الاتجاه', tl_hline: 'خط أفقي', tl_vline: 'خط عمودي',
    tl_ray: 'شعاع', tl_fib: 'فيبوناتشي (تصحيح)', tl_fibext: 'فيبوناتشي (امتداد)', tl_rect: 'مستطيل', tl_circle: 'دائرة / قطع ناقص',
    tl_channel: 'قناة متوازية', tl_pitchfork: 'مذراب', tl_text: 'نص', tl_brush: 'فرشاة حرة',
    tl_measure: 'قياس السعر والوقت', tl_long: 'مركز شراء', tl_short: 'مركز بيع',
    tl_lock: 'قفل كل الرسومات', tl_delete: 'حذف المحدد', tl_clear: 'إزالة كل الرسومات',
    sig_strong_buy: 'شراء قوي', sig_buy: 'شراء', sig_neutral: 'محايد', sig_sell: 'بيع', sig_strong_sell: 'بيع قوي',
    entry: 'الدخول', stop_loss: 'وقف الخسارة', take_profit: 'جني الأرباح', risk_reward: 'المخاطرة/العائد', strength: 'القوة',
    confirmed: 'مؤكد', provisional: 'مبدئي', invalidation: 'شرط الإلغاء', factors: 'عوامل التأكيد', no_signals: 'لا توجد إشارات بعد لهذه الأداة. تُحسب الإشارات على الشموع المغلقة بنظام تسجيل متعدد العوامل.',
    instrument: 'الأداة', exchange: 'البورصة', asset_class: 'فئة الأصول', quote_currency: 'عملة التسعير',
    tick_size: 'حجم النقطة', precision: 'الدقة', session: 'جلسة التداول', data_source: 'مصدر البيانات',
    bid: 'عرض الشراء', ask: 'طلب البيع', day_high: 'أعلى 24 ساعة', day_low: 'أدنى 24 ساعة', volume_lbl: 'حجم التداول', last_price: 'آخر سعر',
    alert_new: 'إنشاء تنبيه', alert_type: 'نوع التنبيه', price_above: 'السعر يتجاوز', price_below: 'السعر ينكسر تحت',
    pct_change: 'نسبة تغير السعر', rsi_above: 'RSI أعلى من', rsi_below: 'RSI أدنى من', macd_cross: 'تقاطع MACD',
    volume_above: 'حجم يتجاوز المتوسط ×', sr_touch: 'لمس دعم/مقاومة', script_alert: 'تنبيه من السكربت',
    install_app: 'تثبيت التطبيق على الموبايل', install_ios: 'على iPhone: افتح الموقع في Safari، ثم زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».', install_other: 'من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».', install_done: 'التطبيق مثبت بالفعل', test_notif: 'تجربة الإشعارات', notif_test_body: 'الإشعارات تعمل', notif_failed: 'تعذر عرض الإشعار على هذا المتصفح', demo_tag: 'بيانات تجريبية',
    ch_push: 'إشعار من السيرفر', push_title: 'إشعارات الموبايل (حتى والتطبيق مغلق)', push_url: 'رابط سيرفر الإشعارات', push_key: 'كلمة السر (PUSH_KEY)', push_hint: 'السيرفر يفحص التنبيهات كل دقيقة. يعمل لرموز Binance و Yahoo — أسهم ومؤشرات وذهب وعملات (السعر، التغير %، RSI، MACD، الحجم، الدعم/المقاومة، الإشارات).', push_enable: 'تفعيل', push_disable: 'إيقاف', push_on: 'الإشعارات مفعّلة على هذا الجهاز', push_off: 'الإشعارات من السيرفر غير مفعّلة', push_sent: 'تم الإرسال، انتظر الإشعار', push_failed: 'تعذّرت المزامنة مع السيرفر', push_need_cfg: 'فعّل إشعارات السيرفر أولاً من القائمة (⋯)', push_unsupported: 'لن تعمل من السيرفر (أنواع أو رموز غير مدعومة)', alert_bg: 'فحص التنبيهات في الخلفية والتطبيق مخفي (يستهلك بطارية وبيانات)', alert_bg_on: 'فحص الخلفية اتشغّل', alert_bg_off: 'فحص الخلفية اتوقف — التنبيهات بتنام والتطبيق مخفي',
    signal_alert: 'إشارة شراء/بيع جديدة', cooldown: 'فترة التهدئة (دقيقة)', channels: 'القنوات', ch_app: 'داخل التطبيق',
    ch_browser: 'المتصفح', ch_email: 'البريد الإلكتروني', ch_telegram: 'تيليجرام', note: 'ملاحظة', no_alerts: 'لا توجد تنبيهات بعد. أنشئ تنبيهك الأول من شريط الأدوات.',
    alert_created: 'تم إنشاء التنبيه', alert_fired: 'تم تفعيل التنبيه', alert_deleted: 'تم حذف التنبيه', threshold: 'المستوى',
    run_backtest: 'تشغيل الاختبار', initial_capital: 'رأس المال الأولي', commission: 'العمولة %', slippage: 'الانزلاق %',
    sizing: 'حجم الصفقة', fixed_qty: 'كمية ثابتة', pct_equity: '% من رأس المال', leverage: 'الرافعة المالية',
    strategy_sel: 'الاستراتيجية', sl_mult: 'وقف الخسارة (× ATR)', tp_rr: 'جني الأرباح (R)', trailing: 'وقف متحرك',
    net_profit: 'صافي الربح', total_trades: 'عدد الصفقات', win_rate: 'نسبة الربح', profit_factor: 'عامل الربح',
    max_dd: 'أقصى تراجع', avg_win: 'متوسط الربح', avg_loss: 'متوسط الخسارة', expectancy: 'التوقع الرياضي', gross_profit: 'إجمالي الربح', gross_loss: 'إجمالي الخسارة',
    equity_curve: 'منحنى رأس المال', monthly: 'العوائد الشهرية', trades_tbl: 'قائمة الصفقات', export_csv: 'تصدير CSV',
    no_results: 'شغّل اختبار استراتيجية لعرض النتائج هنا.', open_pos: 'مفتوحة', qty: 'الكمية', side: 'الاتجاه', long: 'شراء', short: 'بيع',
    exit_price: 'سعر الخروج', entry_price: 'سعر الدخول', pnl: 'الربح/الخسارة', add_trade: 'إضافة صفقة', realized_pnl: 'الربح المحقق',
    no_trades: 'لا توجد صفقات مسجلة بعد. أضف صفقات يدوية لتتبع محفظتك.',
    new_script: 'جديد', save_script: 'حفظ', compile_run: 'ترجمة وتشغيل', backtest_btn: 'اختبار', templates: 'قوالب',
    versions: 'الإصدارات', delete_script: 'حذف', compile_ok: 'تمت الترجمة بنجاح', compile_err: 'أخطاء الترجمة',
    script_header_note: 'TradeScript — لغة سلاسل زمنية آمنة معزولة. بلا eval وبلا وصول لنظامك.',
    search_ph: 'ابحث عن رمز…', add: 'إضافة', cancel: 'إلغاء', delete: 'حذف', close: 'إغلاق', save2: 'حفظ', clear: 'تفريغ',
    confirm_clear_drawings: 'إزالة كل الرسومات لهذا الرمز/الإطار الزمني؟', confirm_delete: 'حذف هذا العنصر؟',
    reset_ws: 'إعادة تعيين مساحة العمل', clear_data: 'مسح كل البيانات المحلية', about: 'حول TRADEMASTER PRO',
    loading_data: 'جارٍ تحميل بيانات السوق…', provider_unreachable: 'المزود غير متاح — تُعرض بيانات تجريبية محاكاة',
    demo_data_note: 'بيانات تجريبية (محاكاة)', live_data_note: 'مباشر · بينانس', live_yh_note: 'مباشر · Yahoo Finance', live_ecb_note: 'مباشر · البنك المركزي الأوروبي (تثبيت الفوركس اليومي)', delayed_note: 'مؤخر (استقصاء)',
    disclaimer: 'مباشر: الكريبتو عبر بينانس · الفوركس اليومي عبر البنك المركزي الأوروبي · الأسهم والمؤشرات والسلع عبر Yahoo Finance (مباشر حيث يُسمح، أو عبر الـRelay المحلي الاختياري). البيانات المحاكاة احتياط فقط عند غياب الشبكة. لا شيء هنا يعد نصيحة استثمارية.',
    relay_item: 'جسر البيانات', relay_url: 'رابط الجسر', relay_ph: 'http://127.0.0.1:8787',
    relay_hint: 'اختياري. شغّل ملف relay.mjs المرفق (Node 18+) على جهازك ثم أدخل رابطه هنا — Yahoo Finance لا يرسل ترويسة CORS لذا لا يستطيع المتصفح قراءته إلا عبر هذا الجسر المحلي الصغير. بيانات الفوركس اليومية تعمل بدونه (البنك المركزي الأوروبي). اتركه فارغًا للكريبتو والفوركس اليومي فقط.',
    relay_test: 'اختبار', relay_ok: 'الجسر يعمل — بيانات Yahoo حقيقية', relay_bad: 'الجسر غير متاح أو أعطى بيانات غير صالحة', relay_empty: 'أدخل رابط الجسر أولًا', relay_saved: 'حُفظ الجسر — إعادة تحميل اللوحات الحية…',
    relay_none: 'لا يوجد جسر', relay_on: 'جسر Yahoo يعمل', relay_fail: 'جسر Yahoo لا يعمل', relay_check: 'جسر Yahoo…',
    relay_missing_title: 'جسر Yahoo غير مضبوط', relay_missing_msg: 'بدون الجسر تظهر الأسهم والمؤشرات والسلع في قائمة المتابعة ببيانات DEMO. اضبطه من قائمة الملف الشخصي ← جسر البيانات لتصبح live.',
    alert_bad_param: 'أدخل رقمًا موجبًا صحيحًا لمعامل التنبيه', alert_condition: 'شرط السكربت', alert_script_note: 'يعيد التنبيه تشغيل السكربت المحفوظ على بيانات حية — لا يحتاج الشارت مفتوحًا.', alert_script_none: 'شغّل سكربتًا يحتوي alertcondition() على الشارت النشط أولًا.',
    notifications: 'الإشعارات', no_notifications: 'لا إشعارات', mark_read: 'تعليم الكل كمقروء',
    run_analysis: 'تشغيل التحليل', ai_disclaimer: 'مخرجات محرك قواعد — تفسير حتمي للبيانات المحملة. ليس نموذجاً توليدياً وليس نصيحة استثمارية.',
    trend: 'الاتجاه', structure: 'هيكل السوق', key_levels: 'المستويات الرئيسية', indicators_lbl: 'المؤشرات',
    patterns: 'الأنماط', scenarios: 'السيناريوهات', mtf: 'الأطر الزمنية', no_data: 'لا توجد بيانات محملة بعد.',
    indicators_title: 'المؤشرات والدراسات', search_ind: 'ابحث عن مؤشر…', inputs: 'المدخلات', style: 'المظهر',
    smc_title: 'مفاهيم السيولة النقدية الذكية', smc_bos: 'هيكل BOS / CHoCH', smc_ob: 'كتل الأوامر', smc_fvg: 'فجوات القيمة العادلة',
    smc_sweep: 'اجتياح السيولة', smc_eqh: 'القمم/القيعان المتساوية', smc_pd: 'مناطق العلاوة/الخصم', smc_sr: 'الدعم والمقاومة',
    smc_zigzag: 'مسار الهيكل', smc_supply: 'مناطق العرض والطلب',
    vol_profile: 'ملف الحجم', show_volume: 'الحجم', symbol_search: 'البحث عن رمز', all_markets: 'كل الأسواق',
    m_forex: 'العملات', m_crypto: 'العملات الرقمية', m_stocks: 'الأسهم', m_indices: 'المؤشرات', m_commodities: 'السلع', m_futures: 'العقود الآجلة',
    layout_1: 'رسم بياني واحد', layout_2h: 'عمودان', layout_2v: 'صفان', layout_3: 'واحد + اثنان', layout_4: 'أربع شبكات',
    sync_ch: 'تزامن مؤشر التقاطع', ws_saved: 'تم حفظ مساحة العمل', ws_reset: 'أعيدت مساحة العمل للإعدادات الافتراضية',
    data_cleared: 'تم مسح البيانات المحلية — جارٍ إعادة التحميل', theme_dark: 'داكن', theme_light: 'فاتح',
    copy_report: 'نسخ التقرير', analyst_report: 'تقرير تحليل السوق', base_case: 'الأساسي', bull_case: 'صعودي', bear_case: 'هبوطي',
    trigger: 'المحفز', targets: 'الأهداف', risk_lbl: 'المخاطرة', timeframe: 'الإطار الزمني', chart_type: 'نوع الرسم',
    code_sug: 'اقتراح كود الاستراتيجية', load_editor: 'افتح في محرر TradeScript',
    notif_browser_on: 'تم تفعيل إشعارات المتصفح', notif_browser_denied: 'إشعارات المتصفح محجوبة',
    symbol: 'الرمز',
    price: 'السعر', change: 'التغير', high: 'الأعلى', low: 'الأدنى', open: 'الافتتاح', close: 'الإغلاق', vol: 'الحجم',
    draw_locked: 'الرسومات مقفلة', drawing_deleted: 'تم حذف الرسمة', drawings_cleared: 'أزيلت كل الرسومات',
    select_sym_hint: 'اكتب رمزاً أو اسماً ثم اضغط Enter', recent: 'الأحدث', no_sym: 'لا توجد رموز مطابقة',
    session_closed: 'معلومات الجلسة من قاعدة رموز الأدوات', script_saved: 'تم حفظ السكربت', script_deleted: 'تم حذف السكربت',
    strategy_added: 'أُضيفت الاستراتيجية للاختبار', no_script_sel: 'لا يوجد سكربت محدد', ver_restored: 'تم استرجاع الإصدار',
    alert_on: 'التنبيهات مفعلة', off: 'معطل', on: 'مفعل', no_scripts: 'لا توجد سكربتات محفوظة بعد', untitled: 'سكربت بدون عنوان',
    gross_pnl: 'ربح المحفظة', buy: 'شراء', sell: 'بيع', confirm_clear_data: 'مسح كل البيانات المحلية (المتابعة، السكربتات، الرسومات، التنبيهات)؟',
    st_bars: 'شمعة', script_console: 'سجل السكربت', run_err: 'خطأ في تشغيل السكربت', added_ind: 'أُضيف المؤشر',
    tf_unsupported: 'غير مدعوم من المزود', left_toolbar: 'أدوات الرسم', welcome_note: 'نصيحة: اضغط Ctrl+K للبحث عن الرموز',
    sound_on: 'التنبيهات الصوتية مفعلة', sound_off: 'التنبيهات الصوتية مكتومة', snap_saved: 'تم حفظ لقطة الرسم',
    share_url: 'نسخ رابط المشاركة', url_copied: 'تم نسخ رابط المشاركة إلى الحافظة',
    backup_export: 'تصدير نسخة احتياطية (JSON)', backup_import: 'استيراد نسخة احتياطية (JSON)', backup_done: 'تم تصدير النسخة الاحتياطية',
    backup_badfile: 'ملف نسخة احتياطية غير صالح — لا يحمل توقيع TRADEMASTER PRO', backup_confirm: 'استعادة النسخة الاحتياطية واستبدال كل البيانات المحلية الحالية ({n} عنصر)؟',
    pos_title: 'حاسبة حجم المركز', pos_capital: 'رأس المال', pos_risk: 'نسبة المخاطرة %', pos_entry: 'سعر الدخول',
    pos_stop: 'سعر وقف الخسارة', pos_qty: 'حجم المركز (وحدات)', pos_notional: 'قيمة المركز', pos_riskamt: 'مبلغ المخاطرة',
    pos_dist: 'مسافة الوقف', pos_lev: 'الرافعة المطلوبة', pos_dir: 'الاتجاه', pos_atr_btn: 'تعبئة الوقف عند 1.5 × ATR(14)',
    patterns_title: 'أنماط الشموع', show_layer: 'إظهار علامات الأنماط', pat_engulf: 'الاحتواء (صعودي / هبوطي)',
    pat_pin: 'البين بار (المطرقة / نجمة الرمي)', pat_doji: 'الدوجي', pat_star: 'نجمة الصباح / المساء', pat_inside: 'الشمعة الداخلية',
    pat_note: 'تُحسب العلامات على الشموع المغلقة فقط (بلا إعادة رسم).',
    pp_classic: 'كلاسيكي', pp_fib: 'فيبوناتشي', pp_cam: 'كاماريلا',
    ind_group_trend: 'الاتجاه', ind_group_momentum: 'الزخم', ind_group_volatility: 'التقلب', ind_group_volume: 'الحجم',
    orders_title: 'الأوامر المعلقة', order_add: 'أمر حدودي جديد', order_side: 'الاتجاه', buy_limit: 'شراء حدودي', sell_limit: 'بيع حدودي',
    order_price: 'سعر التفعيل', order_qty: 'الكمية', order_dist: 'المسافة', order_created: 'تم وضع الأمر الحدودي', order_filled: 'تم تنفيذ الأمر الحدودي',
    order_none: 'لا توجد أوامر معلقة. ضع أمرًا حدوديًا وسيُملأ تلقائيًا عند عبور السعر له.',
    orders_hint: 'أمر الشراء الحدودي يُملأ عند هبوط السعر إليه، وأمر البيع الحدودي عند صعود السعر إليه.',
    sessions_title: 'جلسات التداول', sess_asia: 'آسيا 00:00–08:00 UTC', sess_london: 'لندن 08:00–16:00 UTC', sess_ny: 'نيويورك 13:00–21:00 UTC',
    sess_note: 'تظهر تظليلات الجلسات على الإطارات الأقل من يوم فقط.',
    sl_price: 'وقف الخسارة (اختياري)', tp_price: 'الهدف (اختياري)', atr_sl_tp: 'تعبئة الوقف/الهدف (1.5× / 3× ATR)',
    close_pos: 'إغلاق بالسعر الحالي', pos_closed: 'تم إغلاق المركز', sl_hit: 'ضرب وقف الخسارة', tp_hit: 'تحقق الهدف',
    report_btn: 'تقرير الأداء', report_title: 'تقرير أداء المحفظة', report_generated: 'أُنشئ في', report_note: 'أُنشئ محليًا داخل متصفحك — لا يُرفع أي شيء.',
    profit_factor: 'معامل الربح', expectancy: 'التوقع لكل صفقة', avg_win: 'متوسط الربح', avg_loss: 'متوسط الخسارة', max_win: 'أفضل صفقة', max_loss: 'أسوأ صفقة',
    trades_total: 'إجمالي الصفقات', status: 'الحالة', popup_blocked: 'تم منع النافذة المنبثقة — اسمح بها لفتح التقرير.',
    ok: 'حسنًا',
    paper_title: 'جلسة تداول ورقية', paper_hint: 'تدرّب برصيد افتراضي — الإغلاق اليدوي والوقف/الهدف والأوامر الحدودية المملوءة تحدّثه لحظيًا.',
    paper_balance_now: 'الرصيد', paper_equity: 'حقوق الملكية', paper_sess_pnl: 'أرباح الجلسة', paper_return: 'العائد',
    paper_closed_trades: 'مغلقة / رابحة', paper_history: 'سجل الجلسات', paper_start: 'ابدأ الجلسة', paper_end: 'إنهاء الجلسة',
    paper_confirm: 'إنهاء الجلسة الورقية وأرشفة ملخصها؟', paper_started: 'بدأت الجلسة الورقية', paper_ended: 'انتهت الجلسة الورقية', paper_archived: 'أُرشِف ملخص الجلسة في سجل الجلسات (يُحتفظ بآخر 10).',
  }
};
TM.lang = TM.store.get('lang', (navigator.language || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en');
TM.t = (k, vars) => {
  let s = (I18N[TM.lang] || I18N.en)[k];
  if (s == null) s = I18N.en[k];
  if (s == null) return k;
  if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace(new RegExp('\\{' + a + '\\}', 'g'), b);
  return s;
};
TM.applyI18n = () => {
  document.documentElement.lang = TM.lang;
  document.documentElement.dir = TM.lang === 'ar' ? 'rtl' : 'ltr';
  TM.$$('[data-i18n]').forEach(n => { n.textContent = TM.t(n.dataset.i18n); });
  TM.$$('[data-i18n-ph]').forEach(n => { n.placeholder = TM.t(n.dataset.i18nPh); });
  TM.$$('[data-i18n-title]').forEach(n => { n.title = TM.t(n.dataset.i18nTitle); });
};
TM.setLang = (l) => { TM.lang = l; TM.store.set('lang', l); TM.applyI18n(); const b = TM.$('#lang-label'); if (b) b.textContent = l.toUpperCase(); TM.bus.emit('lang'); };

/* ---------------- theme ---------------- */
TM.theme = TM.store.get('theme', 'dark');
TM.setTheme = (t) => {
  TM.theme = t; TM.store.set('theme', t);
  document.documentElement.dataset.theme = t;
  const ic = TM.$('#theme-ic');
  if (ic) ic.innerHTML = t === 'dark' ? TM.icon('sun', 16) : TM.icon('moon', 16);
  TM.bus.emit('theme');
};

/* ---------------- icons ---------------- */
const IC = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2.5"/>',
  candles: '<path d="M7 5v14M17 7v10"/><rect x="4.5" y="8" width="5" height="7" rx="1"/><rect x="14.5" y="10" width="5" height="6" rx="1"/>',
  fx: '<path d="M3 18c3 0 3.5-12 6-12s3 12 6 12 3.5-6 6-6"/>',
  bell: '<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9"/><path d="M10 19a2 2 0 0 0 4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8 13.5 5h3l1 2.6 2.6 1.1-.4 2.9L21.5 14l-2.3 2-.2 3-2.9.8L14 22h-4l-2.1-2.2-2.9-.8-.2-3-2.3-2 1.8-2.4L4 8.7 6.6 7.6 7.5 5h3z"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 14h8v6H8z"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
  play: '<path d="M7 5v14l11-7z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 0-2 2z"/><path d="M8 7h8M8 11h8"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.7 1.7M17.3 17.3 19 19M19 5l-1.7 1.7M6.7 17.3 5 19"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3.5 9h17M3.5 15h17M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 12h18"/>',
  cursor: '<path d="M6 4l12 8.5-5.2 1L15 20l-3 1.3-2.2-6.4L6 12z"/>',
  cross: '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="1.6"/>',
  trend: '<path d="M5 19 19 5"/><circle cx="5" cy="19" r="1.8"/><circle cx="19" cy="5" r="1.8"/>',
  hline: '<path d="M4 12h16"/><circle cx="12" cy="12" r="1.8"/>',
  vline: '<path d="M12 4v16"/><circle cx="12" cy="12" r="1.8"/>',
  ray: '<path d="M5 19 20 4.5M20 4.5h-5M20 4.5v5"/>',
  fib: '<path d="M4 5h16M4 10h16M4 14h16M4 19h16"/><circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="19" r="1.5"/>',
  fibext: '<path d="M4 4h16M4 12h16M4 17h16M4 21h16"/><circle cx="9" cy="4" r="1.5"/><circle cx="15" cy="17" r="1.5"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  circle: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
  channel: '<path d="M4 18 18 6M4 12 18 0.5" transform="translate(0,3)"/><path d="M4 18 18 6M4 22 18 10"/>',
  pitchfork: '<path d="M5 4v16M12 9v11M19 4v16M5 4l14 0" opacity=".9"/><path d="M5 4 12 9l7-5"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  brush: '<path d="M4 20c3 1 5-1 5-3 0-1.5 1-2 2-3l8-8-2.5-2.5-8 8c-1 1-1.5 2-3 2-2 0-4 2-3 5z"/>',
  ruler: '<rect x="2.5" y="9" width="19" height="6" rx="1" transform="rotate(-8 12 12)"/><path d="M7 9.8v2M10.5 9.3v2.4M14 8.8v2M17.5 8.3v2.4"/>',
  longpos: '<path d="M4 20h16M7 20v-4h10v4"/><path d="M12 16V4M8.5 8 12 4l3.5 4"/>',
  shortpos: '<path d="M4 20h16M7 20v-4h10v4"/><path d="M12 8V20M8.5 12 12 16l3.5-4"/>',
  lock: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  unlock: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2"/>',
  chevD: '<path d="m6 9 6 6 6-6"/>',
  chevU: '<path d="m6 15 6-6 6 6"/>',
  chevR: '<path d="m9 6 6 6-6 6"/>',
  check: '<path d="M4.5 12.5 10 18 19.5 6.5"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/>',
  zap: '<path d="M13 2 4.5 13.5H11l-1 8.5L18.5 10H12z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M12 15h5"/>',
  brain: '<path d="M9.5 3.5a3 3 0 0 0-3 3 3 3 0 0 0-2.5 4.6A3.2 3.2 0 0 0 5 16a3 3 0 0 0 3 3.2c.7 0 1.5-.3 2-.8V4.3a3 3 0 0 0-.5-.8z"/><path d="M14.5 3.5a3 3 0 0 1 3 3 3 3 0 0 1 2.5 4.6A3.2 3.2 0 0 1 19 16a3 3 0 0 1-3 3.2c-.7 0-1.5-.3-2-.8V4.3c.15-.3.3-.55.5-.8z"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9V3"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  arrowUp: '<path d="M12 20V4M6 10l6-6 6 6"/>',
  arrowDown: '<path d="M12 4v16M6 14l6 6 6-6"/>',
  wifi: '<path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.5a10.5 10.5 0 0 1 13 0M8.5 16a6 6 0 0 1 7 0"/><circle cx="12" cy="19" r="1.3"/>',
  wifiOff: '<path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.5a10.5 10.5 0 0 1 13 0"/><path d="M12 19h.01M3 3l18 18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 10.5V16M12 7.5h.01"/>',
  warn: '<path d="M12 3 22 20H2z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  swap: '<path d="M7 4v13M4 14l3 3 3-3M17 20V7M14 10l3-3 3 3"/>',
  power: '<path d="M12 3v8M6.3 6.5a8 8 0 1 0 11.4 0"/>',
  pin: '<path d="M12 21s-6.5-5.7-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.3 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.3"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.8a4.6 4.6 0 0 1 0 6.4M19 6.2a8.2 8.2 0 0 1 0 11.6"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9.5l4 5M21 9.5l-4 5"/>',
  camera: '<path d="M4 8h3.2L9 5.5h6L16.8 8H20v11H4z"/><circle cx="12" cy="13.2" r="3.4"/>',
  link: '<path d="M10.5 13.5a4.5 4.5 0 0 0 6.4.4l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4l-1.4 1.4"/><path d="M13.5 10.5a4.5 4.5 0 0 0-6.4-.4l-2.6 2.6a4.5 4.5 0 0 0 6.4 6.4l1.4-1.4"/>',
  upload: '<path d="M12 19V8M7 12l5-5 5 5M4 4h16"/>'
};
TM.icon = (name, size) => {
  const s = size || 16;
  return '<svg class="ic" style="width:' + s + 'px;height:' + s + 'px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (IC[name] || IC.info) + '</svg>';
};

TM.htmlSafe = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/* colors end up inside style="" — allow plain CSS color syntax only */
TM.cssColor = (c, fallback) => /^[#a-zA-Z0-9(),.%\s-]{1,40}$/.test(String(c)) ? String(c) : fallback;

/* ---------------- toast ---------------- */
TM.toast = (msg, type, ms, title) => {
  if (typeof msg === 'object') { title = msg.title; type = msg.type || 'info'; ms = msg.ms; msg = msg.msg || ''; }
  const box = TM.$('#toasts');
  const n = TM.el('div', { class: 'toast ' + (type || 'info') },
    title ? TM.el('div', { class: 't-title', text: title }) : null,
    TM.el('div', { text: msg }));
  box.appendChild(n);
  setTimeout(() => { n.style.opacity = '0'; n.style.transition = 'opacity .3s'; setTimeout(() => n.remove(), 320); }, ms || 4200);
  while (box.children.length > 6) box.firstChild.remove();
};

/* ---------------- modal ---------------- */
TM.openModal = (opts) => {
  const ov = TM.el('div', { class: 'modal-ov' });
  const m = TM.el('div', { class: 'modal' + (opts.wide ? ' wide' : '') + (opts.xwide ? ' xwide' : '') });
  const close = () => { ov.remove(); document.removeEventListener('keydown', esc); if (opts.onClose) opts.onClose(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  m.appendChild(TM.el('div', { class: 'modal-h' },
    opts.icon != null ? TM.html2el(TM.icon(opts.icon, 17)) : null,
    TM.el('span', { text: opts.title || '' }),
    TM.el('button', { class: 'modal-x', html: TM.icon('x', 15), onclick: close })));
  const body = TM.el('div', { class: 'modal-b' });
  if (opts.body) { if (typeof opts.body === 'string') body.innerHTML = opts.body; else body.appendChild(opts.body); }
  m.appendChild(body);
  if (opts.footer) {
    const f = TM.el('div', { class: 'modal-f' });
    if (Array.isArray(opts.footer)) opts.footer.forEach(b => f.appendChild(b)); else f.appendChild(opts.footer);
    m.appendChild(f);
  }
  ov.appendChild(m);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  document.addEventListener('keydown', esc);
  TM.$('#modal-root').appendChild(ov);
  return { el: m, body, close };
};
TM.confirm = (msg, onOk, danger) => {
  const ok = TM.el('button', { class: 'btn primary', text: TM.t('delete'), onclick: () => { md.close(); onOk(); } });
  const cancel = TM.el('button', { class: 'btn ghost', text: TM.t('cancel'), onclick: () => md.close() });
  if (danger) ok.classList.add('danger');
  const md = TM.openModal({ title: TM.t('confirm_delete'), body: TM.el('div', { text: msg, style: 'padding:4px 0;color:var(--text-dim)' }), footer: [cancel, ok] });
};

/* ---------------- dropdown menu ---------------- */
TM.closeMenu = null;
TM.menu = (items, anchor, opts) => {
  if (TM.closeMenu) TM.closeMenu();
  opts = opts || {};
  const mn = TM.el('div', { class: 'menu' });
  const close = () => { mn.remove(); document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', esc, true); TM.closeMenu = null; };
  const out = (e) => { if (!mn.contains(e.target)) close(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  for (const it of items) {
    if (it === 'sep') { mn.appendChild(TM.el('div', { class: 'menu-sep' })); continue; }
    if (it.header != null) { mn.appendChild(TM.el('div', { class: 'menu-title', text: it.header })); continue; }
    const row = TM.el('button', { class: 'menu-item' + (it.disabled ? ' disabled' : '') },
      TM.el('span', { class: 'ck', text: it.checked ? '✓' : '' }),
      it.icon ? TM.html2el(TM.icon(it.icon, 15)) : null,
      TM.el('span', { text: it.label, style: 'flex:1' + (it.bold ? ';font-weight:700' : '') }),
      it.sub ? TM.el('span', { class: 'mi-sub', text: it.sub }) : null);
    if (!it.disabled) row.addEventListener('click', () => { close(); if (it.onClick) it.onClick(); });
    mn.appendChild(row);
  }
  document.body.appendChild(mn);
  /* anchors hidden on phones fall back to the "more" button */
  let r = anchor.getBoundingClientRect();
  if (!r.width && TM.$('#btn-more')) r = TM.$('#btn-more').getBoundingClientRect();
  mn.style.visibility = 'hidden'; mn.style.display = 'block';
  const mw = mn.offsetWidth, mh = mn.offsetHeight;
  let x = opts.alignEnd ? r.right - mw : r.left;
  if (x + mw > innerWidth - 8) x = innerWidth - mw - 8;
  if (x < 8) x = 8;
  let y = r.bottom + 5;
  if (y + mh > innerHeight - 8) y = Math.max(8, r.top - mh - 5);
  mn.style.left = x + 'px'; mn.style.top = y + 'px'; mn.style.visibility = 'visible';
  document.addEventListener('mousedown', out, true);
  document.addEventListener('keydown', esc, true);
  TM.closeMenu = close;
  return close;
};

/* ---------------- console / logging ---------------- */
TM.logs = [];
TM.log = (msg, level) => {
  level = level || 'info';
  const e = { t: Date.now(), level, msg: typeof msg === 'string' ? msg : JSON.stringify(msg) };
  TM.logs.push(e);
  if (TM.logs.length > 500) TM.logs.shift();
  TM.bus.emit('log', e);
  if (level === 'error') console.error('[TM]', msg);
};
window.addEventListener('error', (e) => { TM.log((e.message || 'Error') + (e.filename ? ' @' + (e.lineno || '?') : ''), 'error'); });
window.addEventListener('unhandledrejection', (e) => { TM.log('Unhandled promise rejection: ' + (e.reason && e.reason.message || e.reason), 'error'); });

/* ---------------- formatting ---------------- */
TM.fmt = {
  num(v, d) { if (v == null || !isFinite(v)) return '—'; d = d == null ? 2 : d; return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); },
  price(v, digits) { if (v == null || !isFinite(v)) return '—'; return TM.fmt.num(v, digits == null ? 2 : digits); },
  smart(v, digits) { if (v == null || !isFinite(v)) return '—'; const a = Math.abs(v); if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (v / 1e3).toFixed(1) + 'K'; return TM.fmt.num(v, digits == null ? 2 : digits); },
  pct(v, d) { if (v == null || !isFinite(v)) return '—'; return (v > 0 ? '+' : '') + v.toFixed(d == null ? 2 : d) + '%'; },
  loc() { return TM.lang === 'ar' ? 'ar' : 'en'; },
  dt(t, tfMin, noYear) {
    if (t == null) return '—';
    const d = new Date(t), L = TM.fmt.loc();
    const month = 'short';
    if (tfMin != null && tfMin < 1440) {
      const o1 = { hour: '2-digit', minute: '2-digit', hour12: false }, o2 = { day: 'numeric', month };
      return new Intl.DateTimeFormat(L, o2).format(d) + ' ' + new Intl.DateTimeFormat(L, o1).format(d);
    }
    if (tfMin != null && tfMin >= 10080) return new Intl.DateTimeFormat(L, { month: month, year: '2-digit' }).format(d);
    return new Intl.DateTimeFormat(L, noYear ? { day: 'numeric', month } : { day: 'numeric', month, year: 'numeric' }).format(d);
  },
  hm(t) { return new Intl.DateTimeFormat(TM.fmt.loc(), { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t)); },
  date(t) { return new Intl.DateTimeFormat(TM.fmt.loc(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(t)); },
  ago(t) { const s = Math.max(1, (Date.now() - t) / 1000); if (s < 60) return Math.floor(s) + 's'; if (s < 3600) return Math.floor(s / 60) + 'm'; if (s < 86400) return Math.floor(s / 3600) + 'h'; return Math.floor(s / 86400) + 'd'; }
};

/* timeframes */
TM.TF_LIST = ['1s', '1m', '3m', '5m', '15m', '30m', '45m', '1h', '2h', '4h', '1d', '1w', '1M'];
TM.TF_MIN = { '1s': 1 / 60, '1m': 1, '3m': 3, '5m': 5, '15m': 15, '30m': 30, '45m': 45, '1h': 60, '2h': 120, '4h': 240, '1d': 1440, '1w': 10080, '1M': 43200 };
TM.TF_MS = {}; TM.TF_LIST.forEach(tf => { TM.TF_MS[tf] = TM.TF_MIN[tf] * 60000; });
TM.BINANCE_TF = { '1s': '1s', '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '45m': '15m', '1h': '1h', '2h': '2h', '4h': '4h', '1d': '1d', '1w': '1w', '1M': '1M' };