const fs = require('fs/promises');
const { SharpApiCoreService, SharpApiError } = require('@sharpapi/sharpapi-node-core');
const { name, version } = require('../package.json');

/**
 * Service for translating whole documents using SharpAPI.com.
 * The translated file keeps the original's formatting, keys and placeholders.
 */
class SharpApiTranslateDocumentService extends SharpApiCoreService {
  /**
   * Creates a new SharpApiTranslateDocumentService instance
   * @param {string} apiKey - Your SharpAPI API key
   * @param {string} [apiBaseUrl='https://sharpapi.com/api/v1'] - API base URL
   */
  constructor(apiKey, apiBaseUrl = 'https://sharpapi.com/api/v1') {
    super(apiKey, apiBaseUrl, `${name}/${version}`);
    // A large file is translated in batches and can take over 10 minutes.
    this.apiJobStatusPollingWait = 900;
  }

  /**
   * Uploads a document for translation.
   *
   * Supported formats: DOCX, XLSX, JSON, YAML/YML, PO/POT; max 20 MB and 100,000 words.
   *
   * @param {string} filePath - Path to the document.
   * @param {string} language - Target language as a full English name, e.g. 'German'.
   * @param {object} [options]
   * @param {string} [options.context] - What the document is about, to guide the translation.
   * @param {string} [options.voiceTone] - Tone of the translation, e.g. 'formal'.
   * @param {Array<{source: string, target: string}>|Object<string, string>} [options.glossary] - Up to 200
   *   terms that must be translated this way, as `{ source, target }` pairs or a `{ source: target }` map.
   * @param {string[]} [options.doNotTranslate] - Up to 200 terms kept exactly as written, such as brand names.
   * @returns {Promise<string>} - The status URL for polling results.
   */
  async translateDocument(filePath, language, { context, voiceTone, glossary, doNotTranslate } = {}) {
    const data = { language };
    if (context) data.context = context;
    if (voiceTone) data.voice_tone = voiceTone;
    // Multipart fields are strings, so the lists are sent as JSON.
    if (glossary && Object.keys(glossary).length > 0) data.glossary = JSON.stringify(glossary);
    if (doNotTranslate && doNotTranslate.length > 0) data.do_not_translate = JSON.stringify(doNotTranslate);

    const response = await this.makeRequest('POST', '/content/translate_document', data, filePath);
    return this.parseStatusUrl(response);
  }

  /**
   * Downloads the translated file of a finished job and saves it to `targetPath`.
   *
   * @param {import('@sharpapi/sharpapi-node-core').SharpApiJob} job - The job returned by `fetchResults()`.
   * @param {string} targetPath - Where to save the file.
   * @returns {Promise<string>} - `targetPath`.
   * @throws {SharpApiError} When the job did not succeed, the file was deleted, or the download failed.
   */
  async downloadTranslatedFile(job, targetPath) {
    if (job.getStatus() !== 'success') {
      throw new SharpApiError(`The translation job ${job.getId()} ended as ${job.getStatus()}, there is no file to download.`);
    }

    const { file_url: fileUrl } = job.getResultObject();
    if (!fileUrl) {
      throw new SharpApiError('The translated file was deleted 7 days after the job was created. Run the job again.');
    }

    // file_url is a pre-signed S3 link: it must be fetched WITHOUT the SharpAPI Authorization header,
    // or S3 rejects the request for carrying two authentication mechanisms.
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new SharpApiError(`Downloading the translated file failed with HTTP ${response.status}.`, response.status);
    }

    await fs.writeFile(targetPath, Buffer.from(await response.arrayBuffer()));
    return targetPath;
  }
}

module.exports = { SharpApiTranslateDocumentService };
