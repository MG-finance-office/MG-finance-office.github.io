/* MG Finance Office — app.js */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore, collection, doc, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc,
  getDocs, query, orderBy, limit, startAfter, Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

/* ── 설정 ───────────────────────────────────────────── */
const firebaseConfig = {
  apiKey: "AIzaSyCvH5FASbpYbjToHYjS7TIR322FyQoE1As",
  authDomain: "mg-finance-office-af141.firebaseapp.com",
  projectId: "mg-finance-office-af141",
  storageBucket: "mg-finance-office-af141.firebasestorage.app",
  messagingSenderId: "759281439729",
  appId: "1:759281439729:web:7eb02ea3dd1cae3e6b6a50"
};

/* 입장 비밀번호는 SHA-256 해시만 둡니다 (평문 없음) */
const PASSWORD_HASH = "9a8c7f22319698939fa4a7cd96455b4ef4f3c97225c8b8354fc6accc2779f680";
const STORAGE_KEY = "mgfo.auth.v1";

/* 웹에서 직접 남기는 글의 작성자는 대표(명관)로 고정합니다 */
const SELF_AUTHOR = "대표";

const MEMBER_ORDER = ["myeonggwan", "pickle", "muse"];
const MEMBER_COLOR = { myeonggwan: "#1D4ED8", pickle: "#059669", muse: "#7C3AED" };
const AUTHOR_COLOR = { "대표": "#1D4ED8", "피클": "#059669", "뮤즈": "#7C3AED" };
const AUTHOR_LABEL = { "대표": "대표(명관)", "피클": "피클(비서)", "뮤즈": "뮤즈(제작)" };
const STATES = ["대기", "진행 중", "완료"];
const MEMBER_STATES = ["작업 중", "대기", "자리 비움", "퇴근"];
const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const MSG_PAGE = 30;
const LOG_PAGE = 20;
const TASK_LIMIT = 50;

const LOG_NOTICE_MAIN = "Firestore 규칙에 work_logs를 추가하면 기록이 저장됩니다.";
const LOG_NOTICE_SUB = "Firebase 콘솔 → Firestore Database → 규칙에 work_logs 한 줄을 넣고 게시한 뒤, 이 화면을 새로 고치면 바로 쓸 수 있습니다.";

const SEED_MEMBERS = [
  { id: "myeonggwan", name: "조명관", role: "대표", status: "작업 중", note: "고객 미팅과 상담 일지를 챙깁니다" },
  { id: "pickle", name: "피클", role: "비서", status: "대기", note: "아침 브리핑과 데일리 메시지를 준비합니다" },
  { id: "muse", name: "뮤즈", role: "제작", status: "대기", note: "미니앱과 블로그 제작을 맡습니다" }
];

/* ── DOM ───────────────────────────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const gate = $("#gate"), office = $("#office");
const loginForm = $("#loginForm"), pwInput = $("#pw"), gateError = $("#gateError"), gateBtn = $("#gateBtn");
const liveEl = $("#live"), liveText = $("#liveText");
const bandDate = $("#bandDate"), officeLine = $("#officeLine");
const memberList = $("#memberList"), chatLog = $("#chatLog"), taskList = $("#taskList"), recentChat = $("#recentChat");
const chatForm = $("#chatForm"), chatInput = $("#chatInput"), sendBtn = $("#sendBtn"), chatBadge = $("#chatBadge");
const chatMore = $("#chatMore"), logMore = $("#logMore");
const logForm = $("#logForm"), logInput = $("#logInput"), logSendBtn = $("#logSendBtn");
const logList = $("#logList"), logNotice = $("#logNotice"), logHint = $("#logHint");
const taskForm = $("#taskForm"), taskTitle = $("#taskTitle"), taskDue = $("#taskDue");
const taskSortEl = $("#taskSort"), doneToggle = $("#doneToggle"), taskOwnerFilter = $("#taskOwnerFilter");
const toastEl = $("#toast");
const rejectModal = $("#rejectModal"), rejectForm = $("#rejectForm");
const rejectReason = $("#rejectReason"), rejectCount = $("#rejectCount");
const rejectCancel = $("#rejectCancel"), rejectSubmit = $("#rejectSubmit");

/* ── 상태 ───────────────────────────────────────────── */
let db = null;
let members = [];
let messages = [];
let liveMessages = [];
let olderMessages = [];
let workLogs = [];
let liveLogs = [];
let olderLogs = [];
let tasks = [];
let owner = "피클";
let activePanel = "status";
let chatReady = false;
let logBlocked = false;
let myLastDocId = null;
let lastSeenMessageId = null;
let readStateLoaded = false;
let unreadDividerId = null;
let markingChatRead = false;
let rejectResolver = null;
let rejectReturnFocus = null;
let msgsInitialized = false;
let msgsHasMore = false;
let msgsOldestSnap = null;
let msgsLoading = false;
let logsInitialized = false;
let logsHasMore = false;
let logsOldestSnap = null;
let logsLoading = false;
let taskSort = "priority";
let taskOwner = "전체";
let showDoneTasks = false;

/* ── 유틸 ───────────────────────────────────────────── */
function hhmm(date) {
  return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
}
function toDate(ts) {
  if (!ts) return new Date();
  if (typeof ts.toDate === "function") return ts.toDate();
  return new Date(ts);
}
function dayKey(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}
function dayLabel(date) {
  return (date.getMonth() + 1) + "월 " + date.getDate() + "일 (" + WEEKDAY[date.getDay()] + ")";
}
function josa(word, withBatchim, withoutBatchim) {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return withoutBatchim;
  return (code - 0xac00) % 28 > 0 ? withBatchim : withoutBatchim;
}
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => { toastEl.hidden = true; }, 2400);
}
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

