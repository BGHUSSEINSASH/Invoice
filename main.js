const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

let db;

const getReceiptsDir = () => {
  const dir = path.join(app.getPath("documents"), "فاتورة");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const sanitizeName = (name) =>
  String(name || "")
    .trim()
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ");

const getDbPath = () => path.join(app.getPath("userData"), "invoices.db");

const restoreDbIfMissing = () => {
  const dbPath = getDbPath();
  const backupPath = `${dbPath}.bak`;
  if (!fs.existsSync(dbPath) && fs.existsSync(backupPath)) {
    fs.copyFileSync(backupPath, dbPath);
  }
};

const backupDb = () => {
  const dbPath = getDbPath();
  const backupPath = `${dbPath}.bak`;
  if (fs.existsSync(dbPath)) {
    fs.copyFileSync(dbPath, backupPath);
  }
};

const initDb = () => {
  restoreDbIfMissing();
  db = new Database(getDbPath());
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoiceNumber TEXT,
      clientName TEXT,
      currency TEXT,
      totals TEXT,
      company TEXT,
      items TEXT,
      savedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT
    );
  `);
};

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile(path.join(__dirname, "app", "index.html"));
};

ipcMain.handle("save-invoice", async (_event, data) => {
  const root = getReceiptsDir();
  const clientFolder = sanitizeName(data.contactPerson || data.clientName) || "Unknown";
  const dir = path.join(root, clientFolder);
  fs.mkdirSync(dir, { recursive: true });
  const safe = String(data.invoiceNumber || "")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .trim();
  const fileName = `invoice-${safe || Date.now()}.json`;
  const filePath = path.join(dir, fileName);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  if (db) {
    const stmt = db.prepare(
      "INSERT INTO invoices (invoiceNumber, clientName, currency, totals, company, items, savedAt) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    stmt.run(
      data.invoiceNumber || "",
      data.clientName || "",
      data.currency || "",
      JSON.stringify(data.totals || {}),
      JSON.stringify(data.company || {}),
      JSON.stringify(data.items || []),
      data.savedAt || new Date().toISOString()
    );
    backupDb();
  }
  return filePath;
});

ipcMain.handle("save-excel", async (_event, { filename, buffer }) => {
  const dir = getReceiptsDir();
  const safe = String(filename || "")
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .trim();
  const fileName = safe || `invoice-${Date.now()}.xlsx`;
  const filePath = path.join(dir, fileName);
  fs.writeFileSync(filePath, Buffer.from(buffer));
  return filePath;
});

ipcMain.handle("save-settings", async (_event, data) => {
  if (!db) return false;
  const stmt = db.prepare("INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data");
  stmt.run(JSON.stringify(data || {}));
  backupDb();
  return true;
});

ipcMain.handle("print-invoice", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return false;
  return new Promise((resolve, reject) => {
    win.webContents.print(
      {
        silent: false,
        printBackground: true,
        pageSize: "A4",
        margins: { marginType: "none" },
      },
      (success, failureReason) => {
        if (!success) {
          reject(new Error(failureReason || "Print failed"));
        } else {
          resolve(true);
        }
      }
    );
  });
});

ipcMain.handle("load-settings", async () => {
  if (!db) return null;
  const row = db.prepare("SELECT data FROM settings WHERE id = 1").get();
  return row ? JSON.parse(row.data) : null;
});

app.whenReady().then(() => {
  initDb();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
