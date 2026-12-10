// Motor de transposição, diagramas SVG de acordes, tablaturas de 6 cordas, áudio sintetizado e metrônomo
window.ChordsEngine = (() => {
  const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLATS  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  // Keys that prefer flats (in minor: Dm, Gm, Cm, Fm, Bbm, Ebm)
  const FLAT_MINOR_KEYS = new Set([2, 7, 0, 5, 10, 3]);

  const NOTE_TO_PC = {
    'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3,
    'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8,
    'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11
  };

  // Standard tuning MIDI for open strings: E2(40), A2(45), D3(50), G3(55), B3(59), E4(64)
  const OPEN_MIDI = [40, 45, 50, 55, 59, 64];

  // Handcrafted voicings for the 4 base chords in Am (matching Bia Marques's exact hands)
  // plus common open shapes so transposed chords also get realistic, playable guitar shapes!
  const OPEN_VOICINGS = {
    // Minor chords
    'Am':  { strings: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], baseFret: 1, sub: 'Lá menor', tip: 'Baixo na 5ª corda (A solta) • Agudas 4ª-3ª-2ª' },
    'Em':  { strings: [0, 2, 2, 0, 0, 0],  fingers: [0, 2, 3, 0, 0, 0], baseFret: 1, sub: 'Mi menor', tip: 'Baixo na 6ª corda (E solta)' },
    'Dm':  { strings: [-1, -1, 0, 2, 3, 1],fingers: [0, 0, 0, 2, 3, 1], baseFret: 1, sub: 'Ré menor', tip: 'Baixo na 4ª corda (D solta)' },
    // Minor 7th / slash chords
    'Em7/B': { strings: [-1, 2, 2, 0, 3, 0], fingers: [0, 1, 2, 0, 3, 0], baseFret: 1, sub: 'Mi menor c/ 7ª (baixo em Si)', tip: 'Toque a partir da 5ª corda (casa 2 = Si), igual no cover!' },
    'Em7': { strings: [0, 2, 2, 0, 3, 0],  fingers: [0, 1, 2, 0, 3, 0], baseFret: 1, sub: 'Mi menor c/ 7ª', tip: 'Baixo na 6ª corda (E solta)' },
    'Dm7': { strings: [-1, -1, 0, 2, 1, 1],fingers: [0, 0, 0, 2, 1, 1], baseFret: 1, barre: { fret: 1, from: 4, to: 5, finger: 1 }, sub: 'Ré menor c/ 7ª', tip: 'Mini-pestana com dedo 1 nas cordas 1 e 2 (casa 1) + dedo 2 na 3ª corda' },
    'Am7': { strings: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0], baseFret: 1, sub: 'Lá menor c/ 7ª', tip: 'Baixo na 5ª corda (A solta)' },
    'Bm7': { strings: [-1, 2, 4, 2, 3, 2], fingers: [0, 1, 3, 1, 2, 1], baseFret: 1, barre: { fret: 2, from: 1, to: 5, finger: 1 }, sub: 'Si menor c/ 7ª', tip: 'Pestana na 2ª casa a partir da 5ª corda' },
    'F#m': { strings: [2, 4, 4, 2, 2, 2],  fingers: [1, 3, 4, 1, 1, 1], baseFret: 1, barre: { fret: 2, from: 0, to: 5, finger: 1 }, sub: 'Fá# menor (tom original)', tip: 'Pestana completa na 2ª casa' },
    'C#m7':{ strings: [-1, 4, 6, 4, 5, 4], fingers: [0, 1, 3, 1, 2, 1], baseFret: 4, barre: { fret: 4, from: 1, to: 5, finger: 1 }, sub: 'Dó# menor c/ 7ª', tip: 'Pestana na 4ª casa a partir da 5ª corda' },
    'C#m7/G#': { strings: [4, 4, 6, 4, 5, 4], fingers: [1, 1, 3, 1, 2, 1], baseFret: 4, barre: { fret: 4, from: 0, to: 5, finger: 1 }, sub: 'Dó# menor c/ 7ª (baixo Sol#)', tip: 'Pestana na 4ª casa incluindo o baixo Sol# na 6ª corda' },
    // Poesia Acústica #9 (Capo 2ª shapes + real-pitch shapes sem capo)
    'F#m7': { strings: [2, -1, 2, 2, 2, -1], fingers: [1, 0, 2, 3, 4, 0], baseFret: 1, sub: 'Fá# menor c/ 7ª (forma da Bia)', tip: 'Dedo 1 na 6ª corda (casa 2) + dedos 2, 3 e 4 nas cordas 4ª, 3ª e 2ª (casa 2) — sem precisar de pestana cheia!' },
    'C#7':  { strings: [-1, 4, 3, 4, 2, -1], fingers: [0, 3, 2, 4, 1, 0], baseFret: 1, sub: 'Dó# maior c/ 7ª', tip: 'Dedo 3 na 5ª (casa 4), dedo 2 na 4ª (casa 3), dedo 4 na 3ª (casa 4) e dedo 1 na 2ª (casa 2)' },
    'G#m7': { strings: [4, -1, 4, 4, 4, -1], fingers: [1, 0, 2, 3, 4, 0], baseFret: 4, sub: 'Sol# menor c/ 7ª (tom real sem capo)', tip: 'Mesmo formato do F#m7 na 4ª casa (sem capo)' },
    'D#7':  { strings: [-1, 6, 5, 6, 4, -1], fingers: [0, 3, 2, 4, 1, 0], baseFret: 4, sub: 'Ré# maior c/ 7ª (tom real sem capo)', tip: 'Mesmo formato do C#7 duas casas acima (4ª casa — sem capo)' },
    // Dominant 7th open chords
    'B7':  { strings: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4], baseFret: 1, sub: 'Si maior c/ 7ª', tip: 'Baixo na 5ª corda (casa 2) • 2ª corda solta' },
    'E7':  { strings: [0, 2, 0, 1, 0, 0],  fingers: [0, 2, 0, 1, 0, 0], baseFret: 1, sub: 'Mi maior c/ 7ª', tip: 'Baixo na 6ª corda (E solta)' },
    'A7':  { strings: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0], baseFret: 1, sub: 'Lá maior c/ 7ª', tip: 'Baixo na 5ª corda (A solta)' },
    'D7':  { strings: [-1, -1, 0, 2, 1, 2],fingers: [0, 0, 0, 2, 1, 3], baseFret: 1, sub: 'Ré maior c/ 7ª', tip: 'Baixo na 4ª corda (D solta)' },
    'G7':  { strings: [3, 2, 0, 0, 0, 1],  fingers: [3, 2, 0, 0, 0, 1], baseFret: 1, sub: 'Sol maior c/ 7ª', tip: 'Baixo na 6ª corda (casa 3)' },
    'C7':  { strings: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0], baseFret: 1, sub: 'Dó maior c/ 7ª', tip: 'Formato de C com dedo 4 na 3ª corda (casa 3)' },
    // Major chords
    'G':   { strings: [3, 2, 0, 0, 3, 3],  fingers: [2, 1, 0, 0, 3, 4], baseFret: 1, sub: 'Sol maior', tip: 'Baixo na 6ª corda (casa 3) • Agudas 4ª-3ª-2ª' },
    'E':   { strings: [0, 2, 2, 1, 0, 0],  fingers: [0, 2, 3, 1, 0, 0], baseFret: 1, sub: 'Mi maior', tip: 'Baixo na 6ª corda (E solta)' },
    'D':   { strings: [-1, -1, 0, 2, 3, 2],fingers: [0, 0, 0, 1, 3, 2], baseFret: 1, sub: 'Ré maior', tip: 'Baixo na 4ª corda (D solta) • Agudas 3ª-2ª-1ª' },
    'C':   { strings: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], baseFret: 1, sub: 'Dó maior', tip: 'Baixo na 5ª corda (casa 3)' },
    'A':   { strings: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], baseFret: 1, sub: 'Lá maior', tip: 'Baixo na 5ª corda (A solta) • Agudas 4ª-3ª-2ª' },
    'B':   { strings: [-1, 2, 4, 4, 4, 2], fingers: [0, 1, 2, 3, 4, 1], baseFret: 1, barre: { fret: 2, from: 1, to: 5, finger: 1 }, sub: 'Si maior', tip: 'Pestana na 2ª casa a partir da 5ª corda' },
    'F':   { strings: [1, 3, 3, 2, 1, 1],  fingers: [1, 3, 4, 2, 1, 1], baseFret: 1, barre: { fret: 1, from: 0, to: 5, finger: 1 }, sub: 'Fá maior', tip: 'Pestana completa na 1ª casa' },
  };

  function getScaleNames(semitones, baseKeyPc = 9) {
    const newKeyPc = (baseKeyPc + semitones + 120) % 12;
    return FLAT_MINOR_KEYS.has(newKeyPc) ? FLATS : SHARPS;
  }

  function transposeNote(note, semitones, table) {
    const pc = NOTE_TO_PC[note];
    if (pc === undefined) return note;
    return table[(pc + semitones + 120) % 12];
  }

  function transposeChord(chordName, semitones, baseKeyPc = 9) {
    if (!semitones) return chordName;
    const table = getScaleNames(semitones, baseKeyPc);
    const parts = chordName.split('/');
    const main = parts[0].match(/^([A-G][#b]?)(.*)$/);
    if (!main) return chordName;
    const newRoot = transposeNote(main[1], semitones, table);
    const quality = main[2] || '';
    if (parts.length > 1) {
      const bass = transposeNote(parts[1], semitones, table);
      return `${newRoot}${quality}/${bass}`;
    }
    return `${newRoot}${quality}`;
  }

  // Generate playable barre voicing for ANY transposed chord not in OPEN_VOICINGS
  function getChordSpec(chordName) {
    if (OPEN_VOICINGS[chordName]) {
      return { name: chordName, ...OPEN_VOICINGS[chordName] };
    }
    // Check base without slash first if it's a slash chord
    const [mainPart, bassPart] = chordName.split('/');
    const m = mainPart.match(/^([A-G][#b]?)(.*)$/);
    if (!m) return { name: chordName, strings: [-1,0,2,2,1,0], fingers: [0,0,2,3,1,0], baseFret: 1, sub: chordName, tip: '' };
    const root = m[1];
    const qual = m[2];
    const pc = NOTE_TO_PC[root];

    // E-shape (6th string root) fret = (pc - 4 + 12) % 12
    // A-shape (5th string root) fret = (pc - 9 + 12) % 12
    const eFret = (pc - 4 + 12) % 12 || 12;
    const aFret = (pc - 9 + 12) % 12 || 12;

    const ptRootNames = {
      'C':'Dó','C#':'Dó#','Db':'Réb','D':'Ré','D#':'Ré#','Eb':'Mib','E':'Mi',
      'F':'Fá','F#':'Fá#','Gb':'Solb','G':'Sol','G#':'Sol#','Ab':'Láb','A':'Lá','A#':'Lá#','Bb':'Sib','B':'Si'
    };
    const rPt = ptRootNames[root] || root;

    if (qual === 'm7') {
      // Use A-shape m7 barre if fret <= 7, else E-shape m7
      if (aFret <= 7) {
        const f = aFret;
        const incl6 = !!bassPart;
        return {
          name: chordName,
          strings: [incl6 ? f : -1, f, f + 2, f, f + 1, f],
          fingers: [incl6 ? 1 : 0, 1, 3, 1, 2, 1],
          baseFret: f,
          barre: { fret: f, from: incl6 ? 0 : 1, to: 5, finger: 1 },
          sub: `${rPt} menor c/ 7ª${bassPart ? ` (baixo ${ptRootNames[bassPart] || bassPart})` : ''}`,
          tip: `Pestana na ${f}ª casa (${incl6 ? 'com baixo na 6ª corda' : 'a partir da 5ª corda'})`
        };
      }
      const f = eFret;
      return {
        name: chordName,
        strings: [f, f + 2, f, f, f, f],
        fingers: [1, 3, 1, 1, 1, 1],
        baseFret: f,
        barre: { fret: f, from: 0, to: 5, finger: 1 },
        sub: `${rPt} menor c/ 7ª`,
        tip: `Pestana completa na ${f}ª casa`
      };
    }

    if (qual === '7') {
      if (aFret <= 7) {
        const f = aFret;
        return {
          name: chordName,
          strings: [-1, f, f + 2, f, f + 2, f],
          fingers: [0, 1, 3, 1, 4, 1],
          baseFret: f,
          barre: { fret: f, from: 1, to: 5, finger: 1 },
          sub: `${rPt} maior c/ 7ª`,
          tip: `Pestana na ${f}ª casa (formato de A7)`
        };
      }
      const f = eFret;
      return {
        name: chordName,
        strings: [f, f + 2, f, f + 1, f, f],
        fingers: [1, 3, 1, 2, 1, 1],
        baseFret: f,
        barre: { fret: f, from: 0, to: 5, finger: 1 },
        sub: `${rPt} maior c/ 7ª`,
        tip: `Pestana completa na ${f}ª casa (formato de E7)`
      };
    }

    if (qual === 'm') {
      if (eFret <= 7) {
        const f = eFret;
        return {
          name: chordName,
          strings: [f, f + 2, f + 2, f, f, f],
          fingers: [1, 3, 4, 1, 1, 1],
          baseFret: f,
          barre: { fret: f, from: 0, to: 5, finger: 1 },
          sub: `${rPt} menor`,
          tip: `Pestana na ${f}ª casa (formato de Em)`
        };
      }
      const f = aFret;
      return {
        name: chordName,
        strings: [-1, f, f + 2, f + 2, f + 1, f],
        fingers: [0, 1, 3, 4, 2, 1],
        baseFret: f,
        barre: { fret: f, from: 1, to: 5, finger: 1 },
        sub: `${rPt} menor`,
        tip: `Pestana na ${f}ª casa (formato de Am)`
      };
    }

    // Major chord
    if (eFret <= 7) {
      const f = eFret;
      return {
        name: chordName,
        strings: [f, f + 2, f + 2, f + 1, f, f],
        fingers: [1, 3, 4, 2, 1, 1],
        baseFret: f,
        barre: { fret: f, from: 0, to: 5, finger: 1 },
        sub: `${rPt} maior`,
        tip: `Pestana na ${f}ª casa (formato de E)`
      };
    }
    const f = aFret;
    return {
      name: chordName,
      strings: [-1, f, f + 2, f + 2, f + 2, f],
      fingers: [0, 1, 2, 3, 4, 1],
      baseFret: f,
      barre: { fret: f, from: 1, to: 5, finger: 1 },
      sub: `${rPt} maior`,
      tip: `Pestana na ${f}ª casa (formato de A)`
    };
  }

  // Render crisp Cifra Club–style SVG Guitar Chord Diagram
  function renderChordSVG(spec, { large = false, capo = 0 } = {}) {
    const W = large ? 230 : 128;
    const H = large ? 228 : 134;
    const padL = large ? 38 : 22;
    const padR = large ? 20 : 14;
    const padT = large ? 34 : 22;
    const padB = large ? 28 : 18;
    const gw = W - padL - padR;
    const gh = H - padT - padB;
    const frets = 4;
    const sx = gw / 5;
    const fy = gh / frets;

    const baseFret = spec.baseFret || 1;
    const strNames = ['E', 'A', 'D', 'G', 'B', 'e'];
    const dotR = large ? 13 : 7.5;
    const fontSize = large ? 13 : 8.5;

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="chord-svg ${large ? 'chord-svg--lg' : ''}" aria-label="Acorde ${spec.name}">`;

    // Nut or Capo bar or top fret
    if (baseFret === 1) {
      if (capo > 0) {
        svg += `<rect x="${padL - 3}" y="${padT - 4}" width="${gw + 6}" height="${large ? 8 : 5.5}" rx="2.5" class="svg-capo"/>`;
        svg += `<text x="${padL - (large ? 15 : 10)}" y="${padT + 2}" text-anchor="middle" class="svg-capo-lbl" font-size="${large ? 11 : 8}">C${capo}</text>`;
      } else {
        svg += `<rect x="${padL - 1.5}" y="${padT - 3}" width="${gw + 3}" height="${large ? 6 : 4.2}" rx="1.5" class="svg-nut"/>`;
      }
    } else {
      svg += `<line x1="${padL}" y1="${padT}" x2="${padL + gw}" y2="${padT}" class="svg-fret" stroke-width="${large ? 2 : 1.3}"/>`;
      svg += `<text x="${padL - (large ? 14 : 9)}" y="${padT + fy * 0.55}" text-anchor="middle" class="svg-basefret" font-size="${large ? 14 : 10}">${baseFret}ª</text>`;
    }

    // Horizontal fret lines
    for (let f = 1; f <= frets; f++) {
      const y = padT + f * fy;
      svg += `<line x1="${padL}" y1="${y}" x2="${padL + gw}" y2="${y}" class="svg-fret" stroke-width="${large ? 1.6 : 1.1}"/>`;
    }

    // Vertical string lines
    for (let s = 0; s < 6; s++) {
      const x = padL + s * sx;
      const sw = (large ? 2.1 : 1.4) - s * (large ? 0.17 : 0.1);
      svg += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + gh}" class="svg-string" stroke-width="${sw.toFixed(2)}"/>`;
      // String labels at bottom
      svg += `<text x="${x}" y="${padT + gh + (large ? 19 : 13)}" text-anchor="middle" class="svg-strlabel" font-size="${large ? 12 : 8.5}">${strNames[s]}</text>`;
    }

    // Open (O) / Muted (X) markers
    const mkY = padT - (large ? 16 : 10);
    const mkR = large ? 5.5 : 3.4;
    for (let s = 0; s < 6; s++) {
      const x = padL + s * sx;
      const val = spec.strings[s];
      if (val === -1) {
        const d = mkR * 0.9;
        svg += `<path d="M${x - d} ${mkY - d} L${x + d} ${mkY + d} M${x + d} ${mkY - d} L${x - d} ${mkY + d}" class="svg-muted" stroke-width="${large ? 2.4 : 1.6}" stroke-linecap="round"/>`;
      } else if (val === 0) {
        svg += `<circle cx="${x}" cy="${mkY}" r="${mkR}" fill="none" class="svg-open" stroke-width="${large ? 2.2 : 1.5}"/>`;
      }
    }

    // Optional Barre pill
    const barre = spec.barre;
    if (barre) {
      const relF = barre.fret - baseFret + 1;
      if (relF >= 1 && relF <= frets) {
        const x1 = padL + barre.from * sx - dotR;
        const x2 = padL + barre.to * sx + dotR;
        const cy = padT + (relF - 0.5) * fy;
        svg += `<rect x="${x1}" y="${cy - dotR}" width="${x2 - x1}" height="${dotR * 2}" rx="${dotR}" class="svg-dot"/>`;
        svg += `<text x="${(x1 + x2) / 2}" y="${cy + fontSize * 0.36}" text-anchor="middle" class="svg-finger" font-size="${fontSize}">${barre.finger}</text>`;
      }
    }

    // Finger dots
    for (let s = 0; s < 6; s++) {
      const fret = spec.strings[s];
      if (fret <= 0) continue;
      if (barre && fret === barre.fret && s >= barre.from && s <= barre.to) continue;
      const relF = fret - baseFret + 1;
      if (relF < 1 || relF > frets) continue;
      const cx = padL + s * sx;
      const cy = padT + (relF - 0.5) * fy;
      const fin = spec.fingers?.[s] || '';
      svg += `<circle cx="${cx}" cy="${cy}" r="${dotR}" class="svg-dot"/>`;
      if (fin) {
        svg += `<text x="${cx}" y="${cy + fontSize * 0.36}" text-anchor="middle" class="svg-finger" font-size="${fontSize}">${fin}</text>`;
      }
    }

    svg += '</svg>';
    return svg;
  }

  // Interactive 6-string SVG TAB renderer (Intro Riffs + Groove + Strum + Soft)
  const TAB_PATTERNS = {
    intro_Am: {
      title: 'Intro — Am (Riff com 0h1)',
      tip: 'Faça o hammer-on 0h1 na 2ª corda (B) logo após o 1º tapa (×).',
      events: [
        { col: 0, rh: 'P',      t: 'bass',   n: [[4,'0','bass']] },
        { col: 1, rh: 'ima',    t: 'treble', n: [[3,'2'],[2,'2'],[1,'1']] },
        { col: 2, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 3, rh: '0h1',    t: 'riff',   n: [[1,'0h1','riff'],[2,'2']] },
        { col: 4, rh: 'a',      t: 'treble', n: [[0,'0']] },
        { col: 5, rh: 'P+im',   t: 'bass',   n: [[4,'0','bass'],[2,'2'],[1,'1']] },
        { col: 6, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 7, rh: 'im',     t: 'treble', n: [[2,'2'],[1,'1']] }
      ]
    },
    intro_Em7B: {
      title: 'Intro — Em7/B (Riff com 0h3)',
      tip: 'Baixo na 5ª corda (casa 2 = Si) e hammer-on 0h3 na 2ª corda após o tapa.',
      events: [
        { col: 0, rh: 'P',      t: 'bass',   n: [[4,'2','bass']] },
        { col: 1, rh: 'ima',    t: 'treble', n: [[3,'2'],[2,'0'],[1,'3']] },
        { col: 2, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 3, rh: '0h3',    t: 'riff',   n: [[1,'0h3','riff'],[2,'0']] },
        { col: 4, rh: 'a',      t: 'treble', n: [[0,'0']] },
        { col: 5, rh: 'P+im',   t: 'bass',   n: [[4,'2','bass'],[2,'0'],[1,'3']] },
        { col: 6, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 7, rh: 'im',     t: 'treble', n: [[2,'0'],[1,'3']] }
      ]
    },
    intro_Dm7: {
      title: 'Intro — Dm7 (Riff com 1h3)',
      tip: 'Mantenha a mini-pestana na casa 1 e faça o hammer-on 1h3 na 1ª corda (e).',
      events: [
        { col: 0, rh: 'P',      t: 'bass',   n: [[3,'0','bass']] },
        { col: 1, rh: 'ima',    t: 'treble', n: [[2,'2'],[1,'1'],[0,'1']] },
        { col: 2, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 3, rh: '1h3',    t: 'riff',   n: [[0,'1h3','riff'],[1,'1']] },
        { col: 4, rh: 'im',     t: 'treble', n: [[2,'2'],[1,'1']] },
        { col: 5, rh: 'P+ima',  t: 'bass',   n: [[3,'0','bass'],[2,'2'],[1,'1'],[0,'1']] },
        { col: 6, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 7, rh: 'im',     t: 'treble', n: [[2,'2'],[1,'1']] }
      ]
    },
    intro_G: {
      title: 'Intro — G (Riff Slide 3/5 → 3 → 1 → 0)',
      tip: 'Deslize o dedo 3/5 na 1ª corda (e) e volte 3 → 1 → 0 para entrar cantando no Am!',
      events: [
        { col: 0, rh: 'P',      t: 'bass',   n: [[5,'3','bass']] },
        { col: 1, rh: 'ima',    t: 'treble', n: [[3,'0'],[2,'0'],[1,'3']] },
        { col: 2, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 3, rh: 'P+ima',  t: 'bass',   n: [[5,'3','bass'],[2,'0'],[1,'0'],[0,'1']] },
        { col: 4, rh: 'SLIDE',  t: 'riff',   n: [[0,'3/5','riff']] },
        { col: 5, rh: 'a',      t: 'riff',   n: [[0,'3','riff']] },
        { col: 6, rh: 'a',      t: 'riff',   n: [[0,'1','riff']] },
        { col: 7, rh: 'a',      t: 'riff',   n: [[0,'0','riff']] }
      ]
    },
    groove: {
      title: 'Levada Base — Puxada + Tapa (×) [Ex.: Am]',
      tip: 'Use a mesma levada nos 4 acordes mudando só o baixo: Am (5ª), Em7/B (5ª), Dm7 (4ª), G (6ª).',
      events: [
        { col: 0, rh: 'P+ima',  t: 'bass',   n: [[4,'0','bass'],[3,'2'],[2,'2'],[1,'1']] },
        { col: 1, rh: 'ima',    t: 'treble', n: [[3,'2'],[2,'2'],[1,'1']] },
        { col: 2, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 3, rh: 'P+ima',  t: 'bass',   n: [[4,'0','bass'],[3,'2'],[2,'2'],[1,'1']] },
        { col: 4, rh: '—',      t: 'rest',   n: [] },
        { col: 5, rh: 'ima',    t: 'treble', n: [[3,'2'],[2,'2'],[1,'1']] },
        { col: 6, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 7, rh: 'ima',    t: 'treble', n: [[3,'2'],[2,'2'],[1,'1']] }
      ]
    },
    strum: {
      title: 'Parte Agitada — Batida Pop Percussiva ("Minha nega só confia")',
      tip: 'Batida cheia ↓ ↑ × ↑  ↑ ↓ × ↑ abafando seco nos tempos 2 e 4!',
      events: [
        { col: 0, rh: '↓ BAIXO',t: 'strum',  n: [[4,'0','bass'],[3,'2'],[2,'2'],[1,'1']] },
        { col: 1, rh: '↑ CIMA', t: 'treble', n: [[3,'2'],[2,'2'],[1,'1']] },
        { col: 2, rh: '× ABAF', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 3, rh: '↑ CIMA', t: 'treble', n: [[3,'2'],[2,'2'],[1,'1']] },
        { col: 4, rh: '↑ CIMA', t: 'treble', n: [[3,'2'],[2,'2'],[1,'1']] },
        { col: 5, rh: '↓ BAIXO',t: 'strum',  n: [[4,'0','bass'],[3,'2'],[2,'2'],[1,'1']] },
        { col: 6, rh: '× ABAF', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 7, rh: '↑ CIMA', t: 'treble', n: [[3,'2'],[2,'2'],[1,'1']] }
      ]
    },
    soft: {
      title: 'Dedilhado Suave — Refrão, Pontes & Outro [Ex.: Am]',
      tip: 'Puxe aberto no tempo 1, dê um tapa leve no 2 e dedilhe corda por corda (P • i • m • a).',
      events: [
        { col: 0, rh: 'P+ima',  t: 'bass',   n: [[4,'0','bass'],[3,'2'],[2,'2'],[1,'1']] },
        { col: 1, rh: '—',      t: 'rest',   n: [] },
        { col: 2, rh: '× LEVE', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 3, rh: 'P',      t: 'bass',   n: [[4,'0','bass']] },
        { col: 4, rh: 'i',      t: 'treble', n: [[3,'2']] },
        { col: 5, rh: 'm',      t: 'treble', n: [[2,'2']] },
        { col: 6, rh: '× LEVE', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 7, rh: 'a',      t: 'treble', n: [[1,'1']] }
      ]
    },

    // ==================== POESIA ACÚSTICA #9 (CAPO 2ª CASA) ====================
    pa9_intro_Fsm7: {
      title: 'Intro/Outro — F#m7 (Capo 2ª)',
      tip: 'Casas relativas ao Capo 2ª: suba 6ª → 4ª → 3ª → 2ª (tudo na casa 2), tapa seco (×) e puxada cheia!',
      events: [
        { col: 0, rh: 'P',      t: 'bass',   n: [[5,'2','bass']] },
        { col: 1, rh: 'i',      t: 'treble', n: [[3,'2']] },
        { col: 2, rh: 'm',      t: 'treble', n: [[2,'2']] },
        { col: 3, rh: 'a',      t: 'treble', n: [[1,'2']] },
        { col: 4, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 5, rh: 'P+ima',  t: 'bass',   n: [[5,'2','bass'],[3,'2'],[2,'2'],[1,'2']] },
        { col: 6, rh: 'm',      t: 'treble', n: [[2,'2']] },
        { col: 7, rh: '—',      t: 'rest',   n: [] }
      ]
    },
    pa9_intro_A: {
      title: 'Intro/Outro — A com 0h2 (Asus2 → A)',
      tip: 'Dedilhe 5ª-4ª-3ª e faça o hammer-on 0h2 na 2ª corda (B) antes do tapa (×)!',
      events: [
        { col: 0, rh: 'P',      t: 'bass',   n: [[4,'0','bass']] },
        { col: 1, rh: 'i',      t: 'treble', n: [[3,'2']] },
        { col: 2, rh: 'm',      t: 'treble', n: [[2,'2']] },
        { col: 3, rh: '0h2',    t: 'riff',   n: [[1,'0h2','riff']] },
        { col: 4, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 5, rh: 'P+ima',  t: 'bass',   n: [[4,'0','bass'],[3,'2'],[2,'2'],[1,'2']] },
        { col: 6, rh: 'a',      t: 'treble', n: [[0,'0']] },
        { col: 7, rh: '—',      t: 'rest',   n: [] }
      ]
    },
    pa9_intro_D: {
      title: 'Intro/Outro — D com 0h2 (Dsus2 → D)',
      tip: 'Dedilhe 4ª-3ª-2ª e faça o hammer-on 0h2 na 1ª corda (e) igual ao arpejo da Bia!',
      events: [
        { col: 0, rh: 'P',      t: 'bass',   n: [[3,'0','bass']] },
        { col: 1, rh: 'i',      t: 'treble', n: [[2,'2']] },
        { col: 2, rh: 'm',      t: 'treble', n: [[1,'3']] },
        { col: 3, rh: '0h2',    t: 'riff',   n: [[0,'0h2','riff']] },
        { col: 4, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 5, rh: 'P+ima',  t: 'bass',   n: [[3,'0','bass'],[2,'2'],[1,'3'],[0,'2']] },
        { col: 6, rh: 'm',      t: 'treble', n: [[1,'3']] },
        { col: 7, rh: '—',      t: 'rest',   n: [] }
      ]
    },
    pa9_intro_Cs7: {
      title: 'Intro/Outro — C#7 (Rasqueado Suave)',
      tip: 'Polegar na 5ª corda (casa 4) + rasqueado suave deixando soar para entrar no verso!',
      events: [
        { col: 0, rh: 'P',       t: 'bass',   n: [[4,'4','bass']] },
        { col: 1, rh: '↓ SUAVE', t: 'riff',   n: [[4,'4','bass'],[3,'3'],[2,'4'],[1,'2']] },
        { col: 2, rh: '—',       t: 'rest',   n: [] },
        { col: 3, rh: 'soar',    t: 'rest',   n: [] },
        { col: 4, rh: '—',       t: 'rest',   n: [] },
        { col: 5, rh: '—',       t: 'rest',   n: [] },
        { col: 6, rh: 'a',       t: 'treble', n: [[1,'2']] },
        { col: 7, rh: '→ F#m7',  t: 'riff',   n: [] }
      ]
    },
    pa9_groove: {
      title: 'Levada Base — Puxada + Tapa (×) [Ex.: F#m7]',
      tip: 'Repita nos 4 acordes mudando o baixo: F#m7 (6ª casa 2), A (5ª solta), D (4ª solta), C#7 (5ª casa 4).',
      events: [
        { col: 0, rh: 'P+ima',  t: 'bass',   n: [[5,'2','bass'],[3,'2'],[2,'2'],[1,'2']] },
        { col: 1, rh: '—',      t: 'rest',   n: [] },
        { col: 2, rh: 'ima',    t: 'treble', n: [[3,'2'],[2,'2'],[1,'2']] },
        { col: 3, rh: '—',      t: 'rest',   n: [] },
        { col: 4, rh: '× TAPA', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 5, rh: '—',      t: 'rest',   n: [] },
        { col: 6, rh: 'P+ima',  t: 'bass',   n: [[5,'2','bass'],[3,'2'],[2,'2'],[1,'2']] },
        { col: 7, rh: 'ima',    t: 'treble', n: [[3,'2'],[2,'2'],[1,'2']] }
      ]
    },
    pa9_strong: {
      title: 'Levada Forte — Refrões & Clímax (↓ ↑ × ↑)',
      tip: 'Batida firme nos refrões (Lourena, Cesar MC, Djonga e final do Ret) marcando os tapas (×) nos tempos 2 e 4!',
      events: [
        { col: 0, rh: '↓ BAIXO',t: 'strum',  n: [[5,'2','bass'],[3,'2'],[2,'2'],[1,'2']] },
        { col: 1, rh: '↑ CIMA', t: 'treble', n: [[3,'2'],[2,'2'],[1,'2']] },
        { col: 2, rh: '× ABAF', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 3, rh: '↑ CIMA', t: 'treble', n: [[3,'2'],[2,'2'],[1,'2']] },
        { col: 4, rh: '↓ BAIXO',t: 'strum',  n: [[5,'2','bass'],[3,'2'],[2,'2'],[1,'2']] },
        { col: 5, rh: '↑ CIMA', t: 'treble', n: [[3,'2'],[2,'2'],[1,'2']] },
        { col: 6, rh: '× ABAF', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 7, rh: '↑ CIMA', t: 'treble', n: [[3,'2'],[2,'2'],[1,'2']] }
      ]
    },
    pa9_soft: {
      title: 'Dedilhado Suave — Versos Íntimos [Ex.: F#m7]',
      tip: 'Puxada leve no tempo 1, dedilhado i-m, tapa suave no 3 e puxada final — ideal para os versos calmos!',
      events: [
        { col: 0, rh: 'P+ima',  t: 'bass',   n: [[5,'2','bass'],[3,'2'],[2,'2'],[1,'2']] },
        { col: 1, rh: '—',      t: 'rest',   n: [] },
        { col: 2, rh: 'i',      t: 'treble', n: [[3,'2']] },
        { col: 3, rh: 'm',      t: 'treble', n: [[2,'2']] },
        { col: 4, rh: '× LEVE', t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 5, rh: '—',      t: 'rest',   n: [] },
        { col: 6, rh: 'a',      t: 'treble', n: [[1,'2']] },
        { col: 7, rh: '—',      t: 'rest',   n: [] }
      ]
    },
    pa9_pause: {
      title: 'Quebra / Pausa Dramática (Ex.: C#7)',
      tip: 'Nas viradas de verso (Xamã, Lourena, Cesar MC, Djonga): puxada aberta, deixe soar e respire antes do F#m7!',
      events: [
        { col: 0, rh: 'P+ima',  t: 'bass',   n: [[4,'4','bass'],[3,'3'],[2,'4'],[1,'2']] },
        { col: 1, rh: '—',      t: 'rest',   n: [] },
        { col: 2, rh: 'deixe',  t: 'rest',   n: [] },
        { col: 3, rh: 'soar',   t: 'rest',   n: [] },
        { col: 4, rh: 'PAUSA',  t: 'slap',   n: [[1,'×','slap'],[2,'×','slap'],[3,'×','slap']] },
        { col: 5, rh: '—',      t: 'rest',   n: [] },
        { col: 6, rh: '—',      t: 'rest',   n: [] },
        { col: 7, rh: 'próx ▸', t: 'riff',   n: [] }
      ]
    }
  };

  function renderTabSVG(patternKey, showPlayhead = false) {
    const pat = TAB_PATTERNS[patternKey] || TAB_PATTERNS.groove;
    const W = 680, H = 228;
    const yTop = 26, yStep = 26;
    const xStart = 44, xEnd = 664;
    const colStart = 84, colStep = 75;
    const strings = ['e', 'B', 'G', 'D', 'A', 'E'];
    const subLbl = ['1', 'e', '2', 'e', '3', 'e', '4', 'e'];

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="tab-svg" role="img" aria-label="${pat.title}">`;

    // Beat vertical guides
    for (let c = 0; c < 8; c++) {
      const cx = colStart + c * colStep;
      const down = c % 2 === 0;
      svg += `<line x1="${cx}" y1="14" x2="${cx}" y2="168" class="${down ? 'tab-grid-strong' : 'tab-grid-soft'}"/>`;
    }

    // 6 Horizontal string lines
    for (let s = 0; s < 6; s++) {
      const sy = yTop + s * yStep;
      svg += `<line x1="${xStart}" y1="${sy}" x2="${xEnd}" y2="${sy}" class="tab-string" stroke-width="${(1 + s * 0.22).toFixed(2)}"/>`;
      svg += `<text x="22" y="${sy + 5}" text-anchor="middle" class="tab-str-name">${strings[s]}</text>`;
    }

    // Optional live playhead
    if (showPlayhead) {
      svg += `<rect id="tab-playhead-glow" x="${colStart - 16}" y="12" width="32" height="188" rx="6" class="tab-playhead-glow" style="display:none"/>`;
      svg += `<line id="tab-playhead-line" x1="${colStart}" y1="12" x2="${colStart}" y2="200" class="tab-playhead-line" style="display:none"/>`;
    }

    // Events
    for (const ev of pat.events) {
      const cx = colStart + ev.col * colStep;
      for (const [s, txt, kind] of ev.n) {
        const ny = yTop + s * yStep;
        if (kind === 'slap') {
          svg += `<rect x="${cx - 11}" y="${ny - 10}" width="22" height="20" rx="5" class="tab-slap-bg"/>`;
          svg += `<text x="${cx}" y="${ny + 5}" text-anchor="middle" class="tab-slap-txt">×</text>`;
        } else {
          const pw = txt.length >= 3 ? 34 : 24;
          const cls = kind === 'bass' ? 'tab-note-bass' : (kind === 'riff' ? 'tab-note-riff' : 'tab-note-treble');
          svg += `<rect x="${cx - pw/2}" y="${ny - 10}" width="${pw}" height="20" rx="6" class="${cls}"/>`;
          svg += `<text x="${cx}" y="${ny + 4.5}" text-anchor="middle" class="tab-note-txt" font-size="${txt.length >= 3 ? 11 : 12.5}">${txt}</text>`;
        }
      }
      // Right-hand pill
      if (ev.rh) {
        const rCls = `tab-rh-${ev.t || 'treble'}`;
        svg += `<rect x="${cx - 31}" y="176" width="62" height="22" rx="7" class="tab-rh-pill ${rCls}"/>`;
        svg += `<text x="${cx}" y="191" text-anchor="middle" class="tab-rh-txt ${rCls}">${ev.rh}</text>`;
      }
      // Beat subdivision
      svg += `<text x="${cx}" y="216" text-anchor="middle" class="${ev.col % 2 === 0 ? 'tab-beat-main' : 'tab-beat-sub'}">${subLbl[ev.col]}</text>`;
    }

    svg += '</svg>';
    return { svg, title: pat.title, tip: pat.tip };
  }

  // ==================== WEB AUDIO GUITAR CHORD SYNTH & METRONOME ====================
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  // Warm plucked acoustic guitar strum synthesis (respects active Capo pitch!)
  function playChordAudio(spec, capo = 0) {
    try {
      const ctx = getAudioCtx();
      const now = ctx.currentTime + 0.02;
      let idx = 0;
      for (let s = 0; s < 6; s++) {
        const fret = spec.strings[s];
        if (fret < 0) continue;
        const midi = OPEN_MIDI[s] + fret + (capo || 0);
        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        const start = now + idx * 0.042;
        idx++;

        // Dual oscillator (triangle + filtered sawtooth) for warm nylon guitar body
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'triangle';
        osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, start);
        osc2.frequency.setValueAtTime(freq, start);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(Math.min(4200, freq * 7), start);
        filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.6), start + 1.4);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.9);

        const mix2 = ctx.createGain();
        mix2.gain.value = 0.28;

        osc1.connect(filter);
        osc2.connect(mix2);
        mix2.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(start);
        osc2.start(start);
        osc1.stop(start + 2.0);
        osc2.stop(start + 2.0);
      }
    } catch (e) {
      console.warn('Web Audio unavailable:', e);
    }
  }

  let metroTimer = null;
  let metroBeat = 0;
  function playClick(accent) {
    try {
      const ctx = getAudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? 1320 : 880, now);
      gain.gain.setValueAtTime(accent ? 0.24 : 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {}
  }

  function startMetronome(bpm, onTick) {
    stopMetronome();
    metroBeat = 0;
    const intervalMs = Math.round(60000 / bpm);
    const tick = () => {
      const b = (metroBeat % 4) + 1;
      playClick(b === 1);
      if (onTick) onTick(b);
      metroBeat++;
    };
    tick();
    metroTimer = setInterval(tick, intervalMs);
  }

  function stopMetronome() {
    if (metroTimer) {
      clearInterval(metroTimer);
      metroTimer = null;
    }
  }

  function getCapoSuggestion(semitones, song) {
    const mod = ((semitones % 12) + 12) % 12;
    if (song && song.capo > 0) {
      if (semitones === 0) {
        return `Capo ${song.capo}ª casa • formato ${song.baseKey} (soa em ${song.soundingKey})`;
      }
      if (semitones === song.capo) {
        return `Sem capo • tom real ${song.soundingKey} (ou Capo ${song.capo}ª em ${song.baseKey})`;
      }
      const neededCapo = ((song.capo - semitones) % 12 + 12) % 12;
      if (neededCapo === 0) return `Sem capo • tom transposto`;
      if (neededCapo <= 7) return `Sem capo • ou Capo ${neededCapo}ª casa tocando em ${song.baseKey}`;
      return `Transposto (${semitones > 0 ? '+' : ''}${semitones} semitons)`;
    }
    if (mod === 0) return 'Sem capo (igual ao cover)';
    if (mod === 9) return 'Tom original (João Napoli) • ou Capo 2ª em Em';
    if (mod <= 7) return `Sem capo • ou Capo ${mod}ª casa tocando em Am`;
    return `Transposto (${semitones > 0 ? '+' : ''}${semitones} semitons)`;
  }

  return {
    transposeChord,
    getChordSpec,
    renderChordSVG,
    renderTabSVG,
    playChordAudio,
    startMetronome,
    stopMetronome,
    getCapoSuggestion
  };
})();
