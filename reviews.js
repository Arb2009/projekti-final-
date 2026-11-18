import { manualReviews } from "./manual-reviews.js";

// Review module: loads visitor submissions, renders translations, and submits new reviews.
const reviewsContainer = document.getElementById("place-panel");
const reviewCache = new Map();
let requestVersion = 0;

// Localized labels and messages for every review UI state.
const reviewTranslations = {
  en: {
    loading: "Loading…", visitorReviews: "Visitor reviews", visitorNotice: "Reviews are submitted by visitors and are not independently verified.",
    notRated: "Not rated yet", myReview: "MY REVIEW", yourReview: "Your review", entry: "entry", entries: "entries",
    manuallyAdded: "Manually added reviews", manuallyBadge: "MANUALLY ADDED", manuallyNotice: "Source-linked entries added by the site owner; not included in visitor ratings.",
    source: "Source", yourName: "Your name", nameExample: "e.g. Alex", yourRating: "Your rating", chooseRating: "Choose a rating from 1 to 5 stars",
    reviewLabel: "Your review", reviewPlaceholder: "What should another traveller know?", publicNotice: "Your review will be publicly visible.",
    submit: "Submit review", submitting: "Submitting…", outOfFive: "out of 5 stars", fallbackName: "You",
    unavailable: "The review service is unavailable. Please try again later.", localSaved: "The review service is unavailable, but your review has been saved locally for this browser.",
  },
  sq: {
    loading: "Po ngarkohet…", visitorReviews: "Vlerësimet e vizitorëve", visitorNotice: "Vlerësimet janë dërguar nga vizitorët dhe nuk janë verifikuar nga faqja.",
    notRated: "Ende pa vlerësim", myReview: "VLERËSIMI IM", yourReview: "Vlerësimi juaj", entry: "vlerësim", entries: "vlerësime",
    manuallyAdded: "Vlerësimet e shtuar manualisht", manuallyBadge: "SHTUAR MANUALISHT", manuallyNotice: "Regjistrime me burim, të shtuar nga pronari i faqes; nuk përfshihen në vlerësimet e vizitorëve.",
    source: "Burimi", yourName: "Emri juaj", nameExample: "p.sh. Alex", yourRating: "Vlerësimi juaj", chooseRating: "Zgjidhni një vlerësim nga 1 deri në 5 yje",
    reviewLabel: "Vlerësimi juaj", reviewPlaceholder: "Çfarë duhet të dijë një udhëtar tjetër?", publicNotice: "Vlerësimi juaj do të jetë i dukshëm publikisht.",
    submit: "Dërgo vlerësimin", submitting: "Po dërgohet…", outOfFive: "nga 5 yje", fallbackName: "Ju",
    unavailable: "Shërbimi i vlerësimeve nuk është i disponueshëm. Provoni përsëri më vonë.", localSaved: "Shërbimi i vlerësimeve nuk është i disponueshëm, por vlerësimi juaj u ruajt lokalisht në këtë shfletues.",
  },
  sr: {
    loading: "Učitava se…", visitorReviews: "Recenzije posetilaca", visitorNotice: "Recenzije su poslali posetioci i nisu nezavisno proverene.",
    notRated: "Još nije ocenjeno", myReview: "MOJA RECENZIJA", yourReview: "Vaša recenzija", entry: "unos", entries: "unosa",
    manuallyAdded: "Ručno dodate recenzije", manuallyBadge: "RUČNO DODATO", manuallyNotice: "Unosi sa izvorom koje je dodao vlasnik sajta; nisu uključeni u ocene posetilaca.",
    source: "Izvor", yourName: "Vaše ime", nameExample: "npr. Aleksa", yourRating: "Vaša ocena", chooseRating: "Izaberite ocenu od 1 do 5 zvezdica",
    reviewLabel: "Vaša recenzija", reviewPlaceholder: "Šta drugi putnik treba da zna?", publicNotice: "Vaša recenzija će biti javno vidljiva.",
    submit: "Pošalji recenziju", submitting: "Šalje se…", outOfFive: "od 5 zvezdica", fallbackName: "Vi",
    unavailable: "Servis za recenzije nije dostupan. Pokušajte ponovo kasnije.", localSaved: "Servis za recenzije nije dostupan, ali je vaša recenzija sačuvana lokalno u ovom pregledaču.",
  },
};

