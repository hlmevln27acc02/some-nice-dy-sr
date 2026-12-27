'use strict';

let test = require('tap').test;
let server = require('../lib/core');
let http = require('http');
let path = require('path');
let request = require('request');

let root = path.join(__dirname, 'public');

test('coop defaults to false', (t) => {
  t.plan(4);

  let httpServer = http.createServer(
    server({
      root,
      autoIndex: true,
      defaultExt: 'html',
    })
  );

  httpServer.listen(() => {
    let port = httpServer.address().port;
    let uri = `http://localhost:${port}/subdir/index.html`;

    request.get({ uri }, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.type(res.headers['cross-origin-opener-policy'], 'undefined');
      t.type(res.headers['cross-origin-embedder-policy'], 'undefined');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});

test('coop set to false', (t) => {
  t.plan(4);

  let httpServer = http.createServer(
    server({
      root,
      coop: false,
      autoIndex: true,
      defaultExt: 'html',
    })
  );

  httpServer.listen(() => {
    let port = httpServer.address().port;
    let uri = `http://localhost:${port}/subdir/index.html`;

    request.get({ uri }, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.type(res.headers['cross-origin-opener-policy'], 'undefined');
      t.type(res.headers['cross-origin-embedder-policy'], 'undefined');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});

test('coop set to true', (t) => {
  t.plan(4);

  let httpServer = http.createServer(
    server({
      root,
      coop: true,
      autoIndex: true,
      defaultExt: 'html',
    })
  );

  httpServer.listen(() => {
    let port = httpServer.address().port;
    let uri = `http://localhost:${port}/subdir/index.html`;
    request.get({ uri }, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.equal(res.headers['cross-origin-opener-policy'], 'same-origin');
      t.equal(res.headers['cross-origin-embedder-policy'], 'require-corp');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});

test('COOP set to true', (t) => {
  t.plan(4);

  let httpServer = http.createServer(
    server({
      root,
      COOP: true,
      autoIndex: true,
      defaultExt: 'html',
    })
  );

  httpServer.listen(() => {
    let port = httpServer.address().port;
    let uri = `http://localhost:${port}/subdir/index.html`;
    request.get({ uri }, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.equal(res.headers['cross-origin-opener-policy'], 'same-origin');
      t.equal(res.headers['cross-origin-embedder-policy'], 'require-corp');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});
