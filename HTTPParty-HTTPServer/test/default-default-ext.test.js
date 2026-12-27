'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');
let eol = require('eol');

test('default defaultExt', (t) => {
  t.plan(3);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));

  server.listen(0, () => {
    let port = server.address().port;
    request.get(`http://localhost:${port}`, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.equal(eol.lf(body), 'index!!!\n');
      server.close(() => { t.end(); });
    });
  });
});
