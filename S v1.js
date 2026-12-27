import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

let PORT = process.env.PORT || 3000;
// Root directory that nested video paths are resolved relative to (./)
let ROOT_DIR = path.resolve(process.cwd());

let MIME_TYPES = {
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
  let ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

/**
 * Resolves a URL subpath under /video/ safely within ROOT_DIR.
 * Returns null if the path is invalid or escapes ROOT_DIR.
 */
async function resolveSafeVideoPath(rawSubpath) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawSubpath);
  } catch {
    return null;
  }

  if (!decoded || decoded.includes('\0')) {
    return null;
  }

  // Normalize forward/back slashes and strip leading slashes
  let normalizedRel = decoded.replace(/\\/g, '/').replace(/^\/+/, '');
  let candidatePath = path.resolve(ROOT_DIR, normalizedRel);

  // Ensure candidatePath stays strictly inside ROOT_DIR
  let rootWithSep = ROOT_DIR.endsWith(path.sep) ? ROOT_DIR : ROOT_DIR + path.sep;
  if (!candidatePath.startsWith(rootWithSep)) {
    return null;
  }

  try {
    // Resolve symlinks so symlinked files cannot escape ROOT_DIR
    let realRoot = await fsp.realpath(ROOT_DIR);
    let realTarget = await fsp.realpath(candidatePath);
    let realRootWithSep = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;

    if (!realTarget.startsWith(realRootWithSep)) {
      return null;
    }

    let stat = await fsp.stat(realTarget);
    if (!stat.isFile()) {
      return null;
    }

    return { filePath: realTarget, stat };
  } catch {
    return null;
  }
}

function parseRangeHeader(rangeHeader, fileSize) {
  // Supports single byte range: "bytes=start-end"
  let match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) {
    return { error: 'malformed' };
  }

  let [, startStr, endStr] = match;
  if (startStr === '' && endStr === '') {
    return { error: 'malformed' };
  }

  let start;
  let end;

  if (startStr === '') {
    // Suffix range: "bytes=-N" (last N bytes)
    let suffixLength = Number(endStr);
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

let server = http.createServer(async (req, res) => {
  if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  let parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let prefix = '/video/';

  if (!parsedUrl.pathname.startsWith(prefix)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  let rawSubpath = parsedUrl.pathname.slice(prefix.length);
  let resolved = await resolveSafeVideoPath(rawSubpath);

  if (!resolved) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Video not found');
    return;
  }

  let { filePath, stat } = resolved;
  let fileSize = stat.size;
  let contentType = getMimeType(filePath);
  let rangeHeader = req.headers.range;

  if (rangeHeader) {
    let parsedRange = parseRangeHeader(rangeHeader, fileSize);

    if (parsedRange.error === 'unsatisfiable') {
      res.writeHead(416, {
        'Content-Range': `bytes */${fileSize}`,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end('Range Not Satisfiable');
      return;
    }

    let { start, end } = parsedRange.error ? { start: 0, end: fileSize - 1 } : parsedRange;
    let chunkSize = end - start + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    let stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Stream error');
    });
    stream.pipe(res);
    return;
  }

  // Full-file response when no Range header is sent
  res.writeHead(200, {
    'Content-Length': fileSize,
    'Accept-Ranges': 'bytes',
    'Content-Type': contentType,
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  let stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Stream error');
  });
  stream.pipe(res);
});

server.listen(PORT, () => {
  console.log(`Video server listening on http://localhost:${PORT}`);
  console.log(`Serving /video/<path-from-root> from ${ROOT_DIR}`);
});