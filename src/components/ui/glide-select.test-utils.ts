import { fireEvent } from "@testing-library/react";

/**
 * Test helper for GlideSelect / Dropdown (replaces userEvent.selectOptions,
 * which only works on a native <select>). Opens the menu and clicks the row
 * whose value matches.
 */
export async function pickOption(trigger: HTMLElement, value: string) {
  fireEvent.pointerDown(trigger, { button: 0 });
  const row = await new Promise<HTMLElement>((resolve, reject) => {
    const t0 = Date.now();
    const tick = () => {
      const el = document.querySelector<HTMLElement>(`[role="option"][data-value="${CSS.escape(value)}"]`);
      if (el) return resolve(el);
      if (Date.now() - t0 > 1000) return reject(new Error(`pickOption: no option with value "${value}"`));
      setTimeout(tick, 10);
    };
    tick();
  });
  fireEvent.click(row);
}
