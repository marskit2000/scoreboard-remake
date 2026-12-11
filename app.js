(() => {
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 6;
  const DEFAULT_PLAYERS = 3;
  const DEFAULT_GAMES = 6;
  const STORAGE_KEY = "rummikub_scoreboard_records";
  const PLAYER_NAMES_STORAGE_KEY = "rummikub_scoreboard_player_names";
  const DRAFT_STORAGE_KEY = "rummikub_scoreboard_draft";
  const THEME_STORAGE_KEY = "rummikub_scoreboard_theme";
  const ADMIN_PIN_SESSION_KEY = "rummikub_scoreboard_admin_pin";
  const API_ENDPOINT = "api/records.php";

  const i18n = window.I18N || {
    t: (key) => key,
    getLanguage: () => "en",
    setLanguage: (lang) => lang,
    getLocale: () => "en-US",
    applyTranslations: () => {},
  };
  const t = (key, params) => i18n.t(key, params);

  function createEmptyScores(numGames) {
    return Array.from({ length: numGames }, () => Array(MAX_PLAYERS).fill("0"));
  }

  const state = {
    numPlayers: DEFAULT_PLAYERS,
    numGames: DEFAULT_GAMES,
    playerNames: Array(MAX_PLAYERS).fill(""),
    playersCollapsed: false,
    scores: createEmptyScores(DEFAULT_GAMES),
    totals: Array(DEFAULT_PLAYERS).fill(0),
    payments: Array(DEFAULT_PLAYERS).fill(0),
    rate: 1,
    records: [],
    statsSortBy: "earnings",
    statsTimeFilter: "all",
    selectedStatsPlayerKey: null,
    theme: "light",
    apiAvailable: false,
    pinConfigured: false,
    editingRecordId: null,
    editingDraft: null,
    dbBadge: { key: "db.localFile", variant: "" },
    resetArmed: false,
  };

  // DOM references
  const navTabs = document.querySelectorAll(".nav-tab");
  const pages = {
    game: document.getElementById("page-game"),
    record: document.getElementById("page-record"),
    statistics: document.getElementById("page-statistics"),
    settings: document.getElementById("page-settings"),
  };
  const ROUTE_TITLE_KEYS = {
    game: "title.game",
    record: "title.record",
    statistics: "title.statistics",
    settings: "title.settings",
  };

  const gameDateEl = document.getElementById("game-date");
  const recordGameBtn = document.getElementById("record-game-btn");
  const gameStatusEl = document.getElementById("game-status");
  const togglePlayersBtn = document.getElementById("toggle-players-btn");
  const tabsListEl = document.getElementById("player-count-tabs");
  const playersListEl = document.getElementById("players-list");
  const headerRowEl = document.getElementById("player-headers-row");
  const scoreRowsBodyEl = document.getElementById("score-rows-body");
  const totalsRowEl = document.getElementById("totals-row");
  const paymentsRowEl = document.getElementById("payments-row");
  const gameSettlementEl = document.getElementById("game-settlement");
  const calculateBtn = document.getElementById("calculate-btn");
  const addGameBtn = document.getElementById("add-game-btn");
  const resetBtn = document.getElementById("reset-btn");
  const rateInput = document.getElementById("rate-input");

  // Record page DOM references
  const dbStatusBadgeEl = document.getElementById("db-status-badge");
  const lockAdminBtn = document.getElementById("lock-admin-btn");
  const refreshRecordsBtn = document.getElementById("refresh-records-btn");
  const importJsonBtn = document.getElementById("import-json-btn");
  const importJsonInput = document.getElementById("import-json-input");
  const exportJsonBtn = document.getElementById("export-json-btn");
  const recordStatusEl = document.getElementById("record-status");
  const recordsListEl = document.getElementById("records-list");

  // Admin PIN dialog DOM references
  const pinDialogEl = document.getElementById("pin-dialog");
  const pinFormEl = document.getElementById("pin-form");
  const pinInputEl = document.getElementById("pin-input");
  const pinErrorEl = document.getElementById("pin-error");
  const pinCancelBtn = document.getElementById("pin-cancel-btn");
  const pinSubmitBtn = document.getElementById("pin-submit-btn");

  // Statistics page DOM references
  const statsFilterTabsEl = document.getElementById("stats-filter-tabs");
  const filterAllBtn = document.getElementById("filter-all-btn");
  const filterYearBtn = document.getElementById("filter-year-btn");
  const filterMonthBtn = document.getElementById("filter-month-btn");
  const statsSummaryEl = document.getElementById("stats-summary");
  const statTotalGamesEl = document.getElementById("stat-total-games");
  const statTotalPlayersEl = document.getElementById("stat-total-players");
  const statTopEarnerEl = document.getElementById("stat-top-earner");
  const statsToolbarEl = document.getElementById("stats-toolbar");
  const sortEarningsBtn = document.getElementById("sort-earnings-btn");
  const sortNameBtn = document.getElementById("sort-name-btn");
  const refreshStatsBtn = document.getElementById("refresh-stats-btn");
  const statsListEl = document.getElementById("stats-list");
  const playerHistoryPanelEl = document.getElementById("player-history-panel");
  const playerHistoryTitleEl = document.getElementById("player-history-title");
  const playerHistorySubtitleEl = document.getElementById("player-history-subtitle");
  const closePlayerHistoryBtn = document.getElementById("close-player-history-btn");
  const playerHistoryMetricsEl = document.getElementById("player-history-metrics");
  const playerHistoryChartEl = document.getElementById("player-history-chart");
  const playerHistoryTableContainerEl = document.getElementById(
    "player-history-table-container"
  );

  // Settings page DOM references
  const themeColorMetaEl = document.getElementById("theme-color-meta");
  const themeLightBtn = document.getElementById("theme-light-btn");
  const themeDarkBtn = document.getElementById("theme-dark-btn");
  const themeAutoBtn = document.getElementById("theme-auto-btn");
  const langEnBtn = document.getElementById("lang-en-btn");
  const langZhBtn = document.getElementById("lang-zh-btn");
  const settingsPlayersListEl = document.getElementById("settings-players-list");
  const clearNamesBtn = document.getElementById("clear-names-btn");
  const settingsStatusEl = document.getElementById("settings-status");

  // Cached element references
  const tabButtons = new Map();
  let gamePlayerInputs = [];
  let settingsPlayerInputs = [];
  let headerCells = [];
  let totalCells = [];
  let paymentCells = [];
  let scoreInputs = []; // 2D array: scoreInputs[gameIndex][playerIndex]
  const statusTimers = new Map();
  let resetConfirmTimer = null;
  let pendingPinAction = null;
  let armedDeleteId = null;
  let armedDeleteTimer = null;

  function formatNumber(value) {
    return Number(value.toFixed(10));
  }

  function formatEarnings(amount) {
    const clean = formatNumber(amount);
    if (clean > 0) return `+$${clean}`;
    if (clean < 0) return `-$${Math.abs(clean)}`;
    return "$0";
  }

  function getLocalDateParts(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const ms = String(date.getMilliseconds()).padStart(3, "0");
    return {
      isoDate: `${year}-${month}-${day}`,
      stamp: `${year}-${month}-${day}_${hours}-${minutes}-${seconds}-${ms}`,
    };
  }

  function formatRecordTimestamp(record) {
    const parsed = record.recordedAt ? new Date(record.recordedAt) : null;
    if (parsed && !Number.isNaN(parsed.getTime())) {
      const locale = i18n.getLocale();
      const dateStr = parsed.toLocaleDateString(locale, {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      const timeStr = parsed.toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit",
      });
      return `${dateStr} · ${timeStr}`;
    }
    return record.date || t("record.unknownDate");
  }

  function formatShortDate(record) {
    const parsed = record.recordedAt ? new Date(record.recordedAt) : null;
    if (parsed && !Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(i18n.getLocale(), {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    }
    return record.date || t("record.unknownDate");
  }

  function getDisplayName(index) {
    const trimmed = state.playerNames[index].trim();
    return trimmed || t("players.label", { num: index + 1 });
  }

  function calculatePlayerDifference(totals, playerIndex) {
    let diff = 0;
    for (let i = 0; i < totals.length; i++) {
      if (i !== playerIndex) {
        diff += totals[i] - totals[playerIndex];
      }
    }
    return diff;
  }

  function calculatePayments(totals, rate) {
    return totals.map((_, playerIndex) =>
      formatNumber(calculatePlayerDifference(totals, playerIndex) * rate)
    );
  }

  // Greedy minimum-transfer debt simplification ("Who Pays Whom")
  function computeSettlements(players, payments) {
    const debtors = [];
    const creditors = [];

    players.forEach((name, idx) => {
      const amount = formatNumber(Number(payments[idx]) || 0);
      if (amount < 0) {
        debtors.push({ name, remaining: formatNumber(Math.abs(amount)) });
      } else if (amount > 0) {
        creditors.push({ name, remaining: amount });
      }
    });

    debtors.sort((a, b) => b.remaining - a.remaining);
    creditors.sort((a, b) => b.remaining - a.remaining);

    const transfers = [];
    let d = 0;
    let c = 0;

    while (d < debtors.length && c < creditors.length) {
      const transfer = formatNumber(
        Math.min(debtors[d].remaining, creditors[c].remaining)
      );
      if (transfer > 0) {
        transfers.push({
          from: debtors[d].name,
          to: creditors[c].name,
          amount: transfer,
        });
      }
      debtors[d].remaining = formatNumber(debtors[d].remaining - transfer);
      creditors[c].remaining = formatNumber(creditors[c].remaining - transfer);

      if (debtors[d].remaining <= 0) d += 1;
      if (creditors[c].remaining <= 0) c += 1;
    }

    return transfers;
  }

  function buildSettlementElement(players, payments) {
    const transfers = computeSettlements(players, payments);
    const box = document.createElement("div");
    box.className = "settlement-box";

    const title = document.createElement("p");
    title.className = "settlement-title";
    title.textContent = t("settlement.title");
    box.appendChild(title);

    if (transfers.length === 0) {
      const even = document.createElement("span");
      even.className = "settlement-even";
      even.textContent = t("settlement.even");
      box.appendChild(even);
      return box;
    }

    const list = document.createElement("div");
    list.className = "settlement-list";
    transfers.forEach((tr) => {
      const pill = document.createElement("span");
      pill.className = "settlement-pill";
      pill.textContent = t("settlement.transfer", {
        from: tr.from,
        to: tr.to,
        amount: tr.amount,
      });
      list.appendChild(pill);
    });
    box.appendChild(list);
    return box;
  }

  function computeTotalsForActivePlayers() {
    const totals = Array(state.numPlayers).fill(0);
    for (let game = 0; game < state.numGames; game++) {
      for (let player = 0; player < state.numPlayers; player++) {
        const val = Number(state.scores[game][player]);
        totals[player] += Number.isNaN(val) ? 0 : val;
      }
    }
    return totals.map(formatNumber);
  }

  function hasAnyEnteredScore() {
    for (let game = 0; game < state.numGames; game++) {
      for (let player = 0; player < state.numPlayers; player++) {
        const val = Number(state.scores[game][player]);
        if (!Number.isNaN(val) && val !== 0) return true;
      }
    }
    return false;
  }

  function showStatus(el, message, { isError = false, duration = 4500 } = {}) {
    el.textContent = message;
    const baseClass =
      el === settingsStatusEl ? "status-banner settings-status" : "status-banner";
    el.className = isError ? `${baseClass} status-error` : baseClass;
    el.hidden = false;

    const existingTimer = statusTimers.get(el);
    if (existingTimer) clearTimeout(existingTimer);

    if (duration > 0) {
      const timer = setTimeout(() => {
        el.hidden = true;
      }, duration);
      statusTimers.set(el, timer);
    }
  }

  function refreshDbBadge() {
    dbStatusBadgeEl.textContent = t(state.dbBadge.key);
    dbStatusBadgeEl.className = state.dbBadge.variant
      ? `cloud-badge ${state.dbBadge.variant}`
      : "cloud-badge";
  }

  function setDbBadge(key, variant = "") {
    state.dbBadge = { key, variant };
    refreshDbBadge();
  }

  // Theme management (Light / Dark / Auto)
  function loadThemeFromStorage() {
    try {
      if (typeof window.localStorage === "undefined") return "light";
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return saved === "light" || saved === "dark" || saved === "auto"
        ? saved
        : "light";
    } catch {
      return "light";
    }
  }

  function saveThemeToStorage(theme) {
    try {
      if (typeof window.localStorage === "undefined") return;
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }

  function resolveTheme(theme) {
    if (theme === "dark") return "dark";
    if (theme === "light") return "light";
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
    return "light";
  }

  function applyTheme(theme) {
    state.theme = theme;
    const resolved = resolveTheme(theme);
    if (document.documentElement) {
      document.documentElement.setAttribute("data-theme", resolved);
    }
    if (themeColorMetaEl) {
      themeColorMetaEl.setAttribute(
        "content",
        resolved === "dark" ? "#111114" : "#ffffff"
      );
    }
    themeLightBtn.setAttribute("aria-selected", String(theme === "light"));
    themeDarkBtn.setAttribute("aria-selected", String(theme === "dark"));
    themeAutoBtn.setAttribute("aria-selected", String(theme === "auto"));
  }

  function setTheme(theme) {
    saveThemeToStorage(theme);
    applyTheme(theme);
  }

  // Local storage helpers
  function loadRecordsFromStorage() {
    try {
      if (typeof window.localStorage === "undefined") return [];
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map(normalizeRecord).filter(Boolean)
        : [];
    } catch {
      return [];
    }
  }

  function saveRecordsToStorage() {
    try {
      if (typeof window.localStorage === "undefined") return;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
    } catch {
      // Ignore storage quota / privacy errors
    }
  }

  function loadPlayerNamesFromStorage() {
    try {
      if (typeof window.localStorage === "undefined") {
        return Array(MAX_PLAYERS).fill("");
      }
      const raw = window.localStorage.getItem(PLAYER_NAMES_STORAGE_KEY);
      if (!raw) return Array(MAX_PLAYERS).fill("");
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return Array(MAX_PLAYERS).fill("");
      return Array.from({ length: MAX_PLAYERS }, (_, i) =>
        typeof parsed[i] === "string" ? parsed[i] : ""
      );
    } catch {
      return Array(MAX_PLAYERS).fill("");
    }
  }

  function savePlayerNamesToStorage() {
    try {
      if (typeof window.localStorage === "undefined") return;
      window.localStorage.setItem(
        PLAYER_NAMES_STORAGE_KEY,
        JSON.stringify(state.playerNames)
      );
    } catch {
      // Ignore storage quota / privacy errors
    }
  }

  // Mid-game draft autosave (prevents losing scores on accidental refresh)
  function saveDraftToStorage() {
    try {
      if (typeof window.localStorage === "undefined") return;
      if (!hasAnyEnteredScore() && state.numGames === DEFAULT_GAMES && state.rate === 1) {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        return;
      }
      window.localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          numPlayers: state.numPlayers,
          numGames: state.numGames,
          rate: state.rate,
          scores: state.scores,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  function clearDraftFromStorage() {
    try {
      if (typeof window.localStorage === "undefined") return;
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function loadDraftFromStorage() {
    try {
      if (typeof window.localStorage === "undefined") return;
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft || typeof draft !== "object") return;

      if (
        Number.isInteger(draft.numPlayers) &&
        draft.numPlayers >= MIN_PLAYERS &&
        draft.numPlayers <= MAX_PLAYERS
      ) {
        state.numPlayers = draft.numPlayers;
      }
      if (Number.isInteger(draft.numGames) && draft.numGames >= DEFAULT_GAMES) {
        state.numGames = draft.numGames;
      }
      if (typeof draft.rate === "number" && Number.isFinite(draft.rate)) {
        state.rate = draft.rate;
        rateInput.value = String(draft.rate);
      }
      if (Array.isArray(draft.scores) && draft.scores.length >= state.numGames) {
        state.scores = Array.from({ length: state.numGames }, (_, g) => {
          const row = Array.isArray(draft.scores[g]) ? draft.scores[g] : [];
          return Array.from({ length: MAX_PLAYERS }, (_, p) =>
            row[p] !== undefined && row[p] !== null ? String(row[p]) : "0"
          );
        });
      }
    } catch {
      // Ignore malformed draft
    }
  }

  function updatePlayerName(index, value, source) {
    state.playerNames[index] = value;
    savePlayerNamesToStorage();

    if (source !== "game" && gamePlayerInputs[index]) {
      gamePlayerInputs[index].value = value;
    }
    if (source !== "settings" && settingsPlayerInputs[index]) {
      settingsPlayerInputs[index].value = value;
    }
    if (headerCells[index]) {
      headerCells[index].textContent = getDisplayName(index);
    }
    renderGameSettlement();
  }

  function handleClearPlayerNames() {
    for (let i = 0; i < MAX_PLAYERS; i++) {
      updatePlayerName(i, "", "clear");
    }
  }

  function updatePlayersToggleUI() {
    playersListEl.hidden = state.playersCollapsed;
    togglePlayersBtn.setAttribute("aria-expanded", String(!state.playersCollapsed));
    togglePlayersBtn.textContent = state.playersCollapsed
      ? t("players.editNames")
      : t("players.hideNames");
  }

  function handleTogglePlayers() {
    state.playersCollapsed = !state.playersCollapsed;
    updatePlayersToggleUI();
  }

  function sortRecordsDesc(records) {
    return records.sort((a, b) => {
      const timeA = Date.parse(a.recordedAt || a.date || "") || 0;
      const timeB = Date.parse(b.recordedAt || b.date || "") || 0;
      return timeB - timeA;
    });
  }

  function isPlayedRound(row) {
    return Array.isArray(row) && row.some((score) => score !== 0);
  }

  function normalizeRecord(raw) {
    if (!raw || typeof raw !== "object") return null;
    if (!Array.isArray(raw.players) || raw.players.length === 0) return null;
    if (!Array.isArray(raw.rounds)) return null;

    const players = raw.players.map((name, i) => {
      const text = String(name ?? "").trim();
      return text || `Player ${i + 1}`;
    });
    const numPlayers = players.length;
    const rate = Number.isFinite(Number(raw.rate)) ? Number(raw.rate) : 1;

    const rounds = raw.rounds
      .map((row) => {
        const cells = Array.isArray(row) ? row : [];
        return Array.from({ length: numPlayers }, (_, col) => {
          const num = Number(cells[col]);
          return Number.isNaN(num) ? 0 : formatNumber(num);
        });
      })
      .filter(isPlayedRound);

    const totals = Array.from({ length: numPlayers }, (_, col) => {
      let sum = 0;
      for (let r = 0; r < rounds.length; r++) {
        sum += rounds[r][col];
      }
      return formatNumber(sum);
    });

    const payments = calculatePayments(totals, rate);
    const recordedAt =
      typeof raw.recordedAt === "string" && raw.recordedAt
        ? raw.recordedAt
        : new Date().toISOString();
    const date =
      typeof raw.date === "string" && raw.date
        ? raw.date
        : recordedAt.slice(0, 10);
    const id =
      typeof raw.id === "string" && raw.id
        ? raw.id
        : `${date}_${Math.random().toString(36).slice(2, 10)}`;
    const filename =
      typeof raw.filename === "string" && raw.filename
        ? raw.filename
        : `rummikub-${id.replace(/[^a-zA-Z0-9_-]/g, "-")}.json`;

    return {
      id,
      filename,
      date,
      recordedAt,
      numPlayers,
      players,
      rate,
      rounds,
      totals,
      payments,
    };
  }

  function mergeRecords(incomingRecords) {
    const byId = new Map(state.records.map((rec) => [rec.id, rec]));
    let addedCount = 0;

    incomingRecords.forEach((raw) => {
      const normalized = normalizeRecord(raw);
      if (!normalized) return;
      if (!byId.has(normalized.id)) {
        addedCount += 1;
      }
      byId.set(normalized.id, normalized);
    });

    state.records = sortRecordsDesc(Array.from(byId.values()));
    saveRecordsToStorage();
    renderRecordsList();
    renderStatistics();
    return addedCount;
  }

  // Hostinger MySQL + PHP API integration
  function canUseApi() {
    return (
      typeof fetch === "function" &&
      (!window.location || window.location.protocol !== "file:")
    );
  }

  async function postRecordsToApi(records) {
    if (!canUseApi() || !state.apiAvailable) return false;
    try {
      const payload = records.length === 1 ? records[0] : { records };
      const res = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function syncRecordsWithServer({ silent = true } = {}) {
    if (!canUseApi()) {
      setDbBadge("db.localFile");
      refreshRecordsBtn.hidden = true;
      refreshStatsBtn.hidden = true;
      return false;
    }

    try {
      const res = await fetch(API_ENDPOINT, {
        headers: { Accept: "application/json" },
      });
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        state.apiAvailable = false;
        setDbBadge("db.noPhp");
        refreshRecordsBtn.hidden = true;
        refreshStatsBtn.hidden = true;
        return false;
      }

      const data = await res.json();

      if (res.status === 503 && data.code === "NOT_CONFIGURED") {
        state.apiAvailable = false;
        setDbBadge("db.notConfigured", "is-warning");
        refreshRecordsBtn.hidden = true;
        refreshStatsBtn.hidden = true;
        return false;
      }

      if (!res.ok) {
        state.apiAvailable = false;
        setDbBadge("db.error", "is-warning");
        refreshRecordsBtn.hidden = false;
        refreshStatsBtn.hidden = false;
        if (!silent) {
          showStatus(recordStatusEl, data.error || t("db.loadFailed"), {
            isError: true,
          });
        }
        return false;
      }

      state.apiAvailable = true;
      state.pinConfigured = Boolean(data.pinConfigured);
      refreshRecordsBtn.hidden = false;
      refreshStatsBtn.hidden = false;
      updateLockButtonUI();

      const serverRecords = Array.isArray(data.records)
        ? data.records.map(normalizeRecord).filter(Boolean)
        : [];

      // Replace local state strictly with database records (read-only fetch)
      state.records = sortRecordsDesc(serverRecords);
      if (
        state.editingRecordId &&
        !state.records.some((r) => r.id === state.editingRecordId)
      ) {
        state.editingRecordId = null;
        state.editingDraft = null;
      }
      saveRecordsToStorage();
      renderRecordsList();
      renderStatistics();

      setDbBadge("db.connected", "is-synced");
      if (!silent) {
        showStatus(
          recordStatusEl,
          t("db.loadedCount", { count: state.records.length })
        );
      }
      return true;
    } catch {
      state.apiAvailable = false;
      setDbBadge("db.offline", "is-warning");
      return false;
    }
  }

  // Admin PIN session helpers & PIN-protected API calls
  function getStoredAdminPin() {
    try {
      if (typeof window.sessionStorage === "undefined") return "";
      return window.sessionStorage.getItem(ADMIN_PIN_SESSION_KEY) || "";
    } catch {
      return "";
    }
  }

  function setStoredAdminPin(pin) {
    try {
      if (typeof window.sessionStorage === "undefined") return;
      if (pin) {
        window.sessionStorage.setItem(ADMIN_PIN_SESSION_KEY, pin);
      } else {
        window.sessionStorage.removeItem(ADMIN_PIN_SESSION_KEY);
      }
    } catch {
      // Ignore sessionStorage errors
    }
    updateLockButtonUI();
  }

  function updateLockButtonUI() {
    lockAdminBtn.hidden = !(state.apiAvailable && getStoredAdminPin());
  }

  function handleLockAdmin() {
    setStoredAdminPin("");
    if (state.editingRecordId) {
      state.editingRecordId = null;
      state.editingDraft = null;
      renderRecordsList();
    }
    showStatus(recordStatusEl, t("pin.locked"));
  }

  async function apiAdminRequest(body, pin) {
    try {
      const res = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Pin": pin,
        },
        body: JSON.stringify({ ...body, pin }),
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: { code: "NETWORK_ERROR" } };
    }
  }

  function closePinDialog() {
    pendingPinAction = null;
    pinErrorEl.hidden = true;
    pinErrorEl.textContent = "";
    pinInputEl.value = "";
    pinSubmitBtn.disabled = false;
    pinSubmitBtn.textContent = t("pin.unlock");
    if (typeof pinDialogEl.close === "function") {
      pinDialogEl.close();
    } else {
      pinDialogEl.removeAttribute("open");
    }
  }

  function openPinDialog(onUnlocked) {
    pendingPinAction = onUnlocked;
    pinErrorEl.hidden = true;
    pinErrorEl.textContent = "";
    pinInputEl.value = "";
    pinSubmitBtn.disabled = false;
    pinSubmitBtn.textContent = t("pin.unlock");
    if (typeof pinDialogEl.showModal === "function") {
      pinDialogEl.showModal();
    } else {
      pinDialogEl.setAttribute("open", "");
    }
    if (typeof pinInputEl.focus === "function") {
      pinInputEl.focus();
    }
  }

  async function handlePinFormSubmit(event) {
    event.preventDefault();
    const pin = pinInputEl.value.trim();
    if (!pin) {
      pinErrorEl.textContent = t("pin.required");
      pinErrorEl.hidden = false;
      return;
    }

    pinErrorEl.hidden = true;
    pinSubmitBtn.disabled = true;
    pinSubmitBtn.textContent = t("pin.verifying");

    const res = await apiAdminRequest({ action: "verify_pin" }, pin);

    pinSubmitBtn.disabled = false;
    pinSubmitBtn.textContent = t("pin.unlock");

    if (res.ok && res.data && res.data.valid) {
      setStoredAdminPin(pin);
      const action = pendingPinAction;
      closePinDialog();
      showStatus(recordStatusEl, t("pin.unlocked"));
      if (typeof action === "function") {
        action();
      }
      return;
    }

    if (res.data && res.data.code === "PIN_NOT_CONFIGURED") {
      state.pinConfigured = false;
      closePinDialog();
      showStatus(recordStatusEl, t("record.pinNotConfigured"), { isError: true });
      return;
    }

    pinErrorEl.textContent =
      res.status === 401 ? t("pin.invalid") : t("pin.networkError");
    pinErrorEl.hidden = false;
    pinInputEl.value = "";
    if (typeof pinInputEl.focus === "function") {
      pinInputEl.focus();
    }
  }

  function requireAdminAccess(callback) {
    // Offline / local-only mode: allow direct local editing & deletion
    if (!state.apiAvailable) {
      callback();
      return;
    }
    if (!state.pinConfigured) {
      showStatus(recordStatusEl, t("record.pinNotConfigured"), { isError: true });
      return;
    }
    if (getStoredAdminPin()) {
      callback();
      return;
    }
    openPinDialog(callback);
  }

  function startEditingRecord(record) {
    state.editingRecordId = record.id;
    state.editingDraft = {
      id: record.id,
      filename: record.filename,
      date: record.date,
      recordedAt: record.recordedAt,
      rate: record.rate,
      players: [...record.players],
      rounds: record.rounds.map((row) => row.map((v) => String(v))),
    };
    renderRecordsList();
  }

  function cancelEditingRecord() {
    state.editingRecordId = null;
    state.editingDraft = null;
    renderRecordsList();
  }

  async function saveEditingRecord() {
    const draft = state.editingDraft;
    if (!draft) return;

    const cleanRounds = draft.rounds
      .map((row) =>
        row.map((val) => {
          const n = Number(val);
          return Number.isNaN(n) ? 0 : formatNumber(n);
        })
      )
      .filter(isPlayedRound);

    if (cleanRounds.length === 0) {
      showStatus(recordStatusEl, t("record.editEmptyError"), { isError: true });
      return;
    }

    const updatedCandidate = normalizeRecord({
      ...draft,
      players: draft.players.map((p, idx) => p.trim() || `Player ${idx + 1}`),
      rate: Number.isFinite(Number(draft.rate)) ? Number(draft.rate) : 1,
      rounds: cleanRounds,
    });

    if (!updatedCandidate) {
      showStatus(recordStatusEl, t("record.editEmptyError"), { isError: true });
      return;
    }

    if (state.apiAvailable) {
      const pin = getStoredAdminPin();
      const res = await apiAdminRequest(
        { action: "update", record: updatedCandidate },
        pin
      );

      if (res.status === 401) {
        setStoredAdminPin("");
        openPinDialog(() => saveEditingRecord());
        return;
      }
      if (!res.ok) {
        showStatus(
          recordStatusEl,
          (res.data && res.data.error) || t("record.saveFailed"),
          { isError: true }
        );
        return;
      }

      const saved = normalizeRecord(res.data.record) || updatedCandidate;
      state.records = sortRecordsDesc(
        state.records.map((r) => (r.id === saved.id ? saved : r))
      );
    } else {
      state.records = sortRecordsDesc(
        state.records.map((r) =>
          r.id === updatedCandidate.id ? updatedCandidate : r
        )
      );
    }

    state.editingRecordId = null;
    state.editingDraft = null;
    saveRecordsToStorage();
    renderRecordsList();
    renderStatistics();
    showStatus(recordStatusEl, t("record.updated"));
  }

  async function performDeleteRecord(recordId) {
    armedDeleteId = null;
    if (armedDeleteTimer) {
      clearTimeout(armedDeleteTimer);
      armedDeleteTimer = null;
    }

    if (state.apiAvailable) {
      const pin = getStoredAdminPin();
      const res = await apiAdminRequest(
        { action: "delete", id: recordId },
        pin
      );

      if (res.status === 401) {
        setStoredAdminPin("");
        openPinDialog(() => performDeleteRecord(recordId));
        return;
      }
      if (!res.ok) {
        showStatus(
          recordStatusEl,
          (res.data && res.data.error) || t("record.deleteFailed"),
          { isError: true }
        );
        return;
      }
    }

    state.records = state.records.filter((r) => r.id !== recordId);
    if (state.editingRecordId === recordId) {
      state.editingRecordId = null;
      state.editingDraft = null;
    }
    saveRecordsToStorage();
    renderRecordsList();
    renderStatistics();
    showStatus(recordStatusEl, t("record.deleted"));
  }

  function handleDeleteRecordClick(record, deleteBtn) {
    requireAdminAccess(() => {
      if (armedDeleteId === record.id) {
        performDeleteRecord(record.id);
        return;
      }

      armedDeleteId = record.id;
      if (armedDeleteTimer) clearTimeout(armedDeleteTimer);
      deleteBtn.classList.add("is-confirming");
      deleteBtn.textContent = t("record.confirmDelete");

      armedDeleteTimer = setTimeout(() => {
        armedDeleteId = null;
        deleteBtn.classList.remove("is-confirming");
        deleteBtn.textContent = t("record.delete");
      }, 3500);
    });
  }

  function buildRecordEditForm(draft) {
    const container = document.createElement("div");

    // Top edit bar: Date + Rate
    const toolbar = document.createElement("div");
    toolbar.className = "record-edit-toolbar";

    const dateField = document.createElement("label");
    dateField.className = "record-edit-field";
    dateField.textContent = t("stats.colDate");
    const dateInput = document.createElement("input");
    dateInput.type = "date";
    dateInput.className = "input record-edit-date-input";
    dateInput.value = draft.date;
    dateInput.addEventListener("input", (e) => {
      draft.date = e.target.value;
    });
    dateField.appendChild(dateInput);

    const rateField = document.createElement("label");
    rateField.className = "record-edit-field";
    rateField.textContent = t("scoreboard.rateLabel");
    const rateWrap = document.createElement("span");
    rateWrap.className = "rate-input-wrap";
    const sym = document.createElement("span");
    sym.className = "rate-symbol";
    sym.textContent = "$";
    const editRateInput = document.createElement("input");
    editRateInput.type = "number";
    editRateInput.step = "0.5";
    editRateInput.setAttribute("inputmode", "decimal");
    editRateInput.className = "input rate-input";
    editRateInput.value = String(draft.rate);
    rateWrap.append(sym, editRateInput);
    rateField.appendChild(rateWrap);

    toolbar.append(dateField, rateField);
    container.appendChild(toolbar);

    // Editable score table
    const wrapper = document.createElement("div");
    wrapper.className = "table-wrapper";
    const table = document.createElement("table");
    table.className = "score-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    const roundTh = document.createElement("th");
    roundTh.scope = "col";
    roundTh.className = "round-col-head";
    roundTh.textContent = t("scoreboard.roundHeader");
    headRow.appendChild(roundTh);

    draft.players.forEach((playerName, pIdx) => {
      const th = document.createElement("th");
      th.scope = "col";
      const pInput = document.createElement("input");
      pInput.type = "text";
      pInput.className = "record-edit-player-input";
      pInput.value = playerName;
      pInput.addEventListener("input", (e) => {
        draft.players[pIdx] = e.target.value;
        refreshLiveEditPreview();
      });
      th.appendChild(pInput);
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");

    function appendEditRow(rIdx) {
      const tr = document.createElement("tr");
      const rTd = document.createElement("td");
      rTd.className = "round-col-cell";
      rTd.textContent = rIdx + 1;
      tr.appendChild(rTd);

      for (let pIdx = 0; pIdx < draft.players.length; pIdx++) {
        const td = document.createElement("td");
        const inp = document.createElement("input");
        inp.type = "number";
        inp.setAttribute("inputmode", "numeric");
        inp.className = "input score-input";
        inp.value = draft.rounds[rIdx][pIdx];
        inp.addEventListener("focus", () => {
          if (typeof inp.select === "function") inp.select();
        });
        inp.addEventListener("input", (e) => {
          draft.rounds[rIdx][pIdx] = e.target.value;
          refreshLiveEditPreview();
        });
        td.appendChild(inp);
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    }

    for (let rIdx = 0; rIdx < draft.rounds.length; rIdx++) {
      appendEditRow(rIdx);
    }

    const tfoot = document.createElement("tfoot");
    tfoot.className = "score-table-footer";
    const totalsTr = document.createElement("tr");
    const totalLabel = document.createElement("td");
    totalLabel.className = "round-col-cell";
    totalLabel.textContent = t("scoreboard.totalRow");
    totalsTr.appendChild(totalLabel);

    const paymentsTr = document.createElement("tr");
    const netLabel = document.createElement("td");
    netLabel.className = "round-col-cell";
    netLabel.textContent = t("scoreboard.netRow");
    paymentsTr.appendChild(netLabel);

    const editTotalCells = [];
    const editPaymentCells = [];
    for (let i = 0; i < draft.players.length; i++) {
      const tTd = document.createElement("td");
      totalsTr.appendChild(tTd);
      editTotalCells.push(tTd);

      const pTd = document.createElement("td");
      pTd.className = "payment-cell";
      paymentsTr.appendChild(pTd);
      editPaymentCells.push(pTd);
    }

    tfoot.append(totalsTr, paymentsTr);
    table.append(thead, tbody, tfoot);
    wrapper.appendChild(table);
    container.appendChild(wrapper);

    const settlementSlot = document.createElement("div");
    container.appendChild(settlementSlot);

    function refreshLiveEditPreview() {
      const numPlayers = draft.players.length;
      const totals = Array(numPlayers).fill(0);
      draft.rounds.forEach((row) => {
        for (let i = 0; i < numPlayers; i++) {
          const n = Number(row[i]);
          totals[i] += Number.isNaN(n) ? 0 : n;
        }
      });
      const cleanTotals = totals.map(formatNumber);
      const rateVal = Number(draft.rate);
      const payments = calculatePayments(
        cleanTotals,
        Number.isNaN(rateVal) ? 0 : rateVal
      );

      for (let i = 0; i < numPlayers; i++) {
        editTotalCells[i].textContent = cleanTotals[i];
        editPaymentCells[i].textContent = formatEarnings(payments[i]);
        editPaymentCells[i].className = "payment-cell";
        if (payments[i] > 0) editPaymentCells[i].classList.add("is-positive");
        else if (payments[i] < 0) editPaymentCells[i].classList.add("is-negative");
      }

      const displayNames = draft.players.map(
        (name, idx) => name.trim() || t("players.label", { num: idx + 1 })
      );
      settlementSlot.textContent = "";
      settlementSlot.appendChild(buildSettlementElement(displayNames, payments));
    }

    editRateInput.addEventListener("input", (e) => {
      const n = Number(e.target.value);
      draft.rate = Number.isNaN(n) ? 0 : n;
      refreshLiveEditPreview();
    });

    refreshLiveEditPreview();

    // Edit action buttons
    const actions = document.createElement("div");
    actions.className = "record-details-actions";

    const addRoundBtn = document.createElement("button");
    addRoundBtn.type = "button";
    addRoundBtn.className = "btn btn-outline btn-sm";
    addRoundBtn.textContent = t("record.addRound");
    addRoundBtn.addEventListener("click", () => {
      const newIdx = draft.rounds.length;
      draft.rounds.push(Array(draft.players.length).fill("0"));
      appendEditRow(newIdx);
    });

    const rightGroup = document.createElement("div");
    rightGroup.className = "record-actions-group";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn btn-outline btn-sm";
    cancelBtn.textContent = t("record.cancel");
    cancelBtn.addEventListener("click", cancelEditingRecord);

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btn-primary btn-sm";
    saveBtn.textContent = t("record.saveChanges");
    saveBtn.addEventListener("click", () => saveEditingRecord());

    rightGroup.append(cancelBtn, saveBtn);
    actions.append(addRoundBtn, rightGroup);
    container.appendChild(actions);

    return container;
  }

  // Export / Import JSON & Copy Summary
  function downloadJsonFile(data, filename) {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function buildTextSummary(record) {
    const header = `${t("brand")} (${formatShortDate(record)}) · ${t("record.metaRate", {
      rate: record.rate,
    })}`;
    const lines = record.players.map(
      (name, idx) =>
        `• ${name}: ${record.totals[idx]} pts (${formatEarnings(record.payments[idx])})`
    );
    const transfers = computeSettlements(record.players, record.payments);
    const settleLines =
      transfers.length > 0
        ? [
            "",
            `${t("settlement.title")}:`,
            ...transfers.map((tr) =>
              `→ ${t("settlement.transfer", {
                from: tr.from,
                to: tr.to,
                amount: tr.amount,
              })}`
            ),
          ]
        : [];
    return [header, ...lines, ...settleLines].join("\n");
  }

  async function handleCopyRecordSummary(record) {
    const summaryText = buildTextSummary(record);
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(summaryText);
        showStatus(recordStatusEl, t("status.copiedSummary"));
      } else {
        showStatus(recordStatusEl, t("status.copyFailed"), { isError: true });
      }
    } catch {
      showStatus(recordStatusEl, t("status.copyFailed"), { isError: true });
    }
  }

  function handleExportJson() {
    if (state.records.length === 0) return;
    const { isoDate } = getLocalDateParts();
    downloadJsonFile(state.records, `rummikub-records-${isoDate}.json`);
    showStatus(
      settingsStatusEl,
      t("settings.exported", { count: state.records.length })
    );
  }

  async function handleImportJsonFiles(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (files.length === 0) return;

    const imported = [];
    let failedFiles = 0;

    for (const file of files) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          imported.push(...parsed);
        } else if (parsed && typeof parsed === "object") {
          imported.push({ ...parsed, filename: parsed.filename || file.name });
        } else {
          failedFiles += 1;
        }
      } catch {
        failedFiles += 1;
      }
    }

    const validItems = imported.map(normalizeRecord).filter(Boolean);
    if (validItems.length === 0) {
      showStatus(settingsStatusEl, t("settings.noValidImport"), {
        isError: true,
      });
      return;
    }

    const added = mergeRecords(validItems);
    const message =
      failedFiles > 0
        ? t("settings.importedWithSkipped", {
            count: validItems.length,
            added,
            skipped: failedFiles,
          })
        : t("settings.imported", { count: validItems.length, added });

    showStatus(settingsStatusEl, message);
  }

  // Live Scoreboard Calculations & Settlement
  function renderGameSettlement() {
    gameSettlementEl.textContent = "";
    const hasActivity = hasAnyEnteredScore();
    if (!hasActivity) {
      gameSettlementEl.hidden = true;
      return;
    }

    const activePlayers = Array.from({ length: state.numPlayers }, (_, i) =>
      getDisplayName(i)
    );
    const content = buildSettlementElement(activePlayers, state.payments);
    gameSettlementEl.hidden = false;
    while (content.firstChild) {
      gameSettlementEl.appendChild(content.firstChild);
    }
  }

  function renderResults() {
    for (let i = 0; i < state.numPlayers; i++) {
      totalCells[i].textContent = state.totals[i];
      const pay = state.payments[i];
      paymentCells[i].textContent = formatEarnings(pay);
      paymentCells[i].className = "payment-cell";
      if (pay > 0) paymentCells[i].classList.add("is-positive");
      else if (pay < 0) paymentCells[i].classList.add("is-negative");
    }
    renderGameSettlement();
  }

  function recalculateLive() {
    state.totals = computeTotalsForActivePlayers();
    state.payments = calculatePayments(state.totals, state.rate);
    renderResults();
  }

  function handleCalculate() {
    recalculateLive();
    const tfoot = totalsRowEl.parentNode;
    if (tfoot && tfoot.classList) {
      tfoot.classList.remove("is-flash");
      // Force reflow when in a real browser
      void tfoot.offsetWidth;
      tfoot.classList.add("is-flash");
    }
  }

  function handleRateChange() {
    const val = Number(rateInput.value);
    state.rate = Number.isNaN(val) ? 0 : val;
    recalculateLive();
    saveDraftToStorage();
  }

  function handleAddGame() {
    const gameIndex = state.numGames;
    state.numGames += 1;
    state.scores.push(Array(MAX_PLAYERS).fill("0"));

    const { tr, rowInputs } = createScoreRow(gameIndex);
    scoreRowsBodyEl.appendChild(tr);
    scoreInputs.push(rowInputs);
    saveDraftToStorage();
  }

  function disarmReset() {
    state.resetArmed = false;
    if (resetConfirmTimer) {
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = null;
    }
    resetBtn.classList.remove("is-confirming");
    resetBtn.textContent = t("scoreboard.reset");
  }

  function performReset() {
    disarmReset();
    state.numGames = DEFAULT_GAMES;
    state.scores = createEmptyScores(DEFAULT_GAMES);
    state.totals = Array(state.numPlayers).fill(0);
    state.payments = Array(state.numPlayers).fill(0);
    clearDraftFromStorage();
    renderScoreboardTable();
  }

  function handleResetClick() {
    if (!hasAnyEnteredScore() || state.resetArmed) {
      performReset();
      return;
    }

    state.resetArmed = true;
    resetBtn.classList.add("is-confirming");
    resetBtn.textContent = t("scoreboard.confirmReset");
    resetConfirmTimer = setTimeout(() => {
      disarmReset();
    }, 3500);
  }

  async function handleRecordGame() {
    const now = new Date();
    const { isoDate, stamp } = getLocalDateParts(now);

    const rounds = Array.from({ length: state.numGames }, (_, game) =>
      Array.from({ length: state.numPlayers }, (_, player) => {
        const val = Number(state.scores[game][player]);
        return Number.isNaN(val) ? 0 : formatNumber(val);
      })
    ).filter(isPlayedRound);

    if (rounds.length === 0) {
      showStatus(gameStatusEl, t("status.enterOneScore"), { isError: true });
      return;
    }

    const totals = computeTotalsForActivePlayers();
    const payments = calculatePayments(totals, state.rate);
    const players = Array.from({ length: state.numPlayers }, (_, i) =>
      getDisplayName(i)
    );

    const record = {
      id: stamp,
      filename: `rummikub-${stamp}.json`,
      date: isoDate,
      recordedAt: now.toISOString(),
      numPlayers: state.numPlayers,
      players,
      rate: state.rate,
      rounds,
      totals,
      payments,
    };

    state.records.unshift(record);
    state.records = sortRecordsDesc(state.records);
    saveRecordsToStorage();
    renderRecordsList();
    renderStatistics();

    // Clear scores immediately to a fresh table while keeping player names, count, and rate
    performReset();

    if (state.apiAvailable) {
      const savedDb = await postRecordsToApi([record]);
      if (savedDb) {
        showStatus(gameStatusEl, t("status.savedMysql"));
      } else {
        showStatus(gameStatusEl, t("status.savedLocalMysqlFail"), {
          isError: true,
        });
      }
    } else {
      showStatus(gameStatusEl, t("status.savedLocal"));
    }
  }

  function updateTabSelection() {
    tabButtons.forEach((button, count) => {
      const isSelected = count === state.numPlayers;
      button.setAttribute("aria-selected", String(isSelected));
      button.tabIndex = isSelected ? 0 : -1;
    });
  }

  function setPlayerCount(count) {
    if (count < MIN_PLAYERS || count > MAX_PLAYERS || count === state.numPlayers) {
      return;
    }

    state.numPlayers = count;
    updateTabSelection();
    renderPlayersSection();
    renderScoreboardTable();
    recalculateLive();
    saveDraftToStorage();
  }

  function buildPlayerCountTabs() {
    tabsListEl.textContent = "";
    tabButtons.clear();

    for (let count = MIN_PLAYERS; count <= MAX_PLAYERS; count++) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tab-trigger";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(count === state.numPlayers));
      button.dataset.players = String(count);
      button.tabIndex = count === state.numPlayers ? 0 : -1;
      button.textContent = t("players.tabLabel", { count });
      button.setAttribute("aria-label", t("players.tabLabelFull", { count }));

      button.addEventListener("click", () => setPlayerCount(count));
      button.addEventListener("keydown", (event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          const next = count < MAX_PLAYERS ? count + 1 : MIN_PLAYERS;
          setPlayerCount(next);
          tabButtons.get(next).focus();
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          const prev = count > MIN_PLAYERS ? count - 1 : MAX_PLAYERS;
          setPlayerCount(prev);
          tabButtons.get(prev).focus();
        }
      });

      tabButtons.set(count, button);
      tabsListEl.appendChild(button);
    }
  }

  function renderPlayersSection() {
    playersListEl.textContent = "";
    gamePlayerInputs = [];

    for (let i = 0; i < state.numPlayers; i++) {
      const row = document.createElement("div");
      row.className = "player-row";

      const label = document.createElement("label");
      label.className = "player-label";
      label.htmlFor = `player-${i}`;
      label.textContent = t("players.label", { num: i + 1 });

      const input = document.createElement("input");
      input.id = `player-${i}`;
      input.type = "text";
      input.className = "input";
      input.placeholder = t("players.placeholder");
      input.value = state.playerNames[i];

      input.addEventListener("input", (event) => {
        updatePlayerName(i, event.target.value, "game");
      });

      row.append(label, input);
      playersListEl.appendChild(row);
      gamePlayerInputs.push(input);
    }
  }

  function renderSettingsPlayersSection() {
    settingsPlayersListEl.textContent = "";
    settingsPlayerInputs = [];

    for (let i = 0; i < MAX_PLAYERS; i++) {
      const row = document.createElement("div");
      row.className = "player-row";

      const label = document.createElement("label");
      label.className = "player-label";
      label.htmlFor = `settings-player-${i}`;
      label.textContent = t("players.label", { num: i + 1 });

      const input = document.createElement("input");
      input.id = `settings-player-${i}`;
      input.type = "text";
      input.className = "input";
      input.placeholder = t("settings.playerPlaceholder");
      input.value = state.playerNames[i];

      input.addEventListener("input", (event) => {
        updatePlayerName(i, event.target.value, "settings");
      });

      row.append(label, input);
      settingsPlayersListEl.appendChild(row);
      settingsPlayerInputs.push(input);
    }
  }

  function createScoreRow(gameIndex) {
    const tr = document.createElement("tr");
    const rowInputs = [];

    const roundTd = document.createElement("td");
    roundTd.className = "round-col-cell";
    roundTd.textContent = gameIndex + 1;
    tr.appendChild(roundTd);

    for (let player = 0; player < state.numPlayers; player++) {
      const td = document.createElement("td");
      const input = document.createElement("input");
      input.type = "number";
      input.setAttribute("inputmode", "numeric");
      input.className = "input score-input";
      input.placeholder = "0";
      input.value = state.scores[gameIndex][player];
      input.setAttribute(
        "aria-label",
        t("scoreboard.scoreAria", { game: gameIndex + 1, player: player + 1 })
      );

      input.addEventListener("focus", () => {
        if (typeof input.select === "function") {
          input.select();
        }
      });

      input.addEventListener("input", (event) => {
        state.scores[gameIndex][player] = event.target.value;
        if (state.resetArmed) disarmReset();
        recalculateLive();
        saveDraftToStorage();
      });

      td.appendChild(input);
      tr.appendChild(td);
      rowInputs.push(input);
    }

    return { tr, rowInputs };
  }

  function renderScoreboardTable() {
    headerRowEl.textContent = "";
    scoreRowsBodyEl.textContent = "";
    totalsRowEl.textContent = "";
    paymentsRowEl.textContent = "";

    headerCells = [];
    totalCells = [];
    paymentCells = [];
    scoreInputs = [];

    // Round column header
    const roundTh = document.createElement("th");
    roundTh.scope = "col";
    roundTh.className = "round-col-head";
    roundTh.textContent = t("scoreboard.roundHeader");
    headerRowEl.appendChild(roundTh);

    // Player header cells
    for (let i = 0; i < state.numPlayers; i++) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = getDisplayName(i);
      headerRowEl.appendChild(th);
      headerCells.push(th);
    }

    // Score input rows
    for (let game = 0; game < state.numGames; game++) {
      const { tr, rowInputs } = createScoreRow(game);
      scoreRowsBodyEl.appendChild(tr);
      scoreInputs.push(rowInputs);
    }

    // Footer row labels
    const totalLabelTd = document.createElement("td");
    totalLabelTd.className = "round-col-cell";
    totalLabelTd.textContent = t("scoreboard.totalRow");
    totalsRowEl.appendChild(totalLabelTd);

    const netLabelTd = document.createElement("td");
    netLabelTd.className = "round-col-cell";
    netLabelTd.textContent = t("scoreboard.netRow");
    paymentsRowEl.appendChild(netLabelTd);

    // Footer value cells (Totals and Payments)
    for (let i = 0; i < state.numPlayers; i++) {
      const totalTd = document.createElement("td");
      totalsRowEl.appendChild(totalTd);
      totalCells.push(totalTd);

      const paymentTd = document.createElement("td");
      paymentTd.className = "payment-cell";
      paymentsRowEl.appendChild(paymentTd);
      paymentCells.push(paymentTd);
    }

    recalculateLive();
  }

  function buildRecordTable(record) {
    const wrapper = document.createElement("div");
    wrapper.className = "table-wrapper";

    const table = document.createElement("table");
    table.className = "score-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    const roundTh = document.createElement("th");
    roundTh.scope = "col";
    roundTh.className = "round-col-head";
    roundTh.textContent = t("scoreboard.roundHeader");
    headRow.appendChild(roundTh);

    record.players.forEach((playerName) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = playerName;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    record.rounds.forEach((roundScores, rIdx) => {
      const tr = document.createElement("tr");
      const rTd = document.createElement("td");
      rTd.className = "round-col-cell";
      rTd.textContent = rIdx + 1;
      tr.appendChild(rTd);

      roundScores.forEach((score) => {
        const td = document.createElement("td");
        td.textContent = score;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    const tfoot = document.createElement("tfoot");
    tfoot.className = "score-table-footer";

    const totalsTr = document.createElement("tr");
    const totalLabel = document.createElement("td");
    totalLabel.className = "round-col-cell";
    totalLabel.textContent = t("scoreboard.totalRow");
    totalsTr.appendChild(totalLabel);
    record.totals.forEach((total) => {
      const td = document.createElement("td");
      td.textContent = total;
      totalsTr.appendChild(td);
    });

    const paymentsTr = document.createElement("tr");
    const netLabel = document.createElement("td");
    netLabel.className = "round-col-cell";
    netLabel.textContent = t("scoreboard.netRow");
    paymentsTr.appendChild(netLabel);
    record.payments.forEach((payment) => {
      const td = document.createElement("td");
      td.className = "payment-cell";
      if (payment > 0) td.classList.add("is-positive");
      else if (payment < 0) td.classList.add("is-negative");
      td.textContent = formatEarnings(payment);
      paymentsTr.appendChild(td);
    });

    tfoot.append(totalsTr, paymentsTr);
    table.append(thead, tbody, tfoot);
    wrapper.appendChild(table);
    return wrapper;
  }

  function renderRecordsList() {
    exportJsonBtn.disabled = state.records.length === 0;
    recordsListEl.textContent = "";

    if (state.records.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = t("record.empty");
      recordsListEl.appendChild(empty);
      return;
    }

    state.records.forEach((record) => {
      const isEditing = state.editingRecordId === record.id && state.editingDraft;
      const details = document.createElement("details");
      details.className = "record-item";
      if (isEditing) {
        details.open = true;
        details.setAttribute("open", "");
      }

      const summary = document.createElement("summary");
      summary.className = "record-summary";

      const summaryTop = document.createElement("div");
      summaryTop.className = "record-summary-top";

      const summaryInfo = document.createElement("div");
      summaryInfo.className = "record-summary-info";

      const dateLabel = document.createElement("span");
      dateLabel.className = "record-date-label";
      dateLabel.textContent = formatRecordTimestamp(record);

      const playersMeta = t("record.metaPlayers", { count: record.players.length });
      const gamesMeta =
        record.rounds.length === 1
          ? t("record.metaGameOne")
          : t("record.metaGamesMany", { count: record.rounds.length });
      const rateMeta = t("record.metaRate", { rate: record.rate });

      const metaLabel = document.createElement("span");
      metaLabel.className = "record-meta-label";
      metaLabel.textContent = `${playersMeta} · ${gamesMeta} · ${rateMeta}`;

      summaryInfo.append(dateLabel, metaLabel);

      const chevron = document.createElement("span");
      chevron.className = "record-chevron";
      chevron.setAttribute("aria-hidden", "true");
      chevron.textContent = "▸";

      summaryTop.append(summaryInfo, chevron);

      const chips = document.createElement("div");
      chips.className = "record-chips";

      record.players.forEach((playerName, i) => {
        const chip = document.createElement("span");
        chip.className = "record-chip";

        const nameSpan = document.createElement("span");
        nameSpan.className = "record-chip-name";
        nameSpan.textContent = playerName;

        const pay = record.payments[i];
        const paySpan = document.createElement("span");
        paySpan.className = "record-chip-pay";
        if (pay > 0) paySpan.classList.add("is-positive");
        else if (pay < 0) paySpan.classList.add("is-negative");
        paySpan.textContent = formatEarnings(pay);

        chip.append(nameSpan, paySpan);
        chips.appendChild(chip);
      });

      summary.append(summaryTop, chips);

      const detailsBody = document.createElement("div");
      detailsBody.className = "record-details";

      if (isEditing) {
        detailsBody.appendChild(buildRecordEditForm(state.editingDraft));
      } else {
        detailsBody.appendChild(buildRecordTable(record));
        detailsBody.appendChild(
          buildSettlementElement(record.players, record.payments)
        );

        const actions = document.createElement("div");
        actions.className = "record-details-actions";

        const leftGroup = document.createElement("div");
        leftGroup.className = "record-actions-group";

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "btn btn-outline btn-sm";
        copyBtn.textContent = t("record.copySummary");
        copyBtn.addEventListener("click", () => handleCopyRecordSummary(record));

        const downloadBtn = document.createElement("button");
        downloadBtn.type = "button";
        downloadBtn.className = "btn btn-outline btn-sm";
        downloadBtn.textContent = t("record.downloadJson");
        downloadBtn.addEventListener("click", () => {
          downloadJsonFile(record, record.filename);
        });
        leftGroup.append(copyBtn, downloadBtn);

        const rightGroup = document.createElement("div");
        rightGroup.className = "record-actions-group";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn btn-outline btn-sm";
        editBtn.textContent = t("record.edit");
        editBtn.addEventListener("click", () => {
          requireAdminAccess(() => startEditingRecord(record));
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn btn-destructive-outline btn-sm";
        deleteBtn.textContent = t("record.delete");
        deleteBtn.addEventListener("click", () => {
          handleDeleteRecordClick(record, deleteBtn);
        });
        rightGroup.append(editBtn, deleteBtn);

        actions.append(leftGroup, rightGroup);
        detailsBody.appendChild(actions);
      }

      details.append(summary, detailsBody);
      recordsListEl.appendChild(details);
    });
  }

  function getFilteredRecordsForStats() {
    if (state.statsTimeFilter === "all") return state.records;
    const { isoDate } = getLocalDateParts();
    const prefix =
      state.statsTimeFilter === "month" ? isoDate.slice(0, 7) : isoDate.slice(0, 4);
    return state.records.filter((record) => {
      const recDate = record.date || (record.recordedAt ? record.recordedAt.slice(0, 10) : "");
      return recDate.startsWith(prefix);
    });
  }

  function computePlayerStatistics(records) {
    const byKey = new Map();

    // records is sorted newest-first, so the first seen spelling is the most recent
    records.forEach((record) => {
      record.players.forEach((rawName, idx) => {
        const displayName = String(rawName ?? "").trim().replace(/\s+/g, " ");
        if (!displayName) return;
        const key = displayName.toLowerCase();
        const payment = formatNumber(Number(record.payments[idx]) || 0);
        const totalScore = Number(record.totals[idx]) || 0;
        const roundScores = record.rounds.map((row) => Number(row[idx]) || 0);
        const isWin = payment > 0 ? 1 : 0;

        const gameEntry = {
          recordId: record.id,
          dateLabel: formatShortDate(record),
          compactDate: formatCompactDate(record),
          totalScore: formatNumber(totalScore),
          roundScores,
          rate: record.rate,
          earnings: payment,
        };

        const existing = byKey.get(key);
        if (existing) {
          existing.gamesPlayed += 1;
          existing.wins += isWin;
          existing.totalEarnings = formatNumber(existing.totalEarnings + payment);
          if (payment > existing.bestSession.earnings) {
            existing.bestSession = gameEntry;
          }
          if (payment < existing.worstSession.earnings) {
            existing.worstSession = gameEntry;
          }
          existing.games.push(gameEntry);
        } else {
          byKey.set(key, {
            key,
            name: displayName,
            gamesPlayed: 1,
            wins: isWin,
            totalEarnings: payment,
            bestSession: gameEntry,
            worstSession: gameEntry,
            games: [gameEntry],
          });
        }
      });
    });

    return Array.from(byKey.values()).map((entry) => ({
      ...entry,
      winRate: Math.round((entry.wins / entry.gamesPlayed) * 100),
    }));
  }

  function selectStatsPlayer(playerKey) {
    state.selectedStatsPlayerKey =
      state.selectedStatsPlayerKey === playerKey ? null : playerKey;
    renderStatistics();

    if (
      state.selectedStatsPlayerKey &&
      typeof playerHistoryPanelEl.scrollIntoView === "function"
    ) {
      playerHistoryPanelEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  }

  function formatCompactDate(record) {
    const parsed = record.recordedAt ? new Date(record.recordedAt) : null;
    if (parsed && !Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(i18n.getLocale(), {
        month: "short",
        day: "numeric",
      });
    }
    return record.date ? record.date.slice(5) : "";
  }

  function renderPlayerTrendChart(selected, rowByRecordId) {
    playerHistoryChartEl.textContent = "";

    // Build chronological points starting from $0 origin so even 1 game draws a slope
    const chronological = [...selected.games].reverse();
    let running = 0;
    const points = [
      {
        isStart: true,
        recordId: null,
        shortDate: t("stats.chartStart"),
        fullDate: t("stats.chartStart"),
        delta: 0,
        cumulative: 0,
      },
    ];

    chronological.forEach((game) => {
      running = formatNumber(running + game.earnings);
      points.push({
        isStart: false,
        recordId: game.recordId,
        shortDate: game.compactDate || game.dateLabel,
        fullDate: game.dateLabel,
        delta: game.earnings,
        cumulative: running,
      });
    });

    const header = document.createElement("div");
    header.className = "trend-chart-header";

    const title = document.createElement("p");
    title.className = "trend-chart-title";
    title.textContent = t("stats.chartTitle");

    const readout = document.createElement("div");
    readout.className = "trend-chart-readout";

    header.append(title, readout);
    playerHistoryChartEl.appendChild(header);

    // SVG dimensions and coordinate scales
    const width = 600;
    const height = 195;
    const padLeft = 56;
    const padRight = 22;
    const padTop = 18;
    const padBottom = 30;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values = points.map((p) => p.cumulative);
    let rawMin = Math.min(0, ...values);
    let rawMax = Math.max(0, ...values);
    if (rawMin === rawMax) {
      rawMin = -10;
      rawMax = 10;
    }
    const span = rawMax - rawMin;
    const yMin = rawMin - span * 0.14;
    const yMax = rawMax + span * 0.14;

    const xAt = (idx) =>
      padLeft + (idx / Math.max(1, points.length - 1)) * plotW;
    const yAt = (val) =>
      padTop + ((yMax - val) / (yMax - yMin)) * plotH;

    const zeroY = yAt(0);
    const finalVal = points[points.length - 1].cumulative;
    const trendTone =
      finalVal > 0 ? "is-positive" : finalVal < 0 ? "is-negative" : "";

    const svg = createSvgEl("svg", {
      class: "trend-chart-svg",
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": t("stats.chartAria", { name: selected.name }),
    });

    // Horizontal gridlines & Y-axis labels (top, $0, bottom)
    const yTicks = [];
    if (rawMax > 0) yTicks.push(rawMax);
    yTicks.push(0);
    if (rawMin < 0) yTicks.push(rawMin);

    yTicks.forEach((tickVal) => {
      const ty = Number(yAt(tickVal).toFixed(1));
      svg.appendChild(
        createSvgEl("line", {
          x1: padLeft,
          y1: ty,
          x2: width - padRight,
          y2: ty,
          class: tickVal === 0 ? "trend-zero-line" : "trend-grid-line",
        })
      );
      const label = createSvgEl("text", {
        x: padLeft - 8,
        y: Number((ty + 4).toFixed(1)),
        "text-anchor": "end",
        class: "trend-axis-label",
      });
      label.textContent = formatEarnings(tickVal);
      svg.appendChild(label);
    });

    // Build polyline & area paths anchored to the $0 baseline
    const coords = points.map((p, i) => ({
      x: Number(xAt(i).toFixed(1)),
      y: Number(yAt(p.cumulative).toFixed(1)),
      point: p,
    }));

    const lineD = coords
      .map((c, i) => `${i === 0 ? "M" : "L"}${c.x} ${c.y}`)
      .join(" ");
    const zeroYFixed = Number(zeroY.toFixed(1));
    const areaD = `${lineD} L${coords[coords.length - 1].x} ${zeroYFixed} L${coords[0].x} ${zeroYFixed} Z`;

    svg.appendChild(
      createSvgEl("path", {
        d: areaD,
        class: trendTone ? `trend-area ${trendTone}` : "trend-area",
      })
    );
    svg.appendChild(
      createSvgEl("path", {
        d: lineD,
        class: trendTone ? `trend-line ${trendTone}` : "trend-line",
      })
    );

    // X-axis labels (all labels if <= 5 points, otherwise start / middle / end)
    const labelIndices = new Set([0, points.length - 1]);
    if (points.length <= 5) {
      for (let i = 0; i < points.length; i++) labelIndices.add(i);
    } else {
      labelIndices.add(Math.floor((points.length - 1) / 2));
    }

    Array.from(labelIndices)
      .sort((a, b) => a - b)
      .forEach((idx) => {
        const anchor =
          idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle";
        const xLabel = createSvgEl("text", {
          x: coords[idx].x,
          y: height - 8,
          "text-anchor": anchor,
          class: "trend-axis-label",
        });
        xLabel.textContent = points[idx].shortDate;
        svg.appendChild(xLabel);
      });

    // Origin dot ($0)
    svg.appendChild(
      createSvgEl("circle", {
        cx: coords[0].x,
        cy: coords[0].y,
        r: 3,
        class: "trend-dot-start",
      })
    );

    // Interactive game dots + two-way table row highlighting
    const dotGroupsByRecordId = new Map();
    let activeRecordId = null;

    function updateReadout(pt) {
      readout.textContent = "";
      if (!pt || pt.isStart) {
        const hint = document.createElement("span");
        hint.className = "trend-chart-readout-date";
        hint.textContent = t("stats.chartHint");
        readout.appendChild(hint);
        return;
      }

      const dateSpan = document.createElement("span");
      dateSpan.className = "trend-chart-readout-date";
      dateSpan.textContent = `${pt.fullDate} ·`;

      const deltaSpan = document.createElement("span");
      deltaSpan.className = "trend-chart-readout-val";
      if (pt.delta > 0) deltaSpan.classList.add("is-positive");
      else if (pt.delta < 0) deltaSpan.classList.add("is-negative");
      deltaSpan.textContent = t("stats.chartGameDelta", {
        delta: formatEarnings(pt.delta),
      });

      const sep = document.createElement("span");
      sep.className = "trend-chart-readout-date";
      sep.textContent = "·";

      const cumSpan = document.createElement("span");
      cumSpan.className = "trend-chart-readout-val";
      if (pt.cumulative > 0) cumSpan.classList.add("is-positive");
      else if (pt.cumulative < 0) cumSpan.classList.add("is-negative");
      cumSpan.textContent = t("stats.chartCumulative", {
        total: formatEarnings(pt.cumulative),
      });

      readout.append(dateSpan, deltaSpan, sep, cumSpan);
    }

    function setActivePoint(pt) {
      if (activeRecordId) {
        const prevDot = dotGroupsByRecordId.get(activeRecordId);
        if (prevDot) prevDot.classList.remove("is-active");
        const prevRow = rowByRecordId.get(activeRecordId);
        if (prevRow) prevRow.classList.remove("is-highlighted");
      }

      activeRecordId = pt && pt.recordId ? pt.recordId : null;
      if (activeRecordId) {
        const nextDot = dotGroupsByRecordId.get(activeRecordId);
        if (nextDot) nextDot.classList.add("is-active");
        const nextRow = rowByRecordId.get(activeRecordId);
        if (nextRow) nextRow.classList.add("is-highlighted");
      }
      updateReadout(pt);
    }

    for (let i = 1; i < coords.length; i++) {
      const { x, y, point } = coords[i];
      const dotTone =
        point.delta > 0 ? "is-positive" : point.delta < 0 ? "is-negative" : "";

      const group = createSvgEl("g", {
        class: "trend-dot-group",
        tabindex: "0",
        role: "button",
        "aria-label": `${point.fullDate} ${t("stats.chartGameDelta", {
          delta: formatEarnings(point.delta),
        })} ${t("stats.chartCumulative", {
          total: formatEarnings(point.cumulative),
        })}`,
      });

      group.appendChild(
        createSvgEl("circle", {
          cx: x,
          cy: y,
          r: 14,
          fill: "transparent",
        })
      );
      group.appendChild(
        createSvgEl("circle", {
          cx: x,
          cy: y,
          r: 8,
          class: "trend-dot-halo",
        })
      );
      group.appendChild(
        createSvgEl("circle", {
          cx: x,
          cy: y,
          r: 4.5,
          class: dotTone ? `trend-dot ${dotTone}` : "trend-dot",
        })
      );

      group.addEventListener("click", () => setActivePoint(point));
      group.addEventListener("mouseenter", () => setActivePoint(point));
      group.addEventListener("focus", () => setActivePoint(point));
      group.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setActivePoint(point);
        }
      });

      dotGroupsByRecordId.set(point.recordId, group);
      svg.appendChild(group);

      // Link matching table row hover/click back to chart dot
      const rowEl = rowByRecordId.get(point.recordId);
      if (rowEl) {
        rowEl.addEventListener("mouseenter", () => setActivePoint(point));
        rowEl.addEventListener("click", () => setActivePoint(point));
      }
    }

    playerHistoryChartEl.appendChild(svg);

    // Default readout shows the latest played game
    setActivePoint(points[points.length - 1]);
  }

  function renderPlayerMetrics(selected) {
    playerHistoryMetricsEl.textContent = "";

    const buildMetricCard = (labelText, valueText, subText, toneClass = "") => {
      const card = document.createElement("div");
      card.className = "player-metric-card";

      const label = document.createElement("span");
      label.className = "player-metric-label";
      label.textContent = labelText;

      const value = document.createElement("span");
      value.className = toneClass
        ? `player-metric-value ${toneClass}`
        : "player-metric-value";
      value.textContent = valueText;

      const sub = document.createElement("span");
      sub.className = "player-metric-sub";
      sub.textContent = subText;

      card.append(label, value, sub);
      return card;
    };

    const best = selected.bestSession;
    const worst = selected.worstSession;
    const bestTone =
      best.earnings > 0 ? "is-positive" : best.earnings < 0 ? "is-negative" : "";
    const worstTone =
      worst.earnings > 0 ? "is-positive" : worst.earnings < 0 ? "is-negative" : "";

    playerHistoryMetricsEl.append(
      buildMetricCard(
        t("stats.winRateLabel"),
        `${selected.winRate}%`,
        `${selected.wins}/${selected.gamesPlayed}`
      ),
      buildMetricCard(
        t("stats.bestSession"),
        formatEarnings(best.earnings),
        best.compactDate || best.dateLabel,
        bestTone
      ),
      buildMetricCard(
        t("stats.worstSession"),
        formatEarnings(worst.earnings),
        worst.compactDate || worst.dateLabel,
        worstTone
      )
    );
  }

  function renderPlayerHistoryPanel(stats) {
    const selected = stats.find((s) => s.key === state.selectedStatsPlayerKey);
    playerHistoryMetricsEl.textContent = "";
    playerHistoryChartEl.textContent = "";
    playerHistoryTableContainerEl.textContent = "";

    if (!selected) {
      state.selectedStatsPlayerKey = null;
      playerHistoryPanelEl.hidden = true;
      return;
    }

    playerHistoryPanelEl.hidden = false;
    playerHistoryTitleEl.textContent = t("stats.historyTitle", {
      name: selected.name,
    });
    const earningsText = formatEarnings(selected.totalEarnings);
    playerHistorySubtitleEl.textContent =
      selected.gamesPlayed === 1
        ? t("stats.historySubtitleOne", { earnings: earningsText })
        : t("stats.historySubtitleMany", {
            count: selected.gamesPlayed,
            earnings: earningsText,
          });

    renderPlayerMetrics(selected);

    const wrapper = document.createElement("div");
    wrapper.className = "table-wrapper";

    const table = document.createElement("table");
    table.className = "score-table player-history-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    [
      t("stats.colDate"),
      t("stats.colScore"),
      t("stats.colRate"),
      t("stats.colEarnings"),
    ].forEach((heading) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = heading;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    const rowByRecordId = new Map();
    let sumScores = 0;

    selected.games.forEach((game) => {
      sumScores = formatNumber(sumScores + game.totalScore);
      const tr = document.createElement("tr");
      tr.className = "history-row";

      const dateTd = document.createElement("td");
      dateTd.className = "history-date";
      dateTd.textContent = game.dateLabel;

      const scoreTd = document.createElement("td");
      const scoreTotal = document.createElement("span");
      scoreTotal.className = "history-score-total";
      scoreTotal.textContent = game.totalScore;
      const roundsSub = document.createElement("span");
      roundsSub.className = "history-score-rounds";
      roundsSub.textContent = `(${game.roundScores.join(", ")})`;
      scoreTd.append(scoreTotal, roundsSub);

      const rateTd = document.createElement("td");
      rateTd.className = "history-rate";
      rateTd.textContent = `$${game.rate}`;

      const earningsTd = document.createElement("td");
      earningsTd.className = "leaderboard-earnings";
      if (game.earnings > 0) earningsTd.classList.add("is-positive");
      else if (game.earnings < 0) earningsTd.classList.add("is-negative");
      earningsTd.textContent = formatEarnings(game.earnings);

      tr.append(dateTd, scoreTd, rateTd, earningsTd);
      tbody.appendChild(tr);
      rowByRecordId.set(game.recordId, tr);
    });

    const tfoot = document.createElement("tfoot");
    tfoot.className = "score-table-footer";
    const footRow = document.createElement("tr");

    const labelTd = document.createElement("td");
    labelTd.textContent = t("stats.totalRow", { count: selected.gamesPlayed });

    const totalScoreTd = document.createElement("td");
    totalScoreTd.textContent = sumScores;

    const dashTd = document.createElement("td");
    dashTd.textContent = "—";

    const totalEarnTd = document.createElement("td");
    totalEarnTd.className = "leaderboard-earnings";
    if (selected.totalEarnings > 0) totalEarnTd.classList.add("is-positive");
    else if (selected.totalEarnings < 0) totalEarnTd.classList.add("is-negative");
    totalEarnTd.textContent = formatEarnings(selected.totalEarnings);

    footRow.append(labelTd, totalScoreTd, dashTd, totalEarnTd);
    tfoot.appendChild(footRow);

    table.append(thead, tbody, tfoot);
    wrapper.appendChild(table);
    playerHistoryTableContainerEl.appendChild(wrapper);

    renderPlayerTrendChart(selected, rowByRecordId);
  }

  function setStatsTimeFilter(filter) {
    if (filter !== "all" && filter !== "year" && filter !== "month") return;
    state.statsTimeFilter = filter;
    filterAllBtn.setAttribute("aria-selected", String(filter === "all"));
    filterYearBtn.setAttribute("aria-selected", String(filter === "year"));
    filterMonthBtn.setAttribute("aria-selected", String(filter === "month"));
    renderStatistics();
  }

  function setStatsSort(sortBy) {
    if (sortBy !== "earnings" && sortBy !== "name") return;
    state.statsSortBy = sortBy;
    sortEarningsBtn.setAttribute("aria-selected", String(sortBy === "earnings"));
    sortNameBtn.setAttribute("aria-selected", String(sortBy === "name"));
    renderStatistics();
  }

  function renderStatistics() {
    statsListEl.textContent = "";

    if (state.records.length === 0) {
      statsFilterTabsEl.hidden = true;
      statsSummaryEl.hidden = true;
      statsToolbarEl.hidden = true;
      state.selectedStatsPlayerKey = null;
      playerHistoryPanelEl.hidden = true;
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = t("stats.empty");
      statsListEl.appendChild(empty);
      return;
    }

    statsFilterTabsEl.hidden = false;
    const filteredRecords = getFilteredRecordsForStats();
    const stats = computePlayerStatistics(filteredRecords);

    if (stats.length === 0) {
      statsSummaryEl.hidden = true;
      statsToolbarEl.hidden = true;
      state.selectedStatsPlayerKey = null;
      playerHistoryPanelEl.hidden = true;
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = t("stats.emptyPeriod");
      statsListEl.appendChild(empty);
      return;
    }

    statsSummaryEl.hidden = false;
    statsToolbarEl.hidden = false;

    const byEarnings = [...stats].sort(
      (a, b) =>
        b.totalEarnings - a.totalEarnings ||
        b.gamesPlayed - a.gamesPlayed ||
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    );

    const top = byEarnings[0];
    statTotalGamesEl.textContent = filteredRecords.length;
    statTotalPlayersEl.textContent = stats.length;
    statTopEarnerEl.textContent = `${top.name} (${formatEarnings(top.totalEarnings)})`;

    const sorted =
      state.statsSortBy === "name"
        ? [...stats].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
          )
        : byEarnings;

    const wrapper = document.createElement("div");
    wrapper.className = "table-wrapper";

    const table = document.createElement("table");
    table.className = "score-table leaderboard-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    [
      t("stats.colPlayer"),
      t("stats.colGamesPlayed"),
      t("stats.colTotalEarnings"),
    ].forEach((heading) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = heading;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    sorted.forEach((entry, index) => {
      const isSelected = entry.key === state.selectedStatsPlayerKey;
      const tr = document.createElement("tr");
      tr.className = isSelected ? "leaderboard-row is-selected" : "leaderboard-row";

      const playerTd = document.createElement("td");
      const playerBtn = document.createElement("button");
      playerBtn.type = "button";
      playerBtn.className = "leaderboard-player-btn";
      playerBtn.setAttribute("aria-expanded", String(isSelected));
      playerBtn.addEventListener("click", () => selectStatsPlayer(entry.key));

      if (state.statsSortBy === "earnings") {
        const rankBadge = document.createElement("span");
        let rankClass = "leaderboard-rank";
        if (index === 0) rankClass += " is-gold";
        else if (index === 1) rankClass += " is-silver";
        else if (index === 2) rankClass += " is-bronze";
        rankBadge.className = rankClass;
        rankBadge.textContent = index + 1;
        playerBtn.appendChild(rankBadge);
      }

      const nameSpan = document.createElement("span");
      nameSpan.className = "leaderboard-player-name";
      nameSpan.textContent = entry.name;
      playerBtn.appendChild(nameSpan);

      const arrowSpan = document.createElement("span");
      arrowSpan.className = "leaderboard-player-arrow";
      arrowSpan.setAttribute("aria-hidden", "true");
      arrowSpan.textContent = "›";
      playerBtn.appendChild(arrowSpan);

      playerTd.appendChild(playerBtn);

      const gamesTd = document.createElement("td");
      gamesTd.className = "leaderboard-games";
      const gamesMain = document.createElement("span");
      gamesMain.textContent = entry.gamesPlayed;
      const winSub = document.createElement("span");
      winSub.className = "leaderboard-sub";
      winSub.textContent = t("stats.winRateShort", { rate: entry.winRate });
      gamesTd.append(gamesMain, winSub);

      const earningsTd = document.createElement("td");
      earningsTd.className = "leaderboard-earnings";
      if (entry.totalEarnings > 0) earningsTd.classList.add("is-positive");
      else if (entry.totalEarnings < 0) earningsTd.classList.add("is-negative");

      const earnMain = document.createElement("span");
      earnMain.textContent = formatEarnings(entry.totalEarnings);
      const avgVal = Number((entry.totalEarnings / entry.gamesPlayed).toFixed(1));
      const avgSub = document.createElement("span");
      avgSub.className = "leaderboard-avg";
      avgSub.textContent = t("stats.avgPerGame", { avg: formatEarnings(avgVal) });
      earningsTd.append(earnMain, avgSub);

      tr.append(playerTd, gamesTd, earningsTd);
      tbody.appendChild(tr);
    });

    table.append(thead, tbody);
    wrapper.appendChild(table);
    statsListEl.appendChild(wrapper);

    renderPlayerHistoryPanel(stats);
  }

  function updateLanguageToggleUI() {
    const lang = i18n.getLanguage();
    langEnBtn.setAttribute("aria-selected", String(lang === "en"));
    langZhBtn.setAttribute("aria-selected", String(lang === "zh-Hant"));
  }

  function switchLanguage(lang) {
    i18n.setLanguage(lang);
    updateLanguageToggleUI();
    updatePlayersToggleUI();
    disarmReset();
    renderGameDate();
    buildPlayerCountTabs();
    renderPlayersSection();
    renderSettingsPlayersSection();
    renderScoreboardTable();
    renderRecordsList();
    renderStatistics();
    refreshDbBadge();
    renderRoute({ skipSync: true });
  }

  function getRouteFromHash() {
    const hash = window.location.hash.replace(/^#/, "").toLowerCase();
    return Object.prototype.hasOwnProperty.call(pages, hash) ? hash : "game";
  }

  function renderRoute({ skipSync = false } = {}) {
    const currentRoute = getRouteFromHash();

    Object.entries(pages).forEach(([route, pageEl]) => {
      pageEl.hidden = route !== currentRoute;
    });

    navTabs.forEach((tab) => {
      if (tab.dataset.route === currentRoute) {
        tab.setAttribute("aria-current", "page");
      } else {
        tab.removeAttribute("aria-current");
      }
    });

    document.title = t(ROUTE_TITLE_KEYS[currentRoute] || "title.game");

    if (
      !skipSync &&
      (currentRoute === "record" || currentRoute === "statistics") &&
      state.apiAvailable
    ) {
      syncRecordsWithServer({ silent: true });
    }
  }

  function renderGameDate() {
    const now = new Date();
    const { isoDate } = getLocalDateParts(now);

    gameDateEl.setAttribute("datetime", isoDate);
    gameDateEl.textContent = now.toLocaleDateString(i18n.getLocale(), {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function dismissSplashScreen() {
    const splashEl = document.getElementById("app-splash");
    if (!splashEl) return;

    const isStandalone =
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(display-mode: standalone)").matches) ||
      (typeof window.navigator !== "undefined" &&
        window.navigator.standalone === true);

    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const hideNow = () => {
      splashEl.classList.add("is-hidden");
      const cleanup = () => {
        if (splashEl.parentNode) {
          splashEl.parentNode.removeChild(splashEl);
        }
      };
      if (reduceMotion) {
        cleanup();
        return;
      }
      if (typeof splashEl.addEventListener === "function") {
        splashEl.addEventListener("transitionend", cleanup, { once: true });
      }
      setTimeout(cleanup, 350);
    };

    if (reduceMotion) {
      hideNow();
      return;
    }

    const scheduleFrame =
      typeof window.requestAnimationFrame === "function"
        ? window.requestAnimationFrame.bind(window)
        : (cb) => setTimeout(cb, 0);

    if (isStandalone) {
      scheduleFrame(() => setTimeout(hideNow, 120));
    } else {
      scheduleFrame(hideNow);
    }
  }

  function registerServiceWorker() {
    if (
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator) ||
      (window.location && window.location.protocol === "file:")
    ) {
      return;
    }
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Ignore registration errors on unsupported environments
      });
    });
  }

  function init() {
    state.records = sortRecordsDesc(loadRecordsFromStorage());
    state.playerNames = loadPlayerNamesFromStorage();
    loadDraftFromStorage();

    applyTheme(loadThemeFromStorage());
    if (typeof window.matchMedia === "function") {
      const media = window.matchMedia("(prefers-color-scheme: dark)");
      if (typeof media.addEventListener === "function") {
        media.addEventListener("change", () => {
          if (state.theme === "auto") applyTheme("auto");
        });
      }
    }

    i18n.applyTranslations();
    updateLanguageToggleUI();
    updatePlayersToggleUI();
    renderGameDate();
    buildPlayerCountTabs();
    renderPlayersSection();
    renderSettingsPlayersSection();
    renderScoreboardTable();
    renderRecordsList();
    renderStatistics();
    refreshDbBadge();
    renderRoute({ skipSync: true });

    window.addEventListener("hashchange", () => renderRoute());
    togglePlayersBtn.addEventListener("click", handleTogglePlayers);
    calculateBtn.addEventListener("click", handleCalculate);
    addGameBtn.addEventListener("click", handleAddGame);
    resetBtn.addEventListener("click", handleResetClick);
    rateInput.addEventListener("input", handleRateChange);
    recordGameBtn.addEventListener("click", handleRecordGame);
    clearNamesBtn.addEventListener("click", handleClearPlayerNames);

    themeLightBtn.addEventListener("click", () => setTheme("light"));
    themeDarkBtn.addEventListener("click", () => setTheme("dark"));
    themeAutoBtn.addEventListener("click", () => setTheme("auto"));

    langEnBtn.addEventListener("click", () => switchLanguage("en"));
    langZhBtn.addEventListener("click", () => switchLanguage("zh-Hant"));

    filterAllBtn.addEventListener("click", () => setStatsTimeFilter("all"));
    filterYearBtn.addEventListener("click", () => setStatsTimeFilter("year"));
    filterMonthBtn.addEventListener("click", () => setStatsTimeFilter("month"));
    sortEarningsBtn.addEventListener("click", () => setStatsSort("earnings"));
    sortNameBtn.addEventListener("click", () => setStatsSort("name"));
    closePlayerHistoryBtn.addEventListener("click", () => {
      state.selectedStatsPlayerKey = null;
      renderStatistics();
    });
    refreshStatsBtn.addEventListener("click", () => {
      syncRecordsWithServer({ silent: true });
    });

    refreshRecordsBtn.addEventListener("click", () => {
      syncRecordsWithServer({ silent: false });
    });
    lockAdminBtn.addEventListener("click", handleLockAdmin);
    pinFormEl.addEventListener("submit", handlePinFormSubmit);
    pinCancelBtn.addEventListener("click", closePinDialog);
    pinDialogEl.addEventListener("click", (event) => {
      if (event.target === pinDialogEl) {
        closePinDialog();
      }
    });
    exportJsonBtn.addEventListener("click", handleExportJson);
    importJsonBtn.addEventListener("click", () => importJsonInput.click());
    importJsonInput.addEventListener("change", handleImportJsonFiles);

    syncRecordsWithServer({ silent: true });
    registerServiceWorker();
    dismissSplashScreen();
  }

  init();
})();
