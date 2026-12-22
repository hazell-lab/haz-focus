// drag and drop on the board, with a mouse or a long press
import { moveTask } from "./actions.js";
import { boardView, dropLists } from "./dom.js";

let draggedId = null;

// start dragging a card
export function handleDragStart(event) {
  const card = event.target.closest(".task-card");
  if (!card) {
    return;
  }

  draggedId = Number(card.dataset.id);
  card.classList.add("dragging");
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", String(draggedId));
}

// remove drag styles
export function clearDragState() {
  draggedId = null;

  document.querySelectorAll(".dragging").forEach(function (card) {
    card.classList.remove("dragging");
  });

  dropLists.forEach(function (list) {
    list.classList.remove("drag-over");
  });
}

// allow dropping on a column
export function handleDragOver(event) {
  if (draggedId === null) {
    return;
  }
  event.preventDefault();
  event.currentTarget.classList.add("drag-over");
}

// remove highlight when leaving a column
export function handleDragLeave(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    event.currentTarget.classList.remove("drag-over");
  }
}

// drop a card into a column
export function handleDrop(event) {
  event.preventDefault();

  const newStatus = event.currentTarget.dataset.status;
  const id = draggedId;

  clearDragState();

  if (id !== null) {
    moveTask(id, newStatus);
  }
}

const touchDrag = {
  timer: null,
  card: null,
  ghost: null,
  startX: 0,
  startY: 0,
  offsetX: 0,
  offsetY: 0,
  lastX: 0,
  lastY: 0,
  overList: null,
  scrollFrame: null,
  active: false
};

const LONG_PRESS_MS = 350;
const MOVE_TOLERANCE = 8;
const EDGE_SIZE = 48;

// wait for a long press on a card
export function handleTouchStart(event) {
  if (event.touches.length !== 1) {
    cancelTouchDrag();
    return;
  }

  const card = event.target.closest(".task-card[draggable='true']");
  // buttons and the status select keep their normal tap behaviour
  if (!card || event.target.closest("button, select, label")) {
    return;
  }

  const touch = event.touches[0];
  touchDrag.card = card;
  touchDrag.startX = touch.clientX;
  touchDrag.startY = touch.clientY;
  touchDrag.lastX = touch.clientX;
  touchDrag.lastY = touch.clientY;
  touchDrag.timer = setTimeout(startTouchDrag, LONG_PRESS_MS);
}

// pick up the card after the long press
function startTouchDrag() {
  const card = touchDrag.card;
  if (!card) {
    return;
  }

  const rect = card.getBoundingClientRect();
  touchDrag.active = true;
  touchDrag.offsetX = touchDrag.startX - rect.left;
  touchDrag.offsetY = touchDrag.startY - rect.top;
  draggedId = Number(card.dataset.id);

  // a floating copy follows the finger
  const ghost = card.cloneNode(true);
  ghost.classList.add("drag-ghost");
  ghost.removeAttribute("draggable");
  ghost.setAttribute("aria-hidden", "true");
  ghost.querySelectorAll("[id]").forEach(function (element) {
    element.removeAttribute("id");
  });
  ghost.style.width = rect.width + "px";
  document.body.appendChild(ghost);
  touchDrag.ghost = ghost;

  card.classList.add("dragging");
  boardView.classList.add("is-touch-dragging");
  document.body.classList.add("touch-dragging");
  moveGhost(touchDrag.lastX, touchDrag.lastY);

  if (navigator.vibrate) {
    navigator.vibrate(10);
  }

  autoScrollBoard();
}

// place the floating card under the finger
function moveGhost(x, y) {
  touchDrag.ghost.style.transform = `translate(${x - touchDrag.offsetX}px, ${y - touchDrag.offsetY}px) rotate(1.5deg)`;
}

// highlight the column under the finger
function updateTouchTarget(x, y) {
  const element = document.elementFromPoint(x, y);
  const list = element ? element.closest(".task-list") : null;
  const column = element ? element.closest(".column") : null;
  const target = list || (column ? column.querySelector(".task-list") : null);

  if (target === touchDrag.overList) {
    return;
  }
  if (touchDrag.overList) {
    touchDrag.overList.classList.remove("drag-over");
  }
  if (target) {
    target.classList.add("drag-over");
  }
  touchDrag.overList = target;
}

// scroll the board sideways and the page up or down near the edges
function autoScrollBoard() {
  if (!touchDrag.active) {
    return;
  }

  const x = touchDrag.lastX;
  const y = touchDrag.lastY;
  const boardRect = boardView.getBoundingClientRect();
  let scrolled = false;

  if (boardView.scrollWidth > boardView.clientWidth) {
    if (x < boardRect.left + EDGE_SIZE) {
      boardView.scrollLeft -= 6;
      scrolled = true;
    } else if (x > boardRect.right - EDGE_SIZE) {
      boardView.scrollLeft += 6;
      scrolled = true;
    }
  }

  if (y < EDGE_SIZE + 60) {
    window.scrollBy(0, -10);
    scrolled = true;
  } else if (y > window.innerHeight - EDGE_SIZE - 70) {
    window.scrollBy(0, 10);
    scrolled = true;
  }

  if (scrolled) {
    updateTouchTarget(x, y);
  }
  touchDrag.scrollFrame = requestAnimationFrame(autoScrollBoard);
}

// follow the finger, or cancel the long press if the user is scrolling
export function handleTouchMove(event) {
  if (!touchDrag.card) {
    return;
  }

  const touch = event.touches[0];
  touchDrag.lastX = touch.clientX;
  touchDrag.lastY = touch.clientY;

  if (!touchDrag.active) {
    const movedX = Math.abs(touch.clientX - touchDrag.startX);
    const movedY = Math.abs(touch.clientY - touchDrag.startY);
    if (movedX > MOVE_TOLERANCE || movedY > MOVE_TOLERANCE) {
      cancelTouchDrag();
    }
    return;
  }

  // stop the page from scrolling while a card is held
  event.preventDefault();
  moveGhost(touch.clientX, touch.clientY);
  updateTouchTarget(touch.clientX, touch.clientY);
}

// drop the card on the column under the finger
export function handleTouchEnd(event) {
  if (!touchDrag.active) {
    cancelTouchDrag();
    return;
  }

  event.preventDefault();
  const target = touchDrag.overList;
  const id = draggedId;
  cancelTouchDrag();

  if (target && id !== null) {
    moveTask(id, target.dataset.status);
  }
}

// clean up after a touch drag
export function cancelTouchDrag() {
  clearTimeout(touchDrag.timer);
  cancelAnimationFrame(touchDrag.scrollFrame);

  if (touchDrag.ghost) {
    touchDrag.ghost.remove();
  }

  touchDrag.timer = null;
  touchDrag.card = null;
  touchDrag.ghost = null;
  touchDrag.overList = null;
  touchDrag.active = false;

  boardView.classList.remove("is-touch-dragging");
  document.body.classList.remove("touch-dragging");
  clearDragState();
}
