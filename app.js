/* MG Finance Office — app.js */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore, collection, doc, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc,
  getDocs, query, orderBy, limit, startAfter, Timestamp, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged,
  setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

/* ── 설정 ───────────────────────────────────────────── */
const firebaseConfig = {
  apiKey: "AIzaSyCvH5FASbpYbjToHYjS7TIR322FyQoE1As",
  authDomain: "mg-finance-office-af141.firebaseapp.com",
  projectId: "mg-finance-office-af141",
  storageBucket: "mg-finance-office-af141.firebasestorage.app",
  messagingSenderId: "759281439729",
  appId: "1:759281439729:web:7eb02ea3dd1cae3e6b6a50"
};

/* 허용 계정은 이메일 평문 대신 SHA-256 해시만 둡니다 */
const ALLOWED_EMAIL_HASH = "54a65ba36b38dfa131602df8511efa6ed0ab6ed37e7d789abb228b5d6f3392d3";

/* 웹에서 직접 남기는 글의 작성자는 대표(명관)로 고정합니다 */
const SELF_AUTHOR = "대표";

/* 웹 화면에서 상태·한 줄 설명을 바꿀 수 있는 멤버는 대표 본인만입니다.
   피코·무무 행은 읽기 전용으로 두고, 각자 자기 상태만 직접 갱신합니다. */
const SELF_MEMBER_ID = "myeonggwan";

const MEMBER_ORDER = ["myeonggwan", "pickle", "muse"];
const MEMBER_COLOR = { myeonggwan: "#1D4ED8", pickle: "#059669", muse: "#7C3AED" };
const AUTHOR_COLOR = { "대표": "#1D4ED8", "피코": "#059669", "피클": "#059669", "무무": "#7C3AED", "뮤즈": "#7C3AED" };
const AUTHOR_LABEL = { "대표": "명관", "피코": "피코", "피클": "피코", "무무": "무무", "뮤즈": "무무" };
const MEMBER_DISPLAY_NAME = { myeonggwan: "명관", pickle: "피코", muse: "무무" };
const OWNER_DISPLAY_NAME = { "대표": "명관", "피클": "피코", "뮤즈": "무무" };
/* 담당자 지정 태그(@명관·@피코·@무무) — 색은 MEMBER_COLOR와 같게 맞춥니다 */
const MENTION_CLASS = { "@명관": "mention-chip--ceo", "@피코": "mention-chip--pico", "@무무": "mention-chip--mumu" };
const MENTION_RE = /@명관|@피코|@무무/g;
/* 아바타는 GitHub Pages 정적 파일(img/)에서 불러옵니다(Firestore 읽기 0건). */
const AVATAR_BY_MEMBER = { myeonggwan: "img/ceo.png?v=38", pickle: "img/pico.png?v=38", muse: "img/mumu.svg?v=55" };
const AVATAR_BY_AUTHOR = {
  "대표": "img/ceo.png?v=38",
  "피클": "img/pico.png?v=38", "피코": "img/pico.png?v=38",
  "뮤즈": "img/mumu.svg?v=55", "무무": "img/mumu.svg?v=55"
};
const MEMBER_STATES = ["작업 중", "대기", "자리 비움"];
const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const MSG_PAGE = 30;
const LOG_PAGE = 20;
const TASK_LIMIT = 20;

const LOG_NOTICE_MAIN = "Firestore 규칙에 work_logs를 추가하면 기록이 저장됩니다.";
const LOG_NOTICE_SUB = "Firebase 콘솔 → Firestore Database → 규칙에 work_logs 한 줄을 넣고 게시한 뒤, 이 화면을 새로 고치면 바로 쓸 수 있습니다.";

const SEED_MEMBERS = [
  { id: "myeonggwan", name: "조명관", role: "대표", status: "작업 중", note: "고객 미팅과 상담 일지를 챙깁니다" },
  { id: "pickle", name: "피코", role: "비서", status: "대기", note: "아침 브리핑과 데일리 메시지를 준비합니다" },
  { id: "muse", name: "무무", role: "제작", status: "대기", note: "미니앱과 블로그 제작을 맡습니다" }
];

