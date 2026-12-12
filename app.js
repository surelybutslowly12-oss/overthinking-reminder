"use strict";

/* Overthinking reminder — standalone PWA.
   All data lives in this browser's localStorage. Nothing is sent anywhere. */

var STORAGE_KEY = "overthinking-reminder-v1";

var state = loadState();
var round = null;        // { ids: [...], index: number } current draw round
var currentId = null;    // reminder currently shown
var setupMinutes = 5;
var newLineMode = "order";
var timer = null;        // active timer object or null
var lastTask = "";

function defaultState() {
  return { reminders: [], smallText: "", pomodoro: { date: "", count: 0 } };
}

function loadState() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    var parsed = JSON.parse(raw);
    var s = defaultState();
    if (Array.isArray(parsed.reminders)) {
      s.reminders = parsed.reminders
        .filter(function (r) { return r && typeof r.text === "string" && r.text.trim(); })
        .map(function (r) {
          return {
            id: typeof r.id === "string" && r.id ? r.id : makeId(),
            text: r.text,
            mode: r.mode === "shuffle" ? "shuffle" : "order"
          };
        });
    }
    if (typeof parsed.smallText === "string") s.smallText = parsed.smallText;
    if (parsed.pomodoro && typeof parsed.pomodoro.count === "number") {
      s.pomodoro = { date: String(parsed.pomodoro.date || ""), count: parsed.pomodoro.count };
    }
    return s;
  } catch (e) {
    return defaultState();
  }
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function $(id) { return document.getElementById(id); }

function showScreen(name) {
  ["home", "reminder", "setup", "timer", "done", "manage"].forEach(function (n) {
    $("screen-" + n).hidden = n !== name;
  });
}

/* ---------- Draw logic ----------
   A round walks the list by position. "order" lines keep their spot;
   "shuffle" lines permute only among the shuffle positions.
   Each new round reshuffles, avoiding opening with the previous
   round's last line when that is avoidable. */

function buildRound(previousLastId) {
  var items = state.reminders.slice();
  var shufflePositions = [];
  var shuffleItems = [];
  items.forEach(function (r, i) {
    if (r.mode === "shuffle") { shufflePositions.push(i); shuffleItems.push(r); }
  });
  // Fisher-Yates
  for (var i = shuffleItems.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = shuffleItems[i]; shuffleItems[i] = shuffleItems[j]; shuffleItems[j] = tmp;
  }
  shufflePositions.forEach(function (pos, k) { items[pos] = shuffleItems[k]; });

  if (previousLastId && items.length > 1 && items[0].id === previousLastId) {
    // First line repeats last round's last line: swap it with another
    // shuffle position. (Only possible when position 0 is a shuffle slot.)
    for (var k = 1; k < shufflePositions.length; k++) {
      var pos = shufflePositions[k];
      if (items[pos].id !== previousLastId) {
        var t = items[0]; items[0] = items[pos]; items[pos] = t;
        break;
      }
    }
  }
  return { ids: items.map(function (r) { return r.id; }), index: 0 };
}

function reminderById(id) {
  for (var i = 0; i < state.reminders.length; i++) {
    if (state.reminders[i].id === id) return state.reminders[i];
  }
  return null;
}

function drawNext() {
  if (!state.reminders.length) return null;
  if (!round || round.index >= round.ids.length) {
    var prevLast = round && round.ids.length ? round.ids[round.ids.length - 1] : null;
    round = buildRound(prevLast);
  }
  currentId = round.ids[round.index];
  round.index += 1;
  return reminderById(currentId);
}

function invalidateRound() { round = null; currentId = null; }

function showReminder(r) {
  if (!r) { openManage(); return; }
  $("reminder-text").textContent = r.text;
  $("reminder-counter").textContent = round.index + " / " + round.ids.length;
  showScreen("reminder");
}

/* ---------- Home ---------- */

function renderHome() {
  var el = $("home-small-text");
  if (state.smallText.trim()) {
    el.textContent = state.smallText;
    el.hidden = false;
  } else {
    el.hidden = true;
  }
}

$("home-start").addEventListener("click", function () {
  if (!state.reminders.length) { openManage(); return; }
  showReminder(drawNext());
});
$("home-manage").addEventListener("click", openManage);

document.querySelectorAll("[data-go]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    var target = btn.getAttribute("data-go");
    if (target === "home") { renderHome(); showScreen("home"); }
    else if (target === "reminder") {
      var r = reminderById(currentId);
      if (r) showScreen("reminder"); else { renderHome(); showScreen("home"); }
    }
  });
});

/* ---------- Reminder ---------- */

$("reminder-more").addEventListener("click", function () {
  showReminder(drawNext());
});

$("reminder-do").addEventListener("click", function () {
  var r = reminderById(currentId);
  openSetup(r ? r.text : "");
});

/* ---------- Timer ---------- */

function openSetup(task) {
  lastTask = task;
  $("task-input").value = task;
  showScreen("setup");
}

