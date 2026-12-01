export const POSTER_W_IN = 24;
export const POSTER_H_IN = 36;
export const PX_PER_IN = 96;

export async function extractAndHideText(page) {
  return page.evaluate(() => {
    const PX_TO_IN = 1 / 96;
    const PX_TO_PT = 0.75;

    const sheet = document.querySelector('.sheet');
    const sheetRect = sheet.getBoundingClientRect();

    const INLINE_DISPLAYS = new Set([
      'inline',
      'inline-block',
      'inline-flex',
      'inline-grid',
      'inline-table',
      'ruby',
      'contents',
    ]);

    const isInline = (el) => INLINE_DISPLAYS.has(getComputedStyle(el).display);

    const collapse = (s) => s.replace(/[ \t\n\r\f]+/g, ' ');

    const parseColor = (raw) => {
      if (!raw || raw === 'transparent') return null;
      const m = raw.match(/rgba?\(([^)]+)\)/i);
      if (!m) return '111827';
      const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return '111827';
      const [r, g, b] = parts;
      const a = parts.length > 3 ? parts[3] : 1;
      if (a === 0) return null;
      const hex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
      return hex(r) + hex(g) + hex(b);
    };

    const transformText = (text, transform) => {
      if (transform === 'uppercase') return text.toUpperCase();
      if (transform === 'lowercase') return text.toLowerCase();
      return text;
    };

    const styleOf = (cs) => {
      const weight = parseInt(cs.fontWeight, 10) || 400;
      const fontSizePx = parseFloat(cs.fontSize) || 0;
      const letterSpacingPx = cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) || 0;
      const lineHeightPx = cs.lineHeight === 'normal' ? fontSizePx * 1.2 : parseFloat(cs.lineHeight) || 0;
      return {
        fontFace: (cs.fontFamily.split(',')[0] || 'DM Sans').replace(/["']/g, '').trim() || 'DM Sans',
        fontSize: +((fontSizePx * PX_TO_PT).toFixed(2)),
        bold: weight >= 600,
        italic: cs.fontStyle === 'italic' || cs.fontStyle.startsWith('oblique'),
        color: parseColor(cs.color) || '111827',
        charSpacing: +((letterSpacingPx * PX_TO_PT).toFixed(2)),
        lineHeightPx,
        whiteSpace: cs.whiteSpace,
        textAlign: cs.textAlign,
        transform: cs.textTransform,
      };
    };

    const mapAlign = (textAlign) => {
      if (textAlign === 'center') return 'center';
      if (textAlign === 'right' || textAlign === 'end') return 'right';
      return 'left';
    };

    const unionRect = (rects) => {
      let left = Infinity;
      let top = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;
      for (const r of rects) {
        if (r.width < 0.5 || r.height < 0.5) continue;
        left = Math.min(left, r.left);
        top = Math.min(top, r.top);
        right = Math.max(right, r.right);
        bottom = Math.max(bottom, r.bottom);
      }
      if (!Number.isFinite(left)) return null;
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    };

    const collectRuns = (root) => {
      const raw = [];
      const rects = [];

      const walk = (parent) => {
        const parentStyle = getComputedStyle(parent);
        for (const node of parent.childNodes) {
          if (node.nodeType === Node.TEXT_NODE) {
            const source = node.textContent;
            if (!source) continue;
            const isPre = parentStyle.whiteSpace === 'pre-line' || parentStyle.whiteSpace === 'pre-wrap';
            const pieces = isPre ? source.split('\n') : [source];

            if (source.trim()) {
              const range = document.createRange();
              range.selectNodeContents(node);
              for (const rect of range.getClientRects()) rects.push(rect);
            }

            pieces.forEach((piece, idx) => {
              if (idx > 0) raw.push({ br: true });
              const text = transformText(
                isPre ? piece.replace(/[ \t]+/g, ' ') : collapse(piece),
                parentStyle.textTransform,
              );
              if (text) raw.push({ text, style: styleOf(parentStyle) });
            });
            continue;
          }

          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          const tag = node.tagName.toLowerCase();
          if (tag === 'br') {
            raw.push({ br: true });
            continue;
          }
          if (tag === 'svg' || tag === 'img' || tag === 'use' || tag === 'script' || tag === 'style') continue;

          const cs = getComputedStyle(node);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          walk(node);
        }
      };

      walk(root);
      return { raw, rects };
    };

    const normalizeRuns = (raw) => {
      let runs = raw.filter((r) => r.br || (r.text && r.text.length > 0));

      const firstText = runs.findIndex((r) => !r.br);
      const lastText = runs.length - 1 - [...runs].reverse().findIndex((r) => !r.br);
      if (firstText === -1) return [];
      runs[firstText] = { ...runs[firstText], text: runs[firstText].text.replace(/^ +/, '') };
      runs[lastText] = { ...runs[lastText], text: runs[lastText].text.replace(/ +$/, '') };

      let prevText = null;
      for (let i = 0; i < runs.length; i++) {
        if (runs[i].br) {
          prevText = null;
          continue;
        }
        if (prevText && prevText.text.endsWith(' ') && runs[i].text.startsWith(' ')) {
          runs[i] = { ...runs[i], text: runs[i].text.replace(/^ +/, '') };
        }
        prevText = runs[i];
      }

      runs = runs.filter((r) => r.br || r.text.length > 0);

      const merged = [];
      for (const r of runs) {
        if (r.br) {
          merged.push(r);
          continue;
        }
        const prev = merged[merged.length - 1];
        if (prev && !prev.br && JSON.stringify(prev.style) === JSON.stringify(r.style)) {
          prev.text += r.text;
        } else {
          merged.push({ ...r });
        }
      }
      return merged;
    };

    const blocks = [];
    const seen = new Set();

    const hideText = (el) => {
      el.style.setProperty('-webkit-text-fill-color', 'transparent', 'important');
      el.style.setProperty('text-shadow', 'none', 'important');
      for (const child of el.children) {
        if (child.tagName.toLowerCase() === 'svg') continue;
        hideText(child);
      }
    };

    const visit = (el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;

      const children = [...el.children];
      const ownText = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
      const inlineKids = children.filter((c) => isInline(c));
      const blockKids = children.filter((c) => !isInline(c));
      const inlineHasText = inlineKids.some((c) => c.textContent.trim() !== '');
      const qualifies = ownText || (inlineKids.length > 0 && blockKids.length === 0 && inlineHasText);

      if (qualifies) {
        const { raw, rects } = collectRuns(el);
        const runs = normalizeRuns(raw);
        const box = unionRect(rects);
        const text = runs.filter((r) => !r.br).map((r) => r.text).join('').trim();

        if (box && text) {
          const rootStyle = styleOf(cs);
          const elRect = el.getBoundingClientRect();
          const align = mapAlign(rootStyle.textAlign);
          const W = box.width;
          const H = box.height;

          let xPx;
          let wPx;
          if (align === 'center') {
            xPx = box.left - 2;
            wPx = W + 4;
          } else if (align === 'right') {
            xPx = Math.min(elRect.left, box.right - W - 2);
            wPx = Math.max(box.right - xPx, W + 2);
          } else {
            xPx = box.left;
            wPx = Math.max(elRect.right - box.left, W + 2);
          }

          const fsPx = rootStyle.fontSize / PX_TO_PT;
          const yPx = box.top - 1;
          const hPx = H + Math.max(2, fsPx * 0.3);
          const wrap = rootStyle.whiteSpace !== 'nowrap';

          const key = `${el.tagName}:${el.className}:${Math.round(box.left)}:${Math.round(box.top)}:${text.slice(0, 24)}`;
          if (!seen.has(key)) {
            seen.add(key);
            const tagName = el.tagName.toLowerCase();
            const firstClass = (el.className || '').toString().split(/\s+/).filter(Boolean)[0] || '';
            blocks.push({
              name: `${tagName}${firstClass ? '.' + firstClass : ''}`.slice(0, 48),
              x: +((xPx - sheetRect.left) * PX_TO_IN).toFixed(4),
              y: +((yPx - sheetRect.top) * PX_TO_IN).toFixed(4),
              w: +(wPx * PX_TO_IN).toFixed(4),
              h: +(hPx * PX_TO_IN).toFixed(4),
              align,
              wrap,
              lineSpacing: +((rootStyle.lineHeightPx * PX_TO_PT).toFixed(2)),
              main: rootStyle,
              runs: runs.map((r) =>
                r.br
                  ? { br: true }
                  : {
                      text: r.text,
                      fontFace: r.style.fontFace,
                      fontSize: r.style.fontSize,
                      bold: r.style.bold,
                      italic: r.style.italic,
                      color: r.style.color,
                      charSpacing: r.style.charSpacing,
                    },
              ),
            });
          }
        }

        hideText(el);
        for (const child of blockKids) visit(child);
        return;
      }

      for (const child of children) visit(child);
    };

    for (const child of sheet.children) visit(child);

    return {
      blocks,
      sheet: {
        x: sheetRect.x,
        y: sheetRect.y,
        width: sheetRect.width,
        height: sheetRect.height,
      },
    };
  });
}

