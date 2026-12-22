// short messages at the bottom of the screen
import { toastContainer } from "./dom.js";
import { escapeHtml, icon } from "./utils.js";

// icons for each toast type
const toastIcons = {
  success: "i-check",
  delete: "i-trash",
  error: "i-alert"
};

// show a toast message
export function showToast(message, type) {
  const toastType = toastIcons[type] ? type : "success";
  const toast = document.createElement("div");
  toast.className = "toast toast-" + toastType;
  toast.innerHTML = `${icon(toastIcons[toastType])}<span>${escapeHtml(message)}</span>`;
  toastContainer.appendChild(toast);

  // hide the toast after a short time
  setTimeout(function () {
    toast.classList.add("hide");
    setTimeout(function () {
      toast.remove();
    }, 300);
  }, 2500);
}