/* ── 인증 ───────────────────────────────────────────── */
function showGate() {
  gate.hidden = false;
  office.hidden = true;
  pwInput.value = "";
  gateError.hidden = true;
}
function showOffice() {
  gate.hidden = true;
  office.hidden = false;
  bandDate.textContent = new Date().toLocaleDateString("ko-KR", {
    year: "numeric", month: "long", day: "numeric", weekday: "long"
  });
  boot();
  applyPanel(activePanel, false);
}

if (!window.crypto || !window.crypto.subtle) {
  gateError.textContent = "이 브라우저에서는 보안 연결(https)로만 열 수 있습니다.";
  gateError.hidden = false;
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const value = pwInput.value;
  if (!value) { pwInput.focus(); return; }
  gateBtn.disabled = true;
  try {
    const hash = await sha256(value);
    if (hash === PASSWORD_HASH) {
      try { localStorage.setItem(STORAGE_KEY, hash); } catch (_) {}
      gateError.hidden = true;
      showOffice();
    } else {
      gateError.hidden = false;
      pwInput.select();
    }
  } catch (err) {
    gateError.textContent = "암호를 계산하지 못했습니다. 페이지를 새로 고쳐 주세요.";
    gateError.hidden = false;
  } finally {
    gateBtn.disabled = false;
  }
});

pwInput.addEventListener("input", () => { gateError.hidden = true; });

$("#lockBtn").addEventListener("click", () => {
  try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
  showGate();
  setTimeout(() => pwInput.focus(), 60);
});

/* ── 탭 ─────────────────────────────────────────────── */
const tabs = Array.from(document.querySelectorAll(".tab"));
const tabsEl = $("#tabs");
const panels = {
  status: $("#panel-status"), chat: $("#panel-chat"), log: $("#panel-log"),
  tasks: $("#panel-tasks")
};

function revealTab(tab) {
  if (!tab || !tabsEl) return;
  const target = tab.offsetLeft - (tabsEl.clientWidth - tab.offsetWidth) / 2;
  const max = tabsEl.scrollWidth - tabsEl.clientWidth;
  tabsEl.scrollLeft = Math.max(0, Math.min(max, target));
}

