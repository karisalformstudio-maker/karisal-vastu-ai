// KARISAL VASTU AI — Indian Architectural Plot, Vastu Layout, 3D, DXF & OBJ Engine
(function (global) {
  'use strict';

  function roundHalf(n) {
    return Math.round(n * 2) / 2;
  }

  function fmtFtIn(feet) {
    const whole = Math.floor(feet);
    const inches = Math.round((feet - whole) * 12);
    if (inches === 12) return `${whole + 1}'0"`;
    return `${whole}'${inches}"`;
  }

  // Parse natural English / Tanglish prompt into structured Indian architectural parameters
  function parseArchPrompt(promptText, currentOpts = {}) {
    const p = (promptText || '').toLowerCase();
    const opts = {
      plotW: currentOpts.plotW || 30,
      plotD: currentOpts.plotD || 40,
      facing: currentOpts.facing || 'North',
      bhk: currentOpts.bhk || 2,
      floors: currentOpts.floors || 1,
      parking: currentOpts.parking !== undefined ? currentOpts.parking : true,
      courtyard: currentOpts.courtyard !== undefined ? currentOpts.courtyard : false,
      puja: currentOpts.puja !== undefined ? currentOpts.puja : true,
      style: currentOpts.style || 'Karisal Modern',
    };

    // Plot size e.g. 30x40, 30 x 50, 20*30, 40 by 60
    const dimMatch = p.match(/(\d{2})\s*(?:x|\*|by)\s*(\d{2})/);
    if (dimMatch) {
      opts.plotW = Math.max(18, Math.min(100, parseInt(dimMatch[1], 10)));
      opts.plotD = Math.max(24, Math.min(120, parseInt(dimMatch[2], 10)));
    }

    // Facing
    if (/\b(north|vadakku)\b/.test(p)) opts.facing = 'North';
    else if (/\b(east|kizhaku|kilakku)\b/.test(p)) opts.facing = 'East';
    else if (/\b(south|therku)\b/.test(p)) opts.facing = 'South';
    else if (/\b(west|merku)\b/.test(p)) opts.facing = 'West';

    // BHK
    const bhkMatch = p.match(/(\d)\s*bhk/);
    if (bhkMatch) {
      opts.bhk = Math.max(1, Math.min(4, parseInt(bhkMatch[1], 10)));
    } else if (/single|1\s*bed/.test(p)) opts.bhk = 1;
    else if (/three|3\s*bed/.test(p)) opts.bhk = 3;

    // Floors
    if (/g\s*\+\s*1|duplex|two\s*floor|2\s*floor|rendu\s*maadi/.test(p)) opts.floors = 2;
    else if (/g\s*\+\s*2|three\s*floor|3\s*floor/.test(p)) opts.floors = 3;
    else if (/ground\s*only|single\s*floor/.test(p)) opts.floors = 1;

    // Features
    if (/no\s*parking|without\s*parking/.test(p)) opts.parking = false;
    else if (/parking|car|porch/.test(p)) opts.parking = true;

    if (/courtyard|mutram|thinnai|open\s*to\s*sky|lightwell/.test(p)) opts.courtyard = true;
    if (/no\s*puja|without\s*puja/.test(p)) opts.puja = false;
    else if (/puja|pooja|prayer/.test(p)) opts.puja = true;

    if (/chettinad|heritage|traditional|karisal/.test(p)) opts.style = 'Karisal Heritage';
    else if (/minimal|contemporary|modern/.test(p)) opts.style = 'Karisal Modern';

    return opts;
  }

  // Generate clean, non-overlapping Vastu-compliant Indian floor plan
  function generateIndianPlan(opts) {
    const plotW = Number(opts.plotW) || 30;
    const plotD = Number(opts.plotD) || 40;
    const facing = opts.facing || 'North';
    const bhk = Number(opts.bhk) || 2;
    const floors = Number(opts.floors) || 1;
    const hasParking = !!opts.parking;
    const hasCourtyard = !!opts.courtyard;
    const hasPuja = !!opts.puja;

    // Indian setbacks (ft) — slightly deeper on road side
    const setbacks = {
      North: facing === 'North' ? 4.5 : 2.5,
      South: facing === 'South' ? 4.5 : 2.5,
      East: facing === 'East' ? 4.5 : 2.5,
      West: facing === 'West' ? 4.5 : 2.0,
    };

    const bx = setbacks.West;
    const by = setbacks.South;
    const bw = roundHalf(plotW - setbacks.West - setbacks.East);
    const bd = roundHalf(plotD - setbacks.South - setbacks.North);

    const rooms = [];
    function addRoom(name, zone, type, x, y, w, d, optsExtra = {}) {
      if (w < 2 || d < 2) return;
      rooms.push({
        name,
        zone,
        type, // living | bed | kitchen | bath | parking | puja | courtyard | dining | stair
        x: roundHalf(x),
        y: roundHalf(y),
        w: roundHalf(w),
        d: roundHalf(d),
        area: Math.round(w * d),
        height: type === 'courtyard' ? 1 : (type === 'parking' ? 9.5 : 10.5),
        openTop: type === 'courtyard',
        ...optsExtra,
      });
    }

    // Partition buildable rectangle (bx, by, bw, bd) cleanly in Cartesian coords:
    // West=left (small x), East=right (large x), South=bottom (small y), North=top (large y)
    const southBandD = roundHalf(bd * 0.34);
    const northBandD = roundHalf(bd * 0.32);
    const midBandD = roundHalf(bd - southBandD - northBandD);

    const ySouth = by;
    const yMid = by + southBandD;
    const yNorth = by + southBandD + midBandD;

    const westW = roundHalf(bw * 0.52);
    const eastW = roundHalf(bw - westW);

    // 1. SOUTH BAND (Always Vastu-locked: SW = Master Bed, SE = Kitchen!)
    const masterBathW = roundHalf(Math.min(5.5, westW * 0.36));
    const masterBedW = roundHalf(westW - masterBathW);
    addRoom('Master Bedroom', 'SW (Nairutya)', 'bed', bx, ySouth, masterBedW, southBandD);
    addRoom('Att. Toilet', 'South-West', 'bath', bx + masterBedW, ySouth, masterBathW, roundHalf(southBandD * 0.62));
    addRoom('Wardrobe / Study', 'South', 'puja', bx + masterBedW, ySouth + roundHalf(southBandD * 0.62), masterBathW, roundHalf(southBandD * 0.38));

    const utilD = roundHalf(Math.min(4.5, southBandD * 0.32));
    const kitD = roundHalf(southBandD - utilD);
    addRoom('Kitchen', 'SE (Agni)', 'kitchen', bx + westW, ySouth + utilD, eastW, kitD);
    addRoom('Utility / Wash', 'SE Rear', 'bath', bx + westW, ySouth, eastW, utilD);

    // 2. MIDDLE BAND (Dining / Courtyard / Guest Bed / Staircase / Puja)
    const midLeftW = roundHalf(bw * 0.38);
    const midRightW = roundHalf(bw - midLeftW);

    if (bhk >= 2) {
      const bathD = roundHalf(midBandD * 0.42);
      const bed2D = roundHalf(midBandD - bathD);
      addRoom('Common Bath', 'West-NW', 'bath', bx, yMid, midLeftW, bathD);
      addRoom('Bedroom 2', 'NW (Vayavya)', 'bed', bx, yMid + bathD, midLeftW, bed2D);
    } else {
      addRoom(floors > 1 ? 'Staircase & Store' : 'Study / Lounge', 'West', floors > 1 ? 'stair' : 'dining', bx, yMid, midLeftW, midBandD);
    }

    if (hasCourtyard) {
      const courtW = roundHalf(midRightW * 0.46);
      const dinW = roundHalf(midRightW - courtW);
      addRoom('Mutram (Courtyard)', 'Brahmasthan', 'courtyard', bx + midLeftW, yMid, courtW, midBandD);
      if (hasPuja) {
        const pujaD = roundHalf(Math.min(5.5, midBandD * 0.44));
        addRoom('Dining Hall', 'East-Center', 'dining', bx + midLeftW + courtW, yMid, dinW, roundHalf(midBandD - pujaD));
        addRoom('Puja Room', 'East-NE', 'puja', bx + midLeftW + courtW, yMid + roundHalf(midBandD - pujaD), dinW, pujaD);
      } else {
        addRoom('Dining Hall', 'East-Center', 'dining', bx + midLeftW + courtW, yMid, dinW, midBandD);
      }
    } else {
      if (hasPuja) {
        const pujaW = roundHalf(Math.min(6, midRightW * 0.34));
        const dinW = roundHalf(midRightW - pujaW);
        addRoom('Dining / Hall', 'Center', 'dining', bx + midLeftW, yMid, dinW, midBandD);
        addRoom('Puja / Prayer', 'East-NE', 'puja', bx + midLeftW + dinW, yMid, pujaW, midBandD);
      } else {
        addRoom('Dining / Family', 'Center', 'dining', bx + midLeftW, yMid, midRightW, midBandD);
      }
    }

    // 3. NORTH BAND (Living / Entrance / Parking / Bed 3)
    if (facing === 'North' || facing === 'West') {
      if (hasParking) {
        const parkW = roundHalf(Math.max(9.5, bw * 0.42));
        const livW = roundHalf(bw - parkW);
        addRoom('Car Porch / Sit-Out', 'NW-North', 'parking', bx, yNorth, parkW, northBandD);
        addRoom('Living / Veranda', 'NE (Eesanyam)', 'living', bx + parkW, yNorth, livW, northBandD);
      } else {
        if (bhk >= 3) {
          const b3W = roundHalf(bw * 0.42);
          addRoom('Bedroom 3', 'NW', 'bed', bx, yNorth, b3W, northBandD);
          addRoom('Living Hall', 'NE (Eesanyam)', 'living', bx + b3W, yNorth, roundHalf(bw - b3W), northBandD);
        } else {
          addRoom('Living Hall', 'North-NE', 'living', bx, yNorth, bw, northBandD);
        }
      }
    } else if (facing === 'East') {
      const leftN = roundHalf(bw * 0.44);
      const rightN = roundHalf(bw - leftN);
      if (bhk >= 3) {
        addRoom('Bedroom 3', 'NW', 'bed', bx, yNorth, leftN, northBandD);
      } else {
        addRoom(hasParking ? 'Sit-Out / Porch' : 'Lounge', 'North-NW', hasParking ? 'parking' : 'dining', bx, yNorth, leftN, northBandD);
      }
      addRoom('Living & NE Entry', 'NE (Eesanyam)', 'living', bx + leftN, yNorth, rightN, northBandD);
    } else {
      // South facing: keep NE light & open, place porch/living along North/East-Center
      const leftN = roundHalf(bw * 0.42);
      const rightN = roundHalf(bw - leftN);
      addRoom(bhk >= 3 ? 'Bedroom 3' : (hasParking ? 'Car Porch' : 'Lounge'), 'NW', bhk >= 3 ? 'bed' : (hasParking ? 'parking' : 'dining'), bx, yNorth, leftN, northBandD);
      addRoom('Living Hall', 'NE (Eesanyam)', 'living', bx + leftN, yNorth, rightN, northBandD);
    }

    // Vastu Site Markers (Sump/Borewell in NE, Septic Tank in NW)
    const markers = [
      { label: 'Borewell / Sump', x: plotW - 1.5, y: plotD - 1.5, color: '#00d4ff' },
      { label: 'Septic Tank', x: 1.5, y: plotD - 1.8, color: '#ffb020' },
    ];

    const builtUpPerFloor = Math.round(bw * bd);
    const totalBuiltUp = builtUpPerFloor * floors;
    const plotArea = Math.round(plotW * plotD);
    const coveragePct = Math.round((builtUpPerFloor / plotArea) * 100);

    // Indian Construction Cost Estimate (₹ Lakhs)
    const costEco = Math.round((totalBuiltUp * 1850) / 100000);
    const costStd = Math.round((totalBuiltUp * 2250) / 100000);
    const costLux = Math.round((totalBuiltUp * 2850) / 100000);

    // Suggested design fees for KARISAL FORM STUDIO
    const fee2d3d = totalBuiltUp <= 1500 ? '₹25,000 – ₹40,000' : '₹45,000 – ₹75,000';

    return {
      meta: {
        plotW,
        plotD,
        plotArea,
        facing,
        bhk,
        floors,
        hasParking,
        hasCourtyard,
        hasPuja,
        style: opts.style || 'Karisal Modern',
        builtUpPerFloor,
        totalBuiltUp,
        coveragePct,
        setbacks,
        costRange: `₹${costEco}L – ₹${costStd}L (Standard) | ₹${costLux}L (Luxury)`,
        suggestedFee: fee2d3d,
      },
      buildBox: { x: bx, y: by, w: bw, d: bd },
      rooms,
      markers,
    };
  }

  // Generate clean AutoCAD R12 ASCII DXF (Feet units, layers A-PLOT, A-WALL, A-TEXT, A-VASTU)
  function exportDXF(plan) {
    const out = [];
    const add = (...args) => out.push(...args);

    add('0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '0', 'ENDSEC');
    add('0', 'SECTION', '2', 'TABLES');
    add('0', 'TABLE', '2', 'LAYER', '70', '4');
    const layers = [
      ['A-PLOT', '3'],   // Green
      ['A-WALL', '7'],   // White/Black
      ['A-TEXT', '2'],   // Yellow
      ['A-VASTU', '4'],  // Cyan
    ];
    layers.forEach(([name, color]) => {
      add('0', 'LAYER', '2', name, '70', '0', '62', color, '6', 'CONTINUOUS');
    });
    add('0', 'ENDTAB', '0', 'ENDSEC');
    add('0', 'SECTION', '2', 'ENTITIES');

    const line = (layer, x1, y1, x2, y2) => {
      add('0', 'LINE', '8', layer, '10', x1.toFixed(3), '20', y1.toFixed(3), '30', '0.0', '11', x2.toFixed(3), '21', y2.toFixed(3), '31', '0.0');
    };
    const rect = (layer, x, y, w, d) => {
      line(layer, x, y, x + w, y);
      line(layer, x + w, y, x + w, y + d);
      line(layer, x + w, y + d, x, y + d);
      line(layer, x, y + d, x, y);
    };
    const text = (layer, x, y, h, str) => {
      add('0', 'TEXT', '8', layer, '10', x.toFixed(3), '20', y.toFixed(3), '30', '0.0', '40', h.toFixed(2), '1', str);
    };

    // Plot Boundary
    rect('A-PLOT', 0, 0, plan.meta.plotW, plan.meta.plotD);
    text('A-TEXT', 0.5, -2.2, 0.9, `KARISAL FORM STUDIO | PLOT ${plan.meta.plotW}x${plan.meta.plotD} FT | ${plan.meta.facing.toUpperCase()} FACING`);

    // Outer double wall offset
    const b = plan.buildBox;
    rect('A-WALL', b.x, b.y, b.w, b.d);
    rect('A-WALL', b.x + 0.75, b.y + 0.75, b.w - 1.5, b.d - 1.5);

    // Rooms & labels
    plan.rooms.forEach((r) => {
      rect('A-WALL', r.x, r.y, r.w, r.d);
      const cx = r.x + 0.6;
      const cy = r.y + r.d * 0.55;
      text('A-TEXT', cx, cy, 0.55, r.name.toUpperCase());
      text('A-TEXT', cx, cy - 0.85, 0.42, `${fmtFtIn(r.w)} x ${fmtFtIn(r.d)} (${r.area} SF)`);
    });

    // Vastu Markers & North Arrow
    plan.markers.forEach((m) => {
      rect('A-VASTU', m.x - 0.8, m.y - 0.8, 1.6, 1.6);
      text('A-VASTU', m.x - 1.2, m.y - 1.5, 0.4, m.label);
    });
    const nx = plan.meta.plotW + 3;
    const ny = plan.meta.plotD - 4;
    line('A-VASTU', nx, ny, nx, ny + 3.5);
    line('A-VASTU', nx, ny + 3.5, nx - 0.6, ny + 2.4);
    line('A-VASTU', nx, ny + 3.5, nx + 0.6, ny + 2.4);
    text('A-VASTU', nx - 0.3, ny + 4.0, 0.8, 'N');

    add('0', 'ENDSEC', '0', 'EOF');
    return out.join('\n');
  }

  // Generate 3D Wavefront .OBJ (importable directly into SketchUp / Blender!)
  function exportOBJ(plan) {
    const lines = ['# KARISAL FORM STUDIO — SketchUp Ready 3D Massing (.OBJ)', '# Units: Feet'];
    let vOffset = 1;

    function addBox(name, x, y, z, w, d, h) {
      lines.push(`g ${name.replace(/\s+/g, '_')}`);
      // Map architectural (X, Y=North, Z=Up) to OBJ (X, Y=Up, Z=-North)
      const x0 = x, x1 = x + w;
      const y0 = z, y1 = z + h;
      const z0 = -y, z1 = -(y + d);

      const verts = [
        [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
        [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
      ];
      verts.forEach(([vx, vy, vz]) => lines.push(`v ${vx.toFixed(3)} ${vy.toFixed(3)} ${vz.toFixed(3)}`));
      const i = vOffset;
      const faces = [
        [i, i + 1, i + 2, i + 3],
        [i + 4, i + 7, i + 6, i + 5],
        [i, i + 4, i + 5, i + 1],
        [i + 1, i + 5, i + 6, i + 2],
        [i + 2, i + 6, i + 7, i + 3],
        [i + 3, i + 7, i + 4, i],
      ];
      faces.forEach((f) => lines.push(`f ${f.join(' ')}`));
      vOffset += 8;
    }

    // Plot plinth
    addBox('Plot_Base', 0, 0, -0.4, plan.meta.plotW, plan.meta.plotD, 0.4);

    // Room wall volumes per floor
    for (let fl = 0; fl < plan.meta.floors; fl++) {
      const zBase = fl * 10.5;
      plan.rooms.forEach((r, idx) => {
        if (r.type === 'courtyard') return;
        const t = 0.5;
        const h = r.height;
        addBox(`F${fl + 1}_${r.name}_${idx}_N`, r.x, r.y + r.d - t, zBase, r.w, t, h);
        addBox(`F${fl + 1}_${r.name}_${idx}_S`, r.x, r.y, zBase, r.w, t, h);
        addBox(`F${fl + 1}_${r.name}_${idx}_W`, r.x, r.y + t, zBase, t, Math.max(0.5, r.d - 2 * t), h);
        addBox(`F${fl + 1}_${r.name}_${idx}_E`, r.x + r.w - t, r.y + t, zBase, t, Math.max(0.5, r.d - 2 * t), h);
      });
    }
    return lines.join('\n');
  }

  global.KarisalVastu = {
    parseArchPrompt,
    generateIndianPlan,
    exportDXF,
    exportOBJ,
    fmtFtIn,
  };
})(typeof window !== 'undefined' ? window : globalThis);
