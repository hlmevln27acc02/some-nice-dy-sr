'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');

test('can connect from all localhost addresses', t => {
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });
  server.listen(0, () => {
    let port = server.address().port;
    let addresses = [
      'localhost',
      '127.0.0.1',
      '::1',
    ];

    t.plan(addresses.length * 2);

    for (let address of addresses) {
      request.get(`http://[${address}]:${port}/index.html`, (err, res, body) => {
        t.error(err);
        t.equal(res.statusCode, 200);
      });
    }
  });
});
