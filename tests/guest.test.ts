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
  organizationLogin: true,
  source: 'cli',
};

type Answer = { status: number; body: string };

function hostStub(answers: () => Answer | Promise<Answer>) {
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
  expect(text(root, '.kiu-hint')).toEqual(['Signed in through your organization.']);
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

test('a service error shows the copy for its code and a Retry that reads again', async () => {
  let failing = true;
  const { host, requests, heights } = hostStub(() =>
    failing
      ? {
          status: 502,
          body: JSON.stringify({
            error: { code: 'login_required', message: 'Kiro login is missing or expired. Run `kiro-cli login`.' },
          }),
        }
      : good(),
  );
  const root = document.createElement('div');
  start(host, root);
  await settle();

  expect(root.querySelector('.kiu-error')?.textContent).toBe('Kiro login expired — run kiro-cli login.');
  // One 28 px state row: the message and the action share it.
  expect(heights.at(-1)).toBe(28);
  failing = false;
  (root.querySelector('.kiu-retry') as HTMLButtonElement).click();
  await settle();
  expect(root.querySelector('.kiu-error')).toBeNull();
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
  expect(requests).toHaveLength(2);
});

test.each([
  ['login_required', 'Kiro login expired — run kiro-cli login.'],
  ['kiro_cli_missing', 'Install kiro-cli, then sign in.'],
  ['unreachable', "Can't reach Kiro's usage service."],
  ['unsupported_response', "Kiro's usage format isn't recognised."],
])('a %s answer gets the section’s own line', async (code, expected) => {
  const { host } = hostStub(() => ({ status: 502, body: JSON.stringify({ error: { code, message: 'technical' } }) }));
  const root = document.createElement('div');
  start(host, root);
  await settle();
  expect(root.querySelector('.kiu-error')?.textContent).toBe(expected);
});

test('an upstream error keeps the sentence the service chose', async () => {
  for (const sentence of ['The Kiro CLI timed out.', 'The Kiro CLI could not report usage.']) {
    const { host } = hostStub(() => ({
      status: 502,
      body: JSON.stringify({ error: { code: 'upstream_error', message: sentence } }),
    }));
    const root = document.createElement('div');
    start(host, root);
    await settle();
    expect(root.querySelector('.kiu-error')?.textContent).toBe(sentence);
  }
});

test.each([
  ['NOT_GRANTED', 'Approve Kiro usage in Settings.'],
  ['NO_SERVICE', "Kiro usage service isn't running."],
  ['SERVICE_FAILED', 'Kiro usage service failed to start.'],
  ['HOST_TIMEOUT', 'Kiro usage took too long.'],
  ['REQUEST_FAILED', "Kiro usage service didn't answer."],
])('a host %s refusal gets plain copy, not the SDK message', async (code, expected) => {
  const { host } = hostStub(() => {
    throw Object.assign(new Error('SDK internals'), { code });
  });
  const root = document.createElement('div');
  start(host, root);
  await settle();
  expect(root.querySelector('.kiu-error')?.textContent).toBe(expected);
});

test('an unknown host refusal degrades to the generic line', async () => {
  const { host } = hostStub(() => {
    throw Object.assign(new Error('SDK internals'), { code: 'HOST_REJECTED' });
  });
  const root = document.createElement('div');
  start(host, root);
  await settle();
  expect(root.querySelector('.kiu-error')?.textContent).toBe("Kiro usage couldn't be read.");
});

test('loading shows a spinner beside the line, with no second line', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { host } = hostStub(async () => {
    await gate;
    return good();
  });
  const root = document.createElement('div');
  start(host, root);
  await settle();

  expect(root.querySelector('.kiu-spinner')).not.toBeNull();
  expect(root.querySelector('.kiu-spinner')?.getAttribute('aria-hidden')).toBe('true');
  expect(text(root, '.kiu-hint')).toEqual(['Loading Kiro usage…']);
  expect(root.querySelectorAll('.kiu-state')).toHaveLength(1);

  release();
  await settle();
  expect(root.querySelector('.kiu-spinner')).toBeNull();
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
});

