import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { FALLBACK_PHOTOS } from "./fallbackPhotos.js";
import { isAppropriateQuery } from "./queryPolicy.js";

gsap.registerPlugin(CustomEase);
CustomEase.create("hop", "0.9, 0, 0.1, 1");

const CONFIG = {
  accessKey: (import.meta.env.VITE_UNSPLASH_ACCESS_KEY || "").trim(),
  apiUrl: "https://api.unsplash.com/search/photos",
  proxyUrl: "/api/photos",
  perPage: 20,
  defaultQuery: "minimalism",
  maxQueryLength: 80,
};

const SETTINGS = {
  baseWidth: 400,
  smallHeight: 330,
  largeHeight: 500,
  itemGap: 65,
  hoverScale: 1.05,
  expandedScale: 0.4,
  dragEase: 0.075,
  momentumFactor: 200,
  overlayEaseDuration: 0.8,
  zoomDuration: 0.6,
  mouseMoveThreshold: 5,
  updateDistanceThreshold: 100,
  updateTimeThreshold: 120,
  menuTransitionDuration: 300,
  loadingScreenMaxWait: 3000,
};

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const OVERLAY_DURATION = REDUCED_MOTION ? 0.01 : SETTINGS.overlayEaseDuration;
const ZOOM_DURATION = REDUCED_MOTION ? 0.01 : SETTINGS.zoomDuration;
const MENU_TRANSITION_MS = REDUCED_MOTION ? 0 : SETTINGS.menuTransitionDuration;

const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const categoriesElement = document.getElementById("categories");
const menuIcon = document.getElementById("menu-icon");
const logoButton = document.getElementById("logo");
const container = document.querySelector(".container");
const canvas = document.getElementById("canvas");
const overlay = document.getElementById("overlay");
const statusElement = document.getElementById("status");
const statusMessage = document.getElementById("status-message");
const retryButton = document.getElementById("status-retry");
const copyrightElement = document.getElementById("copyright");

const resetSessionItem = "galleria-noir-query";

const itemSizes = [
  { width: SETTINGS.baseWidth, height: SETTINGS.smallHeight },
  { width: SETTINGS.baseWidth, height: SETTINGS.largeHeight },
];
const columns = 4;

const cellWidth = SETTINGS.baseWidth + SETTINGS.itemGap;
const cellHeight = Math.max(SETTINGS.smallHeight, SETTINGS.largeHeight) + SETTINGS.itemGap;

const storedQuery = readStoredQuery();
let query = storedQuery || CONFIG.defaultQuery;
let imageData = [];

let isDragging = false;
let startX = 0;
let startY = 0;
let targetX = 0;
let targetY = 0;
let currentX = 0;
let currentY = 0;
let dragVelocityX = 0;
let dragVelocityY = 0;
let lastDragTime = 0;
let mouseHasMoved = false;
let lastUpdateTime = 0;
let lastX = 0;
let lastY = 0;
const visibleItems = new Set();

let isExpanded = false;
let isClosingExpanded = false;
let activeItem = null;
let activeItemId = null;
let canDrag = true;
let originalPosition = null;
let expandedItem = null;
let overlayAnimation = null;

let isMenuOpen = false;
let loadToken = 0;

function readStoredQuery() {
  try {
    const stored = window.sessionStorage.getItem(resetSessionItem);
    if (!stored) return null;
    const cleaned = stored.replace(/\s+/g, " ").trim().slice(0, CONFIG.maxQueryLength);
    return cleaned && isAppropriateQuery(cleaned) ? cleaned : null;
  } catch {
    return null;
  }
}

function storeQuery(value) {
  try {
    window.sessionStorage.setItem(resetSessionItem, value);
  } catch {
    // Storage can be unavailable in privacy modes; the app still works for this visit.
  }
}

function getItemSize(row, col) {
  const sizeIndex = Math.abs((row * columns + col) % itemSizes.length);
  return itemSizes[sizeIndex];
}

function getItemId(col, row) {
  return `${col},${row}`;
}

