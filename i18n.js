(() => {
  const LANG_STORAGE_KEY = "rummikub_scoreboard_lang";
  const DEFAULT_LANG = "en";

  const LOCALES = {
    en: "en-US",
    "zh-Hant": "zh-Hant-TW",
  };

  const MESSAGES = {
    en: {
      brand: "Rummikub",
      "nav.aria": "Main navigation",
      "nav.game": "Game",
      "nav.record": "Record",
      "nav.statistics": "Statistics",
      "nav.settings": "Settings",

      "title.game": "Rummikub Scoreboard",
      "title.record": "Record — Rummikub Scoreboard",
      "title.statistics": "Statistics — Rummikub Scoreboard",
      "title.settings": "Settings — Rummikub Scoreboard",

      "game.recordBtn": "Record Game",

      "players.title": "Players",
      "players.description": "Select number of players and enter names",
      "players.tabsAria": "Number of players",
      "players.tabLabel": "{count} Players",
      "players.label": "Player {num}",
      "players.placeholder": "Enter your name",

      "scoreboard.title": "Scoreboard",
      "scoreboard.description": "Rummikub Score Card",
      "scoreboard.calculate": "Calculate",
      "scoreboard.addGame": "Add Game",
      "scoreboard.reset": "Reset",
      "scoreboard.rateAria": "Rate per point",
      "scoreboard.scoreAria": "Game {game} score for Player {player}",

      "status.enterOneScore": "Enter at least one game score before recording.",
      "status.savedMysql":
        "Game recorded and saved to MySQL! Table cleared for a new game.",
      "status.savedLocalMysqlFail":
        "Game saved locally, but MySQL save failed. Please check your connection.",
      "status.savedLocal":
        "Game recorded locally! Review or export it on the Record page. Table cleared for a new game.",

      "record.title": "Record",
      "record.description": "Saved game history",
      "record.refresh": "Refresh",
      "record.empty": "No records yet.",
      "record.downloadJson": "Download JSON",
      "record.metaPlayers": "{count} Players",
      "record.metaGameOne": "1 Game",
      "record.metaGamesMany": "{count} Games",
      "record.metaRate": "${rate}/pt",
      "record.unknownDate": "Unknown date",

      "db.localFile": "Local storage only (open on Hostinger for MySQL)",
      "db.noPhp": "Local storage only (PHP backend not running)",
      "db.notConfigured": "Update api/config.php for MySQL",
      "db.error": "MySQL error (using local cache)",
      "db.connected": "MySQL connected",
      "db.offline": "Local storage only (offline)",
      "db.loadedCount": "Loaded {count} record(s) from MySQL.",
      "db.loadFailed": "Could not load records from MySQL.",

      "stats.title": "Statistics",
      "stats.description": "Player leaderboard & total earnings",
      "stats.recordedGames": "Recorded Games",
      "stats.players": "Players",
      "stats.topEarner": "Top Earner",
      "stats.sortAria": "Sort leaderboard",
      "stats.sortEarnings": "Highest Earnings",
      "stats.sortName": "Player Name (A–Z)",
      "stats.empty": "No recorded games yet.",
      "stats.colPlayer": "Player",
      "stats.colGamesPlayed": "Games Played",
      "stats.colTotalEarnings": "Total Earnings",
      "stats.historyTitle": "{name} — Game History",
      "stats.historySubtitleOne": "1 game played · Total earnings: {earnings}",
      "stats.historySubtitleMany": "{count} games played · Total earnings: {earnings}",
      "stats.close": "Close",
      "stats.colDate": "Date",
      "stats.colScore": "Score",
      "stats.colRate": "$/pt",
      "stats.colEarnings": "Earnings",
      "stats.totalRow": "Total ({count})",

      "settings.title": "Settings",
      "settings.description": "Customize your scoreboard preferences",
      "settings.languageTitle": "Language",
      "settings.languageDesc": "Switch between English and Traditional Chinese.",
      "settings.languageAria": "Language",
      "settings.playersTitle": "Player Names",
      "settings.playersDesc":
        "Saved automatically in this browser and synced with the Game page.",
      "settings.clearNames": "Clear Names",
      "settings.playerPlaceholder": "Enter player name",
      "settings.backupTitle": "Records Backup (JSON)",
      "settings.backupDesc":
        "Export all records to a JSON file or import JSON records locally.",
      "settings.importJson": "Import JSON",
      "settings.exportJson": "Export JSON",
      "settings.exported": "Exported {count} record(s) to JSON.",
      "settings.noValidImport": "No valid Rummikub JSON records found.",
      "settings.imported": "Imported {count} record(s) locally ({added} new).",
      "settings.importedWithSkipped":
        "Imported {count} record(s) locally ({added} new, {skipped} file(s) skipped).",
    },

    "zh-Hant": {
      brand: "拉密記分板",
      "nav.aria": "主導覽列",
      "nav.game": "記分",
      "nav.record": "紀錄",
      "nav.statistics": "統計",
      "nav.settings": "設定",

      "title.game": "拉密記分板",
      "title.record": "紀錄 — 拉密記分板",
      "title.statistics": "統計 — 拉密記分板",
      "title.settings": "設定 — 拉密記分板",

      "game.recordBtn": "儲存紀錄",

      "players.title": "玩家",
      "players.description": "選擇玩家人數並輸入名稱",
      "players.tabsAria": "玩家人數",
      "players.tabLabel": "{count} 人",
      "players.label": "玩家 {num}",
      "players.placeholder": "輸入玩家名稱",

      "scoreboard.title": "記分表",
      "scoreboard.description": "拉密磚塊牌記分卡",
      "scoreboard.calculate": "計算",
      "scoreboard.addGame": "新增一局",
      "scoreboard.reset": "重設",
      "scoreboard.rateAria": "每分金額",
      "scoreboard.scoreAria": "第 {game} 局 玩家 {player} 分數",

      "status.enterOneScore": "請先輸入至少一局分數再儲存紀錄。",
      "status.savedMysql": "已儲存紀錄並同步至 MySQL！表格已清空以便開始新局。",
      "status.savedLocalMysqlFail":
        "已儲存於本機，但無法寫入 MySQL，請檢查網路連線。",
      "status.savedLocal":
        "已儲存於本機！可於紀錄頁面查看或匯出，表格已清空。",

      "record.title": "紀錄",
      "record.description": "已儲存的對局紀錄",
      "record.refresh": "重新整理",
      "record.empty": "尚無對局紀錄。",
      "record.downloadJson": "下載 JSON",
      "record.metaPlayers": "{count} 位玩家",
      "record.metaGameOne": "1 局",
      "record.metaGamesMany": "{count} 局",
      "record.metaRate": "每分 ${rate}",
      "record.unknownDate": "未知日期",

      "db.localFile": "僅本機儲存（請於網站開啟以連接 MySQL）",
      "db.noPhp": "僅本機儲存（未偵測到 PHP 後端）",
      "db.notConfigured": "請更新 api/config.php 以連接 MySQL",
      "db.error": "MySQL 連線錯誤（目前使用本機快取）",
      "db.connected": "已連接 MySQL",
      "db.offline": "僅本機儲存（離線模式）",
      "db.loadedCount": "已從 MySQL 載入 {count} 筆紀錄。",
      "db.loadFailed": "無法從 MySQL 載入紀錄。",

      "stats.title": "統計",
      "stats.description": "玩家排行榜與總盈虧",
      "stats.recordedGames": "已紀錄場數",
      "stats.players": "玩家人數",
      "stats.topEarner": "最高贏家",
      "stats.sortAria": "排行榜排序方式",
      "stats.sortEarnings": "依總盈虧排序",
      "stats.sortName": "依名稱排序",
      "stats.empty": "尚無對局紀錄。",
      "stats.colPlayer": "玩家",
      "stats.colGamesPlayed": "參與場數",
      "stats.colTotalEarnings": "總盈虧",
      "stats.historyTitle": "{name} — 對局紀錄",
      "stats.historySubtitleOne": "共 1 場對局 · 總盈虧：{earnings}",
      "stats.historySubtitleMany": "共 {count} 場對局 · 總盈虧：{earnings}",
      "stats.close": "關閉",
      "stats.colDate": "日期",
      "stats.colScore": "分數",
      "stats.colRate": "每分",
      "stats.colEarnings": "盈虧",
      "stats.totalRow": "總計 ({count})",

      "settings.title": "設定",
      "settings.description": "自訂記分板偏好設定",
      "settings.languageTitle": "語言",
      "settings.languageDesc": "切換介面顯示語言（英文／繁體中文）。",
      "settings.languageAria": "語言選擇",
      "settings.playersTitle": "玩家名稱",
      "settings.playersDesc": "會自動儲存於此瀏覽器，並與記分頁面即時同步。",
      "settings.clearNames": "清除名稱",
      "settings.playerPlaceholder": "輸入玩家名稱",
      "settings.backupTitle": "紀錄備份（JSON）",
      "settings.backupDesc": "將所有紀錄匯出為 JSON 檔案，或於本機匯入 JSON 紀錄。",
      "settings.importJson": "匯入 JSON",
      "settings.exportJson": "匯出 JSON",
      "settings.exported": "已匯出 {count} 筆紀錄為 JSON 檔案。",
      "settings.noValidImport": "找不到有效的拉密 JSON 紀錄。",
      "settings.imported": "已於本機匯入 {count} 筆紀錄（新增 {added} 筆）。",
      "settings.importedWithSkipped":
        "已於本機匯入 {count} 筆紀錄（新增 {added} 筆，略過 {skipped} 個檔案）。",
    },
  };

  function isSupportedLang(lang) {
    return Object.prototype.hasOwnProperty.call(MESSAGES, lang);
  }

  function loadLanguage() {
    try {
      if (typeof window.localStorage === "undefined") return DEFAULT_LANG;
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      return isSupportedLang(saved) ? saved : DEFAULT_LANG;
    } catch {
      return DEFAULT_LANG;
    }
  }

  function saveLanguage(lang) {
    try {
      if (typeof window.localStorage === "undefined") return;
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }

  let currentLang = loadLanguage();

  function t(key, params = null) {
    const dict = MESSAGES[currentLang] || MESSAGES[DEFAULT_LANG];
    let text =
      Object.prototype.hasOwnProperty.call(dict, key)
        ? dict[key]
        : Object.prototype.hasOwnProperty.call(MESSAGES[DEFAULT_LANG], key)
          ? MESSAGES[DEFAULT_LANG][key]
          : key;

    if (params && typeof text === "string") {
      Object.entries(params).forEach(([paramKey, value]) => {
        text = text.replace(new RegExp(`\\{${paramKey}\\}`, "g"), String(value));
      });
    }
    return text;
  }

  function getLocale() {
    return LOCALES[currentLang] || LOCALES[DEFAULT_LANG];
  }

  function getLanguage() {
    return currentLang;
  }

  function setLanguage(lang) {
    if (!isSupportedLang(lang)) return currentLang;
    currentLang = lang;
    saveLanguage(lang);
    applyTranslations();
    return currentLang;
  }

  function applyTranslations() {
    if (typeof document === "undefined") return;

    if (document.documentElement) {
      document.documentElement.lang = currentLang;
    }

    if (typeof document.querySelectorAll === "function") {
      document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        if (key) el.textContent = t(key);
      });
      document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
        const key = el.getAttribute("data-i18n-aria");
        if (key) el.setAttribute("aria-label", t(key));
      });
      document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const key = el.getAttribute("data-i18n-placeholder");
        if (key) el.placeholder = t(key);
      });
    }
  }

  window.I18N = {
    t,
    getLanguage,
    setLanguage,
    getLocale,
    applyTranslations,
    MESSAGES,
  };
})();
