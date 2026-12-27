import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const PORT = process.env.PORT || 3000;
const ROOT_DIR = path.resolve(process.cwd());
const LARGE_FILES_MANIFEST = path.join(ROOT_DIR, 'Large Files.json');

const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
};

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function isInsideRoot(realRoot, candidateRealPath) {
  const rootWithSep = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
  return candidateRealPath === realRoot || candidateRealPath.startsWith(rootWithSep);
}

/**
 * Resolves a URL subpath under /video/ safely within ROOT_DIR.
 */
async function resolveSafeSingleFile(rawSubpath) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawSubpath);
  } catch {
    return null;
  }

  if (!decoded || decoded.includes('\0')) {
    return null;
  }

  const normalizedRel = decoded.replace(/\\/g, '/').replace(/^\/+/, '');
  const candidatePath = path.resolve(ROOT_DIR, normalizedRel);

  try {
    const realRoot = await fsp.realpath(ROOT_DIR);
    const realTarget = await fsp.realpath(candidatePath);

    if (!isInsideRoot(realRoot, realTarget) || realTarget === realRoot) {
      return null;
    }

    const stat = await fsp.stat(realTarget);
    if (!stat.isFile()) {
      return null;
    }

    return {
      totalSize: stat.size,
      mimeType: getMimeType(realTarget),
      chunks: [{ filePath: realTarget, startOffset: 0, endOffset: stat.size - 1, size: stat.size }],
    };
  } catch {
    return null;
  }
}

async function readManifestRecords() {
  try {
    const raw = await fsp.readFile(LARGE_FILES_MANIFEST, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeRelPath(p) {
  return p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

async function buildChunkVirtualFile(filePaths, realRoot) {
  const chunks = [];
  let cursor = 0;

  for (const rawFile of filePaths) {
    const absCandidate = path.resolve(ROOT_DIR, normalizeRelPath(rawFile));
    const realPart = await fsp.realpath(absCandidate);
    if (!isInsideRoot(realRoot, realPart)) {
      return null;
    }

    const stat = await fsp.stat(realPart);
    if (!stat.isFile() || stat.size <= 0) {
      return null;
    }

    chunks.push({
      filePath: realPart,
      startOffset: cursor,
      endOffset: cursor + stat.size - 1,
      size: stat.size,
    });
    cursor += stat.size;
  }

  if (chunks.length === 0) {
    return null;
  }

  return {
    totalSize: cursor,
    mimeType: getMimeType(chunks[0].filePath),
    chunks,
  };
}

async function findChunksOnDisk(idQuery, realRoot) {
  const normalizedId = normalizeRelPath(idQuery);
  const idExt = path.extname(normalizedId);
  const idWithoutExt = idExt ? normalizedId.slice(0, -idExt.length) : normalizedId;

  const matches = [];

  async function walk(currentDir) {
    const entries = await fsp.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const relPath = normalizeRelPath(path.relative(ROOT_DIR, fullPath));
        const m = /^(.*)_Part_(\d+)(\.[^.]+)?$/.exec(relPath);
        if (!m) continue;

        const [, baseStem, partStr, ext = ''] = m;
        const partNum = Number(partStr);
        const fullWithExt = `${baseStem}${ext}`;

        const isMatch =
          fullWithExt === normalizedId ||
          baseStem === idWithoutExt ||
          path.basename(fullWithExt) === normalizedId ||
          path.basename(baseStem) === idWithoutExt;

        if (isMatch && (!idExt || ext.toLowerCase() === idExt.toLowerCase())) {
          matches.push({ partNum, relPath });
        }
      }
    }
  }

  try {
    await walk(realRoot);
  } catch {
    return null;
  }

  if (matches.length === 0) {
    return null;
  }

  matches.sort((a, b) => a.partNum - b.partNum);
  return buildChunkVirtualFile(
    matches.map((item) => item.relPath),
    realRoot
  );
}

/**
 * Resolves /_videos_/<id> from "Large Files.json" or by scanning *_Part_<n><ext> chunks.
 */
async function resolveChunkedVideoById(rawId) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawId);
  } catch {
    return null;
  }

  if (!decoded || decoded.includes('\0')) {
    return null;
  }

  const realRoot = await fsp.realpath(ROOT_DIR);
  const normalizedId = normalizeRelPath(decoded);
  const records = await readManifestRecords();

  // 1. Look up in "Large Files.json" by original_file, basename, or stem
  const matchedRecord = records.find((rec) => {
    if (!rec || typeof rec.original_file !== 'string') return false;
    const origNorm = normalizeRelPath(rec.original_file);
    const origBase = path.basename(origNorm);
    const origExt = path.extname(origBase);
    const origStem = origExt ? origBase.slice(0, -origExt.length) : origBase;
    const origPathNoExt = origExt ? origNorm.slice(0, -origExt.length) : origNorm;

    return (
      origNorm === normalizedId ||
      origPathNoExt === normalizedId ||
      origBase === normalizedId ||
      origStem === normalizedId
    );
  });

  if (matchedRecord && Array.isArray(matchedRecord.parts) && matchedRecord.parts.length > 0) {
    const sortedParts = [...matchedRecord.parts]
      .filter((p) => p && typeof p.file === 'string')
      .sort((a, b) => Number(a.part || 0) - Number(b.part || 0));

    try {
      const virtualFile = await buildChunkVirtualFile(
        sortedParts.map((p) => p.file),
        realRoot
      );
      if (virtualFile) {
        return virtualFile;
      }
    } catch {
      // Fall back to disk scan if manifest paths are stale
    }
  }

  // 2. Fallback: auto-detect *_Part_<n><ext> files on disk
  return findChunksOnDisk(normalizedId, realRoot);
}

