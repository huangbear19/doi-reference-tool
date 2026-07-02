const doiInput = document.querySelector("#doiInput");
const fileModeNotice = document.querySelector("#fileModeNotice");
const styleSearchInput = document.querySelector("#styleSearchInput");
const styleSelect = document.querySelector("#styleSelect");
const styleIdInput = document.querySelector("#styleIdInput");
const guidanceInput = document.querySelector("#guidanceInput");
const guidanceMatch = document.querySelector("#guidanceMatch");
const localeInput = document.querySelector("#localeInput");
const styleUsed = document.querySelector("#styleUsed");
const statusLine = document.querySelector("#statusLine");
const referenceList = document.querySelector("#referenceList");
const doiCount = document.querySelector("#doiCount");

const formatButton = document.querySelector("#formatButton");
const sampleButton = document.querySelector("#sampleButton");
const applyGuidanceButton = document.querySelector("#applyGuidanceButton");
const clearButton = document.querySelector("#clearButton");
const copyButton = document.querySelector("#copyButton");
const downloadTxtButton = document.querySelector("#downloadTxtButton");
const downloadCsvButton = document.querySelector("#downloadCsvButton");

let latestResult = null;
let styleSearchTimer = null;

const API_BASE = location.protocol === "file:" ? "http://127.0.0.1:5173" : "";
const DOI_PATTERN = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/gi;
const CROSSREF_BASE = "https://api.crossref.org";
const STATIC_MODE = location.protocol === "https:" && !["localhost", "127.0.0.1"].includes(location.hostname);
const MAX_STATIC_DOIS = 100;

const sampleDois = [
  "1. [10.1186/1757-7241-21-1](https://doi.org/10.1186/1757-7241-21-1)",
  "2. [10.1186/s13017-023-00487-7](https://doi.org/10.1186/s13017-023-00487-7)",
].join("\n");

const GUIDANCE_STYLE_RULES = [
  {
    styleId: "american-medical-association",
    label: "American Medical Association (AMA)",
    patterns: ["ama", "american medical association", "jama"],
  },
  {
    styleId: "apa",
    label: "APA 7th edition",
    patterns: ["apa", "american psychological association"],
  },
  {
    styleId: "national-library-of-medicine",
    label: "National Library of Medicine (NLM)",
    patterns: ["national library of medicine", "nlm", "pubmed", "medline"],
  },
  {
    styleId: "the-lancet",
    label: "The Lancet",
    patterns: ["lancet"],
  },
  {
    styleId: "new-england-journal-of-medicine",
    label: "New England Journal of Medicine",
    patterns: ["new england journal", "nejm"],
  },
  {
    styleId: "bmj",
    label: "BMJ",
    patterns: ["bmj", "british medical journal"],
  },
  {
    styleId: "springer-vancouver",
    label: "Vancouver",
    patterns: ["vancouver", "icmje", "uniform requirements"],
  },
];

