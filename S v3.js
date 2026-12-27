import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = path.resolve(process.cwd());
const PLAYER_HTML_PATH = path.join(ROOT_DIR, 'VideoPlayer.html');

const DEFAULT_COOKIE =
  '_octo=GH1.1.1564484599.1798321112; GHCC=Required:1-Analytics:0-SocialMedia:0-Advertising:0; cpu_bucket=sm; preferred_color_mode=dark; tz=Asia%2FKuala_Lumpur; _device_id=3796d30885afda5dadd58b92685f057b; datadome=buBkrI6tyXIVbM1E8xGW5EXkGZ9exMuqZj6l0IuYEzKNTxieAHLCDawt9FrSq~tHhZz7PZFwTtJyXKixenPJ9DKDU4eJM8wL2x5A9xLq_94f6yT1X0TJAkUXdzdRFh9r; saved_user_sessions=371653727%3AY71KDNmB7z9mq1rqU8_z0frC5YRevFeIUvqpRmUs2TJAj2Bz; user_session=Y71KDNmB7z9mq1rqU8_z0frC5YRevFeIUvqpRmUs2TJAj2Bz; __Host-user_session_same_site=Y71KDNmB7z9mq1rqU8_z0frC5YRevFeIUvqpRmUs2TJAj2Bz; tz=Asia%2FKuala_Lumpur; color_mode=%7B%22color_mode%22%3A%22auto%22%2C%22light_theme%22%3A%22light%22%2C%22dark_theme%22%3A%22dark%22%7D; logged_in=yes; dotcom_user=hlmevln27acc02; ui_eligible=code_view.issues.repos; notifications_web_disabled=1800999887; last_write_ms=1798345920076; __Host-ghlw=eKcn6ukSGb%2BnvP3NRTnon4%2FEIjNBQ2SURTu%2BniokSilAszjfAbLgwGwb73ImnJtgSIY5bz0vkFD%2F54qeDz0vx90MMw9L%2BhBdQzhzBGS0ZDwF1lcYyj7keU1ueRCtuAUfO39yd4dwDuJaaDSgsNm2aMsyYKEFl5vY5PEOkNVgOrLoCL6ewYemuvw1HssyQMludqxm2P%2F82kRr3MU1isVqd%2BLxkoYqItByV5aJYgoli9VJO0aEdmoXhKISYN8HHcnk6rFJC6AMKrHedM4%2BzRGcbEfGv1q%2Boj2g5KtcECC%2B0WM3Utc%2F%2FK%2FeAFj%2B7s7uYXVNJNlp8uHsZLaLWMcWdAVWOhjxbaQscQSl2UUC4LBr5cujecJqscO%2BWa8KEjHgqL5nrSINggI41y0gH3uMU8R21lD9TEo21xSFd3RL9OrcSOLJ79%2Fe7in4E1dlaxQtBJ%2Fvp2tRkJAQLmcCDsI%3D--5hJkSBx5EWw0MyrZ--HOJSaStEfAaCiLMZIQSDAw%3D%3D; _gh_sess=TEPRuhKoSSJOmpA0HI2cbSTDqby3obEqT1%2BAWlF2fzu5vtdqaCWgb2DFOLVMBwRhEJkbBNCjWlHCmO5Xa2W53%2Fa5tzIT1wBdaEoKH4bgQ%2BV%2BhfveGVAbI3OgaBBBWJcAz2b3f%2FxvVirwpVGOpPOqU6%2BPxh5TbbCkkBnOSlsClsIMFS8VzcMfaPOTimdxfXV9Z%2BO6kraGoBt0gWwPz8cQ3ohTPsZYsC0hcZunKGqt46QGU72Rz3LTbNO%2B%2BNv0FhZw40m7NLcpHpqMSmwiBWhg%2FLd5W973xdOLRNeb%2F9eTnafxU98DK%2BXwrqbOKMHthDlaRdnHXgFjDc7Nx1PR%2BSgXwNDw07A8lZRHGH%2Fufbg4aKZhLQXSgly%2FvunM3SpIEXmZDVA0TgWJYXWZVFaRrIfsk2l4Os5hZNqbz2zsmYykdZRovKF%2BL%2F5omU%2FzO6kvZ0yq21EKl%2FussRpb2Y6S3E6ZJc5b%2FkyjgNUpJwY7Ewv1hC3ebnqpEn85tT7ZF%2FqjBzDzFORzDUED2cciHXv9JsQU6fMO2%2BFfcfFJTYcoAuMCSdbbCs2AXB25KanHAT%2Bhae9HabuEAvgvRBu6fcUx753ISRhibAUSTy6mEdKwWXmgylgfmHXbXxfvBNBPEadgAz%2BXfYZFUg2jpTSUEVs%2FagburapIaijoNffm2JoAK2k483nlAbdpfF05BLYRGTdPmAZNhRj6S7SfJfJPEI%2F6knMCycNhrcIaaj6aCvebZXIpaiA%2FV2Sigs60M2ydcyZWeG32fB%2BHe3fmzyoPCE4jt%2B86VXZVIn%2BAd5cchmGzXxEST%2FJqokYZpT6NLsIle9a96zPWJCM9yPv80P8UFkJVQmArmpYCUvg%2BzB0z2JM5ZwnuKINsXho06gyvWulF4sc%3D--rBXoph43i%2F5W0XIi--MJCYbjMD9SeHIVra1ibDDA%3D%3D; _dd_s_v2=id=f23ea251-bdc1-45d9-81c7-af0dabc06561&created=1798349504447&expire=1798350557561&c=0';

