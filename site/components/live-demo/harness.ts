/*
 * Live-demo harness: the driver interface, and the observation helpers the
 * checks share.
 *
 * Checks judge what a user or assistive technology can observe: focus,
 * rendered visibility, accessible names, ARIA state, live-region text, and
 * the payload the fake tool received. They never read a component's own
 * fields; a check that asked the component whether it complied would agree
 * with it by construction. (openspec: add-live-contract-demos, design §1)
 */

export type CheckStatus = 'idle' | 'pass' | 'fail';

export interface CheckResult {
  status: CheckStatus;
  evidence: string;
}

export interface DriverContext {
  /** Element the driver owns; it builds its controls and the component here. */
  stage: HTMLElement;
  /** Break it: the host violates `breaks` on this run. */
  broken: boolean;
  /** Report the latest observation for a constraint id. */
  report: (constraintId: string, status: Exclude<CheckStatus, 'idle'>, evidence: string) => void;
}

export interface Driver {
  destroy(): void;
}

export interface DemoDefinition {
  id: string;
  /** Constraint id the Break it switch violates. */
  breaks: string;
  /** What the host does when broken, in one sentence. */
  breakDescription: string;
  /** Constraint ids this driver has a live check for. */
  checks: readonly string[];
  create(context: DriverContext): Driver;
}

/* ---- user input ----------------------------------------------------------
 * "Did the user cause this?" is the question behind three checks. Trusted
 * key and pointer presses are recorded at the document, in the capture phase,
 * before any component handler runs. Script-dispatched events have
 * isTrusted === false and do not count. */

export interface InputTracker {
  /** performance.now() of the last trusted keydown or pointerdown. */
  last(): number;
  /** True if a trusted press happened at or after `since`. */
  since(since: number): boolean;
  /** True if a trusted press happened within the last `ms`. */
  within(ms: number): boolean;
  dispose(): void;
}

export function trackUserInput(doc: Document = document): InputTracker {
  let lastAt = Number.NEGATIVE_INFINITY;
  const record = (event: Event) => {
    if (event.isTrusted) lastAt = performance.now();
  };
  doc.addEventListener('keydown', record, true);
  doc.addEventListener('pointerdown', record, true);
  return {
    last: () => lastAt,
    since: (since) => lastAt >= since,
    within: (ms) => performance.now() - lastAt <= ms,
    dispose() {
      doc.removeEventListener('keydown', record, true);
      doc.removeEventListener('pointerdown', record, true);
    },
  };
}

/* ---- rendering ---------------------------------------------------------- */

/** Rendered and perceivable: connected, laid out, not visually hidden, and
 *  not removed from the accessibility tree by an aria-hidden ancestor. */
export function isPerceivable(el: Element | null): boolean {
  if (!el || !el.isConnected) return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  if (
    !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** The accessible name, for the cases these demos render: aria-labelledby,
 *  aria-label, then text content. Not a full accname implementation. */
export function accessibleName(el: Element | null): string {
  if (!el) return '';
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    return labelledBy
      .split(/\s+/)
      .map((id) => el.ownerDocument.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim();
  }
  const label = el.getAttribute('aria-label');
  if (label?.trim()) return label.trim();
  if (el instanceof HTMLInputElement && el.labels?.length) {
    return Array.from(el.labels, (l) => l.textContent ?? '').join(' ').trim();
  }
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** A keyboard-operable button: native and enabled, or role=button in the
 *  tab order. */
export function isOperableButton(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLButtonElement) return !el.disabled && el.tabIndex >= 0;
  return el.getAttribute('role') === 'button' && el.tabIndex >= 0;
}

/** A live region that will speak politely: role=status (implicitly polite)
 *  or aria-live="polite", and not switched off. */
export function isPoliteLiveRegion(el: Element | null): boolean {
  if (!el) return false;
  const live = el.getAttribute('aria-live');
  if (live === 'off') return false;
  return live === 'polite' || el.getAttribute('role') === 'status';
}

/** Polite live regions inside `root`. */
export function politeRegions(root: Element): Element[] {
  return Array.from(root.querySelectorAll('[aria-live], [role="status"]')).filter(isPoliteLiveRegion);
}

/** Human description of where focus is, for evidence lines. */
export function describeFocus(doc: Document = document): string {
  const el = doc.activeElement;
  if (!el || el === doc.body) return 'the page body';
  const name = accessibleName(el).slice(0, 40);
  const role = el instanceof HTMLButtonElement ? 'button' : el.tagName.toLowerCase();
  return name ? `${role} “${name}”` : role;
}

/** Wait for the next rendered frame (two rAFs: after style and layout). */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

/* ---- driver plumbing ---------------------------------------------------- */

/** Owns every timer, listener and observer a driver creates, so destroy()
 *  is one call and a reset can never leak a timer into the next run. */
export class Scope {
  private cleanups: (() => void)[] = [];
  private dead = false;

  get alive(): boolean {
    return !this.dead;
  }

  timeout(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      if (!this.dead) fn();
    }, ms);
    this.cleanups.push(() => window.clearTimeout(id));
  }

  interval(fn: () => void, ms: number): () => void {
    const id = window.setInterval(() => {
      if (!this.dead) fn();
    }, ms);
    const stop = () => window.clearInterval(id);
    this.cleanups.push(stop);
    return stop;
  }

  delay(ms: number): Promise<void> {
    return new Promise((resolve) => this.timeout(resolve, ms));
  }

  listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement | Document,
    type: K,
    fn: (event: HTMLElementEventMap[K]) => void,
    capture = false,
  ): void {
    const handler = fn as EventListener;
    target.addEventListener(type, handler, capture);
    this.cleanups.push(() => target.removeEventListener(type, handler, capture));
  }

  observe(target: Node, fn: MutationCallback, options: MutationObserverInit): void {
    const observer = new MutationObserver((records, obs) => {
      if (!this.dead) fn(records, obs);
    });
    observer.observe(target, options);
    this.cleanups.push(() => observer.disconnect());
  }

  add(cleanup: () => void): void {
    this.cleanups.push(cleanup);
  }

  dispose(): void {
    this.dead = true;
    for (const cleanup of this.cleanups.splice(0).reverse()) cleanup();
  }
}

/** Builds an element with text, attributes and children in one call. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'text') el.textContent = value;
    else el.setAttribute(key, value);
  }
  el.append(...children);
  return el;
}

/** A start control that never disables itself: disabling a focused button
 *  drops focus to the body, which is the bug the demos are about. While a run
 *  is in progress it is aria-disabled and ignores activation. */
export function runButton(label: string, onRun: () => void): {
  el: HTMLButtonElement;
  setBusy(busy: boolean, nextLabel?: string): void;
} {
  const el = h('button', { type: 'button', class: 'live-demo__run', text: label });
  let busy = false;
  el.addEventListener('click', () => {
    if (!busy) onRun();
  });
  return {
    el,
    setBusy(next, nextLabel) {
      busy = next;
      if (next) el.setAttribute('aria-disabled', 'true');
      else el.removeAttribute('aria-disabled');
      if (nextLabel) el.textContent = nextLabel;
    },
  };
}
