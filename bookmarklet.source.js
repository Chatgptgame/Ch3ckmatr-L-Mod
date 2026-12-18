(function (HELPER) {
  "use strict";
  var W = window;
  var path = location.pathname;
  var analysisPath = path === "/analysis" || path.indexOf("/analysis/") === 0 || path.indexOf("/study/") === 0;
  var gamePath = /^\/[A-Za-z0-9]{8}(\/(white|black))?\/?$/.test(path);
  var liveUi = !!document.querySelector("main.round, .round__app, .rcontrols, .tournament__main");
  var analysisUi = !!document.querySelector("main.analyse, .analyse__board");
  if (location.hostname !== "lichess.org" || liveUi || !(analysisPath || (gamePath && analysisUi))) {
    alert("Ch3ckmatr works only on Lichess analysis/review pages (/analysis, /study, or the Analysis board of a completed game). It is blocked on live games, tournaments and playing pages.");
    return;
  }
  if (W.__sfxBM) { W.__sfxBM.stop(); return; }

  var ORIGIN;
  try { ORIGIN = new URL(HELPER).origin; } catch (e) { ORIGIN = ""; }
  if (!ORIGIN || ORIGIN === "null") { alert("The helper must be hosted on an https:// address (file:// pages cannot talk to Lichess)."); return; }

  var panel = null, frame = null, pop = null, hidden = false, notice = null, connected = false, linkTimer = null;
  var START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
  var RANKS = [["#7fc46a", "#2d5a1e", 1], ["#ffd84a", "#8a6d00", 0.8], ["#ff5c5c", "#8f1f1f", 0.65]];
  var boardEl = null, svg = null, polys = null;
  var candidate = null, analyzed = null, prevGrid = null, lost = {}, current = null, timer = null;

  function target() { return frame ? frame.contentWindow : pop; }

  function hideNotice() { if (notice && notice.parentNode) notice.parentNode.removeChild(notice); notice = null; }
  function currentFen() { var m = current && current.msg; return m ? m.placement + " " + m.turn + " " + m.castling + " " + m.ep + " 0 1" : null; }
  function openSnapshot() {
    var f = currentFen();
    if (!f) { alert("No readable position on the board yet."); return; }
    W.open(HELPER + "#fen=" + encodeURIComponent(f), "_blank", "width=390,height=760");
  }
  function showNotice(text, withSnapshot) {
    hideNotice();
    notice = document.createElement("div");
    notice.style.cssText = "position:fixed;left:16px;bottom:16px;max-width:420px;z-index:2147483647;padding:12px 14px;background:#2a0d12;color:#ffe3c8;border:1px solid #dd5b43;border-radius:10px;font:13px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.55);";
    var p = document.createElement("div"); p.textContent = text; notice.appendChild(p);
    var row = document.createElement("div"); row.style.cssText = "margin-top:8px;display:flex;gap:8px;";
    function btn(label, fn) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = label;
      b.style.cssText = "padding:5px 10px;border:1px solid #ec6860;border-radius:7px;background:#9b1227;color:#fff7ed;font:inherit;cursor:pointer;";
      b.addEventListener("click", fn); row.appendChild(b);
    }
    if (withSnapshot) btn("Analyze current position (snapshot)", openSnapshot);
    btn("Dismiss", hideNotice);
    notice.appendChild(row); document.documentElement.appendChild(notice);
  }

  function openPopup() {
    pop = W.open(HELPER, "sfxhelper", "width=390,height=760");
    if (!pop) { showNotice("The browser blocked the helper pop-up. Allow pop-ups for lichess.org, then click the bookmark again.", false); return false; }
    clearTimeout(linkTimer);
    linkTimer = setTimeout(function () {
      if (!connected) showNotice("The helper window opened but is not linked to this page. Lichess isolates its pages (cross-origin policy), and some browsers then cut the link to pop-up windows. You can still analyze the position that is on the board right now:", true);
    }, 4000);
    return true;
  }
  function buildPanel() {
    panel = document.createElement("div");
    panel.style.cssText = "position:fixed;top:16px;right:16px;width:390px;height:690px;z-index:2147483647;background:#262421;border:1px solid #4d4944;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.55);overflow:hidden;";
    var bar = document.createElement("div");
    bar.textContent = "Ch3ckmatr · Lichess analysis · Ctrl+E hide";
    bar.style.cssText = "height:28px;line-height:28px;padding:0 10px;background:#1f1d1b;color:#c8b7ae;font:12px -apple-system,Segoe UI,Roboto,Arial,sans-serif;cursor:move;user-select:none;touch-action:none;";
    frame = document.createElement("iframe");
    frame.src = HELPER;
    frame.style.cssText = "display:block;border:0;width:100%;height:662px;background:#262421;";
    panel.appendChild(bar); panel.appendChild(frame); document.documentElement.appendChild(panel);
    var drag = null;
    bar.addEventListener("pointerdown", function (e) { var r = panel.getBoundingClientRect(); drag = { x: e.clientX - r.left, y: e.clientY - r.top }; bar.setPointerCapture(e.pointerId); });
    bar.addEventListener("pointermove", function (e) { if (!drag) return; var x = Math.max(0, Math.min(W.innerWidth - 60, e.clientX - drag.x)), y = Math.max(0, Math.min(W.innerHeight - 30, e.clientY - drag.y)); panel.style.left = x + "px"; panel.style.top = y + "px"; panel.style.right = "auto"; });
    bar.addEventListener("pointerup", function () { drag = null; });
  }
  function fallbackToPopup() {
    if (!frame) return;
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = frame = null;
    openPopup();
  }
  function onCsp(e) { if (frame && String(e.blockedURI || "").indexOf(ORIGIN) === 0) fallbackToPopup(); }
  document.addEventListener("securitypolicyviolation", onCsp);
  buildPanel();
  linkTimer = setTimeout(function () { if (!connected && frame) fallbackToPopup(); }, 2500);

  function applyHidden() { if (panel) panel.style.display = hidden ? "none" : "block"; if (svg) svg.style.display = hidden ? "none" : ""; }
  function toggleHidden() { hidden = !hidden; applyHidden(); }
  function onKey(e) { if (e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && (e.key === "e" || e.key === "E")) { e.preventDefault(); e.stopPropagation(); toggleHidden(); } }
  W.addEventListener("keydown", onKey, true);

  function idx(f, r) { return r * 8 + f; }
  function sqName(i) { return "abcdefgh"[i % 8] + ((i >> 3) + 1); }
  function sqIndex(n) { return idx(n.charCodeAt(0) - 97, n.charCodeAt(1) - 49); }
  function colorOf(p) { return p === p.toUpperCase() ? "w" : "b"; }
  function emptyGrid() { return Array(64).fill(""); }
  function placement(g) { var rows = []; for (var r = 7; r >= 0; r--) { var row = "", e = 0; for (var f = 0; f < 8; f++) { var p = g[idx(f, r)]; if (!p) { e++; continue; } if (e) { row += e; e = 0; } row += p; } if (e) row += e; rows.push(row); } return rows.join("/"); }
  function validKings(g) { var w = 0, b = 0; for (var i = 0; i < 64; i++) { if (g[i] === "K") w++; else if (g[i] === "k") b++; } return w === 1 && b === 1; }
  function diff(a, b) { var o = []; for (var i = 0; i < 64; i++) if (a[i] !== b[i]) o.push(i); return o; }
  function moverFromDiff(prev, cur) { var ch = diff(prev, cur); if (!ch.length || ch.length > 4) return null; var c = null; for (var i = 0; i < ch.length; i++) { var p = cur[ch[i]]; if (!p) continue; var k = colorOf(p); if (c && c !== k) return null; c = k; } return c; }

  function transformXY(el) {
    var t = getComputedStyle(el).transform, m, p;
    if (t && t !== "none") {
      m = t.match(/^matrix\((.+)\)$/); if (m) { p = m[1].split(",").map(Number); return { x: p[4] || 0, y: p[5] || 0 }; }
      m = t.match(/^matrix3d\((.+)\)$/); if (m) { p = m[1].split(",").map(Number); return { x: p[12] || 0, y: p[13] || 0 }; }
    }
    m = /translate(?:3d)?\(\s*(-?[\d.]+)(?:px)?\s*(?:,\s*(-?[\d.]+)(?:px)?)?/.exec(el.style.transform || el.getAttribute("style") || "");
    return m ? { x: +m[1], y: +(m[2] || 0) } : { x: 0, y: 0 };
  }
  function boardSize(board) { return (board.offsetWidth || board.getBoundingClientRect().width) / 8; }
  function pieceLetter(el) {
    var c = el.classList, white = c.contains("white"), black = c.contains("black");
    var role = c.contains("king") ? "k" : c.contains("queen") ? "q" : c.contains("rook") ? "r" : c.contains("bishop") ? "b" : c.contains("knight") ? "n" : c.contains("pawn") ? "p" : null;
    if (!role || (!white && !black)) return null;
    return white ? role.toUpperCase() : role;
  }
  function displaySquare(el, board, flipped) {
    var xy = transformXY(el), size = boardSize(board);
    if (!size) return -1;
    var file = Math.round(xy.x / size), row = Math.round(xy.y / size);
    if (flipped) { file = 7 - file; row = 7 - row; }
    var rank = 7 - row;
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return -1;
    return idx(file, rank);
  }
  function pieceSquare(el, board, flipped) {
    if (typeof el.cgKey === "string" && /^[a-h][1-8]$/.test(el.cgKey)) return sqIndex(el.cgKey);
    return displaySquare(el, board, flipped);
  }
  function isFlipped(b) { var wrap = b.closest(".cg-wrap"); return !!(wrap && wrap.classList.contains("orientation-black")); }
  function findBoard() { var list = document.querySelectorAll("cg-board"), best = null, area = 0; for (var i = 0; i < list.length; i++) { var r = list[i].getBoundingClientRect(), a = r.width * r.height; if (a > area) { area = a; best = list[i]; } } return best; }
  function readBoard(b) {
    var flipped = isFlipped(b), g = emptyGrid(), pieces = b.querySelectorAll("piece"), n = 0;
    for (var i = 0; i < pieces.length; i++) {
      var el = pieces[i], c = el.classList;
      if (c.contains("anim") || c.contains("dragging") || c.contains("fading")) return { unstable: true };
      if (c.contains("ghost")) continue;
      var p = pieceLetter(el); if (!p) continue;
      var sq = pieceSquare(el, b, flipped);
      if (sq >= 0) { g[sq] = p; n++; }
    }
    if (!n || !validKings(g)) return null;
    return { grid: g, flipped: flipped };
  }
  function highlights(b) { var fl = isFlipped(b); return [].map.call(b.querySelectorAll("square.last-move"), function (h) { return displaySquare(h, b, fl); }); }
  function lastMove(g, hs) { var seen = {}, u = []; hs.forEach(function (h) { if (h >= 0 && !seen[h]) { seen[h] = 1; u.push(h); } }); if (u.length !== 2) return null; var occ = u.filter(function (s) { return g[s]; }); if (occ.length !== 1) return null; var to = occ[0], from = u[0] === to ? u[1] : u[0]; return { from: from, to: to, mover: colorOf(g[to]) }; }
  function epSquare(g, mv) { if (!mv) return "-"; var p = g[mv.to]; if ((p !== "P" && p !== "p") || mv.from % 8 !== mv.to % 8 || Math.abs((mv.to >> 3) - (mv.from >> 3)) !== 2) return "-"; return sqName((mv.to + mv.from) / 2); }
  function castling(g) { var cur = { K: g[4] === "K" && g[7] === "R", Q: g[4] === "K" && g[0] === "R", k: g[60] === "k" && g[63] === "r", q: g[60] === "k" && g[56] === "r" }, s = ""; ["K", "Q", "k", "q"].forEach(function (k) { if (!cur[k]) lost[k] = true; if (!lost[k]) s += k; }); return s || "-"; }
  function forwardStep(prev, cur, mv) {
    if (!prev || !mv || diff(prev, cur).length > 4) return false;
    var before = prev[mv.from], after = cur[mv.to];
    if (!before || cur[mv.from]) return false;
    return before === after || (before.toLowerCase() === "p" && colorOf(after) === colorOf(before));
  }
  function exactMeta(place) {
    try {
      var A = (W.lichess && W.lichess.analysis) || (W.site && W.site.analysis) || null;
      var fen = A && A.node && A.node.fen;
      if (typeof fen !== "string") return null;
      var f = fen.trim().split(/\s+/);
      if (f.length < 2 || f[0] !== place || !/^[wb]$/.test(f[1])) return null;
      var c = f[2] || "-", ep = f[3] || "-";
      if (!/^(K?Q?k?q?|-)$/.test(c) || !/^([a-h][36]|-)$/.test(ep)) return null;
      return { turn: f[1], castling: c || "-", ep: ep };
    } catch (e) { return null; }
  }

  function center(i, flipped) { var f = i % 8, r = i >> 3; return [(flipped ? 7 - f : f) * 100 + 50, (flipped ? r : 7 - r) * 100 + 50]; }
  function arrow(x1, y1, x2, y2, k) { var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy); if (len < 1) return ""; var ux = dx / len, uy = dy / len, px = -uy, py = ux, w = 11 * k, hw = 30 * k, hl = 40, t = 8, sx = x1 + ux * t, sy = y1 + uy * t, bx = x2 - ux * hl, by = y2 - uy * hl; function p(x, y) { return x.toFixed(1) + "," + y.toFixed(1); } return [p(sx + px * w, sy + py * w), p(bx + px * w, by + py * w), p(bx + px * hw, by + py * hw), p(x2, y2), p(bx - px * hw, by - py * hw), p(bx - px * w, by - py * w), p(sx - px * w, sy - py * w)].join(" "); }
  function ensureOverlay() { if (!boardEl) return false; if (svg && svg.parentNode === boardEl) return true; var NS = "http://www.w3.org/2000/svg"; svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 800 800"); svg.setAttribute("style", "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:150"); polys = []; for (var i = RANKS.length - 1; i >= 0; i--) { var p = document.createElementNS(NS, "polygon"); p.setAttribute("fill", RANKS[i][0]); p.setAttribute("fill-opacity", "0.85"); p.setAttribute("stroke", RANKS[i][1]); p.setAttribute("stroke-opacity", "0.6"); p.setAttribute("stroke-width", "2"); svg.appendChild(p); polys[i] = p; } boardEl.appendChild(svg); applyHidden(); return true; }
  function drawMoves(moves) { if (!current || !ensureOverlay()) return; for (var i = 0; i < RANKS.length; i++) { var u = moves[i]; if (!u || u.length < 4 || !/^[a-h][1-8][a-h][1-8]/.test(u)) { polys[i].setAttribute("points", ""); continue; } var a = center(sqIndex(u.substr(0, 2)), current.flipped), b = center(sqIndex(u.substr(2, 2)), current.flipped); polys[i].setAttribute("points", arrow(a[0], a[1], b[0], b[1], RANKS[i][2])); } }
  function clearArrow() { if (polys) for (var i = 0; i < polys.length; i++) polys[i].setAttribute("points", ""); }

  function send(msg) { try { var t = target(); if (t) t.postMessage(msg, ORIGIN); } catch (e) {} }
  function onMessage(ev) {
    var t = target();
    if (!t || ev.source !== t || ev.origin !== ORIGIN || !ev.data) return;
    var m = ev.data;
    if (m.type === "sfx-ready") { connected = true; clearTimeout(linkTimer); hideNotice(); if (current) send(current.msg); }
    else if (m.type === "sfx-toggle") toggleHidden();
    else if (m.type === "sfx-move" && current && m.key === current.key) { if (Array.isArray(m.moves) && m.moves.length) drawMoves(m.moves.slice(0, 3).map(String)); else clearArrow(); }
  }
  W.addEventListener("message", onMessage);

  function handle(read, b) {
    var g = read.grid, place = placement(g), mv = lastMove(g, highlights(b)), mover = mv ? mv.mover : null, ep = epSquare(g, mv);
    var forward = forwardStep(prevGrid, g, mv);
    if (!mover && prevGrid && diff(prevGrid, g).length <= 4) mover = moverFromDiff(prevGrid, g);
    if (place === START || !forward) lost = {};
    var turn = mover ? (mover === "w" ? "b" : "w") : "w", cast = castling(g);
    var exact = exactMeta(place);
    if (exact) { turn = exact.turn; cast = exact.castling; ep = exact.ep; }
    var msg = { type: "sfx-position", placement: place, turn: turn, castling: cast, ep: ep, flipped: read.flipped };
    msg.key = [msg.placement, turn, cast, ep].join(" ");
    prevGrid = g; current = { key: msg.key, msg: msg, flipped: read.flipped };
    send(msg);
  }
  function tick() {
    if (pop && pop.closed && connected) { stop(); return; }
    var b = findBoard();
    if (!b) { if (boardEl) { if (svg && svg.parentNode) svg.parentNode.removeChild(svg); boardEl = svg = polys = null; prevGrid = candidate = analyzed = current = null; } return; }
    if (b !== boardEl) { boardEl = b; svg = polys = null; prevGrid = candidate = analyzed = null; lost = {}; }
    var read = readBoard(b);
    if (!read) return;
    if (read.unstable) { candidate = null; return; }
    var hs = highlights(b).sort(function (a, c) { return a - c; });
    var sig = placement(read.grid) + "|" + hs.join(",") + "|" + (read.flipped ? "1" : "0");
    if (sig !== candidate) { candidate = sig; return; }
    if (sig === analyzed) return;
    analyzed = sig; clearArrow(); handle(read, b);
  }
  function stop() {
    clearInterval(timer); clearTimeout(linkTimer);
    W.removeEventListener("message", onMessage); W.removeEventListener("keydown", onKey, true);
    document.removeEventListener("securitypolicyviolation", onCsp);
    if (svg && svg.parentNode) svg.parentNode.removeChild(svg);
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    hideNotice();
    try { if (pop) pop.close(); } catch (e) {}
    delete W.__sfxBM;
  }
  W.__sfxBM = { stop: stop };
  timer = setInterval(tick, 180);
})("__HELPER__");