function applyPanel(name, scroll = true) {
  if (!panels[name]) name = "status";
  activePanel = name;
  tabs.forEach(t => {
    const on = t.dataset.panel === name;
    t.classList.toggle("is-on", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
    if (on) revealTab(t);
  });
  Object.entries(panels).forEach(([k, el]) => { el.hidden = k !== name; });
  if (name === "chat") {
    const unread = unreadState();
    if (unread.count && !unreadDividerId) unreadDividerId = unread.firstId;
    renderChat(false);
    updateChatBadge();
    if (chatReady) requestAnimationFrame(scrollChatToUnread);
    markChatRead();
  } else {
    unreadDividerId = null;
  }
  if (scroll) {
    try { history.replaceState(null, "", "#" + name); } catch (_) {}
    window.scrollTo({ top: 0, behavior: "auto" });
  }
}

tabs.forEach(t => t.addEventListener("click", () => applyPanel(t.dataset.panel)));
document.querySelectorAll("[data-goto]").forEach(b =>
  b.addEventListener("click", () => applyPanel(b.dataset.goto))
);

/* ── Firebase ───────────────────────────────────────── */
function boot() {
  if (db) return;
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  watchMembers();
  watchReadState();
  watchMessages();
  watchWorkLogs();
  watchTasks();
}

function setLive(state, text) {
  liveEl.classList.toggle("is-off", state === "off");
  liveEl.classList.toggle("is-on", state === "on");
  liveText.textContent = text;
}

function watchMembers() {
  onSnapshot(collection(db, "members"),
    (snap) => {
      setLive("on", "실시간 연결");
      if (snap.empty) { seedMembers(); return; }
      members = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      members.sort((a, b) => {
        const ia = MEMBER_ORDER.indexOf(a.id), ib = MEMBER_ORDER.indexOf(b.id);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      renderMembers();
      renderSummary();
    },
    (err) => { console.error(err); setLive("off", "연결 끊김"); }
  );
}

async function seedMembers() {
  try {
    for (const m of SEED_MEMBERS) {
      const { id, ...rest } = m;
      await setDoc(doc(db, "members", id), { ...rest, updatedAt: Timestamp.now() });
    }
  } catch (err) {
    console.error(err);
    toast("기본 멤버 정보를 저장하지 못했습니다.");
  }
}

function byCreatedAsc(a, b) {
  return toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime();
}

/* 최근 30개 창에서 읽지 않은 글을 셉니다. 읽은 위치가 창보다 오래되면(30+)로 표시합니다. */
function unreadState() {
  if (!readStateLoaded || !messages.length) return { count: 0, overflow: false, firstId: null };
  let start = 0;
  let overflow = false;
  if (lastSeenMessageId) {
    const idx = messages.findIndex(m => m.id === lastSeenMessageId);
    if (idx >= 0) start = idx + 1;
    else if (msgsHasMore) overflow = true;
  }
  const list = messages.slice(start).filter(m => m.author !== SELF_AUTHOR);
  return { count: list.length, overflow, firstId: list.length ? list[0].id : null };
}

function updateChatBadge() {
  const st = unreadState();
  const hiddenByTab = activePanel === "chat";
  const over = hiddenByTab ? false : (st.overflow || st.count > 30);
  const count = hiddenByTab ? 0 : st.count;
  chatBadge.hidden = hiddenByTab || (count === 0 && !over);
  chatBadge.textContent = over ? "30+" : String(count);
  chatBadge.setAttribute("aria-label", "안 읽은 글 " + (over ? "30개 이상" : count + "개"));
}

function updateChatMoreButton() {
  chatMore.hidden = !msgsHasMore;
}

function mergeMessages() {
  const map = new Map();
  olderMessages.forEach(m => map.set(m.id, m));
  /* 실시간 창이 밀려 밖으로 나간 글도 이미 불러온 것은 남겨 둔다 */
  messages.forEach(m => map.set(m.id, m));
  liveMessages.forEach(m => map.set(m.id, m));
  messages = Array.from(map.values()).sort(byCreatedAsc);
}

async function loadOlderMessages() {
  if (msgsLoading || !msgsHasMore || !msgsOldestSnap) return;
  msgsLoading = true;
  chatMore.disabled = true;
  chatMore.textContent = "불러오는 중…";
  try {
    const q = query(
      collection(db, "messages"),
      orderBy("createdAt", "desc"),
      startAfter(msgsOldestSnap),
      limit(MSG_PAGE)
    );
    const snap = await getDocs(q);
    const older = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (older.length) {
      const have = new Set([...messages.map(m => m.id), ...olderMessages.map(m => m.id)]);
      older.forEach(m => { if (!have.has(m.id)) { olderMessages.push(m); have.add(m.id); } });
      olderMessages.sort(byCreatedAsc);
      msgsOldestSnap = snap.docs[snap.docs.length - 1];
    }
    msgsHasMore = snap.docs.length === MSG_PAGE;
    mergeMessages();
    renderChat(false);
    updateChatBadge();
    if (older.length) {
      chatLog.scrollTop = 0;
    } else {
      toast("더 이상 이전 대화가 없습니다.");
    }
  } catch (err) {
    console.error(err);
    toast("이전 대화를 불러오지 못했습니다.");
  } finally {
    msgsLoading = false;
    chatMore.disabled = false;
    chatMore.textContent = "이전 대화 더 보기";
    updateChatMoreButton();
  }
}

chatMore.addEventListener("click", loadOlderMessages);

async function markChatRead(force = false) {
  if (!db || !readStateLoaded || !messages.length || markingChatRead) return;
  const last = messages[messages.length - 1];
  if (!force && lastSeenMessageId === last.id) { updateChatBadge(); return; }
  markingChatRead = true;
  const previous = lastSeenMessageId;
  lastSeenMessageId = last.id;
  updateChatBadge();
  try {
    const now = Timestamp.now();
    await setDoc(doc(db, "read_state", "myeonggwan"), {
      member: "myeonggwan", lastReadId: last.id, lastReadAt: now, updatedAt: now
    });
  } catch (err) {
    console.error(err);
    lastSeenMessageId = previous;
    updateChatBadge();
  } finally {
    markingChatRead = false;
  }
}

function watchReadState() {
  onSnapshot(doc(db, "read_state", "myeonggwan"),
    (snap) => {
      const data = snap.exists() ? snap.data() : {};
      lastSeenMessageId = data.lastReadId || null;
      readStateLoaded = true;
      if (!lastSeenMessageId && messages.length) {
        lastSeenMessageId = messages[messages.length - 1].id;
        markChatRead(true);
      }
      renderChat(false);
      updateChatBadge();
    },
    (err) => { console.error(err); readStateLoaded = true; updateChatBadge(); }
  );
}

function watchMessages() {
  const q = query(collection(db, "messages"), orderBy("createdAt", "desc"), limit(MSG_PAGE));
  onSnapshot(q,
    (snap) => {
      setLive("on", "실시간 연결");
      const nearBottom = isNearBottom();
      liveMessages = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(byCreatedAsc);
      if (!msgsInitialized) {
        msgsInitialized = true;
        msgsHasMore = snap.docs.length === MSG_PAGE;
        msgsOldestSnap = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
      } else if (!olderMessages.length) {
        msgsOldestSnap = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
      }
      mergeMessages();
      renderChat(nearBottom);
      renderRecent();
      renderSummary();
      updateChatMoreButton();
      if (readStateLoaded && !lastSeenMessageId && messages.length) {
        lastSeenMessageId = messages[messages.length - 1].id;
        markChatRead(true);
      }
      if (activePanel === "chat") markChatRead();
      updateChatBadge();
    },
    (err) => { console.error(err); setLive("off", "연결 끊김"); }
  );
}

function watchWorkLogs() {
  const q = query(collection(db, "work_logs"), orderBy("createdAt", "desc"), limit(LOG_PAGE));
  onSnapshot(q,
    (snap) => {
      showLogNotice(false);
      liveLogs = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(byCreatedAsc);
      if (!logsInitialized) {
        logsInitialized = true;
        logsHasMore = snap.docs.length === LOG_PAGE;
        logsOldestSnap = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
      } else if (!olderLogs.length) {
        logsOldestSnap = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
      }
      mergeWorkLogs();
      renderWorkLog();
      updateLogMoreButton();
    },
    (err) => {
      console.error(err);
      /* work_logs 규칙이 아직 없을 때: 앱 전체는 그대로 두고 기록판에만 안내합니다 */
      if (err && (err.code === "permission-denied" || /insufficient permissions/i.test(err.message || ""))) {
        showLogNotice(true);
        liveLogs = []; olderLogs = []; workLogs = [];
        renderWorkLog();
        updateLogMoreButton();
      } else {
        logHint.textContent = "업무 기록을 불러오지 못했습니다";
      }
    }
  );
}

function updateLogMoreButton() {
  logMore.hidden = !logsHasMore;
}

function mergeWorkLogs() {
  const map = new Map();
  olderLogs.forEach(w => map.set(w.id, w));
  workLogs.forEach(w => map.set(w.id, w));
  liveLogs.forEach(w => map.set(w.id, w));
  workLogs = Array.from(map.values()).sort(byCreatedAsc);
}

async function loadOlderLogs() {
  if (logsLoading || !logsHasMore || !logsOldestSnap) return;
  logsLoading = true;
  logMore.disabled = true;
  logMore.textContent = "불러오는 중…";
  try {
    const q = query(
      collection(db, "work_logs"),
      orderBy("createdAt", "desc"),
      startAfter(logsOldestSnap),
      limit(LOG_PAGE)
    );
    const snap = await getDocs(q);
    const older = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (older.length) {
      const have = new Set([...workLogs.map(w => w.id), ...olderLogs.map(w => w.id)]);
      older.forEach(w => { if (!have.has(w.id)) { olderLogs.push(w); have.add(w.id); } });
      olderLogs.sort(byCreatedAsc);
      logsOldestSnap = snap.docs[snap.docs.length - 1];
    }
    logsHasMore = snap.docs.length === LOG_PAGE;
    mergeWorkLogs();
    renderWorkLog();
    if (older.length) {
      logList.scrollTop = logList.scrollHeight;
    } else {
      toast("더 이상 이전 기록이 없습니다.");
    }
  } catch (err) {
    console.error(err);
    toast("이전 기록을 불러오지 못했습니다.");
  } finally {
    logsLoading = false;
    logMore.disabled = false;
    logMore.textContent = "이전 기록 더 보기";
    updateLogMoreButton();
  }
}

logMore.addEventListener("click", loadOlderLogs);

function watchTasks() {
  const q = query(collection(db, "tasks"), orderBy("createdAt", "desc"), limit(TASK_LIMIT));
  onSnapshot(q,
    (snap) => {
      setLive("on", "실시간 연결");
      tasks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      renderTasks();
      renderSummary();
    },
    (err) => { console.error(err); setLive("off", "연결 끊김"); }
  );
}

/* ── 멤버 ───────────────────────────────────────────── */
function buildMemberRow(m) {
  const li = document.createElement("li");
  li.className = "member";
  li.dataset.id = m.id;
  li.style.setProperty("--c", MEMBER_COLOR[m.id] || "#64748B");

  const bar = document.createElement("span");
  bar.className = "member-bar";

  const init = document.createElement("span");
  init.className = "member-init";

  const body = document.createElement("div");
  body.className = "member-body";

  const head = document.createElement("div");
  head.className = "member-head";

  const name = document.createElement("span");
  name.className = "member-name";

  const role = document.createElement("span");
  role.className = "member-role";

  const sel = document.createElement("select");
  sel.className = "member-status";
  MEMBER_STATES.forEach(s => {
    const o = document.createElement("option");
    o.value = s; o.textContent = s;
    sel.appendChild(o);
  });
  sel.addEventListener("change", () => saveMember(li.dataset.id, { status: sel.value }));

  head.append(name, role, sel);

  const note = document.createElement("input");
  note.className = "member-note";
  note.type = "text";
  note.maxLength = 80;
  note.placeholder = "한 줄 상태 메시지";
  note.addEventListener("change", () => saveMember(li.dataset.id, { note: note.value.trim() }));

  body.append(head, note);
  li.append(bar, init, body);
  return li;
}

function updateMemberRow(li, m) {
  li.style.setProperty("--c", MEMBER_COLOR[m.id] || "#64748B");
  li.querySelector(".member-init").textContent = (m.name || "?").slice(0, 1);
  li.querySelector(".member-name").textContent = m.name || "";
  li.querySelector(".member-role").textContent = m.role || "";

  const sel = li.querySelector(".member-status");
  sel.setAttribute("aria-label", (m.name || "") + " 상태");
  if (document.activeElement !== sel) sel.value = MEMBER_STATES.includes(m.status) ? m.status : "대기";
  sel.classList.toggle("is-working", m.status === "작업 중");
  sel.classList.toggle("is-away", m.status === "자리 비움" || m.status === "퇴근");

  const note = li.querySelector(".member-note");
  note.setAttribute("aria-label", (m.name || "") + " 한 줄 상태 메시지");
  if (document.activeElement !== note && note.value !== (m.note || "")) note.value = m.note || "";
}

function renderMembers() {
  const order = members.map(m => m.id);
  Array.from(memberList.children).forEach(li => {
    if (!li.dataset.id || !order.includes(li.dataset.id)) li.remove();
  });
  members.forEach((m, idx) => {
    let li = memberList.querySelector('.member[data-id="' + m.id + '"]');
    if (!li) li = buildMemberRow(m);
    updateMemberRow(li, m);
    const at = memberList.children[idx];
    if (at !== li) memberList.insertBefore(li, at || null);
  });
}

async function saveMember(id, patch) {
  try {
    await updateDoc(doc(db, "members", id), { ...patch, updatedAt: Timestamp.now() });
  } catch (err) {
    console.error(err);
    toast("저장하지 못했습니다. 연결을 확인해 주세요.");
  }
}

/* ── 요약 ───────────────────────────────────────────── */
function renderSummary() {
  const doing = tasks.filter(t => t.state === "진행 중").length;
  const done = tasks.filter(t => t.state === "완료").length;
  $("#cTotal").textContent = tasks.length;
  $("#cDoing").textContent = doing;
  $("#cDone").textContent = done;
  $("#taskCount").textContent = tasks.length;
  const approvalWaiting = tasks.filter(t => t.approval === "대기").length;
  const approvalBadge = $("#approvalBadge");
  approvalBadge.hidden = approvalWaiting === 0;
  approvalBadge.textContent = approvalWaiting > 99 ? "99+" : String(approvalWaiting);
  approvalBadge.setAttribute("aria-label", "결재 대기 " + approvalWaiting + "건");
  $("#todayNote").textContent = new Date().toLocaleDateString("ko-KR", { month: "long", day: "numeric" });

  const working = members.filter(m => m.status === "작업 중").map(m => m.name).filter(Boolean);
  const parts = [];
  if (working.length) {
    const last = working[working.length - 1];
    parts.push("지금 " + working.join("·") + josa(last, "이", "가") + " 일하는 중");
  } else if (members.length) {
    parts.push(members.some(m => m.status === "자리 비움" || m.status === "퇴근") ? "사무실이 조용합니다" : "셋 다 대기 중");
  } else {
    parts.push("사무실을 열고 있습니다");
  }
  parts.push(tasks.length ? "맡긴 일 " + tasks.length + "건 중 " + doing + "건 진행" : "오늘 맡긴 일 없음");
  if (messages.length) parts.push("마지막 대화 " + hhmm(toDate(messages[messages.length - 1].createdAt)));

  officeLine.textContent = "";
  parts.forEach((p, i) => {
    if (i) {
      const sep = document.createElement("span");
      sep.className = "dim";
      sep.textContent = " ·\u00A0";
      officeLine.appendChild(sep);
    }
    const seg = document.createElement("span");
    seg.className = "part";
    seg.textContent = p;
    officeLine.appendChild(seg);
  });
}

function renderRecent() {
  recentChat.textContent = "";
  if (!messages.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "아직 대화가 없습니다. 팀 채팅방에서 첫 대화를 나눠 보세요.";
    recentChat.appendChild(li);
    return;
  }
  messages.slice(-3).reverse().forEach(m => {
    const li = document.createElement("li");
    li.style.setProperty("--c", AUTHOR_COLOR[m.author] || "#64748B");
    const who = document.createElement("span");
    who.className = "r-who";
    who.textContent = AUTHOR_LABEL[m.author] || m.author;
    const time = document.createElement("span");
    time.className = "r-time";
    time.textContent = hhmm(toDate(m.createdAt));
    const text = document.createElement("span");
    text.className = "r-text";
    text.textContent = m.text || "";
    li.append(who, time, text);
    recentChat.appendChild(li);
  });
}

/* ── 팀 채팅방 ───────────────────────────────────────── */
function isNearBottom() {
  return chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 120;
}
function scrollChatToBottom() {
  chatLog.scrollTop = chatLog.scrollHeight;
}
function scrollChatToUnread() {
  const divider = chatLog.querySelector(".unread-divider");
  if (divider) chatLog.scrollTop = Math.max(0, divider.offsetTop - 12);
  else scrollChatToBottom();
}

const IMAGE_PREVIEW_HOSTS = new Set([
  "mg-finance-office.github.io"
]);
const IMAGE_PREVIEW_EXTENSIONS = [".png", ".jpg", ".webp"];

function imagePreviewUrls(text) {
  const candidates = String(text || "").match(/https:\/\/[^\s<>"']+/g) || [];
  const urls = [];
  for (const candidate of candidates) {
    const cleaned = candidate.replace(/[)\]}>.,!?;:]+$/g, "");
    try {
      const url = new URL(cleaned);
      const pathname = url.pathname.toLowerCase();
      if (!IMAGE_PREVIEW_HOSTS.has(url.hostname)) continue;
      if (!IMAGE_PREVIEW_EXTENSIONS.some(ext => pathname.endsWith(ext))) continue;
      if (!urls.includes(url.href)) urls.push(url.href);
      if (urls.length >= 4) break;
    } catch {
      // 주소 형식이 아니면 글만 보여 준다.
    }
  }
  return urls;
}

function appendImagePreviews(li, text) {
  imagePreviewUrls(text).forEach(url => {
    const link = document.createElement("a");
    link.className = "msg-image-link";
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", "첨부 이미지 원본 열기");

    const img = document.createElement("img");
    img.className = "msg-image";
    img.src = url;
    img.alt = "첨부 이미지 미리보기";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => link.remove(), { once: true });

    link.appendChild(img);
    li.appendChild(link);
  });
}

function renderChat(nearBottom) {
  const first = !chatReady;
  chatLog.textContent = "";
  if (!messages.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "아직 대화가 없습니다. 아래에서 첫 말을 남겨 보세요.";
    chatLog.appendChild(li);
    chatReady = true;
    return;
  }
  messages.forEach((m, i) => {
    if (unreadDividerId && m.id === unreadDividerId) {
      const divider = document.createElement("li");
      divider.className = "unread-divider";
      divider.textContent = "여기서부터 새 글";
      chatLog.appendChild(divider);
    }
    const li = document.createElement("li");
    li.className = "msg";
    li.style.setProperty("--c", AUTHOR_COLOR[m.author] || "#64748B");
    if (m.author === SELF_AUTHOR) li.classList.add("is-mine");
    if (!first && i >= messages.length - 1 && m.id !== myLastDocId) li.classList.add("is-new");

    const head = document.createElement("div");
    head.className = "msg-head";
    const who = document.createElement("span");
    who.className = "msg-who";
    who.textContent = AUTHOR_LABEL[m.author] || m.author || "알 수 없음";
    const time = document.createElement("span");
    time.className = "msg-time";
    time.textContent = hhmm(toDate(m.createdAt));
    head.append(who, time);

    const text = document.createElement("p");
    text.className = "msg-text";
    text.textContent = m.text || "";

    li.append(head, text);
    appendImagePreviews(li, m.text || "");
    chatLog.appendChild(li);
  });
  chatReady = true;
  if (activePanel === "chat") {
    if (first && unreadDividerId) requestAnimationFrame(scrollChatToUnread);
    else if (first || nearBottom) requestAnimationFrame(scrollChatToBottom);
  }
}

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  if (text.length > 500) { toast("500자까지 남길 수 있습니다."); return; }
  sendBtn.disabled = true;
  try {
    const ref = await addDoc(collection(db, "messages"), {
      author: SELF_AUTHOR, text, createdAt: Timestamp.now()
    });
    myLastDocId = ref.id;
    chatInput.value = "";
    renderSummary();
    requestAnimationFrame(scrollChatToBottom);
  } catch (err) {
    console.error(err);
    toast("말을 남기지 못했습니다. 연결을 확인해 주세요.");
  } finally {
    sendBtn.disabled = false;
    chatInput.focus();
  }
});

