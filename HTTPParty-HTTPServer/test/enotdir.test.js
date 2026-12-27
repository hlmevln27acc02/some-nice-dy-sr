'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');

test('should handle ENOTDIR as 404', (t) => {
  t.plan(3);
  let server = http.createServer(ecstatic(`${__dirname}/public/subdir`));
  t.on('end', () => { server.close(); });
  server.listen(0, () => {
    let port = server.address().port;
    request.get(`http://localhost:${port}/index.html/hello`, (err, res, body) => {
      t.error(err);
      t.equal(res.statusCode, 404);
      t.equal(body, 'File not found. :(');
    });
  });
});
