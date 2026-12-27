'use strict';

let test = require('tap').test;
let server = require('../lib/core');
let http = require('http');
let path = require('path');
let request = require('request');

let root = path.join(__dirname, 'public');

test('cors defaults to false', (t) => {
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
      t.type(res.headers['access-control-allow-origin'], 'undefined');
      t.type(res.headers['access-control-allow-headers'], 'undefined');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});

test('cors set to false', (t) => {
  t.plan(4);

  let httpServer = http.createServer(
    server({
      root,
      cors: false,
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
      t.type(res.headers['access-control-allow-origin'], 'undefined');
      t.type(res.headers['access-control-allow-headers'], 'undefined');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});

test('cors set to true', (t) => {
  t.plan(4);

  let httpServer = http.createServer(
    server({
      root,
      cors: true,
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
      t.equal(res.headers['access-control-allow-origin'], '*');
      t.equal(res.headers['access-control-allow-headers'], 'Authorization, Content-Type, If-Match, If-Modified-Since, If-None-Match, If-Unmodified-Since');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});

test('CORS set to true', (t) => {
  t.plan(4);

  let httpServer = http.createServer(
    server({
      root,
      CORS: true,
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
      t.equal(res.headers['access-control-allow-origin'], '*');
      t.equal(res.headers['access-control-allow-headers'], 'Authorization, Content-Type, If-Match, If-Modified-Since, If-None-Match, If-Unmodified-Since');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});
