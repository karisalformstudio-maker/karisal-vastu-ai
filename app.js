(() => {
  const $ = (id) => document.getElementById(id);
  const { parseArchPrompt, generateIndianPlan, exportDXF, exportOBJ, fmtFtIn } = window.KarisalVastu;

  const state = {
    plan: null,
    theme: 'paper',
    camYaw: -0.62,
    camPitch: 0.58,
    camZoom: 1.0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    apiKey: localStorage.getItem('karisal_vastu_api_key') || '',
  };

  $('inApiKey').value = state.apiKey;

  function getOptsFromInputs() {
    return {
      plotW: parseFloat($('inWidth').value) || 30,
      plotD: parseFloat($('inDepth').value) || 40,
      facing: $('inFacing').value,
      bhk: parseInt($('inBhk').value, 10) || 2,
      floors: parseInt($('inFloors').value, 10) || 1,
      parking: $('chkParking').checked,
      courtyard: $('chkCourtyard').checked,
      puja: $('chkPuja').checked,
    };
  }

  function applyOptsToInputs(opts) {
    $('inWidth').value = opts.plotW;
    $('inDepth').value = opts.plotD;
    $('inFacing').value = opts.facing;
    $('inBhk').value = String(Math.min(3, Math.max(1, opts.bhk)));
    $('inFloors').value = String(Math.min(3, Math.max(1, opts.floors)));
    $('chkParking').checked = !!opts.parking;
    $('chkCourtyard').checked = !!opts.courtyard;
    $('chkPuja').checked = !!opts.puja;
  }

  function rebuildPlan() {
    const opts = getOptsFromInputs();
    state.theme = $('inTheme').value;
    state.plan = generateIndianPlan(opts);
    updateSidebarStats(state.plan);
    draw2DPlan(state.plan);
    draw3DOrbit(state.plan);
  }

  function updateSidebarStats(plan) {
    const m = plan.meta;
    $('stPlotArea').textContent = `${m.plotArea.toLocaleString()} sq.ft`;
    $('stBuiltArea').textContent = `${m.totalBuiltUp.toLocaleString()} sq.ft (${m.floors > 1 ? 'G+' + (m.floors - 1) : 'Ground'})`;
    $('stCoverage').textContent = `${m.coveragePct}%`;
    $('stCost').textContent = m.costRange;
    $('stFee').textContent = m.suggestedFee;
    $('meta2d').textContent = `${m.plotW}'×${m.plotD}' • ${m.facing.toUpperCase()} FACING • ${m.bhk}BHK`;

    // Room Schedule
    const rBox = $('roomList');
    rBox.innerHTML = '';
    const typeColors = {
      living: '#2fd4e6',
      bed: '#63b3ed',
      kitchen: '#f6ad55',
      bath: '#9ae6b4',
      parking: '#cbd5e0',
      puja: '#f6e05e',
      courtyard: '#48bb78',
      dining: '#b794f4',
      stair: '#fc8181',
    };
    plan.rooms.forEach((r) => {
      const div = document.createElement('div');
      div.className = 'room-item';
      div.style.borderLeftColor = typeColors[r.type] || '#2fd4e6';
      div.innerHTML = `
        <div class="room-top"><span>${r.name}</span><span>${r.area} sq.ft</span></div>
        <div class="room-sub">${fmtFtIn(r.w)} × ${fmtFtIn(r.d)} • ${r.zone}</div>
      `;
      rBox.appendChild(div);
    });

    // Vastu Checklist
    const vList = $('vastuNotes');
    const checks = [
      '✓ Master Bedroom locked in South-West (Nairutya)',
      '✓ Kitchen + Utility aligned in South-East (Agni)',
      m.hasPuja ? '✓ Puja / Prayer positioned toward East-NE' : '• Compact layout (No separate Puja room)',
      '✓ Borewell / Sump marked in North-East (Eesanyam)',
      '✓ Septic Tank marked in North-West (Vayavya)',
      m.hasCourtyard ? '✓ Mutram Courtyard keeps Center (Brahmasthan) bright' : '✓ Open central dining/circulation',
    ];
    vList.innerHTML = checks.map((c) => `<li>${c}</li>`).join('');
  }

  // ---------- 2D CAD Blueprint Renderer ----------
  function resizeCanvasToParent(canvas) {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(200, Math.floor(rect.width));
    const h = Math.max(200, Math.floor(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function fmtDual(feet) {
    const m = (feet * 0.3048).toFixed(2);
    return `${fmtFtIn(feet)} [${m}M]`;
  }

  function createHatchPattern(ctx, lineCol, bgCol) {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 8;
    pCanvas.height = 8;
    const pCtx = pCanvas.getContext('2d');
    if (bgCol) {
      pCtx.fillStyle = bgCol;
      pCtx.fillRect(0, 0, 8, 8);
    }
    pCtx.strokeStyle = lineCol;
    pCtx.lineWidth = 1;
    pCtx.beginPath();
    pCtx.moveTo(0, 8);
    pCtx.lineTo(8, 0);
    pCtx.moveTo(-2, 2);
    pCtx.lineTo(2, -2);
    pCtx.moveTo(6, 10);
    pCtx.lineTo(10, 6);
    pCtx.stroke();
    return ctx.createPattern(pCanvas, 'repeat');
  }

  function drawDimChainH(ctx, x1, x2, y, label, col, tickUp = true) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1;
    const dir = tickUp ? 1 : -1;
    // Extension ticks
    ctx.beginPath();
    ctx.moveTo(x1, y - 5 * dir); ctx.lineTo(x1, y + 6 * dir);
    ctx.moveTo(x2, y - 5 * dir); ctx.lineTo(x2, y + 6 * dir);
    ctx.moveTo(x1, y); ctx.lineTo(x2, y);
    ctx.stroke();
    // Diagonal architectural ticks
    ctx.beginPath();
    ctx.moveTo(x1 - 3, y + 3); ctx.lineTo(x1 + 3, y - 3);
    ctx.moveTo(x2 - 3, y + 3); ctx.lineTo(x2 + 3, y - 3);
    ctx.stroke();
    // Label pill
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, (x1 + x2) / 2, y - 3);
    ctx.restore();
  }

  function drawDimChainV(ctx, y1, y2, x, label, col) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 5, y1); ctx.lineTo(x + 6, y1);
    ctx.moveTo(x - 5, y2); ctx.lineTo(x + 6, y2);
    ctx.moveTo(x, y1); ctx.lineTo(x, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 3, y1 + 3); ctx.lineTo(x + 3, y1 - 3);
    ctx.moveTo(x - 3, y2 + 3); ctx.lineTo(x + 3, y2 - 3);
    ctx.stroke();
    ctx.translate(x - 5, (y1 + y2) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  function drawRoomFurniture(ctx, r, rx, ry, rw, rd, scale, inkCol) {
    ctx.save();
    ctx.strokeStyle = inkCol;
    ctx.fillStyle = inkCol;
    ctx.lineWidth = 0.9;

    if (r.type === 'bed' && rw > 36 && rd > 36) {
      const bw = Math.min(rw * 0.48, 5.5 * scale);
      const bd = Math.min(rd * 0.52, 6.2 * scale);
      const bx = rx + (rw - bw) / 2;
      const by = ry + 4;
      ctx.strokeRect(bx, by, bw, bd);
      // Headboard + 2 pillows
      ctx.fillRect(bx, by, bw, 3);
      const pw = bw * 0.36;
      ctx.strokeRect(bx + bw * 0.1, by + 5, pw, 6);
      ctx.strokeRect(bx + bw * 0.54, by + 5, pw, 6);
      // Side tables
      if (rw > bw + 20) {
        ctx.strokeRect(bx - 9, by + 3, 7, 8);
        ctx.strokeRect(bx + bw + 2, by + 3, 7, 8);
      }
      // Wardrobe along bottom/side
      ctx.strokeRect(rx + 4, ry + rd - 10, Math.min(rw - 8, bw), 7);
    } else if (r.type === 'living' && rw > 45 && rd > 40) {
      // Sofa set + center table
      const sx = rx + 6;
      const sy = ry + rd * 0.24;
      const sw = Math.min(14, rw * 0.14);
      const sh = Math.min(rd * 0.52, 42);
      ctx.strokeRect(sx, sy, sw, sh); // 3-seater
      ctx.strokeRect(sx + 3, sy + 3, sw - 5, sh - 6);
      // Coffee table
      ctx.strokeRect(sx + sw + 6, sy + sh * 0.25, 11, sh * 0.5);
      // TV console on opposite wall
      ctx.fillRect(rx + rw - 6, sy + 4, 3, sh - 8);
    } else if (r.type === 'kitchen' && rw > 38 && rd > 34) {
      const c = Math.min(11, Math.min(rw, rd) * 0.24);
      // L-shaped counter (right & bottom/top)
      ctx.beginPath();
      ctx.moveTo(rx + rw - 2, ry + 2);
      ctx.lineTo(rx + 2, ry + 2);
      ctx.lineTo(rx + 2, ry + rd - 2);
      ctx.lineTo(rx + c + 2, ry + rd - 2);
      ctx.lineTo(rx + c + 2, ry + c + 2);
      ctx.lineTo(rx + rw - 2, ry + c + 2);
      ctx.closePath();
      ctx.stroke();
      // 2-burner stove
      ctx.strokeRect(rx + rw * 0.45, ry + 3, 14, c - 3);
      ctx.beginPath();
      ctx.arc(rx + rw * 0.45 + 4, ry + 3 + (c - 3) / 2, 2.2, 0, Math.PI * 2);
      ctx.arc(rx + rw * 0.45 + 10, ry + 3 + (c - 3) / 2, 2.2, 0, Math.PI * 2);
      ctx.stroke();
      // Sink
      ctx.strokeRect(rx + 4, ry + c + 8, c - 4, 11);
      // Fridge box (FR)
      ctx.strokeRect(rx + rw - 16, ry + rd - 16, 13, 13);
      ctx.font = 'bold 7px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FR', rx + rw - 9.5, ry + rd - 9.5);
    } else if (r.type === 'dining' && rw > 40 && rd > 36) {
      const tw = Math.min(26, rw * 0.42);
      const td = Math.min(18, rd * 0.4);
      const tx = rx + (rw - tw) / 2;
      const ty = ry + (rd - td) / 2;
      ctx.strokeRect(tx, ty, tw, td);
      // 4 chairs
      ctx.strokeRect(tx + 3, ty - 4, 6, 3);
      ctx.strokeRect(tx + tw - 9, ty - 4, 6, 3);
      ctx.strokeRect(tx + 3, ty + td + 1, 6, 3);
      ctx.strokeRect(tx + tw - 9, ty + td + 1, 6, 3);
    } else if (r.type === 'bath' && rw > 22 && rd > 20) {
      // WC + Washbasin
      ctx.strokeRect(rx + 4, ry + 4, 7, 5);
      ctx.beginPath();
      ctx.ellipse(rx + 7.5, ry + 13, 3.5, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (rw > 34) {
        ctx.beginPath();
        ctx.arc(rx + rw - 8, ry + 8, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (r.type === 'puja' && rw > 22 && rd > 20) {
      // God's Idol altar strip
      ctx.strokeRect(rx + rw - 9, ry + 4, 6, rd - 8);
    } else if (r.type === 'parking' && rw > 42 && rd > 42) {
      // Dashed car plan silhouette
      ctx.save();
      ctx.setLineDash([3, 2]);
      const cw = Math.min(rw * 0.56, 6.2 * scale);
      const cd = Math.min(rd * 0.68, 13 * scale);
      const cx = rx + (rw - cw) / 2;
      const cy = ry + (rd - cd) / 2;
      ctx.strokeRect(cx, cy, cw, cd);
      ctx.strokeRect(cx + 3, cy + cd * 0.25, cw - 6, cd * 0.42);
      ctx.restore();
    } else if (r.type === 'stair' && rw > 28 && rd > 28) {
      const steps = 7;
      for (let i = 1; i < steps; i++) {
        const sy = ry + (rd * i) / steps;
        ctx.beginPath();
        ctx.moveTo(rx + 3, sy);
        ctx.lineTo(rx + rw - 3, sy);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(rx + rw / 2, ry + rd - 4);
      ctx.lineTo(rx + rw / 2, ry + 5);
      ctx.lineTo(rx + rw / 2 - 4, ry + 10);
      ctx.moveTo(rx + rw / 2, ry + 5);
      ctx.lineTo(rx + rw / 2 + 4, ry + 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWindowSymbol(ctx, x, y, len, horizontal, bgCol, lineCol, tag) {
    ctx.save();
    const t = 6;
    if (horizontal) {
      ctx.fillStyle = bgCol;
      ctx.fillRect(x, y - t / 2, len, t);
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(x, y - t / 2, len, t);
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + len, y);
      ctx.stroke();
      if (tag) {
        ctx.fillStyle = lineCol;
        ctx.font = 'bold 8.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tag, x + len / 2, y - 6);
      }
    } else {
      ctx.fillStyle = bgCol;
      ctx.fillRect(x - t / 2, y, t, len);
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(x - t / 2, y, t, len);
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x, y + len);
      ctx.stroke();
      if (tag) {
        ctx.fillStyle = lineCol;
        ctx.font = 'bold 8.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tag, x - 9, y + len / 2 + 3);
      }
    }
    ctx.restore();
  }

  function draw2DPlan(plan) {
    const canvas = $('canvas2d');
    const { ctx, w, h } = resizeCanvasToParent(canvas);
    const mode = state.theme; // 'paper' | 'planner5d' | 'blueprint'
    const isDark = mode === 'blueprint';
    const isPlanner = mode === 'planner5d';

    const bgCol = isDark ? '#08111b' : (isPlanner ? '#f7f4ec' : '#ffffff');
    const wallFill = isDark ? '#cfeaff' : (isPlanner ? '#1e242b' : '#0f38a8');
    const wallHatchCol = isDark ? 'rgba(8,17,27,0.35)' : 'rgba(255,255,255,0.35)';
    const dimCol = isDark ? '#7ec8e3' : '#222222';
    const textCol = isDark ? '#ffffff' : '#111111';
    const subTextCol = isDark ? '#9cc3da' : '#444444';
    const furnCol = isDark ? 'rgba(190,228,255,0.45)' : 'rgba(40,48,58,0.55)';

    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, w, h);

    // Margins reserved for top title, dual dimension chains, and bottom title block
    const padL = 62;
    const padR = 52;
    const padT = 66;
    const padB = 64;
    const scale = Math.min((w - padL - padR) / plan.meta.plotW, (h - padT - padB) / plan.meta.plotD);
    const drawW = plan.meta.plotW * scale;
    const drawH = plan.meta.plotD * scale;
    const ox = padL + (w - padL - padR - drawW) / 2;
    const oy = padT + (h - padT - padB - drawH) / 2;

    const toX = (ftX) => ox + ftX * scale;
    const toY = (ftY) => oy + (plan.meta.plotD - ftY) * scale;

    // Top Sheet Heading
    ctx.fillStyle = textCol;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${plan.meta.facing.toUpperCase()} FACING HOUSE PLAN`, w / 2, 8);

    // Subtle paper grid
    ctx.strokeStyle = isDark ? 'rgba(47, 212, 230, 0.05)' : 'rgba(0, 0, 0, 0.035)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= plan.meta.plotW; gx += 2) {
      ctx.beginPath();
      ctx.moveTo(toX(gx), oy); ctx.lineTo(toX(gx), oy + drawH);
      ctx.stroke();
    }
    for (let gy = 0; gy <= plan.meta.plotD; gy += 2) {
      ctx.beginPath();
      ctx.moveTo(ox, toY(gy)); ctx.lineTo(ox + drawW, toY(gy));
      ctx.stroke();
    }

    // Dual Architectural Dimension Chains (Top & Left)
    const b = plan.buildBox;
    const bx0 = toX(b.x);
    const bx1 = toX(b.x + b.w);
    const by0 = toY(b.y + b.d);
    const by1 = toY(b.y);

    const shortSetback = (ft) => (drawW < 240 ? fmtFtIn(ft) : fmtDual(ft));
    drawDimChainH(ctx, ox, ox + drawW, oy - 28, fmtDual(plan.meta.plotW), dimCol, true);
    drawDimChainH(ctx, ox, bx0, oy - 12, shortSetback(plan.meta.setbacks.West), dimCol, true);
    drawDimChainH(ctx, bx0, bx1, oy - 12, drawW < 220 ? fmtFtIn(b.w) : fmtDual(b.w), dimCol, true);
    drawDimChainH(ctx, bx1, ox + drawW, oy - 12, shortSetback(plan.meta.setbacks.East), dimCol, true);

    drawDimChainV(ctx, oy, oy + drawH, ox - 28, fmtDual(plan.meta.plotD), dimCol);
    drawDimChainV(ctx, oy, by0, ox - 12, shortSetback(plan.meta.setbacks.North), dimCol);
    drawDimChainV(ctx, by0, by1, ox - 12, drawH < 240 ? fmtFtIn(b.d) : fmtDual(b.d), dimCol);
    drawDimChainV(ctx, by1, oy + drawH, ox - 12, shortSetback(plan.meta.setbacks.South), dimCol);

    // Plot Boundary
    ctx.save();
    ctx.strokeStyle = isDark ? '#33d18a' : '#2d3748';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(ox, oy, drawW, drawH);
    ctx.restore();

    // Main Gate (MG) gap on Road side of Plot Boundary
    ctx.save();
    ctx.fillStyle = bgCol;
    ctx.font = 'bold 9.5px Consolas, monospace';
    ctx.textAlign = 'center';
    if (plan.meta.facing === 'North') {
      ctx.fillRect(ox + drawW * 0.14, oy - 2, drawW * 0.28, 4);
      ctx.fillStyle = textCol;
      ctx.fillText('MG', ox + drawW * 0.28, oy + 10);
    } else if (plan.meta.facing === 'South') {
      ctx.fillRect(ox + drawW * 0.55, oy + drawH - 2, drawW * 0.28, 4);
      ctx.fillStyle = textCol;
      ctx.fillText('MG', ox + drawW * 0.69, oy + drawH - 12);
    } else if (plan.meta.facing === 'East') {
      ctx.fillRect(ox + drawW - 2, oy + drawH * 0.15, 4, drawH * 0.25);
      ctx.fillStyle = textCol;
      ctx.fillText('MG', ox + drawW - 14, oy + drawH * 0.27);
    } else {
      ctx.fillRect(ox - 2, oy + drawH * 0.15, 4, drawH * 0.25);
      ctx.fillStyle = textCol;
      ctx.fillText('MG', ox + 14, oy + drawH * 0.27);
    }
    ctx.restore();

    // Room Floor Fills
    const fillMap = isDark
      ? {
          living: 'rgba(47, 212, 230, 0.10)',
          bed: 'rgba(99, 179, 237, 0.11)',
          kitchen: 'rgba(246, 173, 85, 0.12)',
          bath: 'rgba(154, 230, 180, 0.10)',
          parking: 'rgba(203, 213, 224, 0.06)',
          puja: 'rgba(246, 224, 94, 0.12)',
          courtyard: 'rgba(72, 187, 120, 0.15)',
          dining: 'rgba(183, 148, 244, 0.09)',
          stair: 'rgba(252, 129, 129, 0.10)',
        }
      : isPlanner
      ? {
          living: '#f3ede0',
          bed: '#ece0cc',
          kitchen: '#eee7d9',
          bath: '#e3edf2',
          parking: '#e7e7e4',
          puja: '#f7efd2',
          courtyard: '#dbead8',
          dining: '#f4efe6',
          stair: '#eae4da',
        }
      : {
          living: '#ffffff',
          bed: '#ffffff',
          kitchen: '#ffffff',
          bath: '#f8fafc',
          parking: '#f7f7f5',
          puja: '#fffdf2',
          courtyard: '#f0f9f1',
          dining: '#ffffff',
          stair: '#f9f9f9',
        };

    plan.rooms.forEach((r) => {
      const rx = toX(r.x);
      const ry = toY(r.y + r.d);
      const rw = r.w * scale;
      const rd = r.d * scale;

      ctx.fillStyle = fillMap[r.type] || '#ffffff';
      ctx.fillRect(rx, ry, rw, rd);

      if (r.type === 'courtyard') {
        ctx.strokeStyle = 'rgba(56, 161, 105, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx, ry); ctx.lineTo(rx + rw, ry + rd);
        ctx.moveTo(rx + rw, ry); ctx.lineTo(rx, ry + rd);
        ctx.stroke();
      }

      // Interior CAD Furniture & Fixtures
      drawRoomFurniture(ctx, r, rx, ry, rw, rd, scale, furnCol);
    });

    // Hatched Thick Walls (Inner partition walls + Outer 9" hatched walls)
    const wallPattern = createHatchPattern(ctx, wallHatchCol, wallFill);
    const innerT = Math.max(3, 0.38 * scale);
    const outerT = Math.max(5.5, 0.72 * scale);

    // Draw inner walls first
    ctx.strokeStyle = wallPattern;
    ctx.lineWidth = innerT;
    plan.rooms.forEach((r) => {
      const rx = toX(r.x);
      const ry = toY(r.y + r.d);
      ctx.strokeRect(rx, ry, r.w * scale, r.d * scale);
    });

    // Draw thick outer hatched wall perimeter
    ctx.strokeStyle = wallPattern;
    ctx.lineWidth = outerT;
    ctx.strokeRect(bx0, by0, b.w * scale, b.d * scale);

    // Crisp wall edge outlines
    ctx.strokeStyle = isDark ? '#e6f7ff' : '#102040';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(bx0 - outerT / 2, by0 - outerT / 2, b.w * scale + outerT, b.d * scale + outerT);
    ctx.strokeRect(bx0 + outerT / 2, by0 + outerT / 2, b.w * scale - outerT, b.d * scale - outerT);

    // Cut Windows (W / V) into outer walls + Doors (MD / D / PD) into room walls
    plan.rooms.forEach((r) => {
      const rx = toX(r.x);
      const ry = toY(r.y + r.d);
      const rw = r.w * scale;
      const rd = r.d * scale;
      const touchesN = Math.abs(r.y + r.d - (b.y + b.d)) < 0.2;
      const touchesS = Math.abs(r.y - b.y) < 0.2;
      const touchesW = Math.abs(r.x - b.x) < 0.2;
      const touchesE = Math.abs(r.x + r.w - (b.x + b.w)) < 0.2;
      const winTag = r.type === 'bath' ? 'V' : 'W';
      const wLen = Math.min(r.type === 'bath' ? 14 : 24, rw * 0.45);
      const vLen = Math.min(r.type === 'bath' ? 14 : 24, rd * 0.45);

      if (r.type !== 'parking' && r.type !== 'courtyard') {
        if (touchesN && rw > 26 && r.type !== 'living') drawWindowSymbol(ctx, rx + (rw - wLen) / 2, by0, wLen, true, bgCol, textCol, winTag);
        if (touchesS && rw > 26) drawWindowSymbol(ctx, rx + (rw - wLen) / 2, by1, wLen, true, bgCol, textCol, winTag);
        if (touchesW && rd > 26) drawWindowSymbol(ctx, bx0, ry + (rd - vLen) / 2, vLen, false, bgCol, textCol, winTag);
        if (touchesE && rd > 26) drawWindowSymbol(ctx, bx1, ry + (rd - vLen) / 2, vLen, false, bgCol, textCol, winTag);
      }

      // Door break + swing arc + tag (MD / PD / D)
      if (r.type !== 'courtyard' && r.type !== 'parking' && rw > 26 && rd > 26) {
        const isMain = r.type === 'living';
        const isPuja = r.type === 'puja';
        const dTag = isMain ? 'MD' : (isPuja ? 'PD' : 'D');
        const doorR = Math.min(isMain ? 22 : 16, rw * 0.26, rd * 0.26);

        if (isMain) {
          // Double main door on Living front/side
          const dx = rx + rw * 0.42;
          const dy = touchesN ? by0 : (touchesS ? by1 : ry + rd);
          ctx.fillStyle = bgCol;
          ctx.fillRect(dx - doorR * 0.65, dy - outerT * 0.65, doorR * 1.3, outerT * 1.3);
          ctx.strokeStyle = textCol;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(dx - doorR * 0.6, dy);
          ctx.lineTo(dx - doorR * 0.6, dy + doorR * 0.7);
          ctx.arc(dx - doorR * 0.6, dy, doorR * 0.65, Math.PI / 2, 0, true);
          ctx.moveTo(dx + doorR * 0.6, dy);
          ctx.lineTo(dx + doorR * 0.6, dy + doorR * 0.7);
          ctx.arc(dx + doorR * 0.6, dy, doorR * 0.65, Math.PI / 2, Math.PI, false);
          ctx.stroke();
          ctx.fillStyle = textCol;
          ctx.font = 'bold 9px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(dTag, dx, dy + doorR * 0.95);
        } else {
          // Single door leaf + 90 deg swing arc
          const dx = rx + 5;
          const dy = ry + rd;
          ctx.fillStyle = bgCol;
          ctx.fillRect(dx, dy - innerT * 0.8, doorR, innerT * 1.6);
          ctx.strokeStyle = textCol;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(dx, dy);
          ctx.lineTo(dx, dy - doorR);
          ctx.arc(dx, dy, doorR, -Math.PI / 2, 0);
          ctx.stroke();
          ctx.fillStyle = textCol;
          ctx.font = 'bold 8.5px Consolas, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(dTag, dx + doorR + 3, dy - 3);
        }
      }

      // Room Labels & Dimensions (Crisp Architect Typography with subtle readability halo)
      const fontSz = (rw < 64 || rd < 26) ? 7.8 : 9.2;
      const dy = Math.min(6.5, rd * 0.22);
      const labelY1 = ry + rd / 2 - dy;
      const labelY2 = ry + rd / 2 + dy;
      const pillW = Math.min(rw - 6, Math.max(44, rw * 0.78));
      const pillH = Math.min(rd - 4, dy * 2 + 11);
      ctx.fillStyle = isDark ? 'rgba(8,17,27,0.75)' : (isPlanner ? 'rgba(247,244,236,0.82)' : 'rgba(255,255,255,0.86)');
      ctx.fillRect(rx + (rw - pillW) / 2, ry + (rd - pillH) / 2, pillW, pillH);

      ctx.fillStyle = textCol;
      ctx.font = `bold ${fontSz}px Segoe UI, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(r.name.toUpperCase(), rx + rw / 2, labelY1, rw - 6);
      ctx.fillStyle = subTextCol;
      ctx.font = `bold ${rd < 24 ? 7.8 : 8.8}px Consolas, monospace`;
      ctx.fillText(`${fmtFtIn(r.w)} X ${fmtFtIn(r.d)}`, rx + rw / 2, labelY2, rw - 6);
    });

    // Vastu Site Markers (Sump / Septic) — place cleanly inside setback corner
    plan.markers.forEach((m) => {
      const mx = toX(m.x);
      const my = toY(m.y);
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx, my, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 8px Consolas, monospace';
      const isEast = m.x > plan.meta.plotW / 2;
      ctx.textAlign = isEast ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = textCol;
      ctx.fillText(isEast ? 'Sump/Bore' : 'Septic', isEast ? mx - 7 : mx + 7, my);
    });

    // 8-Point Architectural Compass Rose
    const nx = w - 34;
    const ny = 42;
    ctx.save();
    ctx.strokeStyle = isDark ? '#2fd4e6' : '#c53030';
    ctx.fillStyle = isDark ? '#2fd4e6' : '#c53030';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(nx, ny, 16, 0, Math.PI * 2);
    ctx.moveTo(nx, ny - 16); ctx.lineTo(nx, ny + 16);
    ctx.moveTo(nx - 16, ny); ctx.lineTo(nx + 16, ny);
    ctx.moveTo(nx - 11, ny - 11); ctx.lineTo(nx + 11, ny + 11);
    ctx.moveTo(nx - 11, ny + 11); ctx.lineTo(nx + 11, ny - 11);
    ctx.stroke();
    ctx.font = 'bold 8px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', nx, ny - 21);
    ctx.fillText('S', nx, ny + 22);
    ctx.fillText('E', nx + 22, ny);
    ctx.fillText('W', nx - 22, ny);
    ctx.restore();

    // Professional Architectural Footer Title Block (Responsive for split & full view)
    const compact = w < 420;
    ctx.fillStyle = textCol;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `bold ${compact ? 8.5 : 10}px Consolas, monospace`;
    const flLabel = plan.meta.floors > 1 ? `GROUND + ${plan.meta.floors - 1} FLOOR` : 'GROUND FLOOR PLAN';
    ctx.fillText(flLabel, 10, h - 44);
    ctx.font = `${compact ? 8 : 9.5}px Consolas, monospace`;
    ctx.fillText(`PLOT = ${plan.meta.plotArea} SQFT`, 10, h - 31);
    ctx.fillText(`BUILTUP = ${plan.meta.totalBuiltUp} SQFT`, 10, h - 18);

    // KARISAL FORM STUDIO Stamp Box (Bottom-Right)
    const boxW = compact ? 156 : 196;
    const boxH = 40;
    const bxStamp = w - boxW - 10;
    const byStamp = h - boxH - 8;
    ctx.strokeStyle = isDark ? '#2fd4e6' : '#111111';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bxStamp, byStamp, boxW, boxH);
    ctx.fillStyle = textCol;
    ctx.font = `bold ${compact ? 8.5 : 9.5}px Consolas, monospace`;
    ctx.fillText('KARISAL FORM STUDIO', bxStamp + 6, byStamp + 6);
    ctx.fillStyle = subTextCol;
    ctx.font = `${compact ? 7.5 : 8.5}px Consolas, monospace`;
    ctx.fillText('Virudhunagar, Tamil Nadu', bxStamp + 6, byStamp + 18);
    ctx.fillText('karisalformstudio@gmail.com', bxStamp + 6, byStamp + 29);
  }

  // ---------- Pure JS Interactive 3D Orbit Renderer (Light Planner 5D / Blueprint) ----------
  function draw3DOrbit(plan) {
    const canvas = $('canvas3d');
    const { ctx, w, h } = resizeCanvasToParent(canvas);
    const isDark = state.theme === 'blueprint';
    ctx.fillStyle = isDark ? '#070e17' : '#f2efe8';
    ctx.fillRect(0, 0, w, h);

    const cx = plan.meta.plotW / 2;
    const cy = plan.meta.plotD / 2;
    const cz = (plan.meta.floors * 10.5) / 2;

    const cosY = Math.cos(state.camYaw), sinY = Math.sin(state.camYaw);
    const cosP = Math.cos(state.camPitch), sinP = Math.sin(state.camPitch);
    const baseScale = Math.min(w, h) / (Math.max(plan.meta.plotW, plan.meta.plotD) * 1.45) * state.camZoom;

    function project(wx, wy, wz) {
      // Shift around center
      const x = wx - cx;
      const y = wy - cy;
      const z = wz - cz;
      // Rotate Yaw around Z (vertical up)
      const rx = x * cosY - y * sinY;
      const ry = x * sinY + y * cosY;
      // Rotate Pitch around X
      const py = ry * cosP - z * sinP;
      const pz = ry * sinP + z * cosP;
      const persp = 240 / (240 + py);
      return {
        sx: w / 2 + rx * baseScale * persp,
        sy: h / 2 - pz * baseScale * persp,
        depth: py,
      };
    }

    const faces = [];
    function pushBox(x, y, z, bw, bd, bh, colors) {
      const pts = [
        project(x, y, z),
        project(x + bw, y, z),
        project(x + bw, y + bd, z),
        project(x, y + bd, z),
        project(x, y, z + bh),
        project(x + bw, y, z + bh),
        project(x + bw, y + bd, z + bh),
        project(x, y + bd, z + bh),
      ];
      const quads = [
        { idx: [4, 5, 6, 7], col: colors.top },
        { idx: [0, 1, 5, 4], col: colors.front },
        { idx: [2, 3, 7, 6], col: colors.back },
        { idx: [1, 2, 6, 5], col: colors.side },
        { idx: [3, 0, 4, 7], col: colors.side2 },
      ];
      quads.forEach((q) => {
        const p = q.idx.map((i) => pts[i]);
        const avgD = (p[0].depth + p[1].depth + p[2].depth + p[3].depth) / 4;
        faces.push({ pts: p, col: q.col, depth: avgD });
      });
    }

    // Plot Ground Slab
    pushBox(0, 0, -0.8, plan.meta.plotW, plan.meta.plotD, 0.8, {
      top: '#183028', front: '#0f1c18', back: '#0f1c18', side: '#12241e', side2: '#12241e',
    });

    // Building Floors & Walls
    for (let fl = 0; fl < plan.meta.floors; fl++) {
      const z0 = fl * 10.5;
      // Plinth / Floor Slab
      pushBox(plan.buildBox.x, plan.buildBox.y, z0, plan.buildBox.w, plan.buildBox.d, 0.5, {
        top: '#243548', front: '#1b2836', back: '#1b2836', side: '#1e2c3c', side2: '#1e2c3c',
      });

      plan.rooms.forEach((r) => {
        if (r.type === 'courtyard') {
          pushBox(r.x, r.y, z0 + 0.52, r.w, r.d, 0.3, {
            top: '#2f855a', front: '#276749', back: '#276749', side: '#276749', side2: '#276749',
          });
          return;
        }
        const isPorch = r.type === 'parking';
        const wallCol = isPorch
          ? { top: '#e09f5a', front: '#b87635', back: '#9c6026', side: '#c98542', side2: '#a86b2d' }
          : { top: '#d6e6f2', front: '#9fb8cc', back: '#7f99ae', side: '#b8cde0', side2: '#8ca6bc' };

        const t = 0.5;
        const hWall = isPorch ? 8.5 : 9.6;
        // 4 perimeter walls of room so interior is hollow and visible from above!
        pushBox(r.x, r.y, z0 + 0.5, r.w, t, hWall, wallCol);
        pushBox(r.x, r.y + r.d - t, z0 + 0.5, r.w, t, hWall, wallCol);
        pushBox(r.x, r.y + t, z0 + 0.5, t, Math.max(0.2, r.d - 2 * t), hWall, wallCol);
        pushBox(r.x + r.w - t, r.y + t, z0 + 0.5, t, Math.max(0.2, r.d - 2 * t), hWall, wallCol);
      });
    }

    // Sort back-to-front (Painter's Algorithm)
    faces.sort((a, b) => b.depth - a.depth);
    faces.forEach((f) => {
      ctx.fillStyle = f.col;
      ctx.strokeStyle = 'rgba(7, 14, 23, 0.45)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(f.pts[0].sx, f.pts[0].sy);
      ctx.lineTo(f.pts[1].sx, f.pts[1].sy);
      ctx.lineTo(f.pts[2].sx, f.pts[2].sy);
      ctx.lineTo(f.pts[3].sx, f.pts[3].sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });

    // HUD hint
    ctx.fillStyle = '#8ea3b8';
    ctx.font = '10px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`3D MASSING • ${plan.meta.floors} FLOOR(S) • DRAG TO ORBIT`, 12, h - 12);
  }

  // ---------- 3D Mouse Drag & Wheel ----------
  const c3d = $('canvas3d');
  c3d.addEventListener('mousedown', (e) => {
    state.dragging = true;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
  });
  window.addEventListener('mouseup', () => (state.dragging = false));
  window.addEventListener('mousemove', (e) => {
    if (!state.dragging) return;
    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.camYaw += dx * 0.01;
    state.camPitch = Math.max(0.15, Math.min(1.45, state.camPitch + dy * 0.01));
    if (state.plan) draw3DOrbit(state.plan);
  });
  c3d.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.camZoom = Math.max(0.55, Math.min(2.2, state.camZoom - e.deltaY * 0.001));
    if (state.plan) draw3DOrbit(state.plan);
  }, { passive: false });

  $('btnReset3d').addEventListener('click', () => {
    state.camYaw = -0.62;
    state.camPitch = 0.58;
    state.camZoom = 1.0;
    if (state.plan) draw3DOrbit(state.plan);
  });

  // ---------- Optional Gemini Brief Enhancement ----------
  async function generateOptionalAiBrief(promptText, plan) {
    if (!state.apiKey) {
      $('aiBrief').textContent =
        `${plan.meta.plotW}×${plan.meta.plotD} ft (${plan.meta.facing} facing) Vastu concept ready. ` +
        `Built-up: ${plan.meta.totalBuiltUp} sq.ft (${plan.meta.coveragePct}% coverage). ` +
        `Recommended material palette: Warm terracotta louvers, exposed brick/stone cladding, natural ventilation through ${plan.meta.hasCourtyard ? 'Mutram courtyard' : 'cross-ventilated living'}. ` +
        `Export .DXF for AutoCAD or .OBJ for SketchUp!`;
      return;
    }
    $('aiBrief').textContent = 'Generating custom architectural concept brief via Gemini...';
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(state.apiKey)}`;
      const prompt = `As KARISAL FORM STUDIO (Virudhunagar, Tamil Nadu), write a crisp 4-line architectural design concept & facade material recommendation for a ${plan.meta.plotW}x${plan.meta.plotD} ft ${plan.meta.facing}-facing ${plan.meta.bhk}BHK home (${plan.meta.floors} floor(s), user note: "${promptText}"). Keep it practical for AutoCAD + SketchUp.`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
      });
      const data = await resp.json();
      const txt = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
      if (txt) $('aiBrief').textContent = txt;
    } catch {
      $('aiBrief').textContent = 'Layout ready (offline brief active). Export .DXF for AutoCAD or .OBJ for SketchUp.';
    }
  }

  // ---------- Download Helpers ----------
  function downloadFile(filename, content) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  $('btnExportDxf').addEventListener('click', () => {
    if (!state.plan) return;
    const m = state.plan.meta;
    downloadFile(`karisal_${m.plotW}x${m.plotD}_${m.facing}_plan.dxf`, exportDXF(state.plan));
  });

  $('btnExportObj').addEventListener('click', () => {
    if (!state.plan) return;
    const m = state.plan.meta;
    downloadFile(`karisal_${m.plotW}x${m.plotD}_${m.facing}_3d.obj`, exportOBJ(state.plan));
  });

  $('btnExportPng').addEventListener('click', () => {
    if (!state.plan) return;
    const m = state.plan.meta;
    const link = document.createElement('a');
    link.download = `karisal_${m.plotW}x${m.plotD}_${m.facing}_sheet.png`;
    link.href = $('canvas2d').toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  if ($('btnPrintPdf')) {
    $('btnPrintPdf').addEventListener('click', () => {
      window.print();
    });
  }

  $('btnCopyProposal').addEventListener('click', async () => {
    if (!state.plan) return;
    const m = state.plan.meta;
    const msg =
      `Hello Sir, greetings from KARISAL FORM STUDIO! Based on your ${m.plotW}x${m.plotD} ft (${m.facing}-facing) ${m.bhk}BHK brief, here is the initial concept summary:\n` +
      `• Plot Area: ${m.plotArea} sq.ft | Built-Up: ${m.totalBuiltUp} sq.ft\n` +
      `• Vastu Zoning: SW Master Bed, SE Kitchen, NE Puja/Sump, NW Septic\n` +
      `• Est. Construction Cost: ${m.costRange}\n` +
      `• Design Package (2D Vastu + SketchUp 3D Elevation + Site Working Drawings): ${m.suggestedFee}\n` +
      `Let me know if you'd like us to lock this concept and start the detailed 3D views!`;
    try { await navigator.clipboard.writeText(msg); } catch {}
    $('btnCopyProposal').textContent = 'COPIED WHATSAPP QUOTE ✓';
    setTimeout(() => ($('btnCopyProposal').textContent = 'COPY CLIENT WHATSAPP QUOTE'), 1800);
  });

  // ---------- Prompt & Control Events ----------
  $('btnGeneratePrompt').addEventListener('click', () => {
    const text = $('promptInput').value.trim();
    const parsed = parseArchPrompt(text, getOptsFromInputs());
    applyOptsToInputs(parsed);
    rebuildPlan();
    generateOptionalAiBrief(text, state.plan);
  });

  document.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('promptInput').value = btn.dataset.prompt;
      const parsed = parseArchPrompt(btn.dataset.prompt, getOptsFromInputs());
      applyOptsToInputs(parsed);
      rebuildPlan();
      generateOptionalAiBrief(btn.dataset.prompt, state.plan);
    });
  });

  ['inWidth', 'inDepth', 'inFacing', 'inBhk', 'inFloors', 'inTheme', 'chkParking', 'chkCourtyard', 'chkPuja'].forEach((id) => {
    $(id).addEventListener('change', rebuildPlan);
    $(id).addEventListener('input', rebuildPlan);
  });

  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      $('viewportArea').dataset.mode = btn.dataset.view;
      setTimeout(() => {
        if (state.plan) {
          draw2DPlan(state.plan);
          draw3DOrbit(state.plan);
        }
      }, 30);
    });
  });

  $('btnApiModal').addEventListener('click', () => $('apiModal').classList.remove('hidden'));
  $('btnCloseApi').addEventListener('click', () => $('apiModal').classList.add('hidden'));
  $('btnSaveApi').addEventListener('click', () => {
    state.apiKey = $('inApiKey').value.trim();
    localStorage.setItem('karisal_vastu_api_key', state.apiKey);
    $('apiModal').classList.add('hidden');
  });

  window.addEventListener('resize', () => {
    if (state.plan) {
      draw2DPlan(state.plan);
      draw3DOrbit(state.plan);
    }
  });

  // Initial render
  $('promptInput').value = '30x40 North facing 2BHK with car parking and courtyard';
  applyOptsToInputs(parseArchPrompt($('promptInput').value));
  rebuildPlan();
  generateOptionalAiBrief($('promptInput').value, state.plan);
})();