function getReviewLanguage() {
  return reviewTranslations[document.documentElement.lang] ? document.documentElement.lang : "en";
}

function rt(key) {
  const language = getReviewLanguage();
  return reviewTranslations[language][key] || reviewTranslations.en[key] || "";
}
const demonstrationReviews = {
  "rugova-canyon": [
    { rating: 5, text: "Fictional sample: the canyon viewpoints make a memorable stop on a mountain drive." },
    { rating: 4, text: "Fictional sample: allow extra time for the scenery, and check local road conditions before setting out." },
  ],
  "prizren": [
    { rating: 5, text: "Fictional sample: the old streets and riverside are lovely to explore on foot." },
  ],
  "mirusha-waterfalls": [
    { rating: 5, text: "Fictional sample: wear shoes suited to uneven paths and check access after wet weather." },
  ],
};

// Read browser-local fallback reviews in case the review API is unavailable.
function getLocalSubmittedReviews(destinationId) {
  try {
    const raw = localStorage.getItem("kosovo-user-reviews");
    const all = raw ? JSON.parse(raw) : {};
    return Array.isArray(all[destinationId]) ? all[destinationId] : [];
  } catch {
    return [];
  }
}

function saveLocalSubmittedReviews(destinationId, reviews) {
  try {
    const raw = localStorage.getItem("kosovo-user-reviews");
    const all = raw ? JSON.parse(raw) : {};
    all[destinationId] = reviews;
    localStorage.setItem("kosovo-user-reviews", JSON.stringify(all));
  } catch {
    // Ignore storage errors and keep the in-page review rendering working.
  }
}

function addLocalSubmittedReview(destinationId, review) {
  const reviews = getLocalSubmittedReviews(destinationId);
  reviews.unshift({
    ...review,
    createdAt: review.createdAt || new Date().toISOString(),
    localOnly: true,
  });
  saveLocalSubmittedReviews(destinationId, reviews);
}

// Render loading, API, fallback, manual, and locally submitted review sections.
export async function renderReviews(destination) {
  const version = ++requestVersion;
  const section = reviewsContainer.querySelector(".reviews-section");
  if (!section) return;
  section.innerHTML = `<div class="panel-section-heading"><h4>${rt("visitorReviews")}</h4><span class="review-average">${rt("loading")}</span></div><p class="review-notice">${rt("visitorNotice")}</p>`;
  try {
    const result = await getReviews(destination.id);
    if (version !== requestVersion || !reviewsContainer.querySelector(".reviews-section")) return;
    section.innerHTML = renderReviewList(result, destination, manualReviews);
    attachReviewForm(section, destination);
  } catch {
    if (version !== requestVersion || !reviewsContainer.querySelector(".reviews-section")) return;
    const localReviews = getLocalSubmittedReviews(destination.id);
    const fallbackData = {
      reviews: [],
      count: localReviews.length,
      average: localReviews.length ? localReviews.reduce((sum, review) => sum + Number(review.rating), 0) / localReviews.length : 0,
    };
    section.innerHTML = renderReviewList(fallbackData, destination, manualReviews);
    attachReviewForm(section, destination);
  }
}

async function getReviews(destinationId, force = false) {
  if (!force && reviewCache.has(destinationId)) return reviewCache.get(destinationId);
  const response = await fetch(`/api/reviews?destinationId=${encodeURIComponent(destinationId)}`);
  if (!response.ok) throw new Error("Review service unavailable");
  const data = await response.json();
  reviewCache.set(destinationId, data);
  return data;
}

