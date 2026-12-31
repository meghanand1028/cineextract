"use strict";

const HISTORY_KEY = "cineextract_history_v1";
const MAX_HISTORY = 6;

const SAMPLE_REVIEWS = {
  inception:
    "Christopher Nolan's Inception (2010) is an astonishing sci-fi thriller and heist film that keeps you glued to every frame. Starring Leonardo DiCaprio, Joseph Gordon-Levitt, Elliot Page, and Tom Hardy, the film weaves layered dream worlds with real emotional stakes. Tightly paced and visually inventive, it easily earns a 9.2/10.",
  parasite:
    "Bong Joon-ho's Parasite (2019) is a razor-sharp black comedy thriller and social drama that balances tension and dark humor effortlessly. Led by Song Kang-ho, Lee Sun-kyun, Cho Yeo-jeong, and Choi Woo-shik, every twist lands with precision. A modern masterpiece deserving 9.5/10.",
  interstellar:
    "Released in 2014, Interstellar is a sweeping sci-fi adventure drama directed by Christopher Nolan. Featuring unforgettable performances from Matthew McConaughey, Anne Hathaway, Jessica Chastain, and Michael Caine, the movie blends real astrophysics with a deeply moving father-daughter story. I would give it 4.5 out of 5 stars.",
};

const state = {
  currentMovie: null,
  currentParagraph: "",
  viewMode: "card",
  history: loadHistory(),
};

// Elements
const els = {
  form: document.getElementById("extract-form"),
  input: document.getElementById("review-input"),
  charCount: document.getElementById("char-count"),
  errorBanner: document.getElementById("error-banner"),
  errorText: document.getElementById("error-text"),
  errorDismiss: document.getElementById("error-dismiss"),
  clearBtn: document.getElementById("clear-btn"),
  extractBtn: document.getElementById("extract-btn"),
  btnLabel: document.querySelector("#extract-btn .btn-label"),
  viewToggle: document.getElementById("view-toggle"),
  emptyState: document.getElementById("empty-state"),
  loadingState: document.getElementById("loading-state"),
  resultCard: document.getElementById("result-card"),
  resultJsonWrap: document.getElementById("result-json-wrap"),
  resultJson: document.getElementById("result-json"),
  resultActions: document.getElementById("result-actions"),
  resTitle: document.getElementById("res-title"),
  resYear: document.getElementById("res-year"),
  resDirectorWrap: document.getElementById("res-director-wrap"),
  resDirector: document.getElementById("res-director"),
  resRatingBox: document.getElementById("res-rating-box"),
  resRating: document.getElementById("res-rating"),
  resRatingFill: document.getElementById("res-rating-fill"),
  resGenresSection: document.getElementById("res-genres-section"),
  resGenres: document.getElementById("res-genres"),
  resSummary: document.getElementById("res-summary"),
  resCastSection: document.getElementById("res-cast-section"),
  resCast: document.getElementById("res-cast"),
  copyJsonBtn: document.getElementById("copy-json-btn"),
  copyLabel: document.getElementById("copy-label"),
  downloadJsonBtn: document.getElementById("download-json-btn"),
  historySection: document.getElementById("history-section"),
  historyGrid: document.getElementById("history-grid"),
  clearHistoryBtn: document.getElementById("clear-history-btn"),
};

// Init
document.addEventListener("DOMContentLoaded", () => {
  updateCharCount();
  renderHistory();
  checkHealth();
  bindEvents();
});

function bindEvents() {
  els.input.addEventListener("input", () => {
    updateCharCount();
    hideError();
  });

  els.input.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      els.form.requestSubmit();
    }
  });

  document.querySelectorAll("[data-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-sample");
      if (SAMPLE_REVIEWS[key]) {
        els.input.value = SAMPLE_REVIEWS[key];
        updateCharCount();
        hideError();
        els.input.focus();
      }
    });
  });

  els.form.addEventListener("submit", handleExtractSubmit);
  els.clearBtn.addEventListener("click", handleClear);
  els.errorDismiss.addEventListener("click", hideError);

  els.viewToggle.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setViewMode(btn.getAttribute("data-view"));
    });
  });

  els.copyJsonBtn.addEventListener("click", handleCopyJson);
  els.downloadJsonBtn.addEventListener("click", handleDownloadJson);
  els.clearHistoryBtn.addEventListener("click", () => {
    state.history = [];
    saveHistory();
    renderHistory();
  });
}

async function checkHealth() {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return;
    const data = await res.json();

    if (!data.api_key_configured) {
      showError(data.message || "Add GROQ_API_KEY to your .env file to extract movie details.");
    }
  } catch {
    // Health check failure is handled on submit
  }
}

function updateCharCount() {
  els.charCount.textContent = `${els.input.value.length} / 5000`;
}

function showError(message) {
  els.errorText.textContent = message;
  els.errorBanner.hidden = false;
}

function hideError() {
  els.errorBanner.hidden = true;
  els.errorText.textContent = "";
}

function setLoading(isLoading) {
  els.extractBtn.disabled = isLoading;
  els.extractBtn.classList.toggle("loading", isLoading);
  els.btnLabel.textContent = isLoading ? "Extracting..." : "Extract Movie Details";

  if (isLoading) {
    els.emptyState.hidden = true;
    els.resultCard.hidden = true;
    els.resultJsonWrap.hidden = true;
    els.resultActions.hidden = true;
    els.viewToggle.hidden = true;
    els.loadingState.hidden = false;
  } else {
    els.loadingState.hidden = true;
  }
}

