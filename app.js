/* Trial chapter: records predictions, answers, notes and step times in this browser only (localStorage).
   Nothing is sent anywhere (the page's Content-Security-Policy forbids network connections). */
(function () {
  "use strict";
  var KEY = "ai1000i-trial-v1";
  var M = JSON.parse(document.getElementById("model").textContent);
  document.documentElement.classList.add("js");
  var st = null;
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) { st = null; }
  if (!st || typeof st !== "object") st = {};
  ["pred", "mcq", "upd", "note", "t"].forEach(function (k) { if (!st[k]) st[k] = {}; });

  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage may be off */ } }
  function $(id) { return document.getElementById(id); }
  function show(el) { if (el) el.classList.add("show"); }
  function hide(el) { if (el) el.classList.add("hidden"); }
  function T(i) { if (!st.t[i]) st.t[i] = {}; return st.t[i]; }
  function now() { return Date.now(); }
  var N = M.steps;

  function startStep(i) {
    var t = T(i);
    if (!t.shown) { t.shown = now(); save(); }
    show($("step-" + i));
    $("prog").textContent = (i + 1) + " / " + N + " 本目";
  }

  function markPred(i) {
    var j = st.pred[i];
    var bs = document.querySelectorAll('[data-act="pred"][data-i="' + i + '"]');
    for (var k = 0; k < bs.length; k++) {
      bs[k].setAttribute("aria-pressed", String(+bs[k].getAttribute("data-j") === j));
      if (T(i).open) bs[k].disabled = true;
    }
    show($("predfb-" + i));
    show($("cardwrap-" + i));
    var yp = $("yourpred-" + i);
    if (yp && j != null) yp.textContent = M.pred_options[i][j];
  }

  function markMcq(i) {
    var j = st.mcq[i];
    var bs = document.querySelectorAll('[data-act="mcq"][data-i="' + i + '"]');
    var okChosen = false;
    for (var k = 0; k < bs.length; k++) {
      var jj = +bs[k].getAttribute("data-j");
      bs[k].disabled = true;
      if (bs[k].getAttribute("data-ok") === "1") bs[k].classList.add("correct");
      else if (jj === j) bs[k].classList.add("wrong");
      bs[k].setAttribute("aria-pressed", String(jj === j));
      if (jj === j) okChosen = bs[k].getAttribute("data-ok") === "1";
    }
    var v = $("verdict-" + i);
    if (v) {
      v.textContent = okChosen ? "あなたの答え：○ 正解" : "あなたの答え：× 不正解（正解は緑の枠）";
      v.className = "verdict " + (okChosen ? "ok" : "ng");
    }
    show($("mcqfb-" + i));
    show($("updwrap-" + i));
  }

  function markUpd(i) {
    var j = st.upd[i];
    var bs = document.querySelectorAll('[data-act="upd"][data-i="' + i + '"]');
    for (var k = 0; k < bs.length; k++) bs[k].setAttribute("aria-pressed", String(+bs[k].getAttribute("data-j") === j));
  }

  function openCard(i) { hide($("open-" + i)); show($("cardbody-" + i)); }
  function doneCard(i) { hide($("done-" + i)); show($("mcqwrap-" + i)); }

  function fmtMin(m) {
    if (!isFinite(m)) return "—";
    if (m < 1) return Math.round(m * 60) + "秒";
    if (m < 10) return (Math.round(m * 10) / 10) + "分";
    if (m < 120) return Math.round(m) + "分";
    return (Math.round(m / 6) / 10) + "時間";
  }
  function fmtH(h) {
    if (!isFinite(h)) return "—";
    var r = h >= 100 ? Math.round(h / 10) * 10 : Math.round(h);
    return r.toLocaleString("ja-JP") + "時間";
  }
  function fmtSpan(h, minPerDay) {
    var days = h * 60 / minPerDay;
    var months = days / 30.4;
    if (months < 1) return "約" + Math.max(1, Math.round(days)) + "日";
    if (months < 24) return "約" + Math.round(months) + "か月";
    return "約" + (Math.round(months / 12 * 10) / 10) + "年";
  }

  function compute() {
    var chars = 0, read = 0, pred = 0, mcq = 0, upd = 0, n = 0, flags = [];
    for (var i = 0; i < N; i++) {
      var t = T(i);
      if (!(t.shown && t.pred && t.open && t.done && t.mcq && t.next)) continue;
      var tr = (t.done - t.open) / 1000;
      var tp = (t.pred - t.shown) / 1000, tm = (t.mcq - t.done) / 1000, tu = (t.next - t.mcq) / 1000;
      if (tr < 5) flags.push((i + 1) + "本目のカードを5秒未満で閉じた");
      if (tp + tr + tm + tu > 20 * 60) flags.push((i + 1) + "本目に20分以上（途中で離れた可能性）");
      chars += M.card_chars[i]; read += tr; pred += tp; mcq += tm; upd += tu; n += 1;
    }
    if (n === 0 || read <= 0) return null;
    var speed = chars / (read / 60);
    if (speed > 1400) flags.push("読む速さが1,400字/分を超えた（読み飛ばした可能性）");
    if (speed < 100) flags.push("読む速さが100字/分を下回った（途中で離れた可能性）");
    var light = (pred + read + mcq + upd) / n / 60;
    var std = light + M.more_chars_mean / speed + M.src_sec / 60;
    var full1 = M.med_main_chars / speed + M.med_fig * M.fig_sec / 60 + M.med_eq * M.eq_sec / 60;
    var fullMean = M.mean_main_chars / speed + M.mean_fig * M.fig_sec / 60 + M.mean_eq * M.eq_sec / 60;
    var deep = std + fullMean;
    var mix = M.mix;
    var chapters = (mix.deep + mix.std) / 3;
    var overhead = chapters * (M.chapter_overhead_chars / speed + M.oneline_sec / 60);
    var m2 = (mix.deep * deep + mix.std * std + mix.light * light + overhead) / 60;
    var chapter = (pred + read + mcq + upd) / 60 * (N / n) + M.chapter_overhead_chars / speed + M.oneline_sec / 60;
    return { n: n, speed: speed, light: light, std: std, full1: full1, full1hi: full1 * M.s0_hard,
             full1000: 1000 * fullMean / 60, full1000hi: 1000 * fullMean * M.s0_hard / 60, m2: m2, chapter: chapter,
             parts: { pred: pred / n, read: read / n, mcq: mcq / n, upd: upd / n }, flags: flags };
  }

  function finish() {
    show($("end"));
    $("prog").textContent = "読み終えました";
    var r = compute();
    var box = $("result");
    if (!r) { box.innerHTML = "<p>時間の記録が足りないため、速さを計算できませんでした。</p>"; return; }
    var S = M.std;
    var rows = [
      ["1本・全訳（中央値の長さの論文）", fmtMin(r.full1) + "〜" + fmtMin(r.full1hi), fmtMin(S.full1) + "〜" + fmtMin(S.full1hi)],
      ["1本・カード（予想・三択・更新を含む）", fmtMin(r.light), fmtMin(S.light)],
      ["1本・カード＋詳しく＋原典を1か所", fmtMin(r.std), fmtMin(S.std)],
      ["一章（3本）", fmtMin(r.chapter), fmtMin(S.chapter)],
      ["1000本・全訳", fmtH(r.full1000) + "〜" + fmtH(r.full1000hi), fmtH(S.full1000) + "〜" + fmtH(S.full1000hi)],
      ["1000本・この方式（精読50・標準250・軽い700）", fmtH(r.m2), fmtH(S.m2)],
      ["同上を1日30分で", fmtSpan(r.m2, 30), fmtSpan(S.m2, 30)],
      ["1000本・全訳を1日30分で", fmtSpan(r.full1000, 30), fmtSpan(S.full1000, 30)]
    ];
    var h = "<p><b>あなたの読む速さ（カード" + r.n + "枚）：約" + Math.round(r.speed).toLocaleString("ja-JP") +
      "字/分</b> <span class=\"tag m\">実測</span><br><span class=\"small\">標準の仮定は " + M.std_speed +
      "字/分（易しい文章の研究平均 653字/分 × 2/3）。</span></p>";
    h += "<p class=\"small\">1本あたりの内訳：予想 " + Math.round(r.parts.pred) + "秒・読む " + Math.round(r.parts.read) +
      "秒・三択 " + Math.round(r.parts.mcq) + "秒・解説と更新 " + Math.round(r.parts.upd) + "秒 <span class=\"tag m\">実測</span></p>";
    h += "<div class=\"scroll\"><table><thead><tr><th>何を</th><th class=\"n\">あなた</th><th class=\"n\">標準の仮定</th></tr></thead><tbody>";
    rows.forEach(function (x) { h += "<tr><td>" + x[0] + "</td><td class=\"n\">" + x[1] + "</td><td class=\"n\">" + x[2] + "</td></tr>"; });
    h += "</tbody></table></div><p class=\"small\"><span class=\"tag s\">推計</span> あなたの速さと時間で計算し直した値。全訳の幅の上側は、専門的な訳文で1.45倍遅くなる場合。図表1つ45秒・原典1か所2分は仮定のまま。</p>";
    if (r.flags.length) h += "<p class=\"small\">注意：" + r.flags.join("、") + "。値がずれている可能性があります。</p>";
    box.innerHTML = h;
  }

  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-act]");
    if (!b) return;
    var act = b.getAttribute("data-act");
    var i = +b.getAttribute("data-i");
    var j = +b.getAttribute("data-j");
    if (act === "pred") {
      if (T(i).open) return;
      st.pred[i] = j; T(i).pred = now(); save(); markPred(i);
    } else if (act === "open") {
      T(i).open = now(); save(); openCard(i);
    } else if (act === "done") {
      T(i).done = now(); save(); doneCard(i);
      $("mcqwrap-" + i).scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (act === "mcq") {
      if (st.mcq[i] != null) return;
      st.mcq[i] = j; T(i).mcq = now(); save(); markMcq(i);
    } else if (act === "upd") {
      st.upd[i] = j; save(); markUpd(i);
    } else if (act === "next") {
      if (!T(i).next) { T(i).next = now(); save(); }
      hide(b);
      if (i + 1 < N) { startStep(i + 1); $("step-" + (i + 1)).scrollIntoView({ behavior: "smooth", block: "start" }); }
      else { finish(); $("end").scrollIntoView({ behavior: "smooth", block: "start" }); }
    } else if (act === "reset") {
      if (window.confirm("この端末に保存した予想・答え・メモ・時間を消して、最初からやり直しますか？")) {
        try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
        window.location.reload();
      }
    }
  });

  document.addEventListener("input", function (ev) {
    var el = ev.target;
    if (el && el.getAttribute && el.getAttribute("data-note") != null) {
      st.note[+el.getAttribute("data-note")] = el.value.slice(0, 500);
      save();
    }
  });

  // restore
  startStep(0);
  for (var i = 0; i < N; i++) {
    if (st.pred[i] != null) markPred(i);
    if (T(i).open) openCard(i);
    if (T(i).done) doneCard(i);
    if (st.mcq[i] != null) markMcq(i);
    if (st.upd[i] != null) markUpd(i);
    if (st.note[i]) { var ta = document.querySelector('[data-note="' + i + '"]'); if (ta) ta.value = st.note[i]; }
    if (T(i).next) {
      hide($("next-" + i));
      if (i + 1 < N) startStep(i + 1); else finish();
    } else break;
  }
})();