function getItemPosition(col, row) {
  return { x: col * cellWidth, y: row * cellHeight };
}

function createNewGridItem(col, row, itemNum) {
  if (!imageData.length) return null;

  const imageObject = imageData[itemNum % imageData.length];
  const imageUrl = imageObject?.urls?.regular;
  if (!imageUrl) return null;

  const itemSize = getItemSize(row, col);
  const position = getItemPosition(col, row);
  const userName = imageObject.user?.name?.split(",")[0]?.trim() || `Image ${itemNum + 1}`;
  const imageNumber = `#${(itemNum + 1).toString().padStart(5, "0")}`;
  const altText = imageObject.alt_description || `Photo by ${userName}`;

  const item = document.createElement("button");
  item.type = "button";
  item.className = "item";
  item.id = getItemId(col, row);
  item.style.width = `${itemSize.width}px`;
  item.style.height = `${itemSize.height}px`;
  item.style.left = `${position.x}px`;
  item.style.top = `${position.y}px`;
  item.dataset.col = String(col);
  item.dataset.row = String(row);
  item.dataset.width = String(itemSize.width);
  item.dataset.height = String(itemSize.height);
  item.setAttribute("aria-label", `${altText} - ${userName}, ${imageNumber}`);

  const imageContainer = document.createElement("div");
  imageContainer.className = "item-image-container";

  const img = document.createElement("img");
  img.src = imageUrl;
  img.alt = altText;
  img.loading = "lazy";
  img.decoding = "async";
  img.draggable = false;
  img.addEventListener("error", () => {
    if (img.dataset.fellBack) return;
    const fallback = FALLBACK_PHOTOS[itemNum % FALLBACK_PHOTOS.length];
    if (fallback) {
      img.dataset.fellBack = "1";
      img.src = fallback.urls.regular;
    }
  });
  imageContainer.appendChild(img);

  const caption = document.createElement("div");
  caption.className = "item-caption";

  const name = document.createElement("div");
  name.className = "item-name";
  name.textContent = userName;

  const number = document.createElement("div");
  number.className = "item-number";
  number.textContent = imageNumber;

  caption.append(name, number);
  item.append(imageContainer, caption);

  item.addEventListener("click", (event) => {
    // Keyboard activation reports detail === 0, so it always opens the photo.
    if (isDragging || (event.detail !== 0 && mouseHasMoved)) return;
    handleItemClick(item, itemNum);
  });

  return item;
}

function updateVisibleItems() {
  const buffer = 1;
  const viewWidth = window.innerWidth;
  const viewHeight = window.innerHeight;

  const startCol = Math.floor((-currentX - viewWidth / 2) / cellWidth) - buffer;
  const endCol = Math.ceil((-currentX + viewWidth / 2) / cellWidth) + buffer;
  const startRow = Math.floor((-currentY - viewHeight / 2) / cellHeight) - buffer;
  const endRow = Math.ceil((-currentY + viewHeight / 2) / cellHeight) + buffer;

  const currentItems = new Set();

  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const itemId = getItemId(col, row);
      currentItems.add(itemId);

      if (visibleItems.has(itemId)) continue;
      if (activeItemId === itemId && isExpanded) continue;

      const itemNum = Math.abs((row * columns + col) % (imageData.length || 20));
      const item = createNewGridItem(col, row, itemNum);

      if (item) {
        canvas.appendChild(item);
        visibleItems.add(itemId);
      }
    }
  }

  visibleItems.forEach((itemId) => {
    if (!currentItems.has(itemId) || (activeItemId === itemId && isExpanded)) {
      const item = document.getElementById(itemId);
      if (item && item.parentNode === canvas) {
        canvas.removeChild(item);
      }
      visibleItems.delete(itemId);
    }
  });
}

function animateOverlayIn() {
  overlayAnimation?.kill();
  overlayAnimation = gsap.to(overlay, {
    opacity: 0.9,
    duration: OVERLAY_DURATION,
    ease: "power2.inOut",
    overwrite: true,
  });
}

