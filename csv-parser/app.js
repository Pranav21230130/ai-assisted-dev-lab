const FIELD = {
  section: "Section",
  sleep: "Hours of sleep last night",
  food: "Biryani, dosa or pizza, if you could only eat one forever?",
  language: "Favourite programming language",
  python: "How comfortable are you with python",
  ai: "Do you already use AI tools for coding?",
  git: "How familiar are you with Git",
  screen: "Daily screen time in hours",
  commute: "Commute to college in minutes",
  team: "Favourite IPL team",
  artist: "Favourite singer",
  platforms: "How do you listen to music?",
  minutes: "How many minutes did you listen to music in your most recent Wrapped (Spotify or YouTube Music) - optional"
};

const state = { rows: [], filtered: [], view: "overview", search: "", section: "all" };
const byId = (id) => document.getElementById(id);
const trim = (value) => (value || "").trim();
const usable = (value) => trim(value) !== "";
const number = (value) => {
  const match = trim(value).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
};
const average = (values) => {
  const numbers = values.map(number).filter((value) => value !== null);
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
};
const formatNumber = (value, digits = 1) => value === null ? "—" : Number(value.toFixed(digits)).toLocaleString();
const safeText = (value) => trim(value) || "Not shared";

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(value);
      value = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(value);
      if (row.some((cell) => trim(cell))) rows.push(row);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }
  if (value || row.length) {
    row.push(value);
    if (row.some((cell) => trim(cell))) rows.push(row);
  }
  if (rows.length < 2) throw new Error("The selected file does not contain survey responses.");
  const headers = rows[0].map((header) => trim(header).replace(/^\uFEFF/, ""));
  if (!headers.includes(FIELD.section) || !headers.includes(FIELD.sleep)) {
    throw new Error("This CSV is missing the expected class survey columns.");
  }
  return rows.slice(1).map((cells) => Object.fromEntries(headers.map((header, index) => [header, trim(cells[index]) || ""])));
}

