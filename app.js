const state = {
  token: "",
  files: [],
};

const GOOGLE_DOC_EXPORTS = {
  "application/vnd.google-apps.document": {
    mimeType: "application/pdf",
    extension: ".pdf",
  },
  "application/vnd.google-apps.spreadsheet": {
    mimeType: "application/pdf",
    extension: ".pdf",
  },
  "application/vnd.google-apps.presentation": {
    mimeType: "application/pdf",
    extension: ".pdf",
  },
  "application/vnd.google-apps.drawing": {
    mimeType: "image/png",
    extension: ".png",
  },
};

const tokenInput = document.getElementById("tokenInput");
const clientIdInput = document.getElementById("clientIdInput");
const googleLoginBtn = document.getElementById("googleLoginBtn");
const applyTokenBtn = document.getElementById("applyTokenBtn");
const clearTokenBtn = document.getElementById("clearTokenBtn");
const tokenStatus = document.getElementById("tokenStatus");
const refreshBtn = document.getElementById("refreshBtn");
const uploadInput = document.getElementById("uploadInput");
const uploadBtn = document.getElementById("uploadBtn");
const messages = document.getElementById("messages");
const fileTableBody = document.getElementById("fileTableBody");
const fileCount = document.getElementById("fileCount");

let tokenClient = null;
let tokenClientId = "";

function log(message, isError = false) {
  const ts = new Date().toLocaleTimeString();
  messages.textContent = `[${ts}] ${message}\n${messages.textContent}`;
  if (isError) {
    messages.style.borderColor = "#ce7c68";
  } else {
    messages.style.borderColor = "#d8ccbc";
  }
}

function setTokenStatus(ready) {
  tokenStatus.textContent = ready ? "Token loaded" : "No token";
  tokenStatus.style.background = ready ? "#d9efe4" : "#f6ebdc";
  tokenStatus.style.color = ready ? "#1f604f" : "#795f40";
}

function formatSize(bytesLike) {
  const bytes = Number(bytesLike);
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "-";
  }

  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unit = 0;

  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }

  return `${size.toFixed(size >= 100 ? 0 : 1)} ${units[unit]}`;
}

function requireToken() {
  if (state.token) {
    return true;
  }

  log("Please apply an access token first.", true);
  return false;
}

function getAuthHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${state.token}`,
    ...extra,
  };
}

function applyTokenFromValue(token) {
  const trimmed = (token || "").trim();
  if (!trimmed) {
    state.token = "";
    setTokenStatus(false);
    log("Token input is empty.", true);
    return false;
  }

  state.token = trimmed;
  tokenInput.value = trimmed;
  setTokenStatus(true);
  log("Token applied to in-memory session.");
  return true;
}

function ensureGoogleIdentity() {
  if (!window.google?.accounts?.oauth2) {
    log("Google Identity Services failed to load.", true);
    return false;
  }
  return true;
}

function requestGoogleToken() {
  if (!ensureGoogleIdentity()) {
    return;
  }

  const clientId = clientIdInput.value.trim();
  if (!clientId) {
    log("Please fill Google OAuth Client ID first.", true);
    return;
  }

  googleLoginBtn.disabled = true;
  log("Opening Google consent popup...");

  if (!tokenClient || tokenClientId !== clientId) {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/drive",
      callback: () => {},
    });
    tokenClientId = clientId;
  }

  tokenClient.callback = (response) => {
    googleLoginBtn.disabled = false;

    if (response.error) {
      log(`Google token error: ${response.error}`, true);
      return;
    }

    if (!response.access_token) {
      log("Google login succeeded but no access token returned.", true);
      return;
    }

    applyTokenFromValue(response.access_token);
  };

  try {
    tokenClient.requestAccessToken({ prompt: "consent" });
  } catch (error) {
    googleLoginBtn.disabled = false;
    log(`Unable to open Google consent popup: ${error.message}`, true);
  }
}

async function parseError(response) {
  let text = "";
  try {
    text = await response.text();
  } catch {
    text = "No details";
  }

  return `HTTP ${response.status} ${response.statusText} ${text}`;
}

function downloadBlob(blob, filename) {
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(blobUrl);
}

function normalizeFilename(name, fallbackExt = "") {
  const trimmed = (name || "download").trim();
  if (!fallbackExt || trimmed.toLowerCase().endsWith(fallbackExt.toLowerCase())) {
    return trimmed;
  }

  return `${trimmed}${fallbackExt}`;
}

async function fetchFiles() {
  if (!requireToken()) {
    return;
  }

  refreshBtn.disabled = true;
  log("Fetching files from Google Drive...");

  const params = new URLSearchParams({
    pageSize: "100",
    fields: "files(id,name,mimeType,size,modifiedTime)",
    orderBy: "modifiedTime desc",
  });

  try {
    const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      throw new Error(await parseError(response));
    }

    const payload = await response.json();
    state.files = payload.files || [];
    renderFiles();
    log(`Loaded ${state.files.length} files.`);
  } catch (error) {
    log(`Failed to fetch files: ${error.message}`, true);
  } finally {
    refreshBtn.disabled = false;
  }
}

async function uploadFile() {
  if (!requireToken()) {
    return;
  }

  const file = uploadInput.files && uploadInput.files[0];
  if (!file) {
    log("Choose a file before uploading.", true);
    return;
  }

  uploadBtn.disabled = true;
  log(`Uploading ${file.name}...`);

  const metadata = {
    name: file.name,
  };

  const formData = new FormData();
  formData.append(
    "metadata",
    new Blob([JSON.stringify(metadata)], { type: "application/json" })
  );
  formData.append("file", file);

  try {
    const response = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
    });

    if (!response.ok) {
      throw new Error(await parseError(response));
    }

    const data = await response.json();
    log(`Upload success: ${data.name || file.name}`);
    uploadInput.value = "";
    await fetchFiles();
  } catch (error) {
    log(`Upload failed: ${error.message}`, true);
  } finally {
    uploadBtn.disabled = false;
  }
}

async function downloadFile(file) {
  if (!requireToken()) {
    return;
  }

  if (!file?.id) {
    log("Missing file id.", true);
    return;
  }

  const exportSpec = GOOGLE_DOC_EXPORTS[file.mimeType];
  let url = "";
  let filename = file.name || "download";

  if (exportSpec) {
    const params = new URLSearchParams({ mimeType: exportSpec.mimeType });
    url = `https://www.googleapis.com/drive/v3/files/${file.id}/export?${params.toString()}`;
    filename = normalizeFilename(filename, exportSpec.extension);
    log(`Exporting ${file.name} as ${exportSpec.extension}...`);
  } else {
    const params = new URLSearchParams({ alt: "media" });
    url = `https://www.googleapis.com/drive/v3/files/${file.id}?${params.toString()}`;
    log(`Downloading ${file.name}...`);
  }

  try {
    const response = await fetch(url, {
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      throw new Error(await parseError(response));
    }

    const blob = await response.blob();
    downloadBlob(blob, filename);
    log(`Downloaded ${filename}`);
  } catch (error) {
    log(`Download failed: ${error.message}`, true);
  }
}

function renderFiles() {
  fileCount.textContent = `${state.files.length} items`;

  if (!state.files.length) {
    fileTableBody.innerHTML = '<tr><td colspan="5" class="empty">No files found.</td></tr>';
    return;
  }

  fileTableBody.innerHTML = "";

  state.files.forEach((file) => {
    const tr = document.createElement("tr");

    const nameTd = document.createElement("td");
    nameTd.textContent = file.name || "(untitled)";

    const typeTd = document.createElement("td");
    typeTd.textContent = file.mimeType || "-";

    const sizeTd = document.createElement("td");
    sizeTd.textContent = formatSize(file.size);

    const modifiedTd = document.createElement("td");
    modifiedTd.textContent = file.modifiedTime
      ? new Date(file.modifiedTime).toLocaleString()
      : "-";

    const actionTd = document.createElement("td");
    const downloadBtn = document.createElement("button");
    downloadBtn.textContent = "Download";
    downloadBtn.className = "download";
    downloadBtn.addEventListener("click", () => {
      void downloadFile(file);
    });
    actionTd.appendChild(downloadBtn);

    tr.append(nameTd, typeTd, sizeTd, modifiedTd, actionTd);
    fileTableBody.appendChild(tr);
  });
}

applyTokenBtn.addEventListener("click", () => {
  applyTokenFromValue(tokenInput.value);
});

clearTokenBtn.addEventListener("click", () => {
  tokenInput.value = "";
  state.token = "";
  setTokenStatus(false);
  log("Token cleared.");
});

refreshBtn.addEventListener("click", () => {
  void fetchFiles();
});

uploadBtn.addEventListener("click", () => {
  void uploadFile();
});

googleLoginBtn.addEventListener("click", () => {
  requestGoogleToken();
});

setTokenStatus(false);