function animateOverlayOut() {
  overlayAnimation?.kill();
  overlayAnimation = gsap.to(overlay, {
    opacity: 0,
    duration: OVERLAY_DURATION,
    ease: "power2.inOut",
  });
}

function handleItemClick(item, itemIndex) {
  if (isExpanded) {
    closeExpandedItem();
  } else {
    expandItem(item, itemIndex);
  }
}

function expandItem(item) {
  if (isExpanded || isClosingExpanded) return;

  isExpanded = true;
  activeItem = item;
  activeItemId = item.id;
  canDrag = false;
  container.style.cursor = "auto";

  const itemImg = item.querySelector("img");
  const itemWidth = Number(item.dataset.width);
  const itemHeight = Number(item.dataset.height);
  const rect = item.getBoundingClientRect();

  originalPosition = {
    id: item.id,
    rect,
    width: itemWidth,
    height: itemHeight,
  };

  overlay.classList.add("active");
  animateOverlayIn();

  const expanded = document.createElement("button");
  expanded.type = "button";
  expanded.className = "expanded-item";
  expanded.style.width = `${itemWidth}px`;
  expanded.style.height = `${itemHeight}px`;
  expanded.setAttribute("aria-label", `Close full-size preview of ${itemImg?.alt || "photo"}`);

  const expandedImg = document.createElement("img");
  expandedImg.src = itemImg?.src || "";
  expandedImg.alt = itemImg?.alt || "";
  expandedImg.decoding = "async";
  expanded.appendChild(expandedImg);
  expanded.addEventListener("click", closeExpandedItem);

  document.body.appendChild(expanded);
  expandedItem = expanded;
  expanded.focus({ preventScroll: true });

  gsap.set(activeItem, { opacity: 0 });

  document.querySelectorAll(".item").forEach((el) => {
    if (el !== activeItem) {
      gsap.to(el, { opacity: 0, duration: OVERLAY_DURATION, ease: "power2.inOut" });
    }
  });

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  let scaleFactor;
  if (viewportWidth <= 768) {
    scaleFactor = 0.85;
  } else if (viewportWidth <= 1024) {
    scaleFactor = 0.7;
  } else {
    scaleFactor = SETTINGS.expandedScale;
  }

  let targetWidth = viewportWidth * scaleFactor;
  const aspectRatio = itemHeight / itemWidth;
  let targetHeight = targetWidth * aspectRatio;

  const maxHeight = viewportHeight * 0.9;
  if (targetHeight > maxHeight) {
    targetHeight = maxHeight;
    targetWidth = targetHeight / aspectRatio;
  }

  gsap.fromTo(
    expandedItem,
    {
      width: itemWidth,
      height: itemHeight,
      x: rect.left + itemWidth / 2 - viewportWidth / 2,
      y: rect.top + itemHeight / 2 - viewportHeight / 2,
    },
    {
      width: targetWidth,
      height: targetHeight,
      x: 0,
      y: 0,
      duration: ZOOM_DURATION,
      ease: "hop",
    }
  );
}

function closeExpandedItem() {
  if (!expandedItem || !originalPosition || isClosingExpanded) return;
  isClosingExpanded = true;

  const closingItemId = activeItemId;
  const restoreFocus = expandedItem.contains(document.activeElement);

  animateOverlayOut();

  document.querySelectorAll(".item").forEach((el) => {
    if (el.id !== activeItemId) {
      gsap.to(el, {
        opacity: 1,
        duration: OVERLAY_DURATION,
        delay: REDUCED_MOTION ? 0 : 0.3,
        ease: "power2.inOut",
      });
    }
  });

  const originalRect = originalPosition.rect;
  const originalWidth = originalPosition.width;
  const originalHeight = originalPosition.height;

  gsap.to(expandedItem, {
    width: originalWidth,
    height: originalHeight,
    x: originalRect.left + originalWidth / 2 - window.innerWidth / 2,
    y: originalRect.top + originalHeight / 2 - window.innerHeight / 2,
    duration: ZOOM_DURATION,
    ease: "hop",
    onComplete: () => {
      if (activeItem) {
        gsap.set(activeItem, { opacity: 1 });
      }

      window.setTimeout(
        () => {
          expandedItem?.remove();
          expandedItem = null;
          isExpanded = false;
          isClosingExpanded = false;
          activeItem = null;
          originalPosition = null;
          activeItemId = null;
          canDrag = true;
          container.style.cursor = "grab";
          dragVelocityX = 0;
          dragVelocityY = 0;
          overlay.classList.remove("active");

          if (restoreFocus) {
            document.getElementById(closingItemId)?.focus({ preventScroll: true });
          }
        },
        REDUCED_MOTION ? 0 : 100
      );
    },
  });
}

