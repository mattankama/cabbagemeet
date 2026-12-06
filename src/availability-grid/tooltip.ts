/**
 * The grid's tooltip, built in-house because `popover` isn't available everywhere above
 * the browser floor (ADR-0002, ADR-0006). One element, placed above a slot, or below it
 * when there's no room above. Screen readers skip it: each slot's accessible name
 * already says everything the tooltip shows.
 */

/** Space between the tooltip and the slot, and between the tooltip and the viewport edge. */
const GAP = 6;

export interface Tooltip {
  /** Shows `text` next to `target`. */
  show(target: HTMLElement, text: string): void;
  hide(): void;
}

/**
 * Creates the tooltip inside `layer`, which must be positioned (it's the tooltip's
 * containing block).
 */
export function createTooltip(layer: HTMLElement, className: string): Tooltip {
  const tip = document.createElement('div');
  tip.className = className;
  tip.setAttribute('aria-hidden', 'true');
  tip.hidden = true;
  layer.append(tip);

  return {
    show(target, text) {
      tip.textContent = text;
      tip.hidden = false;
      const layerRect = layer.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const { width, height } = tip.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;

      const centred = targetRect.left + targetRect.width / 2 - width / 2;
      const left = Math.max(GAP, Math.min(centred, viewportWidth - GAP - width));
      const above = targetRect.top - GAP - height;
      const top = above >= 0 ? above : targetRect.bottom + GAP;
      tip.style.left = `${left - layerRect.left}px`;
      tip.style.top = `${top - layerRect.top}px`;
    },
    hide() {
      tip.hidden = true;
    },
  };
}
