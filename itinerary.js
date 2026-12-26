// @ts-check
/**
 * @typedef {"" | Date} MainEventTime
 * @typedef {"remove" | "down" | "up"} RowAction
 * @typedef {{mainEventTime: MainEventTime, mainEventName: string, taskMinutes: number[], taskNames: string[], action: RowAction}} ItineraryState
 * @typedef {any} Field
 * @typedef {{getElementById: (id: string) => Field}} ItineraryDocument
 * @typedef {{getItem: (key: string) => string | null, setItem: (key: string, value: string) => void}} StorageLike
 */

const STORAGE_KEY = "itinerary";

/** @returns {ItineraryState} */
export function createState() {
  return { mainEventTime: "", mainEventName: "", taskMinutes: [], taskNames: [], action: "remove" };
}

/** @param {number} value */
export function padTime(value) {
  return value < 10 ? "0" + value : value;
}

/** @param {Date} date */
export function formatClock(date) {
  return date.getHours() + ":" + padTime(date.getMinutes()) + ":" + padTime(date.getSeconds());
}

/**
 * @param {string} text
 * @param {(message: string) => void} notify
 * @returns {Date | false}
 */
export function parseMainEventTime(text, notify) {
  if (text.indexOf(":") === -1) {
    notify("incorrect time format");
    return false;
  }
  const normalized = text.trim().toLowerCase();
  const parts = normalized.split(":");
  let hour = parseInt(parts[0], 10);
  if (normalized.endsWith("pm")) hour += 12;
  const minuteMatch = parts[1].match(/\d+/);
  if (!minuteMatch) return false;
  const date = new Date();
  date.setHours(hour);
  date.setMinutes(parseInt(minuteMatch[0], 10));
  date.setSeconds(0);
  return date;
}

/** @param {string} text */
export function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/**
 * @param {string} name
 * @param {Date} dateTime
 * @param {number} index
 * @param {RowAction} action
 * @param {boolean} isMain
 */
export function renderRow(name, dateTime, index, action, isMain) {
  const hidden = isMain && action !== "remove" ? " row-hidden" : "";
  return `<tr><td><h2>${escapeHtml(name)}</h2></td><td><h2>${dateTime.toLocaleTimeString()}</h2></td><td><button id="row${index}" class="btn btn-danger${hidden}" type="button" data-index="${index}">${action}</button></td></tr>`;
}

/** @param {ItineraryState} state */
export function scheduleHtml(state) {
  if (state.mainEventTime === "") return undefined;
  const mainEventTime = state.mainEventTime;
  let html = "";
  let minutesToSubtract = 0;
  for (let index = 0; index < state.taskNames.length; index += 1) {
    minutesToSubtract += state.taskMinutes[index];
    html += renderRow(state.taskNames[index], new Date(mainEventTime.getTime() - 1000 * minutesToSubtract * 60), index, state.action, false);
  }
  return html + renderRow(state.mainEventName, mainEventTime, state.taskNames.length + 100, state.action, true);
}

/** @param {RowAction} action @returns {RowAction} */
export function nextAction(action) {
  if (action === "remove") return "down";
  if (action === "down") return "up";
  return "remove";
}

/**
 * @param {string[]} names
 * @param {number[]} minutes
 * @param {number} from
 * @param {number} to
 */
function swapTasks(names, minutes, from, to) {
  [names[from], names[to]] = [names[to], names[from]];
  [minutes[from], minutes[to]] = [minutes[to], minutes[from]];
}

/** @param {ItineraryState} state @param {number} index */
export function applyAction(state, index) {
  const lastTask = state.taskNames.length - 1;
  const isMainEvent = index > lastTask;
  if (state.action === "remove") {
    if (isMainEvent) {
      state.mainEventName = "";
      state.mainEventTime = "";
      return true;
    }
    state.taskNames.splice(index, 1);
    state.taskMinutes.splice(index, 1);
    return true;
  }
  if (state.action === "down") {
    if (isMainEvent || lastTask < index + 1) return false;
    swapTasks(state.taskNames, state.taskMinutes, index, index + 1);
    return true;
  }
  if (index === 0 || isMainEvent) return false;
  swapTasks(state.taskNames, state.taskMinutes, index, index - 1);
  return true;
}

/**
 * @param {ItineraryState} state
 * @param {string} name
 * @param {string} timeText
 * @param {(message: string) => void} notify
 */
export function addEntry(state, name, timeText, notify) {
  if (state.mainEventName === "") {
    const parsed = parseMainEventTime(timeText, notify);
    if (parsed === false) return false;
    state.mainEventName = name;
    state.mainEventTime = parsed;
    return true;
  }
  state.taskMinutes.push(parseInt(timeText, 10));
  state.taskNames.push(name);
  return true;
}

/** @param {unknown} value @returns {value is RowAction} */
function isRowAction(value) {
  return value === "remove" || value === "down" || value === "up";
}

