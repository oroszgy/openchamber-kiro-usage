import { expect, test } from 'bun:test';
import type { HostReadyContext } from '@openchamber/sdk';
import { start, type GuestHost } from '../status/app';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const readyContext = (): HostReadyContext =>
  ({
    directory: '/proj',
    theme: { mode: 'dark', tokens: new Proxy({}, { get: () => '' }) },
    surface: 'status',
  }) as unknown as HostReadyContext;

const usage = {
  plan: 'KIRO PRO',
  credits: { used: 17.3, limit: 1000 },
  resetDate: '2027-01-01',
  daysLeft: 24,
  overage: { enabled: false },
  managedByOrganization: true,
  source: 'cli',
};

type Answer = { status: number; body: string };

function hostStub(answers: () => Answer) {
  const heights: number[] = [];
  const requests: string[] = [];
  const listeners = new Set<(context: HostReadyContext) => void>();
  let last: HostReadyContext | undefined;
  const host = {
    onReady: (listener: (context: HostReadyContext) => void) => {
      listeners.add(listener);
      if (last) listener(last);
      return () => listeners.delete(listener);
    },
    serviceRequest: async (request: { path: string; query?: unknown }) => {
      requests.push(request.path + (request.query ? '?query' : ''));
      return answers();
    },
    setHeight: async (height: number) => {
      heights.push(height);
    },
  } as unknown as GuestHost;
  const emitReady = () => {
    last = readyContext();
    for (const listener of listeners) listener(last);
  };
  queueMicrotask(emitReady);
  return { host, heights, requests, emitReady };
}

const good = (): Answer => ({ status: 200, body: JSON.stringify(usage) });
const text = (root: Element, selector: string) => [...root.querySelectorAll(selector)].map((node) => node.textContent);

test('renders the rows and the organization notice, and sizes the frame', async () => {
  const { host, heights, requests } = hostStub(good);
  const root = document.createElement('div');
  start(host, root);
  await settle();

  expect(text(root, '.kiu-row .kiu-label')).toEqual(['Plan', 'Credits 17.3 of 1,000', 'Resets in 24 days', 'Overages']);
  expect(text(root, '.kiu-row .kiu-value')).toEqual(['KIRO PRO', '1.7%', '2027-01-01', 'Disabled']);
  expect(text(root, '.kiu-hint')).toEqual(['Your plan is managed by your organization.']);
  expect(heights.at(-1)).toBe(5 * 28);
  // The quota is account-wide: no directory or provider is sent.
  expect(requests).toEqual(['/usage']);
});

test('a high credit use paints the value with the error tone', async () => {
  const { host } = hostStub(() => ({ status: 200, body: JSON.stringify({ ...usage, credits: { used: 900, limit: 1000 } }) }));
  const root = document.createElement('div');
  start(host, root);
  await settle();
  expect((root.querySelectorAll('.kiu-value')[1] as HTMLElement).dataset.tone).toBe('error');
});

test('a service error shows its message and a Retry that reads again', async () => {
  let failing = true;
  const { host, requests } = hostStub(() =>
    failing
      ? { status: 502, body: JSON.stringify({ error: { code: 'login_required', message: 'Kiro login is missing or expired. Run `kiro-cli login`.' } }) }
      : good(),
  );
  const root = document.createElement('div');
  start(host, root);
  await settle();

  expect(root.querySelector('.kiu-error')?.textContent).toBe('Kiro login is missing or expired. Run `kiro-cli login`.');
  failing = false;
  (root.querySelector('.kiu-retry') as HTMLButtonElement).click();
  await settle();
  expect(root.querySelector('.kiu-error')).toBeNull();
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
  expect(requests).toHaveLength(2);
});

test('a refresh keeps the figures on screen, and a failed refresh does not replace them', async () => {
  let answer = good;
  const { host, emitReady, requests } = hostStub(() => answer());
  const root = document.createElement('div');
  start(host, root);
  await settle();

  answer = () => ({ status: 502, body: '{}' });
  emitReady();
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
  await settle();
  expect(root.querySelector('.kiu-error')).toBeNull();
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
  expect(requests).toHaveLength(2);
});

test('a burst of ready pushes collapses into one follow-up read', async () => {
  const { host, emitReady, requests } = hostStub(good);
  const root = document.createElement('div');
  start(host, root);
  await settle();
  emitReady();
  emitReady();
  emitReady();
  await settle();
  // The first push reads at once; the other two collapse into a single follow-up.
  expect(requests).toHaveLength(3);
});

test('a non-JSON service answer is shown as an error, not a blank section', async () => {
  const { host } = hostStub(() => ({ status: 502, body: 'bad gateway' }));
  const root = document.createElement('div');
  start(host, root);
  await settle();
  expect(root.querySelector('.kiu-error')?.textContent).toBe('The service returned 502.');
});
