const STORAGE_KEY = "ev-meter-v1";

const state = {
  mode: "start",
  rotation: 0,
  image: null,
  session: {
    start: null,
    end: null,
    startedAt: null
  },
  sessions: []
};

const els = {
  totalKwh: document.querySelector("#totalKwh"),
  lastKwh: document.querySelector("#lastKwh"),
  sessionStatus: document.querySelector("#sessionStatus"),
  startDisplay: document.querySelector("#startDisplay"),
  endDisplay: document.querySelector("#endDisplay"),
  startMode: document.querySelector("#startMode"),
  endMode: document.querySelector("#endMode"),
  clearSessionButton: document.querySelector("#clearSessionButton"),
  resetTotalButton: document.querySelector("#resetTotalButton"),
  clearHistoryButton: document.querySelector("#clearHistoryButton"),
  meterImage: document.querySelector("#meterImage"),
  previewWrap: document.querySelector("#previewWrap"),
  previewCanvas: document.querySelector("#previewCanvas"),
  rotateLeftButton: document.querySelector("#rotateLeftButton"),
  rotateRightButton: document.querySelector("#rotateRightButton"),
  recognitionPanel: document.querySelector("#recognitionPanel"),
  readingInput: document.querySelector("#readingInput"),
  ocrStatus: document.querySelector("#ocrStatus"),
  rotationBadge: document.querySelector("#rotationBadge"),
  saveReadingButton: document.querySelector("#saveReadingButton"),
  historyList: document.querySelector("#historyList"),
  toast: document.querySelector("#toast")
};

const ctx = els.previewCanvas.getContext("2d", { willReadFrequently: true });

loadState();
bindEvents();
render();
registerServiceWorker();

function bindEvents() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.mode));
  });

  els.meterImage.addEventListener("change", handleImagePick);
  els.rotateLeftButton.addEventListener("click", () => rotatePreview(-90));
  els.rotateRightButton.addEventListener("click", () => rotatePreview(90));
  els.saveReadingButton.addEventListener("click", saveReading);
  els.clearSessionButton.addEventListener("click", clearCurrentSession);
  els.resetTotalButton.addEventListener("click", resetTotal);
  els.clearHistoryButton.addEventListener("click", clearHistory);
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return;
    state.session = saved.session || state.session;
    state.sessions = Array.isArray(saved.sessions) ? saved.sessions : [];
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function persist() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      session: state.session,
      sessions: state.sessions
    })
  );
}

function render() {
  const total = state.sessions.reduce((sum, session) => sum + session.kwh, 0);
  const last = state.sessions[0]?.kwh || 0;
  const hasStart = Number.isFinite(state.session.start);
  const hasEnd = Number.isFinite(state.session.end);

  els.totalKwh.textContent = formatNumber(total);
  els.lastKwh.textContent = formatNumber(last);
  els.startDisplay.textContent = hasStart ? formatNumber(state.session.start) : "-";
  els.endDisplay.textContent = hasEnd ? formatNumber(state.session.end) : "-";
  els.sessionStatus.textContent = hasStart ? "Käynnissä" : "Ei aloitettu";

  els.startMode.classList.toggle("is-active", state.mode === "start");
  els.endMode.classList.toggle("is-active", state.mode === "end");

  renderHistory();
}