function animate() {
  if (canDrag) {
    const ease = SETTINGS.dragEase;
    currentX += (targetX - currentX) * ease;
    currentY += (targetY - currentY) * ease;
    canvas.style.transform = `translate(${currentX}px, ${currentY}px)`;

    const now = Date.now();
    const distMoved = Math.hypot(currentX - lastX, currentY - lastY);

    if (
      distMoved > SETTINGS.updateDistanceThreshold ||
      now - lastUpdateTime > SETTINGS.updateTimeThreshold
    ) {
      updateVisibleItems();
      lastX = currentX;
      lastY = currentY;
      lastUpdateTime = now;
    }
  }
  requestAnimationFrame(animate);
}

function startDrag(clientX, clientY) {
  isDragging = true;
  mouseHasMoved = false;
  dragVelocityX = 0;
  dragVelocityY = 0;
  lastDragTime = Date.now();
  startX = clientX;
  startY = clientY;
}

function applyDragDelta(clientX, clientY) {
  const dx = clientX - startX;
  const dy = clientY - startY;

  if (
    Math.abs(dx) > SETTINGS.mouseMoveThreshold ||
    Math.abs(dy) > SETTINGS.mouseMoveThreshold
  ) {
    mouseHasMoved = true;
  }

  const now = Date.now();
  const dt = Math.max(10, now - lastDragTime);
  lastDragTime = now;

  dragVelocityX = dx / dt;
  dragVelocityY = dy / dt;

  targetX += dx;
  targetY += dy;

  startX = clientX;
  startY = clientY;
}

function endDrag() {
  if (!isDragging) return;
  isDragging = false;

  if (canDrag) {
    container.style.cursor = "grab";
    if (Math.abs(dragVelocityX) > 0.1 || Math.abs(dragVelocityY) > 0.1) {
      targetX += dragVelocityX * SETTINGS.momentumFactor;
      targetY += dragVelocityY * SETTINGS.momentumFactor;
    }
  }
}

container.addEventListener("mousedown", (event) => {
  if (!canDrag || event.button !== 0) return;
  startDrag(event.clientX, event.clientY);
  container.style.cursor = "grabbing";
});

window.addEventListener("mouseup", endDrag);

container.addEventListener(
  "touchstart",
  (event) => {
    if (!canDrag || !event.touches[0]) return;
    startDrag(event.touches[0].clientX, event.touches[0].clientY);
  },
  { passive: true }
);

window.addEventListener("touchend", endDrag);
window.addEventListener("touchcancel", endDrag);

window.addEventListener(
  "mousemove",
  (event) => {
    if (!isDragging || !canDrag) return;
    applyDragDelta(event.clientX, event.clientY);
  },
  { passive: true }
);

window.addEventListener(
  "touchmove",
  (event) => {
    if (!isDragging || !canDrag || !event.touches[0]) return;
    if (event.cancelable) event.preventDefault();
    applyDragDelta(event.touches[0].clientX, event.touches[0].clientY);
  },
  { passive: false }
);

window.addEventListener(
  "wheel",
  (event) => {
    // Let pinch-zoom gestures through to the browser.
    if (!canDrag || event.ctrlKey) return;
    event.preventDefault();

    const scrollMultiplier = 2;
    targetX -= event.deltaX * scrollMultiplier;
    targetY -= event.deltaY * scrollMultiplier;
  },
  { passive: false }
);

