'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');

test('malformed uri', (t) => {
  let server = http.createServer(ecstatic(__dirname));

  t.plan(2);

  server.listen(0, () => {
    request.get(`http://localhost:${server.address().port}/%`, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 400);
      server.close(() => { t.end(); });
    });
  });
});

