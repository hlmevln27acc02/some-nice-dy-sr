'use strict';

let test = require('tap').test;
let http = require('http');
let request = require('request');
let ecstatic = require('../lib/core');

test('custom contentType via .types file', (t) => {
  let server = null;
  try {
    server = http.createServer(ecstatic({
      root: `${__dirname}/public/`,
      mimetypes: `${__dirname}/fixtures/custom_mime_type.types`,
    }));
  } catch (e) {
    t.fail(e.message);
    t.end();
  }

  t.plan(3);

  server.listen(0, () => {
    let port = server.address().port;
    request.get(`http://localhost:${port}/custom_mime_type.opml`, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200, 'custom_mime_type.opml should be found');
      t.equal(res.headers['content-type'], 'application/secret');
      server.close(() => { t.end(); });
    });
  });
});
