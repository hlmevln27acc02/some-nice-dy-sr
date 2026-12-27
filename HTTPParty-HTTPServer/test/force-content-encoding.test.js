'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');

let root = `${__dirname}/public`;

test('--force-content-encoding flag: .br files served without Content-Encoding header when flag not set', (t) => {
  t.plan(3);

  let server = http.createServer(ecstatic({
    root,
    brotli: true,
    autoIndex: true,
    forceContentEncoding: false
  }));

  server.listen(() => {
    let port = server.address().port;
    let options = {
      uri: `http://localhost:${port}/brotli/index.html.br`,
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    };

    request.get(options, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.notOk(res.headers['content-encoding'], 'should not have content-encoding header when flag not set');
    });
  });

  t.once('end', () => {
    server.close();
  });
});

test('--force-content-encoding flag: .br files served with Content-Encoding header when flag is set', (t) => {
  t.plan(3);

  let server = http.createServer(ecstatic({
    root,
    brotli: true,
    autoIndex: true,
    forceContentEncoding: true
  }));

  server.listen(() => {
    let port = server.address().port;
    let options = {
      uri: `http://localhost:${port}/brotli/index.html.br`,
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    };

    request.get(options, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.equal(res.headers['content-encoding'], 'br', 'should have content-encoding: br header when flag is set');
    });
  });

  t.once('end', () => {
    server.close();
  });
});

test('--force-content-encoding flag: regular files served with Content-Encoding header when flag is set', (t) => {
  t.plan(3);

  let server = http.createServer(ecstatic({
    root,
    brotli: true,
    autoIndex: true,
    forceContentEncoding: true
  }));

  server.listen(() => {
    let port = server.address().port;
    let options = {
      uri: `http://localhost:${port}/brotli/index.html`,
      headers: {
        'accept-encoding': 'gzip, deflate, br'
      }
    };

    request.get(options, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.ok(res.headers['content-encoding'], 'regular files should have content-encoding header');
    });
  });

  t.once('end', () => {
    server.close();
  });
});