function renderUserReviewSection(destination) {
  const reviews = getLocalSubmittedReviews(destination.id);
  if (!reviews.length) return "";
  const items = reviews.map((review) => `
    <article class="review-item user-review-item">
      <div class="review-topline"><span class="review-author">${escapeHtml(review.name)}</span><span class="demo-review-badge">${rt("myReview")}</span><time class="review-date" datetime="${escapeHtml(review.createdAt)}">${formatDate(review.createdAt)}</time></div>
      <span class="rating-stars" aria-label="${review.rating} ${rt("outOfFive")}">${starText(review.rating)}</span>
      <p>${escapeHtml(review.text)}</p>
    </article>`).join("");
  return `<section class="user-review-section" aria-label="${rt("yourReview")}">
    <div class="panel-section-heading"><h4>${rt("yourReview")}</h4><span>${reviews.length} ${reviews.length === 1 ? rt("entry") : rt("entries")}</span></div>
    <div class="reviews-list">${items}</div>
  </section>`;
}

function renderReviewList(data, destination, manualReviews) {
  const backendReviews = Array.isArray(data.reviews) ? data.reviews : [];
  const localReviews = getLocalSubmittedReviews(destination.id);
  const allReviews = [...localReviews, ...backendReviews];
  const averageValue = allReviews.length ? allReviews.reduce((sum, review) => sum + Number(review.rating), 0) / allReviews.length : 0;
  const average = allReviews.length ? `${Number(averageValue).toFixed(1)} <span class="rating-stars">${starText(Math.round(averageValue))}</span> <span>(${allReviews.length})</span>` : rt("notRated");
  const items = backendReviews.map((review) => `
    <article class="review-item">
      <div class="review-topline"><span class="review-author">${escapeHtml(review.name)}</span><time class="review-date" datetime="${escapeHtml(review.createdAt)}">${formatDate(review.createdAt)}</time></div>
      <span class="rating-stars" aria-label="${review.rating} ${rt("outOfFive")}">${starText(review.rating)}</span>
      <p>${escapeHtml(review.text)}</p>
    </article>`).join("");
  return `<div class="panel-section-heading"><h4>${rt("visitorReviews")}</h4><span class="review-average">${average}</span></div>
    <p class="review-notice">${rt("visitorNotice")}</p>
    <div class="reviews-list">${items}</div>
    ${renderUserReviewSection(destination)}
    ${renderManualReviews(destination, manualReviews)}
    <div class="review-form-mount"></div>`;
}

function renderManualReviews(destination, reviews) {
  const entries = reviews.filter((review) => review.destinationId === destination.id)
    .filter((review) => typeof review.name === "string" && typeof review.text === "string" && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5 && safeExternalUrl(review.sourceUrl));
  if (!entries.length) return "";
  const items = entries.map((review) => {
    const sourceUrl = safeExternalUrl(review.sourceUrl);
    const date = review.date ? `<time class="review-date" datetime="${escapeHtml(review.date)}">${formatDate(review.date)}</time>` : "";
    return `<article class="review-item manual-review-item">
      <div class="review-topline"><span class="review-author">${escapeHtml(review.name)}</span><span class="manual-review-badge">${rt("manuallyBadge")}</span>${date}</div>
      <span class="rating-stars" aria-label="${review.rating} ${rt("outOfFive")}">${starText(review.rating)}</span>
      <p>${escapeHtml(review.text)}</p>
      <a class="manual-review-source" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">${rt("source")}: ${escapeHtml(review.source || rt("visitorReviews"))} ↗</a>
    </article>`;
  }).join("");
  return `<section class="manual-review-section" aria-label="${rt("manuallyAdded")}">
    <div class="panel-section-heading"><h4>${rt("manuallyAdded")}</h4><span>${entries.length} ${entries.length === 1 ? rt("entry") : rt("entries")}</span></div>
    <p class="manual-review-disclaimer">${rt("manuallyNotice")}</p>
    <div class="reviews-list">${items}</div>
  </section>`;
}

