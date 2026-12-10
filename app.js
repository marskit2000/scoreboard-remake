(() => {
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 6;
  const DEFAULT_PLAYERS = 3;
  const DEFAULT_GAMES = 6;
  const STORAGE_KEY = "rummikub_scoreboard_records";
  const PLAYER_NAMES_STORAGE_KEY = "rummikub_scoreboard_player_names";
  const API_ENDPOINT = "api/records.php";

  function createEmptyScores(numGames) {
    return Array.from({ length: numGames }, () => Array(MAX_PLAYERS).fill("0"));
  }

  const state = {
    numPlayers: DEFAULT_PLAYERS,
    numGames: DEFAULT_GAMES,
    playerNames: Array(MAX_PLAYERS).fill(""),
    scores: createEmptyScores(DEFAULT_GAMES),
    totals: Array(DEFAULT_PLAYERS).fill(0),
    payments: Array(DEFAULT_PLAYERS).fill(0),
    rate: 1,
    hasCalculated: false,
    records: [],
    apiAvailable: false,
  };

  // DOM references
  const navTabs = document.querySelectorAll(".nav-tab");
  const pages = {
    game: document.getElementById("page-game"),
    record: document.getElementById("page-record"),
    statistics: document.getElementById("page-statistics"),
    settings: document.getElementById("page-settings"),
  };
  const ROUTE_TITLES = {
    game: "Rummikub Scoreboard",
    record: "Record — Rummikub Scoreboard",
    statistics: "Statistics — Rummikub Scoreboard",
    settings: "Settings — Rummikub Scoreboard",
  };
  const gameDateEl = document.getElementById("game-date");
  const recordGameBtn = document.getElementById("record-game-btn");
  const gameStatusEl = document.getElementById("game-status");
  const tabsListEl = document.getElementById("player-count-tabs");
  const playersListEl = document.getElementById("players-list");
  const headerRowEl = document.getElementById("player-headers-row");
  const scoreRowsBodyEl = document.getElementById("score-rows-body");
  const totalsRowEl = document.getElementById("totals-row");
  const paymentsRowEl = document.getElementById("payments-row");
  const calculateBtn = document.getElementById("calculate-btn");
  const addGameBtn = document.getElementById("add-game-btn");
  const resetBtn = document.getElementById("reset-btn");
  const rateInput = document.getElementById("rate-input");

  // Record page DOM references
  const dbStatusBadgeEl = document.getElementById("db-status-badge");
  const refreshRecordsBtn = document.getElementById("refresh-records-btn");
  const importJsonBtn = document.getElementById("import-json-btn");
  const importJsonInput = document.getElementById("import-json-input");
  const exportJsonBtn = document.getElementById("export-json-btn");
  const recordStatusEl = document.getElementById("record-status");
  const recordsListEl = document.getElementById("records-list");

  // Settings page DOM references
  const settingsPlayersListEl = document.getElementById("settings-players-list");
  const clearNamesBtn = document.getElementById("clear-names-btn");

  // Cached element references for active player count
  const tabButtons = new Map();
  let gamePlayerInputs = [];
  let settingsPlayerInputs = [];
  let headerCells = [];
  let totalCells = [];
  let paymentCells = [];
  let scoreInputs = []; // 2D array: scoreInputs[gameIndex][playerIndex]
  let gameStatusTimer = null;
  let recordStatusTimer = null;

  function formatNumber(value) {
    return Number(value.toFixed(10));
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
      const dateStr = parsed.toLocaleDateString(undefined, {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      const timeStr = parsed.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      });
      return `${dateStr} · ${timeStr}`;
    }
    return record.date || "Unknown date";
  }

  function getDisplayName(index) {
    const trimmed = state.playerNames[index].trim();
    return trimmed || `Player ${index + 1}`;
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

  function showStatus(el, message, { isError = false, duration = 4500 } = {}) {
    el.textContent = message;
    el.className = isError ? "status-banner status-error" : "status-banner";
    el.hidden = false;

    const isGame = el === gameStatusEl;
    if (isGame && gameStatusTimer) clearTimeout(gameStatusTimer);
    if (!isGame && recordStatusTimer) clearTimeout(recordStatusTimer);

    if (duration > 0) {
      const timer = setTimeout(() => {
        el.hidden = true;
      }, duration);
      if (isGame) {
        gameStatusTimer = timer;
      } else {
        recordStatusTimer = timer;
      }
    }
  }

  function setDbBadge(text, variant = "") {
    dbStatusBadgeEl.textContent = text;
    dbStatusBadgeEl.className = variant
      ? `cloud-badge ${variant}`
      : "cloud-badge";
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
  }

  function handleClearPlayerNames() {
    for (let i = 0; i < MAX_PLAYERS; i++) {
      updatePlayerName(i, "", "clear");
    }
  }

  function sortRecordsDesc(records) {
    return records.sort((a, b) => {
      const timeA = Date.parse(a.recordedAt || a.date || "") || 0;
      const timeB = Date.parse(b.recordedAt || b.date || "") || 0;
      return timeB - timeA;
    });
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

    const rounds = raw.rounds.map((row) => {
      const cells = Array.isArray(row) ? row : [];
      return Array.from({ length: numPlayers }, (_, col) => {
        const num = Number(cells[col]);
        return Number.isNaN(num) ? 0 : formatNumber(num);
      });
    });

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
      const payload =
        records.length === 1 ? records[0] : { records };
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

  async function syncRecordsWithServer({ uploadLocalOnly = true, silent = true } = {}) {
    if (!canUseApi()) {
      setDbBadge("Local storage only (open on Hostinger for MySQL)");
      refreshRecordsBtn.hidden = true;
      return false;
    }

    try {
      const res = await fetch(API_ENDPOINT, {
        headers: { Accept: "application/json" },
      });
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        state.apiAvailable = false;
        setDbBadge("Local storage only (PHP backend not running)");
        refreshRecordsBtn.hidden = true;
        return false;
      }

      const data = await res.json();

      if (res.status === 503 && data.code === "NOT_CONFIGURED") {
        state.apiAvailable = false;
        setDbBadge("Update api/config.php for MySQL", "is-warning");
        refreshRecordsBtn.hidden = true;
        return false;
      }

      if (!res.ok) {
        state.apiAvailable = false;
        setDbBadge("MySQL error (using local cache)", "is-warning");
        refreshRecordsBtn.hidden = false;
        if (!silent) {
          showStatus(recordStatusEl, data.error || "Could not load records from MySQL.", {
            isError: true,
          });
        }
        return false;
      }

      state.apiAvailable = true;
      refreshRecordsBtn.hidden = false;

      const serverRecords = Array.isArray(data.records)
        ? data.records.map(normalizeRecord).filter(Boolean)
        : [];
      const serverIds = new Set(serverRecords.map((r) => r.id));

      // Back up any local-only records to MySQL
      if (uploadLocalOnly) {
        const localOnly = state.records.filter((r) => !serverIds.has(r.id));
        if (localOnly.length > 0) {
          await postRecordsToApi(localOnly);
        }
      }

      mergeRecords(serverRecords);
      setDbBadge("MySQL connected", "is-synced");
      if (!silent) {
        showStatus(
          recordStatusEl,
          `Synced ${state.records.length} record(s) from MySQL.`
        );
      }
      return true;
    } catch {
      state.apiAvailable = false;
      setDbBadge("Local storage only (offline)", "is-warning");
      return false;
    }
  }

  // Export / Import JSON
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

  function handleExportJson() {
    if (state.records.length === 0) return;
    const { isoDate } = getLocalDateParts();
    downloadJsonFile(state.records, `rummikub-records-${isoDate}.json`);
    showStatus(
      recordStatusEl,
      `Exported ${state.records.length} record(s) to JSON.`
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
      showStatus(recordStatusEl, "No valid Rummikub JSON records found.", {
        isError: true,
      });
      return;
    }

    const added = mergeRecords(validItems);
    const syncedToDb = await postRecordsToApi(validItems);

    const skipNote = failedFiles > 0 ? ` (${failedFiles} file(s) skipped)` : "";
    const dbNote = syncedToDb ? " and saved to MySQL" : "";
    showStatus(
      recordStatusEl,
      `Imported ${validItems.length} record(s) (${added} new)${dbNote}${skipNote}.`
    );
  }

  function renderResults() {
    for (let i = 0; i < state.numPlayers; i++) {
      totalCells[i].textContent = state.totals[i];
      paymentCells[i].textContent = `$${state.payments[i]}`;
    }
  }

  function handleCalculate() {
    state.hasCalculated = true;
    state.totals = computeTotalsForActivePlayers();
    state.payments = calculatePayments(state.totals, state.rate);
    renderResults();
  }

  function handleRateChange() {
    const val = Number(rateInput.value);
    state.rate = Number.isNaN(val) ? 0 : val;
    state.payments = calculatePayments(state.totals, state.rate);
    renderResults();
  }

  function handleAddGame() {
    const gameIndex = state.numGames;
    state.numGames += 1;
    state.scores.push(Array(MAX_PLAYERS).fill("0"));

    const { tr, rowInputs } = createScoreRow(gameIndex);
    scoreRowsBodyEl.appendChild(tr);
    scoreInputs.push(rowInputs);
  }

  function handleReset() {
    state.hasCalculated = false;
    state.numGames = DEFAULT_GAMES;
    state.scores = createEmptyScores(DEFAULT_GAMES);
    state.totals = Array(state.numPlayers).fill(0);
    state.payments = Array(state.numPlayers).fill(0);

    renderScoreboardTable();
  }

  async function handleRecordGame() {
    const now = new Date();
    const { isoDate, stamp } = getLocalDateParts(now);

    // Auto-calculate active scores before recording
    const totals = computeTotalsForActivePlayers();
    const payments = calculatePayments(totals, state.rate);
    const players = Array.from({ length: state.numPlayers }, (_, i) =>
      getDisplayName(i)
    );
    const rounds = Array.from({ length: state.numGames }, (_, game) =>
      Array.from({ length: state.numPlayers }, (_, player) => {
        const val = Number(state.scores[game][player]);
        return Number.isNaN(val) ? 0 : formatNumber(val);
      })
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

    // Clear scores immediately to a fresh table while keeping player names, count, and rate
    handleReset();

    if (state.apiAvailable) {
      const savedDb = await postRecordsToApi([record]);
      if (savedDb) {
        showStatus(
          gameStatusEl,
          "Game recorded and saved to MySQL! Table cleared for a new game."
        );
      } else {
        showStatus(
          gameStatusEl,
          "Game saved locally, but MySQL save failed. It will sync next time you connect.",
          { isError: true }
        );
      }
    } else {
      showStatus(
        gameStatusEl,
        "Game recorded locally! Review or export it on the Record page. Table cleared for a new game."
      );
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

    if (state.hasCalculated) {
      state.totals = computeTotalsForActivePlayers();
      state.payments = calculatePayments(state.totals, state.rate);
    } else {
      state.totals = Array(state.numPlayers).fill(0);
      state.payments = Array(state.numPlayers).fill(0);
    }

    renderPlayersSection();
    renderScoreboardTable();
  }

  function buildPlayerCountTabs() {
    tabsListEl.textContent = "";

    for (let count = MIN_PLAYERS; count <= MAX_PLAYERS; count++) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tab-trigger";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(count === state.numPlayers));
      button.dataset.players = String(count);
      button.tabIndex = count === state.numPlayers ? 0 : -1;
      button.textContent = `${count} Players`;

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
      label.textContent = `Player ${i + 1}`;

      const input = document.createElement("input");
      input.id = `player-${i}`;
      input.type = "text";
      input.className = "input";
      input.placeholder = "Enter your name";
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
      label.textContent = `Player ${i + 1}`;

      const input = document.createElement("input");
      input.id = `settings-player-${i}`;
      input.type = "text";
      input.className = "input";
      input.placeholder = "Enter player name";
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

    for (let player = 0; player < state.numPlayers; player++) {
      const td = document.createElement("td");
      const input = document.createElement("input");
      input.type = "number";
      input.className = "input score-input";
      input.placeholder = "0";
      input.value = state.scores[gameIndex][player];
      input.setAttribute(
        "aria-label",
        `Game ${gameIndex + 1} score for Player ${player + 1}`
      );

      input.addEventListener("input", (event) => {
        state.scores[gameIndex][player] = event.target.value;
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

    // Header cells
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

    // Footer cells (Totals and Payments)
    for (let i = 0; i < state.numPlayers; i++) {
      const totalTd = document.createElement("td");
      totalsRowEl.appendChild(totalTd);
      totalCells.push(totalTd);

      const paymentTd = document.createElement("td");
      paymentsRowEl.appendChild(paymentTd);
      paymentCells.push(paymentTd);
    }

    renderResults();
  }

  function buildRecordTable(record) {
    const wrapper = document.createElement("div");
    wrapper.className = "table-wrapper";

    const table = document.createElement("table");
    table.className = "score-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    record.players.forEach((playerName) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = playerName;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    record.rounds.forEach((roundScores) => {
      const tr = document.createElement("tr");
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
    record.totals.forEach((total) => {
      const td = document.createElement("td");
      td.textContent = total;
      totalsTr.appendChild(td);
    });

    const paymentsTr = document.createElement("tr");
    record.payments.forEach((payment) => {
      const td = document.createElement("td");
      td.textContent = `$${payment}`;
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
      empty.textContent = "No records yet.";
      recordsListEl.appendChild(empty);
      return;
    }

    state.records.forEach((record) => {
      const details = document.createElement("details");
      details.className = "record-item";

      const summary = document.createElement("summary");
      summary.className = "record-summary";

      const summaryTop = document.createElement("div");
      summaryTop.className = "record-summary-top";

      const summaryInfo = document.createElement("div");
      summaryInfo.className = "record-summary-info";

      const dateLabel = document.createElement("span");
      dateLabel.className = "record-date-label";
      dateLabel.textContent = formatRecordTimestamp(record);

      const metaLabel = document.createElement("span");
      metaLabel.className = "record-meta-label";
      metaLabel.textContent = `${record.players.length} Players · ${record.rounds.length} Games · $${record.rate}/pt`;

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
        paySpan.textContent = `$${pay}`;

        chip.append(nameSpan, paySpan);
        chips.appendChild(chip);
      });

      summary.append(summaryTop, chips);

      const detailsBody = document.createElement("div");
      detailsBody.className = "record-details";
      detailsBody.appendChild(buildRecordTable(record));

      const actions = document.createElement("div");
      actions.className = "record-details-actions";

      const downloadBtn = document.createElement("button");
      downloadBtn.type = "button";
      downloadBtn.className = "btn btn-outline btn-sm";
      downloadBtn.textContent = "Download JSON";
      downloadBtn.addEventListener("click", () => {
        downloadJsonFile(record, record.filename);
      });

      actions.appendChild(downloadBtn);
      detailsBody.appendChild(actions);

      details.append(summary, detailsBody);
      recordsListEl.appendChild(details);
    });
  }

  function getRouteFromHash() {
    const hash = window.location.hash.replace(/^#/, "").toLowerCase();
    return Object.prototype.hasOwnProperty.call(pages, hash) ? hash : "game";
  }

  function renderRoute() {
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

    document.title = ROUTE_TITLES[currentRoute] || "Rummikub Scoreboard";

    if (
      (currentRoute === "record" || currentRoute === "statistics") &&
      state.apiAvailable
    ) {
      syncRecordsWithServer({ uploadLocalOnly: false, silent: true });
    }
  }

  function renderGameDate() {
    const now = new Date();
    const { isoDate } = getLocalDateParts(now);

    gameDateEl.setAttribute("datetime", isoDate);
    gameDateEl.textContent = now.toLocaleDateString(undefined, {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function init() {
    state.records = sortRecordsDesc(loadRecordsFromStorage());
    state.playerNames = loadPlayerNamesFromStorage();

    renderGameDate();
    buildPlayerCountTabs();
    renderPlayersSection();
    renderSettingsPlayersSection();
    renderScoreboardTable();
    renderRecordsList();
    renderRoute();

    window.addEventListener("hashchange", renderRoute);
    calculateBtn.addEventListener("click", handleCalculate);
    addGameBtn.addEventListener("click", handleAddGame);
    resetBtn.addEventListener("click", handleReset);
    rateInput.addEventListener("input", handleRateChange);
    recordGameBtn.addEventListener("click", handleRecordGame);
    clearNamesBtn.addEventListener("click", handleClearPlayerNames);

    refreshRecordsBtn.addEventListener("click", () => {
      syncRecordsWithServer({ uploadLocalOnly: true, silent: false });
    });
    exportJsonBtn.addEventListener("click", handleExportJson);
    importJsonBtn.addEventListener("click", () => importJsonInput.click());
    importJsonInput.addEventListener("change", handleImportJsonFiles);

    syncRecordsWithServer({ uploadLocalOnly: true, silent: true });
  }

  init();
})();
