'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let request = require('request');
let path = require('path');

let root = `${__dirname}/public`;
let baseDir = 'base';

test('directory listing when directory name contains spaces', (t) => {
  require('portfinder').getPort((err, port) => {
    let uri = `http://localhost:${port}${path.join('/', baseDir, 'subdir_with%20space')}`;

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
        t.ok(/href="\.\/index.html"/.test(body), 'We found the right href');
        server.close();
        t.end();
      });
    });
  });
});