function renderHistory() {
  els.historyList.innerHTML = "";

  if (!state.sessions.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Ei tallennettuja latauksia";
    els.historyList.append(empty);
    return;
  }

  const formatter = new Intl.DateTimeFormat("fi-FI", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  state.sessions.forEach((session) => {
    const item = document.createElement("li");
    item.className = "history-item";

    const details = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = formatter.format(new Date(session.createdAt));
    const range = document.createElement("small");
    range.textContent = `${formatNumber(session.start)} → ${formatNumber(session.end)}`;
    details.append(title, range);

    const kwh = document.createElement("div");
    kwh.className = "history-kwh";
    kwh.textContent = `${formatNumber(session.kwh)} kWh`;

    item.append(details, kwh);
    els.historyList.append(item);
  });
}

function setMode(mode) {
  state.mode = mode;
  render();
}

async function handleImagePick(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    state.image = await loadImage(file);
    state.rotation = 0;
    els.previewWrap.hidden = false;
    els.recognitionPanel.hidden = false;
    drawImageAtRotation(state.rotation);
    await recognizeBestRotation();
  } catch (error) {
    console.error(error);
    showToast("Kuvaa ei voitu lukea");
  } finally {
    event.target.value = "";
  }
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function rotatePreview(delta) {
  if (!state.image) return;
  state.rotation = normalizeRotation(state.rotation + delta);
  drawImageAtRotation(state.rotation);
  recognizeCurrentRotation();
}

function drawImageAtRotation(rotation) {
  const img = state.image;
  const angle = normalizeRotation(rotation);
  const swapsSize = angle === 90 || angle === 270;
  const maxEdge = 1400;
  const sourceW = img.naturalWidth || img.width;
  const sourceH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxEdge / Math.max(sourceW, sourceH));
  const drawW = Math.round(sourceW * scale);
  const drawH = Math.round(sourceH * scale);

  els.previewCanvas.width = swapsSize ? drawH : drawW;
  els.previewCanvas.height = swapsSize ? drawW : drawH;

  ctx.save();
  ctx.clearRect(0, 0, els.previewCanvas.width, els.previewCanvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, els.previewCanvas.width, els.previewCanvas.height);

  if (angle === 90) {
    ctx.translate(els.previewCanvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else if (angle === 180) {
    ctx.translate(els.previewCanvas.width, els.previewCanvas.height);
    ctx.rotate(Math.PI);
  } else if (angle === 270) {
    ctx.translate(0, els.previewCanvas.height);
    ctx.rotate(-Math.PI / 2);
  }

  ctx.drawImage(img, 0, 0, drawW, drawH);
  ctx.restore();
}

async function recognizeBestRotation() {
  if (!window.Tesseract) {
    els.ocrStatus.textContent = "OCR ei latautunut";
    showToast("Verkkoyhteys tarvitaan automaattiseen tunnistukseen");
    return;
  }

  setBusy("Tunnistetaan");
  const rotations = [0, 90, 270, 180];
  const results = [];

  for (const rotation of rotations) {
    drawImageAtRotation(rotation);
    const result = await recognizeCanvas();
    results.push({ rotation, ...result });
  }

  const best = results.sort((a, b) => b.score - a.score)[0];
  state.rotation = best.rotation;
  drawImageAtRotation(state.rotation);
  applyRecognitionResult(best);
}

async function recognizeCurrentRotation() {
  if (!window.Tesseract) {
    els.ocrStatus.textContent = "OCR ei latautunut";
    return;
  }

  setBusy("Tunnistetaan");
  const result = await recognizeCanvas();
  applyRecognitionResult({ rotation: state.rotation, ...result });
}

async function recognizeCanvas() {
  const dataUrl = els.previewCanvas.toDataURL("image/png");
  const result = await Tesseract.recognize(dataUrl, "eng", {
    tessedit_char_whitelist: "0123456789.,",
    preserve_interword_spaces: "1"
  });
  const text = result?.data?.text || "";
  const confidence = result?.data?.confidence || 0;
  const value = extractMeterValue(text);
  const score = value == null ? confidence * 0.2 : confidence + String(value).replace(".", "").length * 7;
  return { value, confidence, text, score };
}

function applyRecognitionResult(result) {
  if (result.value != null) {
    els.readingInput.value = formatEditable(result.value);
    els.ocrStatus.textContent = `Tunnistus ${Math.round(result.confidence)} %`;
  } else {
    els.readingInput.value = "";
    els.ocrStatus.textContent = "Tarkista lukema";
  }

  els.rotationBadge.textContent = `${result.rotation}°`;
  els.readingInput.focus();
  els.readingInput.select();
}

function setBusy(text) {
  els.ocrStatus.textContent = text;
  els.rotationBadge.textContent = "";
}

function saveReading() {
  const value = parseMeterValue(els.readingInput.value);
  if (!Number.isFinite(value)) {
    showToast("Anna mittarilukema");
    return;
  }

  if (state.mode === "start") {
    state.session = {
      start: value,
      end: null,
      startedAt: new Date().toISOString()
    };
    setMode("end");
    showToast("Alkulukema tallennettu");
  } else {
    if (!Number.isFinite(state.session.start)) {
      showToast("Tallenna ensin alkulukema");
      setMode("start");
      return;
    }

    const kwh = round(value - state.session.start);
    if (kwh < 0) {
      showToast("Loppulukema on alkua pienempi");
      return;
    }

    state.session.end = value;
    state.sessions.unshift({
      start: state.session.start,
      end: value,
      kwh,
      createdAt: new Date().toISOString()
    });
    state.session = { start: null, end: null, startedAt: null };
    setMode("start");
    showToast(`${formatNumber(kwh)} kWh tallennettu`);
  }

  persist();
  render();
}

function clearCurrentSession() {
  state.session = { start: null, end: null, startedAt: null };
  setMode("start");
  persist();
  render();
  showToast("Nykyinen lataus tyhjennetty");
}

function resetTotal() {
  if (!state.sessions.length) return;
  if (!confirm("Nollataanko kokonaismäärä? Historia poistetaan.")) return;
  state.sessions = [];
  persist();
  render();
  showToast("Kokonaismäärä nollattu");
}

function clearHistory() {
  resetTotal();
}

function extractMeterValue(text) {
  const matches = text.match(/\d+(?:[\s.,]\d+)*/g) || [];
  const values = matches
    .map((match) => parseMeterValue(match))
    .filter((value) => Number.isFinite(value) && value >= 0)
    .sort((a, b) => String(b).length - String(a).length || b - a);

  return values[0] ?? null;
}

function parseMeterValue(value) {
  const cleaned = String(value)
    .trim()
    .replace(/\s/g, "")
    .replace(/,/g, ".");

  if (!cleaned || !/^\d+(?:\.\d+)?$/.test(cleaned)) return NaN;
  return round(Number(cleaned));
}

function formatNumber(value) {
  return new Intl.NumberFormat("fi-FI", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value || 0);
}

function formatEditable(value) {
  return String(round(value)).replace(".", ",");
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function normalizeRotation(rotation) {
  return ((rotation % 360) + 360) % 360;
}

let toastTimer = null;
function showToast(message) {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  toastTimer = setTimeout(() => {
    els.toast.classList.remove("is-visible");
  }, 2400);
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
