const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

/**
 * Extracts raw text content from uploaded PDF, DOCX, TXT, or CSV files.
 * @param {string} filePath - Path to file on disk
 * @param {string} originalName - Original filename with extension
 * @returns {Promise<{ text: string, charCount: number, type: string }>}
 */
async function parseDocument(filePath, originalName) {
  const ext = path.extname(originalName).toLowerCase();
  let extractedText = '';
  let type = 'TXT';

  try {
    if (ext === '.pdf') {
      type = 'PDF';
      const dataBuffer = fs.readFileSync(filePath);
      const pdfData = await pdfParse(dataBuffer);
      extractedText = pdfData.text || '';
    } else if (ext === '.docx' || ext === '.doc') {
      type = 'DOCX';
      const docBuffer = fs.readFileSync(filePath);
      const result = await mammoth.extractRawText({ buffer: docBuffer });
      extractedText = result.value || '';
    } else if (ext === '.csv') {
      type = 'CSV';
      const rawContent = fs.readFileSync(filePath, 'utf-8');
      const lines = rawContent.split(/\r?\n/).filter(line => line.trim().length > 0);
      if (lines.length > 0) {
        const header = lines[0];
        const previewRows = lines.slice(1, 101).join('\n');
        extractedText = `[CSV Header]: ${header}\n[Row Data (up to 100 rows)]:\n${previewRows}`;
      } else {
        extractedText = rawContent;
      }
    } else {
      // Default plain text / TXT / MD / Log
      type = 'TXT';
      extractedText = fs.readFileSync(filePath, 'utf-8');
    }

    // Sanitize and trim text
    extractedText = extractedText.replace(/\r/g, '').trim();

    // Limit context string size to max 12,000 characters to fit model context safely
    if (extractedText.length > 12000) {
      extractedText = extractedText.slice(0, 12000) + '\n\n[...Content truncated for model token length...]';
    }

    return {
      text: extractedText,
      charCount: extractedText.length,
      type
    };
  } catch (err) {
    console.error(`Error parsing document ${originalName}:`, err);
    throw new Error(`Failed to parse file content: ${err.message}`);
  }
}

module.exports = { parseDocument };