function parseRangeHeader(rangeHeader, fileSize) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) {
    return { error: 'malformed' };
  }

  const [, startStr, endStr] = match;
  if (startStr === '' && endStr === '') {
    return { error: 'malformed' };
  }

  let start;
  let end;

  if (startStr === '') {
    const suffixLength = Number(endStr);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { error: 'unsatisfiable' };
    }
    start = Math.max(fileSize - suffixLength, 0);
    end = fileSize - 1;
  } else {
    start = Number(startStr);
    end = endStr === '' ? fileSize - 1 : Number(endStr);
  }

  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end >= fileSize ||
    start > end
  ) {
    return { error: 'unsatisfiable' };
  }

  return { start, end };
}

/**
 * Streams byte range [rangeStart, rangeEnd] across one or more ordered chunk files.
 */
function streamVirtualRange(chunks, rangeStart, rangeEnd, res) {
  const overlapping = chunks.filter(
    (chunk) => chunk.endOffset >= rangeStart && chunk.startOffset <= rangeEnd
  );

  let idx = 0;
  let aborted = false;

  res.on('close', () => {
    aborted = true;
  });

  function pipeNextChunk() {
    if (aborted) return;
    if (idx >= overlapping.length) {
      if (!res.writableEnded) res.end();
      return;
    }

    const chunk = overlapping[idx++];
    const localStart = Math.max(rangeStart, chunk.startOffset) - chunk.startOffset;
    const localEnd = Math.min(rangeEnd, chunk.endOffset) - chunk.startOffset;

    const stream = fs.createReadStream(chunk.filePath, {
      start: localStart,
      end: localEnd,
    });

    stream.on('error', () => {
      aborted = true;
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      if (!res.writableEnded) res.end('Stream error');
    });

    stream.on('end', pipeNextChunk);
    stream.pipe(res, { end: false });
  }

  pipeNextChunk();
}

const server = http.createServer(async (req, res) => {
  if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let resolved = null;

  if (parsedUrl.pathname.startsWith('/_videos_/')) {
    const rawId = parsedUrl.pathname.slice('/_videos_/'.length);
    resolved = await resolveChunkedVideoById(rawId);
  } else if (parsedUrl.pathname.startsWith('/video/')) {
    const rawSubpath = parsedUrl.pathname.slice('/video/'.length);
    resolved = await resolveSafeSingleFile(rawSubpath);
  }

  if (!resolved) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Video not found');
    return;
  }

  const { totalSize, mimeType, chunks } = resolved;
  const rangeHeader = req.headers.range;

  if (rangeHeader) {
    const parsedRange = parseRangeHeader(rangeHeader, totalSize);

    if (parsedRange.error === 'unsatisfiable') {
      res.writeHead(416, {
        'Content-Range': `bytes */${totalSize}`,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end('Range Not Satisfiable');
      return;
    }

    const { start, end } = parsedRange.error ? { start: 0, end: totalSize - 1 } : parsedRange;
    const chunkLength = end - start + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${totalSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkLength,
      'Content-Type': mimeType,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    streamVirtualRange(chunks, start, end, res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': totalSize,
    'Accept-Ranges': 'bytes',
    'Content-Type': mimeType,
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  streamVirtualRange(chunks, 0, totalSize - 1, res);
});

server.listen(PORT, () => {
  console.log(`Video server listening on http://localhost:${PORT}`);
  console.log(`Single-file route: /video/<path-from-root>`);
  console.log(`Chunked route:     /_videos_/<id>`);
});