'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');
let eol = require('eol');
let fs = require('fs');
let path = require('path');

test('range', (t) => {
  t.plan(4);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });

  server.listen(0, () => {
    let port = server.address().port;
    let opts = {
      uri: `http://localhost:${port}/e.html`,
      headers: { range: '3-5' },
    };
    request.get(opts, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 206, 'partial content status code');
      t.equal(body, 'e!!');
      t.equal(parseInt(res.headers['content-length'], 10), body.length);
    });
  });
});

test('range past the end', (t) => {
  t.plan(4);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });

  server.listen(0, () => {
    let port = server.address().port;
    let opts = {
      uri: `http://localhost:${port}/e.html`,
      headers: { range: '3-500' },
    };
    request.get(opts, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 206, 'partial content status code');
      t.equal(eol.lf(body), 'e!!</b>\n');
      t.equal(parseInt(res.headers['content-length'], 10), body.length);
    });
  });
});

test('range starts beyond the end', (t) => {
  t.plan(4);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });

  let filePath = path.join(__dirname, 'public/subdir/e.html');
  let fileSize = fs.statSync(filePath).size;

  server.listen(0, () => {
    let port = server.address().port;
    let opts = {
      uri: `http://localhost:${port}/e.html`,
      headers: { range: '500-' },
    };
    request.get(opts, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 416, 'range error status code');
      t.equal(res.headers['content-range'], `bytes */${fileSize}`);
      t.equal(body, 'Requested range not satisfiable');
    });
  });
});

test('NaN range', (t) => {
  t.plan(4);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });

  let filePath = path.join(__dirname, 'public/subdir/e.html');
  let fileSize = fs.statSync(filePath).size;

  server.listen(0, () => {
    let port = server.address().port;
    let opts = {
      uri: `http://localhost:${port}/e.html`,
      headers: { range: 'abc-def' },
    };
    request.get(opts, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 416, 'range error status code');
      t.equal(res.headers['content-range'], `bytes */${fileSize}`);
      t.equal(body, 'Requested range not satisfiable');
    });
  });
});

test('flipped range', (t) => {
  t.plan(4);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });

  let filePath = path.join(__dirname, 'public/subdir/e.html');
  let fileSize = fs.statSync(filePath).size;

  server.listen(0, () => {
    let port = server.address().port;
    let opts = {
      uri: `http://localhost:${port}/e.html`,
      headers: { range: '333-222' },
    };
    request.get(opts, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 416, 'range error status code');
      t.equal(res.headers['content-range'], `bytes */${fileSize}`);
      t.equal(body, 'Requested range not satisfiable');
    });
  });
});

test('partial range', (t) => {
  // 1 test is platform depedent "res.headers['content-range']"
  t.plan(5);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });

  server.listen(0, () => {
    let port = server.address().port;
    let opts = {
      uri: `http://localhost:${port}/e.html`,
      headers: { range: '3-' },
    };
    request.get(opts, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 206, 'partial content status code');
      t.equal(eol.lf(body), 'e!!</b>\n');
      t.equal(parseInt(res.headers['content-length'], 10), body.length);
      if (eol.lf(body) != body) { // on Windows, depending on Git settings
        t.equal(res.headers['content-range'], 'bytes 3-11/12');
      } else {
        t.equal(res.headers['content-range'], 'bytes 3-10/11');
      }
    });
  });
});

test('include last-modified, etag and cache-control headers', (t) => {
  t.plan(4);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });

  server.listen(0, () => {
    let port = server.address().port;
    let opts = {
      uri: `http://localhost:${port}/e.html`,
      headers: { range: '3-5' },
    };
    request.get(opts, (err, res) => {
      t.error(err);
      t.ok(res.headers['cache-control']);
      t.ok(res.headers['last-modified']);
      t.ok(res.headers.etag);
    });
  });
});
