(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./themes.js'));
  } else {
    root.WeChatMarkdown = factory(root.WeChatThemes);
  }
}(typeof self !== 'undefined' ? self : this, function (WeChatThemes) {
  'use strict';

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(raw) {
    var url = String(raw || '').trim();
    if (!url) return '';
    var lowered = url.toLowerCase().replace(/[\s\u0000-\u001f]+/g, '');
    if (lowered.indexOf('javascript:') === 0 || lowered.indexOf('vbscript:') === 0 || lowered.indexOf('data:') === 0) {
      return '';
    }
    if (/^(https?:\/\/|mailto:|#|\/|\.\.?\/)/i.test(url)) {
      return url;
    }
    return '';
  }

  function isExternalHttpUrl(url) {
    return /^https?:\/\//i.test(url);
  }

  function stripMarkdownSyntax(text) {
    return String(text || '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\\([\\`*_{}\[\]()#+\-.!~|])/g, '$1')
      .replace(/[*_~]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function findMatchingBracket(str, openIdx) {
    var depth = 0;
    for (var i = openIdx; i < str.length; i++) {
      var ch = str.charAt(i);
      if (ch === '\\' && i + 1 < str.length) {
        i++;
        continue;
      }
      if (ch === '`') {
        var closeTick = str.indexOf('`', i + 1);
        if (closeTick !== -1) {
          i = closeTick;
          continue;
        }
      }
      if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function parseParenDestination(str, openIdx) {
    if (str.charAt(openIdx) !== '(') return null;
    var depth = 0;
    var endIdx = -1;
    for (var i = openIdx; i < str.length; i++) {
      var ch = str.charAt(i);
      if (ch === '\\' && i + 1 < str.length) {
        i++;
        continue;
      }
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx === -1) return null;
    var rawInside = str.slice(openIdx + 1, endIdx).trim();
    if (!rawInside) return null;
    var title = '';
    var url = rawInside;
    var titleMatch = /^(\S+)\s+"([^"]*)"$/.exec(rawInside);
    if (titleMatch) {
      url = titleMatch[1];
      title = titleMatch[2];
    } else if (/\s/.test(rawInside)) {
      url = rawInside.split(/\s+/)[0];
    }
    return { url: url, title: title, endIdx: endIdx };
  }

  function parseImageAt(str, startIdx) {
    if (str.charAt(startIdx) !== '!' || str.charAt(startIdx + 1) !== '[') return null;
    var closeBr = findMatchingBracket(str, startIdx + 1);
    if (closeBr === -1 || str.charAt(closeBr + 1) !== '(') return null;
    var dest = parseParenDestination(str, closeBr + 1);
    if (!dest) return null;
    return {
      alt: str.slice(startIdx + 2, closeBr),
      url: dest.url,
      title: dest.title,
      endIdx: dest.endIdx
    };
  }

  function parseLinkAt(str, startIdx) {
    if (str.charAt(startIdx) !== '[') return null;
    var closeBr = findMatchingBracket(str, startIdx);
    if (closeBr === -1 || str.charAt(closeBr + 1) !== '(') return null;
    var dest = parseParenDestination(str, closeBr + 1);
    if (!dest) return null;
    return {
      label: str.slice(startIdx + 1, closeBr),
      url: dest.url,
      title: dest.title,
      endIdx: dest.endIdx
    };
  }

  function splitTableRow(line) {
    var s = line.trim();
    if (s.charAt(0) === '|') s = s.slice(1);
    if (s.charAt(s.length - 1) === '|') s = s.slice(0, -1);
    var cells = [];
    var cur = '';
    for (var i = 0; i < s.length; i++) {
      if (s.charAt(i) === '\\' && s.charAt(i + 1) === '|') {
        cur += '|';
        i++;
      } else if (s.charAt(i) === '|') {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += s.charAt(i);
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function parseAlignRow(line) {
    if (line.indexOf('|') === -1 && line.indexOf('-') === -1) return null;
    var cells = splitTableRow(line);
    if (cells.length === 0) return null;
    var aligns = [];
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i].trim();
      if (!/^:?-+:?$/.test(c)) return null;
      if (c.charAt(0) === ':' && c.charAt(c.length - 1) === ':') aligns.push('center');
      else if (c.charAt(c.length - 1) === ':') aligns.push('right');
      else aligns.push('left');
    }
    return aligns;
  }

  function isHrLine(line) {
    return /^ {0,3}(?:(\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/.test(line);
  }

  function isFenceOpen(line) {
    var m = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!m) return null;
    return { marker: m[1].charAt(0), len: m[1].length, lang: m[2].trim() };
  }

  function isHeading(line) {
    var m = /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) return null;
    return { level: m[1].length, text: m[2].trim() };
  }

  function isBlockquote(line) {
    return /^ {0,3}>\s?/.test(line);
  }

  function isListLine(line) {
    var ul = /^(\s*)([-*+])\s+(.+)$/.exec(line);
    if (ul) return { type: 'ul', indent: ul[1].length, text: ul[3], task: null };
    var ol = /^(\s*)(\d+)\.\s+(.+)$/.exec(line);
    if (ol) return { type: 'ol', indent: ol[1].length, text: ol[3], task: null };
    return null;
  }

  function extractTaskMarker(item) {
    if (item.type !== 'ul') return item;
    var m = /^\[([ xX])\]\s+([\s\S]*)$/.exec(item.text);
    if (!m) return item;
    return {
      type: item.type,
      indent: item.indent,
      text: m[2],
      task: m[1].toLowerCase() === 'x' ? 'checked' : 'unchecked'
    };
  }

  function isStandaloneImage(line) {
    var trimmed = line.trim();
    var img = parseImageAt(trimmed, 0);
    if (!img || img.endIdx !== trimmed.length - 1) return null;
    return { alt: img.alt, url: img.url, title: img.title };
  }

  function addFootnote(ctx, title, url) {
    var idx = ctx.refIndexByUrl[url];
    if (!idx) {
      idx = ctx.refs.length + 1;
      ctx.refIndexByUrl[url] = idx;
      ctx.refs.push({ index: idx, title: title || url, url: url });
    }
    ctx.linkCount++;
    return idx;
  }

  function renderInlineFormattingOnly(escaped, styles) {
    var out = escaped;
    out = out.replace(/(\*\*\*|___)(?=\S)([\s\S]+?)(?<=\S)\1/g, '<strong style="' + styles.strong + '"><em style="' + styles.em + '">$2</em></strong>');
    out = out.replace(/(\*\*|__)(?=\S)([\s\S]+?)(?<=\S)\1/g, '<strong style="' + styles.strong + '">$2</strong>');
    out = out.replace(/~~(?=\S)([\s\S]+?)(?<=\S)~~/g, '<del style="' + styles.del + '">$1</del>');
    out = out.replace(/\*([^*\n]+)\*/g, '<em style="' + styles.em + '">$1</em>');
    out = out.replace(/(^|[^\w])_([^_\n]+)_(?=[^\w]|$)/g, '$1<em style="' + styles.em + '">$2</em>');
    return out;
  }

  function renderInline(raw, ctx) {
    var styles = ctx.styles;
    var tokens = [];
    function stash(html) {
      var key = '\u0000T' + tokens.length + '\u0000';
      tokens.push(html);
      return key;
    }

    var text = String(raw || '');
    var out = '';
    var i = 0;

    while (i < text.length) {
      var ch = text.charAt(i);

      // 1. Backslash escape for ASCII punctuation
      if (ch === '\\' && i + 1 < text.length && /[\\`*_{}\[\]()#+\-.!~|]/.test(text.charAt(i + 1))) {
        out += stash(escapeHtml(text.charAt(i + 1)));
        i += 2;
        continue;
      }

      // 2. Inline code span
      if (ch === '`') {
        var tickEnd = text.indexOf('`', i + 1);
        if (tickEnd !== -1 && text.slice(i + 1, tickEnd).indexOf('\n') === -1) {
          out += stash('<code style="' + styles.codeInline + '">' + escapeHtml(text.slice(i + 1, tickEnd)) + '</code>');
          i = tickEnd + 1;
          continue;
        }
      }

      // 3. Plain image ![alt](url)
      if (ch === '!' && text.charAt(i + 1) === '[') {
        var img = parseImageAt(text, i);
        if (img) {
          var safeImg = sanitizeUrl(img.url);
          if (safeImg) {
            out += stash('<img src="' + escapeHtml(safeImg) + '" alt="' + escapeHtml(img.alt) + '" style="' + styles.img + '" />');
          } else {
            out += escapeHtml(img.alt);
          }
          i = img.endIdx + 1;
          continue;
        }
      }

      // 4. Link [label](url) or linked image [![alt](imgUrl)](linkUrl)
      if (ch === '[') {
        var link = parseLinkAt(text, i);
        if (link) {
          var safeLink = sanitizeUrl(link.url);
          var trimmedLabel = link.label.trim();
          var nestedImg = parseImageAt(trimmedLabel, 0);
          var isLinkedImage = nestedImg && nestedImg.endIdx === trimmedLabel.length - 1;

          if (isLinkedImage) {
            var safeNestedImg = sanitizeUrl(nestedImg.url);
            var imgHtml = safeNestedImg
              ? '<img src="' + escapeHtml(safeNestedImg) + '" alt="' + escapeHtml(nestedImg.alt) + '" style="' + styles.img + '" />'
              : escapeHtml(nestedImg.alt);
            if (!safeLink) {
              out += stash(imgHtml);
            } else if (ctx.footnotes && isExternalHttpUrl(safeLink)) {
              var imgRefIdx = addFootnote(ctx, nestedImg.alt || safeLink, safeLink);
              out += stash(imgHtml + '<sup style="' + styles.footnoteSup + '">[' + imgRefIdx + ']</sup>');
            } else {
              ctx.linkCount++;
              out += stash('<a href="' + escapeHtml(safeLink) + '" style="' + styles.a + '">' + imgHtml + '</a>');
            }
            i = link.endIdx + 1;
            continue;
          }

          var renderedLabel = renderInline(link.label, {
            styles: styles,
            autoNumberH2: ctx.autoNumberH2,
            footnotes: false,
            refs: ctx.refs,
            refIndexByUrl: ctx.refIndexByUrl,
            h1Count: ctx.h1Count,
            h2Count: ctx.h2Count,
            linkCount: 0
          });
          if (!safeLink) {
            out += stash(renderedLabel);
          } else {
            var plainLabel = stripMarkdownSyntax(link.label);
            if (ctx.footnotes && isExternalHttpUrl(safeLink) && plainLabel !== safeLink) {
              var refIdx = addFootnote(ctx, plainLabel || safeLink, safeLink);
              out += stash(renderedLabel + '<sup style="' + styles.footnoteSup + '">[' + refIdx + ']</sup>');
            } else {
              ctx.linkCount++;
              out += stash('<a href="' + escapeHtml(safeLink) + '" style="' + styles.a + '">' + renderedLabel + '</a>');
            }
          }
          i = link.endIdx + 1;
          continue;
        }
      }

      out += ch;
      i++;
    }

    // Escape remaining raw text and apply inline emphasis/strikethrough
    out = escapeHtml(out);
    out = renderInlineFormattingOnly(out, styles);

    // Restore protected tokens (code, escapes, links, images)
    out = out.replace(/\u0000T(\d+)\u0000/g, function (_, idx) {
      return tokens[Number(idx)] || '';
    });

    return out;
  }

  function renderListItemText(rawText, ctx) {
    return String(rawText || '')
      .split('\n')
      .map(function (seg) { return renderInline(seg, ctx); })
      .join('<br />');
  }

  function renderListGroup(items, ctx) {
    var styles = ctx.styles;
    var rootType = items[0].type;
    var baseIndent = items[0].indent;
    var tag = rootType === 'ol' ? 'ol' : 'ul';
    var hasTask = rootType === 'ul' && items.some(function (it) { return it.indent === baseIndent && it.task; });
    var style = hasTask
      ? styles.ul.replace('padding-left:24px;', 'padding-left:4px;list-style:none;')
      : (rootType === 'ol' ? styles.ol : styles.ul);
    var html = '<' + tag + ' style="' + style + '">';
    var i = 0;
    while (i < items.length) {
      var item = items[i];
      var subItems = [];
      var j = i + 1;
      while (j < items.length && items[j].indent > baseIndent) {
        subItems.push(items[j]);
        j++;
      }
      var prefix = '';
      var liStyle = styles.li;
      if (item.task === 'checked') {
        liStyle += 'list-style:none;';
        prefix = '<span style="display:inline-block;margin-right:6px;font-weight:bold;">&#9745;</span>';
      } else if (item.task === 'unchecked') {
        liStyle += 'list-style:none;';
        prefix = '<span style="display:inline-block;margin-right:6px;">&#9744;</span>';
      }
      html += '<li style="' + liStyle + '">' + prefix + renderListItemText(item.text, ctx);
      if (subItems.length > 0) {
        html += renderListGroup(subItems, ctx);
      }
      html += '</li>';
      i = j;
    }
    html += '</' + tag + '>';
    return html;
  }

  function renderBlocks(lines, ctx, inQuote) {
    var styles = ctx.styles;
    var blocks = [];
    var themeId = ctx.themeId;
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      if (line.trim() === '') {
        i++;
        continue;
      }

      // Fenced code block
      var fence = isFenceOpen(line);
      if (fence) {
        var codeLines = [];
        i++;
        while (i < lines.length) {
          var closeRe = new RegExp('^ {0,3}' + fence.marker + '{' + fence.len + ',}\\s*$');
          if (closeRe.test(lines[i])) {
            i++;
            break;
          }
          codeLines.push(lines[i]);
          i++;
        }
        blocks.push(
          '<pre style="' + styles.pre + '"><code style="' + styles.codeBlock + '">' +
          escapeHtml(codeLines.join('\n')) +
          '</code></pre>'
        );
        continue;
      }

      // Heading h1-h6
      var heading = isHeading(line);
      if (heading) {
        if (heading.level === 1) {
          ctx.h1Count++;
          var h1Text = renderInline(heading.text, ctx);
          if (styles.h1Prefix) {
            blocks.push(
              '<h1 style="' + styles.h1 + '">' +
              '<span style="' + styles.h1Prefix + '">Part ' + ctx.h1Count + '</span>' +
              '<span style="' + (styles.h1Inner || '') + '">' + h1Text + '</span>' +
              '</h1>'
            );
          } else {
            blocks.push('<h1 style="' + styles.h1 + '">' + h1Text + '</h1>');
          }
        } else if (heading.level === 2) {
          ctx.h2Count++;
          var inner = renderInline(heading.text, ctx);
          var badgeHtml = ctx.autoNumberH2
            ? '<span style="' + styles.h2Badge + '">' + (themeId === 'hulan' ? String(ctx.h2Count) : pad2(ctx.h2Count)) + '</span>'
            : '';
          var titleHtml = styles.h2Inner
            ? '<span style="' + styles.h2Inner + '">' + inner + '</span>'
            : (ctx.autoNumberH2 ? '<span style="vertical-align:middle;">' + inner + '</span>' : inner);
          var suffixHtml = styles.h2Suffix
            ? '<span style="' + styles.h2Suffix + '"></span>'
            : '';
          blocks.push('<h2 style="' + styles.h2 + '">' + badgeHtml + titleHtml + suffixHtml + '</h2>');
        } else if (heading.level === 3) {
          blocks.push('<h3 style="' + styles.h3 + '">' + renderInline(heading.text, ctx) + '</h3>');
        } else if (heading.level === 4) {
          blocks.push('<h4 style="' + styles.h4 + '">' + renderInline(heading.text, ctx) + '</h4>');
        } else if (heading.level === 5) {
          blocks.push('<h5 style="' + styles.h5 + '">' + renderInline(heading.text, ctx) + '</h5>');
        } else {
          blocks.push('<h6 style="' + styles.h6 + '">' + renderInline(heading.text, ctx) + '</h6>');
        }
        i++;
        continue;
      }

      // Horizontal rule
      if (isHrLine(line)) {
        blocks.push('<hr style="' + styles.hr + '" />');
        i++;
        continue;
      }

      // Standalone image
      var img = isStandaloneImage(line);
      if (img) {
        var safeImgUrl = sanitizeUrl(img.url);
        if (safeImgUrl) {
          var fig = '<figure style="margin:20px 0;text-align:center;">' +
            '<img src="' + escapeHtml(safeImgUrl) + '" alt="' + escapeHtml(img.alt) + '" style="' + styles.img + '" />';
          if (img.alt) {
            fig += '<figcaption style="' + styles.figcaption + '">' + escapeHtml(img.alt) + '</figcaption>';
          }
          fig += '</figure>';
          blocks.push(fig);
        } else if (img.alt) {
          blocks.push('<p style="' + (inQuote ? styles.blockquoteP : styles.p) + '">' + escapeHtml(img.alt) + '</p>');
        }
        i++;
        continue;
      }

      // GFM table
      if (line.indexOf('|') !== -1 && i + 1 < lines.length) {
        var aligns = parseAlignRow(lines[i + 1]);
        if (aligns) {
          var headerCells = splitTableRow(line);
          i += 2;
          var bodyRows = [];
          while (i < lines.length && lines[i].trim() !== '' && lines[i].indexOf('|') !== -1) {
            bodyRows.push(splitTableRow(lines[i]));
            i++;
          }
          var colCount = Math.max(headerCells.length, aligns.length);
          var thead = '<thead><tr>';
          for (var c = 0; c < colCount; c++) {
            var hAlign = aligns[c] || 'left';
            thead += '<th style="' + styles.th + 'text-align:' + hAlign + ';">' +
              renderInline(headerCells[c] || '', ctx) + '</th>';
          }
          thead += '</tr></thead>';
          var tbody = '<tbody>';
          for (var r = 0; r < bodyRows.length; r++) {
            var rowStyle = r % 2 === 1 ? styles.tdAlt : styles.td;
            tbody += '<tr>';
            for (var col = 0; col < colCount; col++) {
              var bAlign = aligns[col] || 'left';
              tbody += '<td style="' + rowStyle + 'text-align:' + bAlign + ';">' +
                renderInline(bodyRows[r][col] || '', ctx) + '</td>';
            }
            tbody += '</tr>';
          }
          tbody += '</tbody>';
          blocks.push(
            '<section style="' + styles.tableWrap + '">' +
            '<table style="' + styles.table + '">' + thead + tbody + '</table>' +
            '</section>'
          );
          continue;
        }
      }

      // Blockquote (recursive for nested >> quotes)
      if (isBlockquote(line)) {
        var quoteLines = [];
        while (i < lines.length && isBlockquote(lines[i])) {
          quoteLines.push(lines[i].replace(/^ {0,3}>\s?/, ''));
          i++;
        }
        var innerBlocks = renderBlocks(quoteLines, ctx, true);
        blocks.push('<blockquote style="' + styles.blockquote + '">' + innerBlocks.join('') + '</blockquote>');
        continue;
      }

      // List (ul / ol / task list / continuation lines)
      var listStart = isListLine(line);
      if (listStart) {
        var listItems = [extractTaskMarker(listStart)];
        i++;
        while (i < lines.length) {
          var nextLine = lines[i];
          if (nextLine.trim() === '') {
            var look = i + 1;
            while (look < lines.length && lines[look].trim() === '') look++;
            if (look < lines.length) {
              var lookList = isListLine(lines[look]);
              if (lookList && (lookList.indent > listStart.indent || lookList.type === listStart.type)) {
                i = look;
                continue;
              }
              if (
                /^(\s{2,}|\t+)\S/.test(lines[look]) &&
                !isFenceOpen(lines[look]) &&
                !isHeading(lines[look]) &&
                !isHrLine(lines[look]) &&
                !isBlockquote(lines[look])
              ) {
                listItems[listItems.length - 1].text += '\n' + lines[look].trim();
                i = look + 1;
                continue;
              }
            }
            break;
          }
          var nextList = isListLine(nextLine);
          if (nextList) {
            if (nextList.indent <= listStart.indent && nextList.type !== listStart.type) {
              break;
            }
            listItems.push(extractTaskMarker(nextList));
            i++;
            continue;
          }
          if (
            /^(\s{2,}|\t+)\S/.test(nextLine) &&
            !isFenceOpen(nextLine) &&
            !isHeading(nextLine) &&
            !isHrLine(nextLine) &&
            !isBlockquote(nextLine)
          ) {
            listItems[listItems.length - 1].text += '\n' + nextLine.trim();
            i++;
            continue;
          }
          break;
        }
        blocks.push(renderListGroup(listItems, ctx));
        continue;
      }

      // Paragraph
      var paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !isFenceOpen(lines[i]) &&
        !isHeading(lines[i]) &&
        !isHrLine(lines[i]) &&
        !isBlockquote(lines[i]) &&
        !isListLine(lines[i]) &&
        !isStandaloneImage(lines[i])
      ) {
        if (lines[i].indexOf('|') !== -1 && i + 1 < lines.length && parseAlignRow(lines[i + 1])) {
          break;
        }
        paraLines.push(lines[i]);
        i++;
      }
      var pStyle = inQuote ? styles.blockquoteP : styles.p;
      blocks.push(
        '<p style="' + pStyle + '">' +
        paraLines.map(function (t) { return renderInline(t, ctx); }).join('<br />') +
        '</p>'
      );
    }

    if (inQuote && blocks.length > 0) {
      var lastIdx = blocks.length - 1;
      blocks[lastIdx] = blocks[lastIdx].replace('margin:0 0 8px 0;', 'margin:0;');
    }

    return blocks;
  }

  function computeStats(md, ctx) {
    var plain = stripMarkdownSyntax(
      String(md || '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/^[#>*\-\d.|:\s]+/gm, ' ')
    );
    var cjk = (plain.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
    var enWords = (plain.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g) || []).length;
    var words = cjk + enWords;
    var readMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 350));
    return {
      chars: String(md || '').replace(/\s+/g, '').length,
      words: words,
      readMinutes: readMinutes,
      h2Count: ctx.h2Count,
      linkCount: ctx.linkCount,
      refCount: ctx.refs.length
    };
  }

  function renderMarkdown(markdown, opts) {
    var options = opts || {};
    var themeId = options.themeId || (WeChatThemes ? WeChatThemes.DEFAULT_THEME_ID : 'sumo');
    var theme = WeChatThemes ? WeChatThemes.getTheme(themeId) : { id: themeId, defaultAutoNumberH2: false };
    var styles = WeChatThemes ? WeChatThemes.getStyles(theme.id, {
      fontSize: options.fontSize || 16,
      fontStyle: options.fontStyle || 'serif',
      codeTheme: options.codeTheme || 'dark'
    }) : {};
    var autoNumberH2 = typeof options.autoNumberH2 === 'boolean' ? options.autoNumberH2 : !!theme.defaultAutoNumberH2;
    var footnotes = typeof options.footnotes === 'boolean' ? options.footnotes : true;

    var ctx = {
      themeId: theme.id,
      styles: styles,
      autoNumberH2: autoNumberH2,
      footnotes: footnotes,
      refs: [],
      refIndexByUrl: Object.create(null),
      h1Count: 0,
      h2Count: 0,
      linkCount: 0
    };

    var lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    var blocks = renderBlocks(lines, ctx, false);

    if (ctx.footnotes && ctx.refs.length > 0) {
      var refHtml = '<section style="' + styles.footnotesBox + '">' +
        '<p style="' + styles.footnotesTitle + '">参考链接</p>';
      for (var ri = 0; ri < ctx.refs.length; ri++) {
        var ref = ctx.refs[ri];
        refHtml += '<p style="' + styles.footnoteItem + '">[' + ref.index + '] ' +
          escapeHtml(ref.title) + '：' + escapeHtml(ref.url) + '</p>';
      }
      refHtml += '</section>';
      blocks.push(refHtml);
    }

    return {
      html: '<section style="' + styles.wrapper + '">' + blocks.join('') + '</section>',
      refs: ctx.refs,
      stats: computeStats(markdown, ctx)
    };
  }

  return {
    escapeHtml: escapeHtml,
    sanitizeUrl: sanitizeUrl,
    renderMarkdown: renderMarkdown
  };
}));