document.querySelectorAll(".tile").forEach(function (tile) {
  tile.addEventListener("click", function () {
    setupMinutes = parseInt(tile.getAttribute("data-minutes"), 10);
    document.querySelectorAll(".tile").forEach(function (t) {
      t.setAttribute("aria-checked", t === tile ? "true" : "false");
    });
  });
});

$("setup-start").addEventListener("click", function () {
  lastTask = $("task-input").value.trim() || lastTask;
  startTimer("focus", setupMinutes, lastTask);
});

function formatClock(ms) {
  var totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  var m = Math.floor(totalSeconds / 60);
  var s = totalSeconds % 60;
  return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
}

function startTimer(kind, minutes, task) {
  stopTimer();
  var durationMs = minutes * 60 * 1000;
  timer = {
    kind: kind,
    task: task,
    durationMs: durationMs,
    remainingMs: durationMs,
    endAt: Date.now() + durationMs,
    paused: false,
    intervalId: null
  };
  $("timer-kind").textContent = kind === "break" ? "Break" : "Focus";
  $("timer-total").textContent = minutes + " min";
  $("timer-task").textContent = task;
  $("timer-pause").textContent = "Pause";
  renderTimer();
  showScreen("timer");
  timer.intervalId = setInterval(tickTimer, 200);
}

function renderTimer() {
  if (!timer) return;
  $("timer-clock").textContent = formatClock(timer.remainingMs);
  var elapsed = timer.durationMs - timer.remainingMs;
  var pct = timer.durationMs > 0 ? (elapsed / timer.durationMs) * 100 : 100;
  $("progress-fill").style.width = Math.min(100, Math.max(0, pct)) + "%";
}

function tickTimer() {
  if (!timer || timer.paused) return;
  timer.remainingMs = timer.endAt - Date.now();
  if (timer.remainingMs <= 0) {
    timer.remainingMs = 0;
    renderTimer();
    finishTimer();
    return;
  }
  renderTimer();
}

function stopTimer() {
  if (timer && timer.intervalId) clearInterval(timer.intervalId);
  timer = null;
}

$("timer-pause").addEventListener("click", function () {
  if (!timer) return;
  if (timer.paused) {
    timer.paused = false;
    timer.endAt = Date.now() + timer.remainingMs;
    $("timer-pause").textContent = "Pause";
  } else {
    timer.remainingMs = Math.max(0, timer.endAt - Date.now());
    timer.paused = true;
    $("timer-pause").textContent = "Resume";
    renderTimer();
  }
});

$("timer-end").addEventListener("click", function () {
  stopTimer();
  renderHome();
  showScreen("home");
});

function todayKey() {
  var d = new Date();
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}

function pomodorosToday() {
  return state.pomodoro.date === todayKey() ? state.pomodoro.count : 0;
}

function finishTimer() {
  var kind = timer ? timer.kind : "focus";
  stopTimer();
  beep();
  if (navigator.vibrate) { try { navigator.vibrate([120, 60, 120]); } catch (e) {} }

  if (kind === "focus") {
    var today = todayKey();
    if (state.pomodoro.date !== today) state.pomodoro = { date: today, count: 0 };
    state.pomodoro.count += 1;
    saveState();
    $("done-title").innerHTML = "Done.<br><span class=\"grey\">That counts.</span>";
    $("done-message").textContent = lastTask;
    $("done-break").hidden = false;
  } else {
    $("done-title").innerHTML = "Break over.<br><span class=\"grey\">Back to it?</span>";
    $("done-message").textContent = lastTask;
    $("done-break").hidden = true;
  }
  var n = pomodorosToday();
  $("done-count").textContent = n + (n === 1 ? " pomodoro today" : " pomodoros today");
  showScreen("done");
}

var audioCtx = null;
function beep() {
  try {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();
    [0, 0.35].forEach(function (offset) {
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      var t = audioCtx.currentTime + offset;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  } catch (e) { /* sound is optional */ }
}

$("done-break").addEventListener("click", function () {
  startTimer("break", 5, "Break");
});
$("done-again").addEventListener("click", function () {
  openSetup(lastTask);
});
$("done-home").addEventListener("click", function () {
  renderHome();
  showScreen("home");
});

/* ---------- Manage ---------- */

function openManage() {
  renderManage();
  showScreen("manage");
}

function segmentedControl(mode, onPick) {
  var wrap = document.createElement("div");
  wrap.className = "segmented";
  wrap.setAttribute("role", "radiogroup");
  ["order", "shuffle"].forEach(function (m) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "seg" + (m === mode ? " seg-active" : "");
    b.textContent = m === "order" ? "In order" : "Shuffle";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", m === mode ? "true" : "false");
    b.addEventListener("click", function () { onPick(m); });
    wrap.appendChild(b);
  });
  return wrap;
}

function renderManage() {
  var n = state.reminders.length;
  $("manage-count").textContent = n + (n === 1 ? " line" : " lines");
  $("small-text-input").value = state.smallText;
  $("empty-hint").hidden = n > 0;

  var list = $("reminder-list");
  list.innerHTML = "";
  state.reminders.forEach(function (r, i) {
    var li = document.createElement("li");
    li.className = "reminder-item";

    var top = document.createElement("div");
    top.className = "item-top";

    var num = document.createElement("span");
    num.className = "item-num";
    num.textContent = (i + 1 < 10 ? "0" : "") + (i + 1);
    top.appendChild(num);

    var text = document.createElement("p");
    text.className = "item-text";
    text.textContent = r.text;
    top.appendChild(text);

    var actions = document.createElement("div");
    actions.className = "item-actions";
    var editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", function () { startEdit(li, r); });
    var delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", function () {
      state.reminders = state.reminders.filter(function (x) { return x.id !== r.id; });
      saveState();
      invalidateRound();
      renderManage();
    });
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    top.appendChild(actions);
    li.appendChild(top);

    var bottom = document.createElement("div");
    bottom.className = "item-bottom";
    bottom.appendChild(segmentedControl(r.mode, function (m) {
      r.mode = m;
      saveState();
      invalidateRound();
      renderManage();
    }));
    li.appendChild(bottom);

    list.appendChild(li);
  });
}