/* ── DOM ───────────────────────────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const gate = $("#gate"), office = $("#office");
const loginForm = $("#loginForm"), gateError = $("#gateError"), gateBtn = $("#gateBtn");
const liveEl = $("#live"), liveText = $("#liveText");
const bandDate = $("#bandDate"), officeLine = $("#officeLine");
const memberList = $("#memberList"), chatLog = $("#chatLog"), recentChat = $("#recentChat");
const approvalCard = $("#approvalCard"), approvalList = $("#approvalList"), approvalCount = $("#approvalCount");
const chatForm = $("#chatForm"), chatInput = $("#chatInput"), sendBtn = $("#sendBtn"), chatBadge = $("#chatBadge");
const chatTags = $("#chatTags");
const chatMore = $("#chatMore"), logMore = $("#logMore");
const logList = $("#logList"), logNotice = $("#logNotice"), logHint = $("#logHint");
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

/* ── 유틸 ───────────────────────────────────────────── */
function hhmm(date) {
  return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
}
function toDate(ts) {
  if (!ts) return new Date();
  if (typeof ts.toDate === "function") return ts.toDate();
  return new Date(ts);
}
/* 비었거나 잘못된 값은 null로 걸러 NaN이 비교·표시를 깨지 않게 합니다 */
function validDate(ts) {
  if (!ts) return null;
  let d = null;
  try {
    if (typeof ts.toDate === "function") d = ts.toDate();
    else if (typeof ts.getTime === "function") d = ts;
    else if (typeof ts === "string" || typeof ts === "number") d = new Date(ts);
    else if (typeof ts.seconds === "number") d = new Date(ts.seconds * 1000);
  } catch (_) { d = null; }
  return d && typeof d.getTime === "function" && Number.isFinite(d.getTime()) ? d : null;
}
function dayKey(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}
/* 달력상 며칠 차이인지(오늘 0, 어제 1) — 시각은 버리고 날짜만 비교합니다 */
function wholeDaysAgo(date) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((today - day) / 86400000);
}
function monthDay(date) {
  return String(date.getMonth() + 1).padStart(2, "0") + "/" + String(date.getDate()).padStart(2, "0");
}
function shortYear(date) {
  return String(date.getFullYear()).slice(-2);
}
/* 카톡식 날짜 구분선·업무 기록판 날짜 헤더:
   오늘 "오늘", 어제 "어제", 같은 해 이전 "12월 19일 (토)", 다른 해 "2025년 12월 31일 (수)" */
function dayLabel(date) {
  const diff = wholeDaysAgo(date);
  if (diff === 0) return "오늘";
  if (diff === 1) return "어제";
  const md = (date.getMonth() + 1) + "월 " + date.getDate() + "일 (" + WEEKDAY[date.getDay()] + ")";
  return date.getFullYear() === new Date().getFullYear() ? md : date.getFullYear() + "년 " + md;
}
/* 전체 현황 최근 대화·마지막 대화:
   오늘 "21:05", 어제 "어제 21:05", 같은 해 이전 "12/19 21:05", 다른 해 "25/12/31 21:05" */