test('a failed refresh keeps the figures and adds one cause-aware line with Retry', async () => {
  let answer: () => Answer = good;
  const { host, emitReady } = hostStub(() => answer());
  const root = document.createElement('div');
  start(host, root);
  await settle();

  answer = () => ({ status: 502, body: JSON.stringify({ error: { code: 'login_required', message: 'x' } }) });
  emitReady();
  await settle();
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
  expect(text(root, 'p.kiu-hint')).toEqual(['Signed in through your organization.']);
  expect(text(root, '.kiu-state .kiu-hint')).toEqual(['Not signed in — last figures.']);
  expect(root.querySelector('.kiu-state .kiu-retry')).not.toBeNull();

  answer = () => ({ status: 502, body: JSON.stringify({ error: { code: 'unreachable', message: 'x' } }) });
  emitReady();
  await settle();
  expect(text(root, '.kiu-state .kiu-hint')).toEqual(["Couldn't refresh — last figures."]);
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
});

test('Retry from a stale line blanks to the spinner and reads again', async () => {
  let answer: () => Answer = () => ({ status: 502, body: JSON.stringify({ error: { code: 'unreachable', message: 'x' } }) });
  let release!: () => void;
  let gate = Promise.resolve();
  const { host, emitReady } = hostStub(async () => {
    await gate;
    return answer();
  });
  const root = document.createElement('div');
  start(host, root);
  await settle();

  gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  answer = good;
  emitReady();
  await settle();
  // Stale line is up and the retry blanks it while the new read is in flight.
  (root.querySelector('.kiu-state .kiu-retry') as HTMLButtonElement).click();
  await settle();
  expect(text(root, '.kiu-hint')).toEqual(['Loading Kiro usage…']);
  expect(root.querySelector('.kiu-spinner')).not.toBeNull();
  release();
  await settle();
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
});

test('a background refresh keeps the figures quietly, with no spinner', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let first = true;
  const { host, emitReady } = hostStub(async () => {
    if (first) {
      first = false;
      return good();
    }
    await gate;
    return good();
  });
  const root = document.createElement('div');
  start(host, root);
  await settle();

  emitReady();
  await settle();
  expect(root.querySelector('.kiu-spinner')).toBeNull();
  expect(text(root, '.kiu-row .kiu-value')[0]).toBe('KIRO PRO');
  release();
  await settle();
  expect(root.querySelector('.kiu-spinner')).toBeNull();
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

test('a non-JSON service answer is shown as the generic line, not a blank section', async () => {
  const { host } = hostStub(() => ({ status: 502, body: 'bad gateway' }));
  const root = document.createElement('div');
  start(host, root);
  await settle();
  expect(root.querySelector('.kiu-error')?.textContent).toBe("Kiro usage couldn't be read.");
});

test('a 200 whose body is not JSON is the generic line too, not a parser message', async () => {
  const { host } = hostStub(() => ({ status: 200, body: 'not json' }));
  const root = document.createElement('div');
  start(host, root);
  await settle();
  expect(root.querySelector('.kiu-error')?.textContent).toBe("Kiro usage couldn't be read.");
});

test('a later failure after a first-load error replaces the stale cause', async () => {
  let code = 'login_required';
  const { host, emitReady } = hostStub(() => ({
    status: 502,
    body: JSON.stringify({ error: { code, message: 'technical' } }),
  }));
  const root = document.createElement('div');
  start(host, root);
  await settle();
  expect(root.querySelector('.kiu-error')?.textContent).toBe('Kiro login expired — run kiro-cli login.');

  code = 'unreachable';
  emitReady();
  await settle();
  expect(root.querySelector('.kiu-error')?.textContent).toBe("Can't reach Kiro's usage service.");
});