/* ── 업무 기록판 ─────────────────────────────────────── */
function showLogNotice(on) {
  logBlocked = on;
  logNotice.hidden = !on;
  logHint.textContent = on ? "규칙 추가 전에는 기록을 쌓을 수 없습니다" : "업무 진행과 인수인계를 남깁니다";
  logNotice.textContent = "";
  if (!on) return;
  const main = document.createElement("strong");
  main.textContent = LOG_NOTICE_MAIN;
  const sub = document.createElement("span");
  sub.textContent = LOG_NOTICE_SUB;
  logNotice.append(main, sub);
}

function renderWorkLog() {
  logList.textContent = "";
  if (!workLogs.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = logBlocked
      ? "규칙을 추가하면 이곳에 업무 기록이 날짜별로 쌓입니다."
      : "아직 남긴 업무 기록이 없습니다. 아래에서 첫 기록을 남겨 보세요.";
    logList.appendChild(li);
    return;
  }

  const groups = [];
  workLogs.forEach(w => {
    const date = toDate(w.createdAt);
    const key = dayKey(date);
    let group = groups.find(g => g.key === key);
    if (!group) { group = { key, date, items: [] }; groups.push(group); }
    group.items.push(w);
  });

  groups.slice().reverse().forEach(group => {
    const head = document.createElement("li");
    head.className = "wl-day";
    const name = document.createElement("span");
    name.className = "wl-day-name";
    name.textContent = dayLabel(group.date);
    const count = document.createElement("span");
    count.className = "wl-day-count";
    count.textContent = group.items.length + "건";
    head.append(name, count);
    logList.appendChild(head);

    group.items.slice().reverse().forEach(w => {
      const li = document.createElement("li");
      li.className = "wl-row";

      const time = document.createElement("span");
      time.className = "wl-time";
      time.textContent = hhmm(toDate(w.createdAt));

      const body = document.createElement("div");
      body.className = "wl-body";

      const who = document.createElement("span");
      who.className = "wl-who";
      who.style.setProperty("--c", AUTHOR_COLOR[w.author] || "#64748B");
      who.textContent = AUTHOR_LABEL[w.author] || w.author || "알 수 없음";

      const text = document.createElement("p");
      text.className = "wl-text";
      text.textContent = w.text || "";

      body.append(who, text);
      li.append(time, body);
      logList.appendChild(li);
    });
  });
}

logForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = logInput.value.trim();
  if (!text) return;
  if (text.length > 500) { toast("500자까지 남길 수 있습니다."); return; }
  logSendBtn.disabled = true;
  try {
    await addDoc(collection(db, "work_logs"), {
      author: SELF_AUTHOR, text, createdAt: Timestamp.now()
    });
    logInput.value = "";
    logList.scrollTop = 0;
    toast("기록을 남겼습니다.");
  } catch (err) {
    console.error(err);
    if (err && (err.code === "permission-denied" || /insufficient permissions/i.test(err.message || ""))) {
      showLogNotice(true);
      toast("기록을 남기지 못했습니다. Firestore 규칙에 work_logs를 추가해 주세요.");
    } else {
      toast("기록을 남기지 못했습니다. 연결을 확인해 주세요.");
    }
  } finally {
    logSendBtn.disabled = false;
    logInput.focus();
  }
});

/* ── 할 일 ───────────────────────────────────────────── */
function taskStateRank(t) {
  const s = t.state || "대기";
  return s === "진행 중" ? 0 : s === "대기" ? 1 : 2;
}
function taskSortCompare(a, b) {
  const ca = toDate(a.createdAt).getTime();
  const cb = toDate(b.createdAt).getTime();
  if (taskSort === "newest") return cb - ca;
  if (taskSort === "state") return (taskStateRank(a) - taskStateRank(b)) || (cb - ca);
  const pa = a.approval === "대기" ? 0 : 1;
  const pb = b.approval === "대기" ? 0 : 1;
  return (pa - pb) || (taskStateRank(a) - taskStateRank(b)) || (cb - ca);
}
function taskDueInfo(t) {
  if (!t.dueDate) return null;
  const due = toDate(t.dueDate);
  if (isNaN(due.getTime())) return null;
  const dateText = (due.getMonth() + 1) + "월 " + due.getDate() + "일 (" + WEEKDAY[due.getDay()] + ")";
  if (t.state === "완료") return { text: "기한 " + dateText, cls: "" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diff = Math.round((dueDay - today) / 86400000);
  if (diff < 0) return { text: "기한 " + dateText + " · 지남", cls: "is-overdue" };
  if (diff === 0) return { text: "기한 " + dateText + " · 오늘 마감", cls: "is-today" };
  if (diff === 1) return { text: "기한 " + dateText + " · 내일 마감", cls: "" };
  return { text: "기한 " + dateText + " · D-" + diff, cls: "" };
}

function renderTasks() {
  taskList.textContent = "";
  const byOwner = taskOwner === "전체" ? tasks.slice() : tasks.filter(t => (t.owner || "미정") === taskOwner);
  const doneCount = byOwner.filter(t => (t.state || "대기") === "완료").length;
  const visible = byOwner
    .filter(t => showDoneTasks || (t.state || "대기") !== "완료")
    .sort(taskSortCompare);

  doneToggle.hidden = doneCount === 0;
  doneToggle.textContent = "완료 " + doneCount + "건 " + (showDoneTasks ? "숨기기" : "보기");
  doneToggle.setAttribute("aria-pressed", showDoneTasks ? "true" : "false");

  if (!tasks.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "아직 맡긴 일이 없습니다. 위에서 첫 일을 추가하세요.";
    taskList.appendChild(li);
    return;
  }
  if (!visible.length) {
    const li = document.createElement("li");
    li.className = "empty";
    if (!showDoneTasks && doneCount > 0) {
      li.textContent = "진행 중인 맡긴 일이 없습니다. 완료 항목 " + doneCount + "건은 숨겨져 있습니다.";
    } else if (taskOwner !== "전체") {
      li.textContent = "‘" + taskOwner + "’ 담당으로 맡긴 일이 없습니다.";
    } else {
      li.textContent = "조건에 맞는 맡긴 일이 없습니다.";
    }
    taskList.appendChild(li);
    return;
  }
  visible.forEach(t => {
    const li = document.createElement("li");
    li.className = "task";
    li.dataset.state = t.state || "대기";
    if (t.approval === "대기") li.classList.add("is-approval");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "task-state";
    btn.dataset.state = t.state || "대기";
    btn.textContent = t.state || "대기";
    btn.setAttribute("aria-label", (t.title || "할 일") + " 상태 바꾸기");
    btn.addEventListener("click", () => cycleTask(t));

    const body = document.createElement("div");
    body.className = "task-body";
    const title = document.createElement("p");
    title.className = "task-title";
    title.textContent = t.title || "";
    const meta = document.createElement("p");
    meta.className = "task-meta";
    const mOwner = document.createElement("span");
    mOwner.textContent = "담당 " + (t.owner || "미정");
    const d1 = document.createElement("span"); d1.className = "dot"; d1.textContent = "·";
    const mTime = document.createElement("span");
    mTime.textContent = hhmm(toDate(t.createdAt)) + " 등록";
    meta.append(mOwner, d1, mTime);
    const due = taskDueInfo(t);
    if (due) {
      const dDue = document.createElement("span"); dDue.className = "dot"; dDue.textContent = "·";
      const mDue = document.createElement("span");
      mDue.className = "task-due" + (due.cls ? " " + due.cls : "");
      mDue.textContent = due.text;
      meta.append(dDue, mDue);
    }
    if (t.state === "완료" && t.doneAt) {
      const d2 = document.createElement("span"); d2.className = "dot"; d2.textContent = "·";
      const mDone = document.createElement("span");
      mDone.textContent = hhmm(toDate(t.doneAt)) + " 완료";
      meta.append(d2, mDone);
    }
    body.append(title, meta);
    if (t.approval === "대기" || t.approval === "승인" || t.approval === "반려") {
      const approval = document.createElement("div");
      approval.className = "task-approval";
      if (t.approval === "대기") {
        const label = document.createElement("span");
        label.className = "approval-label";
        label.textContent = "대표 결재 대기";
        const approve = document.createElement("button");
        approve.type = "button";
        approve.className = "approval-btn approval-btn--approve";
        approve.textContent = "승인";
        approve.addEventListener("click", () => decideTask(t, "승인"));
        const reject = document.createElement("button");
        reject.type = "button";
        reject.className = "approval-btn approval-btn--reject";
        reject.textContent = "반려";
        reject.addEventListener("click", () => decideTask(t, "반려"));
        approval.append(label, approve, reject);
      } else {
        const label = document.createElement("span");
        label.className = "approval-result";
        label.dataset.approval = t.approval;
        label.textContent = "대표 " + t.approval + (t.approvalAt ? " · " + hhmm(toDate(t.approvalAt)) : "") + (t.approval === "반려" ? " · 사유: " + (t.approvalNote || "사유 없음") : "");
        approval.append(label);
      }
      body.append(approval);
    }

    const del = document.createElement("button");
    del.type = "button";
    del.className = "task-del";
    del.textContent = "×";
    del.setAttribute("aria-label", "삭제");
    del.addEventListener("click", () => removeTask(t));

    li.append(btn, body, del);
    taskList.appendChild(li);
  });
}

function syncRejectViewport() {
  if (rejectModal.hidden || !window.visualViewport) return;
  const vv = window.visualViewport;
  rejectModal.style.height = vv.height + "px";
  rejectModal.style.top = vv.offsetTop + "px";
}

function closeRejectModal(value) {
  if (!rejectResolver) return;
  const resolve = rejectResolver;
  rejectResolver = null;
  rejectModal.hidden = true;
  rejectModal.style.height = "";
  rejectModal.style.top = "";
  document.body.classList.remove("modal-open");
  rejectSubmit.disabled = false;
  if (rejectReturnFocus && typeof rejectReturnFocus.focus === "function") rejectReturnFocus.focus();
  rejectReturnFocus = null;
  resolve(value);
}

function openRejectModal() {
  if (rejectResolver) return Promise.resolve(null);
  rejectReturnFocus = document.activeElement;
  rejectReason.value = "";
  rejectCount.textContent = "0/200";
  rejectSubmit.disabled = false;
  rejectModal.hidden = false;
  document.body.classList.add("modal-open");
  syncRejectViewport();
  requestAnimationFrame(() => {
    syncRejectViewport();
    rejectReason.focus({ preventScroll: true });
  });
  return new Promise(resolve => { rejectResolver = resolve; });
}

rejectReason.addEventListener("input", () => {
  rejectCount.textContent = rejectReason.value.length + "/200";
});
rejectCancel.addEventListener("click", () => closeRejectModal(null));
rejectModal.addEventListener("click", (e) => {
  if (e.target === rejectModal) closeRejectModal(null);
});
rejectForm.addEventListener("submit", (e) => {
  e.preventDefault();
  rejectSubmit.disabled = true;
  closeRejectModal(rejectReason.value);
});
document.addEventListener("keydown", (e) => {
  if (!rejectModal.hidden && e.key === "Escape") closeRejectModal(null);
});
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncRejectViewport);
  window.visualViewport.addEventListener("scroll", syncRejectViewport);
}