function recentTimeLabel(date) {
  const diff = wholeDaysAgo(date);
  const hm = hhmm(date);
  if (diff === 0) return hm;
  if (diff === 1) return "어제 " + hm;
  const md = monthDay(date);
  return (date.getFullYear() === new Date().getFullYear() ? md : shortYear(date) + "/" + md) + " " + hm;
}
/* 업무 기록판 각 줄 날짜: "12/21" (해가 다르면 "25/12/21") */
function ledgerDateLabel(date) {
  const md = monthDay(date);
  return date.getFullYear() === new Date().getFullYear() ? md : shortYear(date) + "/" + md;
}
function josa(word, withBatchim, withoutBatchim) {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return withoutBatchim;
  return (code - 0xac00) % 28 > 0 ? withBatchim : withoutBatchim;
}
function avatarForAuthor(author) {
  return AVATAR_BY_AUTHOR[String(author || "")] || "";
}
function createAvatar(src, extraClass) {
  if (!src) return null;
  const img = document.createElement("img");
  img.className = "avatar" + (extraClass ? " " + extraClass : "");
  img.src = src;
  img.alt = "";
  img.decoding = "async";
  return img;
}
function renderMemberAvatar(init, src, fallback) {
  const cur = init.querySelector("img.avatar");
  if (src) {
    if (cur && cur.getAttribute("src") === src) return;
    init.textContent = "";
    const img = createAvatar(src, "avatar--member");
    img.addEventListener("error", () => { init.textContent = fallback || "?"; }, { once: true });
    init.appendChild(img);
  } else {
    init.textContent = fallback || "?";
  }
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
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
setPersistence(auth, browserLocalPersistence).catch(() => {});

function showGate(message) {
  gate.hidden = false;
  office.hidden = true;
  gateBtn.disabled = false;
  gateBtn.textContent = "Google로 로그인";
  if (message) { gateError.textContent = message; gateError.hidden = false; }
  else gateError.hidden = true;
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

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  gateBtn.disabled = true;
  gateBtn.textContent = "로그인 중…";
  gateError.hidden = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (err && err.code !== "auth/popup-closed-by-user" && err.code !== "auth/cancelled-popup-request") {
      showGate("로그인하지 못했습니다. 다시 시도해 주세요.");
    } else showGate();
  }
});

onAuthStateChanged(auth, async (user) => {
  if (!user) { showGate(); return; }
  const email = String(user.email || "").trim().toLowerCase();
  const hash = email ? await sha256(email) : "";
  if (hash !== ALLOWED_EMAIL_HASH) {
    await signOut(auth).catch(() => {});
    showGate("허용되지 않은 계정입니다.");
    return;
  }
  showOffice();
});

$("#lockBtn").addEventListener("click", async () => {
  await signOut(auth).catch(() => {});
  showGate();
});

/* ── 탭 ─────────────────────────────────────────────── */
const tabs = Array.from(document.querySelectorAll(".tab"));
const tabsEl = $("#tabs");
const panels = {
  status: $("#panel-status"), chat: $("#panel-chat"), log: $("#panel-log")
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
  if (name === "log") requestAnimationFrame(() => { logList.scrollTop = logList.scrollHeight; });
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
  db = getFirestore(firebaseApp);
  watchMembers();
  watchReadState();
  watchMessages();
  watchWorkLogs();
  watchTasks();
  startPresence();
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
      const nearBottom = logList.scrollHeight - logList.scrollTop - logList.clientHeight < 120;
      mergeWorkLogs();
      renderWorkLog();
      if (activePanel === "log" && (nearBottom || !logList.dataset.ready)) {
        requestAnimationFrame(() => { logList.scrollTop = logList.scrollHeight; });
      }
      logList.dataset.ready = "1";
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
    const prevHeight = logList.scrollHeight;
    const prevTop = logList.scrollTop;
    mergeWorkLogs();
    renderWorkLog();
    if (older.length) {
      logList.scrollTop = prevTop + (logList.scrollHeight - prevHeight);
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
      renderApprovalCard();
      renderSummary();
    },
    (err) => { console.error(err); setLive("off", "연결 끊김"); }
  );
}

