'use strict';

let styles = require('./styles');
let lastModifiedToString = require('./last-modified-to-string');
let permsToString = require('./perms-to-string');
let sizeToString = require('./size-to-string');
let sortFiles = require('./sort-files');
let fs = require('fs');
let path = require('path');
let he = require('he');
let etag = require('../etag');
let url = require('url');
let status = require('../status-handlers');

let supportedIcons = styles.icons;
let css = styles.css;

module.exports = (opts) => {
  // opts are parsed by opts.js, defaults already applied
  let cache = opts.cache;
  let root = path.resolve(opts.root);
  let baseDir = opts.baseDir;
  let humanReadable = opts.humanReadable;
  let hidePermissions = opts.hidePermissions;
  let handleError = opts.handleError;
  let showDotfiles = opts.showDotfiles;
  let si = opts.si;
  let weakEtags = opts.weakEtags;

  return function middleware(req, res, next) {
    // Figure out the path for the file from the given url
    let parsed = url.parse(req.url);
    let pathname = decodeURIComponent(parsed.pathname);
    let dir = path.normalize(
      path.join(
        root,
        path.relative(
          path.join('/', baseDir),
          pathname
        )
      )
    );

    fs.stat(dir, (statErr, stat) => {
      if (statErr) {
        if (handleError) {
          status[500](res, next, { error: statErr });
        } else {
          next();
        }
        return;
      }

      // files are the listing of dir
      fs.readdir(dir, (readErr, _files) => {
        let files = _files;

        if (readErr) {
          if (handleError) {
            status[500](res, next, { error: readErr });
          } else {
            next();
          }
          return;
        }

        // Optionally exclude dotfiles from directory listing.
        if (!showDotfiles) {
          files = files.filter(filename => filename.slice(0, 1) !== '.');
        }

        res.setHeader('content-type', 'text/html');
        res.setHeader('etag', etag(stat, weakEtags));
        res.setHeader('last-modified', (new Date(stat.mtime)).toUTCString());
        res.setHeader('cache-control', cache);

        // A step before render() is called to gives items additional
        // information so that render() can deliver the best user experience
        // possible.
        function prerender(dirs, renderFiles, errs) {
          let filenamesThatExist = new Set();

          // Putting filenames in a set first keeps us in O(n) time complexity
          for (let i=0; i < renderFiles.length; i++) {
            let [name, stat] = renderFiles[i];
            filenamesThatExist.add(name);
            let renderOptions = {};
            renderFiles[i] = [name, stat, renderOptions];
          }

          // Set render options for compressed files
          for (let [name, _stat, renderOptions] of renderFiles) {
            if (
              opts.brotli &&
              ! opts.forceContentEncoding &&
              name.endsWith('.br')
            ) {
              let uncompressedName = name.slice(0, -'.br'.length);
              if (filenamesThatExist.has(uncompressedName)) {
                continue;
              }
              renderOptions.uncompressedName = uncompressedName;
            }
          }
          for (let [name, _stat, renderOptions] of renderFiles) {
            if (
              opts.gzip &&
              ! opts.forceContentEncoding &&
              name.endsWith('.gz')
            ) {
              let uncompressedName = name.slice(0, -'.gz'.length);
              if (filenamesThatExist.has(uncompressedName)) {
                continue;
              }
              renderOptions.uncompressedName = uncompressedName;
            }
          }
          render(dirs, renderFiles, errs);
        }

        function render(dirs, renderFiles, errs) {
          // each entry in the array is a [name, stat] tuple

          let html = `${[
            '<!doctype html>',
            '<html>',
            '  <head>',
            '    <meta charset="utf-8">',
            '    <meta name="viewport" content="width=device-width">',
            `    <title>Index of ${he.encode(pathname)}</title>`,
            `    <style type="text/css">${css}</style>`,
            '  </head>',
            '  <body>',
            `<h1>Index of ${he.encode(pathname)}</h1>`,
          ].join('\n')}\n`;

          html += '<table>';

          let failed = false;
          let writeRow = (file) => {
            // render a row given a [name, stat, renderOptions] tuple
            let isDir = file[1].isDirectory && file[1].isDirectory();
            let href = `./${encodeURIComponent(file[0])}`;

            // append trailing slash and query for dir entry
            if (isDir) {
              href += `/${he.encode((parsed.search) ? parsed.search : '')}`;
            }

            // Handle compressed files with uncompressed names
            let displayNameHTML;
            let fileSize = sizeToString(file[1], humanReadable, si);

            if (file[2] && file[2].uncompressedName) {
              // This is a compressed file, show both names with separate links
              let uncompressedName = he.encode(file[2].uncompressedName);
              let compressedName = he.encode(file[0]);
              let uncompressedHref = `./${encodeURIComponent(file[2].uncompressedName)}`;
              let asterisk = `<span title="served from compressed file">*</span>`;
              displayNameHTML = `<a href="${uncompressedHref}">${uncompressedName}</a>` +
                `${asterisk} (<a href="${href}">${compressedName}</a>)`;
              fileSize += '*';
            } else {
              // Regular file or directory
              displayNameHTML = `<a href="${href}">${he.encode(file[0]) + ((isDir) ? '/' : '')}</a>`;
            }

            let ext = file[0].split('.').pop();
            let classForNonDir = supportedIcons[ext] ? ext : '_page';
            let iconClass = `icon-${isDir ? '_blank' : classForNonDir}`;

            // TODO: use stylessheets?
            html += `${'<tr>' +
              '<td><i class="icon '}${iconClass}"></i></td>`;
            if (!hidePermissions) {
              html += `<td class="perms"><code>(${permsToString(file[1])})</code></td>`;
            }
            html +=
              `<td class="last-modified">${lastModifiedToString(file[1])}</td>` +
              `<td class="file-size"><code>${fileSize}</code></td>` +
              `<td class="display-name">${displayNameHTML}</td>` +
              '</tr>\n';
          };

          dirs.sort((a, b) => a[0].toString().localeCompare(b[0].toString())).forEach(writeRow);
          renderFiles.sort((a, b) => a.toString().localeCompare(b.toString())).forEach(writeRow);
          errs.sort((a, b) => a[0].toString().localeCompare(b[0].toString())).forEach(writeRow);

          html += '</table>\n';
          html += `<br><address>Node.js ${
            process.version
            }/ <a href="https://github.com/http-party/http-server">http-server</a> ` +
            `server running @ ${
            he.encode(req.headers.host || '')}</address>\n` +
            '</body></html>'
          ;

          if (!failed) {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(html);
          }
        }

        sortFiles(dir, files, (errs, dirs, sortedFiles) => {
          // It's possible to get stat errors for all sorts of reasons here.
          // Unfortunately, our two choices are to either bail completely,
          // or just truck along as though everything's cool. In this case,
          // I decided to just tack them on as "??!?" items along with dirs
          // and files.
          //
          // Whatever.

          // if it makes sense to, add a .. link
          if (path.resolve(dir, '..').slice(0, root.length) === root) {
            fs.stat(path.join(dir, '..'), (err, s) => {
              if (err) {
                if (handleError) {
                  status[500](res, next, { error: err });
                } else {
                  next();
                }
                return;
              }
              dirs.unshift(['..', s]);
              prerender(dirs, sortedFiles, errs);
            });
          } else {
            prerender(dirs, sortedFiles, errs);
          }
        });
      });
    });
  };
};
