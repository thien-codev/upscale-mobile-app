import {ApiError, createApiClient, createEndpoints} from '../src/api';

function res(status: number, body?: unknown): Response {
  const text = body === undefined ? '' : JSON.stringify(body);
  return {status, ok: status >= 200 && status < 300, text: async () => text} as unknown as Response;
}

function setup(fetchImpl: jest.Mock, token: string | null = 'tok', onUnauthorized = jest.fn()) {
  const client = createApiClient({
    getBaseUrl: () => 'http://api.test',
    getToken: () => token,
    onUnauthorized,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    defaultTimeoutMs: 50,
  });
  return {api: createEndpoints(client), client, onUnauthorized};
}

test('sends bearer token, base url and query', async () => {
  const f = jest.fn().mockResolvedValue(res(200, []));
  const {api} = setup(f);
  await api.listJobs(10);
  const [url, init] = f.mock.calls[0];
  expect(url).toBe('http://api.test/api/v1/jobs?limit=10');
  expect(init.headers.Authorization).toBe('Bearer tok');
});

test('guest-capable endpoints work without a token', async () => {
  const f = jest.fn().mockResolvedValue(res(200, {id: 'x'}));
  const {api} = setup(f, null);
  await api.getJob('abc');
  expect(f.mock.calls[0][1].headers.Authorization).toBeUndefined();
});

test('required auth without a token fails before any request', async () => {
  const f = jest.fn();
  const {api} = setup(f, null);
  await expect(api.wallet()).rejects.toMatchObject({kind: 'unauthorized'});
  expect(f).not.toHaveBeenCalled();
});

test('422 maps to field errors', async () => {
  const f = jest.fn().mockResolvedValue(
    res(422, {detail: [{loc: ['body', 'password'], msg: 'too short', type: 'x'}]}),
  );
  const {api} = setup(f, null);
  const err = await api.register({email: 'a@b.co', password: 'x'}).catch(e => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err.kind).toBe('validation');
  expect(err.fieldErrors).toEqual({password: ['too short']});
});

test('maps string detail, 5xx and 204', async () => {
  const f = jest
    .fn()
    .mockResolvedValueOnce(res(400, {detail: 'Bad file'}))
    .mockResolvedValueOnce(res(503))
    .mockResolvedValueOnce(res(204));
  const {api} = setup(f);
  await expect(api.deleteJob('1')).rejects.toMatchObject({kind: 'client', message: 'Bad file'});
  await expect(api.deleteJob('1')).rejects.toMatchObject({kind: 'server', status: 503});
  await expect(api.deleteJob('1')).resolves.toBeUndefined();
});

test('401 fires onUnauthorized once, not in a loop', async () => {
  const f = jest.fn().mockResolvedValue(res(401, {detail: 'expired'}));
  const {api, client, onUnauthorized} = setup(f);
  await expect(api.me()).rejects.toMatchObject({kind: 'unauthorized'});
  await expect(api.me()).rejects.toMatchObject({kind: 'unauthorized'});
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
  client.resetUnauthorized();
  await expect(api.me()).rejects.toBeDefined();
  expect(onUnauthorized).toHaveBeenCalledTimes(2);
});

test('network failure, timeout and caller abort are distinct', async () => {
  const net = setup(jest.fn().mockRejectedValue(new TypeError('Network request failed')));
  await expect(net.api.health()).rejects.toMatchObject({kind: 'network'});

  const hang = jest.fn((_u: string, init: RequestInit) =>
    new Promise((_r, rej) => init.signal!.addEventListener('abort', () => rej(new Error('abort')))),
  );
  const t = setup(hang as unknown as jest.Mock);
  await expect(t.api.health()).rejects.toMatchObject({kind: 'timeout'});

  const ac = new AbortController();
  const a = setup(hang as unknown as jest.Mock);
  const p = a.api.getJob('1', {signal: ac.signal, timeoutMs: 5000});
  ac.abort();
  await expect(p).rejects.toMatchObject({kind: 'aborted'});
});

test('estimate posts form-urlencoded; untyped responses are validated', async () => {
  const f = jest
    .fn()
    .mockResolvedValueOnce(res(200, {credits: 12}))
    .mockResolvedValueOnce(res(200, {supported_scales: [2, 4], options: [{scale: 2, label: 'HD', resolution: '1280x720'}]}))
    .mockResolvedValueOnce(res(200, {nope: true}));
  const {api} = setup(f, null);
  await api.estimate({file_size_mb: 2, scale: 2});
  expect(f.mock.calls[0][1].headers['Content-Type']).toBe('application/x-www-form-urlencoded');
  expect(f.mock.calls[0][1].body).toBe('file_size_mb=2&scale=2');
  await expect(api.supportedScales('image')).resolves.toMatchObject({supported_scales: [2, 4]});
  await expect(api.supportedScales('video')).rejects.toMatchObject({kind: 'parse'});
});
