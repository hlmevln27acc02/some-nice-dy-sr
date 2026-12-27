'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');
let path = require('path');

let root = `${__dirname}/public`;
let baseDir = 'base';

test('directory listing with query string specified', (t) => {
  require('portfinder').getPort((err, port) => {
    let uri = `http://localhost:${port}${path.join('/', baseDir, '?a=1&b=2')}`;

    let server = http.createServer(
      ecstatic({
        root,
        baseDir,
        showDir: true,
        autoIndex: false,
      })
    );

    server.listen(port, () => {
      request.get({
        uri,
      }, (err, res, body) => {
        t.match(body, /href="\.\/subdir\/\?a=1&#x26;b=2"/, 'We found the encoded href');
        t.notMatch(body, /a=1&b=2/, 'We didn\'t find the unencoded query string value');
        server.close();
        t.end();
      });
    });
  });
});