const runtimeConfig = {
  owner: process.env.GITHUB_OWNER || 'hlmevln27acc02',
  repo: process.env.GITHUB_REPO || 'some-nice-dy-sr',
  branch: process.env.GITHUB_BRANCH || 'main',
  cookie: process.env.GITHUB_COOKIE || DEFAULT_COOKIE,
};

const RAW_URL_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MANIFEST_CACHE_TTL_MS = 60 * 1000;  // 1 minute
const MAX_SINGLE_FILE_BYTES = 99 * 1024 * 1024; // 99 MiB direct single-file threshold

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

// repoRelPath -> { rawUrl, expiresAt }
const rawUrlCache = new Map();
// repoRelPath -> Promise<string>
const rawUrlInFlight = new Map();

// Manifest cache & inflight promise
let manifestCache = { expiresAt: 0, records: null };
let manifestInFlight = null;

function clearRuntimeCaches() {
  rawUrlCache.clear();
  rawUrlInFlight.clear();
  manifestCache = { expiresAt: 0, records: null };
  manifestInFlight = null;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function normalizeRelPath(p) {
  return decodeURIComponent(p)
    .replace(/\0/g, '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

function encodeRepoPath(repoRelPath) {
  return repoRelPath
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}

function buildGithubRawUrl(repoRelPath) {
  const encoded = encodeRepoPath(repoRelPath);
  return `https://github.com/${runtimeConfig.owner}/${runtimeConfig.repo}/raw/refs/heads/${runtimeConfig.branch}/${encoded}`;
}

function buildGithubBlobReferer(repoRelPath) {
  const encoded = encodeRepoPath(repoRelPath);
  return `https://github.com/${runtimeConfig.owner}/${runtimeConfig.repo}/blob/${runtimeConfig.branch}/${encoded}`;
}

function buildCookieFetchInit(repoRelPath, signal) {
  return {
    method: 'GET',
    body: null,
    redirect: 'follow',
    signal,
    headers: {
      accept: '*/*',
      'accept-language': 'en-GB,en;q=0.5',
      'cache-control': 'no-cache',
      pragma: 'no-cache',
      priority: 'u=1, i',
      'sec-ch-ua': '"Not;A=Brand";v="8", "Chromium";v="150", "Brave";v="150"',
      'sec-ch-ua-arch': '"x86"',
      'sec-ch-ua-full-version-list': '"Not;A=Brand";v="8.0.0.0", "Chromium";v="150.0.0.0", "Brave";v="150.0.0.0"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-model': '""',
      'sec-ch-ua-platform': '"macOS"',
      'sec-ch-ua-platform-version': '"12.6.8"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin',
      'sec-gpc': '1',
      cookie: runtimeConfig.cookie,
      Referer: buildGithubBlobReferer(repoRelPath),
    },
  };
}

/**
 * Resolves the redirected rawcontent URL (including token) using cookie auth,
 * aborts the body immediately after capturing resp.url, and caches for 5 minutes.
 */
async function resolveRawContentUrl(repoRelPath, { forceRefresh = false } = {}) {
  const now = Date.now();
  const cached = rawUrlCache.get(repoRelPath);

  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.rawUrl;
  }

  const inflightKey = `${forceRefresh ? 'refresh:' : ''}${repoRelPath}`;
  if (rawUrlInFlight.has(inflightKey)) {
    return rawUrlInFlight.get(inflightKey);
  }

  const promise = (async () => {
    const targetUrl = buildGithubRawUrl(repoRelPath);
    console.log(targetUrl);
    const controller = new AbortController();

    const resp = await fetch(targetUrl, buildCookieFetchInit(repoRelPath, controller.signal));

    if (!resp.ok) {
      controller.abort();
      throw new Error(`GitHub raw fetch failed (${resp.status}) for ${repoRelPath}`);
    }

    const finalRawUrl = resp.url;
    controller.abort();
    resp.body?.cancel().catch(() => {});

    rawUrlCache.set(repoRelPath, {
      rawUrl: finalRawUrl,
      expiresAt: Date.now() + RAW_URL_CACHE_TTL_MS,
    });

    return finalRawUrl;
  })().finally(() => {
    rawUrlInFlight.delete(inflightKey);
  });

  rawUrlInFlight.set(inflightKey, promise);
  return promise;
}

/**
 * Prefetches and caches rawcontent URLs for all parts of a split video in the background.
 */
function prefetchAllPartTokens(partRepoPaths) {
  for (const partPath of partRepoPaths) {
    const norm = normalizeRelPath(partPath);
    const cached = rawUrlCache.get(norm);
    if (cached && cached.expiresAt > Date.now()) {
      continue;
    }

    resolveRawContentUrl(norm).catch((err) => {
      console.warn(`[prefetch] Failed to get token for ${norm}: ${err.message}`);
    });
  }
}

/**
 * Fetches byte range [start, end] from the cached rawcontent URL WITHOUT cookies.
 * Refreshes via cookie redirect if cached token returns 401/403/404.
 */
async function fetchFromRawUrl(repoRelPath, start, end) {
  let rawUrl = await resolveRawContentUrl(repoRelPath);
  const hadCache = rawUrlCache.has(repoRelPath);

  const requestRange = async (url) =>
    fetch(url, {
      method: 'GET',
      body: null,
      redirect: 'follow',
      headers: {
        accept: '*/*',
        Range: `bytes=${start}-${end}`,
      },
    });

  let resp = await requestRange(rawUrl);

  if ((resp.status === 401 || resp.status === 403 || resp.status === 404) && hadCache) {
    resp.body?.cancel().catch(() => {});
    rawUrl = await resolveRawContentUrl(repoRelPath, { forceRefresh: true });
    resp = await requestRange(rawUrl);
  }

  if (!resp.ok && resp.status !== 206) {
    resp.body?.cancel().catch(() => {});
    throw new Error(`Rawcontent fetch failed (${resp.status}) for ${repoRelPath}`);
  }

  return resp;
}

async function getRemoteFileSize(repoRelPath) {
  const resp = await fetchFromRawUrl(repoRelPath, 0, 0);
  const contentRange = resp.headers.get('content-range');
  resp.body?.cancel().catch(() => {});

  if (contentRange) {
    const match = /\/(\d+)$/.exec(contentRange.trim());
    if (match) return Number(match[1]);
  }

  const contentLength = resp.headers.get('content-length');
  if (contentLength) return Number(contentLength);

  throw new Error(`Unable to determine remote size for ${repoRelPath}`);
}

async function getLargeFilesManifest() {
  const now = Date.now();
  if (manifestCache.records && manifestCache.expiresAt > now) {
    return manifestCache.records;
  }

  if (manifestInFlight) {
    return manifestInFlight;
  }

  manifestInFlight = (async () => {
    try {
      const rawUrl = await resolveRawContentUrl('Large Files.json');
      const resp = await fetch(rawUrl, { method: 'GET', body: null, redirect: 'follow' });

      if (!resp.ok) {
        resp.body?.cancel().catch(() => {});
        return [];
      }

      const data = await resp.json();
      const records = Array.isArray(data) ? data : [];
      manifestCache = { expiresAt: Date.now() + MANIFEST_CACHE_TTL_MS, records };
      return records;
    } catch {
      return [];
    } finally {
      manifestInFlight = null;
    }
  })();

  return manifestInFlight;
}

function findLargeFileRecord(records, idQuery) {
  const normId = normalizeRelPath(idQuery);

  return records.find((rec) => {
    if (!rec || typeof rec.original_file !== 'string') return false;
    const origNorm = normalizeRelPath(rec.original_file);
    const origBase = path.basename(origNorm);
    const origExt = path.extname(origBase);
    const origStem = origExt ? origBase.slice(0, -origExt.length) : origBase;
    const origNoExt = origExt ? origNorm.slice(0, -origExt.length) : origNorm;

    return (
      origNorm === normId ||
      origNoExt === normId ||
      origBase === normId ||
      origStem === normId
    );
  });
}

/**
 * Resolves /__videos__/$id:
 * 1) Split video in Large Files.json (>99MB): maps virtual byte ranges across chunks & prefetches tokens.
 * 2) Direct path in repo (<99MB): fetches exact file path, verifies size <= MAX_SINGLE_FILE_BYTES.
 */
async function resolveVideoById(rawId) {
  const idQuery = normalizeRelPath(rawId);
  if (!idQuery || idQuery.includes('..')) {
    return null;
  }

  const records = await getLargeFilesManifest();
  const largeRec = findLargeFileRecord(records, idQuery);

  if (largeRec && Array.isArray(largeRec.parts) && largeRec.parts.length > 0) {
    const sortedParts = [...largeRec.parts]
      .filter((p) => p && typeof p.file === 'string' && Number(p.size_bytes) > 0)
      .sort((a, b) => Number(a.part || 0) - Number(b.part || 0));

    let cursor = 0;
    const chunks = sortedParts.map((part) => {
      const size = Number(part.size_bytes);
      const chunk = {
        repoPath: normalizeRelPath(part.file),
        startOffset: cursor,
        endOffset: cursor + size - 1,
        size,
      };
      cursor += size;
      return chunk;
    });

    prefetchAllPartTokens(chunks.map((c) => c.repoPath));

    const totalSize = Number(largeRec.original_size_bytes) || cursor;
    return {
      totalSize,
      mimeType: getMimeType(largeRec.original_file),
      chunks,
    };
  }

  const totalSize = await getRemoteFileSize(idQuery);
  if (!Number.isFinite(totalSize) || totalSize <= 0 || totalSize > MAX_SINGLE_FILE_BYTES) {
    return null;
  }

  return {
    totalSize,
    mimeType: getMimeType(idQuery),
    chunks: [
      {
        repoPath: idQuery,
        startOffset: 0,
        endOffset: totalSize - 1,
        size: totalSize,
      },
    ],
  };
}

function parseRangeHeader(rangeHeader, fileSize) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return { error: 'malformed' };

  const [, startStr, endStr] = match;
  if (startStr === '' && endStr === '') return { error: 'malformed' };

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

async function streamVideoRange(chunks, rangeStart, rangeEnd, res) {
  const overlapping = chunks.filter(
    (c) => c.endOffset >= rangeStart && c.startOffset <= rangeEnd
  );

  let aborted = false;
  res.on('close', () => {
    aborted = true;
  });

  try {
    for (const chunk of overlapping) {
      if (aborted) return;

      const localStart = Math.max(rangeStart, chunk.startOffset) - chunk.startOffset;
      const localEnd = Math.min(rangeEnd, chunk.endOffset) - chunk.startOffset;

      const upstream = await fetchFromRawUrl(chunk.repoPath, localStart, localEnd);
      if (!upstream.body) {
        throw new Error(`Empty response body for ${chunk.repoPath}`);
      }

      const nodeStream = Readable.fromWeb(upstream.body);
      await new Promise((resolve, reject) => {
        nodeStream.on('error', reject);
        res.on('error', reject);
        nodeStream.on('end', resolve);
        nodeStream.pipe(res, { end: false });
      });
    }

    if (!res.writableEnded) {
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (!res.writableEnded) {
      res.end(`Stream error: ${err.message}`);
    }
  }
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  if (!req.url) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  // Serve ./VideoPlayer.html on / or /VideoPlayer.html
  if (parsedUrl.pathname === '/' || parsedUrl.pathname === '/VideoPlayer.html') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    try {
      const stat = await fsp.stat(PLAYER_HTML_PATH);
      if (!stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('VideoPlayer.html not found');
        return;
      }

      res.writeHead(200, {
        'Content-Length': stat.size,
        'Content-Type': 'text/html; charset=utf-8',
      });

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      fs.createReadStream(PLAYER_HTML_PATH).pipe(res);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('VideoPlayer.html not found');
    }
    return;
  }

  // Optional runtime config endpoint for VideoPlayer.html
  if (parsedUrl.pathname === '/__config__') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          owner: runtimeConfig.owner,
          repo: runtimeConfig.repo,
          branch: runtimeConfig.branch,
          hasCookie: Boolean(runtimeConfig.cookie),
        })
      );
      return;
    }

    if (req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        if (typeof body.owner === 'string' && body.owner.trim()) runtimeConfig.owner = body.owner.trim();
        if (typeof body.repo === 'string' && body.repo.trim()) runtimeConfig.repo = body.repo.trim();
        if (typeof body.branch === 'string' && body.branch.trim()) runtimeConfig.branch = body.branch.trim();
        if (typeof body.cookie === 'string') runtimeConfig.cookie = body.cookie.trim();
        clearRuntimeCaches();

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
      return;
    }

    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const prefix = '/__videos__/';
  if (!parsedUrl.pathname.startsWith(prefix)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const rawId = parsedUrl.pathname.slice(prefix.length);

  let resolved;
  try {
    resolved = await resolveVideoById(rawId);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Video not found');
    return;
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

    await streamVideoRange(chunks, start, end, res);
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

  await streamVideoRange(chunks, 0, totalSize - 1, res);
});

server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}/__videos__/$id`);
  console.log(`Player UI available at http://localhost:${PORT}/VideoPlayer.html`);
});