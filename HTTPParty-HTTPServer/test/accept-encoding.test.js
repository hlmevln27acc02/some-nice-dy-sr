'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');

let root = `${__dirname}/public`;

test('properly handles whitespace in accept-encoding', (t) => {
  t.plan(3);

  let server = http.createServer(ecstatic({
    root,
    autoIndex: true,
    gzip: true
  }));

  server.listen(() => {
    let port = server.address().port;
    let options = {
      uri: `http://localhost:${port}/gzip`,
      headers: {
        'accept-encoding': ' gzip, deflate'
      }
    };

    request.get(options, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.equal(res.headers['content-encoding'], 'gzip');
    });
  });
  t.once('end', () => {
    server.close();
  });
});

test('properly handles single accept-encoding entry', (t) => {
  t.plan(3);

  let server = http.createServer(ecstatic({
    root,
    autoIndex: true,
    gzip: true
  }));

  server.listen(() => {
    let port = server.address().port;
    let options = {
      uri: `http://localhost:${port}/gzip`,
      headers: {
        'accept-encoding': 'gzip'
      }
    };

    request.get(options, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.equal(res.headers['content-encoding'], 'gzip');
    });
  });
  t.once('end', () => {
    server.close();
  });
});