overlay.addEventListener("click", () => {
  if (isExpanded) closeExpandedItem();
});

window.addEventListener("resize", () => {
  if (isExpanded && expandedItem && originalPosition) {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let scaleFactor;
    if (viewportWidth <= 768) {
      scaleFactor = 0.85;
    } else if (viewportWidth <= 1024) {
      scaleFactor = 0.7;
    } else {
      scaleFactor = SETTINGS.expandedScale;
    }

    const originalWidth = originalPosition.width;
    const originalHeight = originalPosition.height;
    const aspectRatio = originalHeight / originalWidth;

    let targetWidth = viewportWidth * scaleFactor;
    let targetHeight = targetWidth * aspectRatio;

    const maxHeight = viewportHeight * 0.9;
    if (targetHeight > maxHeight) {
      targetHeight = maxHeight;
      targetWidth = targetHeight / aspectRatio;
    }

    gsap.to(expandedItem, {
      width: targetWidth,
      height: targetHeight,
      duration: REDUCED_MOTION ? 0.01 : 0.3,
      ease: "power2.out",
    });
  } else {
    updateVisibleItems();
  }
});

function openMenu() {
  if (isExpanded || menuIcon.disabled) return;
  isMenuOpen = true;
  categoriesElement.hidden = false;
  categoriesElement.removeAttribute("inert");
  menuIcon.setAttribute("aria-expanded", "true");
  // Force a style flush so the fade-in transition starts from the hidden state.
  void categoriesElement.offsetWidth;
  categoriesElement.classList.remove("hidden");
  searchInput.focus({ preventScroll: true });
}

function closeMenu({ restoreFocus = false } = {}) {
  if (!isMenuOpen) return;
  isMenuOpen = false;
  categoriesElement.classList.add("hidden");
  categoriesElement.setAttribute("inert", "");
  menuIcon.setAttribute("aria-expanded", "false");
  if (restoreFocus) menuIcon.focus({ preventScroll: true });

  window.setTimeout(() => {
    if (!isMenuOpen) categoriesElement.hidden = true;
  }, MENU_TRANSITION_MS);
}

function syncActiveCategory() {
  document.querySelectorAll("button.category").forEach((button) => {
    button.classList.toggle("active", button.dataset.keyword === query);
  });
}

function runQuery(nextQuery, { activeCategory = null } = {}) {
  const cleaned = nextQuery.replace(/\s+/g, " ").trim().slice(0, CONFIG.maxQueryLength);
  if (!cleaned || !isAppropriateQuery(cleaned)) return false;

  query = cleaned;
  document.querySelectorAll("button.category.active").forEach((el) => el.classList.remove("active"));
  if (activeCategory) activeCategory.classList.add("active");

  storeQuery(query);
  closeMenu();
  loadImages();
  return true;
}

menuIcon.addEventListener("click", () => {
  if (menuIcon.disabled) return;
  if (isMenuOpen) closeMenu({ restoreFocus: true });
  else openMenu();
});

document.addEventListener("click", (event) => {
  if (!isMenuOpen) return;
  if (categoriesElement.contains(event.target) || menuIcon.contains(event.target)) return;
  closeMenu();
});

logoButton.addEventListener("click", () => {
  searchInput.value = "";
  runQuery(CONFIG.defaultQuery);
});

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const value = searchInput.value.trim();
  if (!value) {
    searchInput.focus();
    return;
  }

  if (!isAppropriateQuery(value)) {
    showContentWarning(value);
    searchInput.value = "";
    return;
  }

  searchInput.value = "";
  runQuery(value);
});

categoriesElement.addEventListener("click", (event) => {
  const button = event.target.closest("button.category");
  if (!button) return;

  const keyword = button.dataset.keyword || "";
  if (!keyword) return;

  if (button.classList.contains("active") && keyword === query) {
    closeMenu({ restoreFocus: true });
    return;
  }

  if (!isAppropriateQuery(keyword)) {
    showContentWarning(keyword);
    return;
  }

  searchInput.value = "";
  runQuery(keyword, { activeCategory: button });
});

