'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let path = require('path');
let request = require('request');

test('if-modified-since illegal access date', (t) => {
  let dir = path.join(__dirname, 'public');
  let server = http.createServer(ecstatic(dir));

  t.plan(2);

  server.listen(0, () => {
    let opts = {
      url: `http://localhost:${server.address().port}/a.txt`,
      headers: { 'if-modified-since': '275760-09-24' },
    };
    request.get(opts, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      server.close(() => { t.end(); });
    });
  });
});
