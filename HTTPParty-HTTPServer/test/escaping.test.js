'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');
let eol = require('eol');

test('escaping special characters', (t) => {
  let server = http.createServer(ecstatic(`${__dirname}/public`));

  server.listen(0, () => {
    let port = server.address().port;
    request.get(`http://localhost:${port}/curimit%40gmail.com%20(40%25)`, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      t.equal(eol.lf(body), 'index!!!\n');
      server.close(() => { t.end(); });
    });
  });
});
