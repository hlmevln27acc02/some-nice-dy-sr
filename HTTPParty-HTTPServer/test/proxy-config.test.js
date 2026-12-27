let test = require('tap').test
let path = require('path')
let fs = require('fs')
let request = require('request')
let httpServer = require('../lib/http-server')
let promisify = require('util').promisify

let requestAsync = promisify(request)
let fsReadFile = promisify(fs.readFile)

// Prevent errors from being swallowed
process.on('uncaughtException', console.error)

let root = path.join(__dirname, 'fixtures', 'root')
let httpsOpts = {
  key: path.join(__dirname, 'fixtures', 'https', 'agent2-key.pem'),
  cert: path.join(__dirname, 'fixtures', 'https', 'agent2-cert.pem')
}

let proxyConfigTest = {
  "/rewrite/**": {
    "target": "http://localhost:8082",
    "pathRewrite": {
      "^/rewrite": ""
    }
  }
}

// Tests are grouped into those which can run together. The groups are given
// their own port to run on and live inside a Promise. Tests are done when all
// Promise test groups complete.
test('proxy config', (t) => {
  new Promise((resolve) => {
    let server = httpServer.createServer({
      root,
      robots: true,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Credentials': 'true'
      },
      cors: true,
      corsHeaders: 'X-Test',
      ext: true,
      brotli: true,
      gzip: true
    })
    // TODO #723 we should use portfinder
    server.listen(8082, async () => {
      try {

        // Another server proxies 8083 to 8082
        let proxyServer = httpServer.createServer({
          root,
          //tls: true,
          //https: httpsOpts,
          proxyConfig: proxyConfigTest
        })

        await new Promise((resolve) => {
          proxyServer.listen(8083, async () => {
            try {
              // Serve files from proxy root
              await requestAsync('http://localhost:8083/file', { rejectUnauthorized: false }).then(async (res) => {
                t.ok(res)
                t.equal(res.statusCode, 200)

                // File content matches
                let fileData = await fsReadFile(path.join(root, 'file'), 'utf8')
                t.equal(res.body.trim(), fileData.trim(), 'none proxied file content matches')
              }).catch(err => t.fail(err.toString()))

              // Serve files from proxy with rewrite
              await requestAsync('http://localhost:8083/rewrite/file', { rejectUnauthorized: false }).then(async (res) => {
                t.ok(res)
                t.equal(res.statusCode, 200)

                // File content matches
                let fileData = await fsReadFile(path.join(root, 'file'), 'utf8')
                t.equal(res.body.trim(), fileData.trim(), 'proxied file content matches')
              }).catch(err => t.fail(err.toString()))
            } catch (err) {
              t.fail(err.toString())
            } finally {
              proxyServer.close()
              resolve()
            }
          })
        })

      } catch (err) {
        t.fail(err.toString())
      } finally {
        server.close()
        resolve()
      }
    })
  })
    .then(() => t.end())
    .catch(err => {
      t.fail(err.toString())
      t.end()
    })
})
