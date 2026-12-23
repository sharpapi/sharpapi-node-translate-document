![SharpAPI GitHub cover](https://sharpapi.com/sharpapi-github-php-bg.jpg "SharpAPI Node.js Client")

# Document Translation API for Node.js

[![npm version](https://img.shields.io/npm/v/@sharpapi/sharpapi-node-translate-document.svg)](https://www.npmjs.com/package/@sharpapi/sharpapi-node-translate-document)
[![License](https://img.shields.io/npm/l/@sharpapi/sharpapi-node-translate-document.svg)](LICENSE)

Translate whole DOCX, XLSX, JSON, YAML and PO files, keeping formatting, keys and placeholders. Powered by [SharpAPI](https://sharpapi.com/).

Learn more about the [Document Translation API](https://sharpapi.com/en/catalog/ai/content-marketing-automation/document-translator) on SharpAPI.com.

## Installation

```bash
npm install @sharpapi/sharpapi-node-translate-document
```

Get an API key at [sharpapi.com](https://sharpapi.com/).

## Usage

```javascript
const { SharpApiTranslateDocumentService } = require('@sharpapi/sharpapi-node-translate-document');

const service = new SharpApiTranslateDocumentService(process.env.SHARP_API_KEY);

async function main() {
  const statusUrl = await service.translateDocument('./contract.docx', 'German', { voiceTone: 'formal' });
  const job = await service.fetchResults(statusUrl);
  if (job.getStatus() !== 'success') {
    throw new Error(`Job ${job.getId()} failed`);
  }
  await service.downloadTranslatedFile(job, './contract.de.docx');
}

main().catch(console.error);
```

## `translateDocument(filePath, language, options?)`

| Parameter | Description |
|---|---|
| `filePath` | `docx`, `xlsx`, `json`, `yaml`/`yml`, `po`/`pot`. Max 20 MB, 100,000 words. |
| `language` | Full English name, e.g. `German`. |
| `options.context`, `options.voiceTone` | What the document is about; tone, e.g. `formal`. |
| `options.glossary` | Up to 200 fixed translations: `[{ source, target }]` or `{ source: target }`. |
| `options.doNotTranslate` | Up to 200 terms kept as written. |

Returns a status URL. `fetchResults()` polls it for up to 900 s (`service.apiJobStatusPollingWait`).

Result (shortened):

```json
{ "file_url": "https://...", "file_name": "contract.german.docx", "format": "docx", "from_language": "English", "to_language": "German", "source_words": 1840, "translated_words": 1975 }
```

- `file_url` is valid for 24 h. JSON, YAML and PO results also include the text in `content`.
- YAML comments and anchors are not kept.

## `downloadTranslatedFile(job, targetPath)`

Saves the translated file, returns `targetPath`. Throws if the job failed or the file is gone (deleted after 7 days).

## Errors

API errors throw `SharpApiError` (exported by this package) with `statusCode` and `message`: 402 when your quota is too low (`estimatedWords`, `remainingWords`), 422 for an unsupported file, no text or over 100,000 words, 408 when polling times out. `fetchResults()` also resolves failed jobs, so check `job.getStatus()`. Billed: source + translated words; failed jobs are free.

## Links

- Endpoint: `POST /content/translate_document`
- [Issues](https://github.com/sharpapi/sharpapi-node-translate-document/issues) · contact@sharpapi.com
- Related APIs: [Advanced Text Translator API](https://sharpapi.com/en/catalog/ai/content-marketing-automation/advanced-text-translator) · [Proofread & Grammar Checker API](https://sharpapi.com/en/catalog/ai/content-marketing-automation/proofread-grammar-checker) · [Summarize Text API](https://sharpapi.com/en/catalog/ai/content-marketing-automation/summarize-text)

## License

MIT, see [LICENSE](LICENSE).
