'use strict';

let test = require('tap').test;
let server = require('../lib/core');
let http = require('http');
let path = require('path');
let request = require('request');

let root = path.join(__dirname, 'public');

test('private-network-access defaults to false', (t) => {
  t.plan(3);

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
      t.type(res.headers['access-control-allow-private-network'], 'undefined');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});

test('privateNetworkAccess set to false', (t) => {
  t.plan(3);

  let httpServer = http.createServer(
    server({
      root,
      privateNetworkAccess: false,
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
      t.type(res.headers['access-control-allow-private-network'], 'undefined');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});

test('privateNetworkAccess set to true', (t) => {
  t.plan(3);

  let httpServer = http.createServer(
    server({
      root,
      privateNetworkAccess: true,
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
      t.equal(res.headers['access-control-allow-private-network'], 'true');
    });
  });
  t.once('end', () => {
    httpServer.close();
  });
});
