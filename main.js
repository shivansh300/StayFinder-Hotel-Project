import { fetchHotelById, fetchHotels } from "./api.js";
import { API_BASE_URL, DEFAULT_FILTERS, LOCATIONS } from "./config.js";
import {
  clamp,
  debounce,
  escapeHtml,
  formatCurrency,
  formatRating,
  loadJson,
  saveJson,
  truncate,
} from "./utils.js";

const SAVED_STORAGE_KEY = "stayfinder-saved-hotels";
const FALLBACK_IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 520'%3E%3Crect width='800' height='520' fill='%23dfe9e3'/%3E%3Cpath fill='%2380a899' d='M112 342h576v86H112zM172 238h84v74h-84zM306 194h84v118h-84zM440 238h84v74h-84zM574 204h62v108h-62z'/%3E%3Cpath fill='%23203a43' d='M96 428h608v34H96zM132 170h536v42H132z'/%3E%3C/svg%3E";

const elements = {
  form: document.querySelector("#hotelSearchForm"),
  searchInput: document.querySelector("#searchInput"),
  locationSelect: document.querySelector("#locationSelect"),
  sortSelect: document.querySelector("#sortSelect"),
  minPriceInput: document.querySelector("#minPriceInput"),
  maxPriceInput: document.querySelector("#maxPriceInput"),
  ratingInput: document.querySelector("#ratingInput"),
  ratingValue: document.querySelector("#ratingValue"),
  limitSelect: document.querySelector("#limitSelect"),
  resetFilters: document.querySelector("#resetFilters"),
  refreshHotels: document.querySelector("#refreshHotels"),
  cityStrip: document.querySelector("#cityStrip"),
  resultCount: document.querySelector("#resultCount"),
  resultMeta: document.querySelector("#resultMeta"),
  hotelGrid: document.querySelector("#hotelGrid"),
  emptyState: document.querySelector("#emptyState"),
  previousPage: document.querySelector("#previousPage"),
  nextPage: document.querySelector("#nextPage"),
  pageStatus: document.querySelector("#pageStatus"),
  savedList: document.querySelector("#savedList"),
  clearSaved: document.querySelector("#clearSaved"),
  dialog: document.querySelector("#hotelDialog"),
  closeDialog: document.querySelector("#closeDialog"),
  dialogContent: document.querySelector("#dialogContent"),
  hotelCardTemplate: document.querySelector("#hotelCardTemplate"),
  skeletonTemplate: document.querySelector("#skeletonTemplate"),
};

const state = {
  filters: { ...DEFAULT_FILTERS },
  hotels: [],
  count: 0,
  returned: 0,
  loading: false,
  saved: loadJson(SAVED_STORAGE_KEY, {}),
  selectedHotel: null,
  selectedPhotoIndex: 0,
};

let hotelsRequest = null;
let detailRequest = null;

function init() {
  populateLocationOptions();
  renderCityStrip();
  syncFormWithState();
  bindEvents();
  renderSavedHotels();
  fetchAndRenderHotels();
  registerServiceWorker();
}

function populateLocationOptions() {
  elements.locationSelect.innerHTML = '<option value="">All cities</option>';

  LOCATIONS.forEach((city) => {
    const option = document.createElement("option");
    option.value = city;
    option.textContent = city;
    elements.locationSelect.append(option);
  });
}

function renderCityStrip() {
  const fragment = document.createDocumentFragment();

  LOCATIONS.forEach((city) => {
    const button = document.createElement("button");
    button.className = "city-chip";
    button.type = "button";
    button.dataset.city = city;
    button.textContent = city;
    fragment.append(button);
  });

  elements.cityStrip.replaceChildren(fragment);
}

