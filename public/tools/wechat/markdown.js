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
      .replace(/[*_~]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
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
      if (!/^:?-{2,}:?$/.test(c)) return null;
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
    var m = /^ {0,3}(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) return null;
    return { level: m[1].length, text: m[2].trim() };
  }

  function isBlockquote(line) {
    return /^ {0,3}>\s?/.test(line);
  }

  function isListLine(line) {
    var ul = /^(\s*)([-*+])\s+(.+)$/.exec(line);
    if (ul) return { type: 'ul', indent: ul[1].length, text: ul[3] };
    var ol = /^(\s*)(\d+)\.\s+(.+)$/.exec(line);
    if (ol) return { type: 'ol', indent: ol[1].length, text: ol[3] };
    return null;
  }

  function isStandaloneImage(line) {
    var m = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/.exec(line.trim());
    if (!m) return null;
    return { alt: m[1], url: m[2], title: m[3] || '' };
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

    // 1. Protect inline code spans first
    text = text.replace(/`([^`\n]+)`/g, function (_, code) {
      return stash('<code style="' + styles.codeInline + '">' + escapeHtml(code) + '</code>');
    });

    // 2. Protect inline images
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, function (_, alt, url) {
      var safe = sanitizeUrl(url);
      if (!safe) return escapeHtml(alt);
      return stash('<img src="' + escapeHtml(safe) + '" alt="' + escapeHtml(alt) + '" style="' + styles.img + '" />');
    });

    // 3. Protect links (convert external URLs to footnotes when enabled)
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, function (_, label, url) {
      var safe = sanitizeUrl(url);
      var renderedLabel = renderInlineFormattingOnly(escapeHtml(label), styles);
      if (!safe) return renderedLabel;
      var plainLabel = stripMarkdownSyntax(label);
      if (ctx.footnotes && isExternalHttpUrl(safe) && plainLabel !== safe) {
        var idx = ctx.refIndexByUrl[safe];
        if (!idx) {
          idx = ctx.refs.length + 1;
          ctx.refIndexByUrl[safe] = idx;
          ctx.refs.push({ index: idx, title: plainLabel || safe, url: safe });
        }
        ctx.linkCount++;
        return stash(renderedLabel + '<sup style="' + styles.footnoteSup + '">[' + idx + ']</sup>');
      }
      ctx.linkCount++;
      return stash('<a href="' + escapeHtml(safe) + '" style="' + styles.a + '">' + renderedLabel + '</a>');
    });

    // 4. Escape remaining text safely
    text = escapeHtml(text);

    // 5. Inline formatting
    text = renderInlineFormattingOnly(text, styles);

    // 6. Restore protected tokens
    text = text.replace(/\u0000T(\d+)\u0000/g, function (_, idx) {
      return tokens[Number(idx)] || '';
    });

    return text;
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

  function renderListGroup(items, ctx) {
    var styles = ctx.styles;
    var rootType = items[0].type;
    var baseIndent = items[0].indent;
    var tag = rootType === 'ol' ? 'ol' : 'ul';
    var style = rootType === 'ol' ? styles.ol : styles.ul;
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
      html += '<li style="' + styles.li + '">' + renderInline(item.text, ctx);
      if (subItems.length > 0) {
        html += renderListGroup(subItems, ctx);
      }
      html += '</li>';
      i = j;
    }
    html += '</' + tag + '>';
    return html;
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
    var blocks = [];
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

      // Heading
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
            ? '<span style="' + styles.h2Badge + '">' + (theme.id === 'hulan' ? String(ctx.h2Count) : pad2(ctx.h2Count)) + '</span>'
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
        } else {
          blocks.push('<h4 style="' + styles.h4 + '">' + renderInline(heading.text, ctx) + '</h4>');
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
          blocks.push('<p style="' + styles.p + '">' + escapeHtml(img.alt) + '</p>');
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

      // Blockquote
      if (isBlockquote(line)) {
        var quoteParas = [];
        var curQuote = [];
        while (i < lines.length && isBlockquote(lines[i])) {
          var qLine = lines[i].replace(/^ {0,3}>\s?/, '');
          if (qLine.trim() === '') {
            if (curQuote.length > 0) {
              quoteParas.push(curQuote);
              curQuote = [];
            }
          } else {
            curQuote.push(qLine);
          }
          i++;
        }
        if (curQuote.length > 0) quoteParas.push(curQuote);
        var qHtml = '';
        for (var qp = 0; qp < quoteParas.length; qp++) {
          var pStyle = qp === quoteParas.length - 1
            ? styles.blockquoteP.replace('margin:0 0 8px 0;', 'margin:0;')
            : styles.blockquoteP;
          qHtml += '<p style="' + pStyle + '">' +
            quoteParas[qp].map(function (t) { return renderInline(t, ctx); }).join('<br />') +
            '</p>';
        }
        blocks.push('<blockquote style="' + styles.blockquote + '">' + qHtml + '</blockquote>');
        continue;
      }

      // List (ul / ol)
      var listStart = isListLine(line);
      if (listStart) {
        var listItems = [listStart];
        i++;
        while (i < lines.length) {
          var nextList = isListLine(lines[i]);
          if (nextList) {
            // Break list if top-level type changes
            if (nextList.indent <= listStart.indent && nextList.type !== listStart.type) {
              break;
            }
            listItems.push(nextList);
            i++;
          } else {
            break;
          }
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
      blocks.push(
        '<p style="' + styles.p + '">' +
        paraLines.map(function (t) { return renderInline(t, ctx); }).join('<br />') +
        '</p>'
      );
    }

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
