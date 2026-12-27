let request = require('request');

module.exports = (t, server, path, check) => {
  server.listen(() => {
    let port = server.address().port;
    let uri = `http://localhost:${port}/${path}`;

    request.get({ uri }, (err, res) => {
      t.error(err);
      t.equal(res.statusCode, 200);
      check(t, res.headers);
    });
  });
  t.once('end', () => {
    server.close();
  });
}
