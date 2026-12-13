/**
 * Stapel der offenen Dialoge: nur der oberste reagiert auf Escape und hält
 * den Tastaturfokus (z. B. Personenauswahl über dem Filterdialog).
 */
const stack: symbol[] = [];

export function pushDialog(): symbol {
  const id = Symbol("dialog");
  stack.push(id);
  return id;
}

export function popDialog(id: symbol): void {
  const i = stack.indexOf(id);
  if (i >= 0) stack.splice(i, 1);
}

export function isTopDialog(id: symbol): boolean {
  return stack[stack.length - 1] === id;
}

export function anyDialogOpen(): boolean {
  return stack.length > 0;
}