// Build the review form and handle local/API submission fallback.
function attachReviewForm(section, destination) {
  const mount = section.querySelector(".review-form-mount");
  if (!mount) return;
  mount.innerHTML = `<form class="review-form">
    <label for="review-name">${rt("yourName")}</label><input id="review-name" name="name" type="text" maxlength="60" required autocomplete="name" placeholder="${rt("nameExample")}">
    <fieldset style="margin:0;padding:0;border:0"><legend class="visually-hidden">${rt("yourRating")}</legend><div class="star-picker" role="radiogroup" aria-label="${rt("chooseRating")}">
      ${[5, 4, 3, 2, 1].map((rating) => `<input id="rating-${rating}" name="rating" type="radio" value="${rating}" required><label for="rating-${rating}" title="${rating} ${rt("outOfFive")}" aria-label="${rating} ${rt("outOfFive")}">★</label>`).join("")}
    </div></fieldset>
    <label for="review-text">${rt("reviewLabel")}</label><textarea id="review-text" name="text" maxlength="1000" required placeholder="${rt("reviewPlaceholder")}"></textarea>
    <p class="review-notice">${rt("publicNotice")}</p><p class="review-error" role="alert" hidden></p>
    <button class="button-primary" type="submit">${rt("submit")} <span aria-hidden="true">↗</span></button>
  </form>`;
  mount.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector("button[type='submit']");
    const error = form.querySelector(".review-error");
    const data = new FormData(form);
    submit.disabled = true;
    submit.textContent = rt("submitting");
    error.hidden = true;
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinationId: destination.id, name: data.get("name"), rating: Number(data.get("rating")), text: data.get("text") }),
      });
      let result = {};
      try { result = await response.json(); } catch { /* A missing API can return an HTML error page. */ }
      if (!response.ok) throw new Error(result.error || rt("unavailable"));
      form.reset();
      reviewCache.delete(destination.id);
      await renderReviews(destination);
    } catch (submissionError) {
      const submittedReview = {
        name: data.get("name") || rt("fallbackName"),
        rating: Number(data.get("rating")) || 5,
        text: String(data.get("text") || ""),
        createdAt: new Date().toISOString(),
      };
      if (submittedReview.text.trim()) {
        addLocalSubmittedReview(destination.id, submittedReview);
        await renderReviews(destination);
      }
      error.textContent = submissionError.message === "Failed to fetch" ? rt("localSaved") : translateSubmissionError(submissionError.message);
      error.hidden = false;
      submit.disabled = false;
      submit.innerHTML = `${rt("submit")} <span aria-hidden="true">↗</span>`;
    }
  });
}

function starText(rating) { return `${"★".repeat(Math.min(5, Math.max(0, Math.round(rating)) ))}${"☆".repeat(Math.max(0, 5 - Math.round(rating)))}`; }
function safeExternalUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch { return null; }
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]); }
function translateSubmissionError(message) {
  const language = getReviewLanguage();
  if (message === "The review service is unavailable. Please try again later.") return rt("unavailable");
  if (language === "sq") {
    if (message.includes("at least 2 characters")) return "Emri duhet të ketë të paktën 2 karaktere.";
    if (message.includes("Choose a rating")) return "Zgjidhni një vlerësim nga 1 deri në 5 yje.";
    if (message.includes("at least 10 characters")) return "Vlerësimi duhet të ketë të paktën 10 karaktere.";
  }
  if (language === "sr") {
    if (message.includes("at least 2 characters")) return "Ime mora imati najmanje 2 karaktera.";
    if (message.includes("Choose a rating")) return "Izaberite ocenu od 1 do 5 zvezdica.";
    if (message.includes("at least 10 characters")) return "Recenzija mora imati najmanje 10 karaktera.";
  }
  return message;
}
function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const locale = getReviewLanguage() === "sq" ? "sq-AL" : getReviewLanguage() === "sr" ? "sr-RS" : "en-GB";
  return new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" }).format(date);
}