/* ── 멤버 ───────────────────────────────────────────── */
function memberPresence(m) {
  // 마지막 확인 기준: 접속 하트비트(lastSeenAt)와 10분 감시 확인(lastCheckedAt) 중 더 최신 시각
  const seenDates = [m.lastSeenAt, m.lastCheckedAt].map(validDate).filter(Boolean);
  const seenDate = seenDates.length ? new Date(Math.max(...seenDates.map(d => d.getTime()))) : null;
  const mins = seenDate ? Math.max(0, Math.floor((Date.now() - seenDate.getTime()) / 60000)) : null;
  if (m.id === SELF_MEMBER_ID) {
    // 온라인(90초) 판정은 기존처럼 lastSeenAt(touchPresence 하트비트)만 기준으로 유지
    const lastSeen = validDate(m.lastSeenAt);
    const online = !!lastSeen && (Date.now() - lastSeen.getTime() <= 90000);
    return { label: online ? "접속 중" : "자리 비움", online, mins, seenDate };
  }
  const stale = mins !== null && mins > 25;
  return { label: MEMBER_STATES.includes(m.status) ? m.status : "대기", online: m.status === "작업 중", mins, seenDate, stale };
}
function agoText(mins) {
  if (mins === null || !Number.isFinite(mins)) return "";
  if (mins < 1) return "방금 확인";
  if (mins < 60) return "마지막 확인 " + mins + "분 전";
  return "마지막 확인 " + Math.floor(mins / 60) + "시간 전";
}
async function touchPresence() {
  if (!db || document.hidden) return;
  try { await updateDoc(doc(db, "members", SELF_MEMBER_ID), { lastSeenAt: serverTimestamp() }); } catch (_) {}
}
let presenceTimer = null;
function startPresence() {
  if (presenceTimer) return;
  touchPresence();
  presenceTimer = setInterval(() => { touchPresence(); renderMembers(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { touchPresence(); renderMembers(); } });
}

let roomMediaPromise=null;
function loadRoomMedia(){
  if(!roomMediaPromise){
    roomMediaPromise=import("./media-data.js?v=55").then(({ROOM_MEDIA})=>{
      const stillKey={myeonggwan:"ceoStill",pickle:"pickleStill",muse:"museStill"};
      const videoKey={myeonggwan:"ceo",pickle:"pickle",muse:"muse"};
      document.querySelectorAll(".room").forEach(btn=>{
        const room=btn.dataset.room;
        const img=btn.querySelector("img"); const video=btn.querySelector("video");
        if(img) img.src=ROOM_MEDIA[stillKey[room]];
        if(video){ video.poster=ROOM_MEDIA[stillKey[room]]; video.src=ROOM_MEDIA[videoKey[room]]; }
      });
    }).catch(()=>{});
  }
  return roomMediaPromise;
}
loadRoomMedia();
function renderRooms() {
  document.querySelectorAll(".room").forEach(btn => {
    const m = members.find(x => x.id === btn.dataset.room);
    const bubble = btn.querySelector(".room-bubble");
    if (!m || !bubble) return;
    const p = memberPresence(m);
    bubble.hidden = !p.online;
    bubble.textContent = p.label;
    btn.classList.toggle("is-on", p.online);
    const video = btn.querySelector("video");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (video && p.online && !reduceMotion && !document.hidden) {
      loadRoomMedia().then(() => video.play().then(() => btn.classList.add("is-playing")).catch(() => btn.classList.remove("is-playing")));
    } else if (video) {
      video.pause();
      btn.classList.remove("is-playing");
    }
  });
}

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

  const sel = document.createElement("select");
  sel.className = "member-status";
  MEMBER_STATES.forEach(s => {
    const o = document.createElement("option");
    o.value = s; o.textContent = s;
    sel.appendChild(o);
  });
  sel.addEventListener("change", () => saveMember(li.dataset.id, { status: sel.value }));

  const badge = document.createElement("span");
  badge.className = "member-badge";
  badge.hidden = true;

  head.append(name, sel, badge);

  const note = document.createElement("input");
  note.className = "member-note";
  note.type = "text";
  note.maxLength = 80;
  note.placeholder = "한 줄 상태 메시지";
  note.addEventListener("change", () => saveMember(li.dataset.id, { note: note.value.trim() }));

  const meta = document.createElement("span");
  meta.className = "member-meta";

  body.append(head, note, meta);
  li.append(bar, init, body);
  return li;
}