export function addTextBlocks(slide, blocks) {
  let added = 0;
  for (const block of blocks) {
    const runOptions = (run) => ({
      fontFace: run.fontFace,
      fontSize: run.fontSize,
      bold: run.bold,
      italic: run.italic,
      color: run.color,
      charSpacing: run.charSpacing,
    });

    const runs = [];
    for (const run of block.runs) {
      if (run.br) {
        const prev = runs[runs.length - 1];
        if (prev) prev.options.breakLine = true;
        continue;
      }
      runs.push({ text: run.text, options: runOptions(run) });
    }
    if (!runs.length) continue;

    slide.addText(runs, {
      x: block.x,
      y: block.y,
      w: block.w,
      h: block.h,
      margin: 0,
      valign: 'top',
      align: block.align,
      wrap: block.wrap,
      fit: 'none',
      autoFit: false,
      shrinkText: false,
      isTextBox: true,
      objectName: block.name,
      fontFace: block.main.fontFace,
      fontSize: block.main.fontSize,
      color: block.main.color,
      bold: block.main.bold,
      italic: block.main.italic,
      charSpacing: block.main.charSpacing,
      lineSpacing: block.lineSpacing,
      paraSpaceBefore: 0,
      paraSpaceAfter: 0,
    });
    added++;
  }
  return added;
}
