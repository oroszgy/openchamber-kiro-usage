/**
 * The Work Status section's wiring: ask the service for the account quota, then
 * render. Kept apart from `main.ts` so tests can drive it with a stub host.
 *
 * The quota belongs to the Kiro account, not the project, so the section ignores
 * the directory. The host re-pushes `ready` when the session or theme changes; a
 * read already on screen is kept until the next one lands — a refresh never
 * blanks the figures or resizes the frame — and a burst of pushes collapses into
 * one request (the service caches for about a minute besides).
 *
 * Failures are one 28 px row: the section's own sentence for the code, plus
 * Retry. A failed refresh keeps the figures and appends one cause-aware line
 * instead of replacing them. Loading is a spinner beside its line; a background
 * refresh is silent.
 */
import type { HostClient } from '@openchamber/sdk';
import { applyHostReady } from '@openchamber/sdk/ui';
import { buildView, type View, type ViewRow } from './view-model.ts';
import type { ErrorCode, UsageResponse } from '../shared/wire.ts';

export type GuestHost = Pick<HostClient, 'onReady' | 'serviceRequest' | 'setHeight'>;

const ROW_HEIGHT = 28;

/** The SDK refusals the section has its own words for. */
type HostErrorCode = 'NOT_GRANTED' | 'NO_SERVICE' | 'SERVICE_FAILED' | 'HOST_TIMEOUT' | 'REQUEST_FAILED';

/**
 * The guest's copy, keyed by code. `upstream_error` is absent on purpose: the
 * service chooses that sentence (a CLI timeout reads differently from a failed
 * read), and a code the guest does not know keeps it too.
 */
const ERROR_COPY: Record<Exclude<ErrorCode, 'upstream_error'> | HostErrorCode, string> = {
  login_required: 'Kiro login expired — run kiro-cli login.',
  kiro_cli_missing: 'Install kiro-cli, then sign in.',
  unreachable: "Can't reach Kiro's usage service.",
  unsupported_response: "Kiro's usage format isn't recognised.",
  NOT_GRANTED: 'Approve Kiro usage in Settings.',
  NO_SERVICE: "Kiro usage service isn't running.",
  SERVICE_FAILED: 'Kiro usage service failed to start.',
  HOST_TIMEOUT: 'Kiro usage took too long.',
  REQUEST_FAILED: "Kiro usage service didn't answer.",
};

/** The service's own codes: their message is deliberate copy, not internals. */
const SERVICE_ERRORS: Record<ErrorCode, true> = {
  login_required: true,
  kiro_cli_missing: true,
  unreachable: true,
  unsupported_response: true,
  upstream_error: true,
};

const GENERIC = "Kiro usage couldn't be read.";

export function start(host: GuestHost, root: HTMLElement): void {
  let generation = 0;
  let painted = false;
  let inFlight = false;
  let queued = false;
  let lastHeight = 0;
  /** The last successful view, kept so a failed refresh can redraw it. */
  let lastView: View | null = null;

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
      if (answer.status >= 400) throw serviceFailure(answer.body);
      showUsage(JSON.parse(answer.body) as UsageResponse);
      painted = true;
    } catch (cause) {
      if (mine !== generation) return;
      // A failed refresh keeps the last figures and marks them; only an empty
      // view shows the failure on its own.
      if (painted) {
        showStale(cause);
        return;
      }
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
    const spinner = document.createElement('span');
    spinner.className = 'kiu-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    root.replaceChildren(stateRow(spinner, textSpan('kiu-hint', 'Loading Kiro usage…')));
    setHeight(ROW_HEIGHT);
  }

  function showUsage(usage: UsageResponse): void {
    lastView = buildView(usage);
    paint(lastView, null);
  }

  /** Old figures stay; one line says the refresh failed and offers Retry. */
  function showStale(cause: unknown): void {
    // Nothing was ever painted: the failure is the whole state, and a later
    // failure must repaint it rather than leave the previous cause on screen.
    if (!lastView) {
      showError(cause);
      return;
    }
    const line = errorCode(cause) === 'login_required' ? 'Not signed in — last figures.' : "Couldn't refresh — last figures.";
    paint(lastView, line);
  }

  function paint(view: View, stale: string | null): void {
    const nodes: Node[] = view.rows.map(rowLine);
    if (view.notice) nodes.push(line('kiu-hint', view.notice));
    if (stale) nodes.push(stateRow(textSpan('kiu-hint', stale), retryButton()));
    root.replaceChildren(...nodes);
    setHeight(nodes.length * ROW_HEIGHT);
  }

  function showError(cause: unknown): void {
    root.replaceChildren(stateRow(textSpan('kiu-error', failureText(cause)), retryButton()));
    setHeight(ROW_HEIGHT);
  }

  /** Retry is a fresh start: blank to the loading row so it reads as work. */
  function retry(): void {
    painted = false;
    showLoading();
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

  function retryButton(): HTMLButtonElement {
    return actionButton('kiu-retry', 'Retry', () => retry());
  }
}

/** A non-2xx answer as an error carrying the service's code, when it has one. */
function serviceFailure(body: string): Error {
  try {
    const parsed = JSON.parse(body) as { error?: { code?: unknown; message?: unknown } };
    const message = parsed.error?.message;
    if (typeof message === 'string' && message) {
      const failure = new Error(message) as Error & { code?: string };
      if (typeof parsed.error?.code === 'string') failure.code = parsed.error.code;
      return failure;
    }
  } catch {
    // Not JSON: the generic line is all the guest can honestly say.
  }
  return new Error(GENERIC);
}

/** The SDK's refusal carries a code; so does one of ours. */
function errorCode(cause: unknown): string | undefined {
  const code = cause && typeof cause === 'object' ? (cause as { code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : undefined;
}

function failureText(cause: unknown): string {
  const code = errorCode(cause);
  const copy = code && code in ERROR_COPY ? ERROR_COPY[code as keyof typeof ERROR_COPY] : undefined;
  if (copy) return copy;
  const message = cause instanceof Error && cause.message ? cause.message : null;
  // The service chooses `upstream_error`'s sentence (timeout or failed read); an
  // unknown host code stays generic rather than showing SDK internals.
  if (code && code in SERVICE_ERRORS) return message ?? GENERIC;
  return GENERIC;
}

function line(className: string, text: string): HTMLParagraphElement {
  const node = document.createElement('p');
  node.className = className;
  node.textContent = text;
  return node;
}

function textSpan(className: string, text: string): HTMLSpanElement {
  const node = document.createElement('span');
  node.className = className;
  node.textContent = text;
  return node;
}

/** One 28 px state row: a spinner or a message, plus an optional action. */
function stateRow(first: HTMLElement, second?: HTMLElement): HTMLParagraphElement {
  const row = document.createElement('p');
  row.className = 'kiu-state';
  row.append(first);
  if (second) row.append(second);
  return row;
}

/** A section-styled action control; the flex row must not stretch it. */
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