function updateMemberRow(li, m) {
  const displayName = MEMBER_DISPLAY_NAME[m.id] || m.name || "";
  li.style.setProperty("--c", MEMBER_COLOR[m.id] || "#64748B");
  renderMemberAvatar(li.querySelector(".member-init"), AVATAR_BY_MEMBER[m.id] || "", (displayName || "?").slice(0, 1));
  li.querySelector(".member-name").textContent = displayName;

  const editable = m.id === SELF_MEMBER_ID;
  li.classList.toggle("is-locked", !editable);

  const p = memberPresence(m);
  const sel = li.querySelector(".member-status");
  const badge = li.querySelector(".member-badge");
  if (editable) {
    sel.hidden = true;
    badge.hidden = false;
    badge.textContent = p.label;
    badge.classList.toggle("is-online", p.online);
  } else {
    badge.hidden = true;
    sel.hidden = false;
    sel.disabled = true;
    sel.title = "본인만 바꿀 수 있어요";
    sel.setAttribute("aria-label", displayName + " 상태 (읽기 전용)");
    if (document.activeElement !== sel) sel.value = p.label;
    sel.classList.toggle("is-working", p.label === "작업 중");
    sel.classList.toggle("is-away", p.label === "자리 비움");
  }
  const meta = li.querySelector(".member-meta");
  meta.textContent = agoText(p.mins) + (p.stale ? " · 확인 지연" : "");
  meta.classList.toggle("is-stale", !!p.stale);

  const note = li.querySelector(".member-note");
  note.readOnly = !editable;
  note.title = editable ? "" : "본인만 바꿀 수 있어요";
  note.setAttribute("aria-label", displayName + " 한 줄 상태 메시지" + (editable ? "" : " (읽기 전용)"));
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
  renderRooms();
}

