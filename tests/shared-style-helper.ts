import { readFileSync } from "node:fs";

export function withSharedStyles(check: () => void) {
  const style = document.createElement("style");
  style.textContent = readFileSync("packages/ui/src/styles.css", "utf8");
  document.head.append(style);
  try {
    check();
  } finally {
    style.remove();
  }
}
