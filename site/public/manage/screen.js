// The place on the page where the open management page is drawn.

const NEAR_THE_END_PX = 40;

/** `viewOf` gives the HTML of a page by its name. */
export function createScreen(viewOf) {
  let element = null;
  let page = null;
  let visit = 0;   // a new number whenever a page opens or closes, so late answers can be recognised

  function open(name, container) {
    page = name;
    element = container;
    visit++;
  }

  function close() {
    page = null;
    element = null;
    visit++;
  }

  function draw() {
    if (!element || !element.isConnected) return;

    const focus = rememberFocus();
    const logPlace = placeInLog(element.querySelector('#console-log'));

    element.innerHTML = viewOf(page);

    const log = element.querySelector('#console-log');
    if (log) log.scrollTop = logPlace ?? log.scrollHeight;
    restoreFocus(element, focus);
  }

  return {
    open,
    close,
    draw,
    page: () => page,
    visit: () => visit,
    element: () => element,
    isShowing: name => page === name,
    find: selector => element?.querySelector(selector) ?? null,
  };
}

export function rememberFocus() {
  const field = document.activeElement;
  return { id: field?.id, value: field?.value };
}

export function restoreFocus(element, { id, value }) {
  const field = id && element.querySelector(`#${id}`);
  if (!field) return;

  // The editor's text comes from the page's own draft.
  if (value != null && 'value' in field && id !== 'file-text') field.value = value;
  field.focus({ preventScroll: true });
}

export function isNearTheEnd(log) {
  return log.scrollHeight - log.scrollTop - log.clientHeight < NEAR_THE_END_PX;
}

// Keep the reader's place only if they scrolled up; otherwise show the newest lines.
function placeInLog(log) {
  return log && !isNearTheEnd(log) ? log.scrollTop : null;
}