function parseDoiInput() {
  const lineMatches = doiInput.value
    .split(/\n+/)
    .map((line) => {
      DOI_PATTERN.lastIndex = 0;
      return line.match(DOI_PATTERN)?.[0]?.trim();
    })
    .filter(Boolean);
  if (lineMatches.length) return lineMatches;

  return doiInput.value
    .split(/[\n,\t]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function updateCount() {
  doiCount.textContent = `${parseDoiInput().length} 筆 DOI`;
}

function detectGuidanceStyle() {
  const guidance = guidanceInput.value.trim().toLowerCase();
  if (!guidance) return null;
  return GUIDANCE_STYLE_RULES.find((rule) => rule.patterns.some((pattern) => guidance.includes(pattern))) || null;
}

function applyGuidanceStyle() {
  const match = detectGuidanceStyle();
  if (!match) {
    guidanceMatch.textContent = guidanceInput.value.trim()
      ? "未能自動判斷，請手動選擇下拉選單"
      : "尚未輸入格式建議";
    return;
  }

  ensureStyleOption(match.styleId, match.label);
  styleSelect.value = match.styleId;
  syncSelectedStyle();
  guidanceMatch.textContent = `已依建議套用：${match.label}`;
}

function updateGuidanceHint() {
  const match = detectGuidanceStyle();
  if (match) {
    guidanceMatch.textContent = `偵測到可能 style：${match.label}`;
  } else {
    guidanceMatch.textContent = guidanceInput.value.trim()
      ? "尚未偵測到明確 style，可手動選擇"
      : "尚未輸入格式建議";
  }
}

function ensureStyleOption(styleId, label) {
  const exists = Array.from(styleSelect.options).some((option) => option.value === styleId);
  if (exists) return;
  const option = document.createElement("option");
  option.value = styleId;
  option.textContent = label;
  styleSelect.prepend(option);
}

async function searchStyles() {
  const query = styleSearchInput.value.trim();
  if (!query) {
    resetStyleOptions();
    return;
  }

  setStatus(`正在搜尋「${query}」相關 styles...`);
  try {
    const data = STATIC_MODE
      ? await searchStylesStatic(query)
      : await fetchJson(`${API_BASE}/api/styles/search?q=${encodeURIComponent(query)}`);
    renderStyleOptions(data.styles || []);
  } catch {
    setStatus("無法搜尋 style，請稍後再試或使用常用下拉選項。");
  }
}

function renderStyleOptions(styles) {
  if (!styles.length) {
    setStatus("找不到完全相符 style，已保留常用下拉選項。");
    return;
  }

  styleSelect.innerHTML = styles
    .slice(0, 30)
    .map((style) => `<option value="${escapeHtml(style.styleId)}">${escapeHtml(style.title)} (${escapeHtml(style.styleId)})</option>`)
    .join("");
  syncSelectedStyle();
  setStatus(`已更新下拉選單：${Math.min(styles.length, 30)} 個 style。`);
}

async function formatReferences() {
  const dois = parseDoiInput();
  if (!dois.length) {
    statusLine.textContent = "請先輸入至少一筆 DOI。";
    return;
  }

  formatButton.disabled = true;
  formatButton.textContent = "處理中...";
  statusLine.textContent = `正在格式化 ${dois.length} 筆 DOI。`;
  referenceList.innerHTML = "";

  try {
    const payload = {
      dois,
      journalQuery: selectedStyleTitle(),
      styleId: styleIdInput.value.trim(),
      locale: localeInput.value,
    };
    latestResult = STATIC_MODE
      ? await formatReferencesStatic(payload)
      : await postJson(`${API_BASE}/api/references/format`, payload);
    renderResult(latestResult);
  } catch (error) {
    statusLine.textContent = "格式化失敗，請確認網路連線或稍後再試。";
  } finally {
    formatButton.disabled = false;
    formatButton.textContent = "產生 Reference";
  }
}

function resetStyleOptions() {
  styleSelect.innerHTML = `
    <option value="springer-vancouver">Vancouver</option>
    <option value="american-medical-association">American Medical Association (AMA)</option>
    <option value="apa">APA 7th edition</option>
    <option value="national-library-of-medicine">National Library of Medicine (NLM)</option>
    <option value="the-lancet">The Lancet</option>
    <option value="american-medical-association">JAMA / AMA</option>
    <option value="new-england-journal-of-medicine">New England Journal of Medicine</option>
    <option value="bmj">BMJ</option>
    <option value="nature">Nature</option>
    <option value="elsevier-vancouver">Elsevier Vancouver</option>
    <option value="springer-vancouver">Springer Vancouver</option>
  `;
  styleSelect.value = "springer-vancouver";
  syncSelectedStyle();
}

function syncSelectedStyle() {
  styleIdInput.value = styleSelect.value;
  styleUsed.textContent = `目前 style：${selectedStyleTitle()} (${styleSelect.value})`;
}

function selectedStyleTitle() {
  return styleSelect.options[styleSelect.selectedIndex]?.textContent || styleSelect.value;
}

function setStatus(message) {
  statusLine.textContent = message;
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function postJson(url, body) {
  return fetchJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function searchStylesStatic(query) {
  const response = await fetch(`${CROSSREF_BASE}/styles`, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  const items = Array.isArray(data?.message?.items)
    ? data.message.items
    : Array.isArray(data?.message)
      ? data.message
      : [];
  const styles = normalizeRemoteStyles(items);
  const normalizedQuery = query.trim().toLowerCase();

  return {
    styles: styles
      .map((style) => ({ style, score: scoreStyle(style, normalizedQuery) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.style.title.localeCompare(b.style.title))
      .slice(0, 30)
      .map((item) => item.style),
  };
}

async function formatReferencesStatic(payload) {
  const styleId = resolveStyleId(payload.styleId || "springer-vancouver");
  const locale = payload.locale || "en-US";
  const rows = dedupeDois(payload.dois || []).slice(0, MAX_STATIC_DOIS);
  const references = [];

  for (const row of rows) {
    if (!row.doi) {
      references.push({ doi: row.raw || "", status: "error", error: "Invalid DOI format" });
      continue;
    }
    if (row.duplicate) {
      references.push({
        doi: row.doi,
        status: "warning",
        warning: "Duplicate DOI skipped; output order keeps the first occurrence.",
      });
      continue;
    }

    try {
      const [formatted, metadata] = await Promise.all([
        fetchFormattedReferenceStatic(row.doi, styleId, locale),
        fetchMetadataStatic(row.doi),
      ]);
      references.push({
        doi: row.doi,
        status: metadata?.page ? "success" : "warning",
        formatted,
        metadata,
        warning: metadata && !metadata.page ? "Metadata may be missing page/article-number information." : undefined,
      });
    } catch (error) {
      references.push({
        doi: row.doi,
        status: "error",
        error: error instanceof Error ? error.message : "Unable to format reference",
      });
    }
  }

  return {
    styleUsed: {
      styleId,
      requestedStyleId: payload.styleId,
      title: titleizeStyleId(styleId),
      source: "Crossref browser API with CSL style",
      locale,
    },
    references,
    warning: rows.length > MAX_STATIC_DOIS ? `Only the first ${MAX_STATIC_DOIS} DOI rows were processed.` : undefined,
  };
}

async function fetchFormattedReferenceStatic(doi, styleId, locale) {
  const url = `${CROSSREF_BASE}/v1/works/${encodeURIComponent(doi)}/transform`;
  const response = await fetch(url, {
    headers: { Accept: `text/x-bibliography; style=${styleId}; locale=${locale}` },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`DOI lookup failed with HTTP ${response.status}${extractErrorMessage(detail)}`);
  }
  return cleanReference(await response.text());
}

async function fetchMetadataStatic(doi) {
  try {
    const data = await fetchJson(`${CROSSREF_BASE}/works/${encodeURIComponent(doi)}`);
    const item = data?.message;
    if (!item) return null;
    return {
      title: item.title?.[0] || null,
      journal: item["container-title"]?.[0] || null,
      year: item.published?.["date-parts"]?.[0]?.[0] || item.created?.["date-parts"]?.[0]?.[0] || null,
      volume: item.volume || null,
      issue: item.issue || null,
      page: item.page || item["article-number"] || null,
    };
  } catch {
    return null;
  }
}

function dedupeDois(values) {
  const seen = new Set();
  return values.map((raw) => {
    const doi = normalizeDoi(raw);
    if (!doi) return { raw, doi: null, duplicate: false };
    const duplicate = seen.has(doi);
    seen.add(doi);
    return { raw, doi, duplicate };
  });
}

function normalizeDoi(input) {
  DOI_PATTERN.lastIndex = 0;
  const match = String(input || "").match(DOI_PATTERN);
  return match?.[0]?.replace(/[.,;)\]]+$/g, "").toLowerCase() || null;
}

function resolveStyleId(styleId) {
  const normalized = String(styleId || "").trim().toLowerCase();
  const aliases = {
    vancouver: "springer-vancouver",
    ama: "american-medical-association",
    nlm: "national-library-of-medicine",
  };
  return aliases[normalized] || normalized || "springer-vancouver";
}

function normalizeRemoteStyles(items) {
  const defaults = Array.from(styleSelect.options).map((option) => ({
    styleId: option.value,
    title: option.textContent.replace(/\s*\([^)]+\)\s*$/, ""),
    source: "Default styles",
    updatedAt: null,
  }));
  const remote = items
    .map((item) => {
      if (typeof item === "string") return { styleId: item, title: titleizeStyleId(item), source: "Crossref styles", updatedAt: null };
      const styleId = item?.id || item?.style || item?.name;
      if (!styleId) return null;
      return { styleId, title: item.title || titleizeStyleId(styleId), source: "Crossref styles", updatedAt: null };
    })
    .filter(Boolean);
  return [...defaults, ...remote].filter((style, index, array) => array.findIndex((item) => item.styleId === style.styleId) === index);
}

function scoreStyle(style, query) {
  const haystack = `${style.styleId} ${style.title}`.toLowerCase();
  if (style.styleId.toLowerCase() === query) return 100;
  if (style.title.toLowerCase() === query) return 95;
  if (haystack.includes(query)) return 70 - Math.min(style.title.length / 10, 20);
  const tokens = query.split(/\s+/).filter(Boolean);
  const matches = tokens.filter((token) => haystack.includes(token)).length;
  return matches ? matches * 12 : 0;
}

function cleanReference(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, "")
    .replace(/^\s*\d+[\.)]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function titleizeStyleId(styleId) {
  return String(styleId || "")
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function extractErrorMessage(text) {
  if (!text) return "";
  try {
    const json = JSON.parse(text);
    return json?.message ? `: ${json.message}` : "";
  } catch {
    return "";
  }
}

function renderResult(result) {
  const refs = result.references || [];
  const successCount = refs.filter((item) => item.status === "success").length;
  const warningCount = refs.filter((item) => item.status === "warning").length;
  const errorCount = refs.filter((item) => item.status === "error").length;
  const guidanceNote = guidanceInput.value.trim()
    ? "已參考你輸入的期刊格式建議；實際輸出仍由最接近的 CSL style 產生。"
    : "";

  styleUsed.textContent = `目前 style：${result.styleUsed?.title || result.styleUsed?.styleId || "Unknown"} (${result.styleUsed?.styleId || ""})`;
  statusLine.textContent = `完成：${successCount} 成功、${warningCount} 警告、${errorCount} 失敗。${guidanceNote} ${result.warning || ""}`.trim();
  referenceList.innerHTML = refs.map(renderReferenceItem).join("");
}

function renderReferenceItem(item) {
  const className = item.status === "error" ? "error" : item.status === "warning" ? "warning" : "";
  const message = item.formatted || item.error || item.warning || "No output";
  const meta = [
    item.doi,
    item.metadata?.journal,
    item.metadata?.year,
    item.warning,
    item.error,
  ].filter(Boolean).join(" · ");

  return `
    <li class="reference-item ${className}">
      <div class="reference-text">${escapeHtml(message)}</div>
      <div class="reference-meta">${escapeHtml(meta)}</div>
    </li>
  `;
}

function getFormattedText() {
  if (!latestResult) return "";
  return (latestResult.references || [])
    .filter((item) => item.formatted)
    .map((item) => item.formatted)
    .join("\n");
}

function getCsvText() {
  if (!latestResult) return "";
  const rows = [["doi", "status", "reference", "warning", "error"]];
  for (const item of latestResult.references || []) {
    rows.push([item.doi, item.status, item.formatted || "", item.warning || "", item.error || ""]);
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

doiInput.addEventListener("input", updateCount);
styleSearchInput.addEventListener("input", () => {
  clearTimeout(styleSearchTimer);
  styleSearchTimer = setTimeout(searchStyles, 250);
});
guidanceInput.addEventListener("input", updateGuidanceHint);

styleSelect.addEventListener("change", syncSelectedStyle);
applyGuidanceButton.addEventListener("click", applyGuidanceStyle);

sampleButton.addEventListener("click", () => {
  doiInput.value = sampleDois;
  styleSearchInput.value = "trauma";
  guidanceInput.value = "References should follow Vancouver style. Journal titles should be abbreviated according to the National Library of Medicine.";
  updateCount();
  updateGuidanceHint();
  searchStyles();
});
formatButton.addEventListener("click", formatReferences);
clearButton.addEventListener("click", () => {
  doiInput.value = "";
  styleSearchInput.value = "";
  guidanceInput.value = "";
  guidanceMatch.textContent = "尚未輸入格式建議";
  latestResult = null;
  referenceList.innerHTML = "";
  resetStyleOptions();
  statusLine.textContent = "輸入 DOI 後即可開始。";
  updateCount();
});

copyButton.addEventListener("click", async () => {
  const text = getFormattedText();
  if (!text) return;
  await navigator.clipboard.writeText(text);
  statusLine.textContent = "已複製成功 reference。";
});

downloadTxtButton.addEventListener("click", () => {
  const text = getFormattedText();
  if (text) download("references.txt", text, "text/plain;charset=utf-8");
});

downloadCsvButton.addEventListener("click", () => {
  const text = getCsvText();
  if (text) download("references.csv", text, "text/csv;charset=utf-8");
});

updateCount();
syncSelectedStyle();

if (location.protocol === "file:") {
  fileModeNotice.hidden = false;
}
