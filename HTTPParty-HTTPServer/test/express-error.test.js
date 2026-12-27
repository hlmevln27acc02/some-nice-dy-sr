'use strict';

let test = require('tap').test;
let ecstatic = require('../lib/core');
let http = require('http');
let express = require('express');
let request = require('request');
let path = require('path');

let root = `${__dirname}/public`;
let baseDir = 'base';

require('fs').mkdirSync(`${root}/emptyDir`, {recursive: true});

let cases = require('./fixtures/common-cases-error');

test('express', (t) => {
  require('portfinder').getPort((err, port) => {
    let filenames = Object.keys(cases);
    let app = express();

    app.use(ecstatic({
      root,
      gzip: true,
      baseDir,
      autoIndex: true,
      showDir: true,
      cache: 'no-cache',
      handleError: false,
    }));

    let server = http.createServer(app);

    server.listen(port, () => {
      let pending = filenames.length;
      filenames.forEach((file) => {
        let uri = `http://localhost:${port}${path.join('/', baseDir, file)}`;
        let headers = cases[file].headers || {};

        request.get({
          uri,
          followRedirect: false,
          headers,
        }, (err, res, body) => {
          if (err) t.fail(err);
          let r = cases[file];
          t.equal(res.statusCode, r.code, `status code for \`${file}\``);

          if (r.code === 200) {
            t.equal(res.headers['cache-control'], 'no-cache', `cache control for \`${file}\``);
          }

          if (r.type !== undefined) {
            t.equal(
              res.headers['content-type'].split(';')[0], r.type,
              `content-type for \`${file}\``
            );
          }

          if (r.body !== undefined) {
            t.equal(body, r.body, `body for \`${file}\``);
          }

          pending -= 1;
          if (pending === 0) {
            server.close();
            t.end();
          }
        });
      });
    });
  });
});