function tally(rows, field, split = false) {
  const result = new Map();
  rows.forEach((row) => {
    const raw = trim(row[field]);
    if (!raw) return;
    const values = split ? raw.split(";").map((item) => item.trim()).filter(Boolean) : [raw];
    values.forEach((item) => result.set(item, (result.get(item) || 0) + 1));
  });
  return [...result.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function setRows(rows) {
  state.rows = rows;
  const sections = [...new Set(rows.map((row) => trim(row[FIELD.section])).filter(Boolean))].sort();
  const select = byId("sectionFilter");
  select.innerHTML = '<option value="all">All sections</option>' + sections.map((section) => `<option value="${escapeHtml(section)}">Section ${escapeHtml(section)}</option>`).join("");
  select.value = "all";
  state.section = "all";
  byId("loadNotice").hidden = true;
  byId("dataStatus").textContent = `${rows.length} responses loaded`;
  document.querySelector(".live-status").classList.add("connected");
  update();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function filteredRows() {
  const query = state.search.toLowerCase();
  return state.rows.filter((row) => {
    if (state.section !== "all" && trim(row[FIELD.section]) !== state.section) return false;
    if (!query) return true;
    return Object.values(row).some((value) => trim(value).toLowerCase().includes(query));
  });
}

function update() {
  state.filtered = filteredRows();
  const rows = state.filtered;
  const total = rows.length;
  byId("filterCount").textContent = state.section === "all" ? `Showing ${total} of ${state.rows.length} responses` : `Section ${state.section} · ${total} responses`;
  byId("metricResponses").textContent = total.toLocaleString();

  const foods = tally(rows, FIELD.food);
  const languages = tally(rows, FIELD.language);
  const foodTop = foods[0];
  const languageTop = languages[0];
  byId("metricSleep").textContent = formatNumber(average(rows.map((row) => row[FIELD.sleep])));
  byId("metricFood").textContent = foodTop ? foodTop[0] : "—";
  byId("metricFoodCount").textContent = foodTop ? `${foodTop[1]} votes · most-picked comfort food` : "most-picked comfort food";
  byId("metricLanguage").textContent = languageTop ? languageTop[0] : "—";
  byId("metricLanguageCount").textContent = languageTop ? `${languageTop[1]} mentions · leading the pack` : "the language leading the pack";
  renderFoodChart(rows);
  renderTopArtists(rows);
  renderHabits(rows);
  renderClassroom(rows);
  renderListening(rows);
  renderResponses(rows);
  renderInsight(rows, foodTop, languageTop);
}

function renderFoodChart(rows) {
  const tallyValues = tally(rows, FIELD.food);
  const labels = ["Biryani", "Dosa", "Pizza"];
  const maximum = Math.max(1, ...tallyValues.map((item) => item[1]));
  byId("foodChart").innerHTML = labels.map((label) => {
    const count = (tallyValues.find((item) => item[0].toLowerCase() === label.toLowerCase()) || [label, 0])[1];
    const percent = rows.length ? Math.round((count / rows.length) * 100) : 0;
    return `<div class="food-row"><span class="food-label">${label}</span><div class="bar-track"><div class="bar-fill" style="width:${(count / maximum) * 100}%"></div></div><span class="bar-count">${percent}%</span></div>`;
  }).join("");
}

function renderTopArtists(rows) {
  byId("topArtists").innerHTML = tally(rows, FIELD.artist).slice(0, 3).map(([name, count], index) =>
    `<span class="artist-pill"><b>0${index + 1}</b>${escapeHtml(name)} · ${count}</span>`).join("") || '<span class="artist-pill">No artist answers yet</span>';
}

function renderHabits(rows) {
  const metrics = [
    ["Sleep", FIELD.sleep, "h", 12],
    ["Screen", FIELD.screen, "h", 16],
    ["Commute", FIELD.commute, "m", 180]
  ];
  byId("habitBars").innerHTML = metrics.map(([label, field, unit, cap]) => {
    const value = average(rows.map((row) => row[field]));
    return `<div class="habit-item"><span class="habit-label">${label}</span><div class="habit-track"><div class="habit-fill" style="width:${Math.min(100, ((value || 0) / cap) * 100)}%"></div></div><span class="habit-value">${formatNumber(value)}${unit}</span></div>`;
  }).join("");
}

function renderRankChart(id, values, denominator = null, maxItems = 7) {
  const top = values.slice(0, maxItems);
  const maximum = Math.max(1, ...top.map((item) => item[1]));
  byId(id).innerHTML = top.length ? top.map(([label, count]) => {
    const percent = denominator ? Math.round((count / denominator) * 100) : count;
    return `<div class="rank-row"><span class="rank-label" title="${escapeHtml(label)}">${escapeHtml(label)}</span><div class="rank-track"><div class="rank-fill" style="width:${(count / maximum) * 100}%"></div></div><span class="rank-value">${percent}${denominator ? "%" : ""}</span></div>`;
  }).join("") : '<span class="rank-label">No answers in this view.</span>';
}

function renderClassroom(rows) {
  byId("pythonComfort").textContent = formatNumber(average(rows.map((row) => row[FIELD.python])));
  byId("gitComfort").textContent = formatNumber(average(rows.map((row) => row[FIELD.git])));
  byId("screenTime").textContent = formatNumber(average(rows.map((row) => row[FIELD.screen])));
  const aiRows = rows.filter((row) => usable(row[FIELD.ai]));
  const aiCount = aiRows.filter((row) => !/^no$/i.test(row[FIELD.ai])).length;
  byId("aiUsage").textContent = aiRows.length ? Math.round((aiCount / aiRows.length) * 100) : "—";
  renderRankChart("languageChart", tally(rows, FIELD.language), rows.length, 7);
  renderRankChart("teamChart", tally(rows, FIELD.team), rows.length, 7);
}

function renderListening(rows) {
  const minuteValues = rows.map((row) => number(row[FIELD.minutes])).filter((value) => value !== null);
  byId("musicMinutes").textContent = minuteValues.length ? Math.round(minuteValues.reduce((sum, value) => sum + value, 0)).toLocaleString() : "—";
  renderRankChart("artistChart", tally(rows, FIELD.artist), null, 8);
  const platforms = tally(rows, FIELD.platforms, true);
  renderRankChart("platformChart", platforms, null, 7);
}

function renderResponses(rows) {
  byId("responseRows").innerHTML = rows.map((row) => `<tr>
    <td><span class="section-tag">${escapeHtml(safeText(row[FIELD.section]))}</span></td>
    <td>${escapeHtml(safeText(row[FIELD.sleep]))}${usable(row[FIELD.sleep]) ? " hrs" : ""}</td>
    <td>${escapeHtml(safeText(row[FIELD.food]))}</td>
    <td>${escapeHtml(safeText(row[FIELD.language]))}</td>
    <td>${escapeHtml(safeText(row[FIELD.ai]))}</td>
    <td>${escapeHtml(safeText(row[FIELD.team]))}</td>
    <td>${escapeHtml(safeText(row[FIELD.artist]))}</td>
  </tr>`).join("");
  byId("tableCount").textContent = `${rows.length} response${rows.length === 1 ? "" : "s"}`;
  byId("emptyState").hidden = rows.length !== 0;
}

function renderInsight(rows, food, language) {
  if (!rows.length) {
    byId("insightTitle").innerHTML = "A quiet<br>room.";
    byId("insightCopy").textContent = "No responses match this filter. Try another section.";
    return;
  }
  const topArtists = tally(rows, FIELD.artist);
  byId("insightTitle").innerHTML = food ? `${escapeHtml(food[0])}<br>is the comfort pick.` : "Small data,<br>big personality.";
  byId("insightCopy").textContent = `${food ? `${food[1]} people chose ${food[0].toLowerCase()}` : "The food question is still open"}${language ? `, while ${language[0]} leads the language list` : ""}${topArtists[0] ? ` and ${topArtists[0][0]} is on repeat.` : "."}`;
}

function navigate(view) {
  state.view = view;
  document.querySelectorAll(".view").forEach((element) => element.classList.toggle("active-view", element.id === `view-${view}`));
  document.querySelectorAll(".nav-item").forEach((element) => element.classList.toggle("active", element.dataset.view === view));
  const active = document.querySelector(`.nav-item[data-view="${view}"]`);
  byId("breadcrumbCurrent").textContent = active ? active.dataset.label : "Overview";
  byId("sidebar").classList.remove("open");
}

function downloadCsv() {
  if (!state.rows.length) return;
  const headers = Object.keys(state.rows[0]);
  const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
  const csv = [headers, ...state.filtered.map((row) => headers.map((header) => row[header] || ""))]
    .map((row) => row.map(quote).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = "class-survey-filtered.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

async function loadDefaultCsv() {
  try {
    const response = await fetch("./Class%20survey.csv");
    if (!response.ok) throw new Error(`Could not load the adjacent CSV (HTTP ${response.status}).`);
    setRows(parseCsv(await response.text()));
  } catch (error) {
    byId("dataStatus").textContent = "Survey not connected";
    byId("noticeCopy").textContent = location.protocol === "file:"
      ? "This browser couldn't auto-load the adjacent CSV. Import Class survey.csv below, or use a local web server."
      : `${error.message} Import the CSV file to continue.`;
    byId("loadNotice").hidden = false;
  }
}

document.querySelectorAll(".nav-item").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.view)));
document.querySelectorAll("[data-navigate]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.navigate)));
byId("sectionFilter").addEventListener("change", (event) => {
  state.section = event.target.value;
  update();
});
byId("resetFilters").addEventListener("click", () => {
  state.section = "all";
  state.search = "";
  byId("sectionFilter").value = "all";
  byId("responseSearch").value = "";
  update();
});
byId("responseSearch").addEventListener("input", (event) => {
  state.search = event.target.value;
  update();
});
byId("importButton").addEventListener("click", () => byId("fileInput").click());
byId("noticeImport").addEventListener("click", () => byId("fileInput").click());
byId("fileInput").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    setRows(parseCsv(await file.text()));
  } catch (error) {
    byId("noticeCopy").textContent = error.message;
    byId("loadNotice").hidden = false;
    byId("dataStatus").textContent = "Could not read survey";
  }
});
byId("downloadButton").addEventListener("click", downloadCsv);
byId("themeToggle").addEventListener("click", () => document.body.classList.toggle("theme-dark"));
byId("mobileMenu").addEventListener("click", () => byId("sidebar").classList.toggle("open"));
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.body.classList.toggle("theme-dark");
  }
  if (event.key === "Escape") byId("sidebar").classList.remove("open");
});

loadDefaultCsv();