function showContentWarning(blockedQuery) {
  const existingModal = document.querySelector(".content-warning-modal");
  if (existingModal) {
    existingModal.querySelector("button")?.focus();
    return;
  }

  const returnFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : searchInput;

  const backdrop = document.createElement("div");
  backdrop.className = "content-warning-modal";

  const dialog = document.createElement("div");
  dialog.className = "modal-content";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "content-warning-title");
  dialog.setAttribute("aria-describedby", "content-warning-text");

  const title = document.createElement("h3");
  title.id = "content-warning-title";
  title.textContent = "Content Filter";

  const text = document.createElement("p");
  text.id = "content-warning-text";
  text.textContent = `Sorry, the search term "${blockedQuery}" contains inappropriate content and cannot be used. Please try a different search term.`;

  const okButton = document.createElement("button");
  okButton.type = "button";
  okButton.className = "ghost-button";
  okButton.textContent = "OK";

  dialog.append(title, text, okButton);
  backdrop.appendChild(dialog);

  const closeModal = () => {
    document.removeEventListener("keydown", handleKeyDown, true);
    backdrop.remove();
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  };

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeModal();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = dialog.querySelectorAll("button, [href], input, select, textarea");
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  okButton.addEventListener("click", (event) => {
    event.stopPropagation();
    closeModal();
  });
  backdrop.addEventListener("click", (event) => {
    if (event.target !== backdrop) return;
    // Keep the dismiss click from reaching the document-level outside-click handler.
    event.stopPropagation();
    closeModal();
  });

  document.addEventListener("keydown", handleKeyDown, true);
  document.body.appendChild(backdrop);
  okButton.focus({ preventScroll: true });
}

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.key !== "Escape") return;
  if (isExpanded) {
    closeExpandedItem();
    return;
  }
  if (isMenuOpen) closeMenu({ restoreFocus: true });
});

retryButton.addEventListener("click", () => {
  loadImages();
});

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function createLoadingScreen() {
  const existing = document.getElementById("loading-screen");
  if (existing) {
    const label = existing.querySelector("#query-text");
    if (label) label.textContent = query;
    existing.classList.remove("is-hidden");
    return existing;
  }

  const screen = document.createElement("div");
  screen.id = "loading-screen";
  screen.setAttribute("role", "status");
  screen.setAttribute("aria-live", "polite");

  const loader = document.createElement("div");
  loader.className = "loader";
  loader.setAttribute("aria-hidden", "true");
  for (const delayClass of ["d-0", "d-1", "d-2", "d-1", "d-2", "d-2", "d-3", "d-3", "d-4"]) {
    const cell = document.createElement("div");
    cell.className = `cell ${delayClass}`;
    loader.appendChild(cell);
  }

  const label = document.createElement("p");
  label.id = "query-text";
  label.textContent = query;

  screen.append(loader, label);
  document.body.appendChild(screen);
  return screen;
}

async function removeLoadingScreen(token) {
  const loadingScreen = document.getElementById("loading-screen");
  if (!loadingScreen) return;

  // Only wait for images that are actually on screen; everything else loads lazily.
  const visibleImages = Array.from(document.images).filter((img) => {
    const rect = img.getBoundingClientRect();
    return (
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth
    );
  });

  const imagesReady = Promise.all(
    visibleImages.map((img) =>
      typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve()
    )
  );

  await Promise.race([imagesReady, delay(SETTINGS.loadingScreenMaxWait)]);
  if (token !== loadToken) return;

  loadingScreen.classList.add("is-hidden");
  await delay(400);
  if (token !== loadToken) return;

  loadingScreen.remove();
}

function showStatus(message, { retry = false, notice = false } = {}) {
  statusMessage.textContent = message;
  retryButton.hidden = !retry;
  statusElement.classList.toggle("is-notice", notice);
  statusElement.hidden = false;
}

