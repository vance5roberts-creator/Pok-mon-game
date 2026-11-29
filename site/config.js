// Site settings. Edit this file only.
//
// finnhubKey: a free key from https://finnhub.io (Dashboard > API key).
//   Anyone can read it in the page source, so use a free key you can rotate.
//   Leave it empty to show last-close prices from data/market.json instead.
// refreshSeconds: how often live quotes refresh. 9 symbols per refresh, and the
//   free plan allows 60 calls a minute, so 30 or more is safe.
//
// newsletterUrl: your Substack publication address, for example
//   "https://yourname.substack.com" (not the substack.com/@name profile link).
//   The signup form sends visitors to its subscribe page with their email
//   prefilled. Leave empty and the form says signup is not connected yet.
window.TT_CONFIG = {
  newsletterUrl: "",
  finnhubKey: "",
  refreshSeconds: 30,
  symbols: ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "SPY", "QQQ"]
};
