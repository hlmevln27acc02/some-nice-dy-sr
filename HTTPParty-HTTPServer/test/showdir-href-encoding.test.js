'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');
let path = require('path');

let root = `${__dirname}/public`;
let baseDir = 'base';

test('url encoding in href', (t) => {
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
    let uri = `http://localhost:${port}${path.join('/', baseDir, 'show-dir%24%24href_encoding%24%24')}`;
    request.get({
      uri,
    }, (err, res, body) => {
      t.match(body, /href="\.\/aname%2Baplus.txt"/, 'We found the right href');
      server.close();
      t.end();
    });
  });
});