function bindEvents() {
  const autoSearch = debounce(() => {
    applyFilters({ ...readFiltersFromForm(), skip: 0 });
  }, 450);

  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    applyFilters({ ...readFiltersFromForm(), skip: 0 });
  });

  elements.searchInput.addEventListener("input", autoSearch);
  elements.locationSelect.addEventListener("change", () => {
    applyFilters({ ...readFiltersFromForm(), skip: 0 });
  });
  elements.sortSelect.addEventListener("change", () => {
    applyFilters({ ...readFiltersFromForm(), skip: 0 });
  });
  elements.minPriceInput.addEventListener("change", () => {
    applyFilters({ ...readFiltersFromForm(), skip: 0 });
  });
  elements.maxPriceInput.addEventListener("change", () => {
    applyFilters({ ...readFiltersFromForm(), skip: 0 });
  });
  elements.limitSelect.addEventListener("change", () => {
    applyFilters({ ...readFiltersFromForm(), skip: 0 });
  });
  elements.ratingInput.addEventListener("input", updateRatingLabel);
  elements.ratingInput.addEventListener("change", () => {
    applyFilters({ ...readFiltersFromForm(), skip: 0 });
  });

  elements.resetFilters.addEventListener("click", () => {
    state.filters = { ...DEFAULT_FILTERS };
    syncFormWithState();
    fetchAndRenderHotels();
  });

  elements.refreshHotels.addEventListener("click", fetchAndRenderHotels);

  elements.cityStrip.addEventListener("click", (event) => {
    const chip = event.target.closest(".city-chip");

    if (!chip) {
      return;
    }

    applyFilters({
      ...state.filters,
      location: chip.dataset.city,
      skip: 0,
    });
  });

  elements.hotelGrid.addEventListener("click", (event) => {
    const saveButton = event.target.closest(".save-button");
    const detailsButton = event.target.closest(".details-button");
    const card = event.target.closest(".hotel-card");

    if (!card) {
      return;
    }

    const hotel = findHotel(Number(card.dataset.hotelId));

    if (!hotel) {
      return;
    }

    if (saveButton) {
      toggleSavedHotel(hotel);
      return;
    }

    if (detailsButton) {
      openHotelDetails(hotel.id);
    }
  });

  elements.savedList.addEventListener("click", (event) => {
    const savedItem = event.target.closest(".saved-item");

    if (!savedItem) {
      return;
    }

    const hotelId = Number(savedItem.dataset.hotelId);

    if (event.target.closest(".remove-saved")) {
      removeSavedHotel(hotelId);
      return;
    }

    openHotelDetails(hotelId);
  });

  elements.clearSaved.addEventListener("click", () => {
    state.saved = {};
    persistSavedHotels();
    renderSavedHotels();
    renderHotelCards();
  });

  elements.previousPage.addEventListener("click", () => {
    const nextSkip = Math.max(0, state.filters.skip - state.filters.limit);
    applyFilters({ ...state.filters, skip: nextSkip });
  });

  elements.nextPage.addEventListener("click", () => {
    const nextSkip = state.filters.skip + state.filters.limit;
    applyFilters({ ...state.filters, skip: nextSkip });
  });

  elements.closeDialog.addEventListener("click", closeDialog);
  elements.dialog.addEventListener("click", (event) => {
    if (event.target === elements.dialog) {
      closeDialog();
    }
  });

  elements.dialogContent.addEventListener("click", (event) => {
    const galleryButton = event.target.closest("[data-photo-index]");
    const saveButton = event.target.closest("[data-action='toggle-save']");

    if (galleryButton && state.selectedHotel) {
      state.selectedPhotoIndex = Number(galleryButton.dataset.photoIndex);
      renderDialogContent(state.selectedHotel);
      return;
    }

    if (saveButton && state.selectedHotel) {
      toggleSavedHotel(state.selectedHotel);
      renderDialogContent(state.selectedHotel);
    }
  });
}

function readFiltersFromForm() {
  return {
    search: elements.searchInput.value.trim(),
    location: elements.locationSelect.value,
    minPrice: normalizePrice(elements.minPriceInput.value),
    maxPrice: normalizePrice(elements.maxPriceInput.value),
    minRating: elements.ratingInput.value,
    orderBy: elements.sortSelect.value,
    limit: Number(elements.limitSelect.value) || DEFAULT_FILTERS.limit,
    skip: state.filters.skip,
  };
}

