(function () {
  "use strict";
  var CFG = window.TT_CONFIG || {};
  var SYMBOLS = CFG.symbols || [];
  var KEY = CFG.finnhubKey || "";
  var REFRESH = Math.max(15, CFG.refreshSeconds || 30) * 1000;

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return n >= 10000 ? n.toLocaleString("en-US", { maximumFractionDigits: 0 }) : n.toFixed(2); };

  // quotes[sym] = { price, pct }  (from the daily file first, then overwritten by live data)
  var quotes = {};
  var market = null;

  /* ---------- ticker tape ---------- */
  function buildTape() {
    var track = $("tape");
    var one = SYMBOLS.map(function (s) {
      return '<span class="tape-item" data-sym="' + s + '"><b>' + s + '</b><span class="p">--</span><span class="c">--</span></span>';
    }).join("");
    track.innerHTML = one + one; // doubled so the CSS loop has no seam
  }

  function paintTape() {
    SYMBOLS.forEach(function (s) {
      var q = quotes[s];
      if (!q) return;
      document.querySelectorAll('#tape [data-sym="' + s + '"]').forEach(function (el) {
        el.querySelector(".p").textContent = fmt(q.price);
        var c = el.querySelector(".c");
        c.textContent = (q.pct >= 0 ? "+" : "") + q.pct.toFixed(2) + "%";
        c.className = "c " + (q.pct >= 0 ? "up" : "down");
      });
    });
  }

  function setFlag(text, live) {
    var f = $("tapeFlag");
    f.textContent = text;
    f.className = "tape-flag" + (live ? " live" : "");
  }

  function useDailyFile() {
    if (!market || !market.symbols) { setFlag("No data", false); return; }
    SYMBOLS.forEach(function (s) {
      var m = market.symbols[s];
      if (m) quotes[s] = { price: m.last, pct: m.changePct };
    });
    paintTape();
    setFlag(market.sample ? "Sample data" : "Last close " + (market.asOf || ""), false);
  }

  function fetchQuote(sym) {
    return fetch("https://finnhub.io/api/v1/quote?symbol=" + encodeURIComponent(sym) + "&token=" + encodeURIComponent(KEY))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        if (!j || !j.c) throw new Error("empty");
        return { sym: sym, price: j.c, pct: typeof j.dp === "number" ? j.dp : 0 };
      });
  }

  function refreshLive() {
    Promise.allSettled(SYMBOLS.map(fetchQuote)).then(function (res) {
      var ok = 0;
      res.forEach(function (r) {
        if (r.status === "fulfilled") { quotes[r.value.sym] = { price: r.value.price, pct: r.value.pct }; ok++; }
      });
      paintTape();
      if (ok > 0) setFlag(ok === SYMBOLS.length ? "Live" : "Live (" + ok + "/" + SYMBOLS.length + ")", true);
      else if (market) setFlag("Delayed, last close " + (market.asOf || ""), false);
      else setFlag("Unavailable", false);
    });
  }

  /* ---------- hero chart (SPY daily closes from data/market.json) ---------- */
  function drawChart(dates, closes) {
    var W = 520, H = 260, pl = 8, pr = 58, pt = 16, pb = 24, n = closes.length;
    var lo = Math.min.apply(null, closes), hi = Math.max.apply(null, closes), span = (hi - lo) || 1;
    var rawLo = lo, rawHi = hi;
    lo -= span * 0.08; hi += span * 0.08;
    var x = function (i) { return pl + (W - pl - pr) * i / (n - 1); };
    var y = function (v) { return pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo)); };
    var up = closes[n - 1] >= closes[0];
    var col = up ? "var(--up)" : "var(--down)", rgb = up ? "#19d28a" : "#ff5148";
    var pts = closes.map(function (v, i) { return x(i).toFixed(1) + "," + y(v).toFixed(1); }).join(" ");
    var s = '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + rgb + '" stop-opacity=".22"/><stop offset="1" stop-color="' + rgb + '" stop-opacity="0"/></linearGradient></defs>';
    for (var k = 0; k <= 3; k++) {
      var gv = lo + (hi - lo) * k / 3, gy = y(gv);
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + gy + '" y2="' + gy + '" stroke="var(--line)"/>' +
           '<text x="' + (W - pr + 8) + '" y="' + (gy + 4) + '" fill="var(--mute)" font-family="IBM Plex Mono,monospace" font-size="11">' + gv.toFixed(0) + "</text>";
    }
    s += '<polygon points="' + x(0) + "," + (H - pb) + " " + pts + " " + x(n - 1) + "," + (H - pb) + '" fill="url(#g)"/>';
    s += '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    s += '<circle cx="' + x(n - 1) + '" cy="' + y(closes[n - 1]) + '" r="4" fill="' + col + '"/>';
    s += '<text x="' + pl + '" y="' + (H - 6) + '" fill="var(--mute)" font-family="IBM Plex Mono,monospace" font-size="11">' + dates[0] + "</text>";
    s += '<text x="' + (W - pr) + '" y="' + (H - 6) + '" text-anchor="end" fill="var(--mute)" font-family="IBM Plex Mono,monospace" font-size="11">' + dates[n - 1] + "</text>";
    $("idxChart").innerHTML = s;
    var chg = (closes[n - 1] / closes[0] - 1) * 100;
    $("idxVal").textContent = closes[n - 1].toFixed(2);
    var ce = $("idxChg");
    ce.textContent = (chg >= 0 ? "+" : "") + chg.toFixed(2) + "%";
    ce.className = chg >= 0 ? "up" : "down";
    $("idxHi").textContent = rawHi.toFixed(2);
    $("idxLo").textContent = rawLo.toFixed(2);
    $("idxN").textContent = n;
  }

  function paintChart() {
    var s = market && market.spy;
    if (s && s.closes && s.closes.length > 1 && !market.sample) {
      drawChart(s.dates, s.closes);
      $("idxNote").textContent = "SPY daily closes through " + s.dates[s.dates.length - 1] + ". Source: Stooq. Updated each weekday after the close.";
    } else if (s && s.closes && s.closes.length > 1) {
      drawChart(s.dates, s.closes);
      $("idxNote").textContent = "SAMPLE DATA. The daily update has not run yet.";
    } else {
      $("idxNote").textContent = "Chart data is not available right now.";
    }
  }

  /* ---------- products ---------- */
  var base = "https://customartnclothes.printify.me/product/";
  var img = "https://images-api.printify.com/mockup/";
  var P = [
    ["DLTA", "CAP", "Delta Theta Options Trader Dad Cap", "$39.28", "NEW", "new", "27218730/delta-theta-options-trader-embroidered-dad-cap-options-trader-greeks-baseball-cap", "69ac1fd8ee0d13a41b04fc3a/105381/102307/delta-theta-options-trader-embroidered-dad-cap-options-trader-greeks-baseball-cap.jpg?camera_label=front&revision=1772891748926&s=400"],
    ["HODL", "CAP", "HODL Dad Cap, Diamond Hands", "$34.54", "HOT", "hot", "27218373/hodl-dad-cap-embroidered-diamond-hands-baseball-hat", "69ac12465ef4eca23b037e87/105381/102307/hodl-dad-cap-embroidered-diamond-hands-baseball-hat.jpg?camera_label=front&revision=1772892077885&s=400"],
    ["INVL", "TEE", "Investing Is Life T-Shirt", "$30.02", "NEW", "new", "27164184/investing-is-life-t-shirt-financial-enthusiast-tee", "69a82f9acecf85eba403d4d5/73207/98445/investing-is-life-t-shirt-financial-enthusiast-tee.jpg?camera_label=front&revision=1772629968646&s=400"],
    ["TRDL", "TEE", "Trading Is Life T-Shirt", "$30.02", "BEST", "best", "27164127/trading-is-life-tshirt-stock-trader-graphic-tee", "69a82ce4198c6bd0740bae29/73207/98445/trading-is-life-tshirt-stock-trader-graphic-tee.jpg?camera_label=front&revision=1772629316841&s=400"],
    ["DIPH", "HDY", "BUY THE DIP Hoodie", "$66.23", "HOT", "hot", "18710639/buy-the-dip-unisex-hooded-sweatshirt-buy-the-dip-trading-sweatshirt-for-investors", "67d088c50b592c1aaa059311/32912/98424/buy-the-dip-unisex-hooded-sweatshirt-buy-the-dip-trading-sweatshirt-for-investors.jpg?camera_label=front&revision=1741719806159&s=400"],
    ["DIPT", "TEE", "BUY THE DIP Garment-Dyed Tee", "$29.42", "", "", "18710398/buy-the-dip-unisex-garment-dyed-t-shirt", "67d08624df89e1c2160545de/73207/98445/buy-the-dip-unisex-garment-dyed-t-shirt.jpg?camera_label=front&revision=1741719185588&s=400"],
    ["DIPL", "TEE", "Buy The Dip Long Sleeve Tee", "$31.13", "NEW", "new", "18709923/unisex-long-sleeve-tee-buy-the-dip-statement-shirt-for-investors", "67d0815a44ba0d7cb1088e99/33793/105264/unisex-long-sleeve-tee-buy-the-dip-statement-shirt-for-investors.jpg?camera_label=front&revision=1741719980221&s=400"],
    ["VOOC", "HDY", "VOO &amp; Chill Pixel Crewneck", "$36.42", "NEW", "new", "27233260/voo-and-amp-chill-pixel-crewneck-sweatshirt", "69ad61877049e76f1e058915/25439/98502/voo-chill-pixel-crewneck-sweatshirt.jpg?camera_label=front&revision=1772971894913&s=400"],
    ["BTCM", "ACC", "Bitcoin Desk Mat", "$24.93", "", "", "7106117/bitcoin-desk-mats", "6611a0bdf72ff3088701459b/81075/100926/bitcoin-desk-mats_1712431325709.jpg?camera_label=front&s=400"]
  ];
  $("grid").innerHTML = P.map(function (p) {
    return '<a class="ticket" href="' + base + p[6] + '" target="_blank" rel="noopener">' +
      '<div class="t-top"><span class="label">' + p[1] + "</span>" + (p[4] ? '<span class="tag ' + p[5] + '">' + p[4] + "</span>" : "<span></span>") + "</div>" +
      '<div class="t-art"><b>' + p[0] + '</b><img src="' + img + p[7] + '" alt="' + p[2] + '" loading="lazy" onerror="this.remove()"></div>' +
      '<div class="t-body"><div class="t-name">' + p[2] + '</div><div class="t-meta"><span class="price">' + p[3] + '</span><span class="go">Buy →</span></div></div></a>';
  }).join("");

  /* ---------- newsletter: hand off to the Substack subscribe page ---------- */
  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var base = (CFG.newsletterUrl || "").replace(/\/+$/, "");
    var email = $("email").value.trim();
    if (!/^https:\/\//.test(base)) {
      $("msg").textContent = "Email signup is not connected yet. Please check back soon.";
      return;
    }
    $("msg").textContent = "Taking you to Substack to confirm your email.";
    window.location.href = base + "/subscribe?email=" + encodeURIComponent(email);
  });

  /* ---------- boot ---------- */
  buildTape();
  fetch("data/market.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .catch(function () { return null; })
    .then(function (m) {
      market = m;
      paintChart();
      useDailyFile();
      if (KEY) { refreshLive(); setInterval(refreshLive, REFRESH); }
    });
})();
