'use strict';

let tap = require('tap');
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');
let path = require('path');
let portfinder = require('portfinder');

let test = tap.test;

let root = `${__dirname}/public`;
let baseDir = 'base';

if (process.platform === 'win32') {
  tap.plan(0, 'Windows is allergic to < in path names');
  return;
}

let fs = require('fs');

test('create test directory', (t) => {
  fs.mkdirSync(`${root}/<dir>`, '0755');
  t.end();
});

test('directory listing with pathname including HTML characters', (t) => {
  let server = http.createServer(
    ecstatic({
      root,
      baseDir,
      showDir: true,
      autoIndex: false,
    })
  );

  server.listen(0, () => {
    let port = server.address().port;
    let uri = `http://localhost:${port}${path.join('/', baseDir, '/%3Cdir%3E')}`;
      request.get({
        uri,
      }, (err, res, body) => {
        t.notMatch(body, /<dir>/, 'We didn\'t find the unencoded pathname');
        t.match(body, /&#x3C;dir&#x3E;/, 'We found the encoded pathname');
        server.close();
        t.end();
      });
    });
});

test('NULL byte in request path does not crash server', (t) => {
  let server = http.createServer(
    ecstatic({
      root,
      baseDir,
    })
  );

  try {
    server.listen(0, () => {
      let port = server.address().port;
      let uri = `http://localhost:${port}${path.join('/', baseDir, '/%00')}`;
      request.get({uri}, (err, res, body) => {
        t.pass('server did not crash')
        server.close();
        t.end();
      });
    });
  } catch (err) {
    t.fail(err.toString());
  }
});

test('remove test directory', (t) => {
  fs.rmdirSync(`${root}/<dir>`);
  t.end();
});