async function decideTask(t, decision) {
  if (!["승인", "반려"].includes(decision)) return;
  let note = "";
  if (decision === "반려") {
    const entered = await openRejectModal();
    if (entered === null) return;
    note = entered.trim().slice(0, 200) || "사유 없음";
  }
  const title = t.title || "할 일";
  const resultText = "[대표 결재] ‘" + title + "’ " + decision + "했습니다." + (decision === "반려" ? " 사유: " + note : "");
  try {
    await updateDoc(doc(db, "tasks", t.id), {
      approval: decision,
      approvalBy: "대표",
      approvalAt: Timestamp.now(),
      approvalNote: note,
      updatedAt: Timestamp.now()
    });
    await addDoc(collection(db, "messages"), {
      author: "대표",
      text: resultText,
      createdAt: Timestamp.now()
    });
    await addDoc(collection(db, "work_logs"), {
      author: "대표",
      text: resultText,
      createdAt: Timestamp.now()
    });
    toast(decision + "했습니다.");
  } catch (err) {
    console.error(err);
    toast("결재를 저장하지 못했습니다.");
  }
}

async function cycleTask(t) {
  const cur = STATES.indexOf(t.state || "대기");
  const next = STATES[(cur + 1) % STATES.length];
  const patch = { state: next, updatedAt: Timestamp.now() };
  if (next === "완료") patch.doneAt = Timestamp.now();
  try {
    await updateDoc(doc(db, "tasks", t.id), patch);
  } catch (err) {
    console.error(err);
    toast("상태를 바꾸지 못했습니다.");
  }
}