/** @param {StorageLike | undefined} storage */
export function loadState(storage) {
  const state = createState();
  if (!storage) return state;
  try {
    const data = JSON.parse(storage.getItem(STORAGE_KEY) || "null");
    if (!data || typeof data.mainEventName !== "string" || !Array.isArray(data.taskNames) || !Array.isArray(data.taskMinutes) || data.taskNames.length !== data.taskMinutes.length || !data.taskNames.every(/** @param {unknown} name */ (name) => typeof name === "string") || !isRowAction(data.action)) {
      return state;
    }
    if (data.mainEventName !== "") {
      const when = new Date(data.mainEventTime);
      if (Number.isNaN(when.getTime())) return state;
      state.mainEventName = data.mainEventName;
      state.mainEventTime = when;
    }
    state.taskNames = data.taskNames;
    state.taskMinutes = data.taskMinutes.map(Number);
    state.action = data.action;
  } catch {
    return createState();
  }
  return state;
}

/** @param {ItineraryState} state @param {StorageLike | undefined} storage */
export function saveState(state, storage) {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({
      mainEventName: state.mainEventName,
      mainEventTime: state.mainEventTime === "" ? "" : state.mainEventTime.toISOString(),
      taskMinutes: state.taskMinutes,
      taskNames: state.taskNames,
      action: state.action,
    }));
  } catch {
    // Blocked or full storage must not break the page.
  }
}

export function pageStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** @param {ItineraryDocument} doc @param {ItineraryState} state */
export function paint(doc, state) {
  const addingEvent = state.mainEventName === "";
  doc.getElementById("addEventButton").innerText = addingEvent ? "Add Event" : "Add Time";
  doc.getElementById("promtTime").innerText = addingEvent ? "When is your event?" : "How long will it take (min)?";
  doc.getElementById("changeActionButton").innerText = state.action;
  const rows = scheduleHtml(state);
  doc.getElementById("timeTable").innerHTML = rows === undefined ? "undefined" : rows;
}

/**
 * @param {ItineraryDocument} doc
 * @param {ItineraryState} state
 * @param {(message: string) => void} notify
 * @param {StorageLike | undefined} [storage]
 */
export function addRow(doc, state, notify, storage) {
  const nameInput = doc.getElementById("eventName");
  const timeInput = doc.getElementById("eventTime");
  if (!addEntry(state, nameInput.value ?? "", timeInput.value ?? "", notify)) return;
  nameInput.value = "";
  timeInput.value = "";
  paint(doc, state);
  saveState(state, storage);
}

/** @param {ItineraryDocument} doc @param {ItineraryState} state @param {StorageLike | undefined} [storage] */
export function changeAction(doc, state, storage) {
  state.action = nextAction(state.action);
  paint(doc, state);
  saveState(state, storage);
}

/** @param {ItineraryDocument} doc @param {ItineraryState} state @param {number} index @param {StorageLike | undefined} [storage] */
export function implementAction(doc, state, index, storage) {
  if (!applyAction(state, index)) return;
  paint(doc, state);
  saveState(state, storage);
}

/**
 * @param {ItineraryDocument} doc
 * @param {() => Date} now
 * @param {(callback: () => void, delay: number) => unknown} schedule
 */
export function startTime(doc, now, schedule) {
  const tick = () => {
    doc.getElementById("time").textContent = formatClock(now());
    schedule(tick, 500);
  };
  tick();
}

/** @param {any} node */
export function rowIndexFromNode(node) {
  for (let current = node; current; current = current.parentNode) {
    if (current.dataset?.index !== undefined) return Number(current.dataset.index);
  }
}

/** @param {any} nav */
export function registerWorker(nav) {
  try {
    nav?.serviceWorker?.register("sw.js");
  } catch {
    // Offline support is optional.
  }
}

/**
 * @param {{getElementById: (id: string) => unknown} | undefined} [doc]
 * @param {(message: string) => void} [notify]
 * @param {StorageLike} [storage]
 */
export function boot(doc, notify, storage) {
  const pageDoc = /** @type {ItineraryDocument | undefined} */ (doc !== undefined ? doc : globalThis.document);
  if (!pageDoc || !pageDoc.getElementById("eventName")) return;
  const report = notify ?? globalThis.alert;
  const store = storage ?? pageStorage();
  const state = loadState(store);
  paint(pageDoc, state);
  pageDoc.getElementById("addEventButton").addEventListener?.("click", () => addRow(pageDoc, state, report, store));
  pageDoc.getElementById("changeActionButton").addEventListener?.("click", () => changeAction(pageDoc, state, store));
  pageDoc.getElementById("timeTable").addEventListener?.("click", (/** @type {any} */ event) => {
    const index = rowIndexFromNode(event.target);
    if (index === undefined) return;
    implementAction(pageDoc, state, index, store);
  });
  startTime(pageDoc, () => new Date(), (callback, delay) => setTimeout(callback, delay));
  registerWorker(globalThis.navigator);
}

boot();