function hideStatus() {
  statusMessage.textContent = "";
  retryButton.hidden = true;
  statusElement.classList.remove("is-notice");
  statusElement.hidden = true;
}

function resetGrid() {
  canvas.replaceChildren();
  visibleItems.clear();

  currentX = 0;
  currentY = 0;
  targetX = 0;
  targetY = 0;
  lastX = 0;
  lastY = 0;
  canvas.style.transform = "translate(0px, 0px)";
}

function describeLoadError(error) {
  if (error?.message === "missing-access-key") {
    return "Photo search isn't configured. Add VITE_UNSPLASH_ACCESS_KEY to your environment and reload.";
  }
  if (error?.message?.startsWith("unsplash-http-") || error?.message?.startsWith("proxy-http-")) {
    const status = error.message.split("-").pop();
    return `The photo service returned an error (${status}). Please try again.`;
  }
  return "Couldn't load photos. Check your connection and try again.";
}

const photoCache = new Map();

async function requestPhotosFromProxy(searchQuery) {
  const params = new URLSearchParams({ query: searchQuery });
  const res = await fetch(`${CONFIG.proxyUrl}?${params.toString()}`, {
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw Object.assign(new Error(`proxy-http-${res.status}`), {
      retryable: res.status >= 500,
    });
  }

  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
}

async function requestPhotosDirect(searchQuery) {
  if (!CONFIG.accessKey) {
    throw Object.assign(new Error("missing-access-key"), { retryable: false });
  }

  const params = new URLSearchParams({
    query: searchQuery,
    per_page: String(CONFIG.perPage),
    content_filter: "high",
  });

  const res = await fetch(`${CONFIG.apiUrl}?${params.toString()}`, {
    headers: {
      Authorization: `Client-ID ${CONFIG.accessKey}`,
    },
  });

  if (!res.ok) {
    throw Object.assign(new Error(`unsplash-http-${res.status}`), {
      retryable: res.status !== 401 && res.status !== 403,
    });
  }

  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
}

async function fetchPhotoResults(searchQuery) {
  if (photoCache.has(searchQuery)) return photoCache.get(searchQuery);

  const requesters = import.meta.env.DEV
    ? [requestPhotosDirect]
    : [requestPhotosFromProxy, requestPhotosDirect];

  let lastError;
  for (const requestPhotos of requesters) {
    try {
      const results = await requestPhotos(searchQuery);
      photoCache.set(searchQuery, results);
      return results;
    } catch (error) {
      if (error?.message !== "missing-access-key" || !lastError) {
        lastError = error;
      }
    }
  }

  throw lastError;
}

async function loadImages() {
  const token = ++loadToken;
  menuIcon.disabled = true;
  closeMenu();
  hideStatus();
  const loadingScreen = createLoadingScreen();
  loadingScreen.classList.remove("is-hidden");

  try {
    const results = await fetchPhotoResults(query);
    if (token !== loadToken) return;

    imageData = results;
    resetGrid();

    if (imageData.length === 0) {
      showStatus(`No photos found for "${query}". Try another search.`);
    } else {
      updateVisibleItems();
    }

    await removeLoadingScreen(token);
  } catch (error) {
    if (token !== loadToken) return;

    console.error("[Galleria Noir] Failed to load photos:", error);
    imageData = FALLBACK_PHOTOS;
    resetGrid();
    updateVisibleItems();
    showStatus(
      "Live photo search is unavailable right now. Showing our curated collection instead.",
      { retry: true, notice: true }
    );
    await removeLoadingScreen(token);
  } finally {
    if (token === loadToken) menuIcon.disabled = false;
  }
}

function initializeCanvasSystem() {
  animate();
  container.style.cursor = "grab";
}

copyrightElement.textContent = `Galleria Noir © ${new Date().getFullYear()}`;
storeQuery(query);
syncActiveCategory();
initializeCanvasSystem();
loadImages();
