/**
 * The Work Status section's wiring: ask the service for the account quota, then
 * render. Kept apart from `main.ts` so tests can drive it with a stub host.
 *
 * The quota belongs to the Kiro account, not the project, so the section ignores
 * the directory. The host re-pushes `ready` when the session or theme changes; a
 * read already on screen is kept until the next one lands — a refresh never
 * blanks the figures or resizes the frame — and a burst of pushes collapses into
 * one request (the service caches for about a minute besides).
 */
import type { HostClient } from '@openchamber/sdk';
import { applyHostReady } from '@openchamber/sdk/ui';
import { buildView, type ViewRow } from './view-model.ts';
import type { UsageResponse } from '../shared/wire.ts';

export type GuestHost = Pick<HostClient, 'onReady' | 'serviceRequest' | 'setHeight'>;

const ROW_HEIGHT = 28;

export function start(host: GuestHost, root: HTMLElement): void {
  let generation = 0;
  let painted = false;
  let inFlight = false;
  let queued = false;
  let lastHeight = 0;

  host.onReady((ctx) => {
    applyHostReady(ctx, document.documentElement);
    requestRefresh();
  });

  /**
   * Re-read unless one is already running; queue a single follow-up so a burst
   * of host pushes collapses into one extra request.
   */
  function requestRefresh(): void {
    if (inFlight) {
      queued = true;
      return;
    }
    void load();
  }

  async function load(): Promise<void> {
    const mine = (generation += 1);
    inFlight = true;
    // Blank only when nothing is on screen yet; a live refresh keeps the figures.
    if (!painted) showLoading();
    try {
      const answer = await host.serviceRequest({ method: 'GET', path: '/usage' });
      if (mine !== generation) return;
      if (answer.status >= 400) throw new Error(errorMessage(answer.body, answer.status));
      showUsage(JSON.parse(answer.body) as UsageResponse);
      painted = true;
    } catch (cause) {
      if (mine !== generation) return;
      // A failed refresh keeps the last figures; only an empty view shows it.
      if (painted) return;
      showError(cause);
      painted = true;
    } finally {
      inFlight = false;
      if (queued) {
        queued = false;
        void load();
      }
    }
  }

  function showLoading(): void {
    root.replaceChildren(line('kiu-hint', 'Loading Kiro usage…'));
    setHeight(ROW_HEIGHT);
  }

  function showUsage(usage: UsageResponse): void {
    const view = buildView(usage);
    const nodes: Node[] = view.rows.map(rowLine);
    if (view.notice) nodes.push(line('kiu-hint', view.notice));
    root.replaceChildren(...nodes);
    setHeight(nodes.length * ROW_HEIGHT);
  }

  function showError(cause: unknown): void {
    root.replaceChildren(
      line('kiu-error', cause instanceof Error ? cause.message : String(cause)),
      actionButton('kiu-retry', 'Retry', () => retry()),
    );
    // The message may wrap; the host frame scrolls rather than clips.
    setHeight(ROW_HEIGHT * 2);
  }

  /** Retry is a fresh start: blank to the loading line so it reads as work. */
  function retry(): void {
    painted = false;
    requestRefresh();
  }

  function setHeight(desired: number): void {
    const height = Math.min(320, Math.max(24, desired));
    if (height === lastHeight) return;
    lastHeight = height;
    void host.setHeight(height).catch(() => {
      // A host that refuses the height keeps its default; not a failure.
    });
  }
}

function errorMessage(body: string, status: number): string {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } };
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    // Not JSON: fall through to the generic text.
  }
  return `The service returned ${status}.`;
}

function line(className: string, text: string): HTMLParagraphElement {
  const node = document.createElement('p');
  node.className = className;
  node.textContent = text;
  return node;
}

/** A section-styled action control; the flex column must not stretch it. */
function actionButton(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = label;
  node.addEventListener('click', onClick);
  return node;
}

function rowLine(row: ViewRow): HTMLParagraphElement {
  const item = document.createElement('p');
  item.className = 'kiu-row';
  const label = document.createElement('span');
  label.className = 'kiu-label';
  label.textContent = row.label;
  if (row.detail) {
    const detail = document.createElement('span');
    detail.className = 'kiu-detail';
    detail.textContent = ` ${row.detail}`;
    label.append(detail);
  }
  const value = document.createElement('span');
  value.className = 'kiu-value';
  value.textContent = row.value;
  if (row.tone) value.dataset.tone = row.tone;
  item.append(label, value);
  return item;
}