function startEdit(li, r) {
  var top = li.querySelector(".item-top");
  top.innerHTML = "";
  var num = document.createElement("span");
  num.className = "item-num";
  num.textContent = "";
  top.appendChild(num);

  var wrap = document.createElement("div");
  wrap.className = "item-edit";
  var input = document.createElement("input");
  input.className = "text-input";
  input.type = "text";
  input.value = r.text;
  var save = document.createElement("button");
  save.type = "button";
  save.className = "btn btn-primary btn-sm";
  save.textContent = "Save";
  var cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "btn btn-secondary btn-sm";
  cancel.textContent = "Cancel";

  function commit() {
    var v = input.value.trim();
    if (v) { r.text = v; saveState(); }
    renderManage();
  }
  save.addEventListener("click", commit);
  cancel.addEventListener("click", renderManage);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") commit();
    if (e.key === "Escape") renderManage();
  });
  wrap.appendChild(input);
  wrap.appendChild(save);
  wrap.appendChild(cancel);
  top.appendChild(wrap);
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

/* New line form */
document.querySelectorAll("#new-line-mode .seg").forEach(function (seg) {
  seg.addEventListener("click", function () {
    newLineMode = seg.getAttribute("data-mode");
    document.querySelectorAll("#new-line-mode .seg").forEach(function (s) {
      var active = s === seg;
      s.classList.toggle("seg-active", active);
      s.setAttribute("aria-checked", active ? "true" : "false");
    });
  });
});

$("new-line-form").addEventListener("submit", function (e) {
  e.preventDefault();
  var input = $("new-line-input");
  var v = input.value.trim();
  if (!v) return;
  state.reminders.push({ id: makeId(), text: v, mode: newLineMode });
  saveState();
  invalidateRound();
  input.value = "";
  renderManage();
  input.focus();
});

/* Small text form */
$("small-text-form").addEventListener("submit", function (e) {
  e.preventDefault();
  state.smallText = $("small-text-input").value;
  saveState();
  renderHome();
  setTransferStatus("Saved.");
});

/* Export / Import */
function setTransferStatus(msg) {
  $("transfer-status").textContent = msg;
  if (msg) setTimeout(function () { $("transfer-status").textContent = ""; }, 3000);
}

function exportJSON() {
  return JSON.stringify({
    reminders: state.reminders.map(function (r) { return { text: r.text, mode: r.mode }; }),
    smallText: state.smallText
  }, null, 2);
}

$("export-toggle").addEventListener("click", function () {
  var panel = $("transfer-panel");
  panel.hidden = false;
  $("transfer-text").value = exportJSON();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText($("transfer-text").value).then(
      function () { setTransferStatus("Copied."); },
      function () { setTransferStatus("Copy the text below."); }
    );
  } else {
    setTransferStatus("Copy the text below.");
  }
});

$("import-toggle").addEventListener("click", function () {
  $("transfer-panel").hidden = false;
  $("transfer-text").value = "";
  $("transfer-text").focus();
});

$("transfer-download").addEventListener("click", function () {
  var blob = new Blob([exportJSON()], { type: "application/json" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "overthinking-reminder.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
});

$("transfer-import").addEventListener("click", function () {
  try {
    var parsed = JSON.parse($("transfer-text").value);
    if (!parsed || !Array.isArray(parsed.reminders)) throw new Error("bad format");
    var reminders = parsed.reminders
      .filter(function (r) { return r && typeof r.text === "string" && r.text.trim(); })
      .map(function (r) {
        return { id: makeId(), text: r.text, mode: r.mode === "shuffle" ? "shuffle" : "order" };
      });
    state.reminders = reminders;
    state.smallText = typeof parsed.smallText === "string" ? parsed.smallText : "";
    saveState();
    invalidateRound();
    renderManage();
    renderHome();
    setTransferStatus("Imported " + reminders.length + " lines.");
  } catch (e) {
    setTransferStatus("That JSON did not parse.");
  }
});

/* ---------- Init ---------- */

renderHome();
showScreen("home");

if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () { /* offline support is optional */ });
  });
}
