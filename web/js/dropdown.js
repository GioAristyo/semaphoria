// Dropdown bergaya papan kayu. Daftar bawaan <select> digambar sistem operasi dan tidak bisa diberi tema,
// jadi <select> disembunyikan (tetap jadi sumber nilai & event "change") dan diganti tombol + daftar sendiri.
export function woodSelect(select) {
  const name = select.closest("label")?.firstChild?.textContent.trim() ?? "Pilihan";
  const box = document.createElement("span");
  box.className = "dd";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "dd-toggle";
  toggle.setAttribute("aria-haspopup", "listbox");
  const list = document.createElement("span");
  list.className = "dd-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", name);
  list.hidden = true;

  const items = [...select.options].map((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "option");
    b.textContent = o.text;
    b.addEventListener("click", () => {
      const changed = select.value !== o.value;
      select.value = o.value;
      sync();
      close(true);
      if (changed) select.dispatchEvent(new Event("change"));
    });
    list.append(b);
    return b;
  });

  const sync = () => {
    const i = select.selectedIndex;
    toggle.textContent = select.options[i]?.text ?? "";
    toggle.setAttribute("aria-label", `${name}: ${toggle.textContent}`);
    items.forEach((b, n) => b.setAttribute("aria-selected", String(n === i)));
  };
  const open = () => {
    list.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    items[select.selectedIndex]?.focus();
  };
  const close = (focus = false) => {
    list.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (focus) toggle.focus();
  };

  toggle.addEventListener("click", () => (list.hidden ? open() : close()));
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return close(true);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    if (list.hidden) return open();
    const i = items.indexOf(document.activeElement);
    items[(i + step + items.length) % items.length].focus();
  });
  document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) close(); });
  box.addEventListener("focusout", (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) close(); });

  select.hidden = true;
  box.append(toggle, list);
  select.after(box);
  close();
  sync();
}
