'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');

test('should not add trailing slash when showDir and autoIndex are off', (t) => {
  t.plan(3);
  let server = http.createServer(
    ecstatic({
      root: `${__dirname}/public`,
      autoIndex: false,
      showDir: false,
    })
  );
  t.on('end', () => { server.close(); });
  server.listen(0, () => {
    let port = server.address().port;
    request.get(`http://localhost:${port}/subdir`, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 404);
      t.equal(res.body, 'File not found. :(');
    });
  });
});