function normalizePrice(value) {
  if (value === "") {
    return "";
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? String(Math.max(0, Math.round(parsed))) : "";
}

function applyFilters(nextFilters) {
  const minPrice = Number(nextFilters.minPrice);
  const maxPrice = Number(nextFilters.maxPrice);

  if (nextFilters.minPrice && nextFilters.maxPrice && minPrice > maxPrice) {
    setStatus("Check price range", "Minimum price cannot be higher than maximum price.");
    return;
  }

  state.filters = {
    ...DEFAULT_FILTERS,
    ...nextFilters,
    skip: Math.max(0, Number(nextFilters.skip) || 0),
    limit: Number(nextFilters.limit) || DEFAULT_FILTERS.limit,
  };

  syncFormWithState();
  fetchAndRenderHotels();
}

function syncFormWithState() {
  elements.searchInput.value = state.filters.search;
  elements.locationSelect.value = state.filters.location;
  elements.sortSelect.value = state.filters.orderBy;
  elements.minPriceInput.value = state.filters.minPrice;
  elements.maxPriceInput.value = state.filters.maxPrice;
  elements.ratingInput.value = state.filters.minRating;
  elements.limitSelect.value = String(state.filters.limit);
  updateRatingLabel();
  renderActiveCity();
}

function updateRatingLabel() {
  const rating = Number(elements.ratingInput.value);
  elements.ratingValue.textContent = rating > 0 ? `${rating.toFixed(1)}+` : "Any";
}

function renderActiveCity() {
  elements.cityStrip.querySelectorAll(".city-chip").forEach((chip) => {
    const isActive = chip.dataset.city === state.filters.location;
    chip.classList.toggle("is-active", isActive);
    chip.setAttribute("aria-pressed", String(isActive));
  });
}

async function fetchAndRenderHotels() {
  hotelsRequest?.abort();
  hotelsRequest = new AbortController();
  state.loading = true;
  renderLoadingCards();
  setStatus("Loading hotels", "Fetching fresh results from the API.");
  updatePagination();

  try {
    const response = await fetchHotels(state.filters, {
      signal: hotelsRequest.signal,
    });

    state.hotels = response.hotels;
    state.count = response.count;
    state.returned = response.returned;
    state.loading = false;
    renderHotelCards();
    renderResultSummary();
    updatePagination();
  } catch (error) {
    if (error.name === "AbortError") {
      return;
    }

    state.loading = false;
    state.hotels = [];
    state.count = 0;
    state.returned = 0;
    elements.hotelGrid.replaceChildren();
    elements.emptyState.hidden = true;
    setStatus("Could not load hotels", error.message || "Please try again.");
    updatePagination();
  }
}

function renderLoadingCards() {
  elements.emptyState.hidden = true;
  const fragment = document.createDocumentFragment();

  for (let index = 0; index < 6; index += 1) {
    fragment.append(elements.skeletonTemplate.content.cloneNode(true));
  }

  elements.hotelGrid.replaceChildren(fragment);
}

function renderHotelCards() {
  const fragment = document.createDocumentFragment();

  state.hotels.forEach((hotel) => {
    fragment.append(createHotelCard(hotel));
  });

  elements.hotelGrid.replaceChildren(fragment);
  elements.emptyState.hidden = state.loading || state.hotels.length > 0;
}

function createHotelCard(hotel) {
  const card = elements.hotelCardTemplate.content.firstElementChild.cloneNode(true);
  const image = card.querySelector("img");
  const saveButton = card.querySelector(".save-button");

  card.dataset.hotelId = String(hotel.id);
  setImage(image, hotel.thumbnail, `${hotel.name} in ${hotel.location}`);
  card.querySelector(".hotel-location").textContent = hotel.location;
  card.querySelector("h3").textContent = hotel.name;
  card.querySelector(".rating-pill").textContent = `${formatRating(hotel.rating)} rating`;
  card.querySelector(".hotel-description").textContent = truncate(hotel.description, 135);
  card.querySelector(".price").textContent = `${formatCurrency(hotel.price)} / night`;
  updateSaveButton(saveButton, hotel.id);

  return card;
}

function setImage(image, source, alt) {
  image.src = source || FALLBACK_IMAGE;
  image.alt = alt;
  image.onerror = () => {
    image.onerror = null;
    image.src = FALLBACK_IMAGE;
  };
}

function updateSaveButton(button, hotelId) {
  const saved = isSaved(hotelId);
  button.classList.toggle("is-saved", saved);
  button.setAttribute("aria-label", saved ? "Remove saved hotel" : "Save hotel");
  button.title = saved ? "Remove saved" : "Save hotel";
  button.querySelector("span").textContent = saved ? "-" : "+";
}

function renderResultSummary() {
  if (!state.count) {
    setStatus("0 hotels found", "Adjust the filters to broaden your search.");
    return;
  }

  const start = state.filters.skip + 1;
  const end = state.filters.skip + state.returned;
  const locationText = state.filters.location ? ` in ${state.filters.location}` : "";
  const searchText = state.filters.search ? ` matching "${state.filters.search}"` : "";

  setStatus(
    `${state.count} hotels${locationText}`,
    `Showing ${start}-${end}${searchText}, sorted by ${getSortLabel(state.filters.orderBy).toLowerCase()}.`
  );
}

function setStatus(title, meta) {
  elements.resultCount.textContent = title;
  elements.resultMeta.textContent = meta;
}

function updatePagination() {
  const totalPages = Math.max(1, Math.ceil(state.count / state.filters.limit));
  const currentPage = Math.min(totalPages, Math.floor(state.filters.skip / state.filters.limit) + 1);
  const hasNext = state.filters.skip + state.returned < state.count;

  elements.pageStatus.textContent = `Page ${currentPage} of ${totalPages}`;
  elements.previousPage.disabled = state.loading || state.filters.skip === 0;
  elements.nextPage.disabled = state.loading || !hasNext;
}

function getSortLabel(value) {
  const options = Array.from(elements.sortSelect.options);
  return options.find((option) => option.value === value)?.textContent || "Top rated";
}

function findHotel(id) {
  return state.hotels.find((hotel) => hotel.id === id) || state.saved[id] || null;
}

function isSaved(id) {
  return Boolean(state.saved[id]);
}

function toggleSavedHotel(hotel) {
  if (isSaved(hotel.id)) {
    delete state.saved[hotel.id];
  } else {
    state.saved[hotel.id] = {
      id: hotel.id,
      name: hotel.name,
      location: hotel.location,
      price: hotel.price,
      rating: hotel.rating,
      thumbnail: hotel.thumbnail,
      description: hotel.description,
      photos: hotel.photos || [],
    };
  }

  persistSavedHotels();
  renderSavedHotels();
  renderHotelCards();
}

function removeSavedHotel(id) {
  delete state.saved[id];
  persistSavedHotels();
  renderSavedHotels();
  renderHotelCards();

  if (state.selectedHotel?.id === id) {
    renderDialogContent(state.selectedHotel);
  }
}

function persistSavedHotels() {
  saveJson(SAVED_STORAGE_KEY, state.saved);
}

function renderSavedHotels() {
  const savedHotels = Object.values(state.saved);

  if (!savedHotels.length) {
    const empty = document.createElement("p");
    empty.className = "saved-empty";
    empty.textContent = "Saved hotels will appear here.";
    elements.savedList.replaceChildren(empty);
    elements.clearSaved.disabled = true;
    return;
  }

  const fragment = document.createDocumentFragment();

  savedHotels.forEach((hotel) => {
    const item = document.createElement("article");
    item.className = "saved-item";
    item.dataset.hotelId = String(hotel.id);

    const image = document.createElement("img");
    setImage(image, hotel.thumbnail, `${hotel.name} preview`);

    const content = document.createElement("div");
    const title = document.createElement("strong");
    const meta = document.createElement("span");

    title.textContent = hotel.name;
    meta.textContent = `${hotel.location} - ${formatCurrency(hotel.price)}`;
    content.append(title, meta);

    const remove = document.createElement("button");
    remove.className = "icon-button remove-saved";
    remove.type = "button";
    remove.title = "Remove saved";
    remove.setAttribute("aria-label", `Remove ${hotel.name}`);
    remove.textContent = "x";

    item.append(image, content, remove);
    fragment.append(item);
  });

  elements.savedList.replaceChildren(fragment);
  elements.clearSaved.disabled = false;
}

async function openHotelDetails(id) {
  detailRequest?.abort();
  detailRequest = new AbortController();
  state.selectedHotel = null;
  state.selectedPhotoIndex = 0;
  elements.dialogContent.innerHTML = '<div class="dialog-loading">Loading details...</div>';
  showDialog();

  try {
    const hotel = await fetchHotelById(id, {
      signal: detailRequest.signal,
    });

    state.selectedHotel = hotel;
    renderDialogContent(hotel);
  } catch (error) {
    if (error.name === "AbortError") {
      return;
    }

    elements.dialogContent.innerHTML = `
      <div class="dialog-empty">
        <strong>Details unavailable</strong>
        <span>${escapeHtml(error.message || "Please try again.")}</span>
      </div>
    `;
  }
}

function showDialog() {
  if (typeof elements.dialog.showModal === "function") {
    elements.dialog.showModal();
  } else {
    elements.dialog.setAttribute("open", "");
  }
}

function closeDialog() {
  detailRequest?.abort();

  if (elements.dialog.open) {
    elements.dialog.close();
  }
}

function renderDialogContent(hotel) {
  const photos = getPhotoList(hotel);
  const selectedIndex = clamp(state.selectedPhotoIndex, 0, Math.max(photos.length - 1, 0));
  const activePhoto = photos[selectedIndex] || FALLBACK_IMAGE;
  const saved = isSaved(hotel.id);

  state.selectedPhotoIndex = selectedIndex;
  elements.dialogContent.innerHTML = `
    <article class="detail-layout">
      <section class="detail-gallery" aria-label="${escapeHtml(hotel.name)} photos">
        <img class="detail-photo" src="${escapeHtml(activePhoto)}" alt="${escapeHtml(hotel.name)} in ${escapeHtml(hotel.location)}" />
        <div class="thumb-row">
          ${photos
            .slice(0, 6)
            .map(
              (photo, index) => `
                <button class="${index === selectedIndex ? "is-active" : ""}" type="button" data-photo-index="${index}" aria-label="Show photo ${index + 1}">
                  <img src="${escapeHtml(photo)}" alt="" />
                </button>
              `
            )
            .join("")}
        </div>
      </section>
      <section class="detail-copy">
        <p class="hotel-location">${escapeHtml(hotel.location)}</p>
        <h2>${escapeHtml(hotel.name)}</h2>
        <div class="detail-stats" aria-label="Hotel facts">
          <span>${formatRating(hotel.rating)} rating</span>
          <span>${formatCurrency(hotel.price)} / night</span>
          <span>${photos.length} photos</span>
        </div>
        <p>${escapeHtml(hotel.description)}</p>
        <div class="detail-actions">
          <button class="button primary" type="button" data-action="toggle-save">${saved ? "Saved" : "Save stay"}</button>
          <a class="button ghost" href="${API_BASE_URL}/hotels/${hotel.id}/" target="_blank" rel="noreferrer">API record</a>
        </div>
      </section>
    </article>
  `;

  const photo = elements.dialogContent.querySelector(".detail-photo");
  photo.onerror = () => {
    photo.onerror = null;
    photo.src = FALLBACK_IMAGE;
  };
}

function getPhotoList(hotel) {
  const photos = [hotel.thumbnail, ...(hotel.photos || [])].filter(Boolean);
  return [...new Set(photos)];
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

init();
