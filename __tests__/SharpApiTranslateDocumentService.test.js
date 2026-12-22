const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');
const { SharpApiError, SharpApiJob } = require('@sharpapi/sharpapi-node-core');
const { SharpApiTranslateDocumentService } = require('../src');
const { version } = require('../package.json');

jest.mock('axios');

const STATUS_URL = 'https://sharpapi.com/api/v1/job/status/123';
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'translate-document-'));
const sourceFile = path.join(tmpDir, 'strings.json');
fs.writeFileSync(sourceFile, '{"greeting": "Hello"}');

function createService() {
  const service = new SharpApiTranslateDocumentService('test-api-key');
  service.throttleRequests = false;
  return service;
}

function httpError(status, data) {
  return Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data, headers: {} } });
}

function statusResponse(status, result = null) {
  return { headers: {}, data: { data: { id: '123', attributes: { type: 'content_translate_document', status, result } } } };
}

afterEach(() => {
  jest.restoreAllMocks();
  delete global.fetch;
});

describe('translateDocument', () => {
  test('uploads the file with the language and returns the status URL', async () => {
    const service = createService();
    const makeRequest = jest.spyOn(service, 'makeRequest').mockResolvedValue({ data: { status_url: STATUS_URL } });

    await expect(service.translateDocument(sourceFile, 'German')).resolves.toBe(STATUS_URL);

    expect(makeRequest).toHaveBeenCalledWith('POST', '/content/translate_document', { language: 'German' }, sourceFile);
  });

  test('sends the options, with glossary and doNotTranslate as JSON strings', async () => {
    const service = createService();
    const makeRequest = jest.spyOn(service, 'makeRequest').mockResolvedValue({ data: { status_url: STATUS_URL } });

    await service.translateDocument(sourceFile, 'German', {
      context: 'Mobile app strings',
      voiceTone: 'friendly',
      glossary: [{ source: 'invoice', target: 'Rechnung' }],
      doNotTranslate: ['SharpAPI'],
    });

    expect(makeRequest).toHaveBeenCalledWith('POST', '/content/translate_document', {
      language: 'German',
      context: 'Mobile app strings',
      voice_tone: 'friendly',
      glossary: '[{"source":"invoice","target":"Rechnung"}]',
      do_not_translate: '["SharpAPI"]',
    }, sourceFile);
  });

  test('a 402 for insufficient quota carries the word counts', async () => {
    axios.post.mockRejectedValueOnce(httpError(402, {
      message: 'Translating this file needs about 9000 words, but only 1000 words are left.',
      reason: 'insufficient_quota',
      estimated_words: 9000,
      remaining_words: 1000,
    }));

    const error = await createService().translateDocument(sourceFile, 'German').catch((e) => e);

    expect(error).toBeInstanceOf(SharpApiError);
    expect(error.statusCode).toBe(402);
    expect(error.estimatedWords).toBe(9000);
    expect(error.remainingWords).toBe(1000);
  });

  test('a 422 carries the API message', async () => {
    axios.post.mockRejectedValueOnce(httpError(422, { message: 'The file has no text to translate.' }));

    const error = await createService().translateDocument(sourceFile, 'German').catch((e) => e);

    expect(error).toBeInstanceOf(SharpApiError);
    expect(error.statusCode).toBe(422);
    expect(error.message).toBe('The file has no text to translate.');
  });
});

describe('polling', () => {
  test('waits up to 900 seconds by default', () => {
    expect(createService().apiJobStatusPollingWait).toBe(900);
  });

  test('a failed job resolves with status failed', async () => {
    axios.get.mockResolvedValueOnce(statusResponse('failed'));

    const job = await createService().fetchResults(STATUS_URL);

    expect(job.getStatus()).toBe('failed');
  });

  test('sends the package version in the User-Agent', () => {
    expect(createService().userAgent).toBe(`@sharpapi/sharpapi-node-translate-document/${version}`);
  });
});

describe('downloadTranslatedFile', () => {
  const result = JSON.stringify({ file_url: 'https://bucket.s3.amazonaws.com/strings.de.json?X-Amz-Signature=abc', file_name: 'strings.de.json' });

  test('saves the file fetched from file_url without the SharpAPI Authorization header', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, arrayBuffer: async () => Buffer.from('{"greeting": "Hallo"}') });
    const target = path.join(tmpDir, 'strings.de.json');

    await expect(createService().downloadTranslatedFile(new SharpApiJob('123', 'content_translate_document', 'success', result), target)).resolves.toBe(target);

    expect(global.fetch).toHaveBeenCalledWith('https://bucket.s3.amazonaws.com/strings.de.json?X-Amz-Signature=abc');
    expect(fs.readFileSync(target, 'utf8')).toBe('{"greeting": "Hallo"}');
  });

  test('explains that the file was deleted when file_url is null', async () => {
    const job = new SharpApiJob('123', 'content_translate_document', 'success', JSON.stringify({ file_url: null }));

    await expect(createService().downloadTranslatedFile(job, path.join(tmpDir, 'x'))).rejects.toThrow('deleted 7 days after the job was created');
  });

  test('refuses a job that did not succeed', async () => {
    const job = new SharpApiJob('123', 'content_translate_document', 'failed', null);

    await expect(createService().downloadTranslatedFile(job, path.join(tmpDir, 'x'))).rejects.toThrow('ended as failed');
  });

  test('throws when the download fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 });

    const error = await createService().downloadTranslatedFile(new SharpApiJob('123', 'content_translate_document', 'success', result), path.join(tmpDir, 'x')).catch((e) => e);

    expect(error).toBeInstanceOf(SharpApiError);
    expect(error.statusCode).toBe(403);
  });
});