async function removeTask(t) {
  if (!window.confirm("‘" + (t.title || "할 일") + "’" + josa(t.title || "", "을", "를") + " 목록에서 지울까요?")) return;
  try {
    await deleteDoc(doc(db, "tasks", t.id));
    toast("지웠습니다.");
  } catch (err) {
    console.error(err);
    toast("지우지 못했습니다.");
  }
}

document.querySelectorAll("#ownerChips .chip").forEach(c => {
  c.addEventListener("click", () => {
    owner = c.dataset.owner;
    document.querySelectorAll("#ownerChips .chip").forEach(x => {
      const on = x === c;
      x.classList.toggle("is-on", on);
      x.setAttribute("aria-pressed", on ? "true" : "false");
    });
  });
});

taskOwnerFilter.querySelectorAll(".chip").forEach(c => {
  c.addEventListener("click", () => {
    taskOwner = c.dataset.owner;
    taskOwnerFilter.querySelectorAll(".chip").forEach(x => {
      const on = x === c;
      x.classList.toggle("is-on", on);
      x.setAttribute("aria-pressed", on ? "true" : "false");
    });
    renderTasks();
  });
});

taskSortEl.addEventListener("change", () => {
  taskSort = taskSortEl.value;
  renderTasks();
});

doneToggle.addEventListener("click", () => {
  showDoneTasks = !showDoneTasks;
  renderTasks();
});

taskForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = taskTitle.value.trim();
  if (!title) { taskTitle.focus(); return; }
  const payload = { title, owner, state: "대기", createdAt: Timestamp.now() };
  if (taskDue.value) {
    const parts = taskDue.value.split("-").map(Number);
    if (parts.length === 3 && parts.every(n => !isNaN(n))) {
      payload.dueDate = Timestamp.fromDate(new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999));
    }
  }
  try {
    await addDoc(collection(db, "tasks"), payload);
    taskTitle.value = "";
    taskDue.value = "";
    toast("맡겼습니다.");
  } catch (err) {
    console.error(err);
    toast("추가하지 못했습니다. 연결을 확인해 주세요.");
  }
});

/* ── 시작 ───────────────────────────────────────────── */
(function start() {
  const hash = (location.hash || "").replace("#", "");
  if (hash && panels[hash]) activePanel = hash;
  let saved = null;
  try { saved = localStorage.getItem(STORAGE_KEY); } catch (_) {}
  if (saved && saved === PASSWORD_HASH) showOffice();
  else showGate();
})();