async function handleExtractSubmit(event) {
  event.preventDefault();
  hideError();

  const paragraph = els.input.value.trim();
  if (paragraph.length < 10) {
    showError("Please enter at least 10 characters describing a movie or review.");
    els.input.focus();
    return;
  }

  setLoading(true);
  try {
    const response = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paragraph }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.detail || `Extraction failed (HTTP ${response.status}).`);
    }

    state.currentMovie = data.movie;
    state.currentParagraph = paragraph;

    renderMovie(data.movie);
    addToHistory({ movie: data.movie, paragraph, timestamp: Date.now() });
  } catch (err) {
    if (state.currentMovie) {
      renderMovie(state.currentMovie);
    } else {
      els.emptyState.hidden = false;
    }
    showError(err.message || "Something went wrong while extracting movie details.");
  } finally {
    setLoading(false);
  }
}

function handleClear() {
  els.input.value = "";
  updateCharCount();
  hideError();
  els.input.focus();
}

function renderMovie(movie) {
  els.emptyState.hidden = true;
  els.loadingState.hidden = true;
  els.viewToggle.hidden = false;
  els.resultActions.hidden = false;

  els.resTitle.textContent = movie.title || "Untitled Movie";

  if (movie.release_year) {
    els.resYear.textContent = String(movie.release_year);
    els.resYear.hidden = false;
  } else {
    els.resYear.hidden = true;
  }

  if (movie.director) {
    els.resDirector.textContent = movie.director;
    els.resDirectorWrap.hidden = false;
  } else {
    els.resDirectorWrap.hidden = true;
  }

  if (typeof movie.rating === "number" && !Number.isNaN(movie.rating)) {
    const clamped = Math.max(0, Math.min(10, movie.rating));
    els.resRating.textContent = Number.isInteger(clamped) ? clamped.toFixed(1) : String(clamped);
    els.resRatingFill.style.width = `${(clamped / 10) * 100}%`;
    els.resRatingBox.hidden = false;
  } else {
    els.resRatingFill.style.width = "0%";
    els.resRatingBox.hidden = true;
  }

  renderTags(els.resGenres, movie.genre, "tag tag-genre", els.resGenresSection);
  renderTags(els.resCast, movie.cast, "tag", els.resCastSection);

  els.resSummary.textContent = movie.summary || "No summary available.";
  els.resultJson.textContent = JSON.stringify(movie, null, 2);

  setViewMode(state.viewMode);
}

function renderTags(container, items, className, sectionEl) {
  container.innerHTML = "";
  const validItems = Array.isArray(items) ? items.filter((v) => v && String(v).trim()) : [];
  if (validItems.length === 0) {
    sectionEl.hidden = true;
    return;
  }
  validItems.forEach((item) => {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = String(item);
    container.appendChild(span);
  });
  sectionEl.hidden = false;
}

function setViewMode(mode) {
  state.viewMode = mode === "json" ? "json" : "card";
  els.viewToggle.querySelectorAll(".seg-btn").forEach((btn) => {
    const isActive = btn.getAttribute("data-view") === state.viewMode;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });

  if (!state.currentMovie) return;
  els.resultCard.hidden = state.viewMode !== "card";
  els.resultJsonWrap.hidden = state.viewMode !== "json";
}

async function handleCopyJson() {
  if (!state.currentMovie) return;
  const text = JSON.stringify(state.currentMovie, null, 2);
  try {
    await navigator.clipboard.writeText(text);
    els.copyLabel.textContent = "Copied!";
    setTimeout(() => {
      els.copyLabel.textContent = "Copy JSON";
    }, 1800);
  } catch {
    showError("Clipboard copy failed. Switch to the JSON tab and copy manually.");
  }
}

function handleDownloadJson() {
  if (!state.currentMovie) return;
  const slug = (state.currentMovie.title || "movie")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const filename = `${slug || "movie"}-review.json`;
  const blob = new Blob([JSON.stringify(state.currentMovie, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
  } catch {
    // Ignore storage quota errors
  }
}

function addToHistory(entry) {
  const titleKey = (entry.movie.title || "").trim().toLowerCase();
  state.history = state.history.filter(
    (item) => (item.movie?.title || "").trim().toLowerCase() !== titleKey
  );
  state.history.unshift(entry);
  state.history = state.history.slice(0, MAX_HISTORY);
  saveHistory();
  renderHistory();
}

function renderHistory() {
  if (state.history.length === 0) {
    els.historySection.hidden = true;
    els.historyGrid.innerHTML = "";
    return;
  }

  els.historySection.hidden = false;
  els.historyGrid.innerHTML = "";

  state.history.forEach((entry) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-card";

    const top = document.createElement("div");
    top.className = "history-card-top";

    const title = document.createElement("span");
    title.className = "history-card-title";
    title.textContent = entry.movie.title || "Untitled";
    top.appendChild(title);

    if (typeof entry.movie.rating === "number") {
      const rating = document.createElement("span");
      rating.className = "history-card-rating";
      rating.textContent = `★ ${entry.movie.rating}`;
      top.appendChild(rating);
    }

    const meta = document.createElement("div");
    meta.className = "history-card-meta";
    const parts = [];
    if (entry.movie.release_year) parts.push(entry.movie.release_year);
    if (entry.movie.director) parts.push(entry.movie.director);
    meta.textContent = parts.join(" • ") || "Click to load extraction";

    btn.appendChild(top);
    btn.appendChild(meta);

    btn.addEventListener("click", () => {
      els.input.value = entry.paragraph || "";
      updateCharCount();
      hideError();
      state.currentMovie = entry.movie;
      state.currentParagraph = entry.paragraph || "";
      renderMovie(entry.movie);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    els.historyGrid.appendChild(btn);
  });
}
