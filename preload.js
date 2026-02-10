const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("invoiceAPI", {
  saveInvoice: (data) => ipcRenderer.invoke("save-invoice", data),
  saveExcel: (filename, buffer) => ipcRenderer.invoke("save-excel", { filename, buffer }),
  saveSettings: (data) => ipcRenderer.invoke("save-settings", data),
  loadSettings: () => ipcRenderer.invoke("load-settings"),
  printInvoice: () => ipcRenderer.invoke("print-invoice"),
});
