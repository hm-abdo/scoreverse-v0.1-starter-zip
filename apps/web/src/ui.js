// Small helpers for building the page. Text is always set as text, never as HTML.

export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else if (name in element && name !== "list") element[name] = value;
    else element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat(Infinity).filter(child => child != null && child !== false));
  return element;
}

let hiding;
export function say(text) {
  const box = document.getElementById("message");
  box.textContent = text;
  clearTimeout(hiding);
  hiding = setTimeout(() => (box.textContent = ""), Math.max(5000, text.length * 70));
}

/** Shows a window with the given content; resolves to true when confirmed. */
export function ask({ title, content = [], confirm, danger = false }) {
  return new Promise(resolve => {
    const dialog = h("dialog", { "aria-label": title, onclose: () => {
      resolve(dialog.returnValue === "yes");
      dialog.remove();
    } },
      h("form", { method: "dialog" },
        h("h2", {}, title), content,
        h("div", { className: "row" },
          h("button", { type: "button", onclick: () => dialog.close("") }, "Cancel"),
          h("button", { value: "yes", className: danger ? "danger" : "primary" }, confirm))));
    document.body.append(dialog);
    dialog.showModal();
  });
}

export function download(name, blob) {
  const url = URL.createObjectURL(blob);
  h("a", { href: url, download: name.replace(/[/\\:*?"<>|]/g, "-") }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const newID = () => ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c =>
  (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)).toUpperCase();