async function saveMember(id, patch) {
  if (id !== SELF_MEMBER_ID) return;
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
  $("#todayNote").textContent = new Date().toLocaleDateString("ko-KR", { month: "long", day: "numeric" });

  const working = members.filter(m => m.status === "작업 중").map(m => MEMBER_DISPLAY_NAME[m.id] || m.name).filter(Boolean);
  const parts = [];
  if (working.length) {
    const last = working[working.length - 1];
    parts.push("지금 " + working.join("·") + josa(last, "이", "가") + " 일하는 중");
  } else if (members.length) {
    parts.push(members.some(m => m.status === "자리 비움") ? "사무실이 조용합니다" : "셋 다 대기 중");
  } else {
    parts.push("사무실을 열고 있습니다");
  }
  parts.push(tasks.length ? "맡긴 일 " + tasks.length + "건 중 " + doing + "건 진행" : "오늘 맡긴 일 없음");
  if (messages.length) parts.push("마지막 대화 " + recentTimeLabel(toDate(messages[messages.length - 1].createdAt)));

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
    const rAvatar = createAvatar(avatarForAuthor(m.author), "avatar--recent");
    if (rAvatar) who.appendChild(rAvatar);
    who.appendChild(document.createTextNode(AUTHOR_LABEL[m.author] || m.author || "알 수 없음"));
    const time = document.createElement("span");
    time.className = "r-time";
    time.textContent = recentTimeLabel(toDate(m.createdAt));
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

function appendMentionText(el, raw) {
  const str = String(raw || "");
  if (!str) return;
  MENTION_RE.lastIndex = 0;
  let last = 0;
  let match;
  while ((match = MENTION_RE.exec(str)) !== null) {
    if (match.index > last) el.appendChild(document.createTextNode(str.slice(last, match.index)));
    const chip = document.createElement("span");
    chip.className = "mention-chip" + (MENTION_CLASS[match[0]] ? " " + MENTION_CLASS[match[0]] : "");
    chip.textContent = match[0];
    el.appendChild(chip);
    last = match.index + match[0].length;
  }
  if (last < str.length) el.appendChild(document.createTextNode(str.slice(last)));
}

/* 입력창 안에서 같은 태그가 단어로 이미 들어있는지 찾습니다(앞뒤 공백 또는 문장 끝). */
function findMentionToken(value, tag) {
  let idx = value.indexOf(tag);
  while (idx >= 0) {
    const before = idx === 0 ? "" : value.charAt(idx - 1);
    const after = value.charAt(idx + tag.length);
    if ((!before || /\s/.test(before)) && (!after || /\s/.test(after))) return idx;
    idx = value.indexOf(tag, idx + 1);
  }
  return -1;
}

/* 빠른 태그 칩: 커서 위치(없으면 맨 앞)에 "@피코 "처럼 공백까지 깔끔하게 넣습니다. */
function insertMention(tag) {
  if (!tag) return;
  const value = chatInput.value;
  const existing = findMentionToken(value, tag);
  if (existing >= 0) {
    let pos = existing + tag.length;
    if (/\s/.test(value.charAt(pos))) pos += 1;
    chatInput.focus();
    try { chatInput.setSelectionRange(pos, pos); } catch (_) {}
    return;
  }
  const max = chatInput.maxLength > 0 ? chatInput.maxLength : 500;
  let start = typeof chatInput.selectionStart === "number" ? chatInput.selectionStart : 0;
  let end = typeof chatInput.selectionEnd === "number" ? chatInput.selectionEnd : start;
  if (start < 0 || start > value.length) start = value.length;
  if (end < start || end > value.length) end = start;
  const before = value.slice(0, start);
  const after = value.slice(end);
  const lead = before && !/\s$/.test(before) ? " " : "";
  const trail = !after || !/^\s/.test(after) ? " " : "";
  const insert = lead + tag + trail;
  if (value.length - (end - start) + insert.length > max) {
    toast("500자까지 남길 수 있습니다.");
    chatInput.focus();
    return;
  }
  chatInput.value = before + insert + after;
  const caret = before.length + lead.length + tag.length + (trail ? trail.length : 0);
  chatInput.focus();
  try { chatInput.setSelectionRange(caret, caret); } catch (_) {}
}

if (chatTags) {
  chatTags.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".tag-chip")) e.preventDefault();
  });
  chatTags.addEventListener("click", (e) => {
    const chip = e.target.closest(".tag-chip");
    if (!chip) return;
    insertMention(chip.dataset.mention || chip.textContent.trim());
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
  /* 병합·정렬이 끝난 messages 배열을 한 번만 돌며 날짜(YYYY-MM-DD)가 바뀔 때만 구분선을 넣습니다 */
  let lastDayKey = null;
  messages.forEach((m, i) => {
    const msgDate = toDate(m.createdAt);
    const msgDayKey = dayKey(msgDate);
    if (msgDayKey !== lastDayKey) {
      lastDayKey = msgDayKey;
      const daySep = document.createElement("li");
      daySep.className = "chat-day-sep";
      const daySepLabel = document.createElement("span");
      daySepLabel.className = "chat-day-sep-label";
      daySepLabel.textContent = dayLabel(msgDate);
      daySep.appendChild(daySepLabel);
      chatLog.appendChild(daySep);
    }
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
    const cAvatar = createAvatar(avatarForAuthor(m.author), "avatar--chat");
    if (cAvatar) head.appendChild(cAvatar);
    const who = document.createElement("span");
    who.className = "msg-who";
    who.textContent = AUTHOR_LABEL[m.author] || m.author || "알 수 없음";
    const time = document.createElement("span");
    time.className = "msg-time";
    time.textContent = hhmm(msgDate);
    head.append(who, time);

    const text = document.createElement("p");
    text.className = "msg-text";
    appendMentionText(text, m.text || "");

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
  logHint.textContent = on ? "규칙 추가 전에는 기록을 쌓을 수 없습니다" : "업무 진행과 인수인계 기록입니다";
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
      : "아직 남긴 업무 기록이 없습니다.";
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

  groups.forEach(group => {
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

    group.items.forEach(w => {
      const li = document.createElement("li");
      li.className = "wl-row";

      /* 시간 칸은 42px 그대로 두고 날짜(작게)·시간 2줄로 쌓습니다 */
      const wDate = toDate(w.createdAt);
      const time = document.createElement("span");
      time.className = "wl-time";
      const timeDate = document.createElement("span");
      timeDate.className = "wl-date";
      timeDate.textContent = ledgerDateLabel(wDate);
      const timeClock = document.createElement("span");
      timeClock.className = "wl-clock";
      timeClock.textContent = hhmm(wDate);
      time.append(timeDate, timeClock);

      const body = document.createElement("div");
      body.className = "wl-body";

      const who = document.createElement("span");
      who.className = "wl-who";
      who.style.setProperty("--c", AUTHOR_COLOR[w.author] || "#64748B");
      const wAvatar = createAvatar(avatarForAuthor(w.author), "avatar--ledger");
      if (wAvatar) who.appendChild(wAvatar);
      const wName = document.createElement("span");
      wName.textContent = AUTHOR_LABEL[w.author] || w.author || "알 수 없음";
      who.appendChild(wName);

      const text = document.createElement("p");
      text.className = "wl-text";
      text.textContent = w.text || "";

      body.append(who, text);
      li.append(time, body);
      logList.appendChild(li);
    });
  });
}


/* ── 결재 대기 ───────────────────────────────────────── */
function isApprovalPending(t) {
  return t.approval === "대기" || t.approvalStatus === "pending";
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

/* 결재 대기 건이 있을 때만 전체 현황 맨 위에 카드를 띄웁니다. 0건이면 카드 자체를 숨깁니다. */
function renderApprovalCard() {
  const pending = tasks
    .filter(isApprovalPending)
    .sort((a, b) => toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime());
  approvalList.textContent = "";
  approvalCount.textContent = pending.length;
  if (!pending.length) {
    approvalCard.hidden = true;
    return;
  }

  pending.forEach(t => {
    const li = document.createElement("li");
    li.className = "approval-item";

    const body = document.createElement("div");
    body.className = "approval-item-body";

    const title = document.createElement("p");
    title.className = "approval-item-title";
    title.textContent = t.title || "";

    const meta = document.createElement("p");
    meta.className = "approval-item-meta";
    const mOwner = document.createElement("span");
    mOwner.className = "approval-item-owner";
    const ownerAvatar = createAvatar(avatarForAuthor(t.owner), "avatar--owner");
    if (ownerAvatar) mOwner.appendChild(ownerAvatar);
    mOwner.appendChild(document.createTextNode("담당 " + (OWNER_DISPLAY_NAME[t.owner] || t.owner || "미정")));
    meta.appendChild(mOwner);
    const due = taskDueInfo(t);
    if (due) {
      const dDue = document.createElement("span");
      dDue.className = "dot";
      dDue.textContent = "·";
      const mDue = document.createElement("span");
      mDue.className = "task-due" + (due.cls ? " " + due.cls : "");
      mDue.textContent = due.text;
      meta.append(dDue, mDue);
    }
    body.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "approval-item-actions";
    const approve = document.createElement("button");
    approve.type = "button";
    approve.className = "approval-btn approval-btn--approve";
    approve.textContent = "승인";
    approve.setAttribute("aria-label", (t.title || "할 일") + " 승인");
    approve.addEventListener("click", () => decideTask(t, "승인"));
    const reject = document.createElement("button");
    reject.type = "button";
    reject.className = "approval-btn approval-btn--reject";
    reject.textContent = "반려";
    reject.setAttribute("aria-label", (t.title || "할 일") + " 반려");
    reject.addEventListener("click", () => decideTask(t, "반려"));
    actions.append(approve, reject);

    li.append(body, actions);
    approvalList.appendChild(li);
  });
  approvalCard.hidden = false;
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
  const resultText = "[명관 결재] ‘" + title + "’ " + decision + "했습니다." + (decision === "반려" ? " 사유: " + note : "");
  try {
    const patch = {
      approval: decision,
      approvalBy: "대표",
      approvalAt: Timestamp.now(),
      approvalNote: note,
      updatedAt: Timestamp.now()
    };
    if (t.approvalStatus !== undefined) patch.approvalStatus = decision === "승인" ? "approved" : "rejected";
    await updateDoc(doc(db, "tasks", t.id), patch);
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


/* ── 시작 ───────────────────────────────────────────── */
(function start() {
  const hash = (location.hash || "").replace("#", "");
  if (hash && panels[hash]) activePanel = hash;
  showGate();
})();

document.addEventListener("visibilitychange", () => { if (document.hidden) document.querySelectorAll(".room video").forEach(v => v.pause()); else renderRooms(); });
